# Design System — `Lynxpace`

**Surface Mode:** `Operate` (live developer telemetry dashboard)
**Physical Use Scene:** Developer coding workstation or side-by-side monitor in a dark-mode IDE environment; must remain scannable in under two seconds at both full desktop width and narrow half-screen windows.

## Color Tokens (Arctic Ice & Midnight Obsidian)

| Token | Value | Role |
|---|---|---|
| `--bg-ground` | `#05070b` | Primary midnight obsidian canvas |
| `--bg-surface` | `rgba(11, 15, 23, 0.78)` | Translucent glass panel & session card surface |
| `--bg-elevated` | `rgba(17, 23, 35, 0.88)` | Interactive controls, inputs, recessed logo badges |
| `--bg-hover` | `rgba(24, 34, 52, 0.94)` | Hover state for interactive controls |
| `--border-subtle` | `rgba(186, 220, 255, 0.10)` | Default 1px ice-tinted hairline |
| `--border-strong` | `rgba(125, 211, 252, 0.24)` | Focused/active borders |
| `--text-primary` | `#f3f7fc` | Primary foreground (contrast > 15:1 on ground) |
| `--text-secondary` | `#98a9be` | Cool slate-silver secondary text (contrast > 6.5:1) |
| `--text-muted` | `#64748b` | Metadata, table captions, inactive labels |
| `--ice-deep` | `#0c4a6e` | Segmented bar base fill |
| `--accent-solid` | `#0ea5e9` | Active segment mid-fill |
| `--accent` | `#38bdf8` | Primary Arctic Ice accent, live indicator, focus ring |
| `--accent-bright` | `#7dd3fc` | Active segment tip, wordmark accent, model tags |
| `--accent-soft` | `rgba(56, 189, 248, 0.13)` | Subtle cyan status pill & active tab fill |
| `--status-waiting` | `#f59e0b` | Paused `waiting_for_user` indicator |
| `--status-done` | `#34d399` | Completed run indicator |
| `--status-overrun` | `#f43f5e` | Overrunning task indicator |

### Phase Breakdown Palette
- **Thinking:** `#a78bfa` (violet)
- **Reading:** `#38bdf8` (ice cyan)
- **Coding:** `#2dd4bf` (teal)
- **Commands:** `#fb923c` (warm amber)

## Typography
- **Display / Wordmark / Timers:** `Space Grotesk, Inter, -apple-system, BlinkMacSystemFont, sans-serif`
- **UI Sans:** `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`
- **Data / Models / Percentages:** `JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` with `font-variant-numeric: tabular-nums`
- **Scale:** Tight Operate-mode fixed `rem` scale (`0.75rem`, `0.8125rem`, `0.875rem`, `1rem`, `1.2rem`, `1.65rem`), tracking floor `-0.03em`.

## Signature Ambient Backdrop (Foxback-Inspired Watermark Logo)
- Fixed, non-interactive `.backdrop-stage` centered behind the dashboard shell.
- Soft radial Arctic Ice atmospheric glow (`rgba(56, 189, 248, 0.13)`) framing a large, low-opacity (`0.085`) Lynxpace lynx mascot watermark (`/logo-transparent.png`) with radial edge-masking so it melts seamlessly into the `#05070b` canvas while softly illuminating through the translucent obsidian cards (`backdrop-filter: blur(14px)`).

## Signature Component: Smooth Glowing Arctic Ice Segmented Progress Bar
- 20 rounded pill segments (`border-radius: 999px`) separated by crisp `4px` gaps inside a recessed obsidian track (`rgba(5, 7, 11, 0.85)`).
- Filled segments step smoothly from `--ice-deep` -> `--accent-solid` -> `--accent-bright` at the active leading segment, with a subtle localized bloom on the active tip only (never boxy/pixelated).
- Transitions use `220ms cubic-bezier(0.22, 1, 0.36, 1)` and respect `prefers-reduced-motion: reduce`.

## Layout & Elevation Rules
- Floating glass pill topbar (`border-radius: 999px`) matching the Lynxpace website header.
- Declare elevation once via crisp `1px` borders (`--border-subtle`) and subtle top specular highlights — no nested cards, no one-sided colored accent bars, no gradient text.
- Card radii `16px`, interactive controls `10px`, filter & status pills `999px`.
- Top-to-bottom session card hierarchy:
  1. Official Tool SVG logo + Tool name + Chat name + Model & Repo + Status/Phase pill + `% done`
  2. Smooth glowing Arctic Ice segmented progress bar
  3. Plain-English current task on left + honest ETA range & wall-clock finish time on right
