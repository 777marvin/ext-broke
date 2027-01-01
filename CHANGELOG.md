# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

**On versions 0.1.0 to 0.2.1:** they are development history, not releases.
They predate the tag-and-sign release process, carry no git tag, and were
never published as GitHub releases, so `/broke update` cannot deliver
them. Most later versions have both a tag and a published release; v1.2.1
has a tag but no published release (see the 1.2.1 entry). v1.4.1 is the same
case: its tag was pushed before the release workflow finished and that run's
dependency-audit gate failed, so nothing was signed or published - 1.4.2
carries the same content plus the dependency fix, and is the release to
install.

## [Unreleased]

### Fixed

- `/broke update` no longer fails when the in-place swap meets an entry the OS keeps pinned and the new release does not ship. A directory left in the installation (seen live on Windows against v1.4.2: a `coverage/` folder) made `replaceInstallationInPlace` throw `cannot stage '<entry>' for replacement` and rolled the whole update back, so the only way forward was deleting it by hand. Such an entry now stays in place and is reported through the update result's warnings; the payload is still applied completely and entries the payload *does* carry keep the snapshot-and-merge path, where a rename failure plus a failed snapshot copy still fails closed with a complete rollback. The snapshot copy now goes through the injectable `SwapIo.copyRaw` like every other write, so the fail-closed branch is actually testable.

### Changed

- The release workflow builds the GitHub release body from the tagged tree - the `## Release notes` section of `docs/releases/<version>.md`, else the matching `## [<version>]` CHANGELOG section - instead of `gh release create --generate-notes`, whose "Full Changelog" line compares against the previous git *tag*. That is how 1.4.2 shipped with an empty body pointing at the unpublished v1.4.1. The compare range now starts at the newest **published** release, relative documentation links are rewritten to tag-pinned GitHub URLs, a replay refreshes the notes via `gh release edit`, and a release with no notes fails the job instead of publishing an empty body. The generator is trusted main code (`scripts/release-notes.mjs`) reading the tag's data; `tests/release-notes.test.ts` pins the extraction, the fallback, the link rewriting and the published-tag selection.

## [1.4.2] - 2027-01-01

Requires **AiderDesk 0.88 or newer** (verified on 0.98.0); upgrade older hosts
before updating broke. See the
[release notes and upgrade guidance](docs/releases/1.4.2.md).

### Added

- The Context Press illustration was rebuilt around measured state instead of an abstract sheet stack: a light paper gauge with the real character count against `maxContextChars`, a horizontal bar whose teal head is the sealed share of the fill and whose blue rest is open to trimming, a dashed limit line with a scale derived from the configured limit, and a separate receipt card for the cumulative saving in money (labelled as an estimate with the model name; an unknown price reads "n/a" instead of a zero). The header states the percentage of the limit, "over limit" keeps the real percentage while the bar stops at the scale, and an unobserved context shows an empty dashed track reading "The first measured run fills this bar" instead of a guessed split. The drawing sits on the dialog's own paper surface, below 800px a compact block repeats the same numbers in DOM, and the new `contextShape` UI payload field still carries the split from one pre-transform observation.
- Context Press behind the compact task badge, with Control and Statistics tabs, cumulative Clean / Trim / Summarize depth choices mapped to the existing canonical presets, preserved Custom settings, a measured Replay illustration, and a native modal with a fixed Save / Cancel footer. Draft edits preserve configured backend and automation policy; advanced commands keep their immediate execution behavior, separate from Cancel. Cancel, Escape and the close control all close immediately and drop the draft without an interstitial - only Save changes settings.
- Recorded Statistics with task and explicitly selected retained-history scopes, per-step contributions and signed net reduction, 60-run timeline pages, characters or rounded estimated tokens, and separate cached provider/avoided-context counters. The read-only query bounds ledger reads to the four-file rotation ceiling (about 20 MiB, including per-file record headroom) and 250,000 physical lines, distinguishes missing/partial/unreadable data from a task the host cannot resolve, and never generates a summary. Record run history uses the existing persisted `stats.measure` preference for future records only; retained history is bounded and is not a billing or quality guarantee.
- Full Command Studio covering 100% of `/broke` commands across diagnostics, snapshots, flush, local search, ST-slicing, pipeline modes, and configuration with 2-step confirmation for mutating actions and execution indicators.
- Interactive Command & Maintenance Deck and per-tool truncation rules editor (`truncate.tools`) in `ConfigComponent.jsx`.
- Schema configuration support for ST-Slicing (`slice.*`), per-tool truncation (`truncate.tools`), search ignored files (`search.includeGitIgnored`), and per-message menu toggle (`ui.showMessageMenu`).
- Multi-agent MCP server (`mcp.ts`), CLI & Claude Code hook handler (`cli.ts`), host-agnostic core (`agent-core.ts`), and zero-build Node.js (>= 22.15) bootstrap (`scripts/broke-runner.cjs`) for Claude Code, Google Antigravity, OpenAI Codex CLI, and Cursor (roadmap S5/S6). Exposes `broke_search`, `broke_slice`, `broke_diff`, `broke_compress`, allowlisted `broke_check`, and `broke_status` over stdio JSON-RPC 2.0, plus one-command installation (`install-agent <claude|antigravity|codex|cursor>`) and portable agent skill/setup docs (`docs/agents/SKILL.md`, `docs/agents/multi-agent-setup.md`).

### Fixed

- Pin the transitive `parse5` to 8.1.1 through the existing `overrides` block (and refresh `ws`, `cross-spawn` and `semver` in the lockfile) so `npm audit --audit-level=high` is clean again; the release workflow's dependency-audit job failed on jsdom 26 -> parse5 7.3.0, and bumping jsdom to 28/29 instead crashes `tests/ui-interactions.test.ts` with `RangeError: Array buffer allocation failed`.
- Say why Escape does not close the dialog while a save or command is running. `closeOverlay()` refuses silently in that state and Escape has no disabled state, so the key press previously looked broken; it now shows the same reason the Cancel button is disabled.
- Scope the Statistics skipped-record count to the selected `This task` scope: malformed ledger lines carry no task id, so they no longer mark every task as `partial` and no longer render "Partial data" for a task with no bad records. Retained history still reports the full skipped count, and lines that cannot be attributed to any task are now a separate typed `unattributedRecords` field with its own honest note instead of inflating the task count.
- Stop the Statistics tab from re-reading and re-aggregating the whole measurement ledger on every five-second poll: the `ui-statistics.ts` snapshot is reused while `measurementRevision()` is unchanged AND the ledger files are unchanged on disk, so an unchanged ledger costs one integer comparison plus a four-file fingerprint (size, mtime and file id, measured at a 49 us median and 245 us p99 on Windows NTFS) instead of up to about 20 MiB and 250,000 lines on the extension host thread. The fingerprint is captured before the read, so a write that lands during a read still differs on the next poll.
- Show a recorded ledger written by another process in the Statistics tab: `measurementRevision()` is process-local and cannot see a foreign append, so the CLI and MCP agents - which share the same `ledgers/measure.jsonl` - stayed invisible until this process wrote again. The snapshot is now also gated on a per-file fingerprint of size, mtime and file id across the four rotation files; a changed fingerprint re-reads on the next poll. Rotation is covered by the file id, and a same-length rewrite by mtime, so neither can hide behind an unchanged size.
- Ensure Git repository operations in agent diff and keyword indexing bypass dubious ownership warnings on Windows CI and containers by passing `-c safe.directory=*` and retaining rich stderr failure diagnostics in `agent-core.ts` and `indexer.ts`.
- Resolve Windows 8.3 short path aliases (e.g. `RUNNER~1` -> `runneradmin`) across workspace path resolution in `agent-core.ts` via `safeRealpath` (`fs.realpathSync.native`), and discover repository relative prefixes natively via `git rev-parse --show-toplevel --show-prefix` in `collectGitDiffFiles` so workspace subdirectories and root paths never produce false-negative containment mismatches on Windows GitHub Actions runners.
- Negotiate only implemented MCP protocol versions in `mcp.ts`: explicitly negotiate `2024-11-05` (exporting `SUPPORTED_MCP_VERSIONS` and `negotiateMcpProtocolVersion`), negotiate unknown, synthetic, or future protocol versions (e.g. `1900-01-01` or `2025-03-26`) down to `2024-11-05` instead of blindly echoing unsupported versions, and reject JSON-RPC batch requests with an honest `-32600` (`id: null`) error response.
- Align Claude Code hook handlers with host decision-control contracts in `handleClaudeHookPayload` (`cli.ts`, `agent-install.ts`): replace oversized command outputs via `hookSpecificOutput.updatedToolOutput` (preserving tool output metadata and omitting duplicate `additionalContext`); register and handle `PostToolUseFailure` using labeled supplementary `additionalContext` without claiming replacement; pass through interruptions, images, and unparsed responses untouched; and enforce deterministic compression with `summarize: false` and `recordTelemetry: false` to eliminate unprompted local LLM calls and unconfirmed ledger modifications from background hooks.
- Account for summarizer workload independently of savings in `runAgentCompress` (`agent-core.ts`): record model invocation attempts, input prompt sizes, and response sizes unconditionally when local summarization is attempted; restrict shorter-output acceptance strictly to content replacement and claimed `summarizeChars` savings; preserve zero-savings run records in `measure.jsonl` when measurement is enabled even if summarization was rejected or produced no net reduction; gracefully handle model exceptions and empty responses without fabricating response sizes; and allow full telemetry suppression via `recordTelemetry: false` in `AgentCompressDeps`.
- Enforce slice budgets on every return path in `runAgentSlice` (`agent-core.ts`): route all successful outputs (small files below `slice.minChars`, unchanged full views, symbol focus, and interface slicing) through a final character cap respecting `maxChars` and framing markers; eliminate 1 KB minimum rounding; avoid splitting UTF-16 surrogate pairs during truncation; and ensure `keptChars === text.length` on all paths while recording modeled counterfactual savings based on actual returned sizes.
- Enforce strict runner option validation and retain process diagnostics in `runAgentCheck` (`runner-policy.ts`, `agent-core.ts`, `cli.ts`): reject arbitrary shell flags and command-injection patterns with runner-specific allowlists for `tsc`, `pytest`, `vitest`, `jest`, `npm-*`, `cargo-check`, and `go-test`; ensure all path targets (including `--junitxml` and `--outputFile` parents) remain strictly within the canonical workspace without symlink escapes; supply the default `./...` target to `go-test` only when no packages are specified; retain and combine both `stdout` and `stderr` diagnostics from successful runner processes; and separate Broke CLI flags from runner arguments using `--` while confining `--project` flag handling to `install-agent`.
- Enforce shared workspace confinement and complete layer separation in `runAgentDiff` (`agent-core.ts`, `indexer.ts`, `diff.ts`): split out `isSafeWorkspaceRelPath` so tracked, deleted, untracked, and renamed files (both origin and destination) honor sensitive-path and canonical `realpathSync` regular-file checks before any Git diff or file read; resolve Git's top-level directory separately from nested monorepo workspaces and omit cross-boundary renames; collect and label `[staged]`, `[unstaged]`, and `[untracked]` diffs independently (including canceling layers, unborn repositories, spaces, pathspec globs, and UTF-8 filenames) with hunk-derived line counts; invoke Git with `--literal-pathspecs`, `-c core.quotepath=false`, `--no-ext-diff`, and `--no-textconv`, redact permitted patch text via `maskSecrets()`, enforce the 256 KB untracked limit via `stat.size` before reading, and report filtered/size-capped entries explicitly as omitted rather than unreadable or empty diffs.
- Extract the multi-agent installer into `agent-install.ts` (re-exported from `cli.ts`) to preserve existing project configuration across `claude`, `antigravity`, `codex`, and `cursor`: update Codex `.codex/config.toml` via `toml-eslint-parser` AST source ranges without overwriting model settings, comments, unrelated MCP servers, custom `broke` keys, or CRLF line endings; upsert only `broke`-owned Claude Code hook entries using direct `command: "node"` + `args` array execution (avoiding shell interpolation of literal runner paths) while preserving foreign hooks and custom properties; target Antigravity's workspace discovery paths (`.agents/mcp_config.json` and `.agents/skills/broke/SKILL.md`) without deleting legacy `.gemini/antigravity` files; abort planning with zero writes on invalid JSON, TOML, or `AGENTS.md` marker blocks; and replace files atomically via temporary siblings with rollback and retained recovery copies on restoration failure.
- Isolate test subprocesses from parent V8 coverage (`NODE_V8_COVERAGE: ''`) in `tests/pr33-*.test.ts` and `tests/multi-agent.test.ts`: prevent child processes executing `broke-runner.cjs` via `mod.stripTypeScriptTypes` from emitting conflicting, AST-offset-incompatible coverage fragments into `coverage/tmp`, ensuring accurate 90%+ line and statement coverage reporting on Windows.
- Expand Windows CI regression matrix in `.github/workflows/ci.yml` with `tests/multi-agent.test.ts` and `tests/pr33-*.test.ts`, and add an explicit `runner-smoke-22-15` job pinned to Node 22.15.0 to verify the runtime floor.
- Preserve tool truncation limits (`maxLines`, `maxKB`) when toggling exemption state in `ConfigComponent.jsx`.
- Fix deletion of dictionary entries (such as per-tool truncation rules) in `mergeConfigDraft` so reset actions persist cleanly.
- Synchronize host configuration after executing commands from the settings maintenance deck in `ConfigComponent.jsx`.
- Trigger live UI data refresh on `/broke reset` and `/broke flush` commands so the status bar badge immediately reflects cleared task stats.
- Guard against confirmation cross-talk across parameterized command builders in `StatusBadge.jsx`.
- Evict cached `scripts/ui-template-source.cjs` from Node's `require.cache` on extension hot-reload and read `scripts/ui-config-helper.js` dynamically so in-place updates in a running AiderDesk instance never inject a stale helper closure without `brokeCommandIsMutating` (`ReferenceError` in `ext-broke/broke-status`).

