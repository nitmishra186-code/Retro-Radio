const crypto = require("node:crypto");
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const { retroRadioFolderLibraryService } = require("../services/retroRadioFolderLibraryService");
const { getFallbackCatalogue, FALLBACK_SONGS } = require("../services/retroRadioService");
const { DISCOVERY_CATEGORIES, searchJamendoTracks, discoverJamendoTracks } = require("../services/jamendoService");

const router = express.Router();
const configPath = path.resolve(__dirname, "../../config/retro-radio.json");
function readRadioConfig() {
  try { return JSON.parse(fs.readFileSync(configPath, "utf8").replace(/^\uFEFF/, "")); }
  catch { return { curatedLocalFiles: [] }; }
}
let radioDiscoveryCache = { expiresAt: 0, items: [] };
const listeners = new Map();
const chatClients = new Set();
const chatMessages = [];
const chatReports = new Map();
const chatRates = new Map();
const CHAT_LIMIT = 100;
const CHAT_WINDOW_MS = 60_000;
const radioDiscoveryRates = new Map();
let liveTrackIndex = 0;
let liveStartedAt = Date.now();

function cleanSessionKey(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return /^[a-zA-Z0-9_-]{16,64}$/.test(normalized) ? normalized : null;
}

function getLiveTrack() {
  return FALLBACK_SONGS[liveTrackIndex % FALLBACK_SONGS.length];
}

function pruneListeners(now = Date.now()) {
  for (const [key, seenAt] of listeners.entries()) {
    if (now - seenAt > 2 * 60 * 1000) listeners.delete(key);
  }
}

