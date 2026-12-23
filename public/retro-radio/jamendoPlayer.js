(function attachJamendoPlayer(root) {
  function getStreamSource(track) {
    if (track?.provider !== "jamendo" || !/^jamendo-\d+$/.test(track.id || "")) return null;
    try {
      const url = new URL(track.audioUrl);
      if (url.protocol !== "https:" || !(url.hostname === "storage.jamendo.com" || url.hostname.endsWith(".storage.jamendo.com")) || /\/download(?:\/|$)/i.test(url.pathname)) return null;
      return { url: url.href, mimeType: "audio/mpeg" };
    } catch { return null; }
  }
  const api = { getStreamSource };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RetroRadioJamendo = api;
})(typeof window === "undefined" ? globalThis : window);