### Changed

- Adopt `@aiderdesk/extensions` 0.48.0 - the SDK shipped with AiderDesk 0.98 - and re-verify the vendored host UI contract against the v0.98.0 host source (commit `422e3e6`). The type diff 0.41.0 -> 0.48.0 is additive for everything broke consumes: `UIControlProps` gained only `openFileInEditor?`, the placement list only `workspace-section`, and every hook and context method this extension uses keeps its signature, so no component, tool or hook changed. The breaking SDK changes in that range (`PromptFinishedEvent.responses` -> `messages`, `AgentStepFinishedEvent.stepResult` now optional, `HotkeyConfig` `cycleNextProject`/`cyclePrevProject` -> `cycleNextTask`/`cyclePrevTask`, `SettingsData.telemetryInformed` removed, `ExtensionsConfig.repositories` -> `customRepositories`, `ProviderDefinition` split into `BaseProviderDefinition` plus a union) touch nothing broke implements. Button, Checkbox, Input, Select and Tooltip keep the shapes vendored in `scripts/host-ui-contract.d.ts`. The minimum supported host stays **AiderDesk 0.88** (it is feature-based: the message-preparation hooks); 0.98 is the verified compile and test host. `docs/aiderdesk-builtin.md` §7 records the 0.91 -> 0.98 host/SDK mapping and the re-verification of the message-preparation pipeline (`onTransformMessages` -> `onOptimizeMessages` -> `onApplyCacheControl`, same input semantics and gating) read from the installed AiderDesk 0.98.0 bundle; `README.md` marks the requirement as verified on 0.98.

- The badge and settings deck can now run every valid `/broke` subcommand, including previously UI-blocked state-changing and destructive ones (`flush --yes`, `errors clear`, `truncate clear`, `config set`, `update`). The server-side allowlist now only rejects unknown/malformed input; the two-step confirmation for mutating commands is a client-side UX hint, not a security boundary.
- Overhaul the README HyperFrames animation into the "Your AI has baggage"
  Precision Telemetry loop (`hook` → `pipeline` → `proof`) with kinetic payload
  slabs, hydraulic compression of older context under protected boundaries,
  radial colour-flood handoff, and labeled benchmark comparison bars (`-32.2%`
  default mode, up to `-89.7%` with optional local Ollama summarization).
  Refresh the GIF, MP4, poster image, and editable HyperFrames source.

- Name the four arguments of `StatisticsService.query()` instead of passing them positionally: the previous `(rawQuery, taskId, recordingEnabled, extras)` put a `string | null` beside a `boolean` and made the call site count positions. The new `StatisticsRequest` type is checked at every call site and in all statistics tests.
- Move the per-record headroom constant next to the other ledger constants in `tokens.ts` as `MAX_RECORD_HEADROOM_BYTES`, so the read budget and its ceiling are derived from one place instead of a local `4 * 1024` in `ui-statistics.ts`.
- Extract the Context Press illustration's arithmetic into `context-press-figure.ts` (`contextPressFigure`, `contextPressTicks`) and unit-test it directly instead of asserting the JSX as source text. The same numbers are injected into the JSX template as plain JavaScript, because the host template is a string with no module system; a drift test compares the injected copy against the module for eight representative shapes so the two cannot diverge silently.
- Type the Context Press draft and statistics payload in `StatusBadge.jsx` instead of `any` (`ContextPressDraft`, `ContextPressStats`). The dialog now declares the fields it reads, so an action result is narrowed before it reaches state.
## [1.4.0] - 2026-10-29

Requires **AiderDesk 0.88 or newer**; upgrade older hosts before updating broke.
See the [release notes and upgrade guidance](docs/releases/1.4.0.md).

### Fixed

- Align the public README, tuning and token-saving guides with verified partial
  flush, required undo storage, shared index deadlines and candidate-based cache
  escape. Refresh migration, updater, SDK and contributor verification notes.

- Extend unchanged coverage thresholds to the extracted modules and add a
  focused Windows filesystem/process CI job. Record local audit verification
  and remaining release checks in `docs/audit-remediation.md`.

- Retain old index documents when replacement reads fail; reject linked or
  overlapping migration roots before mutations; make undo subtract exactly the
  credited flush estimate. Flush requires its explicitly enabled undo storage.

- Share synchronous configuration-draft merging and Custom-mode detection
  between the badge and settings templates; host loading, UI validation and
  interaction tests use the same template composition (AUD-09).

- Separate update lifecycle coordination and restore configuration observation
  on success, reported failure and unexpected runner exceptions (AUD-09).

- Isolate project-index coordination from the host extension class while
  preserving command, search-budget and estimate behavior (AUD-09).

- Share one deadline across Git discovery, filesystem scanning and incremental
  merging; manual rebuilds use the same bounded path and preserve the previous
  snapshot if the rebuild is incomplete (AUD-08).

- Escape provider-cache preservation only when the compressed candidate still
  exceeds its budget, avoiding unnecessary rewrites and ledger resets (AUD-06).

- Resume partial legacy-data migrations, verify staged file contents before
  exclusive publication, preserve conflicting sources and serialize migration
  across instances; historical completion markers no longer hide missing files
  (AUD-05).

- Flush only a current, fingerprint-verified summarized region, retain recent
  messages, recheck context after confirmation, and preserve full-history undo
  before replacement (AUD-04). Flush never generates a new summary implicitly.

- Keep update ownership outside the swappable installation, serialize lock
  reclamation/release and refuse unknown or inaccessible owners (AUD-02).

- Reject Ollama HTTP redirects before any prompt or status request can be
  forwarded to a different endpoint (AUD-03).

- Preserve existing search-index entries after incomplete or failed scans and
  manual rebuilds; persist merge-budget exhaustion and clear it after recovery
  (AUD-01/AUD-07).

### Added

- **Output brevity directive and per-tool / tool-level truncation (S8 - `savemytoken` migration).**
  Added `brevity.ts` (`onPromptTemplate` for `system-prompt`, levels `off | lite | full | ultra`,
  adapted from `JuliusBrussee/caveman` under MIT) to reduce assistant output verbosity while
  keeping code blocks, commit messages and PR descriptions intact. Coupled `brevity.level`
  to the F5 mode presets (`short -> off`, `normal -> lite`, `long -> full`; manual edits or
  `ultra` switch `mode` to `custom`). Extended `truncate` with per-tool truncation overrides
  (`truncate.tools` / `/broke truncate tool <name> <lines> <kb>|off|reset`) and opt-in
  tool-level truncation + secret-masked archiving (`truncate.toolLevel`, `truncate.archive`,
  `truncate.retentionDays`), reusing the bounded `errors/` archive infrastructure (`0o600`,
  100 MB cap, `maskSecrets`). Output-side brevity never invents token-savings numbers.
- **Guided setup and readiness checks (F7.2).** The badge introduces new users
  with a skippable, reopenable guide, remembers dismissal independently of
  configuration, and checks the displayed settings without saving them.
  Separate basic/backend/model/automation results share decisions with
  `/broke status`; local checks use model metadata and respect remote consent,
  while cloud access and generation remain explicitly unchecked. Missing-model
  warnings, retry, stale-response handling and keyboard focus are covered by
  targeted tests. The synthetic selftest remains in advanced diagnostics.
  Local automated and browser-fixture verification is recorded separately from
  the outstanding live AiderDesk smoke and non-expert usability checks.
- **Three-tier honest savings breakdown in the Live-UI and CLI stats (F6 Slice 2).**
  The "View savings" action in the badge dialog (`StatusBadge.jsx`) and `/broke stats`
  (`commands.ts`) now cleanly separate: (1) observed conversation-character and token
  reduction from the message pipeline, (2) provider-reported usage and prompt-cache
  reads/writes from the model API (`usageReport`), and (3) modeled monetary estimates
  based on the task model's input rate, accompanied by an explicit notice that a
  measurement ledger does not prove a billed saving. Avoided context (slicing, flushes,
  search snippets) remains clearly distinguished outside measured prompt reduction totals,
  and the inline result card can be dismissed with one click while preserving accessible
  raw terminal output disclosure.
- **Live status-dot and activity indicator on the collapsed badge (first F6 slice).**
  The status bar badge now displays a colored status dot directly beside the
  `💸` icon that reflects the current operating state at a glance without opening
  the settings dialog: green (`#19633b`) when saving context, blue (`#185d82`)
  when ready on a short conversation, amber (`#7a5512`) when local setup is
  needed, red (`#8a2d24`) when turned off, and a gently pulsing violet dot
  (`#7030a0`) while active message optimization or summarization is underway.
- **A plain-language everyday view for the 💸 badge (first F7 slice).** The
  dialog now leads with one understandable state, an outcome-focused savings
  approach and three normal actions: Check setup, View savings and Why no
  savings yet. Technical thresholds, cache controls and the command grid stay
  available under a closed Advanced settings and diagnostics disclosure. The
  task-start notice now explains that Broke is ready and points to the badge
  instead of leading with thresholds and command syntax. `DESIGN.md` records
  the durable visual and interaction contract for this surface.
- **Hyperframes pipeline animation.** A restrained, technical README demo now
  shows eligible older context being cleaned, trimmed and optionally summarized
  before the next model call, while protected messages and stored task history
  remain unchanged. The editable source, GitHub GIF, MP4 and static poster ship
  together; the outdated stats screenshot was removed in favor of live,
  maintainable measurement explanations.
- **`cache.anchorBreakpoint` (opt-in, Anthropic only): anchor the prompt-cache
  breakpoint at broke's frozen prefix.** The new AiderDesk 0.88
  `onApplyCacheControl` hook adds a `cache_control` marker on the last
  byte-stable (already-sent) message. It leaves the host's tail marker in
  place; cache-hit improvement depends on provider behavior and is measured
  through provider-reported usage.
  `onOptimizeMessages` captures that message before the run is marked as sent,
  together with a content fingerprint; the apply hook re-locates it by that
  fingerprint, because the host rebuilds the array in between
  (`convertImageToolResults` inserts a user message after an image tool
  result, shifting every later index). Merges into any existing
  `providerOptions` and never replaces them. Runs that anchor set
  `anchored: true` and the `anchorIndex` on their `measure.jsonl` record and
  log one line; no savings figure is claimed.
- **Pre-transform baseline in the measurement ledger.** The 0.88
  `onTransformMessages` hook records the pre-transform context size as
  `baselineChars` on the run record, so "what the host pipeline removed before
  broke saw the payload" stays distinguishable from "what broke removed". The
  hook is pure observation - it never rewrites the messages.

### Changed

- Updated the feature roadmap to distinguish implemented Unreleased F6 and
  F7.1 work from proposed candidates, corrected the documented status-dot
  meanings, and recorded F7.2 (Guided setup & readiness check) as the selected
  next slice with scope and acceptance criteria before its implementation above.
  Aligned the README, overview, tuning, local-model and design notes; clarified
  that Check setup uses a synthetic test with a stub summarizer and cannot
  establish backend readiness or model quality. Replaced the stale overview
  release snapshot and cache-hit guarantee with the current development
  status and the documented unpublished-tag history.
- **Visually aligned documentation with the Hyperframes pipeline animation.**
  `docs/overview.md` and `docs/token-saving.md` now feature the pipeline
  animation and consistently present the Clean, Trim, Summarize stages,
  protected message boundary and unchanged task history lane.
- Renamed the user-facing Short/Normal/Long task-length framing to
  Safe/Balanced/Maximum savings. The stored mode values and behavior remain
  backward-compatible; only the user-facing mental model changed.
- Reworked the README entry path around a plain-language value statement,
  one-command start, visual pipeline and clearer stored-history boundary.
- Corrected the README diagram and documentation claims about measured input
  reduction, provider billing, prompt-cache eligibility, local model
  performance, index privacy and Windows update recovery. Historical design
  notes are labeled separately from the shipped interface.
