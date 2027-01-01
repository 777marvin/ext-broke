# Contributing

Thanks for considering a contribution to broke! This project is small and
deliberate: the following conventions keep it that way.

## Setup

```powershell
npm ci
npm run typecheck    # tsc --noEmit
npm test             # full suite, including loopback HTTP and child-process fixtures
npm run coverage    # per-file thresholds, including extracted critical modules
npm run validate:ui # assembled JSX templates: syntax and host-contract prop types
npm run check:docs   # links, release claims, README config table vs. the schema
npm run check:files  # allowlist over git ls-files (the release tarball is a git archive)
npm run check:version # lockfile sync + exact-version-with-tag invariant
```

All applicable checks must pass before a change is ready. There are no lint rules
beyond TypeScript itself (`tsconfig.json`) - an ESLint/format gate was
deliberately deferred during the 2026-08-29 review remediation (BRK-026):
the setup cost outweighed the benefit while the critical-module branch
coverage gate (`npm run coverage`) was still being established. Revisit
once the test suite grows beyond its current shape.

## What to work on

- Open an issue first for non-trivial changes (bug reports and feature
  requests both welcome, templates exist).
- Planned features with implementation specs live in
  [docs/roadmap.md](docs/roadmap.md): check there before proposing something
  new, and update the doc when you implement a spec.
- Keep the honest-numbers culture: savings figures in docs are measured,
  not promised. If you change the pipeline, update the affected docs
  (`docs/overview.md`, `docs/token-saving.md`) and the README.

## Commit conventions

- [Conventional Commits](https://www.conventionalcommits.org/): `feat:`,
  `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.
- Every user-visible change gets a [Keep a Changelog](https://keepachangelog.com/)
  entry in `CHANGELOG.md` under `[Unreleased]`.
- Releases follow [Semantic Versioning](https://semver.org/) with annotated
  tags (`git tag -a vX.Y.Z -m "Release X.Y.Z"`).

## Versioning policy ("Option B")

- Between releases, `main` always carries a **development version**
  (`X.Y.Z-dev`). Right after tagging a release, bump `main` to the next
  `-dev` version in its own commit.
- The **release commit** sets the exact version (`X.Y.Z`), is tagged
  `vX.Y.Z`, and is the only commit a release tag may point at.
- `npm run check:version` enforces both invariants (lockfile metadata sync,
  exact-version-with-tag / dev-version-without-tag) locally and in CI, and
  again on the tagged commit inside the release workflow before signing.

## Testing

- New behavior needs regression tests in `tests/` (plain node:test with
  tsx, no framework). Compression passes are pure functions; test them
  on synthetic conversations.
- Filesystem and updater tests use disposable directories and real child
  processes; HTTP tests use loopback servers. Do not run fixtures against normal
  profiles or installations. CI retains Linux Node 22/24 runs and adds focused
  Windows filesystem/process regressions. Fake-host tests do not replace a real
  AiderDesk smoke test; see [audit verification](docs/audit-remediation.md).
- Keep logs, screenshots, local profiles and working notes in ignored locations
  such as `.superpowers/`. Run `npm run check:files` and inspect the complete PR
  file list before pushing; the release archive includes every tracked file.
- Test fixtures that look like secrets (`sk-…`, `ghp_…`, `AKIA…`) are fake
  by design, they verify `maskSecrets`. Keep them obviously fake.
- A test that reads the repository itself must not assume facts the
  checkout cannot know. Only the `test` job and the release workflow set
  `fetch-tags: true`; every other CI job gets a tagless shallow clone, and
  the test suite runs in those jobs too. A repository-level assertion that
  needs tags has to skip when there are none - see the two tests in
  `tests/docs-gate.test.ts` that touch the real changelog.

## Releasing

Push order is forced, and it has one visible consequence:

```bash
git push origin main    # 1. the branch first
git push origin vX.Y.Z  # 2. then the tag
```

The tag has to come second, because `release-sign-and-publish.yml` refuses
to release a tag that is not an ancestor of protected `main`. The
consequence is that `main`'s own CI run starts before the tag exists, so
the two `check:version` failures ("no tag vX.Y.Z points at HEAD") on the
branch run are **expected on release day** and clear on a re-run. The
authoritative check is the release workflow's own run, which has the tag.
Do not weaken `check-version` to hide this; it is what makes the
tag-and-metadata invariant real.

## Deploying

Normal updates happen inside AiderDesk itself: `/broke update` installs
the latest tagged release from GitHub (see README). The script below is
for first installs on a fresh machine and for testing uncommitted changes.

The extension deploys into `~/.aider-desk/extensions/broke/` via
`scripts/deploy.ps1` (works from this repo):

```powershell
.\scripts\deploy.ps1 -Category extensions -Name broke -InstallDeps
```

The script refuses a dirty working tree, is atomic (previous installation
is restored on failure), and never copies `.git`, `node_modules`, `.env*`,
`*.pem`/`*.key`/`*.p12`/`*.pfx`/`*.log`, `.aider*` or `stats.jsonl` - at any
depth (nested files are filtered too). Roll back with `-FromTag <previous-tag>`.

### If the installed folder has a different name

The host loads whatever folder it finds, not the name this repo expects. When
an install still sits under an old folder name - `ext-broke` from before the
repo folder was renamed to `broke` - two things break at once: `deploy.ps1`
targets `extensions/broke` and would create a SECOND copy of the same
extension, and AiderDesk's `extensions.disabled` list may still carry an entry
for the documented path.

Quit AiderDesk first: the running host keeps the extension folder as a working
directory, so Windows refuses the rename (`Der Prozess kann nicht auf die Datei
zugreifen, da sie bereits von einem anderen Prozess verwendet wird`) even
though the files inside stay writable - which is why a plain copy over the old
folder works as a stopgap.

1. Quit AiderDesk.
2. `Rename-Item "$env:USERPROFILE\.aider-desk\extensions\ext-broke" broke`
3. Remove the stale entry from `%APPDATA%\aider-desk\config.json` under
   `extensions.disabled`. This step matters: the entry names the TARGET path
   (`...\extensions\broke\index.ts`), which points at nothing while the folder
   is still called `ext-broke` - and silently disables broke the moment the
   folder is renamed.
4. Start AiderDesk, then deploy as usual:
   `.\scripts\deploy.ps1 -Category extensions -Name broke -InstallDeps`
5. Verify in `%APPDATA%\aider-desk\logs\combined-*.log`: `Broke loaded` and
   `Loaded and initialized extension: Broke`.

## Code of conduct

Be constructive. This is a hobby-scale project; maintainers respond as
time allows. No harassment, no entitlement.