function safeChatText(value, max) {
  return typeof value === "string" ? value.normalize("NFKC").replace(/[<>\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}
function broadcastChat(event, payload) {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of chatClients) client.write(frame);
}
function withinChatRate(key, maximum = 6) {
  const now = Date.now();
  const recent = (chatRates.get(key) || []).filter((stamp) => now - stamp < CHAT_WINDOW_MS);
  if (recent.length >= maximum) return false;
  recent.push(now); chatRates.set(key, recent); return true;
}
function isChatAdmin(req) {
  const configured = process.env.RETRO_RADIO_ADMIN_TOKEN;
  const supplied = typeof req.get("authorization") === "string" ? req.get("authorization").replace(/^Bearer\s+/i, "") : "";
  const suppliedBytes = Buffer.from(supplied);
  const configuredBytes = Buffer.from(configured || "");
  return Boolean(configured) && suppliedBytes.length === configuredBytes.length && crypto.timingSafeEqual(suppliedBytes, configuredBytes);
}

router.get("/chat/events", (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  chatClients.add(res);
  res.write(`event: snapshot\ndata: ${JSON.stringify({ messages: chatMessages.slice(-CHAT_LIMIT), online: chatClients.size })}\n\n`);
  broadcastChat("presence", { online: chatClients.size });
  const keepAlive = setInterval(() => res.write(": keepalive\n\n"), 20_000);
  req.on("close", () => { clearInterval(keepAlive); chatClients.delete(res); broadcastChat("presence", { online: chatClients.size }); });
});

router.post("/chat/messages", (req, res) => {
  const name = safeChatText(req.body?.name, 32);
  const text = safeChatText(req.body?.text, 500);
  const session = cleanSessionKey(req.body?.sessionKey);
  if (!name || !text || !session) return res.status(400).json({ success: false, message: "Enter a display name and a message." });
  if (/^retro\s*radio$/i.test(name)) return res.status(400).json({ success: false, message: "That display name is reserved for announcements." });
  if (text.length < 1 || /(?:https?:\/\/|www\.|[\w-]+\.(?:com|net|org|io|in|co|dev|app)\b)/i.test(text)) return res.status(400).json({ success: false, message: "Links and empty messages are not allowed." });
  const networkKey = `network:${req.ip || req.socket?.remoteAddress || "unknown"}`;
  if (!withinChatRate(session) || !withinChatRate(networkKey, 30)) return res.status(429).json({ success: false, message: "Please wait a moment before sending another message." });
  const message = { id: crypto.randomUUID(), name, text, at: new Date().toISOString(), kind: "message" };
  chatMessages.push(message); if (chatMessages.length > CHAT_LIMIT) chatMessages.shift();
  broadcastChat("message", message);
  return res.status(201).json({ success: true, message });
});

router.post("/chat/reports", (req, res) => {
  const session = cleanSessionKey(req.body?.sessionKey);
  const messageId = safeChatText(req.body?.messageId, 64);
  if (!session || !chatMessages.some((message) => message.id === messageId)) return res.status(400).json({ success: false, message: "That message cannot be reported." });
  const reports = chatReports.get(messageId) || new Set(); reports.add(session); chatReports.set(messageId, reports);
  return res.status(201).json({ success: true });
});

router.get("/chat/moderation", (req, res) => {
  if (!isChatAdmin(req)) return res.status(403).json({ success: false, message: "Admin permission is not available." });
  const reports = [...chatReports.entries()].filter(([, sessions]) => sessions.size).map(([messageId, sessions]) => ({ messageId, reportCount: sessions.size }));
  return res.json({ success: true, messages: chatMessages.slice(-CHAT_LIMIT), reports });
});

router.delete("/chat/messages/:id", (req, res) => {
  if (!isChatAdmin(req)) return res.status(403).json({ success: false, message: "Admin permission is not available." });
  const index = chatMessages.findIndex((message) => message.id === req.params.id);
  if (index < 0) return res.status(404).json({ success: false, message: "Message not found." });
  const [removed] = chatMessages.splice(index, 1);
  chatReports.delete(removed.id);
  broadcastChat("remove", { id: removed.id });
  return res.json({ success: true });
});

router.post("/chat/announcements", (req, res) => {
  if (!isChatAdmin(req)) return res.status(403).json({ success: false, message: "Admin permission is not available." });
  const text = safeChatText(req.body?.text, 500);
  if (!text) return res.status(400).json({ success: false, message: "Announcement text is required." });
  const message = { id: crypto.randomUUID(), name: "Retro Radio", text, at: new Date().toISOString(), kind: "announcement", pinned: req.body?.pinned === true };
  if (message.pinned) {
    for (const existing of chatMessages) {
      if (existing.kind === "announcement" && existing.pinned) {
        existing.pinned = false;
        broadcastChat("unpin", { id: existing.id });
      }
    }
  }
  chatMessages.push(message); if (chatMessages.length > CHAT_LIMIT) chatMessages.shift();
  broadcastChat("message", message);
  return res.status(201).json({ success: true, message });
});

router.get("/catalog", async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : null;
  const fallback = getFallbackCatalogue();
  const folderSongs = await retroRadioFolderLibraryService.listSongs();
  const seenFilenames = new Set();
  const withFolderSources = folderSongs
    .filter((song) => {
      const filenameKey = song.filename.trim().toLocaleLowerCase();
      if (seenFilenames.has(filenameKey)) return false;
      seenFilenames.add(filenameKey);
      return true;
    })
    .map((song) => ({
      ...song,
      thumbnail: null,
      audioSource: {
        url: `/api/retro-radio/library/folder/audio/${song.id}`,
        mimeType: song.musicMimeType,
        license: {
          verified: true,
          reference: `local-music-folder:${song.filename}`,
          permittedUsageModes: ["interactive", "on-demand"],
          approvedTerritories: ["IN"],
          territoryAuthorized: true,
          validFrom: "2020-01-01T00:00:00Z",
          validUntil: "2099-12-31T23:59:59Z"
        }
      }
    }));
  const localConfig = readRadioConfig();
  const configuredFiles = new Set((Array.isArray(localConfig.curatedLocalFiles) ? localConfig.curatedLocalFiles : []).filter((name) => typeof name === "string").map((name) => name.toLocaleLowerCase()));
  const catalogueSongs = withFolderSources.filter((song) => configuredFiles.has(song.filename.toLocaleLowerCase()));
  res.set("Cache-Control", "no-store");
  return res.json({
    success: true,
    source: "folder-library",
    categories: fallback.categories,
    songs: category
      ? catalogueSongs.filter((song) => song.categories.includes(category))
      : catalogueSongs
  });
});

const jamendoSearchRates = new Map();
const discoveryCache = new Map();
const discoveryPending = new Map();
const discoveryFailures = new Map();
const DISCOVERY_TTL = 15 * 60 * 1000;
const DISCOVERY_FAILURE_TTL = 60 * 1000;

