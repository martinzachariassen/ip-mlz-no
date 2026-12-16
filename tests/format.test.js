import { describe, expect, test } from "bun:test";
import { familyOf, isAddress, toCIDR } from "../public/js/format.js";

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

describe("isAddress", () => {
  test("accepts IPv4 and IPv6 addresses", () => {
    expect(isAddress("203.0.113.42")).toBe(true);
    expect(isAddress("2001:0db8:0000:0000:0000:0000:0000:0001")).toBe(true);
    expect(isAddress("2001:db8::1")).toBe(true);
    expect(isAddress("::1")).toBe(true);
    expect(isAddress("::ffff:192.0.2.128")).toBe(true);
    expect(isAddress("0000:0000:0000:0000:0000:ffff:192.0.2.128")).toBe(true);
  });

  test("rejects anything else", () => {
    expect(isAddress("")).toBe(false);
    expect(isAddress("deadbeef")).toBe(false);
    expect(isAddress("not an address")).toBe(false);
    expect(isAddress("Error: 502 Bad Gateway")).toBe(false);
    expect(isAddress("<!doctype html><title>Error</title>")).toBe(false);
    expect(isAddress("203.0.113.42\n203.0.113.43")).toBe(false);
    expect(isAddress(`2001:db8::${":1".repeat(20)}`)).toBe(false);
    expect(isAddress("1".repeat(4000))).toBe(false);
  });
});
