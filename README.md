<div align="center">

<img src="assets/logo-transparent.png" alt="Lynxpace mascot" width="88" height="88" />

# Lynxpace

**100% local, zero-API-key flight tracker & ETA speedometer for AI coding agents.**

[Website](https://zefa77.github.io/lynxpace/) · [Quickstart](https://zefa77.github.io/lynxpace/quickstart.html) · [Supported Tools](#supported-ai-coding-tools-read-only-local-logs) · [CLI Options](#cli-options)

</div>

`Lynxpace` watches your local coding agent transcripts read-only and gives you a live ANSI terminal HUD plus an Arctic Ice & obsidian web dashboard showing what each agent is doing, honest adaptive ETA ranges, wall-clock finish times, phase breakdowns, and tool-by-model speed leaderboards.

---

## Quick Start

Preview all 5 AI tools immediately in live replay mode:

```bash
npx lynxpace --demo --open
```

Watch your real local AI coding sessions:

```bash
npx lynxpace --open
```

---

## Supported AI Coding Tools (Read-Only Local Logs)

| Tool | Local Log Path |
|---|---|
| **Antigravity** | `~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl` |
| **Codex CLI** | `~/.codex/sessions/**/*.jsonl` |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` |
| **Gemini CLI** | `~/.gemini/tmp/**/chats/*.jsonl` |
| **Cursor** | `~/.cursor/projects/**/agent-transcripts/**/*.jsonl` |

On first launch, `Lynxpace` automatically backfills up to the last **50 sessions per detected tool** into a local SQLite database (`~/.lynxpace/history.db`, using Node's built-in `node:sqlite` with a JSON fallback) so baselines, accuracy tracking, leaderboards, and XP work immediately.

---

## Key Features

- **Live Progress & Honest ETAs:** Monotonic `0% -> 100%` segmented dark-red progress bar per agent turn with adaptive ETA ranges, wall-clock finish times (`Est. 3–5 min left • Done around 8:42 PM`), and confidence indicators. Never freezes at `00:00` — overrunning tasks ease smoothly to `95–98%` with `Overrunning (+Xm)`.
- **Combined "All Done By" Header:** When 2+ AI agents run concurrently, displays a single combined finish time at the top.
- **Pause-Aware Timer & Gentle Chime:** Pauses active elapsed time during `waiting_for_user` prompts and plays an optional subtle chime (press `m` or click **Chime** to mute) only on completion or user-input waits.
- **Pre-Run "How Long Will This Take?" Calculator:** Pick a tool, model, repository, and task size (`Quick <2m`, `Medium 2–10m`, `Long 10m+`) before starting a prompt to see your calibrated local time range.
- **Where the Minutes Went:** Per-run horizontal phase breakdown across `Thinking • Reading • Coding • Commands`.
- **Tool × Model Speed Leaderboard:** Compare your tools and models side by side by median duration, pace (`sec / tool call`), and 7-day ETA accuracy, filterable by task size.
- **AI XP Level & Shareable PNG Stats Card:** Earn XP from active AI coding time and export a clean 1200×630 dark-red & black PNG stats card directly from the dashboard.

---

## CLI Options

```text
lynxpace [watch] [options]

Options:
  --demo             Replay live simulated sessions across all 5 AI tools
  -p, --port <n>     Port for the local web dashboard (default: 4310)
  --open             Automatically open the web dashboard in your browser
  --mute             Mute completion and waiting chimes
  --no-hud           Disable the terminal HUD and only serve the web dashboard
```

---

## Privacy & Architecture

- **100% local:** Zero external API calls, zero telemetry, zero accounts, zero extra token costs.
- **Strictly read-only:** Never locks or modifies any AI tool's `.jsonl` transcript files.
- **Built for Node 22+:** Uses Node's built-in `node:sqlite`, `node:test`, and `esbuild-wasm` with zero unsigned native `.node` binaries.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
node dist/cli.js --demo --open
```
