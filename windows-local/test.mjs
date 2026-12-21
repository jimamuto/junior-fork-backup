import { execFileSync } from "node:child_process";

process.loadEnvFile();
const body = {
  model: "chatgpt-codex",
  stream: true,
  messages: [{ role: "user", content: "Call check_status with name Rakazo." }],
  tools: [
    {
      type: "function",
      function: {
        name: "check_status",
        parameters: {
          type: "object",
          properties: { name: { type: "string" } },
          required: ["name"],
        },
      },
    },
  ],
};
console.log(
  execFileSync(
    "docker",
    [
      "run",
      "--rm",
      "-i",
      "--add-host",
      "host.docker.internal:host-gateway",
      "busybox:1",
      "sh",
      "-c",
      'read key; wget -qO- --header "Authorization: Bearer $key" --post-data "$1" http://host.docker.internal:18473/v1/chat/completions',
      "sh",
      JSON.stringify(body),
    ],
    { input: process.env.RAKAZO_LOCAL_MODELS_API_KEY + "\n" },
  ).toString(),
);
