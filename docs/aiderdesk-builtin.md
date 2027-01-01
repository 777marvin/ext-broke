# How AiderDesk already saves tokens (verified from source)

Sections 1-6 are a dated source snapshot, verified 2026-09-28 against an AiderDesk **v0.85.0** source checkout
(`hotovo/aider-desk`, tag `v0.85.0`, commit
`12d38d8e52543146e83e0dc44ef6439ba8aee099`). Earlier revisions of this file
were verified against 0.77.x/0.78.0-dev. File references are relative to
`src/main/`.

## 1. Message optimizer: runs before EVERY model call

`agent/optimizer.ts` (`optimizeMessages`, called from `agent/agent.ts` in
`getBaseModelCallParams`, i.e. every LLM call, including subagents):

| Pass | What it does | Loss |
|------|--------------|------|
| Important reminders | Injects `<ThisIsImportant>` reminders (todos, subagents, plan approval, worktree, memory) into the first user message | adds tokens (small) |
| Image tool results | Moves image data out of tool results into a user message (provider compat) | none |
| Duplicate tool calls | Detects same tool + same input called twice in a row and replaces the second result with an error notice (loop breaker, also saves the duplicate result tokens) | result text |
| Aider messages | Strips `responses` and `promptContext` from `aider---run_prompt` results | yes |
| Subagent messages | Replaces the full subagent message array with the last message's text | yes |

Extensions can hook this exact point via `onOptimizeMessages`, that is
where **Broke** plugs in.

## 2. Automatic context compaction: at a threshold, not before

`agent/agent.ts` (~line 1928): when token usage exceeds the effective
threshold, the conversation is compacted. Defaults: **30% of the context
window / 200k tokens** (`taskSettings.contextCompactingThreshold`), or
per-profile `autoCompactThresholdPercentage` / `autoCompactThresholdTokens`.
The aborted run logs `Agent run aborted due to context compaction` and the
task continues from the compacted conversation.

Three compaction types (`autoCompactionType`, default `Compact`):

- **`Compact`** (`agent/compaction.ts`), LLM summarization: the **same
  model as the task** (`profile.provider/profile.model`) summarizes the
  whole conversation into a `### **Conversation Summary**` block
  (`buildCompactSummaryMessages`). Persistent: the task's stored history is
  replaced. This is Aider's classic `/compact`.
- **`Smart`** (`agent/smart-compaction.ts`, `smartCompactMessages`, levels
  1–5, last 10 messages protected), structural, mostly lossless:
  - removes errored / no-op tool calls and results
  - collapses repeated file edits per file into one
    `<file-edited path="...">` marker
  - removes file reads for files that were edited later (stale)
  - compacts file reads, removes obsolete searches
  - compacts semantic searches and bash outputs
  - redacts fetch outputs
  - truncates non-power tool results (L1: 20 lines / 2 KB / 2000 tokens,
    L2: 10 / 1 KB / 1000, L3+: full redaction)
  - removes verbose tool calls, removes reasoning parts
  - merges consecutive assistant messages
- **`Handoff`**: subagent variant (falls back to Smart for subagents).

Key property: both mechanisms are **reactive**, they fire only when the
threshold is hit. Between calls, the full context goes to the model.

## 3. Tool result truncation

`agent/utils.ts` `truncateToolResult` defaults: **1000 lines / 50 KB /
50k tokens**. Applied by the app to MCP server tool results (e.g.
`puppeteer---*`, `playwright---*`) and by `smart-compaction`.
Extension tools (`power---*`, `tasks---*`, …) are NOT truncated by the app
by default, that's the gap savemytoken fills with per-tool limits.

## 4. Prompt caching

The task configuration supports Aider's `--cache-prompts` (option wired
through `task/aider-manager.ts`). With cache-enabled providers (Anthropic,
  DeepSeek, OpenRouter cache tiers, Gemini), repeated prefixes may qualify
  for cached-input pricing. The rate and eligibility depend on the provider
  and model; a stable compacted prefix alone does not prove a cache hit.

## 5. Repo map & context files

