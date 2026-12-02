import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
function worker({ offline = false, cacheFailure = false } = {}) {
  const handlers = new Map(), deleted = [], opened = [], notifications = [], requests = [];
  let claimed = false, skipped = false;
  const response = new Response("online build");
  runInNewContext(source, {
    URL, Response, Date,
    self: {
      location: { origin: "https://rockmundo.uk" },
      addEventListener: (name, fn) => handlers.set(name, fn),
      skipWaiting: async () => { skipped = true; },
      clients: {
        claim: async () => { claimed = true; },
        matchAll: async () => [],
        openWindow: async (url) => opened.push(url),
      },
      registration: { showNotification: async (...args) => notifications.push(args) },
    },
    caches: {
      keys: async () => {
        if (cacheFailure) throw new Error("storage unavailable");
        return ["rockmundo-shell-v4", "rockmundo-shell-v2", "unrelated-cache", "rockmundo-shell-other"];
      },
      delete: async (key) => deleted.push(key),
    },
    fetch: async (request, options) => {
      requests.push({ request, options });
      if (offline) throw new Error("network unavailable");
      return response;
    },
  });
  const dispatch = (name, fields = {}) => {
    let pending;
    handlers.get(name)({ ...fields, waitUntil: (p) => { pending = p; }, respondWith: (p) => { pending = p; } });
    return pending;
  };
  const navigate = (path, options = {}) => dispatch("fetch", {
    request: { url: new URL(path, "https://rockmundo.uk").href, method: "GET", mode: "navigate", ...options },
  });
  return { dispatch, navigate, deleted, opened, notifications, requests, response,
    claimed: () => claimed, skipped: () => skipped };
}

test("offline mobile launch returns a standalone non-cacheable screen, including deep links", async () => {
  const w = worker({ offline: true });
  for (const path of ["/mobile?source=pwa", "/mobile/gig-day", "/mobile/conversation/example"]) {
    const response = await w.navigate(path);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(response.headers.get("content-type"), /text\/html/);
    const html = await response.text();
    assert.match(html, /Connection unavailable/);
    assert.match(html, /href="\/mobile"/);
    assert.doesNotMatch(html, /<script|<img|example/);
  }
});

test("online navigation returns the server response and requests revalidation", async () => {
  const w = worker();
  assert.equal(await w.navigate("/mobile"), w.response);
  assert.equal(w.requests[0].options.cache, "no-cache");
});

test("assets, APIs, foreign origins, writes, desktop and auth are not intercepted", () => {
  const w = worker({ offline: true });
  for (const [path, options] of [
    ["/assets/main.js", { mode: "cors" }],
    ["/mobile/api", { mode: "cors" }],
    ["/mobile", { method: "POST" }],
    ["https://example.com/mobile", {}],
    ["/mobile-other", {}], ["/auth", {}], ["/", {}],
  ]) assert.equal(w.navigate(path, options), undefined);
  assert.equal(w.requests.length, 0);
});

test("installation needs no network and activation deletes only old owned caches", async () => {
  const w = worker({ offline: true });
  await w.dispatch("install");
  await w.dispatch("activate");
  assert.equal(w.skipped(), true);
  assert.equal(w.claimed(), true);
  assert.deepEqual(w.deleted, ["rockmundo-shell-v4", "rockmundo-shell-v2"]);
  assert.equal(w.requests.length, 0);
});

test("cache storage failure does not prevent worker activation", async () => {
  const w = worker({ cacheFailure: true });
  await w.dispatch("activate");
  assert.equal(w.claimed(), true);
});

test("notification clicks retain mobile routes and reject malformed or foreign URLs", async () => {
  const w = worker();
  for (const url of ["/mobile/inbox", "https://example.com/mobile", "http://[", "/auth"]) {
    await w.dispatch("notificationclick", { notification: { close() {}, data: { url } } });
  }
  assert.deepEqual(w.opened, ["https://rockmundo.uk/mobile/inbox", ...Array(3).fill("https://rockmundo.uk/mobile")]);
});

test("background push still displays notifications and ignores expired payloads", async () => {
  const w = worker();
  await w.dispatch("push", { data: { json: () => ({ title: "Reminder", url: "/mobile/inbox" }) } });
  await w.dispatch("push", { data: { json: () => ({ expiresAt: Date.now() - 1000 }) } });
  assert.equal(w.notifications.length, 1);
  assert.equal(w.notifications[0][0], "Reminder");
  assert.equal(w.notifications[0][1].data.url, "/mobile/inbox");
});
