import { fork } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

// A competing launch must leave the existing listener in charge.
let failures = 0;
while (true) {
  const started = Date.now();
  const server = fork(new URL("./codex-server.mjs", import.meta.url), [], {
    windowsHide: true,
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  });
  const [code] = await once(server, "exit");
  if (code === 0) break;
  if (Date.now() - started > 60000) failures = 0;
  if (++failures > 5) throw Error("Connector stopped after repeated failures");
  console.error("Connector stopped unexpectedly. Restarting.");
  await wait(1000 * 2 ** (failures - 1));
}
