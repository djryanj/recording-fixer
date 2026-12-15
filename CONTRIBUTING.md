# Contributing

Thanks for helping. This is a small, free tool; the goal is that it never damages a recording and stays fast on multi-GB files.

## Before you start

- For anything bigger than a bug fix, open an issue first so we agree on the approach.
- Read [docs/FEATURES.md](docs/FEATURES.md) (scope) and [docs/ANALYSIS.md](docs/ANALYSIS.md) (decisions and why). [CLAUDE.md](CLAUDE.md) holds the engineering rules in full.
- Set up your machine with the [developer setup in the README](README.md#developer-setup). Windows 11 is the primary platform; macOS is verified by CI only.

## Workflow

1. Fork the repo and branch from `main`.
2. Make the change, with tests (see below).
3. Run `just ci` (or the equivalent commands in the README) and fix anything it reports.
4. Open a pull request and fill in the template. CI must be green before review.

## Rules that matter most

- **Never modify user recordings by default.** Repair writes a new file; in-place repair is an explicit choice that keeps a `.bak`.
- **Never touch a file Serato is still writing** (open handle or recent mtime). This has tests; keep them passing.
- **No silent truncation.** If AIFF output would exceed the 4 GB chunk limit, fail loudly. Never write a wrapped size.
- **Bounded memory.** Stream or memory-map; never read a multi-GB file into memory or send audio over Tauri IPC as JSON.
- **Core crates are pure.** No Tauri imports and no global state in `crates/*`, so they stay testable.
- **Paths are `Path`/`PathBuf`**, never string concatenation. Handle spaces and non-ASCII.
- **No new dependency without checking its license.** The project is GPL-3.0-or-later and `cargo deny` rejects anything incompatible. Mention new dependencies in the PR.

## Tests

A change is not done until the relevant layers pass:

| Change touches            | Run                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| `crates/*`                | `cargo test --workspace` (write the failing test first; fixtures are generated in code)           |
| `ui/src/lib/*.ts`         | `npm --prefix ui test`                                                                            |
| Svelte components         | the same, plus a component test against the fake backend in `ui/src/test/backend.ts`              |
| Anything user-visible     | `just e2e` (Windows; rebuild the exe first, or it tests the old app)                              |
| Any Rust                  | `cargo fmt --all --check` and `cargo clippy --workspace --all-targets -- -D warnings`             |
| Dependencies              | `cargo deny check`                                                                                |

Tests that need the real sample recordings are `#[ignore]` and optional: `just test-samples`. Do not commit sample `.aif` files; the small golden fixture in `tests/fixtures/` is the only one.

If a test fails, ask whether the app or the test is wrong. Both happen.

## Style

- `cargo fmt` and clippy clean, no warnings.
- Comments are sparse and explain why, not what. Match the surrounding code.
- UI changes stay inside the design tokens in `ui/src/app.css`: no rounded cards, no blue/teal accents, no system-ui fonts. Keep wording plain.

## Commits and pull requests

- Small, focused commits with a message that says why.
- User-visible changes get a line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md). Dependabot PRs touch no changelog (every one would edit the same line and conflict with the rest); `just prepare-release` adds a line for each one merged since the last release.
- Docs-only PRs skip the build jobs; the required check is the single "CI result".
- One topic per PR. Include how you tested it and, for UI changes, a screenshot.
- Say which platform you tested on. Do not claim macOS behaviour works unless CI or a Mac confirmed it.

## Cutting a release

Maintainers only. The version lives in `[workspace.package]` in the root `Cargo.toml` (`ui/package.json` is kept equal), and releases are tags named `vX.Y.Z` (or `vX.Y.Z-rc.N` for a candidate).

1. From a clean, up-to-date `main`: `just prepare-release 0.1.0-rc.1`. This creates `release/v0.1.0-rc.1`, bumps `Cargo.toml`, `Cargo.lock`, `ui/package.json` and `ui/package-lock.json`, commits and pushes. It first adds a changelog line for every Dependabot PR merged since the last final release tag (skipping any already listed), then, for a **final** release, dates the changelog's open section, leaves a fresh `Unreleased` above it and updates the link definitions at the foot of the file (`[Unreleased]` and a new `[X.Y.Z]` compare link) (a pre-release leaves the changelog open, so the final version collects everything the candidates did).
2. Open a PR from that branch into `main`, let CI pass, merge it.
3. `git checkout main && git pull`, then `just tag-release 0.1.0-rc.1`. It refuses unless `main` is clean and matches `origin/main`, the versions match, and (for a final release) the changelog has the dated heading; then it tags and pushes the tag.

The tag starts the **Release** workflow, which builds and tests the installers and drafts the GitHub release; see [docs/RELEASING.md](docs/RELEASING.md) for what it does, the trial run, and how to set up signing.

A pre-release is not offered by the app's update check (which only looks at the latest *full* release), so announce candidates yourself.

## Branch protection

Maintainers only. What protects `main` is a GitHub **ruleset**. [.github/rulesets/main.json](.github/rulesets/main.json) is its record, but **GitHub never applies that file**: editing it changes nothing until you apply it. The only required status check is `CI result`, the gate job at the end of [ci.yml](.github/workflows/ci.yml). It treats skipped jobs (docs-only changes) as passing, which requiring the jobs individually cannot do: a skipped matrix job reports a name nobody requires, and the PR sits at "Expected" forever.

To apply the file (the first time use `-X POST repos/{owner}/{repo}/rulesets` and no id):

```sh
id=$(gh api repos/{owner}/{repo}/rulesets --jq '.[] | select(.name=="Protect main") | .id')
gh api -X PUT repos/{owner}/{repo}/rulesets/$id --input .github/rulesets/main.json
```

`just check-ruleset` compares the live ruleset with the file. The **Ruleset drift** workflow runs the same check weekly and after any push to `main` that touches the file, so a forgotten apply (or a change made in the web UI) shows up as a failed run. It compares only what the file states; `bypass_actors` is skipped in CI because the API hides it from the workflow's token.

## Logging and privacy

- The app writes a local log (`src-tauri/src/logging.rs`) through the `log` crate: use `log::info!`/`warn!`/`error!` in `src-tauri`, and log **file names, not full paths**. Failures returned to the UI from a command should go through `logged(...)`.
- The app collects no data and that is a promise ([PRIVACY.md](PRIVACY.md)). Do not add telemetry, analytics or crash upload. Any new network access needs an opt-out, must send no identifiers, and must be described in `PRIVACY.md` in the same pull request. End-to-end tests set `RECORDING_FIXER_NO_UPDATE_CHECK` so they never touch the network.

## Security

Please do not file security problems as public issues. Use GitHub's private vulnerability reporting on the repository's Security tab.

## License

The project is [GPL-3.0-or-later](LICENSE). By submitting a contribution you agree it is licensed under the same terms. There is no CLA.