- **Adopted `@aiderdesk/extensions` 0.38.0 and raised the minimum supported
  AiderDesk host to 0.88.** The 0.88 message-preparation pipeline breaks
  `onOptimizeMessages` semantics (`event.originalMessages` is now the
  transformation stage's output, not raw stored context) and adds the
  `onTransformMessages` and `onApplyCacheControl` hooks, which `broke` now
  uses for the pre-transform baseline and the frozen-prefix cache breakpoint.
  The vendored host UI contract (`scripts/host-ui-contract.d.ts`) and the
  per-version SDK table (`docs/aiderdesk-builtin.md`) were re-verified against
  the installed v0.88 bundle; no consumed UI prop shape moved.
  **Heads-up: a host on 0.84-0.87 can no longer update to this version** - it
  does not dispatch those hooks.
- Re-verified the vendored host UI contract (`scripts/host-ui-contract.d.ts`)
  and the per-version SDK table (`docs/aiderdesk-builtin.md`) against AiderDesk
  v0.87.0 (SDK 0.37.0). No consumed prop or hook shape changed - the v0.87
  Extension API additions (tool `description`/`inputSchema` forwarding,
  `skipGitHooks`, mode icons) are additive and `broke` already satisfies or
  ignores them - so only the version reference was stale. The `deps-current`
  CI job (typecheck + tests against `@aiderdesk/extensions@latest`) is green
  again.

### Fixed

- **README hyperframes animation showed a static poster for reduced-motion users.**
  Removed the `prefers-reduced-motion: reduce` source tag from the README image
  markup so users with OS or browser animation effects disabled (common under
  Windows accessibility settings) receive the animated pipeline demo rather
  than a static poster frame.
- **The frozen-prefix anchor is re-located by content, not by a stale index.**
  The host rebuilds the message array between `onOptimizeMessages` and
  `onApplyCacheControl` (`convertImageToolResults` inserts a user message after
  an image tool result), so a position captured in the optimize stage can point
  at the wrong message by the time the marker is placed. The anchor is captured
  as a content fingerprint and re-located in the apply hook - the exact index
  when it still matches, else the last message with that fingerprint, else no
  marker at all.
- **A captured anchor is dropped when the optimize run throws.** Compression is
  best effort and the host keeps going to `onApplyCacheControl` with the
  untouched array; without this, a stale anchor from an earlier run could mark a
  message that was never sent.
- **`anchorBreakpoint` merges one level deeper.** A sibling inside a provider's
  `cacheControl` object (e.g. Anthropic's `ttl`) set by the host or another
  extension is now preserved instead of being overwritten.
- **The dependency-audit CI job was red on a dev-only advisory.**
  `brace-expansion` 5.0.9, reached through `c8` -> `test-exclude` ->
  `minimatch`, carries two high-severity DoS advisories, so
  `npm audit --audit-level=high` failed the `audit` job. An `overrides` entry
  now pins `brace-expansion` to `>=5.0.12`. It is a devDependency chain, so no
  runtime code changes; the extension's only runtime dependency is still
  `zod`. This is also the `1 high severity vulnerability` the extension
  installer reports - the CLI runs a full `npm install`, devDependencies
  included (see README).

## [1.3.3] - 2026-09-28

The first published release that carries the documentation work of 1.3.1
and 1.3.2, neither of which was ever published: both tags are protected and
point at commits that fail their own release gate. No behavior change - the
fixes are in the gates this series introduced, and in the tests around them.

The `test` job and the release workflow run the documentation gate with
`fetch-depth: 0` and `fetch-tags: true`, so the release-claim checks assert
for real there: this release's CI reports `documentation check OK (11 files,
23 tags, 47 settings)` with nothing skipped. The jobs that check out with
depth 1 - coverage, deps-current, UI - cannot know which releases exist and
now say so instead of inventing findings.

### Fixed

- **The skip introduced in 1.3.2 fired on the wrong signal, so the gate
  failed again on that very release.** "No tags" is not the same as "no
  authority over tags", and CI proved the difference twice. A
  `git fetch --depth 1` of a tagged commit brings in exactly one tag - the
  one pointing at the fetched object - because git follows tags of objects
  it fetches. `actions/checkout` does precisely that in every job that does
  not pass `fetch-tags: true`, so those checkouts had a tag list that was
  neither empty nor complete: the tag of the commit being built and nothing
  else. Comparing the changelog against that list reported 19 fabricated
  releases that all exist, and two jobs went red on the tagged commit again.
  The authority signal is shallowness, not tag count: a shallow repository
  cannot answer which releases exist, because it lacks the history the tags
  hang from. `tagsAreAuthoritative()` encodes that, `isShallowRepo()` asks
  git directly, and the skip message now names which of the two reasons
  applied. Two tests pin the property in both directions, including the
  exact case CI hit.
  Verified against a real `git clone --depth 1` carrying one auto-followed
  tag: the gate exits 0 with the shallow reason, and the suite reports
  0 failures. The `test` job and the release workflow use `fetch-depth: 0`
  plus `fetch-tags: true` and are unaffected - no assertion was weakened
  where it decides a release.
- The test that pins the "nothing is skipped when tags are there" case
  asserted it unconditionally, so it went red in the shallow checkouts the
  fix above is about. It now follows the same authority rule as the gate.
- Three earlier instances of the same testing mistake, all found only by
  running the suite in a checkout that reproduces the CI condition: two
  tests built their tag fixtures from the tag list they were trying to make
  an assertion about, and one read the repository while assuming a tag list
  it could not have. They now take their input from the changelog itself.

## [1.3.2] - 2026-09-28

> **This version was never published.** The release workflow's full CI gate
> failed on the tagged commit, so `sign-and-publish` was skipped and no
> GitHub release was created. The `v1.3.2` tag is protected, so it cannot be
> moved to a corrected commit: it is a permanent marker for a release that
> does not exist, like `v1.2.1` below. Nothing in this section is installable
> - treat the next release as the first one carrying this work. The fix in
> this section was itself wrong, and the next one corrects it.

Carries the documentation work of 1.3.1, which was also never published. One
fix, in the gate this release introduced: the documentation checks assumed
a checkout that carries git tags, and most CI jobs do not.

### Fixed

- **`check:docs` failed in every CI job that does not fetch tags.** The gate
  read the tag list and compared it against the changelog and the release
  claims in the prose. In a checkout without tags - the normal state for
  the coverage, deps-current and UI jobs - every changelog heading looked
  untagged and every release claim looked fabricated, so four jobs went red
  and the release never got past its own gate. The coverage thresholds were
  never the problem; the job reported `pass 633 / fail 2` with both
  failures in the documentation tests.
  The tag-dependent checks now skip when there is no tag list and say so,
  and the repository-level tests skip with the same reason. Only the `test`
  job and the release workflow set `fetch-tags: true`, and those are the
  runs that have authority over release claims.
  Verified end to end in a `git clone --no-tags` checkout: the gate exits 0
  and the suite reports 21 passed, 2 skipped for the stated reason.
  This fix was not sufficient - see the next release, which corrects the
  predicate it used.
- Two of the tests that read the repository had the same defect as the bug
  they were added for, including one that built its "with tags" fixture
  from the tag list it was trying to prove something about. Both now take
  their input from the changelog itself, so they verify what they claim
  wherever they run.

## Documentation-gate follow-up (included in 1.3.3)

### Fixed

- **The skip above fired on the wrong signal, so the gate failed again on
  the very next release.** "No tags" is not the same as "no authority over
  tags", and CI proved the difference twice. A `git fetch --depth 1` of a
  tagged commit brings in exactly one tag - the one pointing at the fetched
  object - because git follows tags of objects it fetches.
  `actions/checkout` does precisely that in every job that does not pass
  `fetch-tags: true`, so those checkouts had a tag list that was neither
  empty nor complete: the tag of the commit being built and nothing else.
  Comparing the changelog against that list reported 19 fabricated releases
  that all exist, and two jobs went red on the tagged commit again.
  The authority signal is shallowness, not tag count: a shallow repository
  cannot answer which releases exist, because it lacks the history the tags
  hang from. `tagsAreAuthoritative()` encodes that, `isShallowRepo()` asks
  git directly, and the skip message now names which of the two reasons
  applied. Two tests pin the property in both directions, including the
  exact case CI hit.
  Verified against a real `git clone --depth 1` carrying one auto-followed
  tag: the gate exits 0 with the shallow reason, and the suite reports
  0 failures. The `test` job and the release workflow use `fetch-depth: 0`
  plus `fetch-tags: true` and are unaffected - no assertion was weakened
  where it decides a release.
- The test that pins the "nothing is skipped when tags are there" case
  asserted it unconditionally, so it went red in the shallow checkouts the
  fix above is about. It now follows the same authority rule as the gate.

## [1.3.1] - 2026-09-28

> **This version was never published.** The release workflow's full CI gate
> failed on 2026-09-28, so no GitHub release was created and the signing job
> was skipped. The `v1.3.1` tag exists and is protected, so it cannot be
> moved - like `v1.2.1`, it is now a permanent marker for a release that
> does not exist. Nothing can install it: the updater resolves releases
> through `/releases/tags/<tag>`. The cause was a defect in this release's
> own documentation gate, fixed in 1.3.2, which is the first published
> release containing the work below.

No behavior change. A documentation truth pass over everything the repo
claimed, plus the three gates that stop the same drift from coming back,
and one packaging fix: this is the first release whose tarball would
contain only the extension and its documentation.

The pass found that several claims had drifted from the code over two
releases - an install command that installed into the wrong directory, a
host floor and SDK line two versions behind, a feature described as
unreleased a month after it shipped, a settings table that had stopped
covering the schema, a changelog announcing six releases that were never
published, and a control that a review finding still listed as active after
it had been removed. The numbers in the README were re-verified against the
code and reproduce exactly: `npm run bench` still reports 351,403 chars in,
113,070 removed at the shipped default and 315,263 at `summarize`.

### Added

- **`npm run check:docs`**, wired into CI next to `check:version`. Four
  read-only checks over the public docs: relative markdown links resolve;
  every version named as a release is a real git tag and never newer than
  `package.json`; the README configuration table covers the config schema
  exactly, in both directions. The gate exists because the drift it
  catches happened for real - a host floor that stayed at 0.77 for two
  releases, an SDK line that stayed at ^0.31.0, a snapshot header two
  releases behind, a feature described as unreleased a month after it
  shipped, and a settings table that quietly stopped covering the schema.
  Release claims are matched by context ("shipped in vX.Y.Z",
  "/broke update vX.Y.Z") rather than by sweeping every version-shaped
  token, because the docs legitimately quote three unrelated namespaces
  (broke's tags, the AiderDesk host releases, the @aiderdesk/extensions SDK
  line) plus bare IP addresses.
- **`npm run check:files`**, also in CI. An allowlist over `git ls-files`:
  extension sources at the root, the three JSX components, the repo's own
  docs and license, and `docs/`, `tests/`, `scripts/`, `.github/`.
  Everything else is rejected. The gate exists because the release
  artifact is built as `git archive --format=tar.gz <tag>` with no
  pathspec, so every tracked file ships to every user inside the signed
  asset the updater refuses to modify - and `.gitignore` does not help
  there, because the archive is decided by the index, not the ignore
  rules.
- The changelog is now checked in the reverse direction too: every
  `## [X.Y.Z]` heading must have a real tag, so a release line cannot be
  written for a release that does not exist.

### Changed

- The README is now the entry point rather than the manual: the tuning
  matrices moved to `docs/tuning.md` and the per-feature deep dives
  (cache-friendly mode, ST-slicing, snapshots & flush, broke-search,
  security notes) to `docs/features.md`. The pipeline prose in the README
  is condensed to the four passes and points at `docs/overview.md`, which
  already carried the precise per-pass rules. `search.scanBudgetMs` is
  now in the configuration table, the duplicated screenshot is gone, and
  Support / Contributing / Development are one section instead of three.

### Fixed

- **The release tarball no longer carries the maintainer's working notes.**
  `tasks/plan.md` and `tasks/todo.md` were tracked, and `git archive` has no
  pathspec, so they shipped inside `broke-v1.3.0.tar.gz` - a signed,
  checksum-verified asset the updater refuses to modify. They are unstaged
  and gitignored; `check:files` keeps anything like them out. The v1.3.0
  tag keeps them, because tags are immutable: 1.3.1 is the first release
  without them. No secret was involved - both files were design notes for
  the cache-friendly mode.
- The install command in the README was wrong in a way that mattered:
  `npx @aiderdesk/extensions install <url>` without `--global` installs
  into `.aider-desk/extensions` of the **current working directory**, not
  into the shared extension directory the manual instructions and
  `deploy.ps1` use. It now passes `-g` and names the target.
- An unsourced threshold is gone. The README claimed twice that a cloud
  summarizer "only pays off above roughly 37k characters" - a number that
  appears in no source file, no test and no other document. The crossover
  depends on region size, on how many later calls re-send it, on the
  summary length and on the price ratio between summarizer and task model,
  so both mentions now state that and point at the real numbers in
  `/broke stats`.
- Documentation that contradicted the code: the host floor said 0.77
  instead of 0.84, the SDK line said ^0.31.0 instead of ^0.35.0, the
  overview snapshot trailed two releases, the token-saving guide still
  called the flush a planned feature although it shipped in v0.9.0, and
  two review findings were still listed as open or closed incorrectly.
- The 1.2.1 record is now honest in both directions. The release run for
  `v1.2.1` failed on 2026-09-18 and no release was ever created, so 1.2.2
  is the first published release containing that work and the F5 wording
  says so. The tag itself points two commits behind the release commit,
  at a state whose `package.json` still reads `1.2.1-dev`; that is
  permanent, because the `v*` tags are protected and refuse a force-push.
  The tag is inert - the updater resolves releases, not tags, and no
  release exists - so nothing can install or roll back to it.
- The releases 0.1.0 to 0.2.1 are marked as what they are: development
  history with no tag and no published release, not installable through
  `/broke update`. Stated here, where the version list is read, and in
  `docs/feats.md`.
- References to the maintainer's private meta repo (`ext-broke-professional-review.md`,
  `docs/aiderdesk-reference.md`, the local `%APPDATA%` skill path) say so,
  so a public reader does not follow a link into nothing. The public,
  version-pinned host API surface is linked instead.
- Two em-dashes in the README replaced, per this project's own prose rule.
- Removed the `files` array from `package.json`. It was dead config: the
  release artifact comes from `git archive`, `deploy.ps1` copies tracked
  files, and `private: true` makes `npm publish` impossible. It was also
  incomplete (`MessageMenuItem.jsx` was missing), so it invited trust in
  an answer nothing read.

## [1.3.0] - 2026-09-28

Compatibility with AiderDesk 0.83 - 0.85, plus the capabilities those
releases made cheap. Verified against the AiderDesk **v0.85.0** source
checkout (commit `12d38d8e52543146e83e0dc44ef6439ba8aee099`) and the
published `@aiderdesk/extensions` tarballs. The SDK surface diff from
0.32.1 to 0.35.0 is purely additive - not one removed symbol - and
`agent/optimizer.ts`, the point broke's whole pipeline hooks into, is
byte-identical between v0.82.0 and v0.85.0.

### Added

- **`/broke diff [chars]`**: a token-budgeted digest of the uncommitted
  changes, read through `TaskContext.getUpdatedFileDiff` - which AiderDesk
  0.84 added when it moved updated-file diffs to lazy per-file loading.
  Before that an extension had to shell out to git for diff content. The
  header names the file count, the summed lines and the diff size the host
  actually returned; files are shown until the budget runs out and the
  digest then names exactly how many it left out. A binary or unreadable
  file (the SDK returns an empty string for those *and* on error) is
  reported as such and never as `0 chars`. One failing read costs that one
  file, not the whole digest. On a host older than 0.84 the command says
  which version it needs instead of throwing or faking an empty result.
