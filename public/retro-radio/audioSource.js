(function attachRetroRadioAudioSource(root) {
  const AUDIO_MIME_TYPES = new Set([
    "audio/aac",
    "audio/flac",
    "audio/mp4",
    "audio/mpeg",
    "audio/ogg",
    "audio/wav",
    "audio/webm",
    "audio/x-m4a"
  ]);
  const INTERACTIVE_MODES = new Set(["interactive", "on-demand"]);

  function getAuthorizedAudioSource(track, origin, now = Date.now()) {
    if (track?.availability !== "available") return null;

    const source = track?.audioSource;
    const license = source?.license;
    if (!source || typeof source.url !== "string" || !license || license.verified !== true) return null;
    if (typeof license.reference !== "string" || !license.reference.trim()) return null;
    if (!Array.isArray(license.permittedUsageModes) ||
      !license.permittedUsageModes.some((mode) => INTERACTIVE_MODES.has(mode))) return null;
    if (!Array.isArray(license.approvedTerritories) || license.approvedTerritories.length === 0 ||
      license.territoryAuthorized !== true) return null;

    const validFrom = Date.parse(license.validFrom);
    const validUntil = Date.parse(license.validUntil);
    if (!Number.isFinite(validFrom) || !Number.isFinite(validUntil) || now < validFrom || now > validUntil) return null;

    const mimeType = typeof source.mimeType === "string"
      ? source.mimeType.split(";")[0].trim().toLowerCase()
      : "";
    if (!AUDIO_MIME_TYPES.has(mimeType)) return null;

    let url;
    try {
      url = new URL(source.url, origin);
      const base = new URL(origin);
      const localHttp = url.protocol === "http:" &&
        url.origin === base.origin &&
        ["localhost", "127.0.0.1", "::1"].includes(base.hostname);
      if (url.protocol !== "https:" && !localHttp) return null;
      if (url.username || url.password) return null;
    } catch (error) {
      return null;
    }

    const host = url.hostname.toLowerCase();
    if (["youtube.com", "youtu.be", "youtube-nocookie.com", "googlevideo.com"]
      .some((domain) => host === domain || host.endsWith(`.${domain}`))) return null;

    return { url: url.href, mimeType };
  }

  const api = { getAuthorizedAudioSource };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RetroRadioAudioSource = api;
})(typeof window === "undefined" ? globalThis : window);
