import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

async function client(request) {
  const source = (await readFile(new URL("../src/services/quotes.js", import.meta.url), "utf8"))
    .replace(/^import .*;\r?\n/gm, "").replace("export async function quoteRequest", "async function quoteRequest");
  const context = vm.createContext({ api: { request } });
  vm.runInContext(source + "\nthis.quoteRequest = quoteRequest;", context);
  return context.quoteRequest;
}

test("quote browser requests use shared api with the same-origin ownership gateway", async () => {
  const calls = [];
  const request = await client(async options => { calls.push(options); return { status: 201, data: { data: { id: 1 } } }; });
  const body = { lines: [{ article_id: 12, quantity: 2 }] };
  const result = await request("quotes", { method: "POST", body });
  assert.equal(result.data.id, 1);
  assert.equal(calls[0].url, "/api/client-quotes/quotes");
  assert.equal(calls[0].baseURL, "");
  assert.equal(calls[0].data, body);
  assert.equal(calls[0].headers["X-API-KEY"], undefined);
});

test("quote browser requests preserve validation errors and cancellations", async () => {
  const invalid = await client(async () => { throw { response: { status: 422, data: { message: "Invalid quote", errors: { "lines.0.quantity": ["Invalid quantity"] } } } }; });
  await assert.rejects(invalid("quotes", { method: "POST", body: {} }), error => error.status === 422 && error.errors["lines.0.quantity"][0] === "Invalid quantity");
  const cancellation = { code: "ERR_CANCELED" };
  const cancelled = await client(async () => { throw cancellation; });
  await assert.rejects(cancelled("quotes"), error => error === cancellation);
});