- **`cache.openaiStateless`**: for OpenAI organizations that run stateless
  requests (`store: false`, AiderDesk 0.84's Zero Data Retention support).
  Nothing is stored server-side there, so the 0.5x cached-input rate cannot
  apply and pricing against it would overstate the saving. broke has no API
  to read the host's provider settings, so this is an explicit assertion;
  it applies only to the `auto` path, and an explicit `cache.profile` still
  wins.
- **Opt-in per-message menu row** (`ui.showMessageMenu`, default **off**):
  a `broke: why` entry in each user message's dropdown menu, using
  AiderDesk 0.85's new `task-message-bar-menu` placement. The host mounts
  a component at that placement once per finished message, so the row is
  registered with `loadData: false`, filtered to user messages, and off by
  default. A menu item has no room for a report, so it says the verdict
  was logged to the task rather than pretending to show it.

### Changed

- **Minimum host version is AiderDesk 0.84** (was 0.77). `/broke diff` uses
  `TaskContext.getUpdatedFileDiff`, which the host added in 0.84. On an
  older host every other command keeps working and that one reports what it
  needs. The per-message menu needs 0.85 and simply never renders on 0.84.
- `llmapi` (a new provider in 0.85) resolves to no cache economics, like
  every provider broke does not know. A local or unlisted runtime must not
  be priced as if it had a cache.
- The vendored host UI contract now records AiderDesk v0.85.0 instead of a
  stale 0.34 reference, and says which host commit it was checked against.
  `Checkbox`, `Input` and `Button` are unchanged, `Select` gained an
  optional `notFoundLabel?`, and `Tooltip` was reimplemented internally
  with an unchanged export signature - so the prop shapes were already
  right and only the version reference was stale.

### Fixed

- Nothing claimed. The two added regression tests (a reasoning-only
  assistant message survives the structural pass; images attached to a
  `/broke` command are ignored) pin invariants that already held - the
  first because AiderDesk 0.84 now retries reasoning-only steps in the host,
  which makes such a message load-bearing rather than empty.

### Notes for a host-version bump

The published SDK and the host source can disagree: npm's 0.33.0 does not
contain `getUpdatedFileDiff`, while the v0.84.0 source already has it.
Prove an API's runtime availability from the host source at the floor tag;
the tarball only bounds the compile surface.

## [1.2.3] - 2026-09-26

Remediation release for the external senior-level code review of v1.2.2.

### Fixed

- **Quick Commands were not wired to anything (H1)**: the 9 buttons in the badge
  settings overlay called the UI action `runCommand`, which neither the
  extension nor the host implemented - a click did nothing and the
  `.catch(() => {})` around it kept the failure invisible. The feature was
  announced in v1.2.1 and v1.2.2. The buttons now run the real command
  dispatcher, behind an allowlist on the parsed subcommand; the
  state-changing/spending ones (`reset`, `summarize now`, `selftest`) need a
  second click, and the command output is shown in the overlay.
- **The post-commit updater safety net was unreachable (M1)**: an inner
  `let targetTag` shadowed the outer binding, so the failure path always
  compared the commit marker against `''` and a failure *after* a committed
  swap was reported as "the installed version is unchanged". The BRK-005
  guarantee now holds on the integration level, covered by a test through
  `runUpdate` rather than the helper alone.
- **`/broke summarize now` no longer rewrites already-sent bytes (M2)**: in
  cache-friendly mode the manual warm-up generated a summary over a frozen
  region and the next model call injected it, invalidating the provider
  prompt cache without the escape hatch - contradicting `escapeHatch: false`
  ("sent bytes are never touched"). The frozen gate is now enforced in the
  cache-reuse branch as well, the command builds the same gate the pipeline
  builds, and it reports the skip honestly instead of claiming success. The
  escape hatch remains the only sanctioned way to rewrite sent bytes.
- **`/broke why` misreported command output as 0 chars (L1)**: command tools
  return the structured `{type:'json', value:{stdout,stderr,exitCode}}` shape,
  but the diagnostic only counted string values - so a 100 KB bash dump was
  reported as "0 chars" by the very command meant to explain a zero saving.
  It now uses the canonical extractor (`extractOutputText`), lengths only.
- **Search settings accepted values the schema would reject (L2)**:
  `search.maxChars` and `search.maxFileKB` had no min/max in the settings
  dialog, so an out-of-range value survived until save and came back as a
  generic "invalid value" that never named the field. Both now carry the
  schema bounds (500-50000, 1-2048).

### Changed

- **Index scans are actually bounded now (M3)**: `INDEX_SCAN_BUDGET_MS` was
  documented as a "hard wall-clock budget for one scan pass" but no caller
  ever passed one, and the option was compared as an absolute timestamp
  rather than a duration, so it could not have worked either. Scans are
  synchronous and run in the `broke-search` tool call and the post-commit
  refresh, so a large repository could block the host UI for seconds. New
  `search.scanBudgetMs` option (default 2000, range 100-60000); exhausting it
  reports the index as `TRUNCATED` in the search footer.
- **Merge work per refresh is capped (M4)**: deleting a document from the
  inverted index walks every term in it, so a branch switch cost
  changedFiles x totalTerms synchronously. A merge now re-indexes at most
  2000 files per pass; the rest keep their entries and are finished by a later
  refresh. The index reports `TRUNCATED` while that is pending.

### Removed

- `release-payload.json` is no longer committed. It was a local release
  working file that was accidentally included in the v1.2.2 tag and therefore
  in every installation; `release-payload*.json` and `*.tar.gz` are now
  ignored, and release notes come from `gh release create --generate-notes`.

### Housekeeping

- `pretest` now fails with an explicit message on Node < 22 instead of the
  confusing `Could not find 'tests/*.test.ts'` the test glob produces there.
- `docs/overview.md` no longer carries hand-maintained line counts, which had
  drifted two releases behind.
- `.gitignore` is UTF-8 without a BOM.

## [1.2.2] - 2026-09-18

### Fixed

- Release artifact signing: fix tag/commit mismatch (v1.2.1 tag pointed to wrong commit)

### Added

- Same UI improvements as v1.2.1 (text readability, quick commands, modernized design)

## [1.2.1] - 2026-09-18

> **This version was never published.** The release workflow run for tag
> `v1.2.1` failed on 2026-09-18, no GitHub release was created, and 1.2.2
> shipped about an hour later. Treat 1.2.2 as the first published release
> containing the work below.
>
> The `v1.2.1` tag also points two commits behind the actual release
> commit, at a state where `package.json` still reads `1.2.1-dev`. The
> mismatch is permanent: the `v*` tags are protected, so the remote refuses
> a force-push (`GH013: Cannot force-push to this tag`). That protection is
> deliberate - it is one of the D6 hardening controls, listed as
> "protected `v*` tags" in docs/review-backlog.md - and weakening it to
> repair one superseded tag would be a bad trade.
>
> Consequences, all bounded: `git checkout v1.2.1` gives a tree that
> identifies itself as a development state, and `/broke update v1.2.1`
> cannot install it, because the updater resolves releases through
> `/releases/tags/<tag>` and that release does not exist. Nothing can
> install v1.2.1 by accident and nothing can roll back to it.
>
> The failure was not a gap in the gates: `check-version` rejects a
> release tag pointing at a `-dev` commit, which is exactly what stopped
> this run. The lesson for the next release is ordering, not tooling -
> verify the tag points at the release commit BEFORE pushing it, because
> after the push a correction is no longer possible.

### Fixed

- **Text readability**: Gray text in broke UI was barely readable - now black/dark gray
  - StatusBadge: badge text, overlay dialog, all form fields use black (#000) or dark gray (#333)
  - ConfigComponent: Replaced `text-text-secondary` with explicit `#333` color

### Added

- **Quick Commands section** in status badge overlay dialog with 9 clickable buttons:
  - `/broke status` - Show config + stats
  - `/broke stats` - Per-pass token savings
  - `/broke why` - Why 0 saved?
  - `/broke estimate` - Slice/flush/search avoided
  - `/broke measure` - Per-run measurement ledger
  - `/broke summarize now` - Pre-warm summary cache
  - `/broke reset` - Clear task stats
  - `/broke selftest` - Run pipeline self-test
  - `/broke help` - Show all commands
- **Modernized UI design**: Card-based layouts, proper shadows, hover/focus states, consistent spacing, professional color scheme
- **F5 mode presets & autonomy selector**: `/broke mode <short|normal|long|custom>`
  applies a coherent task-length bundle (level, threshold, protected turns,
  truncate limits, summarize-after) once; editing a preset-owned field
  immediately flips the label to `custom` in the UI. Selecting Long shows
  Ollama/cloud cost and consent guidance before anything is persisted -
  both in the UI selectors and for `/broke mode long` / `/broke config set
  mode long`. `/broke autonomy <autonomous|manual>` governs Broke
  automation only (manual = no automatic summarization / tool rewrites /
  auto-snapshots / index refresh; explicit commands still work; host agent
  permissions unchanged). Selectors lead in the settings panel and the
  badge settings dialog (native dialog semantics: focus trap and focus
  restoration; Cancel and Escape work during loading, previewing and errors
  but are blocked while saving); the badge shows the current
  mode/autonomy with an accessible aria-label. Existing configs migrate to
  `custom`/`autonomous`. Review-round hardening: batched config updates
  apply mode bundles in order (later edits win; custom keeps an earlier
  bundle), Long guidance follows the persistence value coercer, rapid
  batched UI edits preserve every changed field and the `custom` label,
  and `/broke` status reports mode/automation. Rendered jsdom interaction
  tests cover the new UI behavior (tests/ui-interactions.test.ts); live
  AiderDesk smoke test and release are still pending.

### Post-release hardening for v1.2.0 (shipped in v1.2.1)

The items below remediate v1.2.0; they are listed here because that is the
release they actually shipped in.

### Security

- **Workspace symlink containment (SEC-001)**: `indexer.ts` now enforces canonical workspace containment (`isSafeWorkspaceFile`) using `realpathSync`. Symlinks pointing outside the workspace root or targeting sensitive files (`.env`, dot-segments, `SKIP_DIRS`) are excluded from `scanProject`, rejected by `addDocument`, and blocked in `runSearch` before reading live snippets from disk.
- **Release workflow secret scoping (SUP-001)**: Replaced `secrets: inherit` in `.github/workflows/release.yml` with explicit mapping for `BROKE_RELEASE_SIGNING_KEY`, preventing unintentional secret forwarding to called workflows.
- **Compatibility CI job hardening (SUP-003)**: Added `--ignore-scripts` to `npm install @aiderdesk/extensions@latest` in `.github/workflows/ci.yml` (`deps-current` job) to eliminate arbitrary code execution from untrusted lifecycle scripts.

### Fixed

- **Escape hatch lockup on monotonic history (CACHE-001)**: `compress.ts` now re-arms the escape hatch (`escape.locked = false`) whenever a compression run fits within `config.maxContextChars` without needing an escape, eliminating permanent lockups on continuously growing conversations.
- **Transactional escape state handling (CACHE-002)**: In `compress.ts`, cache-escape mutation and `onEscape` notifications are executed transactionally after `validateContext`. If validation fails, the output safely reverts to original messages without locking the hatch or dropping cache state.
- **Legacy data migration error handling & recursive fallback (DATA-001)**: `paths.ts` `moveIfPossible` now provides a recursive copy-and-remove fallback (`cpSync` + `rmSync`) for directories across devices/filesystems. `.migrated-v1` is written only when all migrations succeed without errors.
- **Config cache mutation side-effects (CONF-001)**: `applyConfigUpdates` in `config.ts` now deep-clones the `cache` section, preventing mutations from leaking back to the caller's configuration object.
- **Deleted config ENOENT handling (CONF-002)**: `getConfig()` in `config.ts` invalidates its in-memory cache and reloads default configuration upon encountering `ENOENT` instead of treating it as a transient error.
- **Task cache LRU semantics (CACHE-003)**: `cache.ts` now properly refreshes Map key recency on read (`isSent`) and write (`markSent`) accesses, ensuring active tasks are not prematurely evicted before inactive ones.
- **Indexer merge metrics honesty (OBS-001)**: `mergeIntoState` in `indexer.ts` now increments `added` and `updated` counters only when `addDocument` successfully indexes the file.

### Added

- **Dependabot configuration (SUP-002)**: Created `.github/dependabot.yml` with weekly automated dependency security updates for npm and GitHub Actions.
- **Stricter coverage thresholds and test additions (TEST-001, TEST-002)**: Replaced zero-floors in `package.json` with strict per-module coverage requirements (compress 90%, indexer 85%, update 85%, index 80%, cache 80%, config 80%, paths 80%) across 3 passes. Added comprehensive integration and regression tests for symlink escapes, cache lifecycle, validation reverts, LRU eviction, and migration recovery.

## [1.2.0] - 2026-09-09


Cache-friendly mode: broke now respects provider prompt caching so the
biggest hidden cost of aggressive compression - rewriting an already-cached
prefix on every call - disappears. Claude bills cache writes at 1.25x and
hits at 0.1x, GPT/o-models bill cached input at 0.5x; keeping the sent
prefix byte-stable is worth more than every other optimization combined
for long-running tasks.

### Added

- Cache-friendly mode (`cache.profile: off | auto | anthropic | openai`,
  default off - explicit opt-in): a per-task sent-ledger freezes every byte
  already sent to the model. Structural merges re-derive identical bytes,
  error/truncate passes skip frozen outputs, and the summarize pass
  re-serves the cached summary byte-identically and appends new turns
  verbatim instead of regenerating over sent bytes. `auto` detects the
  rules from the task model (Claude -> Anthropic rules, GPT/o-models ->
  OpenAI rules, anything else stays plain).
- Escape hatch (`cache.escapeHatch`, default on): a run that starts over
  `maxContextChars` gets exactly ONE deliberate full rewrite (the provider
  cache is lost once), then locks until a run starts under budget again -
  so a stuck-over-budget task cannot invalidate the cache on every call.
  With the hatch off, sent bytes are never rewritten, even over budget.
- Settings UI: a "Provider prompt cache" section with inline onboarding
  tooltips, three one-click presets (Standard / Cache-optimiert / Maximal
  komprimiert) and a gear button on the status badge opening a broke-owned
  settings overlay with the core knobs - saved through the same
  schema-validated path as the settings dialog.
- Measure ledger: per-run records now carry the resolved cache profile, the
  escape flag and the provider-reported usage of the last completed call
  (cache write/read tokens, billed cost) instead of a chars/4 guess.
  `/broke measure` reports escape rewrites, the provider cache snapshot and
  a cache-adjusted savings estimate (removed tokens priced as new input
  incl. the write premium).

### Fixed

- `/broke reset` now also clears the sent-ledger and the escape-hatch
  state, so a reset task starts cache-fresh.

## [1.1.0] - 2026-08-29

First release shaped entirely by external review round 3 (BRK-016..030).
The headline: runtime data - config, ledgers, snapshots, search index and
the error archive - moved out of the swappable installation tree into a
versioned `.broke-data/v1/` root with a one-time automatic migration, so
`/broke update` can no longer touch user data. The optional Ollama backend
left the task-critical and polling paths, and the repository gains its
security and governance surfaces (SECURITY.md, CODEOWNERS, pull-request
template).

### Fixed

- Runtime data relocated out of the swappable installation tree (external
  review BRK-016): config, ledgers, snapshots, search index and error
  archive now live under a versioned data root as a SIBLING of the
  installation (`<extension>/../.broke-data/v1/` holding `config.json`,
  `ledgers/stats.jsonl` + `ledgers/measure.jsonl`, `snapshots/`,
  `index/`, `errors/`), so an updater/deploy swap of the install
  directory can no longer touch user data; `BROKE_DATA_DIR` overrides
  the root. A one-time, marker-guarded best-effort migration on first
  load moves legacy artifacts into the new layout - it never overwrites
  newer data already at the target, falls back to copy-then-remove for
  files when a rename crosses devices, and leaves anything it cannot
  move in place for a later retry. The `BROKE_*_PATH`/`BROKE_*_DIR`
  overrides keep working on top for tests and host isolation. `/broke
  update` no longer needs its runtime-state preserve list: there is
  nothing left in the installation tree to carry over (`node_modules`
  was already never reused - `npm ci` rebuilds dependencies from the
  verified lockfile).
- Search index metadata honesty (external review BRK-017): a truncation
  flag that cleared between builds is now persisted (the previous
  post-mutation compare could never observe the flip), a manual rebuild
  stamps build/freshness times, and the persisted index gains a separate
  `scannedAt` (last freshness check) next to `builtAt` (last content
  change) - the search footer's "index scanned Xms ago" and the TTL
  window now measure actual freshness instead of content age. `saveIndex`
  really implements the atomic write it documented: unique temp name,
  file fsync, rename, parent-directory fsync on POSIX.
- broke-search budget honesty (external review BRK-017): the footer is
  formatted from the EFFECTIVE options (a tool-input `k` override used to
  apply to the search while the footer still advertised the default) and
  is carved out of the `maxChars` budget, so hits + footer together can
  no longer exceed the documented cap.
- broke-search input ceilings (external review BRK-018): queries are
  limited to 1-500 chars, `files` to at most 100 filters of at most 512
  chars each; config `search.maxChars` has a hard documented range
  (500-50,000) and `search.maxFileKB` a hard ceiling (2048 KB) - a
  hand-edited config is no longer a trusted resource budget.
- Snapshot hardening (external review BRK-019): `taskName` and `files` are
  now secret-masked like every other persisted record field, task
  directories get a stable hash suffix so distinct task IDs can no longer
  collide (and same-millisecond snapshots can no longer overwrite each
  other's record/undo files), `readHistory` refuses history files with
  unexpected names, paths escaping the record's directory, non-message
  content or oversized files, and a failed record write no longer leaves
  an orphaned undo file behind.
- Interface slicing fails open (external review BRK-020): exported
  object/array initializers are kept COMPLETE instead of emitting a
  syntactically invalid stub, public/protected class fields and overload
  signatures stay in the view (private state does not), path matching is
  case-folded only on Windows, and focus symbols containing regex
  metacharacters no longer crash slicing.
- Metrics categories separated (external review BRK-022): `totalSavedChars`
  is now the MEASURED pass sum and excludes the slice counterfactual; the
  badge headline shows the measured per-run input reduction (same
  definition as /broke stats) with slice/flush/search in the explicitly
  labeled counterfactual block; /broke measure labels its reduction as
  byte-weighted instead of an "average across runs"; model prices resolve
  by exact provider+model match and fall back to a bare id only when it is
  UNIQUE - ambiguous ids report an honest unknown price instead of a
  possibly wrong provider's rate.
- CI quality gates (external review BRK-026): the test job now runs on
  Node 22 AND Node 24 (the minimum supported version is proven, not just
  typed), a per-file branch-coverage gate protects the critical modules
  (compress, indexer, update, index) against regressions, and a stray
  debug output in the test suite is gone. An ESLint/format gate is
  deliberately deferred and documented in CONTRIBUTING.
- Documentation truth pass (external review BRK-027): docs/overview.md
  regenerated against the current tree (version snapshot, module line
  counts, the reworked release pipeline incl. the main-pinned signing
  callee, the phase-3 module behaviors), stale "lazy rebuild before every
  query" claims corrected to the BRK-013 freshness-TTL reality, and
  docs/review-backlog.md now separates historically closed findings from
  the currently tracked BRK-016..030 items.
- Every documented setting is now reachable from the chat (external
  review BRK-028): new `/broke config list|get <path>|set <path> <value>`
  commands enumerate the whole settings surface from the central defaults,
  coerce values against each option's default type, and write through the
  same Zod validation as every other setter - invalid values report
  honestly instead of throwing, prototype-path writes are refused. The
  gear dialog gains the missing safety-relevant fields (snapshot
  onCommit/onTestPass/keepHistory, flush confirm/undo,
  summarize.maxSummaryChars, truncate.maxInputChars).
- The optional local summarizer backend no longer owns any task-critical
  or polling path (external review BRK-029): Ollama is probed ONLY while
  the local summarizer is actually active (extension enabled, level
  `summarize`, backend `local`) - with the default `truncate` level or a
  cloud backend, opening a task no longer waits up to 3 s and no
  localhost traffic is generated at all. When the backend is active, the
  status probe runs in the background (task initialization logs from the
  fresh cache or honestly reports the check as still running; the badge
  tooltip shows the result once it lands), concurrent badge refreshes
  share one in-flight request instead of stacking parallel checks, and
  the badge's 10 s poll stops entirely when no summarizer backend is
  active.
- Open-source governance filled in (external review BRK-030): a
  SECURITY.md documents the private advisory channel (GitHub private
  vulnerability reporting), supported versions, response targets and the
  scope of the security-relevant surfaces; CODEOWNERS names the
  maintainer for review routing; a pull-request template encodes the
  verification checklist (full suite, typecheck, UI validation, changelog
  per finding, version consistency); and a short support section in the
  README routes questions, bugs and security reports to the right
  channels.
- The UI type check can no longer silently degrade to `any` (external
  review BRK-024): a minimal, versioned host UI contract
  (`scripts/host-ui-contract.d.ts`, pinned to the compiled
  @aiderdesk/extensions version) replaces the permissive any-fallback when
  no AiderDesk checkout is present; the vendored contract gives the UI
  primitives real prop shapes (Checkbox/Input/Select), so the validator
  now catches actual prop misuse in CI. A contract test pins the vendored
  version against the installed package.
- Packaging metadata (external review BRK-025): the extension declares
  itself private (it is a GitHub/AiderDesk extension, not an npm package -
  no accidental `npm publish`), documents its repository, issue tracker
  and homepage, and carries a `files` manifest describing the runtime
  payload. CONTRIBUTING now says `npm ci` for reproducible installs.
- Summarizer metering honesty (external review BRK-021): an attempted LLM
  call is counted the moment it is DISPATCHED, not only after a successful
  response - a provider that accepts (and may bill) a request and then
  throws no longer reports `summarizeCalls: 0`. `summarizerInputChars` now
  measures the EXACT strings sent (SUMMARY_PROMPT, XML wrapper, part
  instructions, cloud system prompt) instead of the bare conversation
  payload, so the cost side matches what actually left the process.
- Search index: tokens derived from repository content (e.g. identifiers
  named `__proto__`, `constructor`, `prototype`) can no longer pollute
  JavaScript global built-ins. Index dictionaries are null-prototype
  objects, every write goes through a safe key definition, and persisted
  indexes are rebuilt into safe dictionaries on load (external review
  BRK-002).
- Search index scan policy (privacy): git repositories are now indexed
  from `git ls-files -co --exclude-standard`, so gitignored files (local
  secrets, credentials) are structurally invisible to the index; dot-
  directories and conventionally private basenames (.env*, key material,
  *secret*/*credential*/*password*) are never indexed in any mode. When a
  `.git` entry exists but git cannot answer, the scan fails safe (indexes
  nothing) instead of blindly walking a tree whose ignore rules could not
  be evaluated. Persisted index files/dirs are owner-only on POSIX
  (external review BRK-003).
- Updater data safety: runtime directories that exceed the preserve caps
  (errors/ > 100 MB, snapshots/ > 64 MB, index/ > 64 MB) are now MOVED
  into an `update-recovery-*` directory next to the installation and the
  path is reported in the update result, instead of being skipped and
  then destroyed together with the swapped-out backup. A RECOVERY-README
  manifest records what was recovered. If a directory cannot be moved
  (unresolvable file locks), the updater keeps the previous installation
  as `<install>.old.kept` instead of deleting it - no update path deletes
  user data anymore (external review BRK-004).
- Summarize cache: after an incremental reuse (summary + freshly appended
  tool messages) the cache boundary is no longer advanced over messages
  that were never summarized. The previous behavior silently dropped those
  appended messages on the NEXT compress run (external review BRK-001).
- Summarize: a single message larger than the chunk target is now split
  into full segments so every byte reaches the summarizer; coverage is
  tracked segment-accurately. Previously the message was truncated for
  the summarizer call but marked fully covered, destroying the unseen
  tail when the summary replaced the original (external review BRK-014).
  Part summaries cut for the meta call are now explicitly marked as
  truncated instead of silently shortened.

## [1.0.0] - 2026-08-27

First stable release. What 1.0.0 promises: the four feature pillars -
input compression, ST-slicing, snapshotting/flush and the local keyword
search - are shipped and covered by 404 tests; `/broke update` installs
only Ed25519-signed release assets and recovers from interrupted updates;
four review rounds (self-review F1-F24, external XF1-XF16, external
R1-R14, remediation F-01..F-16) are fully dispositioned. Compatibility
line: `@aiderdesk/extensions` ^0.31.0 (AiderDesk >= 0.77, 0.80+
recommended), Node >= 22. The dev-version policy keeps `main`, the
lockfile and release tags provably in sync.

### Changed

- Documentation: README now describes the hierarchical summarization
  (review F-07: message-boundary chunking, 8+1 call budget, honest
  coverage marker), the snapshot byte quotas (F-14) and the updater's
  transactional crash recovery (F-02); a mermaid pipeline diagram and a
  short first-five-minutes verification checklist were added.
  docs/overview.md: snapshot header, module map (refreshed line counts,
  added snapshot.ts / scripts/bench.ts and the missing test-suite rows)
  and the summarize/cache description aligned with the 0.12.0 behavior.
  docs/feats.md: corrected the leftover "F3 targets v0.9.0" wording and
  the extension-types reference (now ~0.31).

### Fixed

- Test environment (R15): `tests/commands.test.ts` and
  `tests/host-contract.test.ts` could leave `config.json` / `stats.jsonl` /
  `measure.jsonl` residue in the repo root - project path constants bind to
  `BROKE_*_PATH` at module load, and both suites loaded project modules
  before their isolation env was in place. Both now use the proven
  `index.test.ts` pattern (env overrides first, project imports dynamic in
  `before()`); a full-suite run leaves no residue. Test-only, no
  user-facing impact.

## [0.12.0] - 2026-08-27

### Changed

- **Snapshots no longer write raw conversation history by default** (review
  F-01, CRITICAL). `snapshot.keepHistory` now defaults to `false`: automatic
  commit snapshots and manual `/broke snapshot` records are summary-only.
  Raw histories can contain secrets and unmasked tool output - durable
  plaintext copies are an explicit opt-in. The destructive `/broke flush`
  is governed separately by the new `flush.undo` (default `true`): it still
  writes its pre-flush undo file so `/broke flush --undo` keeps working, and
  a flush now aborts BEFORE removing anything when its undo file would
  exceed the new size cap. Undo-file bytes stay on disk owner-readable only
  (0600 on POSIX).
- New storage quotas for snapshots (review F-14): a per-task byte budget
  (`MAX_SNAPSHOT_BYTES_PER_TASK`, 25 MB) and a per-history-file cap
  (`MAX_HISTORY_FILE_BYTES`, 10 MB) complement the existing count-based
  rotation with size-aware eviction of the oldest record+history pairs.
  `/broke update` caps the `snapshots/` carry-over at 64 MB (like the
  errors/ and index/ archives) instead of copying it unbounded.
- **Versioning policy adopted ("Option B")**: `main` carries a development
  version (`X.Y.Z-dev`) between releases; the release commit itself pins the
  exact version and is the only commit a `vX.Y.Z` tag may point at. `main`
  now sits at `0.12.0-dev` after the 0.11.0 release. Post-release work no
  longer hides under a released version number.
- New version-consistency gate (`npm run check:version`, run in CI and in
  the release workflow): `package.json` version == `package-lock.json` root
  version == the release tag at release time. The lockfile root metadata,
  which had drifted to `0.9.0` while `package.json` said `0.11.0`, is now
  synced.

### Fixed

- **Release signing is now gated by full CI on the exact tagged commit**
  (review F-03): the release workflow reuses the CI workflow
  (`workflow_call`) as a required `verify` job and only builds/signs/publishes
  when every check passed on the tagged commit. A version/tag consistency
  check (`scripts/check-version.mjs`) runs again on the tagged commit before
  anything is signed - signing is the last privileged transformation.
- Release workflow actions are pinned to the same immutable commit SHAs as
  CI (review F-04) - the release pipeline previously floated `@v4` tags.
- **Remote summarization is framed as an explicit disclosure** (review F-13):
  the first time conversation content leaves the machine for a summarization
  target (a non-loopback Ollama host with consent, or a cloud model), broke
  writes one clear `DISCLOSURE` warning line naming the target. Regex
  redaction gained patterns for Google (`AIza…`), npm granular tokens,
  GitLab PATs and Groq keys - and stays explicitly best-effort: the trust
  boundary is the consent gate plus this log line, never a "secret-free"
  claim.
- Slice focus resolves updated files through the LIVE execution context
  instead of the context captured at extension load (review F-12): in
  multi-task scenarios the focus decision could have consulted another
  task's `getUpdatedFiles()` list. The captured context is no longer
  consulted; a regression test pins that only the live context is used.
- **Search-index persistence is hardened against path escape** (review F-09):
  every relPath loaded from the persisted `index.json` is now validated
  against a confinement invariant (forward slashes, no `..`/`.`/empty
  segments, no absolute paths or backslashes) - one bad key invalidates the
  whole file and triggers a rebuild. The search read boundary re-checks
  confinement before touching the filesystem. `ensureFresh` discards
  persisted state that was built for a different project root instead of
  merging it blindly. `projectHash` moves from 32-bit FNV to a 64-bit
  SHA-256 prefix, and legacy 8-hex index dirs are cleaned up along the
  default index path. (Note: the on-disk scanner never followed symlinks -
  Node `Dirent` semantics skip them - so symlink escapes were already
  impossible; the new validation closes the tampered-file vector.)
- **Oversized regions are summarized hierarchically instead of truncated**
  (review F-07): regions larger than the summarizer input cap used to be
  cut to head (8k) + tail (22k) for a single call, silently discarding the
  middle of the conversation. The region is now chunked at MESSAGE
  boundaries, each chunk is summarized within the input cap (secrets masked
  per chunk), and a final meta-call combines the part summaries. Cost is
  reported honestly (every part + meta call counted in `summarizeCalls`,
  total input/output chars). A hard budget of 8 part calls + 1 meta call
  bounds cost; messages beyond the budget stay in the context verbatim
  (lossless) and the summary marker states the coverage
  ("Summarized X of Y messages"). A single oversized message is truncated
  for the summarizer call only, with an explicit drop marker.
- Summary-cache reuse is now content-verified (review F-06): validity was
  keyed on the last region message's ID, so a history edit that changes a
  message's content while keeping its ID would silently serve a stale
  summary. The cache additionally stores a SHA-256 over the summarized
  portion's contents (role + id + content); any content change with stable
  IDs forces a regeneration. Appending new messages keeps the cache valid.
- **Compression never grows the context anymore** (review F-08): both error
  compression paths (history pass and tool-level rewrite) now skip the
  rewrite when the generated summary is longer than the output it would
  replace. The old history pass rewrote anyway (reporting clamped 0
  savings); the rule is now consistent with the pipeline-wide XF6
  "never grow" guard. Note: in that edge case the original (unredacted)
  output simply stays in the context - live-context redaction was never a
  broke guarantee (`maskSecrets` is best-effort and applies to summaries).
- The pipeline gate is content-based instead of message-count-based
  (review F-10): `compressMessages` no longer hard-excludes contexts with
  fewer than 4 messages; a short context now proceeds when its content
  could trip the error-compression threshold, and the region/pairing math
  decides what is safely compressible. `/broke why` and
  `/broke summarize now` share the same predicate.
- **`/broke update` recovery is transactional** (review F-02, HIGH). Both
  swap paths now write a fsynced `.update-state.json` commit marker only
  after the verified copy finished. Startup recovery reads it instead of
  guessing: a committed install drops its stale backup, a partial install
  (crash mid-copy) is restored FROM the backup - the old "install dir
  exists -> trust it" heuristic could keep a half-written installation and
  delete the good backup. Complete pre-marker installations (deploy.ps1 or
  an older updater, identified by `.deployed-version`, which both write as
  their last step) keep the previous behavior - no surprise rollbacks.
- The primary install rename goes through the existing retrying rename
  instead of raw `renameSync` (review F-15): a transient Windows lock no
  longer escalates straight to the destructive in-place swap path.
- Release tarballs stream to disk with a hard byte counter and a
  Content-Length pre-check instead of being fully buffered in memory before
  the size limit was enforced (review F-11).
- `/broke index`, `/broke index status` and `broke-search` no longer fail with
  "no open project - indexing is project-scoped" inside an open project. The
  command handler and the tool invocation now receive contexts that know their
  project directory (`getProjectDir()`); these were previously ignored in favor
  of the global context captured at extension load, whose `getProjectDir()` is
  documented to return an empty string. Regression tests cover all three entry
  points plus the honest degradation when genuinely no project is available.

## [0.11.0] - 2026-08-27

### Added

- **`/broke estimate`** - a separate, honest view for effects that cannot be
  measured like compression passes. `slice` reuses its existing per-read
  estimate, `flush` records the measured net context bytes freed per flush
  (an `--undo` takes its number back via the snapshot record's new optional
  `reduction` field), and `broke-search` records an explicitly COUNTERFACTUAL
  figure: index-time whole-file sizes of every result minus what the snippets
  sent (`estimateBulkReadAvoided`; files missing from index meta are skipped).
  These figures live in `TaskStats.estimates`, are rendered with their source
  labels, and never enter `totalSavedChars` or `measure.jsonl`.
- Status badge tooltip gains one labeled estimates line (slice marked as
  part of pass totals; flush/search marked counterfactual - not counted).
- Bench: deterministic F4 scenario (in-memory keyword index over a fixed
  temp fixture; no persistence side effects) with `snippets sent` vs.
  `whole-file alternative` figures, exported as `benchF4Scenario`.

### Fixed

- docs/feats.md: stale fragments aligned with shipped status (F1-F4
  acceptance checkboxes, version headers, roadmap/status prose).

## [0.10.0] - 2026-08-27

### Added

- **F4 - Local Keyword/Vector Index with snippet summaries** (0.10.0,
  keyword backend only; vector/hybrid reserved for v2). New `indexer.ts`
  module: identifier-aware tokenizer, per-project inverted index persisted
  atomically under `index/<projectHash>/` holding ONLY term postings +
  file metadata (never file contents or snippets), incremental mtime/size
  re-indexing with a hard entry cap and honest TRUNCATED flag, BM25
  ranking, live `path:line ± contextLines` snippet windows merged around
  best matches, and a TOTAL char budget per query (`search.maxChars`,
  default 6000 ≈ 1.5k tokens) that the footer states up front.
- **`broke-search` agent tool** via the extension API's `getTools`
  (first registered tool in broke): agents can query the local index and
  receive budgeted snippets instead of reading whole files. Registered by
  default (`search.enabled: on`) - one documented tradeoff is that every
  registered tool ships its JSON schema with each model call, so
  `/broke search on | off` unregisters it without touching the built
  index.
- **Commands:** `/broke index [rebuild]`, `/broke index status` (indexed
  files, terms, disk size, built age), `/broke search <query>` (same
  engine without an agent), `/broke search on | off`; help text carries
  schema-derived defaults.
- **Settings UI:** new "Local project search" block in the config dialog
  (toggle, max results, total budget, context lines, file-size skip).
- **Durability:** `deploy.ps1` preserve list AND `/broke update`'s
  runtime-state carry both keep built indexes across installs/deployments
  (64 MB cap, mirroring errors/) so paid indexing work survives updates.

### Changed

- `applyConfigUpdates` now clones EVERY nested block before applying
  dotted-path updates. Previously blocks added after the helper existed
  (`snapshot`, `flush`, and now `search`) shared their sub-object with the
  caller's previous config instance, letting updates mutate it silently
  (regression-tested).

### Notes

- F4 claims NO savedChars/badge numbers anywhere: value comes from agents
  choosing budgeted snippets over bulk reads. README documents the
  positioning against AiderDesk's app-level semantic search and repo map,
  plus the privacy model (nothing but postings/metadata on disk).

## [0.9.0] - 2026-08-26

### Added

- **F3 - State Snapshotting & Memory Flushing.** Milestone snapshots of a
  task's state (goal / achieved / changed files / commit / masked summary)
  live in `snapshots/<taskId>/` next to the extension - written after every
  successful commit (`snapshot.onCommit`, default on), optionally on
  test-green tool results (`snapshot.onTestPass`, default off), and manually
  via `/broke snapshot [label] | list | show <n>`. `/broke flush` is the ONE
  destructive command in broke: it replaces everything after the original
  task brief with a single `[broke-state]` message so long tasks can continue
  from brief + current state instead of full scrollback. Order of guarantees:
  confirm question (`flush.confirm`) -> snapshot AND raw-history undo file on
  disk (abort untouched if those writes fail) -> one loadContextMessages()
  replacement -> byte-exact restore via `/broke flush --undo <n>` (requires
  `snapshot.keepHistory`). Records rotate at 50/task incl. their undo files;
  both deploy.ps1 and `/broke update` carry the folder across installs.
  Known limitation (spike S2): AiderDesk's own `.aider.chat.history.md`
  connector artifact is not rewritten by a flush; see README.
- `/broke selftest` now reports what a flush would do to its synthetic
  conversation (pure planner output).

### Added

- **`/broke summarize now` - manual summary pre-warm.** Runs the summarize
  pass ON DEMAND against the live task context and caches the result. The
  stored history is never rewritten: the compressed view enters only when
  the next model call takes the free cache-reuse path. Use cases:
  pre-warming BEFORE a long autonomous run (summarizer latency moves out of
  the hot path), testing a newly configured backend on real context,
  recovering from the auto-disable gate (a manual success re-enables
  summarization for that task). Shares the pipeline's trust gate and model
  resolution; failures are reported in the chat instead of feeding the
  auto-disable counter, and a warm cache answers repeats without an LLM call.

### Changed

- **Autonomous sessions now get summarization.** The `summarize.afterTurns`
  gate required user turns in the compressible region - but autonomous
  single-prompt tool loops contain NONE after the task brief, leaving the
  summarizer permanently idle there for exactly those sessions (the schema's
  `afterTurns >= 2` floor made it impossible to configure around). Regions
  with zero user turns are now exempt from the turn gate; cost/size guards
  (`minChars`, unsummarizable-parts skip, XF6 grow-guard) are unchanged.

## [0.8.0] - 2026-08-26

Hardening release driven by the external architecture/security review of
2026-08-26 (findings R1-R14; disposition recorded in
docs/review-backlog.md).

### Added

- **Cryptographically verified self-updates (R1, P0).** Releases are now
  installed ONLY from signed artifacts: a new `release` workflow builds a
  byte-stable git-archive tarball per tag, writes a sha256sum manifest and
  signs it with Ed25519 (private key lives only in the
  `BROKE_RELEASE_SIGNING_KEY` repository secret). The updater resolves
  release *assets* (no more GitHub auto-tarballs) and verifies signature +
  checksum BEFORE anything is extracted or `npm ci` runs. Unsigned or
  tampered releases are refused outright - releases older than 0.8.0 can no
  longer be (re-)installed via `/broke update`; roll back to the last signed
  version instead.
- **ContextValidator (P0).** New `validate.ts` checks provider-bound
  invariants on the pipeline output: no duplicated tool-call/result ids, no
  orphaned calls, no orphaned results. If a compression pass ever produced a
  broken context from a sound input, the whole run reverts to the original
  messages (fail-safe over fail-broken); already-corrupt inputs ship
  compressed as before so the guard cannot become a silent kill-switch.
  Reverted savings are discarded; an LLM summarizer call already made stays
  on the honest cost side.
- **Remote Ollama hosts require explicit consent (R3, P0).** A non-loopback
  `summarize.ollamaUrl` means conversation content leaves the machine. The
  local summarizer now refuses such hosts until
  `/broke summarize allow-remote on` (or the settings toggle) is used.
  Refusal is graceful: the model call proceeds uncompressed and repeated
  refusals trip the existing auto-disable.
- **Summarizer cost accounting + net savings (R10/R11).** The measure
  ledger records chars sent to / received from the summarizer LLM;
  `/broke measure` reports the traffic and an estimated NET savings line
  (gross saved tokens minus summarizer traffic), labeled as estimate with
  explicit billing caveats.
- **Host-contract test suite (R13).** Drives the real extension through the
  full event lifecycle with a fake host, including hostile-surface cases
  (throwing `getTaskContext`, degenerate events).

### Changed

- **`errors.archive` defaults to OFF (R7).** Persisting full tool outputs is
  now an explicit opt-in; tool-level summaries say "full output removed"
  until it is enabled. Config table/docs updated accordingly.
- **"lossless" relabeled to "content-preserving" (R5).** Textual content of
  structural passes survives, but message framing may change (consecutive
  assistant texts merge into one message). User-facing surfaces and docs say
  so; config enum values are unchanged.
- **Honest product claims (R4/R14).** README separates guaranteed (payload
  reduction), estimated (chars/4 token figures) and not-guaranteed (actual
  billing savings) tiers; redaction is consistently described as best effort
  with unknown formats passing through.
- **Consent wording for history-rewriting passes (R2 mitigation).** Enabling
  ST-slicing or errors tool-level rewriting now states explicitly that the
  rewrite lands in stored task history irreversibly - disabling later does
  not restore original outputs. (The AiderDesk API currently exposes only a
  single `output` field on tool events, so a non-destructive
  rawOutput/modelOutput split is impossible today; documented.)

### Fixed

- Defused three regexes in the slicer flagged by CodeQL as polynomial-ReDoS
  risks (`js/polynomial-redos`): comment and string-literal stripping now use
  linear character scans instead of backtracking-prone patterns, and the
  function-declaration matcher no longer overlaps whitespace quantifiers.
  Behavior for real-world code is unchanged.
- **Slicer fail-safe for unrecognized exports (R6).** Statements the
  heuristic parser does not know - `export default class`, `export =`,
  ambient `declare module/global` blocks - were silently dropped from the
  interface view, hiding real API surface from the model. Any unmatched
  top-level statement starting with `export`/`declare` now passes through
  in full, plus a regression matrix covering the review's case list.
- **Owner-only file permissions (R8).** Error archive, config.json and
  stats/measure ledgers write with mode 0600 (archive dir 0700) where the
  OS honors POSIX bits.
- **`unknownReadToolsLogged` bounded (R12).**

## [0.7.0] - 2026-08-26

### Added

- **ST-slicing (Semantic Context Thinning), opt-in.** `/broke slice on`
  makes large file reads deliver interface views instead of full bodies:
  imports, type/interface declarations, function/class signatures with
  bodies elided, decorated members, dataclass fields and Python def
  signatures - capped by `slice.maxChars` with an honest fallback to full
  content when a view would not shrink. The focus file always returns in
  full: explicitly via `/broke slice focus <path>`, automatically after an
  edit-tool call (`slice.focusAuto`) or while it has pending task changes.
  Every view carries an explicit marker naming the escape hatch
  (`/broke slice off`). Estimated savings show as `slice:` in
  `/broke stats` and the badge tooltip. Known gap (spike S1): Aider-injected
  context files (repo map, `/add`) bypass tool hooks and are never sliced.
- **Idle transparency for honest zeros.** The 💸 badge now shows why a task
  has saved nothing yet: with no recorded passes but at least one observed
  pipeline run, it renders e.g. `💸 0 · 31k/60k` (last run's input size vs
  the configured threshold) plus an explanatory tooltip. Includes a scope
  note: broke only measures/compresses conversation messages - system
  prompt & tool schemas are never touched.
- **`/broke why`.** Measures the live task context and walks through every
  gate (enabled/level/threshold, turns & protection, compressible region,
  per-item limits) and ends with an explicit verdict - so "the badge shows
  0" becomes diagnosable per task instead of staying silent.

### Fixed

- **Stats flush on unload.** In-memory stats are persisted when the
  extension unloads; before, a restart lost up to one persist-throttle
  window (60 s) of compression runs per task.

## [0.6.3] - 2026-08-24

### Fixed

- **`/broke update` now survives persistently locked entries.** When the
  in-place fallback could not move an entry aside (for example `docs/`
  held open by a host view reading the extension's markdown), the update
  aborted - even though the payload covers the same name. Such entries
  are now secured into the backup by copy (reads survive locks that
  block renames), left in place and merged over; full-replacement
  semantics are preserved by pruning files the payload no longer
  contains. Entries absent from the payload still abort with a complete
  rollback as before. The rename retry budget grew from ~0.6 s to ~4 s
  of staggered waits for genuinely transient locks.

## [0.6.2] - 2026-08-24

### Fixed

- **`/broke update` can no longer truncate the installation.** When the
  install directory was pinned and the in-place fallback ran, one
  transiently locked file (virus scanner or indexer, typically right
  after the dependency refresh) aborted the staging loop mid-way: part
  of the previous installation stayed stranded in `broke.old`, the rest
  was left outdated, and broke could not load after the next AiderDesk
  restart. The replacement now retries transient locks, rolls back
  completely when anything fails, verifies that every payload file
  actually arrived (byte-size check) before declaring success, and
  treats a locked leftover backup as cosmetic instead of failing an
  otherwise finished update. Regression tests cover the mid-staging
  lock abort, the partial-copy detection and the rename-swap mismatch.
- **The config watcher releases its directory handle when the extension
  is disabled or uninstalled** on AiderDesk >= 0.80 via
  `context.addDisposable()`. Older hosts keep using the existing
  `onUnload` cleanup unchanged.

### Added

- CI job validating the JSX UI components with the official
  `validate-extension-ui.mjs` script (vendored from AiderDesk 0.80.0),
  so template breakage fails the build before a release ships.

### Changed

- Extension API types bumped to `@aiderdesk/extensions` ^0.31.0. The
  release is additive (TLS policy registrar, `opencode-go` provider,
  disposable resource management); no breaking changes for this
  extension.

## [0.6.1] - 2026-08-24

### Fixed

- **Status badge stays visible and live.** The badge no longer disappears
  when its data has not arrived yet or a push refresh event was missed by
  the renderer: it now always renders (showing 0 until data arrives) and
  re-fetches its numbers every 10 s via a UI polling action - the same
  fallback pattern the savemytoken badge uses in the same host.

## [0.6.0] - 2026-08-23

### Added

- **Self-update from GitHub releases: `/broke update`.** Normal updates no
  longer need `scripts/deploy.ps1`. The command resolves the latest tagged
  release from GitHub, preserves your `config.json`, the stats/measure
  ledgers, the errors archive and `node_modules`, refreshes dependencies
  automatically when the lockfile changed, and swaps the installation
  atomically with an automatic rollback on any failure. `/broke update
  check` only reports what is available; `/broke update v0.5.1` pins or
  rolls back to an exact version without the script. Safety rails: the
  command refuses to run inside a git checkout (there, git pull +
  deploy.ps1 remain the way), installs strictly `vMAJOR.MINOR.PATCH`
  release tags - never a moving branch - and asks for an AiderDesk restart
  afterwards, since the running instance keeps its previously loaded code
  until then.

## [0.5.1] - 2026-08-23

### Fixed

- **Summarize boundary can no longer orphan a tool result.** With
  `protectedTurns` set above the number of user turns actually present
  (e.g. `/broke protect 10` in a session with fewer turns), the
  compressible region's fallback cut could land between a tool call and
  its result. Summarizing that region removed the call while its result
  survived - an orphaned result makes the next provider call fail.
  Region boundaries are now clamped past tool results on both edges
  (shared by every pass), and the incremental summary append
  regenerates instead of starting on a result. Regression tests cover
  both clamp directions and the split scenario.
- **README and docs quote the real benchmark numbers again.** The
  summarize scenario was still published as 315,389 chars / 78,847
  tokens / 89.8% after a v0.5.0 pipeline change had moved it to
  315,263 / 78,816 / 89.7%. A drift-guard test now recomputes both
  benchmark scenarios and asserts the docs contain exactly those
  numbers, so future drift fails CI instead of shipping.
- **`/broke stats` no longer prints "$0.00" for models without a known
  price.** A local/unregistered model showed a zero cost figure, which
  reads as "free" - the compression log line and the badge already hid
  it. The money line now appears only when an input price is known.
- **The status badge includes error-pass savings.** The badge payload
  dropped `savedChars.error`, so the tooltip understated the total and
  never showed what stack-trace/log compression contributed; the error
  figure now appears in the breakdown line.
- **Parallel tasks compress independently.** The reentry guard (which
  stops the cloud summarizer's own generateText call from triggering
  compression recursively) was a single flag: while one task's
  summarizer ran, any other task's model call silently skipped
  compression. The guard is now scoped per task id.
- **Config watcher honors custom config file names** - a
  `BROKE_CONFIG_PATH` override never invalidated the cache because the
  watcher compared against a hardcoded 'config.json'; it now matches
  `basename(CONFIG_PATH)`. The cloud summarizer also skips its pass
  gracefully instead of calling generateText with a literal
  "provider/undefined" when the task exposes no model id.
- **Locale-independent number formatting.** User-facing numbers
  (`/broke` output, selftest, chat notice, badge) used
  `toLocaleString()` without a locale, so a German system printed
  "4.000" while CI (en-US) printed "4,000" - one test failed on
  GitHub Actions and the CLI contradicted the comma-formatted figures
  in the README. All output now formats as en-US explicitly, matching
  the benchmark and docs.
- **deploy.ps1 works on Linux.** The script staged its copy under
  `$env:TEMP`, which pwsh on Linux does not set - every real (non-dry)
  deploy failed on CI, only the dry-run smoke had been exercised. The
  staging and archive paths now come from `GetTempPath()` (TMPDIR on
  Linux, %TEMP% on Windows).

### Changed

- **Toolchain upgrades**: TypeScript 7.0.2 (tsconfig no longer uses the
  removed `moduleResolution: node10`; it now uses `module: Preserve` +
  `moduleResolution: Bundler` with an explicit `types: ["node"]`,
  verified against both TS 5.9 and TS 7), @types/node 26.2.0, and the
  CI actions checkout v7.0.1 / setup-node v7.0.0 /
  dependency-review-action v5.0.0, all still pinned to commit SHAs.

## [0.5.0] - 2026-08-22

### Added

- **Error archive privacy controls** (`/broke errors archive <on|off>`,
  `retention <days>`, `clear`; also in the settings dialog). The archive
  now respects a retention age (default 30 days) and can be switched off
  entirely, in which case no full tool output is written at all. Saves use
  incremental byte accounting instead of scanning the tree, with age
  sweeps throttled to once per hour; the scan re-syncs the ledger.
- **CI security automation**: npm audit gate, CodeQL, dependency review,
  Dependabot (npm + GitHub Actions), least-privilege job permissions, and
  all actions pinned to commit SHAs.
- **Fake-host integration tests for the extension orchestration**
  (tests/index.test.ts). The real extension is driven with a fake
  ExtensionContext/task: compression + stats/measure persistence, the
  onOptimizeMessages reentry guard, auto-disable after repeated
  summarizer failures, honest badge data, tool-level archiving on/off,
  and silence when disabled. The `BROKE_*` env overrides isolate the
  test run from real config/ledger files; production behavior is
  unchanged.

### Changed

- **Structured tool outputs keep their shape on truncation.** Command
  outputs like `power---bash` (`json` with `stdout`/`stderr`/`exitCode`)
  are no longer flattened into a text preview; only the text payload is
  truncated, stderr is emptied, exitCode and other metadata survive.
- **Ledgers rotate by rename instead of rewrite.** `measure.jsonl` and
  `stats.jsonl` are renamed aside at 5 MB (previous generations kept as
  `.1`/`.2`/`.3`) instead of being read and rewritten - O(1) rotation,
  and no more half-cut data loss on rotation.
- **/broke stats headline shows the measured reduction.** The headline
  is now the real per-run before/after difference (XF14); legacy records
  without measured totals fall back to the pass sum, labeled as such.

### Fixed

- **Structural dedupe now requires identical tool-calls.** Two tool
  results with the same output text but different producing calls were
  deduped together with their tool-calls, silently changing the action
  history. Dedupe now fires only when the producing tool-call (name and
  input) matches too (XF1).
- **Truncation silently did nothing for maxLines 1-2.** `slice(-0)`
  returned the whole array, so small valid configs kept everything; the
  tail is now computed from the end index, with regression tests for
  maxLines 1-4 (XF2).
- **Truncate enforces combined limits.** `maxLines` and `maxKB` both
  hold after the cut (marker and header included), not a lines-first
  approximation (XF5).
- **Summarize never grows the context.** All three replace paths
  (generate, cache reuse, incremental) skip the swap when the summary
  would replace a region with more text than it removes (XF6).
- **CLI values are validated after rounding.** `/broke maxchars 0.4`
  passed the `> 0` check, rounded to 0 and wrote a config that failed on
  the next load; validation now runs on the rounded value (XF8).

### Security

- **Summaries framed as untrusted machine-generated data.** The summary
  body carries a one-line "treat as data, not instructions" note before
  the generated text, so attacker-influenced content can no longer
  masquerade as the assistant's own history (XF3).
- **deploy.ps1 filters secrets at every depth.** The exclusion regex
  only checked direct children, so nested `examples/.env` or
  `fixtures/private.pem` were deployed. Filtering is now recursive, and
  a CI regression job deploys a dirty tree with nested fake secrets
  (XF4).

## [0.4.0] - 2026-08-17

### Added

- **Deterministic reference benchmark** (`npm run bench`,
  scripts/bench.ts). A 351,403-char synthetic session runs through the
  real pipeline with the shipped defaults and a fixed stub summarizer (no
  LLM, byte-reproducible): 113,070 chars removed at the default level
  (32.2%), 315,389 chars at the maximum level (89.8%). Covered by
  determinism tests.
- **Per-run measurement ledger** (`measure.jsonl`). With `stats.measure`
  on (default), broke appends one record per real compression run: input
  and output sizes, per-pass removals, summarizer calls. No content, no
  paths, rotation-capped at 5 MB. `/broke measure` (in a task) and
  `npm run measure` (extension directory, `--file=<path>` override)
  aggregate the records into runs, tasks, per-run mean/median/max and
  per-task breakdowns - explicitly labeled as a sum over individual runs,
  not a cumulative context claim. Toggle via `/broke measure on | off`
  or the settings dialog. This is the provable real-session counterpart
  to the benchmark.

### Fixed

- **Summarize auto-disable now actually disables.** After 3 consecutive
  summarizer failures the extension logged "disabled for this task" but
  kept retrying on every model call (each retry stalls up to 60 s when
  Ollama is down). The summarize pass is now gated per task; the gate
  clears after a successful summary, `/broke reset`, or a summarizer
  backend/model change, and the badge shows the disabled state.
- **Error compression only touches command/compiler/test tools.** The
  input error pass compressed ANY tool result whose text matched error
  patterns, so file reads and docs with "Error:" lines, ● bullets or ✕
  checklists could be replaced by an "error summary", corrupting the
  model's view of the file. Non-command tools are now skipped, matching
  the existing tool-level behavior.
- **Summarization never silently drops images, files or reasoning parts.**
  Replacing a region with a text-only summary discarded rich parts
  (screenshots, file attachments, reasoning) in old turns. Regions
  carrying such parts are now left untouched (truncate still shrinks
  their text), and `error-json` tool results keep their payload in the
  summarizer input instead of contributing nothing.
- **Ollama timeouts now cover the response body.** The request timeout
  ended as soon as the response headers arrived; a server that then
  stalled its body hung the summarization (and with it the model call)
  indefinitely. The whole request (headers AND body) is now inside the
  abort window, and timeouts fail fast with a clear message.
- **Honest numbers and I/O.** Merging adjacent assistant messages now
  counts 0 saved chars (the full text stays in the context); `passes`
  increments and stats persistence only happen when a run actually
  compressed something, persistence is throttled to one write per minute
  per task, badge reads use a 30 s TTL cache instead of re-scanning up to
  5 MB per refresh, and error summaries never report negative savings.
- **Config safety.** Numeric settings fields enforce the schema bounds and
  integer-only input with a readable error instead of a silent save
  failure; `/broke truncate` applies both limits in one atomic write;
  saveConfig fsyncs before the rename; the help text is generated from
  DEFAULT_CONFIG; metadata.version comes from package.json.
- **Summary cache follows summarizer config.** Switching the summarizer
  backend/model invalidates cached summaries instead of reusing stale
  ones; the Ollama model check matches the exact tag first and no longer
  reports a model as available when only a different tag exists.
- **Selftest and archive hygiene.** Synthetic tool results link to real
  tool-call ids, so the dedupe scenario really dedupes and per-pass checks
  assert intermediate outputs; error archive file names carry a hash
  suffix (long ids no longer silently overwrite each other); the deploy
  script preserves the errors/ archive (100 MB cap).
- **Reentry guard.** The cloud summarizer's task.generateText call can
  re-fire onOptimizeMessages; a guard prevents the summarizer's own input
  from being compressed again (double compression or recursion).
- **Extractor consolidation.** The four duplicated tool-output extractors
  (toolResultText, extractToolResultText, extractOutputText, partText)
  became one canonical implementation in output.ts with the shape
  handling as explicit options. No functional change.

### Security

- **Secret masking widened.** JWTs, Slack tokens, AWS session tokens, HTTP
  Basic auth, key assignments (`password=...`), Slack/Discord webhook
  URLs, connection strings and Azure SAS signatures are now masked before
  content reaches the summarizer; the prompt and docs state plainly that
  the masking is best effort.
- **Summarizer prompt-injection risk documented.** The summarize pass
  condenses potentially attacker-influenced web/file content with a small
  model, and injected instructions can survive the condensation into the
  main model's context. The untrusted-data prompt and the masking
  mitigate, they are not a hard boundary; the risk is now documented in
  the README security notes.

### Changed

- **Unverifiable savings figures removed.** The single-session numbers
  published with v0.3.0 (up to ~268k tokens in one call, ~55 Mio
  cumulative, ~0.29 $ run cost) could not be reproduced from raw data and
  were removed from the README and docs. The badge, `/broke stats` and
  the new per-run measurement ledger (above) are the real-session
  numbers; the reference benchmark is the reproducible claim.
- **All em-dashes removed.** Docs, UI strings and log messages now use
  plain punctuation (commas, colons, periods) or a spaced hyphen; test
  assertions on compression markers match the new strings.
- **README badges are now static.** License and release badges no longer
  depend on GitHub API lookups, so they render correctly before the
  repository exists publicly; the CI badge returns once the repo is
  pushed and Actions has run.

## [0.3.0] - 2026-08-14

### Added

- **Live token & cost savings at the task model's price.** The 💸 badge
  tooltip, the chat log line ("saved ≈ N tokens") and `/broke stats` now
  show the estimated money saved, always computed from the price of the
  model CURRENTLY used in the task (resolved via the task agent profile and
  the model registry; local/Ollama models have no price and honestly show
  no money figure).
- **Honest badge summarizer status.** The badge now distinguishes what is
  configured (local/cloud) from what was actually used (never yet, with an
  explanation of when summarization fires), and shows Ollama reachability
  (30 s cached, 3 s check timeout) with a ⚠ when the local backend is down.

### Fixed

- **Never orphan tool-calls during compression (root cause of "Interrupted"
  after smart-compact).** The structural pass dropped duplicate tool
  results without always removing their matching assistant tool-calls (only
  the first call id was handled, and the holder search stopped 3 messages
  back). A tool-call without its result makes the provider call fail with
  `AI_MissingToolResultsError`, surfaced by AiderDesk as an Interrupted
  task. Dedupe and empty-result trimming now remove ALL affected calls and
  abort entirely when the holder cannot be found; keeping a duplicate is
  always safer than orphaning a call. Regression tests cover parallel
  multi-call dedupe, missing holders, all-empty results and a pairing
  invariant on synthetic conversations.
- **Secret redaction for error output.** `errors.toolLevel` archived the
  full tool output unredacted, and both the archive and the generated
  summaries could carry secrets. Archived files and summaries are now
  passed through `maskSecrets`, and the archive is rotation-bounded
  (100 MB cap, oldest files evicted first).
- **Ollama HTTP errors now count as unreachable.** Previously
  `ollamaStatus` returned `reachable: true` with `error: "HTTP n"`,
  contradictory semantics that hid a broken server from status checks.
  Generation timeout reduced 120 s → 60 s so a hung Ollama stalls the
  model call for at most a minute.
- **Version/default drift.** `metadata.version` was 0.2.0 while
  package.json said 0.2.1; `/broke help` and the settings dialog showed
  stale defaults (120000 chars / 6 turns instead of 60000 / 2).
- **stats.jsonl no longer persists project paths** (privacy, the field
  was never read).

### Docs

- **README updated with a savings explanation.** Error-compressor section
  now documents `json`/`content` (`{stdout, stderr}`) coverage; roadmap
  marks the stack-trace/log compressor as shipped (F1, v0.2.0/v0.2.1).
  (The session numbers published with this update could not be reproduced
  and were removed later, see the Unreleased correction entry.)

## [0.2.1] - 2026-08-13

### Fixed

- **Error compressor (F1) now sees structured tool outputs.** Command tools
  like `power---bash` return their result as `json`/`content` outputs shaped
  `{ stdout, stderr, exitCode }`, which the error pass previously skipped
  (only `text`/`error-text` outputs were inspected). Stack traces and test
  failures hidden in `stdout`/`stderr` of such outputs are now compressed
  like plain-text results; the summary replaces `stdout` while `stderr` and
  the surrounding structure (`exitCode`, …) are preserved, so downstream
  consumers keep a valid payload. The same gap existed in the tool-level
  rewrite path (`onToolFinished` / `extractToolResultText`) and is fixed
  there as well. Non-error structured output is left byte-identical.

## [0.2.0] - 2026-08-13

### Added

- **Active Log & Stack-Trace Compressor (F1).** Old tool results that are
  compiler/test error output (tsc, Python/pytest tracebacks, Jest/Vitest
  failure blocks, Node stack traces, generic `Error:` lines) are replaced
  by their diagnostic essence: exception type, failing `file:line`, up to
  `contextLines` of context, with an explicit
  `… [broke: error summary - N lines → M lines]` marker. Per-message
  threshold (`errors.minChars`, default 8000) independent of
  `maxContextChars`: a 2k-line test failure in a small conversation is
  exactly the case worth compressing. Runs before the truncate pass so
  extraction sees the full text. New `error` line in `/broke stats` and
  `/broke selftest` case; `errors.toolLevel` (default off) rewrites stored
  history at tool level (`onToolFinished`) and archives the full output
  under `<extension>/errors/`. Commands: `/broke errors on|off`,
  `errors minchars <n>`, `errors lines <n>`, `errors toollevel <on|off>`.

### Docs

- **Design & specs for four upcoming context features** (docs/feats.md):
  F2 ST-slicing, F3 state snapshotting + memory flushing, F4 local
  keyword/vector index: each with verified AiderDesk compatibility,
  config schema, commands, acceptance criteria and spike list (F1 shipped
  in 0.2.0).

## [0.1.3] - 2026-08-13

### Fixed

- **Compression never engaged in single-prompt sessions.** Real AiderDesk
  sessions are often one task brief plus a long tool loop (1–2 user turns).
  The turn-based region protection (`protectedTurns: 6`) left the
  compressible region empty in exactly these sessions, so broke saved
  nothing even with a huge conversation. The region now falls back to
  protecting only the current step (last 5 messages) when the session has
  fewer user turns than `protectedTurns`.
- **Defaults tuned to act before the built-in compaction.**
  `protectedTurns` default lowered 6 → 2; `maxContextChars` default lowered
  120000 → 60000 chars (≈15k tokens), so the lossy passes engage while the
  input is still well below AiderDesk's emergency threshold.

## [0.1.2] - 2026-08-13

### Fixed

- **Data loss: non-text parts protected.** The structural pass no longer
  drops or merges assistant messages carrying reasoning/file/image parts
  (previously reasoning parts and images could be silently discarded).
- **Tool-call pairing.** Deduping identical adjacent tool results now also
  removes the matching assistant tool-call, so every remaining tool-call
  keeps its result (prevents API/model confusion from orphaned call ids).
- **Summarizer call explosion.** The summary is cached per task and reused
  while the compressible region is unchanged; tool-loop steps append to the
  cached summary instead of regenerating it; regeneration only happens on
  new user turns or ≥ `minChars` of new content. Real summarizer calls are
  tracked (`summarizeCalls` in `/broke stats`).
- **Summarizer prompt injection.** Conversation content (incl. tool
  outputs) is explicitly framed as untrusted data in the summarizer prompt;
  common secret patterns (OpenAI/AWS/GitHub tokens, bearer tokens, private
  keys) are redacted before content leaves for the summarizer.
- **Lost early requirements.** Oversized regions (> 30k chars) now keep the
  beginning of the conversation (original requirements) in addition to the
  recent tail, instead of only the tail.
- **Failure isolation.** A throwing summarizer no longer discards the
  structural/truncate savings and counts as a failure for the soft-disable
  (previously exceptions bypassed the failure counter).
- **JSON truncation.** Oversized `json`/`content` tool outputs are now
  truncated too (previously only `text`/`error-text` outputs were).
- **Blocking status checks.** Ollama status probes use a short timeout
  (3 s) so a dead remote Ollama cannot stall task initialization or
  `/broke status`.
- **stats.jsonl lifecycle.** The file is rotated once it exceeds 5 MB
  instead of silently stopping persistence; `/broke reset` now really
  deletes the task's persisted lines (including project paths).
- **Config robustness.** `config.json` is written atomically (temp +
  rename) and a corrupted config now produces a visible warning instead of
  a silent fallback to defaults.
- **Version drift healed.** Artifact version (`package.json`, extension
  metadata) now matches the `v0.1.1` tag and is bumped to `0.1.2`.

### Changed

- Compression notice threshold raised to 4000 chars (≈ 1000 tokens),
  matching the README; chat noise reduced.
- Status badge/stats unchanged, but `/broke status` warns when the
  summarizer URL is a plaintext remote host.
- Tool-call input placeholders are marked "not re-executable" with the
  original size.
- Internal maps (task stats, log throttle, summarize failures, summary
  cache) are bounded to avoid memory growth in long-running sessions.
- Missing JSX templates no longer prevent the extension from loading.

### Security

- Warn when conversation content would be sent unencrypted to a remote
  Ollama (plaintext HTTP), in the task log, `/broke status` and README.

## [0.1.1] - 2026-08-13

### Changed

- MIT license added (project is public-ready); `package.json` license field
  and README license section updated.

## [0.1.0] - 2026-08-13

### Added

- **Input compression pipeline** on `onOptimizeMessages` (runs before every
  model call, task history untouched):
  - `structural` level: lossless: drop empty messages, dedupe identical
    adjacent tool results, merge consecutive assistant texts.
  - `truncate` level (default): head+tail truncation of old tool outputs
    with explicit markers, trimming of oversized tool-call inputs.
  - `summarize` level: LLM summarization of old conversation turns into a
    single `[broke-compacted]` message, cached per task.
- **Local summarization offload** via direct Ollama HTTP (`/api/generate`):
  zero cloud tokens, no provider registration needed; graceful degradation
  and status reporting when Ollama is offline.
- **Cloud summarizer fallback** (`summarize via cloud`) through
  `TaskContext.generateText`, defaulting to the task's model.
- **`/broke` command**: status (incl. Ollama reachability + model list),
  level/threshold/limits configuration, per-task stats, reset, selftest,
  help.
- **Settings dialog** (gear icon): all pipeline settings with validation.
- **Status badge** (`task-status-bar-right`): 💸 saved input tokens for the
  current task, per-pass breakdown in the tooltip, summarizer indicator.
- **Stats tracking** per task (chars/4 heuristic, honest estimates),
  persisted to `stats.jsonl` (survives deploys), with chat notices
  throttled to once per 5 minutes per task.
- **`/broke selftest`**: exercises all three passes on a synthetic
  conversation with forced-low thresholds and reports per-pass savings.
- **Docs**: `docs/token-saving.md` (lever list), `docs/aiderdesk-builtin.md`
  (AiderDesk's built-in token savings, verified from source),
  `docs/local-models.md` (what local models can do on a 4 GB VRAM stack).
- **Tests**: 14 unit tests for token estimation, region computation,
  structural/truncate passes, summary marker handling.
