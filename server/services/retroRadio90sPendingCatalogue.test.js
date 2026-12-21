const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const pendingPath = path.join(__dirname, "../data/retroRadio90sPendingCatalogue.json");
const pending = JSON.parse(fs.readFileSync(pendingPath, "utf8"));
const serviceSource = fs.readFileSync(path.join(__dirname, "retroRadioService.js"), "utf8");

test("90s candidates stay pending and contain no fabricated YouTube identifiers", () => {
  assert.equal(pending.status, "pending_verification");
  assert.equal(pending.publishable, false);
  assert.equal(pending.songs.length, 30);
  assert.equal(new Set(pending.songs.map((song) => song.candidateKey)).size, 30);
  const categorySlugs = new Set(pending.categories.map((category) => category.slug));
  assert.equal(pending.verificationDefaults.youtubeEmbeddability, "unverified");
  assert.ok(pending.pendingVerificationFields.includes("original release year"));
  assert.ok(pending.songs.every((song) =>
    song.year >= 1990 &&
    song.year <= 1999 &&
    song.videoId === null &&
    song.sourceUrl === null &&
    song.sourceChannel === null &&
    song.playabilityStatus === "unverified" &&
    song.metadataStatus === "pending_verification" &&
    song.categories.every((slug) => categorySlugs.has(slug))
  ));
});

test("pending 90s candidates are not included in the published fallback catalogue", () => {
  assert.doesNotMatch(serviceSource, /retroRadio90sPendingCatalogue/);
  assert.match(serviceSource, /const FALLBACK_SONGS = \[/);
});

test("YRF-checked DDLJ credits are recorded without publishing the candidates", () => {
  const candidates = new Map(pending.songs.map((song) => [song.candidateKey, song]));
  const yrfAlbumUrl = "https://www.yashrajfilms.com/music/dilwale-dulhania-le-jayenge";
  const tujheDekha = candidates.get("ddlj-tujhe-dekha-to");
  const zaraSaJhoom = candidates.get("ddlj-zara-sa-jhoom-loon-main");

  assert.deepEqual(tujheDekha.artists, ["Kumar Sanu", "Lata Mangeshkar"]);
  assert.equal(tujheDekha.metadataEvidence.sourceUrl, yrfAlbumUrl);
  assert.equal(tujheDekha.videoId, null);
  assert.equal(tujheDekha.metadataStatus, "pending_verification");

  assert.equal(zaraSaJhoom.metadataEvidence.sourceUrl, yrfAlbumUrl);
  assert.match(zaraSaJhoom.metadataEvidence.note, /does not list Abhijeet/);
  assert.equal(zaraSaJhoom.videoId, null);
  assert.equal(zaraSaJhoom.metadataStatus, "pending_verification");
});
