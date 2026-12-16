import { rmSync, watch } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

function freePort() {
  const probe = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(),
  });
  const { port } = probe;
  probe.stop(true);
  return port;
}

const PORT = Number(process.env.PORT ?? 5051);
const IP_PORT = Number(process.env.IP_PORT ?? freePort());
const DEV_IP = process.env.DEV_IP || "203.0.113.42";
const goBinary = join(tmpdir(), `ip-dev-server-${process.pid}`);
const root = resolve(import.meta.dir, "..");
const pub = join(root, "public");

const config = JSON.parse(
  (await Bun.file(join(root, "firebase.json")).text())
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n"),
);
// Over plain http these make the browser retry https://127.0.0.1, which has no TLS.
const siteHeaders = Object.fromEntries(
  config.hosting.headers
    .find((rule) => rule.source === "**")
    .headers.filter(({ key }) => key !== "Strict-Transport-Security")
    .map(({ key, value }) => [
      key,
      key === "Content-Security-Policy"
        ? value.replace(/;\s*upgrade-insecure-requests/, "")
        : value,
    ]),
);

const dim = (s) => `\x1b[2m${s}\x1b[0m`;
const colour = (status) =>
  status >= 500 ? 31 : status >= 400 ? 33 : status >= 300 ? 36 : 32;
const log = (msg) =>
  console.log(`${dim(new Date().toTimeString().slice(0, 8))} ${msg}`);

let go;
async function startGo() {
  const build = Bun.spawnSync(["go", "build", "-o", goBinary, "."], {
    cwd: join(root, "server"),
    stderr: "pipe",
  });
  if (build.exitCode !== 0) {
    process.stderr.write(build.stderr);
    return false;
  }
  go = Bun.spawn([goBinary], {
    env: { ...process.env, LISTEN_HOST: "127.0.0.1", PORT: String(IP_PORT) },
    stdout: "inherit",
    stderr: "inherit",
  });
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${IP_PORT}/ip`);
      if (res.ok && /^[0-9a-f:.]+\n$/i.test(await res.text())) return true;
    } catch {}
    await Bun.sleep(100);
  }
  return false;
}
async function restartGo() {
  go?.kill();
  await go?.exited;
  return startGo();
}
function cleanup() {
  go?.kill();
  rmSync(goBinary, { force: true });
}
function stop() {
  process.exit(0);
}

const clients = new Set();
function reload(what) {
  log(`\x1b[35m↻\x1b[0m ${what}`);
  for (const send of clients) send("data: reload\n\n");
}

function swapCSS(what) {
  log(`\x1b[34m◐\x1b[0m ${what} (styles swapped in place)`);
  for (const send of clients) send("data: css\n\n");
}

function debounce(fn, ms = 60) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

const changed = new Set();
const flushPublic = debounce(() => {
  const files = [...changed].map((file) => `public/${file}`);
  changed.clear();
  if (files.every((file) => file.endsWith(".css"))) swapCSS(files.join(", "));
  else reload(files.join(", "));
});
watch(pub, { recursive: true }, (_, file) => {
  if (!file) return;
  changed.add(file);
  flushPublic();
});
watch(
  join(root, "server"),
  { recursive: true },
  debounce(async (_, file) => {
    if (!file?.endsWith(".go")) return;
    log(`\x1b[35m⟳\x1b[0m server/${file}: restarting the /ip service`);
    if (await restartGo()) reload("/ip service is back");
    else
      log("\x1b[31m/ip service did not come back, see the error above\x1b[0m");
  }),
);

// The new sheet loads next to the old one, so the page never shows unstyled.
const RELOAD_JS = `new EventSource("/__dev/events").onmessage = ({ data }) => {
  if (data !== "css") return location.reload();
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
    const url = new URL(link.href);
    url.searchParams.set("v", Date.now());
    const next = link.cloneNode();
    next.href = url.href;
    next.onload = () => link.remove();
    link.after(next);
  }
};
`;

function withSiteHeaders(res) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(siteHeaders)) {
    if (k !== "Cache-Control" || !headers.has(k)) headers.set(k, v);
  }
  if (!res.headers.has("Cache-Control"))
    headers.set("Cache-Control", "no-store");
  return new Response(res.body, { status: res.status, headers });
}

async function serveFile(path, status = 200, version = null) {
  const file = Bun.file(path);
  // Carries the swap's version into @import, or the browser reuses the old sheets.
  if (version && path.endsWith(".css")) {
    const css = (await file.text()).replace(
      /@import "([^"?]+)";/g,
      (_, href) => `@import "${href}?v=${version}";`,
    );
    return new Response(css, {
      status,
      headers: {
        "Content-Type": "text/css;charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
  if (!path.endsWith(".html")) {
    return new Response(file, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const html = (await file.text()).replace(
    "</body>",
    '  <script type="module" src="/__dev/reload.js"></script>\n</body>',
  );
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html;charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function handle(req) {
  const url = new URL(req.url);

  if (url.pathname === "/__dev/reload.js") {
    return new Response(RELOAD_JS, {
      headers: { "Content-Type": "text/javascript;charset=utf-8" },
    });
  }
  if (url.pathname === "/__dev/events") {
    let send;
    return new Response(
      new ReadableStream({
        start(controller) {
          send = (chunk) => controller.enqueue(chunk);
          clients.add(send);
        },
        cancel() {
          clients.delete(send);
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  }

  if (url.pathname === "/ip") {
    try {
      return await fetch(`http://127.0.0.1:${IP_PORT}/ip`, {
        method: req.method,
        headers: { "X-Forwarded-For": DEV_IP },
      });
    } catch {
      return new Response("the /ip service isn't up yet\n", { status: 502 });
    }
  }

  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    return new Response("bad request\n", {
      status: 400,
      headers: { "Content-Type": "text/plain;charset=utf-8" },
    });
  }
  const path = resolve(pub, `.${rel === "/" ? "/index.html" : rel}`);
  const hidden = rel.split("/").some((part) => part.startsWith("."));
  if (
    path.startsWith(pub + sep) &&
    !hidden &&
    (await Bun.file(path).exists())
  ) {
    return serveFile(path, 200, url.searchParams.get("v"));
  }
  return serveFile(join(pub, "404.html"), 404);
}

startGo().then((ok) =>
  log(
    ok
      ? `/ip service ready on :${IP_PORT}`
      : "\x1b[31m/ip service did not start, see the error above\x1b[0m",
  ),
);

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  idleTimeout: 0,
  async fetch(req) {
    const start = performance.now();
    const res = withSiteHeaders(await handle(req));
    const { pathname, search } = new URL(req.url);
    if (!pathname.startsWith("/__dev/")) {
      const ms = (performance.now() - start).toFixed(0);
      log(
        `\x1b[${colour(res.status)}m${res.status}\x1b[0m ${req.method} ${pathname}${search} ${dim(`${ms}ms`)}`,
      );
    }
    return res;
  },
});

setInterval(() => {
  for (const send of clients) send(": ping\n\n");
}, 15_000);

console.log(
  `\n  site  ${server.url}\n  /ip   Go service on :${IP_PORT}, restarted on server/*.go changes\n        answers as ${DEV_IP} (set DEV_IP to change it)\n  edits in public/ reload the page\n`,
);

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("SIGHUP", stop);
process.on("exit", cleanup);
