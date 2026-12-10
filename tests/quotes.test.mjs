import assert from "node:assert/strict";
import test from "node:test";
import { buildQuotePayload, editorLineFromSnapshot, quoteArticleDimensions, quoteEditorTotals, quoteMoney, QuoteValidationError } from "../src/lib/quotes.mjs";
import { createQuoteGateway, isSameOriginQuoteRequest, sanitizeQuoteInput } from "../src/lib/quotes-server.mjs";

const article = { id: 12, reference: "CAB005001", designation: "Caisson", price: "118.97", height: "800.00", tariffs: [{ id: 2, reference: "CAB005001", price: "0.00" }] };
const savedLine = { id: 11, article_id: 12, tariff_id: 2, reference: "CAB005001", designation: "Caisson", tariff_reference: "CAB005001", quantity: "2.000", unit_price: "150.00", discount_percent: "10.00", tax_rate: "20.00", height: "800.00", width: null, depth: "330.00", thickness: "16.00" };
const quote = { id: 1, client_id: 7, quote_number: "DEV-TEST", status: "draft", quote_date: "2026-11-30", valid_until: null, notes: "Projet", lines: [savedLine], total_excl_tax: "270.00", total_tax: "54.00", total_incl_tax: "324.00" };
const input = { quote_date: "2026-11-30", lines: [{ article_id: 12, quantity: "2" }] };

test("editor totals update with quantity, apply saved rates, and use half-up line rounding", () => {
  const result = quoteEditorTotals([{ ...editorLineFromSnapshot(savedLine), quantity: "3" }]);
  assert.deepEqual(result.quote, { total_excl_tax: "405.00", total_tax: "81.00", total_incl_tax: "486.00" });
  assert.equal(result.defaultRates, false);
  const rounded = quoteEditorTotals([{ article: { id: 1, price: "0.05" }, quantity: "0.1", tariffId: "" }]);
  assert.equal(rounded.quote.total_excl_tax, "0.01");
  assert.equal(rounded.defaultRates, true);
});

test("editor totals preserve zero tariffs and do not treat missing prices as free", () => {
  const free = quoteEditorTotals([{ article, tariffId: "2", quantity: "2" }]);
  assert.equal(free.quote.total_incl_tax, "0.00");
  const missing = quoteEditorTotals([{ article: { id: 1 }, quantity: "1", tariffId: "" }]);
  assert.equal(missing.missing, true);
  assert.equal(missing.quote.total_incl_tax, null);
  const invalid = quoteEditorTotals([{ article, quantity: "", tariffId: "" }]);
  assert.equal(invalid.missing, true);
  assert.equal(quoteEditorTotals([]).quote.total_incl_tax, "0.00");
});

test("editor uses authoritative saved totals until amount-affecting lines change", () => {
  const saved = { ...quote, total_incl_tax: "325.00" };
  const lines = [editorLineFromSnapshot(savedLine)];
  assert.equal(quoteEditorTotals(lines, saved).quote.total_incl_tax, "325.00");
  assert.equal(quoteEditorTotals(lines, saved).estimated, false);
  const changed = quoteEditorTotals([{ ...lines[0], quantity: "3" }], saved);
  assert.equal(changed.quote.total_incl_tax, "486.00");
  assert.equal(changed.estimated, true);
  assert.equal(quoteEditorTotals([], saved).quote.total_incl_tax, "0.00");
});

test("article dimensions display height before width, including zero and missing values", () => {
  assert.equal(quoteArticleDimensions({ height: "800.00", width: "450.00" }), "800 × 450 mm");
  assert.equal(quoteArticleDimensions({ height: 0, width: null }), "0 × — mm");
});

