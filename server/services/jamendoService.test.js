const assert = require("node:assert/strict");
const { test } = require("node:test");
const { normalizeJamendoTrack, searchJamendoTracks, discoverJamendoTracks } = require("./jamendoService");
const { getStreamSource } = require("../../public/retro-radio/jamendoPlayer");

const track = { id: "123", name: "Example", artist_name: "Example Artist", duration: 180,
  audio: "https://prod-1.storage.jamendo.com/?trackid=123&format=mp32",
  audiodownload: "https://prod-1.storage.jamendo.com/download/track/123/mp32/",
  shareurl: "https://www.jamendo.com/track/123", license_ccurl: "http://creativecommons.org/licenses/by/4.0/" };

test("Jamendo metadata uses the streaming field and retains attribution", () => {
  const result = normalizeJamendoTrack(track);
  assert.equal(result.audioUrl, track.audio);
  assert.equal(result.trackUrl, track.shareurl);
  assert.equal(result.licenseUrl, "https://creativecommons.org/licenses/by/4.0/");
  assert.equal(getStreamSource(result).url, track.audio);
  assert.equal(Object.hasOwn(result, "audiodownload"), false);
  assert.equal(normalizeJamendoTrack({ ...track, audio: "" }), null);
  assert.equal(normalizeJamendoTrack({ ...track, license_ccurl: "" }), null);
});

test("Jamendo search handles duplicate results and provider errors", async () => {
  const results = await searchJamendoTracks("ambient", "test-client", async (url) => {
    assert.equal(url.pathname, "/v3.0/tracks/");
    assert.equal(url.searchParams.get("include"), "licenses");
    return { ok: true, json: async () => ({ headers: { status: "success", code: 0 }, results: [track, track] }) };
  });
  assert.equal(results.length, 1);
  await assert.rejects(searchJamendoTracks("ambient", "test-client", async () => ({
    ok: true, json: async () => ({ headers: { status: "failed", code: 11, error_message: "Application suspended" } })
  })), { message: "jamendo_api_error", providerCode: 11 });
});

test("discovery requests recent releases and featured genres using the tracks API", async () => {
  const requests = [];
  const respond = async (url) => {
    requests.push(url);
    return { ok: true, json: async () => ({ headers: { status: "success", code: 0 },
      results: [track, { ...track, id: "456" }] }) };
  };
  assert.equal((await discoverJamendoTracks("recent", "test-client", respond)).length, 1);
  await discoverJamendoTracks("jazz", "test-client", respond);
  assert.equal(requests[0].searchParams.get("order"), "releasedate_desc");
  assert.equal(requests[1].searchParams.get("tags"), "jazz");
  assert.equal(requests[1].searchParams.get("featured"), "1");
  assert.throws(() => discoverJamendoTracks("unknown", "test-client", respond));
});
