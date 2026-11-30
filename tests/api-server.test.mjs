import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

async function loadServerApi(environment, response) {
  const calls = [];
  const source = (await readFile(new URL("../src/lib/api-server.js", import.meta.url), "utf8"))
    .replace(/^import .*;\r?\n/gm, "").replace("export const apiServer", "const apiServer");
  const context = vm.createContext({
    process: { env: { NODE_ENV: environment } },
    cookies: async () => ({ get: () => ({ value: "test-token" }) }),
    fetch: async (url, options) => { calls.push({ url, options }); return response; },
  });
  vm.runInContext(source + "\nthis.apiServer = apiServer;", context);
  return { request: context.apiServer, calls };
}

test("versioned requests use the shared environment URL, cookie token, and no legacy API key", async () => {
  for (const [environment, origin] of [["development", "http://localhost:8000"], ["production", "https://app.intercocina.com"]]) {
    const { request, calls } = await loadServerApi(environment, Response.json({ data: [] }));
    await request("v1/quotes", { cache: "no-store" });
    assert.equal(calls[0].url, `${origin}/api/v1/quotes`);
    assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
    assert.ok(!Object.hasOwn(calls[0].options.headers, "X-API-KEY"));
    assert.equal(calls[0].options.cache, "no-store");
  }
});

test("legacy server requests retain existing authentication headers", async () => {
  const { request, calls } = await loadServerApi("development", Response.json({ id: 7 }));
  await request("user");
  assert.equal(calls[0].url, "http://localhost:8000/api/user");
  assert.ok(calls[0].options.headers["X-API-KEY"]);
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
});

test("server API preserves validation details and handles empty success responses", async () => {
  const invalid = await loadServerApi("development", Response.json({ errors: { "lines.0.quantity": ["Invalid quantity"] } }, { status: 422 }));
  await assert.rejects(invalid.request("v1/quotes", { method: "POST" }), error => error.status === 422 && error.errors["lines.0.quantity"][0] === "Invalid quantity");
  const empty = await loadServerApi("development", new Response(null, { status: 204 }));
  assert.equal(await empty.request("v1/quotes/1", { method: "DELETE" }), null);
});
