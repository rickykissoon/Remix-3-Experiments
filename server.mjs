import * as http from "node:http";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequestListener } from "@remix-run/node-fetch-server";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, "public");

const html = (body) => new Response(`
  <!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>Remix 3 Minimal</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <link rel="stylesheet" href="/styles.css" />
    </head>
    <body>${body}</body>
  </html>
`, { headers: { "Content-Type": "text/html; charset=utf-8" }});

const css = (text) => new Response(text, { headers: { "Content-Type": "text/css" }});

async function handleRequest(request) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === "/") {
    return html(`
      <main style="display:grid;place-items:center;min-height:100dvh;gap:16px">
        <h1>Home</h1>
        <nav style="display:flex;gap:12px">
          <a href="/about">About</a>
          <a href="/contact">Contact</a>
        </nav>
        <p>Welcome to the Remix-3-style server.</p>
      </main>
    `);
  }

  if (pathname === "/about") {
    return html(`
      <main style="max-width:680px;margin:40px auto;padding:16px">
        <h1>About</h1>
        <p>This route is served directly by the Fetch handler.</p>
        <p><a href="/">Back home</a></p>
      </main>
    `);
  }

  if (pathname === "/contact") {
    return html(`
      <main style="max-width:680px;margin:40px auto;padding:16px">
        <h1>Contact</h1>
        <p>Email: <a href="mailto:hello@example.com">hello@example.com</a></p>
        <p><a href="/">Back home</a></p>
      </main>
    `);
  }

  if (pathname === "/styles.css") {
    return css(`
      :root { color-scheme: light dark; }
      body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Inter, sans-serif; }
      a { color: inherit; text-decoration: underline; }
      h1 { letter-spacing: .3px; }
    `);
  }

  const abs = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!abs.startsWith(PUBLIC_DIR)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const stat = await fs.stat(abs);

    if (stat.isDirectory()) {
      const idx = path.join(abs, "index.html");
      const data = await fs.readFile(idx, "utf8");
      return new Response(data, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }

    const data = await fs.readFile(abs);
    const ct =
      pathname.endsWith(".js") || pathname.endsWith(".mjs")
        ? "application/javascript"
        : pathname.endsWith(".css")
        ? "text/css"
        : pathname.endsWith(".json")
        ? "application/json"
        : pathname.match(/\.(png|jpg|jpeg|gif|webp)$/)
        ? "image/" + pathname.split(".").pop()
        : "application/octet-stream";
      return new Response(data, { headers: { "Content-Type": ct } });
  } catch {
    return new Response("Not Found", { status: 404 });
  }
}

const server = http.createServer(createRequestListener(handleRequest));
const PORT = process.env.PORT || 5173;
server.listen(PORT, () => console.log(`→ http://localhost:${PORT}`));