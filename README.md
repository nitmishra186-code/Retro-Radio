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
- `docs/PREMIUM_AUDIT_BASELINE.md` and `docs/retro-radio-pre-premium-baseline.zip`: pre-audit Git state, song count, and rollback snapshot of prior uncommitted work.

The standalone app has no ExamPLATFORM imports, database connection, login/session dependency, uploader, or database migrations. `GET /api/retro-radio/catalog` combines the static fallback with every valid MP3/WAV directly inside `music/`. Files are neither moved nor modified. The API preserves `/live`, `/live/advance`, `/listeners/heartbeat`, and `/discover`. Live state and listener counts remain process-local.

## Browsing and playback scope

The native player layout is retained. The page provides seven persistent Radio Worlds that synchronize the hero and page scene, plus a separate searchable library with filters for categories containing playable local tracks. Distinct original photography for all seven worlds remains pending; existing fallback images and scenes stay in place. Metadata-only fallback entries are not offered as playable music. Only tracks that pass the existing rights and audio-format checks can enter the queue. No remote font is fetched; typography uses Segoe UI/system UI with Georgia and system serif fallbacks to avoid font loading shifts.

Selecting a folder track queues and plays it directly from the original file; initial playback waits for a user action. Shuffle starts enabled and is saved in browser storage. Previous/next navigation, seek, volume, browser-saved favourites and listening history, queue editing, shuffle/repeat, and automatic next-track handling use the existing native player and queue module. The queue remains the sole playback source. Current tracks in the music library get a separate keyboard-accessible favourite control.

The server watches `music/`, refreshes its catalogue after filesystem changes, and performs a safe periodic rescan. The browser refreshes the catalogue primarily through server-sent catalogue events, with a slower recovery poll. It leaves the queue intact when a catalogue refresh returns the same tracks, so routine refreshes do not reset shuffle/history or replace the current queue.

The original frontend has no YouTube IFrame player. The existing optional discovery endpoint still queries the official YouTube Data API when configured, but returned candidates require separate review and are not playback sources.

## Community chat

Community Chat uses the existing Express server and Server-Sent Events; it does not require an external provider or a separate service fee. Its messages, reports, rate-limit counters, and connected-client count live in the Node process memory and reset when the process restarts. Counts reflect event streams connected to that process and do not aggregate across multiple server instances. Public messages are rate limited per temporary browser session and network address, and links are rejected. Reports are kept in memory for the current process. Admins can review the current chat and reports at `/api/retro-radio/chat/moderation`, remove a message with `DELETE /api/retro-radio/chat/messages/:id`, and post or pin announcements at `/api/retro-radio/chat/announcements`. These endpoints require `RETRO_RADIO_ADMIN_TOKEN` on the server and a matching bearer token; never place this value in browser code or source control. There is no admin UI; an authorized operator can use the protected API endpoints.

The Privacy Policy and Terms pages describe these current behaviors. The creator's Instagram profile was supplied by the owner and is linked on the homepage. No email address is published.

The PWA service worker registers under `/retro-radio/` and precaches the launch URL, static shell, community chat client, policy pages, and an optimized JPEG fallback scene (cache `retro-radio-shell-v39`). The cached page shell can render without the catalogue API, but browsing still requires a network connection; native OS installation prompts were not tested.

## Tests

```powershell
npm test
```

No database migration or production data operation is part of startup or testing.
