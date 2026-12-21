(() => {
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Retro Radio service worker registration failed", {
        name: error?.name || "unknown"
      });
    });
  });
})();
