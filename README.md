<div align="center">

<img src="assets/logo-tui.svg" alt="Lynxpace logo" width="128" height="128" />

# Lynxpace

**Your coding agent has said `Working…` for four minutes. How much longer?**

A 100% local terminal HUD & live ETA tracker for AI coding agents — reads the session logs your agents already write and predicts remaining tokens, tool steps, seconds, and cost in real time.

[![CI](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml/badge.svg)](https://github.com/Zefa77/lynxpace/actions/workflows/ci.yml)
[![Node 22+](https://img.shields.io/badge/node-22%2B-339933?logo=nodedotjs&logoColor=white)](package.json)
[![Python 3.10–3.13](https://img.shields.io/badge/python-3.10%E2%80%933.13-3776AB?logo=python&logoColor=white)](#quickstart)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/website-zefa77.github.io%2Flynxpace-0f172a?logo=githubpages&logoColor=white)](https://zefa77.github.io/lynxpace/)

[Quickstart](#quickstart) · [How it works](#how-it-works) · [Terminal UI](#terminal-ui) · [Models & Benchmarks](#models--benchmarks) · [Supported Agents](#supported-agents) · [Reference](#reference)

</div>

```bash
npx lynxpace --demo
```

```text
  ◆ LYNXPACE  ● LIVE   [1] Live  [2] History  [3] Models           ALL DONE BY 9:14 PM  ·  2 running
  ──────────────────────────────────────────────────────────────────────────────────────────────────
  ▸ Antigravity · gemini-4-neon-medium · ai-eta                      ETA 2m 45s  [2m–4m]  +24s
    ████████████████████████░░░░░░░░░░░░  62%  ·  editing renderer.ts
    3.2k tok · 6 steps left · $0.08 · 48 tok/s

    Codex CLI · gpt-6 · api-gateway                                  ETA 55s  [30s–1m 30s]
    ██████████████████████████████████░░  96%  ·  verifying test suite
    900 tok · 2 steps left · $0.03 · 51 tok/s
  ──────────────────────────────────────────────────────────────────────────────────────────────────
  [↑↓ Select] [Enter Inspect] [Tab View] [O Web] [M Mute] [Q Quit]             http://localhost:4310
```

- **Read-only on your logs.** Watches local JSONL transcripts without locking, patching, or modifying a single file.
- **Work first, seconds second.** Powered by [`agent-eta`](https://github.com/notnotnotnoone/agent-eta) and [`lynxhorizon-1`](https://huggingface.co/notnotnotnoone/lynxhorizon-1) — predicts remaining tokens and tool steps, then divides by your session's live speed.
- **Honest uncertainty.** Shows `[low–high]` bands and scope-spike deltas (`+24s` / `-18s`) when an agent hits a test failure or expands scope.
- **100% local.** Zero API keys, zero cloud calls, zero accounts, zero telemetry.
- **Part of a two-tool local agent suite.** [**Foxback**](https://github.com/Zefa77/foxback) catches meltdowns (retry loops, thinking spirals, risky edits); **Lynxpace** predicts finish time. Both read the same 5 agent logs read-only with zero hooks.

---

## Quickstart

> [!IMPORTANT]
> **Requirements:** **Node.js 22+** and **Python 3.10–3.13 (`<= 3.13`, 3.13 recommended)**.
> Python 3.14+ is **not** supported yet because `onnxruntime` (used by `fastembed`) doesn't publish wheels for it. If you have multiple Python versions installed, Lynxpace automatically picks `3.13` → `3.10`.

**Try it in 5 seconds** (demo mode — zero Python or model downloads, simulates all 5 agents):

```bash
npx lynxpace --demo
```

**Watch your real local sessions** (prompts on first run to pick 1 of the 3 `lynxhorizon-1` models, or install all 3):

```bash
npx lynxpace
```

**Or pick and install your model upfront:**

```bash
npx lynxpace setup                  # interactive picker (lite / flash / pro / all)
npx lynxpace models install lite    # ~4 MB CPU model (recommended)
```

**Install globally (optional):**

```bash
npm i -g lynxpace
```

Need Python 3.13 first?
- **Windows:** `winget install Python.Python.3.13` (then open a new terminal)
- **macOS:** `brew install python@3.13`

---

## How it works

The model never guesses wall-clock seconds directly. It predicts **remaining work**, and Lynxpace converts that to time using the live speed measured from your running session:

```text
ETA = (remaining_tokens / live_tok_per_s) + (remaining_steps × live_tool_s)
```

```text
  Antigravity / Codex / Claude Code / Gemini CLI / Cursor
                         │  (read-only JSONL tail)
                         ▼
               ~/.lynxpace/agent-eta
           compress trace → lynxhorizon-1
           (remaining tokens + steps + 20/80 band)
                         │
          ┌──────────────┴──────────────┐
          ▼                             ▼
    Terminal HUD                 Local Web Dashboard
    Live / History / Models      http://localhost:4310
          └──────────────┬──────────────┘
                         ▼
               ~/.lynxpace/history.db  (SQLite)
```

1. **Tail** active agent logs read-only and backfill up to 50 recent sessions per tool into `~/.lynxpace/history.db`.
2. **Predict** remaining tokens (with a 20th/80th percentile band), remaining steps, cost, and agent status (`editing`, `fixing errors`, `verifying`, `wrapping_up`).
3. **Track** live countdowns at 1 Hz, pause timers automatically when an agent is waiting on you, and chime when a long run finishes.

---

## Terminal UI

Runs in your terminal's alternate screen buffer (leaving your scrollback untouched when you quit) with three live views:

- **`[1] Live`** — Active sessions, combined `ALL DONE BY` clock when 2+ agents run together, `[low–high]` bands, scope-spike deltas, and an expandable **Session Inspector** (`Enter`).
- **`[2] History`** — Completed runs from `~/.lynxpace/history.db` with durations, ETA accuracy badges, and per-run phase breakdowns (`thinking`, `reading`, `coding`, `commands`).
- **`[3] Models`** — Side-by-side benchmarks and one-key download/hot-swap between `lite`, `flash`, and `pro` without leaving the terminal.

| Key | Action |
|---|---|
| `1` / `2` / `3` or `Tab` / `←` `→` | Switch between **Live**, **History**, and **Models** |
| `↑` / `↓` or `j` / `k` | Move selection |
| `Enter` / `Space` | Inspect session (Live) or install/activate model (Models) |
| `D` | Download selected model (Models tab) |
| `O` | Open the local web dashboard in your browser |
| `M` | Mute / unmute completion & waiting chimes |
| `Esc` | Close inspector or return to Live |
| `Q` / `Ctrl+C` | Quit cleanly |

---

## Models & Benchmarks

Lynxpace ships with full support for [**`notnotnotnoone/lynxhorizon-1`**](https://huggingface.co/notnotnotnoone/lynxhorizon-1) via [**`notnotnotnoone/agent-eta`**](https://github.com/notnotnotnoone/agent-eta). Picking a single model downloads **only** that checkpoint:

| Tier | Architecture | Download | Hardware | Verdict |
|---|---|---|---|---|
| **`lite`** | `bge-small-en-v1.5` + dual-head XGBoost (20/80 quantile) | **~4 MB** (+ ~130 MB embedder on 1st run) | CPU (~50 ms) | **Recommended** — lowest overall error, zero GPU |
| `flash` | RWKV-7 0.4B LoRA (`rwkv7-g1d-0.4b`) | **~0.9 GB** (`rwkv-0.4b.pth`) | GPU (`torch` + `rwkv`) | Optional — heavier GPU cost, higher error than Lite |
| `pro` | RWKV-7 1.5B LoRA (`rwkv7-g1n-1.5b`) | **~3.1 GB** (`rwkv-1.5b.pth`) | GPU (~100× compute) | Optional — best on `early` turns, higher overall error |

### What the benchmarks actually found

Remaining work in an agent turn is noisy, and throwing 100× more compute at it didn't beat the small CPU model:

- **Full held-out split** (5,104 examples across 111 sessions — from [`agent-eta`](https://github.com/notnotnotnoone/agent-eta#results)):

| Model | Token MAE | Step MAE | ETA MAE (s) | ETA Median (s) | Latency |
|---|---:|---:|---:|---:|---:|
| Always typical median | 4,379.4 | 6.57 | 102.0 | 27.3 | 0.0 ms (CPU) |
| Stats only (XGBoost) | 4,056.3 | 5.86 | 93.7 | 24.8 | 0.0 ms (CPU) |
| Direct-seconds ablation | — | — | 91.3 | 25.1 | 0.0 ms (CPU) |
| **`lynxhorizon-1 lite`** | **4,027.7** | **5.74** | **93.1** | **23.8** | **50.4 ms (CPU)** |
| `lynxhorizon-1 flash` (0.4B) | 4,512.7 | 8.15 | 107.9 | 25.0 | 1,231.6 ms (CUDA) |
| `lynxhorizon-1 pro` (1.5B, ep2) | 4,072.6 | 6.57 | 96.7 | 27.4 | 1,263.0 ms (CUDA) |

- **100-row stratified slice vs. frontier CLIs** ([`docs/whitepaper.md` §7.2](https://github.com/notnotnotnoone/agent-eta/blob/main/docs/whitepaper.md)):

| Model | Token MAE | ETA MAE (s) | ETA Median (s) | FLOPs / query | Harness |
|---|---:|---:|---:|---|---|
| **`lynxhorizon-1 lite`** | 3,699 | 97.4 | 23.0 | **1.0e10** | local (CPU) |
| `lynxhorizon-1 flash` | 4,220 | 105.0 | 20.2 | 2.7e11 | local (GPU) |
| `lynxhorizon-1 pro` (ep1) | 3,461 | 97.5 | **19.8** | 1.0e12 | local (GPU) |
| `claude-sonnet-5.5` | 3,407 | **94.5** | 22.7 | 2.3e13–7.8e13 | Claude Code |
| `deepseek-v4.1-flash` | **3,370** | 97.4 | 27.1 | 1.4e13 | opencode |
| `kimi-k3.1-pro` | 3,440 | 99.6 | 27.3 | 2.9e14 | opencode |
| `gpt-6-luna` | 3,842 | 100.2 | 25.8 | 8.3e12–3.1e13 | opencode |

**Honest caveats:**
- On the 100-row slice, `lite` lands within noise of frontier CLIs (94–100s mean ETA error) at 1,000×–30,000× less compute.
- `pro` is stronger on `early`-stage turns (6,454 vs. 6,999.9 token MAE for `lite`), and `rwkv-1.5b-ep1.pth` hit 19.8s median on the 100-row slice.
- ~88% of training and ~77% of test examples in `agent-eta` came from the model author's own sessions, offline ETA uses static speed priors, and the 20/80 quantile bands cover 44% of ETA / 55% of token outcomes (vs. a 60% target).

---

## Supported Agents

| Agent | Local Log Path (read-only) |
|---|---|
| **Antigravity** | `~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl` |
| **Codex CLI** | `~/.codex/sessions/**/*.jsonl` |
| **Claude Code** | `~/.claude/projects/**/*.jsonl` |
| **Gemini CLI** | `~/.gemini/tmp/**/chats/*.jsonl` |
| **Cursor** | `~/.cursor/projects/**/agent-transcripts/**/*.jsonl` |

---

## Reference

```bash
lynxpace                                   # launch live TUI + local web dashboard
lynxpace --demo                            # simulated live sessions across all 5 tools
lynxpace --open                            # also open web dashboard in your browser
lynxpace --no-hud -p 4310                  # web dashboard only on port 4310

lynxpace setup                             # interactive model picker (1 of 3, or all 3)
lynxpace models                            # status + full benchmarks
lynxpace models install lite               # CPU (~4 MB, recommended)
lynxpace models install flash              # GPU (~0.9 GB, rwkv-0.4b.pth)
lynxpace models install pro                # GPU (~3.1 GB, rwkv-1.5b.pth)
lynxpace models install pro --file rwkv-1.5b-ep1.pth
lynxpace models install all                # all 3 models (~4.0 GB total)
lynxpace models use lite                   # switch active model (lite | flash | pro)
lynxpace models remove pro                 # delete .pth file to reclaim ~3.1 GB
```

**Environment variables:** `LYNXPACE_ETA_MODE`, `LYNXPACE_PREDICT_SCRIPT`, `LYNXPACE_PYTHON` (override Python 3.10–3.13 path), `LYNXPACE_HF_REPO` (default: `notnotnotnoone/lynxhorizon-1`), `LYNXPACE_HOME` (default: `~/.lynxpace`).

---

## Development

Uses Node.js 22+ built-ins (`node:sqlite`, `node:test`) and `esbuild-wasm`.

```bash
npm install
npm run typecheck
npm test
npm run build
node dist/cli.js --demo
```

---

## License & Credits

MIT — see [LICENSE](LICENSE). Built on [**notnotnotnoone/agent-eta**](https://github.com/notnotnotnoone/agent-eta) and [**`notnotnotnoone/lynxhorizon-1`**](https://huggingface.co/notnotnotnoone/lynxhorizon-1).
