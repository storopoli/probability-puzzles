import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { after, before, describe, it } from "node:test";
import { runInNewContext } from "node:vm";

import { build } from "../scripts/build.mjs";

const SCOPE = "https://example.test/probability-puzzles/";

/** Run the service worker against caches and a network made of plain maps. */
function startWorker(source, names = []) {
  const stores = new Map(names.map((name) => [name, new Map()]));
  const listeners = {};
  const network = { isDown: false, requests: [] };
  const keyOf = (request) => new URL(request.url ?? request, SCOPE).href;
  const cacheOf = (store) => ({
    async addAll(requests) {
      for (const request of requests) store.set(keyOf(request), await fetch(request));
    },
    put: async (key, response) => void store.set(keyOf(key), response),
    match: async (key) => store.get(keyOf(key)),
  });
  async function fetch(request) {
    if (network.isDown) throw new TypeError("offline");
    network.requests.push(request);
    const body = `body of ${new URL(keyOf(request)).pathname}`;
    const response = { status: network.status ?? 200, type: "basic", body };
    return { ...response, clone: () => response };
  }
  const self = {
    addEventListener: (type, listener) => (listeners[type] = listener),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    location: new URL("sw.js", SCOPE),
  };
  runInNewContext(source, {
    self,
    fetch,
    URL,
    Promise,
    Response: class {
      constructor(body, options) {
        Object.assign(this, { body, ...options });
      }
    },
    Request: class {
      constructor(url, options) {
        Object.assign(this, { url: new URL(url, SCOPE).href, ...options });
      }
    },
    caches: {
      open: async (name) => {
        if (!stores.has(name)) stores.set(name, new Map());
        return cacheOf(stores.get(name));
      },
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
    },
  });

  async function send(type, event = {}) {
    const work = [];
    let answer;
    listeners[type]({
      ...event,
      waitUntil: (promise) => work.push(promise),
      respondWith: (promise) => (answer = promise),
    });
    const response = await answer;
    await Promise.all(work);
    return response;
  }
  const get = (path, method = "GET") =>
    send("fetch", { request: { url: new URL(path, SCOPE).href, method } });
  return { stores, network, send, get };
}

describe("service worker", () => {
  let dist;
  let source;
  let version;
  before(async () => {
    dist = await build(mkdtempSync(join(tmpdir(), "probability-puzzles-sw-")));
    source = readFileSync(join(dist, "sw.js"), "utf8");
    version = source.match(/const VERSION = "(\w+)"/)[1];
  });
  after(() => rmSync(dist, { recursive: true, force: true }));

  it("keeps every file but the proof's fonts and what has no use offline", () => {
    const list = JSON.parse(source.match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);
    const files = readdirSync(dist, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => posix.relative(dist, join(entry.parentPath, entry.name)));
    const kept = list.map((url) => url.slice(2).replace(/(^|\/)$/, "$1index.html"));
    assert.deepEqual(
      files.filter((file) => !kept.includes(file)).sort(),
      [
        "CNAME",
        "fonts/OFL.txt",
        "fonts/stix-two-math.woff2",
        "fonts/stix-two-text-italic.woff2",
        "fonts/stix-two-text.woff2",
        "noscript.css",
        "sw.js",
      ],
    );
    assert.deepEqual(kept.filter((file) => !files.includes(file)), []);
  });

  it("has a version that follows the contents", async () => {
    assert.match(version, /^[0-9a-f]{12}$/);
    const again = await build(mkdtempSync(join(tmpdir(), "probability-puzzles-sw-")));
    assert.equal(readFileSync(join(again, "sw.js"), "utf8"), source);
    rmSync(again, { recursive: true });
  });

  it("installs past the browser's own cache, then serves offline", async () => {
    const worker = startWorker(source);
    await worker.send("install");
    assert.ok(worker.network.requests.every(({ cache }) => cache === "reload"));
    worker.network.isDown = true;
    for (const path of ["./", "./monty-hall/", "./monty-hall/?seed=42&host=guesses", "./lib/rng.js"]) {
      const { pathname } = new URL(path, SCOPE);
      assert.equal((await worker.get(path)).body, `body of ${pathname}`);
    }
    assert.equal((await worker.get("./nowhere/")).status, 503);
  });

  it("asks the network first and keeps one copy of a page for all seeds", async () => {
    const worker = startWorker(source);
    await worker.get("./monty-hall/?seed=1");
    await worker.get("./monty-hall/?seed=2");
    assert.equal(worker.network.requests.length, 2);
    const store = worker.stores.get(`probability-puzzles-${version}`);
    assert.deepEqual([...store.keys()], [`${SCOPE}monty-hall/`]);
  });

  it("does not keep errors", async () => {
    const worker = startWorker(source);
    worker.network.status = 404;
    assert.equal((await worker.get("./typo/")).status, 404);
    assert.equal(worker.stores.get(`probability-puzzles-${version}`).size, 0);
  });

  it("keeps the proof's fonts on first use, across versions", async () => {
    const worker = startWorker(source, ["probability-puzzles-old", "stoic-quotes-v3"]);
    await worker.get("./fonts/stix-two-math.woff2");
    await worker.send("activate");
    assert.deepEqual([...worker.stores.keys()].sort(), ["probability-puzzles-fonts", "stoic-quotes-v3"]);
    worker.network.isDown = true;
    assert.match((await worker.get("./fonts/stix-two-math.woff2")).body, /math/);
  });

  it("leaves other origins and other methods alone", async () => {
    const worker = startWorker(source);
    assert.equal(await worker.get("https://doi.org/x"), undefined);
    assert.equal(await worker.get("./", "POST"), undefined);
  });
});
