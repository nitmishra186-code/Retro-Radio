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

test("Retro Radio discovery endpoint rejects missing YouTube credentials", async () => {
  const previousKey = process.env.YOUTUBE_API_KEY;
  delete process.env.YOUTUBE_API_KEY;
  try {
    const response = await request("/discover?q=Kumar%20Sanu", "GET");
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.code, "youtube_api_key_missing");
  } finally {
    if (previousKey !== undefined) process.env.YOUTUBE_API_KEY = previousKey;
  }
});
