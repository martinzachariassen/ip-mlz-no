export function familyOf(ip) {
  return ip.includes(":") ? "v6" : "v4";
}

export function toCIDR(ip, family) {
  return `${ip}/${family === "v6" ? 128 : 32}`;
}

const MAX_ADDRESS_LENGTH = 45;

export function isAddress(text) {
  return (
    text.length <= MAX_ADDRESS_LENGTH &&
    /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f.]*:[0-9a-f:.]*)$/i.test(text)
  );
}
