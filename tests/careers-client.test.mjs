import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

async function client(post) {
  const source = (await readFile(new URL("../src/services/careers.js", import.meta.url), "utf8"))
    .replace(/^import .*;\r?\n/gm, "").replace("export function sendCareerApplication", "function sendCareerApplication");
  const context = vm.createContext({ api: { post } });
  vm.runInContext(source + "\nthis.sendCareerApplication = sendCareerApplication;", context);
  return context.sendCareerApplication;
}

test("careers uses api.post with FormData and browser-generated multipart headers", async () => {
  const body = new FormData();
  const signal = new AbortController().signal;
  const send = await client(async (path, data, options) => {
    assert.equal(path, "careers/applications");
    assert.equal(data, body);
    assert.equal(options.baseURL, "https://backend.example/api/");
    assert.equal(options.signal, signal);
    assert.equal(options.headers.Accept, "application/json");
    for (const header of ["Content-Type", "Authorization", "X-API-KEY"]) assert.equal(options.headers[header], false);
    assert.equal(options.withCredentials, false);
    assert.ok(options.validateStatus(422));
    assert.ok(options.validateStatus(429));
    return { status: 201, data: { id: 12 } };
  });
  assert.equal((await send("https://backend.example/", body, { signal })).data.id, 12);
});

test("careers accepts an origin or API base and falls back to shared API configuration", async () => {
  const send = await client(async (path, body, options) => options.baseURL);
  for (const base of ["http://localhost:8000", "http://localhost:8000/", "http://localhost:8000/api", "http://localhost:8000/api/"]) {
    assert.equal(await send(base, new FormData()), "http://localhost:8000/api/");
  }
  assert.equal(await send(undefined, new FormData()), undefined);
});

test("careers preserves Axios validation responses and propagates network failures", async () => {
  const invalid = { status: 422, data: { errors: { email: ["Adresse invalide"] } } };
  const send = await client(async () => invalid);
  assert.equal(await send(undefined, new FormData()), invalid);
  const failure = new Error("Network error");
  const offline = await client(async () => { throw failure; });
  await assert.rejects(offline(undefined, new FormData()), error => error === failure);
});

test("shared API interceptor honors explicit authentication opt-out", async () => {
  const source = (await readFile(new URL("../src/lib/api.js", import.meta.url), "utf8"))
    .replace(/^import .*;\r?\n/gm, "").replace("export const api", "const api");
  let interceptor;
  const context = vm.createContext({
    axios: { create: () => ({ interceptors: { request: { use: fn => { interceptor = fn; } } } }) },
    process: { env: { NODE_ENV: "development" } },
    window: { localStorage: {} }, localStorage: { getItem: () => "fixture-token" },
  });
  vm.runInContext(source, context);
  assert.equal(interceptor({ headers: { Authorization: false } }).headers.Authorization, false);
  assert.equal(interceptor({ headers: {} }).headers.Authorization, "Bearer fixture-token");
});
