import { describe, expect, it } from "vitest";
import { parseTrustProxyHops } from "../../src/utils/trustProxy";

describe("parseTrustProxyHops", () => {
  it("defaults to 0 when unset or blank", () => {
    expect(parseTrustProxyHops(undefined)).toBe(0);
    expect(parseTrustProxyHops("  ")).toBe(0);
  });
  it("accepts non-negative integers", () => {
    expect(parseTrustProxyHops("0")).toBe(0);
    expect(parseTrustProxyHops("2")).toBe(2);
  });
  it("rejects invalid values", () => {
    for (const v of ["-1", "1.5", "true", "abc", "1e2"]) {
      expect(parseTrustProxyHops(v)).toBeNull();
    }
  });
});
