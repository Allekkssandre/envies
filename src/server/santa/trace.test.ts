import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { networkOf } = await import("./trace");

describe("networkOf", () => {
  it("garde le /24 d'une adresse IPv4", () => {
    expect(networkOf("82.64.12.200")).toBe("82.64.12");
  });

  it("garde le /64 d'une adresse IPv6, abrégée ou non", () => {
    expect(networkOf("2a01:e0a:1f2:3b40:1111:2222:3333:4444")).toBe("2a01:e0a:1f2:3b40");
    expect(networkOf("2a01:e0a::1")).toBe("2a01:e0a:0:0");
    expect(networkOf("2A01:E0A:1F2:3B40::7")).toBe("2a01:e0a:1f2:3b40");
  });
});
