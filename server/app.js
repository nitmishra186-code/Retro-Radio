const express = require("express");
const path = require("node:path");
const retroRadioRoutes = require("./routes/retroRadioRoutes");
const { retroRadioFolderLibraryService } = require("./services/retroRadioFolderLibraryService");

const RADIO_PUBLIC_DIRECTORY = path.resolve(__dirname, "../public/retro-radio");

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  retroRadioFolderLibraryService.startWatching();

  app.get("/", (req, res) => res.redirect(302, "/retro-radio/"));
  app.get("/api/health", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ success: true, service: "retro-radio" });
  });

  app.use("/api/retro-radio", express.json({ limit: "32kb" }), retroRadioRoutes);
  app.use("/retro-radio", express.static(RADIO_PUBLIC_DIRECTORY, {
    fallthrough: true,
    index: "index.html"
  }));
  app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ success: false, message: "API endpoint not found." });
    }
    return res.status(404).type("text/plain").send("Page not found.");
  });

  return app;
}

module.exports = { createApp };
