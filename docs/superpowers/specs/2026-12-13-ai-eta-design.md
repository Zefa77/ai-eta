# AI ETA Tracker (Working Name: `ai-eta`) — Design Document

**Date:** 2026-12-13
**Project Location:** `C:\Users\gretz\projects\ai-eta` *(renameable once final name is picked)*
**Status:** Ready for user approval

---

## 1. Intent & Why

Developers running long AI coding tasks (5–30+ minutes) across modern coding agents have no reliable way to know **how long until the task is done**, what exact step it is currently executing, or **how fast each AI tool/model actually performs** on their codebase.

This tool is the **flight tracker & ETA speedometer for AI coding agents**—100% local, zero API keys, zero cloud telemetry. It is intentionally distinct from **Foxback** (the author's safety/meltdown smoke detector): Foxback catches when an AI goes wrong, whereas this tool tracks **time, progress, finish estimates, and speed** across your AI coding sessions.

**Target audience:** Developers running longer AI coding tasks across terminal and IDE agents.
**Success bar:** A clean, complete v1 that delivers real daily utility, demos in 5 seconds via `--demo`, and earns **10+ GitHub stars**.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals (All Included in v1)
* **One-command launch (`npx <name>`):** Starts watching all 5 AI tools automatically, renders a clean live terminal HUD, and serves a local web dashboard (`http://localhost:<port>`).
* **Support the "Big 5" AI coding tools** via a pluggable adapter architecture watching read-only local session logs:
  1. **Antigravity:** `~/.gemini/antigravity/brain/**/.system_generated/logs/transcript.jsonl`
  2. **Codex CLI:** `~/.codex/sessions/**/*.jsonl`
  3. **Claude Code:** `~/.claude/projects/**/*.jsonl`
  4. **Gemini CLI:** `~/.gemini/tmp/**/chats/*.jsonl`
  5. **Cursor:** `~/.cursor/projects/**/agent-transcripts/**/*.jsonl`
* **100% Local & Zero API Keys:** All estimation, history calibration, and analytics run locally with zero external API calls, zero accounts, and zero extra token costs.
* **Clean, Smooth Dark-Red & Black Design (NOT blocky/pixelated):**
  * Sleek, high-legibility dark obsidian & crimson aesthetic (Linear/Vercel polish).
  * **Smooth glowing dark-red segmented progress bar** (inspired by Minecraft's XP bar, rendered cleanly and smoothly).
  * **Proper official logos** for Antigravity, Codex, Claude Code, Gemini CLI, and Cursor.
  * **Clear top-to-bottom hierarchy:** Client logo + client name + chat name + model at the top → current task being executed + `% done` → smooth glowing dark-red bar → time estimate & elapsed time.
* **v1 Feature Bucket 1 — Live Progress & ETA:**
  * Adaptive ETA range + **wall-clock finish time** (`Est. 4–6 min left • Done around 8:42 PM • Elapsed 7m 14s`).
  * **Multi-Session "All Done By" Header:** When 2+ AIs are running concurrently, displays a combined finish-time header at the top.
  * **Gentle Completion / Waiting Chime:** Optional subtle notification/sound *only* when a task finishes or pauses waiting for user input (mutable).
* **v1 Feature Bucket 2 — Upfront Estimate & Auto-Calibration:**
  * **Instant History Backfill:** On first launch, scans recent local logs (up to the last 50 sessions per detected tool) so baselines, history, and leaderboards work immediately.
  * **Pre-Run "How Long Will This Take?" Calculator (Web Dashboard):** Pick a tool + model + repo + task size (`Quick <2m`, `Medium 2–10m`, `Long 10m+`) before starting to see your historical time range.
  * **ETA Accuracy Tracker:** Scores every completed run's prediction against actual duration (`92% accurate this week`) and calibrates future estimates automatically.
* **v1 Feature Bucket 3 — Speed & Time Analytics (Web Dashboard):**
  * **Where the Minutes Went:** Per-run horizontal phase breakdown (`Thinking • Reading • Coding • Commands`).
  * **Tool × Model Speed Leaderboard:** Side-by-side comparison across all 5 tools and models by median duration, pace (sec/tool-call), and ETA accuracy, filterable by task-size bucket (`Quick / Medium / Long`).
  * **AI XP Level & Shareable Dark-Red Stats Card:** Earn XP from completed AI task time, track your Level & total AI hours, and export a clean dark-red & black PNG stats card ready to share on GitHub/X/Reddit.
* **Built-In `--demo` Replay Mode:** Replays realistic multi-tool sessions across all 5 tools in real time so any GitHub visitor can preview both the terminal HUD and web dashboard immediately without owning all 5 AIs.

### Non-Goals (Explicitly Excluded — Owned by Foxback or Out of Scope)
* **No Foxback overlap:** No retry-loop detection, no thinking-spiral detection, no risky-shortcut alerts, no token/cost spike alarms, no mass-deletion warnings, no meltdown pop-ups, and no rescue/handoff prompts.
* No cloud sync, user accounts, or external LLM API keys.
* No native Electron/Tauri desktop wrapper in v1 (can wrap the web dashboard later if desired).
* Strictly read-only on all AI tool log directories.

### Anti-Goals
* **Fake precision:** Never display a rigid countdown that freezes at `00:00`. Always show an honest range + wall-clock finish estimate + confidence level.
* **Blocky/cluttered UI:** Keep both the terminal HUD and web dashboard smooth, clean, airy, and immediately scannable.
* **Fragile Windows rendering:** Must look crisp and flicker-free on Windows PowerShell 5.1+ as well as macOS/Linux terminals.

---

## 3. Constraints
* **Cross-platform:** Windows (primary dev environment: PowerShell 5.1 + Node.js v24), macOS, and Linux.
* **Local testing reality:** Antigravity and Codex are installed locally for live testing; Claude Code, Gemini CLI, and Cursor adapters will be verified with realistic fixture logs, automated tests, and `--demo` replay mode.
* **Read-only safety:** Never lock or modify any AI tool's active `.jsonl` transcript files.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs |
|---|---|---|
| **A. All-in-One Node.js / TypeScript CLI + Web Dashboard *(Picked)*** | Single TypeScript package (`npx <name>`) with 5 log adapters, local SQLite history DB, clean ANSI terminal HUD, and a smooth dark-red & black web dashboard over WebSockets. | Best 1-command GitHub DX, single language, cross-platform, easy to extend with more adapters or frontends later. |
| **B. Node.js Watcher + Web Dashboard Only** | Same backend and web dashboard, minimal 1-line terminal output. | Faster to build, but lacks the live terminal view the user wants. |
| **C. Python CLI + Separate JS Frontend** | Python backend/TUI + separate JavaScript web UI. | Two languages to maintain and harder for GitHub users to launch in one command. |

**Decision:** **Approach A** (picked by user).

---

## 5. Core Architecture & Behavioral Calls

### Architecture
```text
[5 Local AI Tool Logs] (or [--demo] Replay Fixtures)
           │
           ▼
 ┌──────────────────────┐
 │  5 Pluggable Adapters│  Normalize to: turn_started | phase_activity |
 │  (Read-Only JSONL)   │  step_progress | waiting_for_user | turn_finished
 └──────────┬───────────┘
            │
            ▼
 ┌──────────────────────┐      ┌───────────────────────┐
 │  Estimation Engine   │◄────►│  Local SQLite Store   │ (node:sqlite)
 │  - Upfront range     │      │  Per tool/model/repo  │
 │  - Live smoothing    │      │  phase splits & XP    │
 │  - Wall-clock ETA    │      └───────────────────────┘
 │  - Accuracy scoring  │
 └────┬────────────┬────┘
      │            │
      ▼            ▼
┌────────────┐  ┌────────────────────────────────────────────┐
│ Terminal   │  │ Local HTTP + WebSocket Server              │
│ HUD (ANSI) │  │  -> Smooth Dark-Red & Black Web Dashboard  │
│            │  │     - Active Session Cards (Smooth XP Bar) │
└────────────┘  │     - Combined "All Done By" Header        │
                │     - Pre-Run Estimate Calculator          │
                │     - Phase Breakdown ("Where Time Went")  │
                │     - Tool × Model Speed Leaderboard       │
                │     - XP Level & PNG Stats Card Export     │
                └────────────────────────────────────────────┘
```

### Behavioral Decisions (Confirmed / Confirmable)
* **Run Boundary:** One `0% → 100%` progress bar = **one user prompt / agent turn** (prompt sent → agent finishes). Idle time between prompts is excluded; `waiting_for_user` pauses the active timer.
* **Overrun Behavior:** The progress bar is **monotonic** (never jumps backwards). If a turn exceeds its estimate, the bar smoothly eases toward **95–98%** and the label updates to `Overrunning (+Xm)` until completion hits `100%`.
* **Partial-Signal Fallback:** If an adapter cannot extract a model name or explicit step checklist, the UI degrades cleanly (`Unknown model`, phase + tool-call pace estimation) without hiding the session.
* **CLI Commands:**
  * `<name>` / `<name> watch` — Starts watching all 5 tools, shows the live terminal HUD, and starts the web dashboard (`--open` to auto-open browser, `--port <n>` for custom port).
  * `<name> --demo` — Runs the live 5-tool replay simulation in both terminal and web dashboard.

---

## 6. Left to the Builder
* Exact frontend build tooling (React + Vite + Tailwind) compiled into static assets bundled with the Node CLI so `npx` requires zero build step for users.
* Exact SQLite schema (`node:sqlite` on Node 22+ with clean JSON fallback) and file-watcher implementation (`chokidar`).
* Exact smoothing formula, phase-classification keyword rules, and task-size bucketing thresholds.
* Exact WebSocket message schema and canvas/SVG-to-PNG implementation for the shareable stats card.
* Official SVG logo assets for Antigravity, Codex, Claude Code, Gemini CLI, and Cursor.