test("bulk article selection retains each line and enforces the 100-line limit", () => {
  const lines = Array.from({ length: 100 }, (_, index) => ({ article: { ...article, id: index + 1 }, tariffId: "", quantity: "1", dimensions: {} }));
  const payload = buildQuotePayload({ date: "2026-11-30", lines });
  assert.equal(payload.lines.length, 100);
  assert.equal(payload.lines[99].article_id, 100);
  assert.throws(() => buildQuotePayload({ date: "2026-11-30", lines: [...lines, lines[0]] }), QuoteValidationError);
});

test("same-origin mutation checks support canonicalized local hosts and reject foreign origins", () => {
  assert.equal(isSameOriginQuoteRequest("http://127.0.0.1:3104", "http://localhost:3104/api/client-quotes/quotes", "127.0.0.1:3104"), true);
  assert.equal(isSameOriginQuoteRequest("https://shop.example.test", "https://internal.example/api/client-quotes/quotes", "shop.example.test"), true);
  for (const origin of [null, "null", "https://untrusted.test", "http://shop.example.test", "https://shop.example.test.evil.test"]) {
    assert.equal(isSameOriginQuoteRequest(origin, "https://shop.example.test/api/client-quotes/quotes", "shop.example.test"), false);
  }
});

function gateway(responses = []) {
  const calls = [];
  return { calls, api: createQuoteGateway({ userId: 7, requestApi: async (endpoint, options) => {
    calls.push({ endpoint, url: new URL(endpoint, "https://backend.example.test/api/"), options });
    const next = responses.shift();
    assert.ok(next, "Unexpected backend request");
    if (next.status >= 400) throw Object.assign(new Error("API error"), { status: next.status, errors: next.body?.errors || {} });
    return next.body ?? next;
  } }) };
}

test("new quote payload omits prices, identity, and optional default rates and dimensions", () => {
  const payload = buildQuotePayload({ date: "2026-11-30", validUntil: "", notes: " Projet ", lines: [{ article, tariffId: "", quantity: "0.125", dimensions: {} }] });
  assert.deepEqual(payload.lines[0], { article_id: 12, tariff_id: null, quantity: "0.125" });
  assert.equal(payload.notes, "Projet");
  assert.equal(Object.hasOwn(payload, "quote_date"), false);
  assert.equal(Object.hasOwn(payload, "valid_until"), false);
  assert.ok(!Object.hasOwn(payload, "client_id"));
});

test("zero prices, zero dimensions, explicit null, and matching tariffs remain valid", () => {
  const payload = buildQuotePayload({ date: "2026-11-30", lines: [{ article, tariffId: "2", quantity: "1", dimensions: { height: "0", width: "" } }] });
  assert.equal(payload.lines[0].height, "0");
  assert.equal(payload.lines[0].width, null);
  assert.equal(payload.lines[0].tariff_id, 2);
  assert.ok(quoteMoney("0.00").includes("0"));
});

test("draft edits retain IDs and rates only when saved article and tariff identities match", () => {
  const line = editorLineFromSnapshot(savedLine);
  const original = buildQuotePayload({ date: "2026-11-30", lines: [line] }).lines[0];
  assert.equal(original.id, 11);
  assert.equal(original.discount_percent, "10.00");
  assert.equal(original.tax_rate, "20.00");
  const replaced = buildQuotePayload({ date: "2026-11-30", lines: [{ ...line, tariffId: "" }] }).lines[0];
  assert.ok(!Object.hasOwn(replaced, "id"));
  assert.ok(!Object.hasOwn(replaced, "discount_percent"));
});

test("continued editing uses the latest saved line IDs and snapshots on the next save", () => {
  const responseLine = { ...savedLine, id: 19, quantity: "3.000", unit_price: "155.00", discount_percent: "12.00" };
  const continuedLine = { ...editorLineFromSnapshot(responseLine), quantity: "4" };
  const payload = buildQuotePayload({ date: "2026-11-30", lines: [continuedLine] });
  assert.equal(payload.lines[0].id, 19);
  assert.equal(payload.lines[0].quantity, "4");
  assert.equal(payload.lines[0].discount_percent, "12.00");
  assert.equal(continuedLine.article.price, "155.00");
});

