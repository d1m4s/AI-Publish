const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
loadEnvironment(path.join(root, ".env"));

const port = Number(process.env.PORT || 3001);
const apiKey = process.env.OPENROUTER_API_KEY;
const model = process.env.OPENROUTER_MODEL || "openrouter/free";

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method === "POST" && url.pathname === "/api/chat") {
    await handleChat(request, response);
    return;
  }

  if (request.method === "GET") {
    const requested = url.pathname === "/" ? "/public/index.html" : `/public${url.pathname}`;
    const filePath = path.resolve(root, `.${requested}`);
    const publicRoot = path.resolve(root, "public");

    if (!filePath.startsWith(publicRoot)) {
      sendJson(response, 403, { error: "Forbidden" });
      return;
    }

    try {
      const file = await fs.promises.readFile(filePath);
      response.writeHead(200, { "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream" });
      response.end(file);
    } catch {
      sendJson(response, 404, { error: "Not found" });
    }
    return;
  }

  sendJson(response, 405, { error: "Method not allowed" });
});

server.listen(port, () => {
  console.log(`Chatbot ready at http://localhost:${port}`);
});

async function handleChat(request, response) {
  if (!apiKey) {
    sendJson(response, 500, { error: "OPENROUTER_API_KEY is missing. Add it to .env and restart the server." });
    return;
  }

  try {
    const body = await readJson(request);
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const safeMessages = messages
      .filter((message) => message && ["user", "assistant"].includes(message.role) && typeof message.content === "string")
      .slice(-20)
      .map(({ role, content }) => ({ role, content: content.slice(0, 12000) }));

    if (!safeMessages.length || !safeMessages.some((message) => message.role === "user")) {
      sendJson(response, 400, { error: "Please send a message first." });
      return;
    }

    const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": `http://localhost:${port}`,
        "X-Title": "OpenRouter Web Chat"
      },
      body: JSON.stringify({ model, messages: safeMessages })
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      sendJson(response, upstream.status, { error: data?.error?.message || "OpenRouter could not complete the request." });
      return;
    }

    sendJson(response, 200, { message: data?.choices?.[0]?.message?.content || "I couldn't generate a response." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong.";
    sendJson(response, message === "Request body is too large." ? 413 : message === "Invalid request body." ? 400 : 500, { error: message });
  }
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let tooLarge = false;
    request.on("data", (chunk) => {
      if (tooLarge) return;
      raw += chunk;
      if (Buffer.byteLength(raw) > 1_000_000) {
        tooLarge = true;
        reject(new Error("Request body is too large."));
      }
    });
    request.on("end", () => {
      if (tooLarge) return;
      try { resolve(JSON.parse(raw || "{}")); } catch { reject(new Error("Invalid request body.")); }
    });
    request.on("error", reject);
  });
}

function sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function loadEnvironment(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
