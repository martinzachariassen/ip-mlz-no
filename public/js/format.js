export function familyOf(ip) {
  return ip.includes(":") ? "v6" : "v4";
}

export function toCIDR(ip, family) {
  return `${ip}/${family === "v6" ? 128 : 32}`;
}
