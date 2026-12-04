export function familyOf(ip) {
  return ip.includes(":") ? "v6" : "v4";
}

export function expandV6(ip) {
  let s = ip.toLowerCase();
  const v4 = s.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number);
    s = `${s.slice(0, -v4[0].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = s.includes("::") ? s.split("::") : [s, null];
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const fill = tail === null ? [] : Array(8 - h.length - t.length).fill("0");
  return [...h, ...fill, ...t].map((g) => g.padStart(4, "0")).join(":");
}

export function formatIP(ip, family, format) {
  if (format === "plain") return ip;
  if (family === "v6") return expandV6(ip);
  const [radix, width] = format === "hex" ? [16, 2] : [2, 8];
  return ip
    .split(".")
    .map((o) => Number(o).toString(radix).padStart(width, "0"))
    .join(".");
}

export function toCIDR(ip, family) {
  return `${ip}/${family === "v6" ? 128 : 32}`;
}
