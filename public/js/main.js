import { copyText } from "./clipboard.js";
import { familyOf, isAddress, toCIDR } from "./format.js";
import { buildCells, groupCells, scramble } from "./scramble.js";

const PLACEHOLDER_IP = {
  v4: "203.0.113.42",
  v6: "2001:db8:cebd:8e40:1c2b:9f3a:44de:1",
};

const FAILED_TEXT = "–.–.–.–";

const SHORTCUT_HINT = "press C to copy plain · R for CIDR";

const DEFAULT_TITLE = document.title;

const FETCH_TIMEOUT_MS = 15_000;
const REFRESH_MIN_MS = 10_000;

const TIMING = {
  v4: { duration: 900, charDuration: 380 },
  v6: { duration: 1200, charDuration: 260 },
};

// Width measured at this size becomes the em multiplier behind --adv4/--adv6.
const RULER_PX = 100;

const ipBtn = document.getElementById("ip");
const ipText = document.getElementById("ip-text");
const ipLabel = document.getElementById("ip-label");
const metaEl = document.getElementById("meta");
const metaText = document.getElementById("meta-text");
const statusEl = document.getElementById("status");
const heroEl = document.querySelector(".hero");

const rootStyle = getComputedStyle(document.documentElement);
const EXIT_MS = parseFloat(rootStyle.getPropertyValue("--ip-exit")) || 0;
const EASE = rootStyle.getPropertyValue("--ease").trim() || "ease-out";
const ENTER_MS = 220;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  ip: "",
  family: "v4",
  failed: false,
  copyable: false,
  meta: "",
};

const params = new URLSearchParams(location.search);
const live = !["v4", "v6", "fail"].some((p) => params.has(p));

