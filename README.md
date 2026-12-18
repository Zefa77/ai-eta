<div align="center">

<img src="assets/logo-transparent.png" alt="Lynxpace mascot" width="88" height="88" />

# Lynxpace

**100% local neural flight tracker & execution-horizon engine for AI coding agents.**

[![CI](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml/badge.svg)](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Website](https://zefa77.github.io/lynxpace/) · [Quickstart](https://zefa77.github.io/lynxpace/quickstart.html) · [Neural ETA Engine](#neural-execution-horizon-engine) · [Supported Tools](#supported-ai-coding-tools-read-only-local-logs) · [CLI Options](#cli-options)

</div>

<p align="center">
  <a href="https://zefa77.github.io/lynxpace/">
    <img src="assets/preview-terminal.svg" alt="Lynxpace Snow Country Terminal HUD powered by LinkHorizon-1" width="100%" />
  </a>
</p>

`Lynxpace` watches your local coding agent transcripts read-only and pairs live telemetry with a custom local neural horizon engine—giving you an ANSI terminal HUD and an Arctic Ice & obsidian web dashboard with real-time remaining tokens, tool steps, cost estimates, uncertainty bands (`[low, high]`), scope-spike detection, phase breakdowns, and tool-by-model speed leaderboards.

---

## Quick Start

Preview all 5 AI tools immediately in live replay mode:

```bash
npx github:Zefa77/lynxpace --demo --open
```

Watch your real local AI coding sessions:

```bash
npx github:Zefa77/lynxpace --open
```

Run with the local neural horizon daemon (`rwkv-1.5b`, `rwkv-0.4b`, or CPU `lite`):

```bash
npx github:Zefa77/lynxpace --open --eta-mode rwkv-1.5b --predict-script path/to/predict.py
```

---

## Neural Execution-Horizon Engine

Naive progress bars and elapsed-time heuristics fail the moment an agent hits a broken test, expands scope, or runs into API congestion. `Lynxpace` integrates a custom local **RWKV-7 linear-RNN** neural forecasting architecture (`1.5B` and `0.4B` weights, plus an XGBoost + BGE `lite` CPU mode and a deterministic `mock` dev provider) built specifically for live agent traces:

- **Decoupled Work Forecasting (`tokens + steps`, never raw wall-clock guesses):** Wall-clock latency shifts 2–4× across providers and peak API load. The model predicts intrinsic remaining output tokens and remaining tool steps, then converts to seconds using your session's live throughput:
  ```text
  ETA = (remaining_tokens / live_tok_per_s) + (remaining_steps × live_tool_s)
  ```
- **O(1) Incremental State Prefix Caching:** Polling an agent every second with a standard Transformer incurs quadratic $O(N^2)$ prefill overhead as the trace grows. RWKV-7 folds trace history into a fixed-size recurrent state tensor, so each live poll runs forward compute only on newly appended lines.
- **Tool-Wait Disentanglement & Bayesian Per-Repo Priors:** Subtracts bounded test/build tool waits from elapsed turn time before computing live `tok/s`, and maintains per-`(model, workspace)` latency priors so cold starts immediately inherit realistic repository timings.
- **Continuous "Model DNA" Conditioning:** Projects coding models onto continuous capability priors instead of hardcoded IDs, enabling zero-shot generalization when brand-new frontier or open-weight models drop without retraining.
- **Semantic Trace Compression:** Strips noisy system boilerplate and 800-line file dumps, preserving the opening plan, recent reasoning/narration, and 1-line tool receipts (retaining error tails on failures) so trajectory signals stay sharp.
- **Hysteresis Smoothing & Scope-Spike Detection:** Keeps steady countdowns calm with a local 1 Hz UI tick synced directly to upstream predictions (zero double-smoothing), while snapping immediately with transient `+24s` / `-18s` delta pills whenever real scope shifts occur.

---

## Supported AI Coding Tools (Read-Only Local Logs)

| Tool | Local Log Path |
|---|---|
| **Antigravity** | `~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl` |
| **Codex CLI** | `~/.codex/sessions/**/*.jsonl` |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` |
| **Gemini CLI** | `~/.gemini/tmp/**/chats/*.jsonl` |
| **Cursor** | `~/.cursor/projects/**/agent-transcripts/**/*.jsonl` |

On first launch, `Lynxpace` automatically backfills up to the last **50 sessions per detected tool** into a local SQLite database (`~/.lynxpace/history.db`, using Node's built-in `node:sqlite` with a JSON fallback) so history, accuracy tracking, leaderboards, and XP work immediately.

---

## Key Features

- **Live Neural ETA, Uncertainty Bands & Cost:** Real-time `eta_seconds`, `[low, high]` uncertainty range, remaining tokens, remaining steps, live `tok/s`, estimated USD cost (`est_cost_usd`), plain-English trajectory reasoning (`status` + `reason`), and `+Xs` / `-Xs` scope-spike delta pills.
- **Combined "All Done By" Header:** When 2+ AI agents run concurrently, displays a single combined finish time at the top.
- **Pause-Aware Timer & Gentle Chime:** Pauses active elapsed time during `waiting_for_user` prompts and plays an optional subtle chime (press `m` or click **Chime** to mute) only on completion or user-input waits.
- **Pre-Run "How Long Will This Take?" Calculator:** Pick a tool, model, repository, and task size (`Quick <2m`, `Medium 2–10m`, `Long 10m+`) before starting a prompt to see your calibrated local time range.
- **Where the Minutes Went:** Per-run horizontal phase breakdown across `Thinking • Reading • Coding • Commands`.
- **Tool × Model Speed Leaderboard:** Compare your tools and models side by side by median duration, pace (`sec / tool call`), and 7-day ETA accuracy, filterable by task size.
- **AI XP Level & Shareable PNG Stats Card:** Earn XP from active AI coding time and export a clean 1200×630 Arctic Ice & obsidian PNG stats card directly from the dashboard.

---

## CLI Options

```text
lynxpace [watch] [options]

Options:
  --demo                     Replay live simulated sessions across all 5 AI tools
  -p, --port <n>             Port for the local web dashboard (default: 4310)
  --open                     Automatically open the web dashboard in your browser
  --mute                     Mute completion and waiting chimes
  --no-hud                   Disable the terminal HUD and only serve the web dashboard
  --eta-mode <mode>          ETA provider mode: auto (LinkHorizon-1 if predict.py found, else local-sqlite), rwkv-1.5b, rwkv-0.4b, lite, local, or mock
  --predict-script <path>    Path to the local neural inference daemon script (default: predict.py)
```

Environment variables `LYNXPACE_ETA_MODE`, `LYNXPACE_PREDICT_SCRIPT`, and `LYNXPACE_PYTHON` are also supported.

---

## Privacy & Architecture

- **100% local:** Zero external API calls, zero telemetry, zero accounts, zero extra cloud token costs.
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
