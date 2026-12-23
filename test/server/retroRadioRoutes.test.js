const assert = require("node:assert/strict");
const express = require("express");
const { test } = require("node:test");
const routes = require("../../server/routes/retroRadioRoutes");
const { getFallbackCatalogue, getFallbackCategorySongs } = require("../../server/services/retroRadioService");

function responseFixture() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    set(name, value) { this.headers[name] = value; return this; },
    json(body) { this.body = body; return this; }
  };
}

function routeMatch(routePath, pathname) {
  const names = [];
  const source = routePath.split("/").map((part) => {
    if (part.startsWith(":")) {
      names.push(part.slice(1));
      return "([^/]+)";
    }
    return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("/");
  const match = pathname.match(new RegExp(`^${source}/?$`));
  return match ? Object.fromEntries(names.map((name, index) => [name, decodeURIComponent(match[index + 1])])) : null;
}

async function request(path, method = "GET", body) {
  const url = new URL(path, "http://retro.test");
  const selected = routes.stack.find((layer) =>
    layer.route &&
    layer.route.methods[method.toLowerCase()] &&
    routeMatch(layer.route.path, url.pathname) !== null
  );
  assert.ok(selected, `No ${method} route for ${url.pathname}`);
  const req = {
    app: { locals: { pool: null } },
    method,
    body: body || {},
    query: Object.fromEntries(url.searchParams.entries()),
    params: routeMatch(selected.route.path, url.pathname)
  };
  const res = responseFixture();
  for (const layer of selected.route.stack) {
    await new Promise((resolve, reject) => {
      let advanced = false;
      try {
        Promise.resolve(layer.handle(req, res, () => { advanced = true; resolve(); }))
          .then(() => { if (!advanced) resolve(); }, reject);
      } catch (error) {
        reject(error);
      }
    });
    if (res.body) break;
  }
  return res;
}

test("Retro Radio fallback catalogue is curated and deduplicated", () => {
  const catalogue = getFallbackCatalogue();
  assert.equal(new Set(catalogue.songs.map((song) => song.id)).size, catalogue.songs.length);
  assert.equal(catalogue.songs.length, 5);
  assert.ok(catalogue.categories.some((category) => category.slug === "90s-golden"));
  assert.equal(getFallbackCategorySongs("90s-golden").length, 0);
  assert.ok(catalogue.songs.every((song) => song.sourceName && song.sourceUrl && song.availability === "available"));
});

test("Retro Radio catalogue is authoritative to the local folder and has no metadata fallbacks", async () => {
  const response = await request("/catalog", "GET");
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.source, "folder-library");
  assert.ok(response.body.songs.every((song) => song.folderSource === true));
  assert.ok(response.body.songs.every((song) => typeof song.filename === "string"));
  assert.equal(new Set(response.body.songs.map((song) => song.filename)).size, response.body.songs.length);
  assert.equal(response.headers["Cache-Control"], "no-store");

  const categories = getFallbackCatalogue().categories;
  assert.equal(categories.length, 14);
  for (const category of categories) {
    const filtered = await request(`/catalog?category=${encodeURIComponent(category.slug)}`, "GET");
    assert.equal(filtered.statusCode, 200);
    assert.ok(filtered.body.songs.every((song) => song.categories.includes(category.slug)));
    if (category.slug === "evergreen") {
      assert.ok(filtered.body.songs.length >= getFallbackCategorySongs(category.slug).length);
    }
  }
});

test("Live station advances only the shared track and listener heartbeat counts sessions", async () => {
  routes.resetLiveStation();
  const first = await request("/live", "GET");
  assert.equal(first.body.track.id, "g0eO74UmRBs");

  const heartbeat = await request("/listeners/heartbeat", "POST", {
    sessionKey: "retro_listener_123456"
  });
  assert.equal(heartbeat.body.listenerCount, 1);
  assert.equal(heartbeat.headers["Cache-Control"], "no-store");

  const advanced = await request("/live/advance", "POST", { videoId: "g0eO74UmRBs" });
  assert.equal(advanced.statusCode, 200);
  assert.equal(advanced.body.track.id, "284Ov7ysmfA");

  const stale = await request("/live/advance", "POST", { videoId: "g0eO74UmRBs" });
  assert.equal(stale.statusCode, 409);
});

test("Jamendo search reports missing client configuration", async () => {
  const previousKey = process.env.JAMENDO_CLIENT_ID;
  delete process.env.JAMENDO_CLIENT_ID;
  try {
    const response = await request("/jamendo/search?q=ambient", "GET");
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.code, "jamendo_client_id_missing");
  } finally {
    if (previousKey !== undefined) process.env.JAMENDO_CLIENT_ID = previousKey;
  }
});

test("Jamendo discovery validates categories and reports missing configuration", async () => {
  const previous = process.env.JAMENDO_CLIENT_ID;
  delete process.env.JAMENDO_CLIENT_ID;
  try {
    assert.equal((await request("/jamendo/discover?category=unknown")).statusCode, 400);
    const response = await request("/jamendo/discover?category=recent");
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.code, "jamendo_client_id_missing");
    assert.ok(routes.stack.some((layer) => layer.route?.path === "/discover"));
  } finally {
    if (previous === undefined) delete process.env.JAMENDO_CLIENT_ID;
    else process.env.JAMENDO_CLIENT_ID = previous;
  }
});

test("discovery coalesces requests, caches metadata, and reports provider failures", async () => {
  const previous = process.env.JAMENDO_CLIENT_ID;
  const originalFetch = global.fetch;
  process.env.JAMENDO_CLIENT_ID = "test-client";
  let calls = 0;
  global.fetch = async (url) => {
    calls++;
    if (url.searchParams.get("tags") === "jazz") {
      return { ok: true, json: async () => ({ headers: { status: "failed", code: 11 } }) };
    }
    return { ok: true, json: async () => ({ headers: { status: "success", code: 0 }, results: [{
      id: "321", name: "Example", artist_name: "Artist", duration: 120,
      audio: "https://prod-1.storage.jamendo.com/?trackid=321",
      shareurl: "https://www.jamendo.com/track/321", license_ccurl: "https://creativecommons.org/licenses/by/4.0/"
    }] }) };
  };
  try {
    const [first, second] = await Promise.all([
      request("/jamendo/discover?category=world"), request("/jamendo/discover?category=world")
    ]);
    assert.equal(first.body.tracks.length, 1);
    assert.deepEqual(first.body.tracks, second.body.tracks);
    assert.equal(calls, 1);
    await request("/jamendo/discover?category=world");
    assert.equal(calls, 1);
    const failed = await request("/jamendo/discover?category=jazz");
    assert.equal(failed.statusCode, 502);
    assert.match(failed.body.message, /suspended/);
  } finally {
    global.fetch = originalFetch;
    if (previous === undefined) delete process.env.JAMENDO_CLIENT_ID;
    else process.env.JAMENDO_CLIENT_ID = previous;
  }
});