- `includeRepoMap` profile flag (agent.ts): Aider's tree-sitter repo map
  is the default way to give the model repo structure without full files.
  The `tree-sitter-repo-map` extension replaces it with a finer map.
- `includeContextFiles` + manual file management: files in context are
  billed every turn. Dropping files (or using read-only add) directly
  reduces per-turn input tokens.
- Rule files (`rules/*.md`) are auto-discovered per profile, keep them
  short; they are billed every turn.

## 6. What combines well with Broke

| Mechanism | When it runs | Relationship to Broke |
|---|---|---|
| Built-in optimizer | every call | Broke runs *after* it (`onOptimizeMessages`), so it compresses the already-optimized messages |
| `Compact` (LLM summary) | at the configured host threshold | In this source snapshot it uses the task model. Broke's optional `summarize` level can use local Ollama earlier; compare summary quality, latency and cost before changing the host compaction mode. |
| `Smart` compaction | at threshold | Broke's structural + truncate passes are a light, per-call version of the same idea, it defers the emergency compaction |
| MCP truncation (1000/50) | per MCP tool result | Broke truncates *old* tool results of extension tools (200 lines/20 KB default) on the way into context |
| Prompt caching | per call | Stable prefixes can improve cache reuse; confirm hits in provider usage data |
| Repo map | per call | Smaller repo map / `includeRepoMap: false` + Broke = strictly smaller per-turn input |

Recommended profile setup for token-heavy agentic work:

```jsonc
{
  "autoCompactionType": "Smart",          // let Broke handle lossy compression,
                                          // Smart stays structural
  "autoCompactThresholdPercentage": 40,   // give Broke room to act first
  "includeRepoMap": true,                 // or false when Broke+files suffice
  "maxTokens": 8192
}
```

## Sources

