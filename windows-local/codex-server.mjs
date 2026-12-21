import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(path.dirname(fileURLToPath(import.meta.url)));
const model = "chatgpt-codex";
const key = fs
  .readFileSync(".env", "utf8")
  .match(/^RAKAZO_LOCAL_MODELS_API_KEY=(.+)$/m)[1]
  .trim();
const cli = path.join(process.env.APPDATA, "npm/node_modules/@openai/codex/bin/codex.js");
const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    answer: { type: "string" },
    tool: { type: "string" },
    arguments_json: { type: "string" },
  },
  required: ["answer", "tool", "arguments_json"],
};
let active = 0;
http
  .createServer(async (req, res) => {
    const json = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (!key || req.headers.authorization !== "Bearer " + key)
      return json(401, { error: { message: "Unauthorized" } });
    if (req.url === "/v1/models")
      return json(200, {
        object: "list",
        data: [{ id: model, object: "model", owned_by: "local" }],
      });
    if (req.url !== "/v1/chat/completions" || req.method !== "POST") return json(404, {});
    if (active >= 3) return json(429, { error: { message: "Busy" } });
    active++;
    let dir;
    try {
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 2000000) return json(413, {});
      }
      const { messages, tools = [], stream, tool_choice } = JSON.parse(raw);
      const available = tool_choice === "none" ? [] : tools;
      dir = fs.mkdtempSync(path.join(os.tmpdir(), "rakazo-"));
      fs.writeFileSync(path.join(dir, "schema.json"), JSON.stringify(schema));
      const child = spawn(
        process.execPath,
        [
          cli,
          "exec",
          "--ignore-user-config",
          "--ignore-rules",
          "--ephemeral",
          "--skip-git-repo-check",
          "--sandbox",
          "read-only",
          "--disable",
          "shell_tool",
          "--disable",
          "unified_exec",
          "--disable",
          "apps",
          "--output-schema",
          "schema.json",
          "-o",
          "reply.json",
          "-",
        ],
        {
          cwd: dir,
          windowsHide: true,
          timeout: 240000,
          stdio: ["pipe", "ignore", "pipe"],
        },
      );
      res.on("close", () => {
        if (child.exitCode === null) child.kill();
      });
      child.stdin.on("error", () => {});
      let err = "";
      child.stderr.on("data", (b) => {
        err = (err + b).slice(-2000);
      });
      child.stdin.end(
        'Act as the assistant in this JSON conversation. Follow its role hierarchy. Use only listed external tools by returning one tool name and JSON object string in arguments_json, leaving answer empty. Otherwise return your reply in answer with tool empty and arguments_json "{}". Do not use host tools.\n' +
          JSON.stringify({ messages, tools: available, tool_choice }),
      );
      const status = await new Promise((resolve, reject) => {
        child.on("error", reject);
        child.on("close", resolve);
      });
      if (status !== 0)
        throw Error(
          "Codex exit " +
            status +
            " " +
            (err.match(/[Ee][Rr][Rr][Oo][Rr]: [^\n]*/)?.[0] || "").slice(0, 180),
        );
      const out = JSON.parse(fs.readFileSync(path.join(dir, "reply.json"), "utf8"));
      const msg = { role: "assistant", content: out.answer };
      if (out.tool) {
        if (!available.some((t) => t.function?.name === out.tool)) throw Error("Unknown tool");
        JSON.parse(out.arguments_json);
        msg.tool_calls = [
          {
            id: "call_" + randomUUID(),
            type: "function",
            function: { name: out.tool, arguments: out.arguments_json },
          },
        ];
      }
      const base = {
        id: "chatcmpl-" + randomUUID(),
        model,
        created: Math.floor(Date.now() / 1000),
      };
      const finish_reason = out.tool ? "tool_calls" : "stop";
      if (!stream)
        return json(200, {
          ...base,
          object: "chat.completion",
          choices: [{ index: 0, message: msg, finish_reason }],
        });
      if (out.tool) msg.tool_calls[0].index = 0;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      for (const choice of [
        { delta: msg, finish_reason: null },
        { delta: {}, finish_reason },
      ])
        res.write(
          "data: " +
            JSON.stringify({
              ...base,
              object: "chat.completion.chunk",
              choices: [{ index: 0, ...choice }],
            }) +
            "\n\n",
        );
      res.end("data: [DONE]\n\n");
    } catch (e) {
      console.error(e.message);
      if (!res.headersSent)
        json(502, {
          error: { message: "Codex request failed. Check connector log." },
        });
    } finally {
      active--;
      if (dir) {
        try {
          await fs.promises.rm(dir, {
            recursive: true,
            force: true,
            maxRetries: 8,
            retryDelay: 250,
          });
        } catch (error) {
          console.error("Temporary folder cleanup failed:", error.code);
        }
      }
    }
  })
  .on("error", (error) => {
    if (error.code !== "EADDRINUSE") throw error;
    process.disconnect?.();
  })
  .listen(18473, "127.0.0.1");
