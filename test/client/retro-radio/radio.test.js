const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const { getAuthorizedAudioSource } = require("../../../public/retro-radio/audioSource");
const { createRadioQueue } = require("../../../public/retro-radio/radioQueue");
const { getFallbackCatalogue } = require("../../../server/services/retroRadioService");

const radioDirectory = path.resolve(__dirname, "../../../public/retro-radio");
const html = fs.readFileSync(path.join(radioDirectory, "index.html"), "utf8");
const script = fs.readFileSync(path.join(radioDirectory, "radio.js"), "utf8");
const css = fs.readFileSync(path.join(radioDirectory, "radio.css"), "utf8");
const audioSourceScript = fs.readFileSync(path.join(radioDirectory, "audioSource.js"), "utf8");
const serviceWorker = fs.readFileSync(path.join(radioDirectory, "sw.js"), "utf8");
const manifest = fs.readFileSync(path.join(radioDirectory, "manifest.webmanifest"), "utf8");

function licensedTrack(overrides = {}) {
  return {
    id: "song-1",
    availability: "available",
    audioSource: {
      url: "https://audio.example.test/song.m4a",
      mimeType: "audio/mp4",
      license: {
        verified: true,
        reference: "LIC-2026-001",
        permittedUsageModes: ["interactive"],
        approvedTerritories: ["IN"],
        territoryAuthorized: true,
        validFrom: "2026-01-01T00:00:00Z",
        validUntil: "2027-01-01T00:00:00Z"
      }
    },
    ...overrides
  };
}

function createRadioHarness(catalogue) {
  const elements = new Map();
  const storage = new Map();
  const document = {
    body: {
      dataset: {},
      classList: {
        values: new Set(),
        toggle(name, enabled) {
          if (enabled) this.values.add(name);
          else this.values.delete(name);
        },
        add(name) {
          this.values.add(name);
        },
        remove(name) {
          this.values.delete(name);
        }
      }
    },
    addEventListener() {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, createElement(id));
      return elements.get(id);
    }
  };
  const window = {
    RetroRadioQueue: { createRadioQueue },
    RetroRadioAudioSource: { getAuthorizedAudioSource },
    location: { origin: "http://localhost:5180" },
    sessionStorage: {
      getItem(key) { return storage.get(key) || null; },
      setItem(key, value) { storage.set(key, value); }
    },
    localStorage: {
      getItem() { return null; },
      setItem() {}
    },
    addEventListener() {},
    clearTimeout,
    setTimeout,
    clearInterval,
    setInterval() { return 1; }
  };
  let fetchCount = 0;
  const context = {
    document,
    window,
    console: { error() {} },
    fetch: async () => {
      fetchCount += 1;
      return { ok: true, json: async () => catalogue };
    },
    clearTimeout,
    setTimeout
  };
  vm.runInNewContext(script, context);

  return {
    elements,
    storage,
    get fetchCount() { return fetchCount; },
    ready: new Promise((resolve) => setImmediate(resolve))
  };
}

function createElement(id) {
  const listeners = new Map();
  const attributes = new Map();
  const element = {
    textContent: "",
    innerHTML: "",
    options: id === "category-select" ? [{ value: "all" }] : undefined,
    value: id === "category-select" ? "all" : id === "volume-control" ? "65" : "0",
    disabled: false,
    hidden: false,
    addEventListener(name, listener) {
      const callbacks = listeners.get(name) || [];
      callbacks.push(listener);
      listeners.set(name, callbacks);
    },
    dispatch(name, event = {}) {
      for (const listener of listeners.get(name) || []) {
        listener({ target: element, ...event });
      }
    },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) {
      if (name === "src") return element.src || null;
      return attributes.get(name) || null;
    },
    removeAttribute(name) {
      attributes.delete(name);
      if (name === "src") element.src = "";
    },
    classList: {
      toggle() {}
    },
    src: "",
    paused: true,
    ended: false,
    duration: Number.NaN,
    currentTime: 0,
    volume: 1,
    error: null,
    playCount: 0,
    load() {
      element.error = null;
      element.ended = false;
      element.duration = Number.NaN;
      element.currentTime = 0;
    },
    play() {
      element.playCount += 1;
      element.paused = false;
      element.dispatch("playing");
      return Promise.resolve();
    },
    pause() {
      if (!element.paused) {
        element.paused = true;
        element.dispatch("pause");
      }
    }
  };
  return element;
}

function clickSong(element, id, disabled = false) {
  element.dispatch("click", {
    target: {
      closest(selector) {
        if (selector !== "[data-play-song]") return null;
        return {
          disabled,
          getAttribute(name) {
            return name === "data-play-song" ? id : null;
          }
        };
      }
    }
  });
}

