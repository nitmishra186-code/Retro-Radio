# Feature Stability

Updated: 2026-12-22

This register records the verified standalone project scope. Browser layout is not marked visually verified because a usable browser capture runtime was unavailable in this session.

## Catalogue and local audio — VERIFIED

- The authoritative folder library contains 36 MP3 files. Audio files remain in `music/` and were not changed.
- The API returns 14 category records plus the 36 folder tracks.
- Focused HTTP coverage verifies a 32-byte request returns `206 Partial Content` and a matching `Content-Range` header.
- Native audio, queue, previous/next, seek, volume and end-of-track tests pass.
- Playback was tested by existing unit harnesses; a real-browser playback session was not captured in this session.

## Player and personal library — CODE AND UNIT VERIFIED

- One native audio element remains the playback source; queue and Now Playing controls share the existing queue/player.
- Search and category chips filter playable local tracks. Favourites and the 20 most recently played tracks are saved in browser local storage.
- Catalogue polling now leaves the current queue/shuffle/history state intact when the returned track list is unchanged.
- Responsive layout rules cover the 360 px compact player and narrow drawer sizing. Visual review at the requested viewport matrix is still pending.

## Radio Worlds and Rain Mode — CODE AND UNIT VERIFIED

- Seven named worlds update the actual background scene and palette and persist the selected world in local storage. Scene selection does not call the audio element or queue; View Transitions are used where supported, with an immediate fallback.
- The normal site no longer uses the prior market wallpaper with another brand’s sign. That file remains preserved on disk, but it is not in the active scene or service-worker precache.
- Rain Mode remains a separate toggle and does not call or reset playback.
- Existing original artwork is reused with different crops and colour treatments; separate new photographic artwork for each world was not generated.

## Community Chat — API TESTED, PROCESS LOCAL

- Server-Sent Events provide live chat messages and connected-client presence for the current Node process.
- Message validation, per-session rate limits, link rejection, reporting, admin-only moderation/removal and pinned announcements are covered by HTTP tests.
- Admin access requires `RETRO_RADIO_ADMIN_TOKEN` on the server. Messages and reports clear when the process restarts; counts are not aggregated across multiple server instances.
- Chat has not been exercised in a real browser session during this audit.

## Policies, creator and PWA — ROUTE/STATIC CHECKED

- Privacy and Terms pages match current local storage and in-memory chat behavior.
- The supplied Instagram link appears in the creator and footer sections. No email address is published.
- PWA cache version is `retro-radio-shell-v37` and includes the current chat client and policy pages. Offline catalogue/audio behavior is not provided.

## Validation evidence and limits

- The full existing suite passed **41/41 tests** using a project-local `TEMP`/`TMP` directory. The original watcher failure came from Windows denying a rename in its sandbox-managed temp directory; the test itself was not skipped or weakened.
- Screenshot capture could not run: no browser automation package/browser connector is available, and the installed Edge launch shim produced no screenshot output. No visual verification is claimed.
- No GitHub push or deployment was made.
