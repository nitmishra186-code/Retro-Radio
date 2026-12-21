# Feature Stability

Updated: 2026-12-19

This register describes the verified scope of the standalone Retro Radio project. Statuses do not imply production readiness.

## Standalone startup and HTTP API — COMPLETE

- **Verified scope:** The independent server starts on the default loopback port `5180`; `/api/health`, `/retro-radio/`, and the catalogue endpoint respond. The catalogue contains 14 category records, five metadata records, and every valid MP3/WAV in `music/`.
- **Evidence:** `npm start` logged `http://localhost:5180/retro-radio/`; HTTP probes returned health success and page status 200; `npm test` passed 28/28 tests.
- **Remaining limits:** Catalogue fallback and live listener state are process-local. No database or production deployment is configured.

## Responsive homepage, browsing, and Rain Mode — PARTIAL

- **Verified scope:** The existing English listening page retains its background, branding, compact player, and Rain Mode behavior. The frontend renders all 14 catalogue categories, filters songs locally when a category changes, and displays an empty-category message.
- **Evidence:** Focused frontend tests cover all-category rendering, category switching, empty categories, metadata-only entries, and Rain Mode state.
- **Remaining limits:** Live polling UI remains out of scope. Folder scanning derives artist/title metadata only where the filename provides useful text.

## PWA shell caching — PARTIAL

- **Verified scope:** The service worker continues to precache the launch URL and static shell under cache `retro-radio-shell-v16`.
- **Evidence:** The HTML, styles, queue/player scripts, manifest, and artwork remain in the shell precache list.
- **Remaining limits:** Catalogue and live APIs need network access. The platform-specific install prompt and a full offline listening workflow were not verified.

## Catalogue, queue, and live endpoints — PARTIAL

- **Verified scope:** The fallback preserves 14 categories and five metadata-only songs. Category selection, empty states, verified-track queueing, previous/next navigation, and automatic next-track handling are connected to the existing player and queue.
- **Evidence:** Focused frontend and queue tests cover category selection, queue additions, metadata-only rejection, player controls, and ended-track progression; route tests check filtering for every category.
- **Remaining limits:** The configured database is not used by the standalone app. No current catalogue entry has a verified playable source; favourites persistence, queue editing, and live polling remain out of scope.

## Authorized audio playback — BLOCKED FOR CATALOGUE

- **Verified scope:** The UI only enables playback after the existing source validator confirms interactive rights, territory, validity, and supported MIME type. Metadata-only songs remain disabled.
- **Evidence:** Focused tests exercise source gating and player events with explicitly injected test-only audio metadata.
- **Remaining limits:** The real fallback catalogue still has no authorized audio file or stream. Production playback cannot be claimed until a rights-cleared source is supplied and tested.

## Source backup and project separation — COMPLETE

- **Verified scope:** The dated backup contains 32 inventoried source files; every matching original file has the same SHA-256 hash. The standalone runtime has only Express and dotenv as direct dependencies and no ExamPLATFORM references in its server, public assets, or package manifest.
- **Evidence:** SHA-256 comparison of all 32 backup entries; `npm ls --depth=0`; focused search for ExamPLATFORM, database, and auth runtime dependencies returned no matches.
- **Remaining limits:** ExamPLATFORM already had a large dirty/untracked worktree during the task. This verification covers the 32 backed-up files and the standalone runtime, not a clean baseline for every unrelated repository file.
