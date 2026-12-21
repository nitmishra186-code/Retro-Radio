const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after, before, test } = require("node:test");
const { createApp } = require("./app");
const routes = require("./routes/retroRadioRoutes");

let server;
let baseUrl;

before(async () => {
  routes.resetLiveStation();
  server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    server.close();
    await once(server, "close");
  }
});

test("standalone root redirects to the preserved Retro Radio page and serves its assets", async () => {
  const redirect = await fetch(baseUrl, { redirect: "manual" });
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("location"), "/retro-radio/");

  const page = await fetch(`${baseUrl}/retro-radio/`);
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.match(html, /Retro Radio — Old Songs, Timeless Memories\./);
  assert.equal((html.match(/<audio\b/g) || []).length, 1);
  assert.doesNotMatch(html, /<iframe\b|<video\b/);

  const wallpaper = await fetch(`${baseUrl}/retro-radio/rainy-market-background.png`);
  assert.equal(wallpaper.status, 200);
  assert.match(wallpaper.headers.get("content-type"), /image\/png/);

  const worker = await fetch(`${baseUrl}/retro-radio/sw.js`);
  assert.equal(worker.status, 200);
  const workerScript = await worker.text();
  assert.match(workerScript, /retro-radio-shell-v31/);
  assert.match(workerScript, /["']\.\/["']/);
});

test("standalone catalogue returns all categories and preserves metadata-only safeguards", async () => {
  const response = await fetch(`${baseUrl}/api/retro-radio/catalog`);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.categories.length, 14);
  assert.ok(result.songs.length >= 55);
  assert.ok(result.songs.filter((song) => song.folderSource).length >= 50);
  assert.ok(result.songs.filter((song) => song.folderSource)
    .every((song) => song.audioSource?.url?.includes("/library/folder/audio/")));

  const category = await fetch(`${baseUrl}/api/retro-radio/catalog?category=2010s-memories`);
  const filtered = await category.json();
  assert.equal(filtered.songs.length, 4);
  assert.ok(filtered.songs.every((song) => song.categories.includes("2010s-memories")));
});

test("live radio and listener endpoints retain their existing contract", async () => {
  const health = await fetch(`${baseUrl}/api/health`);
  assert.deepEqual(await health.json(), { success: true, service: "retro-radio" });

  const initial = await fetch(`${baseUrl}/api/retro-radio/live`);
  const initialData = await initial.json();
  assert.equal(initialData.track.id, "g0eO74UmRBs");

  const heartbeat = await fetch(`${baseUrl}/api/retro-radio/listeners/heartbeat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionKey: "standalone_listener_12345" })
  });
  assert.equal(heartbeat.status, 200);
  assert.equal((await heartbeat.json()).listenerCount, 1);

  const advance = await fetch(`${baseUrl}/api/retro-radio/live/advance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ videoId: "g0eO74UmRBs" })
  });
  assert.equal(advance.status, 200);
  assert.equal((await advance.json()).track.id, "284Ov7ysmfA");

  const stale = await fetch(`${baseUrl}/api/retro-radio/live/advance`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ videoId: "g0eO74UmRBs" })
  });
  assert.equal(stale.status, 409);
});

test("cancelled uploader routes are not present in the independent app", async () => {
  const response = await fetch(`${baseUrl}/api/retro-radio/admin/uploads`, { method: "POST" });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    success: false,
    message: "API endpoint not found."
  });
});
