# Roadmap

*broke* is a token-budget extension for AiderDesk. This roadmap tracks shipped features, current development, and future directions.

## Shipped Features

| # | Feature | Version | Description |
|---|---------|---------|-------------|
| F1 | Active Log & Stack-Trace Compressor | 0.2.0 | Compresses compiler/test output (tsc, pytest, Jest, Node) to diagnostic essence |
| F2 | ST-Slicing (Semantic Context Thinning) | 0.7.0 | Interface views for large file reads (TypeScript/Python) |
| F3 | State Snapshotting & Memory Flushing | 0.9.0 | Milestone snapshots + reversible flush operation |
| F4 | Local Keyword Index | 0.10.0 | Offline BM25 search with budgeted snippets (`broke-search`) |
| F5 | Mode Presets | 1.2.2 | Short/Normal/Long/Custom presets with autonomy selector |
| F6 | Live Status & Savings Breakdown | 1.4.0 | Three-tier honest savings: measured, provider-reported, modeled |
| F7.1 | Everyday Badge View | 1.4.0 | Plain-language state, Safe/Balanced/Maximum choices |
| F7.2 | Guided Setup & Readiness | 1.4.0 | One-click setup check with Ollama/backend verification |
| S8 | Output Brevity Directive | 1.4.0 | `brevity.ts` - reduce assistant verbosity while keeping code intact |
| S5 | Multi-agent MCP bridge | 1.4.2 | `agent-core.ts` + `mcp.ts`: `broke_search`, `broke_slice`, `broke_diff`, `broke_compress`, allowlisted `broke_check`, `broke_status` over stdio JSON-RPC 2.0 |
| S6 | CLI, hook bridge and installer | 1.4.2 | `cli.ts` + `agent-install.ts` + zero-build `scripts/broke-runner.cjs` bootstrap for Claude Code, Antigravity, Codex and Cursor |

## Current Focus

**Release 1.4.2** (shipped 2027-01-01):

See the [release notes and checklist](releases/1.4.2.md) for compatibility and
publication gates. Signed publication status is available on
[GitHub Releases](https://github.com/777marvin/ext-broke/releases).

- Context Press: measured illustration, Control and Statistics tabs, depth
  choices mapped to the canonical presets
- Recorded statistics with bounded ledger reads and honest scope reporting
- Command Studio and maintenance deck plus per-tool truncation rules
- S5/S6: Multi-agent MCP bridge (`mcp.ts`), CLI/hooks (`cli.ts`), installer and
  agent skill (`docs/agents/SKILL.md`) for Claude Code, Antigravity, Codex, Cursor
- AiderDesk 0.98 compatibility (`@aiderdesk/extensions` 0.48.0)

**Proposed (no release date):**
- F8: Internal benchmark methodology "that tells the truth"
- F9: User-run measurement flow beyond `npm run bench`
- S7: Subagent behavior investigation (hooks, stats attribution)

## Version Reality

Pre-0.8.0 releases have no tags and are not installable via `/broke update`. Since v0.8.0, releases are signed and verified. Development happens on feature branches; only `main` is tagged and published.

See [CHANGELOG](../CHANGELOG.md) for full release history.
