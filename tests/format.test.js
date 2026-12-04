import { describe, expect, test } from "bun:test";
import { familyOf, toCIDR } from "../public/js/format.js";

describe("familyOf", () => {
  test("tells IPv4 from IPv6", () => {
    expect(familyOf("203.0.113.42")).toBe("v4");
    expect(familyOf("2001:db8::1")).toBe("v6");
    expect(familyOf("::ffff:192.0.2.128")).toBe("v6");
  });
});

describe("toCIDR", () => {
  test("a single host is /32 or /128", () => {
    expect(toCIDR("203.0.113.42", "v4")).toBe("203.0.113.42/32");
    expect(toCIDR("2001:db8::1", "v6")).toBe("2001:db8::1/128");
  });
});