test("invalid precision, negative dimensions, and unrelated tariffs are rejected", () => {
  const row = { article, tariffId: "", quantity: "1", dimensions: {} };
  for (const changes of [{ lines: [] }, { lines: [{ ...row, quantity: "0" }] }, { lines: [{ ...row, quantity: "1.0001" }] }, { lines: [{ ...row, dimensions: { width: "-1" } }] }, { lines: [{ ...row, tariffId: "99" }] }]) {
    assert.throws(() => buildQuotePayload({ date: "2026-11-30", lines: [row], ...changes }), QuoteValidationError);
  }
});

test("gateway calls the shared server client without feature flags or a separate base URL", async () => {
  const { api, calls } = gateway([{ data: [], meta: {} }]);
  await api.handle({ method: "GET", path: "quotes" });
  assert.ok(calls[0].endpoint.startsWith("v1/quotes?"));
});

test("gateway binds lists to the session owner and delegates backend authentication to apiServer", async () => {
  const { api, calls } = gateway([{ data: [quote], links: { next: "https://untrusted.test" }, meta: { current_page: 1, last_page: 2 } }]);
  const response = await api.handle({ method: "GET", path: "quotes", query: new URLSearchParams({ client_id: "99", page: "2", search: "DEV" }) });
  assert.equal(calls[0].url.searchParams.get("client_id"), "7");
  assert.equal(calls[0].url.searchParams.get("page"), "2");
  assert.ok(!Object.hasOwn(calls[0].options.headers, "Authorization"));
  assert.ok(!Object.hasOwn(calls[0].options.headers, "X-API-KEY"));
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.cache, "no-store");
  assert.ok(!Object.hasOwn(response.body, "links"));
});

test("multiple list records can omit lines as documented", async () => {
  const { lines, ...header } = quote;
  assert.equal(lines.length, 1);
  const { api } = gateway([{ data: [header, { ...header, id: 2 }], meta: { current_page: 1, last_page: 1 } }]);
  const response = await api.handle({ method: "GET", path: "quotes" });
  assert.equal(response.body.data.length, 2);
  assert.ok(!Object.hasOwn(response.body.data[1], "lines"));
});

test("cross-client detail, list, edit and duplication are rejected before a write", async () => {
  for (const operation of [{ method: "GET", path: "quotes/1" }, { method: "PUT", path: "quotes/1", body: input }, { method: "POST", path: "quotes/1/duplicate" }]) {
    const { api, calls } = gateway([{ data: { ...quote, client_id: 99 } }]);
    await assert.rejects(api.handle(operation), error => error.status === 404);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.method, "GET");
  }
  const { api } = gateway([{ data: [quote, { ...quote, id: 2, client_id: 99 }], meta: {} }]);
  await assert.rejects(api.handle({ method: "GET", path: "quotes" }), error => error.status === 404);
});

test("gateway forces quote client and strips supplied prices, rates, statuses and creators", async () => {
  const { api, calls } = gateway([{ data: quote }]);
  await api.handle({ method: "POST", path: "quotes", body: { ...input, client_id: 99, status: "accepted", created_by: 99, total_incl_tax: 0, lines: [{ article_id: 12, quantity: "2", unit_price: 0, discount_percent: 100, tax_rate: 0 }] } });
  const payload = JSON.parse(calls[0].options.body);
  assert.equal(payload.client_id, 7);
  assert.deepEqual(payload.lines[0], { article_id: 12, tariff_id: null, quantity: "2" });
  assert.ok(!Object.hasOwn(payload, "status"));
  assert.ok(!Object.hasOwn(payload, "total_incl_tax"));
  assert.ok(!Object.hasOwn(payload, "created_by"));
});