router.get("/jamendo/discover", async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : "recent";
  if (!Object.hasOwn(DISCOVERY_CATEGORIES, category)) {
    return res.status(400).json({ success: false, code: "invalid_category", message: "Unknown music category." });
  }
  const clientId = process.env.JAMENDO_CLIENT_ID;
  if (!clientId || clientId.startsWith("replace_") || !/^[A-Za-z0-9_-]{4,80}$/.test(clientId)) {
    return res.status(503).json({ success: false, code: "jamendo_client_id_missing", message: "Online music is not configured. A valid Jamendo application is required." });
  }
  try {
    let entry = discoveryCache.get(category);
    if (!entry || Date.now() - entry.time >= DISCOVERY_TTL) {
      const failure = discoveryFailures.get(category);
      if (failure && Date.now() - failure.time < DISCOVERY_FAILURE_TTL) throw failure.error;
      if (!discoveryPending.has(category)) {
        const pending = discoverJamendoTracks(category, clientId)
          .then((tracks) => {
            discoveryFailures.delete(category);
            const result = { tracks, time: Date.now() };
            discoveryCache.set(category, result);
            return result;
          })
          .catch((error) => {
            const summary = { providerCode: error?.providerCode, httpStatus: error?.httpStatus };
            discoveryFailures.set(category, { error: summary, time: Date.now() });
            throw summary;
          })
          .finally(() => discoveryPending.delete(category));
        discoveryPending.set(category, pending);
      }
      entry = await discoveryPending.get(category);
    }
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, provider: "Jamendo", tracks: entry.tracks, updatedAt: new Date(entry.time).toISOString() });
  } catch (error) {
    if (error?.httpStatus === 429) return res.status(429).json({ success: false, code: "jamendo_quota", message: "Jamendo's request limit was reached. Try again later." });
    return res.status(502).json({ success: false, code: "jamendo_unavailable", message: error?.providerCode === 11 ? "The Jamendo application is suspended. The site owner must contact Jamendo." : "Online music is temporarily unavailable. Try again later." });
  }
});

router.get("/jamendo/search", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 2 || query.length > 100) return res.status(400).json({ success: false, code: "invalid_query", message: "Enter a search between 2 and 100 characters." });
  const clientId = process.env.JAMENDO_CLIENT_ID;
  if (!clientId || clientId.startsWith("replace_") || !/^[A-Za-z0-9_-]{4,80}$/.test(clientId)) return res.status(503).json({ success: false, code: "jamendo_client_id_missing", message: "Online search is not configured. Ask the site owner to configure a Jamendo application client ID." });
  const rateKey = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (jamendoSearchRates.get(rateKey) || []).filter((stamp) => now - stamp < 60_000);
  if (recent.length >= 20) return res.status(429).json({ success: false, code: "search_rate_limited", message: "Please wait a moment before searching again." });
  recent.push(now); jamendoSearchRates.set(rateKey, recent);
  try {
    const tracks = await searchJamendoTracks(query, clientId);
    res.set({ "Cache-Control": "no-store", Pragma: "no-cache" });
    return res.json({ success: true, provider: "Jamendo", tracks });
  } catch (error) {
    console.error("Jamendo track search failed", { code: error?.providerCode || error?.message || "provider_error" });
    if (error?.httpStatus === 429) return res.status(429).json({ success: false, code: "jamendo_quota", message: "Jamendo's request limit was reached. Try again later." });
    return res.status(502).json({ success: false, code: "jamendo_unavailable", message: error?.providerCode === 11 ? "The Jamendo application is suspended. Check the application in the Jamendo developer portal." : "Jamendo search is temporarily unavailable. Try again later." });
  }
});