test("Retro Radio uses one native audio element and exposes custom transport controls", () => {
  assert.equal((html.match(/<audio\b/g) || []).length, 1);
  assert.match(html, /<audio id="audio-player" preload="none"/);
  assert.doesNotMatch(html, /<video\b|<iframe\b|youtube\.com|youtube-nocookie/i);
  for (const id of ["track-title", "track-artist", "playback-state", "play-button", "previous-button", "next-button", "seek-control", "volume-control", "now-playing", "catalogue-drawer", "audio-visualizer"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.doesNotMatch(script, /YT\.Player|iframe_api|youtubeEmbed|loadVideoById|<iframe/i);
});

test("the homepage is a continuous radio experience while backend decades remain available", () => {
  const { categories } = getFallbackCatalogue();
  assert.doesNotMatch(html, /category-select|shuffle-queue|repeat-queue|clear-queue|data-toggle-favourite/);
  assert.equal(categories.length, 14);
});

test("all visible Retro Radio copy and PWA metadata are English", () => {
  for (const content of [html, script, css, manifest]) {
    assert.doesNotMatch(content, /[\u0900-\u097f]/i);
  }
  assert.match(html, /<html lang="en">/);
  assert.match(manifest, /"lang": "en"/);
  assert.doesNotMatch(html, /track-status-note|audio-source-note/);
});

test("the music console stays compact without changing the atmospheric layout", () => {
  assert.match(css, /\.radio-layout\s*\{[^}]*grid-template-columns:/);
  assert.match(css, /\.music-library\s*\{/);
  assert.match(css, /background-image: url\("\.\/assets\/rainy-night-market-reflections\.png"\)/);
});

test("the player uses separate left, middle, and right zones without overlapping absolute layout", () => {
  assert.match(html, /<div class="player-middle">[\s\S]*<div class="player-right">/);
  assert.match(css, /\.player\s*\{[^}]*grid-template-columns:\s*58px\s+minmax\(0,\s*1fr\)\s+200px/);
  assert.match(css, /\.player-middle\s*\{[^}]*grid-template-rows:\s*46px\s+30px/);
  assert.match(css, /\.player-right\s*\{/);
  assert.doesNotMatch(css.slice(css.indexOf(".progress-row"), css.indexOf(".player-controls")), /position:\s*absolute/);
  assert.doesNotMatch(css.slice(css.indexOf(".player-controls"), css.indexOf(".player-controls::before")), /position:\s*absolute/);
  assert.doesNotMatch(css.slice(css.indexOf(".volume-control {\n"), css.indexOf(".autoplay-prompt")), /position:\s*absolute/);
  assert.match(css, /\.player-copy h1\s*\{[^}]*text-overflow:\s*ellipsis/);
  assert.match(css, /\.player-copy p\s*\{[^}]*text-overflow:\s*ellipsis/);
});

test("v34 premium surfaces reuse the existing audio and queue instances", () => {
  assert.match(html, /id="now-playing-toggle"/);
  assert.match(html, /id="catalogue-drawer"/);
  assert.match(html, /id="catalogue-search"/);
  assert.match(html, /id="audio-visualizer"/);
  assert.match(script, /const queue = window\.RetroRadioQueue\.createRadioQueue\(\)/);
  assert.match(script, /openNowPlaying/);
  assert.match(script, /openCatalogue/);
  assert.match(script, /queue\.select\(track\.id\)/);
  assert.match(script, /audioPlayer\.currentTime/);
  assert.match(script, /audioPlayer\.volume/);
  assert.match(script, /createMediaElementSource\(audioPlayer\)/);
  assert.match(script, /stopVisualizer/);
  assert.match(css, /\.now-playing\s*\{/);
  assert.match(css, /\.catalogue-drawer\s*\{/);
  assert.match(css, /\.audio-visualizer\s*\{/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)/);
});

test("v35 mobile surfaces fit narrow screens without clipping", () => {
  assert.match(css, /width:\s*calc\(100vw - 20px\)/);
  assert.match(css, /bottom:\s*calc\(max\(112px,\s*env\(safe-area-inset-bottom\)\)\s*\+\s*12px\)/);
  assert.match(css, /\.now-playing-art,\s*\.now-record\s*\{[^}]*width:\s*104px;[^}]*height:\s*104px;/);
  assert.match(css, /\.catalogue-drawer\s*\{[^}]*width:\s*calc\(100vw - 20px\)/);
});

test("audio sources require current interactive rights and supported audio MIME types", () => {
  const source = getAuthorizedAudioSource(
    licensedTrack(),
    "https://retro.example.test",
    Date.parse("2026-12-19T00:00:00Z")
  );
  assert.deepEqual(source, {
    url: "https://audio.example.test/song.m4a",
    mimeType: "audio/mp4"
  });
  assert.equal(getAuthorizedAudioSource(licensedTrack({ availability: "unverified" }), "https://retro.example.test"), null);
});

test("authorized MP3, M4A, and AAC sources pass the audio format gate", () => {
  const base = licensedTrack();
  for (const mimeType of ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac"]) {
    const track = {
      ...base,
      audioSource: { ...base.audioSource, mimeType }
    };
    assert.ok(getAuthorizedAudioSource(track, "https://retro.example.test", Date.parse("2026-12-19T00:00:00Z")));
  }
});

test("unverified, expired, unapproved, or non-interactive sources stay unavailable", () => {
  const base = licensedTrack();
  const cases = [
    { ...base, audioSource: { ...base.audioSource, license: { ...base.audioSource.license, verified: false } } },
    { ...base, audioSource: { ...base.audioSource, license: { ...base.audioSource.license, reference: "" } } },
    { ...base, audioSource: { ...base.audioSource, license: { ...base.audioSource.license, permittedUsageModes: ["radio"] } } },
    { ...base, audioSource: { ...base.audioSource, license: { ...base.audioSource.license, approvedTerritories: [], territoryAuthorized: false } } },
    { ...base, audioSource: { ...base.audioSource, license: { ...base.audioSource.license, validUntil: "2026-01-01T00:00:00Z" } } },
    { ...base, audioSource: { ...base.audioSource, mimeType: "video/mp4" } },
    { ...base, audioSource: { ...base.audioSource, url: "https://www.youtube.com/watch?v=abc" } }
  ];
  for (const track of cases) {
    assert.equal(getAuthorizedAudioSource(track, "https://retro.example.test", Date.parse("2026-12-19T00:00:00Z")), null);
  }
  assert.match(audioSourceScript, /territoryAuthorized !== true/);
});

test("existing metadata-only songs remain unavailable for audio playback", () => {
  const songs = getFallbackCatalogue().songs;
  assert.equal(songs.length, 5);
  assert.ok(songs.every((song) =>
    getAuthorizedAudioSource(song, "http://localhost:5000", Date.parse("2026-12-19T00:00:00Z")) === null
  ));
});

test("catalogue initialization does not autoplay and playing status waits for the audio event", () => {
  const start = script.indexOf("async function loadCatalogue");
  const initialization = script.slice(start, script.indexOf("audioPlayer.volume =", start));
  assert.match(initialization, /song\.folderSource === true/);
  assert.doesNotMatch(initialization, /requestPlayback\(\)/);
  assert.match(script, /audioPlayer\.addEventListener\("playing", \(\) => \{[\s\S]*?playbackState\.textContent = "Now playing"/);
  assert.doesNotMatch(script.slice(0, script.indexOf('audioPlayer.addEventListener("playing"')), /playbackState\.textContent = "Now playing"/);
});

test("Radio World art and Rain Mode retain independent background scenes", () => {
  assert.match(css, /background-image: url\("\.\/street-art\.svg"\)/);
  assert.match(css, /--rainy-wallpaper:\s*url\("\.\/assets\/rainy-night-market-reflections\.png"\)/);
  assert.match(html, /id="rain-toggle"/);
  assert.match(script, /sessionStorage\.getItem\(rainKey\)/);
  assert.match(script, /sessionStorage\.setItem\(rainKey, String\(enabled\)\)/);
  assert.match(serviceWorker, /rainy-street\.svg/);
});

test("homepage includes the full listening, discovery, community, creator, and footer sections", () => {
  for (const id of ["worlds", "music-library", "your-listening", "about", "connect", "community-chat", "chat-open", "chat-messages", "chat-form"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /<article class="player"|id="previous-button"|id="next-button"|id="seek-control"|id="volume-control"/);
  assert.match(html, /https:\/\/www\.instagram\.com\/itsanshumannn/);
  assert.match(html, /Privacy Policy/);
  assert.match(html, /Terms of Service/);
  assert.match(script, /chooseRandomTrack|previousSongKey|rememberSongId/);
  assert.match(script, /const pool = alternatives\.length \? alternatives : songs/);
  assert.match(script, /rememberSongId\(randomTrack\.id\)/);
});

test("seven named Radio Worlds persist their selected scene without touching playback", () => {
  for (const world of ["desi-market", "rainy-evening", "night-drive", "radio-room", "safar", "golden-memories", "city-nights"]) {
    assert.match(html, new RegExp(`value="${world}"`));
    assert.match(script, new RegExp(`id: "${world}"`));
    assert.match(css, new RegExp(`body\\[data-world="${world}"\\] \\.scene`));
  }
  assert.match(script, /localStorage\.setItem\("retroRadio\.world"/);
  assert.match(script, /localStorage\.getItem\("retroRadio\.world"/);
  assert.match(script, /setWorld\(world\.id\)/);
});

test("PWA shell no longer loads or caches a YouTube player", () => {
  assert.doesNotMatch(serviceWorker, /youtubeEmbed|youtube\.com|youtube-nocookie/i);
  assert.match(serviceWorker, /audioSource\.js\?v=37/);
  assert.match(serviceWorker, /radio\.js\?v=37/);
  assert.match(serviceWorker, /community\.js\?v=2/);
  assert.match(serviceWorker, /retro-radio-shell-v37/);
});

test("initial catalogue load selects and attempts a random playable song once", () => {
  assert.match(html, /id="autoplay-prompt"[\s\S]*Tap to Start Listening/);
  assert.match(script, /let initialPlaybackAttempted = false/);
  assert.match(script, /if \(!initialPlaybackAttempted && songs\.length > 0\)/);
  assert.match(script, /initialPlaybackAttempted = true/);
  assert.match(script, /setCurrentTrack\(randomTrack, true\)/);
  assert.match(script, /error\?\.name === "NotAllowedError"/);
  assert.match(script, /playbackState\.textContent = "Tap to listen"/);
  assert.match(script, /autoplayPrompt\?\.addEventListener\("click"/);
  assert.match(script, /requestPlayback\(true\)/);
  assert.match(script, /let autoplayBlocked = false/);
  assert.match(script, /if \(autoplayBlocked\) showAutoplayPrompt\(\)/);
  assert.doesNotMatch(script, /setInterval\(.*requestPlayback/);
  assert.doesNotMatch(script, /Playback permission was blocked/);
});

test("audio progress, buffering, error, and play events have native media handlers", () => {
  for (const event of ["loadedmetadata", "timeupdate", "durationchange", "waiting", "playing", "pause", "ended", "error"]) {
    assert.match(script, new RegExp(`audioPlayer\\.addEventListener\\("${event}"`));
  }
  assert.match(script, /audioPlayer\.currentTime = \(Number\(seekControl\.value\) \/ 100\) \* audioPlayer\.duration/);
  assert.match(script, /audioPlayer\.volume = Number\(volumeControl\.value\) \/ 100/);
  assert.match(script, /queue\.next\(\)|queue\.previous\(\)/);
});

test("random initial queue selection, next/previous, seek, volume, and ended playback work together", async () => {
  const first = licensedTrack({
    id: "fixture-one",
    title: "Test Track One",
    artist: "Retro Radio Test",
    folderSource: true,
    audioSource: {
      ...licensedTrack().audioSource,
      url: "http://localhost:5180/test-audio-one.wav",
      mimeType: "audio/wav"
    }
  });
  const second = licensedTrack({
    id: "fixture-two",
    title: "Test Track Two",
    artist: "Retro Radio Test",
    folderSource: true,
    audioSource: {
      ...licensedTrack().audioSource,
      url: "http://localhost:5180/test-audio-two.wav",
      mimeType: "audio/wav"
    }
  });
  const harness = createRadioHarness({
    success: true,
    songs: [first, second]
  });
  await harness.ready;

  const audio = harness.elements.get("audio-player");
  assert.equal(audio.playCount, 1);
  assert.ok(["Test Track One", "Test Track Two"].includes(harness.elements.get("track-title").textContent));
  assert.equal(harness.elements.get("previous-button").disabled, false);
  assert.equal(harness.elements.get("next-button").disabled, false);

  harness.elements.get("next-button").dispatch("click");
  assert.ok(["Test Track One", "Test Track Two"].includes(harness.elements.get("track-title").textContent));
  harness.elements.get("previous-button").dispatch("click");
  assert.ok(["Test Track One", "Test Track Two"].includes(harness.elements.get("track-title").textContent));

  audio.duration = 10;
  audio.currentTime = 5;
  audio.dispatch("loadedmetadata");
  const seek = harness.elements.get("seek-control");
  assert.equal(seek.disabled, false);
  seek.value = "30";
  seek.dispatch("input");
  assert.equal(audio.currentTime, 3);

  const volume = harness.elements.get("volume-control");
  volume.value = "25";
  volume.dispatch("input");
  assert.equal(audio.volume, 0.25);

  audio.ended = true;
  audio.dispatch("ended");
  assert.ok(["Test Track One", "Test Track Two"].includes(harness.elements.get("track-title").textContent));
  assert.equal(harness.fetchCount, 1);

  harness.elements.get("rain-toggle").dispatch("click");
  assert.equal(harness.storage.get("retroRadio.rain"), "true");
});
