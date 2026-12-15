# Design System — `Lynxpace`

**Surface Mode:** `Operate` (live developer telemetry dashboard)
**Physical Use Scene:** Developer coding workstation or side-by-side monitor in a dark-mode IDE environment; must remain scannable in under two seconds at both full desktop width and narrow half-screen windows.

## Color Tokens

| Token | Value | Role |
|---|---|---|
| `--bg-ground` | `#09080a` | Primary obsidian canvas |
| `--bg-surface` | `#110e11` | Primary panel & session card surface |
| `--bg-elevated` | `#181317` | Interactive controls, inputs, table headers |
| `--bg-hover` | `#211a20` | Hover state for interactive controls |
| `--border-subtle` | `rgba(255, 224, 228, 0.08)` | Default 1px structural hairline |
| `--border-strong` | `rgba(255, 224, 228, 0.16)` | Focused/active borders |
| `--text-primary` | `#f5eff0` | Primary foreground (contrast > 15:1 on ground) |
| `--text-secondary` | `#a8999d` | Warm rose-tinted neutral secondary text (contrast > 6.4:1) |
| `--text-muted` | `#77686c` | Metadata, table captions, inactive labels |
| `--crimson-deep` | `#7f1424` | Segmented bar base fill |
| `--crimson-core` | `#c81e38` | Primary dark-red accent, active segment mid-fill |
| `--crimson-bright` | `#f03854` | Active segment tip, live indicator, focus ring |
| `--crimson-soft` | `rgba(200, 30, 56, 0.14)` | Subtle crimson status pill & active tab fill |
| `--status-waiting` | `#e8a838` | Paused `waiting_for_user` indicator |
| `--status-done` | `#3ec98c` | Completed run indicator |

### Phase Breakdown Palette
- **Thinking:** `#8c5299` (plum-violet)
- **Reading:** `#4a7c9b` (steel-blue)
- **Coding:** `#e12d44` (signal crimson)
- **Commands:** `#d98245` (warm ember)

## Typography
- **UI Sans:** `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`
- **Data / Timers / Models:** `JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` with `font-variant-numeric: tabular-nums`
- **Scale:** Tight Operate-mode fixed `rem` scale (`0.75rem`, `0.8125rem`, `0.875rem`, `1rem`, `1.25rem`, `1.5rem`), tracking floor `-0.025em`. No fluid display headings, no kickers/eyebrows above headings.

## Signature Component: Smooth Glowing Dark-Red Segmented Progress Bar
- 20 rounded pill segments (`border-radius: 999px`) separated by crisp `3px` gaps inside a recessed obsidian track (`#0c0a0d`).
- Filled segments step smoothly from `--crimson-deep` -> `--crimson-core` -> `--crimson-bright` at the active leading segment, with a subtle localized bloom on the active tip only (never boxy/pixelated).
- Transitions use `180ms cubic-bezier(0.22, 1, 0.36, 1)` and respect `prefers-reduced-motion: reduce`.

## Layout & Elevation Rules
- Declare elevation once via crisp `1px` borders (`--border-subtle`) and subtle tonal surface stepping — no nested cards, no one-sided colored accent bars, no gradient text.
- Card radii `14px`, interactive controls `10px`, filter pills `999px`.
- Top-to-bottom session card hierarchy:
  1. Official Tool SVG logo + Tool name + Chat name + Model badge + Status pill
  2. Current task being executed + `% done` (tabular-nums)
  3. Smooth glowing dark-red segmented progress bar
  4. Honest ETA range + wall-clock finish time + elapsed active time + confidence
