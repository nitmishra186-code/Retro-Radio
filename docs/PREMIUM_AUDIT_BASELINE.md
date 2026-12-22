# Pre premium audit baseline

Created before the premium audit edits on 2026-12-22.

- Git HEAD: `4d67df2` (`Sync Retro Radio catalogue to current music folder`).
- The worktree already contained prior uncommitted changes in the README, app, chat backend, tests, PWA shell and creator pages, plus existing screenshots and a feature map. These were preserved as the starting state.
- A full snapshot of all paths returned by `git status --porcelain=v1` at this point is `docs/retro-radio-pre-premium-baseline.zip`. It contains the earlier uncommitted source and screenshot files for rollback review.
- The archive stores each file by basename. Restore those files to these original project paths: `.env.example`; `README.md`; `public/retro-radio/index.html`, `radio.css`, `radio.js`, `sw.js`, `community.js`, `privacy.html`, `terms.html`; `server/app.test.js`; `server/routes/retroRadioRoutes.js`; `test/client/retro-radio/radio.test.js`; `docs/DELUX_REFERENCE_FEATURE_MAP.md`; and the seven existing root PNG screenshots listed in the archive.
- The `music/` directory contains 36 MP3 files. No song or metadata file was modified during this audit.
- Playback is implemented with one native `<audio>` element, a single queue module and validated folder audio sources. The server supports byte-range requests for local audio.
- Before premium edits, the installed dependency set is Node.js plus Express and dotenv; no browser test runner is installed in the project.

The baseline snapshot is an added archive; it does not replace or move project files.
