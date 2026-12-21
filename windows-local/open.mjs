import http from "node:http";
import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
const native = process.argv.includes("--native");
process.chdir(native ? process.env.BOLTY_PROFILE : fileURLToPath(new URL(".", import.meta.url)));
const origin = "http://127.0.0.1:18573";
const file = "profile.dpapi";
const first = !fs.existsSync(file);
if (native && first) throw Error("No existing local workspace profile");
const ps = (script) =>
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, encoding: "utf8" },
  ).trim();
if (first)
  ps(
    "$b=New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ConvertTo-SecureString ([Convert]::ToBase64String($b)) -AsPlainText -Force | ConvertFrom-SecureString | Set-Content profile.dpapi -Encoding ascii",
  );
const password = ps(
  '$s=Get-Content profile.dpapi | ConvertTo-SecureString; ([System.Net.NetworkCredential]::new("",$s)).Password',
);
const email = "owner@rakazo.test";
const auth = async (action) =>
  fetch(origin + "/api/auth/" + action + "/email", {
    method: "POST",
    redirect: "error",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      ...(action === "sign-up"
        ? { name: "Local Owner" }
        : { rememberMe: true }),
    }),
  });
const response = await auth(first ? "sign-up" : "sign-in");
if (!response.ok)
  throw Error(response.status + " " + (await response.json()).message);
const cookies = response.headers.getSetCookie();
const session = await fetch(origin + "/api/auth/get-session", {
  headers: { cookie: cookies.map((c) => c.split(";")[0]).join("; ") },
});
if ((await session.json())?.user?.email !== email)
  throw Error("Session verification failed");
if (!native) console.log("Local session verified");
if (!process.argv.includes("--check")) {
  const route = "/" + randomBytes(32).toString("hex");
  const server = http.createServer((req, res) => {
    if (
      req.headers.host !== "127.0.0.1:" + server.address().port ||
      req.method !== "GET" ||
      req.url !== route
    ) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(303, {
      "Set-Cookie": cookies,
      Location: origin + "/",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    });
    res.end();
    server.close();
  });
  server.listen(0, "127.0.0.1", () => {
    const url = "http://127.0.0.1:" + server.address().port + route;
    if (native) {
      process.stdout.write(url + "\n");
      setTimeout(() => server.close(), 30000).unref();
      return;
    }
    spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
      windowsHide: true,
      stdio: "ignore",
      detached: true,
    }).unref();
    setTimeout(() => server.close(), 60000).unref();
  });
}
