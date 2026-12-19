<div align="center">

<img src="assets/logo.svg" alt="Lynxpace logo" width="96" height="96" />

# Lynxpace

**100% local interactive TUI & live ETA tracker for AI coding agents.**

[![CI](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml/badge.svg)](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[Quick Start](#quick-start) · [Interactive TUI](#interactive-tui) · [ETA Models (agent-eta)](#eta-models-agent-eta) · [Supported Tools](#supported-ai-coding-tools) · [CLI Reference](#cli-reference) · [Website](https://zefa77.github.io/lynxpace/)

</div>

<p align="center">
  <a href="https://zefa77.github.io/lynxpace/">
    <img src="assets/preview-terminal.svg" alt="Lynxpace Interactive TUI powered by agent-eta (lynxhorizon-1 lite)" width="100%" />
  </a>
</p>

`Lynxpace` watches your local coding agent logs **read-only** and gives you a live interactive terminal UI (plus an optional local web dashboard) with real-time ETA countdowns, `[low–high]` uncertainty bands, remaining tokens/steps, estimated cost, scope-spike alerts, and run history.

Powered by local SQLite history out of the box, with 1-command support for [**agent-eta**](https://github.com/notnotnotnoone/agent-eta) (`lynxhorizon-1`) local ETA models.

---

## Quick Start

**1. Try the interactive TUI immediately in demo mode** (simulates all 5 AI coding tools):

```bash
npx github:Zefa77/lynxpace --demo
```

**2. Watch your real local AI coding sessions:**

```bash
npx github:Zefa77/lynxpace
```

**3. Install the recommended `lynxhorizon-1 lite` ETA model (CPU-only, ~4 MB weights):**

```bash
npx github:Zefa77/lynxpace setup
```

Or press **`3`** inside the TUI to open the **Models** tab and install or switch models interactively.

---

## Interactive TUI

Lynxpace runs in your terminal's alternate screen buffer (leaving your scrollback clean when you exit) with three live views:

- **`[1] Live`** — Active coding sessions, smooth progress bars, ETA + `[low–high]` bands, scope-spike deltas (`+24s` / `-18s`), and an expandable **Session Inspector** (`Enter`) with remaining tokens/steps, live `tok/s`, phase breakdown, and `agent-eta` status diagnostics (`fixing errors`, `tests failing`, `verifying`, `wrapping_up`).
- **`[2] History`** — Completed runs from your local SQLite store (`~/.lynxpace/history.db`), durations, ETA accuracy badges, and per-run phase breakdowns.
- **`[3] Models`** — Download, install, and hot-swap `lynxhorizon-1 lite`, `flash`, `pro`, or the zero-Python `local-sqlite` baseline without leaving the terminal.

| Key | Action |
|---|---|
| `1` / `2` / `3` or `Tab` / `←` `→` | Switch between **Live**, **History**, and **Models** |
| `↑` / `↓` or `j` / `k` | Select a session, history run, or model |
| `Enter` / `Space` | Inspect selected session (Live) or install/activate model (Models) |
| `D` | Download / install selected model (Models tab) |
| `O` | Open the local web dashboard in your browser |
| `M` | Mute / unmute completion & waiting chimes |
| `Esc` | Close session inspector / return to Live tab |
| `Q` / `Ctrl+C` | Quit cleanly |

---

## ETA Models (`agent-eta`)

Lynxpace integrates directly with [**notnotnotnoone/agent-eta**](https://github.com/notnotnotnoone/agent-eta) (**`lynxhorizon-1`**), which predicts remaining output tokens and tool steps and converts them to seconds using your session's live speed:

```text
ETA = (remaining_tokens / live_tok_per_s) + (remaining_steps × live_tool_s)
```

### Which model should I pick?

Based on [`agent-eta`'s published 5,104-example benchmark](https://github.com/notnotnotnoone/agent-eta#results), **`lite` is recommended for almost everyone**. The larger RWKV models (`flash` and `pro`) require GPU/VRAM and still have higher overall error than `lite`, so they are provided strictly as optional downloads:

| Tier | Model | Hardware | Median ETA Err | Token MAE | Step MAE | Recommendation |
|---|---|---|---:|---:|---:|---|
| **`lite`** | `lynxhorizon-1 lite` (BGE-small + XGBoost) | CPU only (~4 MB) | **23.8 s** | **4,028** | **5.74** | **Recommended** — fastest, best overall accuracy, included in `agent-eta` |
| `flash` | `lynxhorizon-1 flash` (RWKV-7 0.4B LoRA) | GPU (~0.8 GB) | 25.0 s | 4,513 | 8.15 | Optional — heavier compute with worse accuracy than Lite |
| `pro` | `lynxhorizon-1 pro` (RWKV-7 1.5B LoRA) | GPU (~3.0 GB, ~100× compute) | 27.4 s | 4,073 | 6.57 | Optional — slightly better on early turns, worse overall vs Lite for the VRAM |
| `local` | `local-sqlite` (built-in) | Zero Python | — | — | — | Built-in offline fallback calibrated from your local history |

### Installing & Switching Models

```bash
# Install the recommended CPU model (clones notnotnotnoone/agent-eta into ~/.lynxpace/agent-eta)
lynxpace setup

# List installed models, benchmarks, and active selection
lynxpace models

# Optional: install Flash or Pro once weights are on Hugging Face (or from a local .pth file)
lynxpace models install flash --hf-repo <user/repo>
lynxpace models install pro --weights path/to/rwkv-1.5b.pth

# Switch your default model anytime
lynxpace models use lite     # recommended
lynxpace models use flash
lynxpace models use pro
lynxpace models use local    # zero-Python SQLite baseline
```

---

## Supported AI Coding Tools

Lynxpace reads your local session logs strictly **read-only** (never locks or modifies files):

| Tool | Local Log Path |
|---|---|
| **Antigravity** | `~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl` |
| **Codex CLI** | `~/.codex/sessions/**/*.jsonl` |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` |
| **Gemini CLI** | `~/.gemini/tmp/**/chats/*.jsonl` |
| **Cursor** | `~/.cursor/projects/**/agent-transcripts/**/*.jsonl` |

On first launch, Lynxpace backfills up to 50 recent sessions per detected tool into `~/.lynxpace/history.db` (using Node's built-in `node:sqlite` with a JSON fallback).

---

## CLI Reference

```text
lynxpace [watch] [options]
lynxpace setup [lite|flash|pro] [--hf-repo <repo>] [--weights <path>]
lynxpace models [list | install <tier> | use <tier>]

Options:
  --demo                     Replay live simulated sessions across all 5 AI tools
  -p, --port <n>             Port for the local web dashboard (default: 4310)
  --open                     Automatically open the web dashboard in your browser
  --mute                     Mute completion and waiting chimes
  --no-hud                   Disable the interactive TUI and only serve the web dashboard
  --eta-mode <mode>          auto, lite (recommended), flash (rwkv-0.4b), pro (rwkv-1.5b), local, or mock
  --predict-script <path>    Custom path to agent-eta predict.py
```

Environment variables: `LYNXPACE_ETA_MODE`, `LYNXPACE_PREDICT_SCRIPT`, `LYNXPACE_PYTHON`, `LYNXPACE_HF_REPO`, `LYNXPACE_HOME`.

---

## Privacy & Development

- **100% local:** Zero external API calls, zero telemetry, zero accounts.
- **Node 22+:** Uses built-in `node:sqlite`, `node:test`, and `esbuild-wasm`.

```bash
npm install
npm run typecheck
npm test
npm run build
node dist/cli.js --demo
```

Built to pair with [**notnotnotnoone/agent-eta**](https://github.com/notnotnotnoone/agent-eta) (`lynxhorizon-1`). Licensed under [MIT](LICENSE).
