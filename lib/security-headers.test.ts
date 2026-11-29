import assert from "node:assert/strict";
import { describe, it } from "node:test";
import nextConfig, { contentSecurityPolicy } from "../next.config";

describe("site security headers", () => {
  it("sends the browser protection headers on every path", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((rule) => rule.source === "/:path*");
    assert.ok(all);
    const headers = Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
    assert.equal(headers["X-Frame-Options"], "DENY");
    assert.equal(headers["X-Content-Type-Options"], "nosniff");
    assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.equal(headers["Strict-Transport-Security"], "max-age=63072000; includeSubDomains");
    assert.match(headers["Permissions-Policy"], /camera=\(\)/);
    assert.equal(headers["Content-Security-Policy"], contentSecurityPolicy);
  });

  it("blocks framing, plugins and off-site form posts", () => {
    for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "form-action 'self'", "base-uri 'self'"]) {
      assert.ok(contentSecurityPolicy.includes(directive), directive);
    }
  });
});
