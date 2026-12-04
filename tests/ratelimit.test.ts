import { describe, expect, it } from "vitest";
import { clientId, rateLimit } from "@/lib/ratelimit";

describe("rate limiter", () => {
  it("allows up to the limit then blocks", () => {
    const id = `test-${Math.random()}`;
    expect(rateLimit(id, 3, 10_000).ok).toBe(true);
    expect(rateLimit(id, 3, 10_000).ok).toBe(true);
    expect(rateLimit(id, 3, 10_000).ok).toBe(true);
    const blocked = rateLimit(id, 3, 10_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });

  it("uses the forwarded IP", () => {
    const req = new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } });
    expect(clientId(req)).toBe("1.2.3.4");
  });
});
