const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createApp } = require("./app");

const port = Number(process.env.PORT || 5180);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("Retro Radio PORT must be an integer from 1 to 65535.");
  process.exitCode = 1;
} else {
  const server = createApp().listen(port, "0.0.0.0", () => {
    console.log(`Retro Radio listening on 0.0.0.0:${port}/retro-radio/`);
  });

  server.on("error", (error) => {
    console.error("Retro Radio server failed to start", {
      code: error?.code || error?.name || "startup_failed"
    });
    process.exitCode = 1;
  });
}