test("draft updates preserve authoritative snapshot rates and full replacement line IDs", async () => {
  const { api, calls } = gateway([{ data: quote }, { data: { ...quote, lines: [{ ...savedLine, id: 19 }] } }]);
  const response = await api.handle({ method: "PUT", path: "quotes/1", body: { ...input, lines: [{ ...input.lines[0], id: 11, tariff_id: 2, discount_percent: 100, tax_rate: 0, width: null }] } });
  const payload = JSON.parse(calls[1].options.body);
  assert.equal(payload.lines[0].discount_percent, "10.00");
  assert.equal(payload.lines[0].tax_rate, "20.00");
  assert.equal(payload.lines[0].width, null);
  assert.equal(response.body.data.lines[0].id, 19);
});

test("locked edits and foreign or mismatched saved line IDs never reach update", async () => {
  const locked = gateway([{ data: { ...quote, status: "sent" } }]);
  await assert.rejects(locked.api.handle({ method: "PUT", path: "quotes/1", body: input }), error => error.status === 403);
  assert.equal(locked.calls.length, 1);
  for (const line of [{ id: 99, article_id: 12, quantity: "1" }, { id: 11, article_id: 12, tariff_id: null, quantity: "1" }]) {
    assert.throws(() => sanitizeQuoteInput({ ...input, lines: [line] }, 7, quote), error => error.status === 422);
  }
});

test("article search keeps only eligible tariffs and public editor fields", async () => {
  const { api } = gateway([{ data: [{ ...article, internal_note: "private", tariffs: [...article.tariffs, { id: 3, reference: "OTHER", price: "1" }] }] }]);
  const response = await api.handle({ method: "GET", path: "articles", query: new URLSearchParams({ search: "CAB" }) });
  assert.equal(response.body.data[0].tariffs.length, 1);
  assert.ok(!Object.hasOwn(response.body.data[0], "internal_note"));
});

function articleBatch(firstId, count, page, total, perPage = 100) {
  return { data: Array.from({ length: count }, (_, index) => ({ ...article, id: firstId + index })), meta: { current_page: page, last_page: Math.ceil(total / perPage), total, per_page: perPage } };
}

test("article pagination assembles 300 results and retains total/filter metadata", async () => {
  const { api, calls } = gateway([articleBatch(1, 100, 1, 650), articleBatch(101, 100, 2, 650), articleBatch(201, 100, 3, 650)]);
  const result = await api.handle({ method: "GET", path: "articles", query: new URLSearchParams({ search: "CAB", page: "1", per_page: "300" }) });
  assert.equal(result.body.data.length, 300);
  assert.equal(result.body.data[299].id, 300);
  assert.deepEqual(result.body.meta, { current_page: 1, per_page: 300, last_page: 3, total: 650, from: 1, to: 300 });
  assert.deepEqual(calls.map(call => call.url.searchParams.get("page")), ["1", "2", "3"]);
  assert.ok(calls.every(call => call.url.searchParams.get("search") === "CAB" && call.url.searchParams.get("per_page") === "100"));
});

test("article pagination maps later UI pages without repeats and stops at the final partial page", async () => {
  const middle = gateway([articleBatch(301, 100, 4, 650), articleBatch(401, 100, 5, 650), articleBatch(501, 100, 6, 650)]);
  const result = await middle.api.handle({ method: "GET", path: "articles", query: new URLSearchParams({ search: "CAB", page: "2" }) });
  assert.equal(result.body.data[0].id, 301);
  assert.equal(result.body.data[299].id, 600);
  const last = gateway([articleBatch(601, 50, 7, 650)]);
  const final = await last.api.handle({ method: "GET", path: "articles", query: new URLSearchParams({ search: "CAB", page: "3" }) });
  assert.equal(last.calls.length, 1);
  assert.equal(final.body.data.length, 50);
  assert.equal(final.body.meta.to, 650);
});