router.get("/library/events", (req, res) => {
  res.set("Content-Type", "text/event-stream");
  res.set("Cache-Control", "no-cache, no-transform");
  res.set("Connection", "keep-alive");
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ revision: retroRadioFolderLibraryService.revision() })}\n\n`);
  const unsubscribe = retroRadioFolderLibraryService.subscribe((revision) => {
    res.write(`data: ${JSON.stringify({ revision })}\n\n`);
  });
  req.on("close", unsubscribe);
});

router.get("/library/folder/audio/:id", async (req, res) => {
  try {
    const song = await retroRadioFolderLibraryService.getSong(req.params.id);
    if (!song) return res.status(404).json({ success: false, message: "Song not found." });
    const stat = await fs.promises.stat(song.filePath);
    res.set("Accept-Ranges", "bytes");
    res.set("Cache-Control", "private, max-age=60");
    res.set("Content-Type", song.musicMimeType);
    res.set("Content-Disposition", "inline");
    const range = req.headers.range;
    if (!range) {
      res.set("Content-Length", String(stat.size));
      return fs.createReadStream(song.filePath).pipe(res);
    }
    const match = range.match(/^bytes=(\d*)-(\d*)$/);
    if (!match) {
      res.set("Content-Range", `bytes */${stat.size}`);
      return res.status(416).end();
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Number(match[2]) : stat.size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || end >= stat.size) {
      res.set("Content-Range", `bytes */${stat.size}`);
      return res.status(416).end();
    }
    res.status(206);
    res.set("Content-Length", String(end - start + 1));
    res.set("Content-Range", `bytes ${start}-${end}/${stat.size}`);
    return fs.createReadStream(song.filePath, { start, end }).pipe(res);
  } catch (error) {
    console.error("Retro Radio folder audio could not be served", { code: error?.code || "audio_unavailable" });
    return res.status(500).json({ success: false, message: "The audio file is temporarily unavailable." });
  }
});

router.get("/live", (req, res) => {
  const now = Date.now();
  pruneListeners(now);
  const track = getLiveTrack();
  res.json({
    success: true,
    station: "retro-radio-live",
    track,
    startedAt: new Date(liveStartedAt).toISOString(),
    elapsedSeconds: Math.max(0, Math.floor((now - liveStartedAt) / 1000)),
    listenerCount: listeners.size
  });
});

router.post("/live/advance", (req, res) => {
  const current = getLiveTrack();
  const requestedTrackId = typeof req.body?.videoId === "string" ? req.body.videoId : null;
  if (requestedTrackId && requestedTrackId !== current.id) {
    return res.status(409).json({ success: false, message: "This track is no longer the live station track." });
  }
  liveTrackIndex = (liveTrackIndex + 1) % FALLBACK_SONGS.length;
  liveStartedAt = Date.now();
  res.json({ success: true, track: getLiveTrack(), startedAt: new Date(liveStartedAt).toISOString(), elapsedSeconds: 0 });
});

router.post("/listeners/heartbeat", (req, res) => {
  const sessionKey = cleanSessionKey(req.body?.sessionKey) || crypto.randomBytes(24).toString("base64url");
  const now = Date.now();
  listeners.set(sessionKey, now);
  pruneListeners(now);
  res.set("Cache-Control", "no-store");
  res.json({ success: true, sessionKey, listenerCount: listeners.size });
});

router.get("/discover", async (req, res) => {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      success: false,
      code: "youtube_api_key_missing",
      message: "YouTube Data API credentials are not configured."
    });
  }

  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 2 || query.length > 100) {
    return res.status(400).json({ success: false, message: "Provide a search query between 2 and 100 characters." });
  }

  const approvedChannels = new Set([
    "T-Series",
    "Sony Music India",
    "YRF",
    "Yash Raj Films",
    "Saregama Music",
    "Saregama GenY",
    "Zee Music Company",
    "Tips Official",
    "Eros Now Music"
  ]);

  try {
    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.searchParams.set("part", "snippet");
    searchUrl.searchParams.set("type", "video");
    searchUrl.searchParams.set("videoEmbeddable", "true");
    searchUrl.searchParams.set("videoCategoryId", "10");
    searchUrl.searchParams.set("relevanceLanguage", "hi");
    searchUrl.searchParams.set("maxResults", "10");
    searchUrl.searchParams.set("q", `${query} official full song`);
    searchUrl.searchParams.set("key", apiKey);

    const searchResponse = await fetch(searchUrl, { signal: AbortSignal.timeout(10000) });
    if (!searchResponse.ok) {
      return res.status(502).json({
        success: false,
        code: "youtube_api_unavailable",
        message: "YouTube Data API could not complete the discovery request."
      });
    }
    const searchBody = await searchResponse.json();
    const results = (searchBody.items || []).filter((item) =>
      item?.id?.videoId &&
      approvedChannels.has(item?.snippet?.channelTitle)
    );
    if (!results.length) {
      return res.json({ success: true, approvalRequired: true, suggestions: [] });
    }

    const videoUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
    videoUrl.searchParams.set("part", "snippet,contentDetails,status");
    videoUrl.searchParams.set("id", results.map((item) => item.id.videoId).join(","));
    videoUrl.searchParams.set("key", apiKey);
    const videoResponse = await fetch(videoUrl, { signal: AbortSignal.timeout(10000) });
    if (!videoResponse.ok) {
      return res.status(502).json({
        success: false,
        code: "youtube_api_unavailable",
        message: "YouTube Data API could not verify discovery metadata."
      });
    }
    const videoBody = await videoResponse.json();
    const suggestions = (videoBody.items || [])
      .filter((item) =>
        item?.status?.embeddable &&
        item?.status?.uploadStatus === "processed" &&
        approvedChannels.has(item?.snippet?.channelTitle) &&
        !/shorts|lyrics|snippet|teaser/i.test(item?.snippet?.title || "")
      )
      .map((item) => ({
        videoId: item.id,
        title: item.snippet.title,
        artist: item.snippet.channelTitle,
        channelTitle: item.snippet.channelTitle,
        thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || null,
        duration: item.contentDetails?.duration || null,
        sourceUrl: `https://www.youtube.com/watch?v=${item.id}`,
        approvalRequired: true
      }));
    return res.json({ success: true, approvalRequired: true, suggestions });
  } catch (error) {
    return res.status(502).json({
      success: false,
      code: "youtube_api_unavailable",
      message: "YouTube Data API discovery was unavailable."
    });
  }
});
module.exports = router;
module.exports.pruneListeners = pruneListeners;
module.exports.resetLiveStation = () => {
  liveTrackIndex = 0;
  liveStartedAt = Date.now();
  listeners.clear();
};
