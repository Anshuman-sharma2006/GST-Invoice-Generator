import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";

test("CORS allows configured frontend origins and omits the header for others", async () => {
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/cors-test";
  process.env.JWT_SECRET = "test-secret-with-more-than-thirty-two-characters";
  process.env.WEB_ORIGIN = "https://gst-invoice-generator-pink-five.vercel.app,http://localhost:3000";
  process.env.NODE_ENV = "test";

  const { app } = await import("./app");
  const server = app.listen(0);
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}/api/summary`;

  try {
    const allowed = await fetch(url, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "GET",
      },
    });
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal(allowed.headers.get("access-control-allow-credentials"), "true");

    const unlisted = await fetch(url, {
      method: "OPTIONS",
      headers: {
        Origin: "https://unlisted.example",
        "Access-Control-Request-Method": "GET",
      },
    });
    assert.equal(unlisted.headers.get("access-control-allow-origin"), null);
  } finally {
    server.close();
    await once(server, "close");
  }
});
