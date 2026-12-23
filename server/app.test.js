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
  assert.match(html, /jamendo-search-form/);
  assert.doesNotMatch(html, /<iframe\b|<video\b|youtube-surface/);

  const wallpaper = await fetch(`${baseUrl}/retro-radio/assets/rainy-night-market-fallback.jpg`);
  assert.equal(wallpaper.status, 200);
  assert.match(wallpaper.headers.get("content-type"), /image\/jpeg/);

  const worker = await fetch(`${baseUrl}/retro-radio/sw.js`);
  assert.equal(worker.status, 200);
  const workerScript = await worker.text();
  assert.match(workerScript, /retro-radio-shell-v44/);
  for (const world of ["desi-market", "rainy-evening", "night-drive", "radio-room", "safar", "golden-memories", "city-nights"]) {
    const image = await fetch(`${baseUrl}/retro-radio/assets/worlds/${world}.jpg`);
    assert.equal(image.status, 200);
    assert.match(image.headers.get("content-type"), /image\/jpeg/);
    assert.match(workerScript, new RegExp(`assets/worlds/${world}\\.jpg`));
  }
  assert.match(workerScript, /["']\.\/["']/);
});

test("standalone catalogue returns all categories and preserves metadata-only safeguards", async () => {
  const response = await fetch(`${baseUrl}/api/retro-radio/catalog`);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.categories.length, 14);
  assert.ok(result.songs.length >= 5);
  assert.equal(result.songs.filter((song) => song.folderSource).length, 36);
  assert.ok(result.songs.filter((song) => song.folderSource)
    .every((song) => song.audioSource?.url?.includes("/library/folder/audio/")));

  const firstFolderSong = result.songs.find((song) => song.folderSource);
  for (const song of result.songs.filter((item) => item.folderSource)) {
    const stream = await fetch(`${baseUrl}${song.audioSource.url}`, { headers: { Range: "bytes=0-31" } });
    assert.equal(stream.status, 206);
    assert.equal((await stream.arrayBuffer()).byteLength, 32);
  }
  const range = await fetch(`${baseUrl}${firstFolderSong.audioSource.url}`, { headers: { Range: "bytes=0-31" } });
  assert.equal(range.status, 206);
  assert.match(range.headers.get("content-range"), /^bytes 0-31\/\d+$/);
  assert.equal((await range.arrayBuffer()).byteLength, 32);

  const category = await fetch(`${baseUrl}/api/retro-radio/catalog?category=2010s-memories`);
  const filtered = await category.json();
  assert.equal(filtered.songs.length, 0);
});

test("Jamendo search validates input and reports missing configuration", async () => {
  const invalid = await fetch(`${baseUrl}/api/retro-radio/jamendo/search?q=a`);
  assert.equal(invalid.status, 400);
  if (!process.env.JAMENDO_CLIENT_ID || process.env.JAMENDO_CLIENT_ID.startsWith("replace_")) {
    const response = await fetch(`${baseUrl}/api/retro-radio/jamendo/search?q=ambient`);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "jamendo_client_id_missing");
  }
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

test("community chat validates messages and protects moderation and pinned announcements", async () => {
  const sessionKey = "chat_test_session_123456789";
  const messageResponse = await fetch(`${baseUrl}/api/retro-radio/chat/messages`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionKey, name: "Listener", text: "Hello from the room" })
  });
  assert.equal(messageResponse.status, 201);
  const message = (await messageResponse.json()).message;
  assert.equal(message.name, "Listener");
  assert.equal(typeof message.at, "string");

  const invalid = await fetch(`${baseUrl}/api/retro-radio/chat/messages`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionKey, name: "", text: "" })
  });
  assert.equal(invalid.status, 400);
  const links = await fetch(`${baseUrl}/api/retro-radio/chat/messages`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionKey, name: "Listener", text: "www.example.com" })
  });
  assert.equal(links.status, 400);
  const reservedName = await fetch(`${baseUrl}/api/retro-radio/chat/messages`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionKey, name: "Retro Radio", text: "hello" })
  });
  assert.equal(reservedName.status, 400);
  assert.equal((await fetch(`${baseUrl}/api/retro-radio/chat/moderation`)).status, 403);

  const previousToken = process.env.RETRO_RADIO_ADMIN_TOKEN;
  process.env.RETRO_RADIO_ADMIN_TOKEN = "test-only-admin-secret";
  try {
    const headers = { Authorization: "Bearer test-only-admin-secret", "Content-Type": "application/json" };
    const report = await fetch(`${baseUrl}/api/retro-radio/chat/reports`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionKey, messageId: message.id })
    });
    assert.equal(report.status, 201);
    const announcement = await fetch(`${baseUrl}/api/retro-radio/chat/announcements`, {
      method: "POST", headers,
      body: JSON.stringify({ text: "A pinned note", pinned: true })
    });
    assert.equal(announcement.status, 201);
    assert.equal((await announcement.json()).message.pinned, true);
    const moderation = await fetch(`${baseUrl}/api/retro-radio/chat/moderation`, { headers });
    assert.equal((await moderation.json()).reports[0].messageId, message.id);
    const removed = await fetch(`${baseUrl}/api/retro-radio/chat/messages/${message.id}`, { method: "DELETE", headers });
    assert.equal(removed.status, 200);
  } finally {
    if (previousToken === undefined) delete process.env.RETRO_RADIO_ADMIN_TOKEN;
    else process.env.RETRO_RADIO_ADMIN_TOKEN = previousToken;
  }
});

test("cancelled uploader routes are not present in the independent app", async () => {
  const response = await fetch(`${baseUrl}/api/retro-radio/admin/uploads`, { method: "POST" });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    success: false,
    message: "API endpoint not found."
  });
});

test("policy pages are served with their current policy headings", async () => {
  const privacy = await fetch(`${baseUrl}/retro-radio/privacy.html`);
  const terms = await fetch(`${baseUrl}/retro-radio/terms.html`);
  assert.equal(privacy.status, 200);
  assert.match(await privacy.text(), /Privacy Policy/);
  assert.equal(terms.status, 200);
  assert.match(await terms.text(), /Terms of Service/);
});
