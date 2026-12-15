# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Node.js / TypeScript all-in-one CLI (`npx lynxpace`) with `node:sqlite` (plus JSON fallback), `chokidar` read-only log watchers, ANSI terminal HUD, and a local HTTP + WebSocket server serving a compiled React + Vite + Tailwind web dashboard.

## Users
Developers running long AI coding tasks (5–30+ minutes) across modern terminal and IDE coding agents who want to know how long a run will take, what step is currently executing, and how fast each AI tool and model performs on their own codebase.

## Product Purpose
`Lynxpace` is a 100% local, zero-API-key flight tracker and ETA speedometer for AI coding agents. Launched with one command in the terminal (`npx lynxpace`), it renders a live ANSI terminal HUD and serves a local web dashboard (`http://localhost:<port>`) tracking live progress, honest adaptive ETA ranges, wall-clock finish times, historical calibration, phase breakdowns, tool-by-model speed leaderboards, and AI XP stats. Success for v1 means clean daily utility, an instant 5-second `--demo` experience, and 10+ GitHub stars.

## Positioning
Strictly local, read-only, zero-API-key multi-agent time and speed tracking across the "Big 5" coding agents (Antigravity, Codex CLI, Claude Code, Gemini CLI, Cursor) with honest range-based ETAs and wall-clock finish times instead of fake countdowns. Intentionally distinct from Foxback (safety/meltdown detection): `Lynxpace` focuses exclusively on time, progress, finish estimates, and speed analytics with zero safety/meltdown alarms.

## Operating Context
- Launched directly from the developer's terminal (Windows PowerShell 5.1+ / Node.js v24 as primary dev environment, plus macOS and Linux).
- Terminal HUD stays visible in the terminal; web dashboard opens optionally (`--open` or via `http://localhost:<port>`) for richer live tracking, pre-run estimation, and analytics.
- Watches read-only local `.jsonl` session transcripts for Antigravity, Codex CLI, Claude Code, Gemini CLI, and Cursor, with instant backfill of up to the last 50 sessions per detected tool on first launch.
- Includes `--demo` replay mode simulating all 5 tools live so visitors can preview both the terminal HUD and web dashboard without installing all 5 agents.

## Capabilities and Constraints
- **Run boundary:** One `0% -> 100%` progress bar represents one user prompt / agent turn; idle time between prompts is excluded and `waiting_for_user` pauses the active timer.
- **Monotonic progress & honest overrun:** Progress never jumps backwards; overrunning turns ease toward 95–98% with an `Overrunning (+Xm)` status until completion hits 100%.
- **Partial-signal fallback:** Missing model names or step checklists degrade cleanly (`Unknown model`, phase + tool-call pace estimation) without hiding the session.
- **Live features:** Adaptive ETA range + wall-clock finish time, multi-session "All Done By" combined header when 2+ AIs run concurrently, and optional mutable gentle chime on completion or `waiting_for_user`.
- **Calibration & analytics:** Pre-run "How Long Will This Take?" calculator (`Quick <2m`, `Medium 2–10m`, `Long 10m+`), ETA accuracy scoring, per-run horizontal phase breakdown (`Thinking • Reading • Coding • Commands`), Tool × Model speed leaderboard, and AI XP level with shareable PNG stats card export.
- **Hard constraints:** 100% local (no cloud sync, no user accounts, no external LLM API keys); strictly read-only on AI log directories; no Foxback safety/meltdown features; no Electron/Tauri wrapper in v1; crisp, flicker-free rendering on Windows PowerShell 5.1+.
- **Brand & CLI name:** `Lynxpace` (`npx lynxpace`, with `ai-eta` kept as a backwards-compatible bin alias).

## Brand Commitments
- **Name & mascot:** `Lynxpace` — flat-vector silver-taupe lynx mascot (`assets/logo-transparent.png`, `assets/logo-dark.png`) with black eye visor and `>>` forward speed chevrons, designed as a sibling brand to Foxback.
- **Binding aesthetic constraints from design spec:** Clean, smooth dark-red and black visual identity (explicitly NOT blocky or pixelated), featuring a smooth glowing dark-red segmented progress bar (inspired by Minecraft's XP bar rendered cleanly), clear top-to-bottom session card hierarchy (client logo + client name + chat name + model -> current task + `% done` -> glowing dark-red bar -> time estimate & elapsed time), and proper official logos for Antigravity, Codex, Claude Code, Gemini CLI, and Cursor.

## Evidence on Hand
- Design specification: `docs/superpowers/specs/2026-12-13-ai-eta-design.md`
- Live local transcripts available on the dev machine for **Antigravity** and **Codex CLI**.
- **Claude Code**, **Gemini CLI**, and **Cursor** are not installed locally on this machine; their adapters must be verified via realistic fixture logs, automated tests, and `--demo` replay mode (do not fabricate live local benchmarks for them).

## Product Principles
1. **Honesty over fake precision:** Show adaptive ETA ranges, wall-clock finish times, and confidence rather than brittle countdowns that stall at `00:00`.
2. **Zero-friction local utility:** One command in the terminal works immediately out of the box with history backfill, zero API keys, and strictly read-only log access.
3. **Glanceable clarity:** Both the terminal HUD and web dashboard should answer "what is running, what step is it on, and when will it finish?" in under two seconds.
4. **Clean separation of concerns:** Own time, progress, and speed analytics; never bleed into Foxback's meltdown or safety-alert territory.
