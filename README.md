# Retro Radio

An independent local website and API copied from the existing Retro Radio implementation. The original implementation in ExamPLATFORM remains unchanged.

## Run locally

Requirements: Node.js 18.18 or newer.

```powershell
cd C:\Users\Pc\OneDrive\Documents\Retro-Radio
Copy-Item .env.example .env
npm install
npm start
```

Open [http://localhost:5180/retro-radio/](http://localhost:5180/retro-radio/). The development command is `npm run dev`. The server binds to loopback and uses `PORT` from this project's `.env` (default `5180`, separate from ExamPLATFORM's port).

`YOUTUBE_API_KEY` is optional and is used only by the existing `/api/retro-radio/discover` metadata endpoint. It is not used by the playback UI. Never put a real key in source control.

## Independent architecture

- `public/retro-radio/`: original HTML, CSS, browser JavaScript, PWA manifest, service worker, artwork, and wallpapers.
- `server/routes/retroRadioRoutes.js`: catalogue, folder audio streaming, live station, listener heartbeat, and optional discovery APIs.
- `server/services/retroRadioFolderLibraryService.js`: automatic MP3/WAV discovery, watcher, periodic rescan, filename metadata, and stable playback IDs.
- `server/services/retroRadioService.js`: the original 14-category, five-song static fallback catalogue.
- `server/data/retroRadio90sPendingCatalogue.json`: preserved 90s candidate metadata, still marked unverified and not publishable.
- `test/` and `server/services/*.test.js`: copied focused UI/queue/catalogue checks and standalone HTTP integration tests.

The standalone app has no ExamPLATFORM imports, database connection, login/session dependency, uploader, or database migrations. `GET /api/retro-radio/catalog` combines the static fallback with every valid MP3/WAV directly inside `music/`. Files are neither moved nor modified. The API preserves `/live`, `/live/advance`, `/listeners/heartbeat`, and `/discover`. Live state and listener counts remain process-local.

## Browsing and playback scope

The existing visual identity and native player layout are retained. The homepage now reads the category list from the catalogue API, lets users switch between all 14 categories without reloading, and displays the matching songs with empty-category states. Metadata-only entries remain browseable but are visibly marked and cannot be selected for playback. Only tracks that pass the existing documented-rights and audio-format checks can enter the queue.

Selecting a folder track queues and plays it directly from the original file; previous/next navigation, seek, volume, favourites, queue editing, shuffle/repeat, and automatic next-track handling use the existing native player and queue module. The five fallback YouTube entries remain metadata-only and cannot be played.

The server watches `music/`, refreshes its catalogue after filesystem changes, and performs a safe periodic rescan. The browser refreshes the catalogue on a bounded poll and through server-sent catalogue events.

The original frontend has no YouTube IFrame player. The existing optional discovery endpoint still queries the official YouTube Data API when configured, but returned candidates require separate review and are not playback sources.

The PWA service worker registers under `/retro-radio/` and precaches the launch URL and static shell (cache `retro-radio-shell-v16`). The cached page shell can render without the catalogue API, but browsing still requires a network connection; native OS installation prompts were not tested.

## Tests

```powershell
npm test
```

No database migration or production data operation is part of startup or testing.
