import { randomBytes } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const model = "chatgpt-codex";
if (!fs.readFileSync(".env", "utf8").includes("\nRAKAZO_LOCAL_MODELS=")) {
  const config = fs.readFileSync(".env", "utf8");
  if (/^COMPOSE_PROJECT_NAME=.+/m.test(config))
    throw Error("Use a fresh installation");
  fs.writeFileSync(
    ".env",
    config.replaceAll("127.0.0.1:5173", "127.0.0.1:18573"),
  );
  fs.appendFileSync(
    ".env",
    `
COMPOSE_PROJECT_NAME=rakazo-windows
RAKAZO_WEB_PORT=18573
PI_DEFAULT_PROVIDER=local
PI_DEFAULT_MODEL=${model}
PI_DEFAULT_CREDENTIALS=host
RAKAZO_LOCAL_MODELS=${model}
RAKAZO_LOCAL_MODELS_URL=http://host.docker.internal:18473/v1
RAKAZO_LOCAL_MODELS_API_KEY=${randomBytes(32).toString("hex")}
RAKAZO_LOCAL_CONTEXT_WINDOW=128000
RAKAZO_LOCAL_MAX_TOKENS=8192
`,
  );
}
process.loadEnvFile();
const compose = ["compose", "-f", "docker-compose.images.yml"];
const docker = (...args) =>
  execFileSync("docker", [...compose, ...args], { encoding: "utf8" });
const ready = async () => {
  try {
    return (
      await fetch("http://127.0.0.1:18473/v1/models", {
        headers: {
          Authorization: "Bearer " + process.env.RAKAZO_LOCAL_MODELS_API_KEY,
        },
        redirect: "error",
      })
    ).ok;
  } catch {
    return false;
  }
};
if (!(await ready())) {
  const log = fs.openSync("connector.log", "a");
  spawn(process.execPath, ["connector.mjs"], {
    detached: true,
    windowsHide: true,
    stdio: ["ignore", "ignore", log],
  }).unref();
  await wait(1500);
  if (!(await ready())) throw Error("Check connector.log");
}
for (let i = 0; i < 4; i++) {
  try {
    execFileSync(
      "docker",
      [
        ...compose,
        "up",
        "-d",
        "--wait",
        "--wait-timeout",
        "300",
        "--pull",
        "missing",
      ],
      { stdio: "inherit" },
    );
    break;
  } catch (e) {
    if (i === 3) throw e;
    await wait(20000);
  }
}
docker(
  "exec",
  "-T",
  "api",
  "node",
  "-e",
  `fetch(process.env.RAKAZO_LOCAL_MODELS_URL+'/models',{headers:{Authorization:'Bearer '+process.env.RAKAZO_LOCAL_MODELS_API_KEY}}).then(r=>{if(!r.ok)process.exit(1)})`,
);
const url = "http://127.0.0.1:18573";
if (!(await fetch(url)).ok) throw Error("Web service unavailable");
console.log("Rakazo ready", url);

await import("./open.mjs");