function timeoutSignal(ms) {
  if (AbortSignal.timeout) return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

async function fetchIP() {
  if (params.has("fail")) throw new Error("forced failure");
  if (params.has("v6")) return PLACEHOLDER_IP.v6;
  if (params.has("v4")) return PLACEHOLDER_IP.v4;

  const res = await fetch("/ip", {
    cache: "no-store",
    signal: timeoutSignal(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`/ip responded ${res.status}`);
  const ip = (await res.text()).trim();
  if (!isAddress(ip)) throw new Error("/ip returned no address");
  return ip;
}

function setCopyable(copyable) {
  state.copyable = copyable;
  if (copyable) ipBtn.dataset.copyable = "";
  else delete ipBtn.dataset.copyable;
}

function dropPointerFocus(e) {
  if (e.detail > 0) e.currentTarget.blur();
}

let announceTimer;
function announce(message) {
  clearTimeout(announceTimer);
  statusEl.textContent = "";
  announceTimer = setTimeout(() => {
    statusEl.textContent = message;
  }, 100);
}

let metaToken = 0;
let metaRevertTimer;
let metaAnim;

function setMeta(text) {
  clearTimeout(metaRevertTimer);
  metaToken++;
  metaAnim?.cancel();
  delete metaEl.dataset.copied;
  state.meta = text;
  metaText.textContent = text;
}

function swapMeta(text, copied) {
  const token = ++metaToken;
  const shift = reduced.matches ? 0 : 3;
  const now = getComputedStyle(metaText);
  const from = { opacity: now.opacity, translate: now.translate };
  metaAnim?.cancel();
  metaAnim = metaText.animate(
    [from, { opacity: 0, translate: `0 ${-shift}px` }],
    {
      duration: EXIT_MS,
      easing: "cubic-bezier(0.4, 0, 1, 1)",
      fill: "forwards",
    },
  );
  metaAnim.finished.then(
    () => {
      if (token !== metaToken) return;
      metaText.textContent = text;
      if (copied) metaEl.dataset.copied = "";
      else delete metaEl.dataset.copied;
      metaAnim.cancel();
      // Touch devices hide the hint in CSS; end where CSS will leave it.
      const target = getComputedStyle(metaText).opacity;
      metaAnim = metaText.animate(
        [
          { opacity: 0, translate: `0 ${shift}px` },
          { opacity: target, translate: "0 0" },
        ],
        { duration: ENTER_MS, easing: EASE },
      );
    },
    () => {},
  );
}

function flashMeta(text, copied = true) {
  clearTimeout(metaRevertTimer);
  swapMeta(text, copied);
  metaRevertTimer = setTimeout(() => swapMeta(state.meta, false), 1500);
}

let copyTimer;
async function copyValue(text, confirmText, announceText, format) {
  if (!state.copyable) return;

  const ok = await copyText(text);
  clearTimeout(copyTimer);
  if (ok) {
    ipBtn.dataset.copied = "";
    copyTimer = setTimeout(() => {
      delete ipBtn.dataset.copied;
    }, 1500);
  } else {
    delete ipBtn.dataset.copied;
  }
  flashMeta(ok ? confirmText : "copy failed", ok);
  announce(ok ? announceText : "Copy failed");
  if (ok && typeof window.mlz?.track === "function") {
    window.mlz.track("copy", { format });
  }
}

function copyIP() {
  return copyValue(
    state.ip,
    "copied to clipboard",
    "IP address copied",
    "plain",
  );
}

function copyCIDR() {
  const cidr = toCIDR(state.ip, state.family);
  return copyValue(cidr, `copied ${cidr}`, "IP address copied as CIDR", "cidr");
}

ipBtn.addEventListener("click", dropPointerFocus);
ipBtn.addEventListener("click", copyIP);

document.addEventListener("keydown", (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;

  const t = e.target;
  if (
    t instanceof HTMLElement &&
    (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))
  ) {
    return;
  }

  // `key` can be missing on synthetic keydowns (e.g. Chrome autofill).
  const key = e.key?.toLowerCase();
  if (key === "c") {
    e.preventDefault();
    copyIP();
  } else if (key === "r") {
    e.preventDefault();
    copyCIDR();
  }
});

const rulerBox = document.createElement("span");
rulerBox.className = "ip-display";
rulerBox.setAttribute("aria-hidden", "true");
rulerBox.style.cssText =
  "position:absolute;left:-9999px;top:0;visibility:hidden;" +
  `font-size:${RULER_PX}px;height:auto;max-width:none;padding:0;`;

const ruler = document.createElement("span");
ruler.className = "ip-text";
ruler.style.cssText = "flex-wrap:nowrap;max-width:none;";
rulerBox.appendChild(ruler);
heroEl.appendChild(rulerBox);

function advanceOf(version, cells) {
  rulerBox.dataset.version = version;
  ruler.replaceChildren(...groupCells(cells));
  return ruler.getBoundingClientRect().width / RULER_PX;
}

const gridAdvance = (text, version) => advanceOf(version, buildCells(text));

function twoLineAdvance(text) {
  const parts = text.match(/[^.:]*[.:]|[^.:]+$/g);
  const widths = parts.map((part) => gridAdvance(part, "v6"));
  const total = widths.reduce((a, b) => a + b, 0);
  let best = total;
  let head = 0;
  for (let i = 0; i < widths.length - 1; i++) {
    head += widths[i];
    best = Math.min(best, Math.max(head, total - head));
  }
  return best;
}

function shownValue() {
  if (state.failed) return { text: FAILED_TEXT, size: "v4" };
  return { text: state.ip, size: state.family };
}

function measureAdvances() {
  const value = shownValue();
  const advance = gridAdvance(value.text, value.size);
  const showingV6 = value.size === "v6";

  const set = (name, val) => heroEl.style.setProperty(name, val.toFixed(4));

  heroEl.dataset.v6 = showingV6 ? "address" : "none";
  if (showingV6) {
    set("--adv6", advance);
    set("--adv6h", twoLineAdvance(value.text));
  } else {
    set("--adv4", advance);
    heroEl.style.removeProperty("--adv6");
    heroEl.style.removeProperty("--adv6h");
  }
}

function show(timing) {
  const { text, size } = shownValue();
  ipBtn.dataset.version = size;
  measureAdvances();
  return scramble(ipText, text, timing);
}

function render(ip, { changed = false } = {}) {
  state.ip = ip;
  state.family = familyOf(ip);
  state.failed = false;

  ipBtn.classList.remove("is-failed");
  ipBtn.removeAttribute("aria-disabled");
  setCopyable(true);
  ipLabel.textContent = `Copy IP address ${ip}`;
  document.title = `${ip} · ip.mlz.no`;
  show(TIMING[state.family]);

  if (changed) {
    state.meta = SHORTCUT_HINT;
    flashMeta("address changed");
    announce(`Your IP address changed to ${ip}`);
  } else {
    setMeta(SHORTCUT_HINT);
  }
}

function renderFailure() {
  state.failed = true;
  setCopyable(false);
  ipBtn.classList.add("is-failed");
  ipBtn.setAttribute("aria-disabled", "true");
  ipBtn.dataset.version = "v4";
  ipLabel.textContent = "IP address unavailable";
  document.title = DEFAULT_TITLE;
  measureAdvances();
  setMeta("no route · can't see you from here");
  scramble(ipText, FAILED_TEXT, TIMING.v4);
  announce("Could not determine your IP address");
}

let lastCheck = 0;
let checking = false;
let checkId = 0;

function check() {
  const id = ++checkId;
  checking = true;
  lastCheck = performance.now();
  return fetchIP()
    .then(
      (ip) => {
        if (id !== checkId) return;
        if (state.failed || ip !== state.ip) {
          render(ip, { changed: state.ip !== "" });
        }
      },
      () => {
        // A failed recheck keeps the last address; the next one may succeed.
        if (id === checkId && !state.ip && !state.failed) renderFailure();
      },
    )
    .finally(() => {
      if (id === checkId) checking = false;
    });
}

function refresh() {
  if (!live || document.hidden) return;
  if (!state.failed) {
    if (checking || performance.now() - lastCheck < REFRESH_MIN_MS) return;
  }
  check();
}

function boot() {
  const fontsReady = document.fonts?.ready ?? Promise.resolve();
  check().then(() => fontsReady.then(measureAdvances));

  document.addEventListener("visibilitychange", refresh);
  addEventListener("online", refresh);
  navigator.connection?.addEventListener?.("change", refresh);
}

boot();
