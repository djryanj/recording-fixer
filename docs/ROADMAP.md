# Roadmap

What we intend to do next that is not in [FEATURES.md](FEATURES.md) (the product's scope) because it is about how the project is run, or is a loose end from a release. Newest first. Remove an entry when it ships.

## Release process: changelog entries from merged pull requests

*Proposed 2026-12-17, after 0.2.0 and 0.2.1.*

### Problem

Releases keep needing someone to write changelog entries by hand after the fact:

- 0.1.1 was prepared with two lines (the Dependabot ones) when twelve pull requests had merged.
- 0.2.0 was tagged with only the editor changes in its section, and needed a follow-up pull request (#57) and a hand edit of the draft release's notes to describe the CI, build and security work it also contained.

Why: the rule exists but nothing enforces it or backstops it.

- CONTRIBUTING.md and the pull-request template ask authors to add a line under `[Unreleased]`. It is an unchecked box, and CI and tooling changes were judged "not user-visible" and skipped.
- `prepare-release` only backfills lines for Dependabot pull requests (they deliberately skip the changelog, because a per-PR entry in the diff conflicts with every other open PR).
- `prepare-release` and `tag-release` close and publish the changelog without asking whether every merged PR is in it.

Requiring a CHANGELOG.md edit in every PR is not the answer: it brings back the merge conflicts that made bots exempt.

### Design

1. **A `## Changelog` block in the pull-request description.** The author writes one or two user-readable lines (or "none" for changes nobody would notice). It replaces the CHANGELOG.md checkbox in `.github/pull_request_template.md`. Because it is not in the diff, it cannot conflict, and it is written while the context is fresh.
2. **`prepare-release` collects entries for every PR merged since the last final tag**, not only Dependabot's:
   - the text comes from the PR's `## Changelog` block, falling back to the PR title (the squash commit's subject, so this works with git alone);
   - the section comes from the conventional-commit prefix: `feat` to Added, `fix` to Fixed, everything else to Changed;
   - each line gets its `([#N](…))` link, and a PR that already has a `[#N](` link in CHANGELOG.md (a hand-written entry) is skipped, as the bot path does now;
   - a block saying "none" omits the PR.
   The release pull request is the review point: wording is fixed there, before the tag.
3. **A safety net.** `just tag-release` and `release.mjs verify` refuse to continue if a PR merged since the last final tag has neither an entry nor a "none" block, listing them. That would have caught both 0.1.1 and 0.2.0.
4. **A soft check on pull requests.** A CI job (or the existing `changes` job) warns, without failing, when the description has no `## Changelog` block.

### Work

- `scripts/release.mjs`: generalise `botMerges` to all merged PRs; read PR bodies with `gh` when available (already a prerequisite for `just check-ruleset`), titles alone otherwise; add the verify step. Tests alongside the existing bot-entry tests (`scripts/release.test.mjs`).
- `.github/pull_request_template.md`, CONTRIBUTING.md ("Pull requests", "Releasing") and docs/RELEASING.md.
- Keep honouring hand-written `[Unreleased]` entries; they remain the way to write something richer than a PR block.

### Decisions to confirm

- Whether maintenance PRs (`ci`, `docs`, `chore`, `test`) belong in the release notes at all or only on request. 0.1.1 and 0.2.0 chose to list the CI and build work; the default here would do the same.
- Whether the PR check should ever block. Starting as a warning is the cheaper experiment.

## Smaller loose ends

- **End-to-end test timeouts.** Two different e2e tests timed out at 10 s on a slow runner and passed on re-run (#56). The waits that depend on measurement (the loudness lane) could be longer, or retry once. Separate small change.
- **CI on pull requests opened by the `ffmpeg pin` workflow.** Pull requests opened with the workflow token do not start CI; today someone closes and reopens each one. A fine-grained token or a GitHub App token as a secret would remove that.
- **macOS runner capacity.** The release's macOS build was abandoned (no runner within 15 minutes) four times in a row on 2026-12-16 and passed on the fifth try; CI's macOS job does the same. Decide whether to keep retrying by hand, or to change the runner label (e.g. a pinned `macos-14`) after checking that the universal build works there.
- **Cover art for AIFF** (an ID3 `APIC` frame in the AIFF's ID3 chunk) was left out of 0.2.0 on purpose; support in other software is patchy.
- **Look at the update dialog in a real window** (0.2.1 shipped it with component tests only; CI's e2e switches the update check off).
