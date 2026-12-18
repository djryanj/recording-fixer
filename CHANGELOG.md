# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). The app version is `[workspace.package] version` in the root `Cargo.toml`.

## [Unreleased]

## [0.2.2] - 2026-12-18

### Added

- **Debug mode** (Settings > Troubleshooting, next to the log file). It makes the log much more detailed so a problem that only happens on one computer can be diagnosed without a special build: the touch, touchpad and wheel events the window receives (also shown in a small panel), the audio devices and formats found and opened, what each folder scan found and why, how long slow steps took, ffmpeg's arguments and output (no folders or tag text), and a short trail of what you did. Off by default; the log is allowed to grow to 5 MB per file while it is on; nothing leaves your computer.
- The log now always records, once per start, a few lines about the machine (OS version, web view version, window and screen scale, touch support, ffmpeg's version), and audio glitches and audio device errors (which were printed where nobody could see them).

### Changed

- **Pinch-to-zoom follows how fast you pinch.** A gentle pinch is controllable, a quick one covers a lot of range. A mouse-wheel notch with Ctrl is unchanged.

### Fixed

- **A touchpad pinch did nothing on some Windows laptops** (a touchscreen pinch and Ctrl+wheel worked). The window now lets the touchpad pinch through to the timeline; the browser's own page zoom (Ctrl+wheel, Ctrl +/−/0, a pinch outside the timeline) stays off.

## [0.2.1] - 2026-12-17

### Added

- **Undo and redo in the editor.** Every edit (split, trim, remove, reorder, typed start/end times) can be undone with the **Undo** button or `Ctrl+Z` (`Cmd+Z` on a Mac), and redone with **Redo**, `Ctrl+Shift+Z` or `Ctrl+Y`. Dragging a trim handle counts as one step.

### Changed

- **Zooming centres on the playhead.** The zoom buttons and keys, a pinch and Ctrl+wheel now all zoom in on (and keep in the middle of the view) the playhead, and not on the pointer. Dragging across a waveform still zooms to that stretch.
- **The arrow keys follow the zoom.** One press moves about eight pixels of the timeline: a large step when zoomed out, shrinking as you zoom in, to exactly one sample frame when zoomed right in. Shift is ten times that, Alt a tenth, and Ctrl is always one sample.
- A newer version is now announced in a dialog that shows what is new, instead of only a small status-bar note. You can **Download…**, **Skip this version**, **Remind me tomorrow** or **Turn off update checks**. It waits until the editor and any export are closed, is announced again on the next start the same day (the old note vanished on a second start), and a check by hand in Settings overrides an earlier skip. Nothing new is sent anywhere: the choices stay on your computer (see the privacy policy). ([#58](https://github.com/djryanj/recording-fixer/pull/58))

### Fixed

- **Pinch-to-zoom and Ctrl+wheel zoom jumped about or drifted.** A trackpad pinch sends many events per frame, and each one worked from a view the previous one had not finished updating, so the view ran away. Zoom now updates the view at once.
- The release notes lost the word `no-ffmpeg` in the installing text, because the release workflow let the shell swallow it. ([#58](https://github.com/djryanj/recording-fixer/pull/58))

## [0.2.0] - 2026-12-16

### Added

- Cover art for MP3 and AAC exports: choose a JPEG or PNG in the Name, folder & tags tab and it is embedded as the front cover. It is copied as is, checked first (type and size), and not remembered between exports.

### Changed

- Clicking the waveform or ruler in the editor now puts the playhead there instead of starting playback, so you can split or trim at that point; playback that is already running carries on from the new spot.
- Exporting shows a dialog that locks the window, with progress, an estimate of the time left and a Cancel button, and finishes with a button that shows the file in Explorer or Finder.
- Updated Tauri to 2.13. Its Rust crates and npm packages have to move together, so they were updated in one change. ([#47](https://github.com/djryanj/recording-fixer/pull/47))
- Windows builds: ASIO builds again with the current ASIO SDK and the newer Visual Studio on GitHub's runners ([#43](https://github.com/djryanj/recording-fixer/pull/43)), and the SDK download is checked against a pinned SHA-256, so a changed download fails the build instead of being built in ([#44](https://github.com/djryanj/recording-fixer/pull/44)).
- CI: the required "CI result" check now fails when any job is cancelled, abandoned or timed out, not only when one fails ([#46](https://github.com/djryanj/recording-fixer/pull/46)). A weekly check (`just check-ruleset`) compares GitHub's branch ruleset with `.github/rulesets/main.json` ([#50](https://github.com/djryanj/recording-fixer/pull/50)).
- Dependabot opens Rust and npm updates as one pull request, since Tauri needs both updated together ([#48](https://github.com/djryanj/recording-fixer/pull/48)). Its changelog lines are now written when a release is prepared, not on every Dependabot PR, which had made them conflict with each other ([#42](https://github.com/djryanj/recording-fixer/pull/42)), and that step now also updates the changelog's links ([#51](https://github.com/djryanj/recording-fixer/pull/51)).
- The Windows installer's ffmpeg is pinned: its release, archive and SHA-256 are in `scripts/ffmpeg-pin.json`, and the build refuses anything else, so a change upstream cannot reach an installer unreviewed. A weekly workflow checks the pinned file is still downloadable and opens a pull request when a newer month-end build exists. This also fixes the Windows build, which broke when FFmpeg-Builds moved to a new address and changed its file names. ([#56](https://github.com/djryanj/recording-fixer/pull/56))
- chore(deps): bump the actions group across 1 directory with 2 updates ([#39](https://github.com/djryanj/recording-fixer/pull/39))
- chore(deps): bump the rust-and-npm group in /ui with 8 updates ([#49](https://github.com/djryanj/recording-fixer/pull/49))

### Fixed

- "Show" after an export opened Documents instead of the exported file on Windows when the path contained spaces.

### Security

- Updated `serde_json` to 1.0.157, which fixes three advisories (RUSTSEC-2026-0649, -0650 and -0659). ([#43](https://github.com/djryanj/recording-fixer/pull/43))

## [0.1.0] - 2026-11-28

First public version.

### Added

- Finds Serato DJ recordings (`.aif`) in `_Serato_/Recording` and `Recording temp`, including `_Serato_` folders on external drives, and lists them as the diagnosis runs.
- Diagnoses the broken-header bug (zeroed `FORM` size, `COMM` frame count and `SSND` size) from the header and file tail only, without reading the audio. Files still held open or recently modified are marked in use and never touched.
- Repairs broken files into a new file by default; in-place repair is an explicit choice and keeps a `.bak`.
- Non-destructive edit list: trim, split, remove and reorder clips, and combine several recordings, including ones with different sample rates. Nothing is rendered until export.
- Waveform timeline with rubber-band zoom down to single samples, drag to trim or reorder, and sample-accurate click, keyboard and `#N` positioning.
- Audio preview through WASAPI, ASIO (Windows build option) and CoreAudio, with device and output-pair selection.
- Export to AIFF, MP3 (CBR, VBR, ABR) and AAC through ffmpeg, with ID3 tags, filename and tag templates, and fades applied identically for every output.
- Apple AAC encoding on Windows through the user's own `CoreAudioToolbox.dll`, with encoder delay compensated. Encoder choice is detected at startup and can be overridden.
- Each release also has a smaller `no-ffmpeg` installer of each kind, for people who bring their own ffmpeg; the app tells you how to add one.
- Windows and macOS installers with ffmpeg included (an LGPL build), produced by a tag-triggered release workflow that tests the installed Windows app before drafting the release, with optional code signing (see docs/RELEASING.md). A user guide (docs/USER-GUIDE.md, linked from Settings > About) and a list of bundled components (docs/THIRD-PARTY.md).
- A loudness graph under the waveform (as recorded, and after processing, with the target), filled in progressively while a recording is measured for the first time. Measuring a 3 hour recording takes about 12 seconds (it took minutes in development builds before the audio crates were optimised there).
- Fades have their own tab in the editor, with quick presets, and a section in Settings.
- Hear the loudness processing in the editor preview (its own Loudness tab), with seeking, trimming and reordering all heard processed; the first measurement of a recording shows progress and is remembered.
- Waveforms now appear as they are built, with a visible progress mark, instead of after the whole file has been read.
- Loudness maximizer on export: match a target loudness (LUFS) or raise to a peak limit, with a leveller that follows the whole set (beatmixes down, quiet tracks up, breakdowns kept) and a true-peak lookahead limiter. Keeps the recording's bit depth, dithers 16-bit. Off by default. See [docs/MAXIMIZER.md](docs/MAXIMIZER.md).
- A local log file (errors, panics and what the app did) with Settings buttons to show it or copy it for a bug report. It is never sent anywhere.
- A private update check: one anonymous request to GitHub's public release list, at most daily, switchable off in Settings; it never downloads or installs anything. See [PRIVACY.md](PRIVACY.md): the app collects no data, ever.
- Settings dialog, Auto/Dark/Light theme, and an About page with licence and non-affiliation notices.
- CI for Windows and macOS (including the end-to-end suite against the real app on Windows, driven through msedgedriver), plus Dependabot and a `cargo deny` dependency policy. CI compiles no tools from source: the Tauri CLI is a UI dev dependency (`npm --prefix ui install`, used by the `just` recipes), and ffmpeg is a pinned, cached download.

### Changed

- chore(deps): bump the actions group across 1 directory with 2 updates ([#29](https://github.com/djryanj/recording-fixer/pull/29))
- chore(deps): bump the rust-minor-patch group across 1 directory with 5 updates ([#30](https://github.com/djryanj/recording-fixer/pull/30))
- chore(deps): bump the npm-minor-patch group across 1 directory with 9 updates ([#32](https://github.com/djryanj/recording-fixer/pull/32))
- chore(deps-dev): bump the npm-minor-patch group across 1 directory with 3 updates ([#25](https://github.com/djryanj/recording-fixer/pull/25))
- chore(deps-dev): bump jsdom from 30.1.3 to 31.0.0 in /ui ([#26](https://github.com/djryanj/recording-fixer/pull/26))
- chore(deps): bump the actions group across 1 directory with 3 updates ([#5](https://github.com/djryanj/recording-fixer/pull/5))
- chore(deps): bump the npm-minor-patch group in /ui with 3 updates ([#20](https://github.com/djryanj/recording-fixer/pull/20))
- chore(deps): bump the rust-minor-patch group across 1 directory with 2 updates ([#24](https://github.com/djryanj/recording-fixer/pull/24))
- chore(deps): bump ringbuf from 0.5.3 to 0.6.0 ([#21](https://github.com/djryanj/recording-fixer/pull/21))
- chore(deps): bump the actions group across 1 directory with 5 updates ([#22](https://github.com/djryanj/recording-fixer/pull/22))

### Known limitations

- macOS is covered by CI only and has not been run on a Mac.
- Real ASIO hardware (DJM-S7, DDJ-SX) is untested; ASIO4ALL and WASAPI were verified.
- Preview playback does not include fades.
- Installers, bundled ffmpeg and code signing are not set up yet.

[Unreleased]: https://github.com/djryanj/recording-fixer/compare/v0.2.2...HEAD
[0.2.2]: https://github.com/djryanj/recording-fixer/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/djryanj/recording-fixer/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/djryanj/recording-fixer/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/djryanj/recording-fixer/releases/tag/v0.1.0
