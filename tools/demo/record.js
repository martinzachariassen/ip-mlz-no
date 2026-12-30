import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [url, out, theme = "light"] = process.argv.slice(2);
if (!url || !out) {
  console.error("usage: bun tools/demo/record.js <url> <out.gif> [light|dark]");
  process.exit(2);
}

const CHROME =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const WIDTH = 1280;
const HEIGHT = 720;

const SCRIPT = [
  [2400, null],
  [2200, "c"],
  [2200, "r"],
];

const work = mkdtempSync(join(tmpdir(), "ip-demo-"));
const profile = join(work, "profile");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let port;
async function devtools(path, method = "GET") {
  for (let i = 0; i < 50; i++) {
    try {
      port ??= readFileSync(join(profile, "DevToolsActivePort"), "utf8").split(
        "\n",
      )[0];
      const res = await fetch(`http://127.0.0.1:${port}${path}`, { method });
      if (res.ok) return res.json();
    } catch {}
    await sleep(100);
  }
  throw new Error(`Chrome did not answer ${path}`);
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else {
      const listener = listeners.get(msg.method);
      if (typeof listener === "function") listener(msg.params);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const on = (method, fn) => listeners.set(method, fn);
  return new Promise((resolve) => {
    ws.onopen = () => resolve({ send, on, close: () => ws.close() });
  });
}

const frames = [];
try {
  const chrome = Bun.spawn(
    [
      CHROME,
      "--headless",
      "--hide-scrollbars",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      "about:blank",
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  try {
    const { webSocketDebuggerUrl: browserWs } = await devtools("/json/version");
    const browser = await connect(browserWs);
    await browser.send("Browser.grantPermissions", {
      origin: new URL(url).origin,
      permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
    });

    const target = await devtools("/json/new?about:blank", "PUT");
    const page = await connect(target.webSocketDebuggerUrl);

    await page.send("Emulation.setDeviceMetricsOverride", {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await page.send("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: theme },
        { name: "hover", value: "hover" },
        { name: "any-hover", value: "hover" },
        { name: "pointer", value: "fine" },
        { name: "any-pointer", value: "fine" },
      ],
    });
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await page.send("Page.enable");

    const loaded = new Promise((resolve) =>
      page.on("Page.domContentEventFired", resolve),
    );
    await page.send("Page.navigate", { url });
    await loaded;

    let recording = true;
    const capture = (async () => {
      while (recording) {
        const t = performance.now() / 1000;
        const { data } = await page.send("Page.captureScreenshot", {
          format: "png",
        });
        frames.push({ data, t });
      }
    })();

    for (const [wait, key] of SCRIPT) {
      if (key) {
        for (const type of ["keyDown", "keyUp"]) {
          await page.send("Input.dispatchKeyEvent", { type, key });
        }
      }
      await sleep(wait);
    }
    recording = false;
    await capture;
    page.close();
    browser.close();
  } finally {
    chrome.kill();
    await chrome.exited;
  }

  if (frames.length < 2) throw new Error("no frames captured");

  const list = [];
  frames.forEach(({ data, t }, i) => {
    const file = join(work, `f${String(i).padStart(5, "0")}.png`);
    writeFileSync(file, Buffer.from(data, "base64"));
    const next = frames[i + 1]?.t ?? t + 0.1;
    list.push(`file '${file}'`, `duration ${(next - t).toFixed(3)}`);
  });
  list.push(
    `file '${join(work, `f${String(frames.length - 1).padStart(5, "0")}.png`)}'`,
  );
  writeFileSync(join(work, "frames.txt"), `${list.join("\n")}\n`);

  const ffmpeg = Bun.spawnSync([
    "ffmpeg",
    "-y",
    "-loglevel",
    "error",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    join(work, "frames.txt"),
    "-vf",
    "fps=25,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
    "-loop",
    "0",
    out,
  ]);
  if (ffmpeg.exitCode !== 0) throw new Error(ffmpeg.stderr.toString());
  console.log(`${out}: ${frames.length} frames`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
