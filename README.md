<div align="center">

<img src="assets/logo-transparent.png" alt="Lynxpace logo" width="96" height="96" />

# Lynxpace

**100% local interactive TUI & live ETA tracker for AI coding agents.**

[![CI](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml/badge.svg)](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Hugging Face Weights](https://img.shields.io/badge/%F0%9F%A4%97%20Weights-notnotnotnoone%2Flynxhorizon--1-yellow.svg)](https://huggingface.co/notnotnotnoone/lynxhorizon-1)

[Quick Start](#quick-start) · [Interactive TUI](#interactive-tui) · [Models & Benchmarks](#eta-models--benchmarks-lynxhorizon-1) · [Supported Tools](#supported-ai-coding-tools) · [CLI Reference](#cli-reference) · [Website](https://zefa77.github.io/lynxpace/)

</div>

`Lynxpace` watches your local coding agent logs **read-only** and gives you a live interactive terminal UI (plus an optional local web dashboard) with real-time ETA countdowns, `[low–high]` uncertainty bands, remaining tokens/steps, estimated cost, scope-spike alerts, and run history.

Powered by [**agent-eta**](https://github.com/notnotnotnoone/agent-eta) and [**`notnotnotnoone/lynxhorizon-1`**](https://huggingface.co/notnotnotnoone/lynxhorizon-1) — pick whichever model you want (`lite`, `flash`, or `pro`), or install all three.

---

## Quick Start

> **Requirements:** **Node.js 22+** and **Python 3.13 or below (Python 3.10–3.13)** — **Python 3.14+ is not supported** by `onnxruntime` / `fastembed`. Lynxpace automatically selects Python 3.13/3.12/3.11/3.10 if multiple versions are installed.

**1. Try the interactive TUI immediately in demo mode** (zero downloads — simulates all 5 AI coding tools):

```bash
npx github:Zefa77/lynxpace --demo
```

**2. Watch your real local AI coding sessions** (prompts you on first run to pick 1 of the 3 `lynxhorizon-1` models, or install all 3):

```bash
npx github:Zefa77/lynxpace
```

**3. Or pick and download your model(s) upfront:**

```bash
npx github:Zefa77/lynxpace setup
```

Or press **`3`** inside the TUI to open the **Models** tab, compare benchmarks, and download or switch models without leaving the terminal.

---

## Interactive TUI

Lynxpace runs in your terminal's alternate screen buffer (leaving your scrollback clean when you exit) with three live views:

- **`[1] Live`** — Active coding sessions, smooth progress bars, ETA + `[low–high]` bands, scope-spike deltas (`+24s` / `-18s`), and an expandable **Session Inspector** (`Enter`) with remaining tokens/steps, live `tok/s`, phase breakdown, and `agent-eta` status diagnostics (`fixing errors`, `tests failing`, `verifying`, `wrapping_up`).
- **`[2] History`** — Completed runs from your local SQLite store (`~/.lynxpace/history.db`), durations, ETA accuracy badges, and per-run phase breakdowns.
- **`[3] Models`** — Compare benchmarks and download or hot-swap **1 of the 3 `lynxhorizon-1` models** (`lite`, `flash`, `pro`) — or install all three together.

| Key | Action |
|---|---|
| `1` / `2` / `3` or `Tab` / `←` `→` | Switch between **Live**, **History**, and **Models** |
| `↑` / `↓` or `j` / `k` | Select a session, history run, or model |
| `Enter` / `Space` | Inspect selected session (Live) or download/activate selected model (Models) |
| `D` | Download / install only the selected model (Models tab) |
| `O` | Open the local web dashboard in your browser |
| `M` | Mute / unmute completion & waiting chimes |
| `Esc` | Close session inspector / return to Live tab |
| `Q` / `Ctrl+C` | Quit cleanly |

---

## ETA Models & Benchmarks (`lynxhorizon-1`)

Lynxpace integrates directly with [**notnotnotnoone/agent-eta**](https://github.com/notnotnotnoone/agent-eta) and downloads individual checkpoints from [**`notnotnotnoone/lynxhorizon-1`** on Hugging Face](https://huggingface.co/notnotnotnoone/lynxhorizon-1).

Instead of predicting wall-clock seconds directly, `lynxhorizon-1` predicts remaining output tokens and tool steps and converts them using your session's live speed:

```text
ETA = (remaining_tokens / live_tok_per_s) + (remaining_steps × live_tool_s)
```

### Download 1 of the 3 models — or install all 3

On first live launch, Lynxpace asks you to choose one of the three `lynxhorizon-1` models (or install all three together). Picking a single model fetches **only** that model's file:

| Tier | Model | Architecture | Download | Hardware | Recommendation |
|---|---|---|---|---|---|
| **`lite`** | `lynxhorizon-1 lite` | `BAAI/bge-small-en-v1.5` + dual-head XGBoost (20/80 quantile) | **~4 MB** (`models/lite.json` + ~130 MB embedder on 1st run) | CPU only (~50 ms) | **Recommended** — lowest overall error, zero GPU needed |
| `flash` | `lynxhorizon-1 flash` | RWKV-7 0.4B LoRA (`rwkv7-g1d-0.4b`) | **~0.9 GB** (`rwkv-0.4b.pth` only) | GPU (`torch` + `rwkv`) | Optional — heavier GPU cost with higher error than Lite |
| `pro` | `lynxhorizon-1 pro` | RWKV-7 1.5B LoRA (`rwkv7-g1n-1.5b`) | **~3.1 GB** (`rwkv-1.5b.pth` only) | GPU (`torch` + `rwkv`, ~100× compute) | Optional — best on `early` turns, higher overall error than Lite |

```bash
# Interactive picker — choose lite, flash, pro, or install all 3
lynxpace setup

# Or install directly:
lynxpace models install lite     # CPU only (~4 MB weights, recommended)
lynxpace models install flash    # Downloads ONLY rwkv-0.4b.pth (~0.9 GB)
lynxpace models install pro      # Downloads ONLY rwkv-1.5b.pth (~3.1 GB)
lynxpace models install all      # Downloads all 3 models (~4.0 GB total, sets lite active)

# Optional: download the epoch-1 Pro checkpoint instead of epoch-2
lynxpace models install pro --file rwkv-1.5b-ep1.pth

# View full benchmarks, switch active model, or delete an optional .pth file
lynxpace models
lynxpace models use lite         # lite | flash | pro
lynxpace models remove pro       # deletes models/rwkv-1.5b.pth to reclaim ~3.1 GB
```

### Published Benchmarks (`notnotnotnoone/agent-eta`)

All results below are from [`notnotnotnoone/agent-eta`](https://github.com/notnotnotnoone/agent-eta#results) and its [technical report (`docs/whitepaper.md`)](https://github.com/notnotnotnoone/agent-eta/blob/main/docs/whitepaper.md).

#### Full held-out split (5,104 examples across 111 sessions)

| Model | Token MAE | Step MAE | ETA MAE (s) | ETA Median (s) | Latency / est |
|---|---:|---:|---:|---:|---:|
| Always typical median | 4,379.4 | 6.57 | 102.0 | 27.3 | 0.0 ms (CPU) |
| Stats only (XGBoost) | 4,056.3 | 5.86 | 93.7 | 24.8 | 0.0 ms (CPU) |
| Direct-seconds ablation | — | — | 91.3 | 25.1 | 0.0 ms (CPU) |
| **`lynxhorizon-1 lite`** | **4,027.7** | **5.74** | **93.1** | **23.8** | **50.4 ms (CPU)** |
| `lynxhorizon-1 flash` (RWKV-7 0.4B) | 4,512.7 | 8.15 | 107.9 | 25.0 | 1,231.6 ms (CUDA) |
| `lynxhorizon-1 pro` (RWKV-7 1.5B, ep2) | 4,072.6 | 6.57 | 96.7 | 27.4 | 1,263.0 ms (CUDA) |

#### 100-row stratified slice vs. frontier CLIs

| Model | Token MAE | ETA MAE (s) | ETA Median (s) | FLOPs / query | Harness |
|---|---:|---:|---:|---|---|
| **`lynxhorizon-1 lite`** | 3,699 | 97.4 | 23.0 | **1.0e10** | local (CPU) |
| `lynxhorizon-1 flash` | 4,220 | 105.0 | 20.2 | 2.7e11 | local (GPU) |
| `lynxhorizon-1 pro` (ep1) | 3,461 | 97.5 | **19.8** | 1.0e12 | local (GPU) |
| `claude-sonnet-5.5` | 3,407 | **94.5** | 22.7 | 2.3e13–7.8e13 | Claude Code |
| `deepseek-v4.1-flash` | **3,370** | 97.4 | 27.1 | 1.4e13 | opencode (headless) |
| `kimi-k3.1-pro` | 3,440 | 99.6 | 27.3 | 2.9e14 | opencode (headless) |
| `gpt-6-luna` | 3,842 | 100.2 | 25.8 | 8.3e12–3.1e13 | opencode (headless) |

**Key findings & caveats from `agent-eta`:**
- **Measured negative result for larger models:** `lynxhorizon-1 lite` (~1e10 FLOPs on CPU) beats both larger RWKV-7 fine-tunes on the full held-out split and lands within noise of frontier CLIs (94–100s mean ETA error on the 100-row slice) at 1,000×–30,000× less compute.
- **`pro` shines on early turns:** `lynxhorizon-1 pro` has the best early-stage token MAE (6,454 vs. 6,999.9 for `lite`), and `rwkv-1.5b-ep1.pth` scored 19.8s median on the 100-row slice.
- **Honest limitations:** ~88% of training and ~77% of test examples come from the author's private sessions (weights-only release; headline numbers reflect personalization to those traces). Offline ETA error uses static speed priors, and 20/80 quantile bands cover 44% of ETA / 55% of token outcomes vs. a 60% target.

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
lynxpace setup [lite|flash|pro|all] [--hf-repo <repo>] [--file <filename>] [--weights <path>]
lynxpace models [list | install <tier|all> | use <tier> | remove <tier>]

Options:
  --demo                     Replay live simulated sessions across all 5 AI tools (no download)
  -p, --port <n>             Port for the local web dashboard (default: 4310)
  --open                     Automatically open the web dashboard in your browser
  --mute                     Mute completion and waiting chimes
  --no-hud                   Disable the interactive TUI and only serve the web dashboard
  --eta-mode <mode>          auto, lite (recommended), flash (rwkv-0.4b), pro (rwkv-1.5b), or mock
  --predict-script <path>    Custom path to agent-eta predict.py
```

Environment variables: `LYNXPACE_ETA_MODE`, `LYNXPACE_PREDICT_SCRIPT`, `LYNXPACE_PYTHON`, `LYNXPACE_HF_REPO` (defaults to `notnotnotnoone/lynxhorizon-1`), `LYNXPACE_HOME`.

---

## Privacy & Development

- **100% local:** Zero external API calls, zero telemetry, zero accounts.
- **Node 22+ & Python 3.10–3.13 (3.13 or below):** Uses built-in `node:sqlite`, `node:test`, `esbuild-wasm`, and `onnxruntime`/`fastembed` (Python 3.14+ is not supported).

```bash
npm install
npm run typecheck
npm test
npm run build
node dist/cli.js --demo
```

Built to pair with [**notnotnotnoone/agent-eta**](https://github.com/notnotnotnoone/agent-eta) and [**`notnotnotnoone/lynxhorizon-1`**](https://huggingface.co/notnotnotnoone/lynxhorizon-1). Licensed under [MIT](LICENSE).
