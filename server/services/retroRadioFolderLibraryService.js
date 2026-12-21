const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const DEFAULT_MUSIC_DIRECTORY = path.resolve(__dirname, "../../music");

function cleanFilenameName(value) {
  return value
    .replace(/^[_\s]+|[_\s]+$/g, "")
    .replace(/[_]/g, " ")
    .replace(/[“”"]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseFolderFilename(filename) {
  let base = path.basename(filename, path.extname(filename));
  base = base.replace(/^\d+\.\s*/, "").trim();
  const dashIndex = base.indexOf(" - ");
  let title = base;
  let artist = "Retro Radio Collection";

  if (dashIndex >= 0) {
    const left = base.slice(0, dashIndex).trim();
    const right = base.slice(dashIndex + 3).trim();
    if (/^From\b/i.test(right) || /version$/i.test(right) || /^Jhankar\b/i.test(right)) {
      title = left;
    } else if (/^[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,4}$/u.test(right)) {
      title = left;
      artist = right;
    } else {
      title = left;
    }
  }

  title = cleanFilenameName(title)
    .replace(/\s*\(From\s+[^)]*\)\s*$/i, "")
    .replace(/\s+-\s*[^-]+$/, (match) => /From\b/i.test(match) ? "" : match)
    .replace(/\s+/g, " ")
    .trim();

  if (!title) title = cleanFilenameName(path.basename(filename, path.extname(filename)));
  return { title, artist };
}

async function readHeader(filePath, length = 16) {
  const handle = await fs.open(filePath, "r");
  try {
    const buffer = Buffer.alloc(length);
    const result = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, result.bytesRead);
  } finally {
    await handle.close();
  }
}

async function detectSupportedAudio(filePath, extension) {
  const header = await readHeader(filePath);
  if (extension === ".mp3") {
    return header.subarray(0, 3).toString("ascii") === "ID3" ||
      (header.length >= 2 && header[0] === 0xff && (header[1] & 0xe0) === 0xe0);
  }
  if (extension === ".wav") {
    return header.length >= 12 &&
      header.subarray(0, 4).toString("ascii") === "RIFF" &&
      header.subarray(8, 12).toString("ascii") === "WAVE";
  }
  return false;
}

function createRetroRadioFolderLibraryService({ musicDirectory = DEFAULT_MUSIC_DIRECTORY } = {}) {
  const root = path.resolve(musicDirectory);
  let cache = null;
  let watcher = null;
  let interval = null;
  let debounce = null;
  let revision = 0;
  const subscribers = new Set();

  function publishIfChanged(previous, next) {
    const previousKey = JSON.stringify((previous || []).map((song) =>
      [song.filename, song.size, song.id]
    ));
    const nextKey = JSON.stringify(next.map((song) =>
      [song.filename, song.size, song.id]
    ));
    if (previousKey === nextKey) return false;
    revision += 1;
    for (const subscriber of subscribers) subscriber(revision);
    return true;
  }

  async function scan() {
    let entries;
    try {
      entries = await fs.readdir(root, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") entries = [];
      else throw error;
    }

    const songs = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const extension = path.extname(entry.name).toLowerCase();
      if (![".mp3", ".wav"].includes(extension)) continue;
      const filePath = path.join(root, entry.name);
      if (!(await detectSupportedAudio(filePath, extension))) continue;
      const stat = await fs.stat(filePath);
      if (!Number.isSafeInteger(stat.size) || stat.size <= 0) continue;
      const parsed = parseFolderFilename(entry.name);
      const id = crypto.createHash("sha256").update(entry.name, "utf8").digest("hex").slice(0, 32);
      songs.push({
        id,
        title: parsed.title,
        artist: parsed.artist,
        album: null,
        category: "evergreen",
        categories: ["evergreen"],
        filename: entry.name,
        filePath,
        musicMimeType: extension === ".mp3" ? "audio/mpeg" : "audio/wav",
        thumbnail: null,
        duration: null,
        availability: "available",
        sourceName: "Local music folder",
        sourceUrl: null,
        published: true,
        size: stat.size,
        folderSource: true
      });
    }
    return songs.sort((left, right) =>
      left.filename.localeCompare(right.filename, undefined, { numeric: true, sensitivity: "base" })
    );
  }

  async function refresh() {
    const next = await scan();
    publishIfChanged(cache, next);
    cache = next;
    return cache;
  }

  async function listSongs() {
    if (!cache) await refresh();
    await refresh();
    return cache;
  }

  async function getSong(id) {
    if (!/^[a-f0-9]{32}$/.test(String(id))) return null;
    const songs = await listSongs();
    return songs.find((song) => song.id === id) || null;
  }

  function startWatching() {
    if (watcher) return;
    void refresh();
    const scheduleRefresh = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => { void refresh(); }, 300);
    };
    try {
      watcher = require("node:fs").watch(root, { persistent: false }, scheduleRefresh);
    } catch (error) {
      if (error.code !== "ENOENT") console.error("Retro Radio music folder watch unavailable", { code: error.code });
    }
    interval = setInterval(() => { void refresh(); }, 10000);
    if (typeof interval.unref === "function") interval.unref();
  }

  function stopWatching() {
    if (watcher) watcher.close();
    watcher = null;
    if (interval) clearInterval(interval);
    interval = null;
    if (debounce) clearTimeout(debounce);
    debounce = null;
  }

  function subscribe(listener) {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
  }

  return { listSongs, getSong, refresh, revision: () => revision, startWatching, stopWatching, subscribe, root };
}

const retroRadioFolderLibraryService = createRetroRadioFolderLibraryService();

module.exports = {
  createRetroRadioFolderLibraryService,
  retroRadioFolderLibraryService,
  parseFolderFilename
};
