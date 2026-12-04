import { describe, expect, test } from "bun:test";
import { expandV6, familyOf, formatIP, toCIDR } from "../public/js/format.js";

describe("familyOf", () => {
  test("tells IPv4 from IPv6", () => {
    expect(familyOf("203.0.113.42")).toBe("v4");
    expect(familyOf("2001:db8::1")).toBe("v6");
    expect(familyOf("::ffff:192.0.2.128")).toBe("v6");
  });
});

describe("expandV6", () => {
  test.each([
    ["2001:db8::1", "2001:0db8:0000:0000:0000:0000:0000:0001"],
    ["::1", "0000:0000:0000:0000:0000:0000:0000:0001"],
    ["::", "0000:0000:0000:0000:0000:0000:0000:0000"],
    ["fe80::", "fe80:0000:0000:0000:0000:0000:0000:0000"],
    ["2001:DB8::A", "2001:0db8:0000:0000:0000:0000:0000:000a"],
    [
      "2001:db8:cebd:8e40:1c2b:9f3a:44de:1",
      "2001:0db8:cebd:8e40:1c2b:9f3a:44de:0001",
    ],
    ["::ffff:192.0.2.128", "0000:0000:0000:0000:0000:ffff:c000:0280"],
  ])("%s", (ip, want) => {
    expect(expandV6(ip)).toBe(want);
  });
});

describe("formatIP", () => {
  test("plain is the address as given", () => {
    expect(formatIP("203.0.113.42", "v4", "plain")).toBe("203.0.113.42");
    expect(formatIP("2001:db8::1", "v6", "plain")).toBe("2001:db8::1");
  });

  test("IPv4 in hex keeps the dots, two digits an octet", () => {
    expect(formatIP("203.0.113.42", "v4", "hex")).toBe("cb.00.71.2a");
    expect(formatIP("10.0.0.1", "v4", "hex")).toBe("0a.00.00.01");
  });

  test("IPv4 in binary is eight bits an octet", () => {
    expect(formatIP("203.0.113.42", "v4", "bin")).toBe(
      "11001011.00000000.01110001.00101010",
    );
  });

  test("IPv6 in hex is fully expanded", () => {
    expect(formatIP("2001:db8::1", "v6", "hex")).toBe(
      "2001:0db8:0000:0000:0000:0000:0000:0001",
    );
  });
});

describe("toCIDR", () => {
  test("a single host is /32 or /128", () => {
    expect(toCIDR("203.0.113.42", "v4")).toBe("203.0.113.42/32");
    expect(toCIDR("2001:db8::1", "v6")).toBe("2001:db8::1/128");
  });
});