test("article pagination handles a backend that caps pages below the requested batch size", async () => {
  const { api, calls } = gateway([articleBatch(1, 50, 1, 340, 50), articleBatch(51, 50, 2, 340, 50), articleBatch(101, 50, 3, 340, 50), articleBatch(151, 50, 4, 340, 50), articleBatch(201, 50, 5, 340, 50), articleBatch(251, 50, 6, 340, 50)]);
  const result = await api.handle({ method: "GET", path: "articles", query: new URLSearchParams({ search: "CAB" }) });
  assert.equal(result.body.data.length, 300);
  assert.equal(calls.length, 6);
  assert.equal(result.body.meta.last_page, 2);
  const later = gateway([articleBatch(151, 50, 4, 340, 50), articleBatch(301, 40, 7, 340, 50)]);
  const last = await later.api.handle({ method: "GET", path: "articles", query: new URLSearchParams({ search: "CAB", page: "2" }) });
  assert.equal(last.body.data[0].id, 301);
  assert.equal(last.body.data.length, 40);
  assert.equal(last.body.meta.to, 340);
});

test("article pagination rejects invalid pages before sending catalogue requests", async () => {
  const { api, calls } = gateway();
  for (const page of ["0", "-1", "1.5", "NaN", String(Number.MAX_SAFE_INTEGER)]) {
    await assert.rejects(api.handle({ method: "GET", path: "articles", query: new URLSearchParams({ search: "CAB", page }) }), error => error.status === 422);
  }
  assert.equal(calls.length, 0);
});

test("sending a draft checks ownership and forwards only the sent transition", async () => {
  const sent = { ...quote, status: "sent" };
  const { api, calls } = gateway([{ data: quote }, { data: sent }]);
  const result = await api.handle({ method: "POST", path: "quotes/1/status", body: { status: "sent", client_id: 99 } });
  assert.equal(result.body.data.status, "sent");
  assert.equal(calls[1].url.pathname, "/api/v1/quotes/1/status");
  assert.deepEqual(JSON.parse(calls[1].options.body), { status: "sent" });
  for (const record of [{ ...quote, client_id: 99 }, sent, { ...quote, lines: [] }]) {
    const denied = gateway([{ data: record }]);
    await assert.rejects(denied.api.handle({ method: "POST", path: "quotes/1/status", body: { status: "sent" } }));
    assert.equal(denied.calls.length, 1);
  }
});

test("backend validation errors remain actionable and unsupported administrative routes are blocked", async () => {
  const { api } = gateway([{ status: 422, body: { message: "Validation failed", errors: { "lines.0.quantity": ["Invalid quantity"] } } }]);
  await assert.rejects(api.handle({ method: "POST", path: "quotes", body: input }), error => error.status === 422 && error.errors["lines.0.quantity"][0] === "Invalid quantity");
  const blocked = gateway();
  await assert.rejects(blocked.api.handle({ method: "POST", path: "quotes/1/status", body: { status: "accepted" } }), error => error.status === 404);
  await assert.rejects(blocked.api.handle({ method: "GET", path: "clients" }), error => error.status === 404);
  assert.equal(blocked.calls.length, 0);
});

test("client payloads leave quote dates to Laravel and discard supplied date fields", () => {
 const payload = buildQuotePayload({ notes: "Test", lines: [{ article, quantity: "1", tariffId: "", dimensions: {} }] });
 assert.equal(Object.hasOwn(payload, "quote_date"), false);
 assert.equal(Object.hasOwn(payload, "valid_until"), false);
 const created = sanitizeQuoteInput({ ...input, quote_date: "1990-01-01", valid_until: "2099-01-01" }, 7);
 const updated = sanitizeQuoteInput({ ...input, quote_date: "1990-01-01", valid_until: "2099-01-01" }, 7, quote);
 for (const value of [created, updated]) {
  assert.equal(Object.hasOwn(value, "quote_date"), false);
  assert.equal(Object.hasOwn(value, "valid_until"), false);
 }
});