- `agent/optimizer.ts`, `agent/compaction.ts`, `agent/smart-compaction.ts`,
  `agent/agent.ts`, `agent/utils.ts`, `task/aider-manager.ts` in the
  installed app package (`%APPDATA%\aider-desk\Cache\extensions\
  hotovo-aider-desk\src\main\`).
- `docs/aiderdesk-reference.md` (project notes, gathered 2026-08-07).

## 7. What 0.83 - 0.98 changed for extensions (0.83-0.85 verified 2026-09-28, 0.86-0.87 verified 2026-10-12, 0.88 verified 2026-10-20, 0.98 verified 2027-01-01)

### Unchanged, and it matters

- **`agent/optimizer.ts` was byte-identical from v0.82.0 through v0.87.0
  (17,205 bytes) - and then MOVED in v0.88.0**, which added the
  `onTransformMessages` and `onApplyCacheControl` dispatches around the
  optimization step. Broke's pipeline still hangs off `onOptimizeMessages`,
  but that hook is no longer the final dispatch and its input is now the
  transformation stage's output (see the 0.88 rows below). This is the one
  host change since 0.82 that actually invalidates an assumption broke made.
- `UpdatedFile` is still `{ path, additions, deletions }`. 0.84 moved diffs to
  lazy per-file loading, but the file LIST stayed cheap and shape-compatible.
- `getUpdatedFiles()` still shells out per call (`git ls-files --others
  --exclude-standard`), so a TTL cache in front of it remains correct - the
  0.85 file watcher does not make the extension-facing call cheaper.

### New capabilities broke uses

| Release | Capability | Use in broke |
|---|---|---|
| 0.84 | `TaskContext.getUpdatedFileDiff(path, commitHash?)` | `/broke diff` - the first cheap way to READ diff content without shelling out to git |
| 0.84 | `OpenAiProvider.store?` | Host setting relevant to response storage. It does not by itself determine prompt-cache eligibility; `cache.openaiStateless` is a conservative accounting switch. See [OpenAI prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching). |
| 0.84 | `Group.ephemeral?` | No action: extensions see a flat `ContextMessage[]`, never groups |
| 0.85 | `LlmApiProvider` (`llmapi`) | Resolves to no cache economics, like every unknown provider |
| 0.85 | placement `task-message-bar-menu` | The opt-in per-message `broke: why` row. The host mounts such a component once per FINISHED message, hence `loadData: false`, a user-message filter, and a default-off toggle |
| 0.85 | `CommandDefinition.execute(args, ctx, images?)` | Attached images are accepted and ignored: they are not text, not a measurable saving, and a data URL has no business in the task log |
| 0.86 | `onToolsetCreated`, `getProviders`, `smartCompact`, `getEstimatedTokens` | No action: not consumed - broke hooks `onOptimizeMessages`/`onAfterCommit` and reads `TaskContext` directly |
| 0.87 | `Tool.description`/`Tool.inputSchema` forwarded into the `allTools` record passed to an extension tool's `execute` | No action: `broke-search` already declares a description and a zod `inputSchema`, so it stays valid - the host now surfaces both to the Programmatic Tool Calls sandbox (`searchTools`/`describeTool`), which makes `broke-search` discoverable there |
| 0.87 | `BeforeCommitEvent.skipGitHooks?`, `api.commitChanges(..., skipGitHooks, ...)` | No action: broke listens to `onAfterCommit` and reads `event.message`; it never calls `api.commitChanges` |
| 0.87 | `ModeDefinition.icon` now names a full react-icons component incl. pack prefix | No action: broke registers no modes |
| 0.88 | `onTransformMessages` (message-preparation) | Pre-transform baseline observation: `originalMessages` is the raw stored context PLUS reminders, captured as `baselineChars` so "what the host pipeline removed" stays distinguishable from "what broke removed". The hook returns `undefined` - it never rewrites |
| 0.88 | `onApplyCacheControl` (message-preparation) | The frozen-prefix cache breakpoint (opt-in, Anthropic only): broke adds a `cache_control` marker at the last already-sent message; the host's tail marker is not removed. Cache-hit improvement is not guaranteed. |
| 0.88 | `OptimizeMessagesEvent.originalMessages` semantics | BREAKING (host ADR "Message-preparation hook semantics amendment", 2026-10-15): it is now the transformation stage's output, not raw stored context. `lastCallUsage` reads the trailing message's usage, which the transform does not touch |

### Message-preparation pipeline (0.88, unchanged at 0.98)

`prepareMessagesForModel` dispatches, in order: `onTransformMessages`
(`{ originalMessages, transformedMessages }`) -> `onOptimizeMessages`
(`{ originalMessages, optimizedMessages }`) -> `onApplyCacheControl`
(`{ originalMessages, messages, cacheControl }`). The host runs its own
deterministic `transformMessages` / `optimizeMessages` / `applyCacheControl`
between the dispatches. Broke sits at `onOptimizeMessages` (as before) and now
also observes at `onTransformMessages` and annotates at `onApplyCacheControl`.
The new hooks fire for the cloud summarizer's own `task.generateText` call too,
so both handlers are reentrancy-guarded.

Re-verified 2027-01-01 against the INSTALLED AiderDesk 0.98.0 bundle
(`%LOCALAPPDATA%\Programs\aider-desk\resources\app.asar`, read with ripgrep):
the bundle still documents this pipeline - `transformMessages` followed by
`onTransformMessages`, `optimizeMessages` followed by `onOptimizeMessages`
("receives transformation output as `originalMessages`"), cache annotation
followed by `onApplyCacheControl`, and the gating note that all three hooks
dispatch only when both `extensionManager` and `task` are supplied. Nothing
about the floor semantics moved between 0.88 and 0.98.

### What 0.91 -> 0.98 changed (compile target 0.41.0 -> 0.48.0)

0.98 ships SDK 0.48.0, and broke compiles against it now. The SDK type diff
`0.41.0 -> 0.48.0` (+226/-22 in `extensions.d.ts`) is ADDITIVE for everything
broke consumes: `UIControlProps` gained only `openFileInEditor?`, the placement
list only `workspace-section`, and every hook and context method this extension
uses keeps its signature. Verified against the v0.98.0 host source
(commit `422e3e6`): Button, Checkbox, Input, Select and Tooltip keep the shapes
vendored in `scripts/host-ui-contract.d.ts`.

| Release | Capability | Use in broke |
|---|---|---|
| 0.98 (SDK 0.48) | `UIControlProps.openFileInEditor?`, placement `workspace-section` | No action: additive, neither is consumed |
| 0.98 (SDK 0.48) | `TaskContext.getTaskDataDir()` (task data dir, worktree-independent) | No action: broke keeps runtime state in `~/.aider-desk/extensions/.broke-data/v1`, not in the task dir |
| 0.98 (SDK 0.48) | `TaskStateDefinition` / `getTaskStates`, `SkillLocation "mcp"`, execution engines, `context.requestInput()`, `Extension.onBashExecution`, `McpServerScope`, `MessageStyle`, `MessageViewMode.Zen`, `UpdatedFile.isDeleted`, `Worktree.userRenamed`, three new providers | No action: broke registers no task states, modes, providers or execution engines and reads none of these fields |
| 0.98 (SDK 0.48) | BREAKING, but unconsumed: `PromptFinishedEvent.responses` -> `messages`, `AgentStepFinishedEvent.stepResult` now optional, `HotkeyConfig` `cycleNextProject`/`cyclePrevProject` -> `cycleNextTask`/`cyclePrevTask`, `SettingsData.telemetryInformed` removed, `ExtensionsConfig.repositories` -> `customRepositories`, `ProviderDefinition` split into `BaseProviderDefinition` plus a union | No action: broke implements none of `onPromptFinished`, `onAgentStepFinished`, hotkeys, `SettingsData` or provider definitions - it reads AiderDesk settings only through the host API, never `ExtensionsConfig` |

### Version-floor evidence, and a trap

| Host tag | SDK version in the repo | `getUpdatedFileDiff` in the HOST SOURCE | in the PUBLISHED tarball |
|---|---|---|---|
| v0.83.0 | 0.32.1 | no | no |
| v0.84.0 | 0.33.0 | **yes** | **no** (0.33.0 lacks it) |
| v0.85.0 | 0.35.0 | yes | yes (first in 0.34.0) |
| v0.86.0 | 0.36.0 | yes | yes |
| v0.87.0 | 0.37.0 | yes | yes |
| v0.88.0 | 0.38.0 (tag `package.json` reads 0.37.0) | yes | yes |
| v0.92.0 | 0.42.0 | yes | yes |
| v0.98.0 | 0.48.0 | yes | yes |

The v0.98.0 row is read from the tag's own `packages/extensions/package.json`.
The v0.88.0 footnote is an open discrepancy: that tag's
`packages/extensions/package.json` reads 0.37.0 - the same number as the
v0.87.0 row - so 0.38.0 is not what the `v0.88.0` tag carries. The floor
argument does not depend on it: the evidence is the message-preparation
dispatch in the host bundle, not the SDK number.

The published SDK and the host source disagree: npm's 0.33.0 does not
contain a method the v0.84.0 source already has. **Prove an API's runtime
availability from the host source at the floor tag, not from the npm
tarball** - the tarball only bounds the compile surface. This is why broke's
floor is **0.88** (the release that dispatches the message-preparation hooks)
while it compiles against 0.39.0. The old 0.84 floor, justified by
`getUpdatedFileDiff`, is now implied by the higher one. (The 0.88 row's
`getUpdatedFileDiff` cells read `yes` only because that column is kept for
continuity - the real evidence for the 0.88 floor is the message-preparation
dispatches above, read from the installed v0.88 bundle.)

### Host behaviour worth knowing

- 0.84 added `stepShouldContinue`: a step that produced only reasoning (or
  nothing) is retried instead of ending. Broke's structural pass already
  refuses to drop reasoning-only assistant messages (`hasRichParts`), so it
  never starves that retry. Pinned by a regression test.
- 0.85 fixed provider options leaking into task context messages. Anything
  broke measured before that included text that no longer appears there, so
  savings figures from older sessions are slightly pessimistic, not wrong.
