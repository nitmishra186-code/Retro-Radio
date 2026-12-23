const JAMENDO_API_URL = "https://api.jamendo.com/v3.0/tracks/";

function validStreamUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "storage.jamendo.com" || url.hostname.endsWith(".storage.jamendo.com")) && !/\/download(?:\/|$)/i.test(url.pathname);
  } catch { return false; }
}

function validTrackPage(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "www.jamendo.com" || url.hostname === "jamendo.com") && /^\/track\/\d+\/?$/.test(url.pathname);
  } catch { return false; }
}

function validLicenseUrl(value) {
  try {
    const url = new URL(String(value).replace(/^http:/i, "https:"));
    return url.protocol === "https:" && url.hostname === "creativecommons.org" && /^\/licenses\/[a-z0-9-]+\/\d+(?:\.\d+)?\/?$/i.test(url.pathname) ? url.href : null;
  } catch { return null; }
}

function normalizeJamendoTrack(track) {
  if (!track || !/^\d+$/.test(String(track.id)) || typeof track.name !== "string" || !track.name.trim() || typeof track.artist_name !== "string" || !track.artist_name.trim()) return null;
  if (!validStreamUrl(track.audio) || !validTrackPage(track.shareurl)) return null;
  const licenseUrl = validLicenseUrl(track.license_ccurl);
  if (!licenseUrl) return null;
  const duration = Number(track.duration);
  if (!Number.isFinite(duration) || duration <= 0) return null;
  return {
    id: `jamendo-${track.id}`,
    provider: "jamendo",
    title: track.name.trim(),
    artist: track.artist_name.trim(),
    duration,
    audioUrl: track.audio,
    trackUrl: track.shareurl,
    licenseUrl
  };
}

const DISCOVERY_CATEGORIES = Object.freeze({
  recent: null,
  lounge: "lounge",
  classical: "classical",
  jazz: "jazz",
  relaxation: "relaxation",
  world: "world",
  electronic: "electronic"
});

async function requestJamendoTracks(clientId, parameters, fetchImpl) {
  const url = new URL(JAMENDO_API_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "25");
  url.searchParams.set("audioformat", "mp32");
  url.searchParams.set("type", "single albumtrack");
  url.searchParams.set("include", "licenses");
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, value);
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(12000), headers: { Accept: "application/json" } });
  if (!response.ok) {
    const error = new Error("jamendo_http_error");
    error.httpStatus = response.status;
    throw error;
  }
  const body = await response.json();
  if (body?.headers?.status !== "success" || Number(body?.headers?.code) !== 0) {
    const error = new Error("jamendo_api_error");
    error.providerCode = Number.isFinite(Number(body?.headers?.code)) ? Number(body.headers.code) : null;
    throw error;
  }
  const results = Array.isArray(body.results) ? body.results : [];
  const seen = new Set();
  const recordings = new Set();
  return results.map(normalizeJamendoTrack).filter((track) => {
    if (!track || seen.has(track.id)) return false;
    const recording = JSON.stringify([track.title.toLocaleLowerCase(), track.artist.toLocaleLowerCase()]);
    if (recordings.has(recording)) return false;
    seen.add(track.id);
    recordings.add(recording);
    return true;
  });
}

function searchJamendoTracks(query, clientId, fetchImpl = fetch) {
  return requestJamendoTracks(clientId, { search: query }, fetchImpl);
}

function discoverJamendoTracks(category, clientId, fetchImpl = fetch) {
  if (!Object.hasOwn(DISCOVERY_CATEGORIES, category)) throw new Error("Unknown discovery category");
  const tag = DISCOVERY_CATEGORIES[category];
  const parameters = tag
    ? { featured: "1", tags: tag, groupby: "artist_id", boost: "popularity_month" }
    : { order: "releasedate_desc", groupby: "artist_id" };
  return requestJamendoTracks(clientId, parameters, fetchImpl);
}

module.exports = { JAMENDO_API_URL, DISCOVERY_CATEGORIES, normalizeJamendoTrack, searchJamendoTracks, discoverJamendoTracks, validStreamUrl, validTrackPage, validLicenseUrl };
