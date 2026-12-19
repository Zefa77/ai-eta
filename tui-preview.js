/* ==========================================================================
   Lynxpace — True Character-Cell ANSI Terminal UI Engine (Web)
   1:1 browser port of src/tui/renderer.ts + src/tui/hud.ts
   Snow Country row-by-row RGB background gradient, exact cols×rows cell grid,
   Unicode Braille Lynx backdrop compositing, full keyboard + mouse controls.
   ========================================================================== */

(() => {
  const host = document.getElementById('mock-hud-pre');
  if (!host) return;

  const panelEl = document.getElementById('preview-hud-panel');
  const allDoneBadgeEl = document.getElementById('mock-all-done-time');
  const titleEl = document.getElementById('tui-chrome-title');
  const dimsEl = document.getElementById('tui-dimensions');
  const focusPillEl = document.getElementById('tui-focus-pill');

  // ---------------------------------------------------------------------------
  // 1. Exact Snow Country Palette & Braille Backdrop (from src/tui/renderer.ts)
  // ---------------------------------------------------------------------------
  const BG_GRADIENT_STOPS = [
    [89, 96, 104],
    [68, 74, 82],
    [50, 56, 65],
    [37, 42, 50],
    [24, 28, 34],
  ];

  const LYNX_GRADIENT_STOPS = [
    [184, 191, 200],
    [153, 162, 172],
    [120, 128, 138],
    [92, 100, 110],
  ];

  const COLORS = {
    white: 'rgb(246,248,251)',
    secondary: 'rgb(214,218,223)',
    muted: 'rgb(168,176,186)',
    hairline: 'rgb(122,130,140)',
    iceBright: 'rgb(165,230,255)',
    iceCore: 'rgb(96,205,252)',
    rose: 'rgb(251,113,133)',
    roseSoft: 'rgb(253,164,175)',
    amber: 'rgb(251,191,36)',
    emerald: 'rgb(74,222,128)',
    track: 'rgb(96,104,114)',
    watermarkGlow: 'rgb(220,224,230)',
  };

  const ICE_STOPS = [
    'rgb(56,152,212)',
    'rgb(72,176,232)',
    'rgb(96,200,248)',
    'rgb(130,218,252)',
    'rgb(175,234,255)',
    'rgb(214,238,252)',
  ];

  const ROSE_STOPS = [
    'rgb(190,18,60)',
    'rgb(225,29,72)',
    'rgb(244,63,94)',
    'rgb(251,113,133)',
    'rgb(253,164,175)',
    'rgb(254,205,211)',
  ];

  const LYNX_BACKDROP_CHARS = [
    '            ⠦                     ⣰ ',
    '           ⠈⠄⠁                     ⠁',
    '            ⢠⠿⠢⡑⢦⣄           ⢀⣠⡴⡠⣾  ',
    '            ⢸⢀⡿⢿⣧⡙⣿⣦⣤⣤⡤⢤⡀⠤⣤⠤⣺⣿⠋⣴⣯⣿  ',
    '            ⠘⣟⡈⣹⣿⣷⣾⣿⣿⣿⣿⡾⣿⢦⣸⡗⣿⣿⣶⣝⠻⡟  ',
    '             ⠙⠓⠛⠛⠛⠛⠛⠛⠛⠛⠓⠙⠛⠛⠛⠛⠛⠛⠛⠓⠁  ',
    '              ⠲⣄⠲⣄  ⣤⣶⡆⢀⡀     ⡀⣴⣦   ',
    '           ⣼⣆ ⠞⠁⠞⠁  ⠙⠿⣦⡾⠷ ⢀⣀⡀⠾⠶⠿⠋ ⣼⣆',
    '          ⠐⠋⣿⣿⣆⠐⣰⣶⡤⣤⣤⣤⣤⣤⣴⣾⣏⡉⣡⣶⢤⣤⣶⢂⣿⡙',
    '            ⢿⠟⢻⡄⣡⣶⣿⣿⣿⣿⣿⣷⣭⣛⣯⣥⣝⣫⣾⣿⣦⡸⠻⠁',
    '             ⢀⣠⡙⠿⣿⠟⢋⣍⣲⣿⣿⣯⣝⣛⣋⡅⠈⠙⢻⠟⠁  ',
    '          ⣀⢴⡾⠛⣿⣿⣶⣦⣴⣿⣿⣧⣝⣿⣿⣿⣿⣿⣿       ',
    '       ⢀⣴⣯⠕⣿⣷⡞⣿⣿⣿⣿⣿⣿⡿⣿⣿⣿⣿⣿⣿⣿⡏⠃      ',
    '      ⢠⣺⣿⣷⣛⣯⣍⡛⢿⣿⡋⣿⣿⣛⣿⣾⡟⣿⣿⣿⣿⠟        ',
    '      ⣾⣷⣿⣿⣿⣙⣿⣿⣧⢹⡀⡿⠿⢿⣿⣟⢰⡿⠟⢁⡡⠆        ',
    '   ⡀ ⢸⣿⣿⣥⣾⡿⣯⣿⣿⣿⢨⣷⠰⣿⡿⣶⣶⠈⠐⣨⣷⣖⠂        ',
    '  ⢼⣿⣿⡈⣿⣿⣿⣿⣿⡿⠿⣟⣁⣛⠻⠃⢹⣿⣿⢿⣆⡀⢿⣿⣿⣆⣀⡀      ',
    '  ⠉⠙⠛⠁⠈⠸⠿⠿⠿⠿⠿⢿⡟⠿⠹  ⢻⣿⡟⣿⡿⡆⠹⠿⠏⠿⠹      ',
  ];

  const LYNX_BACKDROP_TONES = [
    '            b                     b ',
    '           bbb                     b',
    '            bbbbbb           bbbbb  ',
    '            bbbbbbbbbbbbbbbbbbbbbb  ',
    '            bbbbbbbbbbbbbbbbbbbbbb  ',
    '             bbbbbbbbbbbbbbbbbbbbb  ',
    '              eeee  eebbb     bee   ',
    '           bb ebeb  eeeee bbbeeee bb',
    '          bbbbbbbbbbbbbbbbbbbbbbbbbb',
    '            bbbbbbbbbbbbbbbbbbbbbbbb',
    '             bbbbbbbbbbbbbbbbbbbbb  ',
    '          bbbbbbbbbbbbbbbbbbb       ',
    '       bbbbbbbbbbbbbbbbbbbbbbb      ',
    '      bbbbbbbbbbbbbbbbbbbebb        ',
    '      bbbbbbbbebbbbbbbbbbbbb        ',
    '   b bbbbbbbbbbbbbbbbbbbbbbb        ',
    '  bbbbbbbbbbbbbbbbbbbbbbbbbbbb      ',
    '  bbbbbbbbbbbbbbb  bbbbbbbbbeb      ',
  ];

  // ---------------------------------------------------------------------------
  // 2. Styled Cell Primitives (exact character-cell model + optional click action)
  // ---------------------------------------------------------------------------
  function lerpRgb(stops, t) {
    const clamped = Math.max(0, Math.min(1, t));
    const scaled = clamped * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const a = stops[idx];
    const b = stops[idx + 1];
    return [
      Math.round(a[0] + (b[0] - a[0]) * frac),
      Math.round(a[1] + (b[1] - a[1]) * frac),
      Math.round(a[2] + (b[2] - a[2]) * frac),
    ];
  }

  function rowBgCss(rowIdx, totalRows) {
    const t = totalRows > 1 ? rowIdx / (totalRows - 1) : 0;
    const [r, g, b] = lerpRgb(BG_GRADIENT_STOPS, t);
    return `rgb(${r},${g},${b})`;
  }

  function lynxBodyCss(wmIdx, wmTotal) {
    const t = wmTotal > 1 ? wmIdx / (wmTotal - 1) : 0;
    const [r, g, b] = lerpRgb(LYNX_GRADIENT_STOPS, t);
    return `rgb(${r},${g},${b})`;
  }

  /**
   * Build a run of styled cells.
   * Each cell: { ch, fg, bold, action, glow }
   */
  function seg(text, fg = null, opts = {}) {
    const bold = Boolean(opts.bold);
    const action = opts.action || null;
    const glow = Boolean(opts.glow);
    const out = [];
    for (let i = 0; i < text.length; i++) {
      out.push({ ch: text[i], fg, bold, action, glow });
    }
    return out;
  }

  function concatCells(...parts) {
    const out = [];
    for (const part of parts) {
      if (!part) continue;
      if (typeof part === 'string') {
        for (let i = 0; i < part.length; i++) {
          out.push({ ch: part[i], fg: null, bold: false, action: null, glow: false });
        }
      } else {
        for (let i = 0; i < part.length; i++) {
          out.push(part[i]);
        }
      }
    }
    return out;
  }

  function blankCells(count, action = null) {
    const n = Math.max(0, count);
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = { ch: ' ', fg: null, bold: false, action, glow: false };
    }
    return out;
  }

  function padRightCells(cells, width, fillAction = null) {
    if (cells.length >= width) return cells.slice(0, width);
    return cells.concat(blankCells(width - cells.length, fillAction));
  }

  function splitCells(left, right, width, gapAction = null) {
    const gap = Math.max(1, width - left.length - right.length);
    return padRightCells(concatCells(left, blankCells(gap, gapAction), right), width, gapAction);
  }

  function applyRowAction(cells, action) {
    if (!action) return cells;
    return cells.map((c) => (c.action ? c : { ...c, action }));
  }

  function truncatePlain(text, maxLen) {
    if (maxLen <= 1) return '';
    if (text.length <= maxLen) return text;
    return `${text.slice(0, Math.max(1, maxLen - 1))}…`;
  }

  function wrapPlain(text, maxLen) {
    if (maxLen <= 4) return [truncatePlain(text, Math.max(2, maxLen))];
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const word of words) {
      if (!cur) {
        cur = word.length > maxLen ? truncatePlain(word, maxLen) : word;
      } else if (cur.length + 1 + word.length <= maxLen) {
        cur = `${cur} ${word}`;
      } else {
        lines.push(cur);
        cur = word.length > maxLen ? truncatePlain(word, maxLen) : word;
      }
    }
    if (cur) lines.push(cur);
    return lines.length > 0 ? lines : [''];
  }

  function compositeZoneCells(contentCells, zoneWidth, wmChars, wmTones, wmBodyColor) {
    const cells = padRightCells(contentCells, zoneWidth).map((c) => ({ ...c }));
    if (!wmChars || !wmTones) return cells;

    const wmWidth = wmChars.length;
    const startCol = Math.floor((zoneWidth - wmWidth) / 2);
    const origBusy = cells.map((c) => c.ch !== ' ');
    const isProtected = (col) => {
      if (origBusy[col]) return true;
      const leftBusy = col > 0 && origBusy[col - 1];
      const rightBusy = col < zoneWidth - 1 && origBusy[col + 1];
      return leftBusy || rightBusy;
    };

    for (let col = 0; col < zoneWidth; col++) {
      const wmIdx = col - startCol;
      const wmChar = wmIdx >= 0 && wmIdx < wmWidth ? wmChars[wmIdx] : ' ';
      const wmTone = wmIdx >= 0 && wmIdx < wmWidth ? wmTones[wmIdx] : ' ';
      if (!isProtected(col) && wmChar !== ' ') {
        cells[col] = {
          ch: wmChar,
          fg: wmTone === 'e' ? COLORS.watermarkGlow : wmBodyColor,
          bold: false,
          action: null,
          glow: wmTone === 'e',
        };
      }
    }
    return cells;
  }

  // ---------------------------------------------------------------------------
  // 3. Formatting Helpers
  // ---------------------------------------------------------------------------
  function formatDurationShort(ms) {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60);
      const remM = mins % 60;
      return `${hrs}h ${remM}m`;
    }
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }

  function formatWallClock(msFromNow) {
    const d = new Date(Date.now() + msFromNow);
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function renderSmoothBarCells(progressPct, barWidth, status, action) {
    const clamped = Math.min(100, Math.max(0, progressPct));
    const exactFilled = (clamped / 100) * barWidth;
    const fullCells = Math.floor(exactFilled);
    const hasHalf = exactFilled - fullCells >= 0.35 && fullCells < barWidth;
    const stops = status === 'overrunning' ? ROSE_STOPS : ICE_STOPS;

    const cells = [];
    for (let i = 0; i < barWidth; i++) {
      if (i < fullCells) {
        let fg;
        if (status === 'done') fg = COLORS.emerald;
        else if (status === 'waiting') fg = COLORS.amber;
        else {
          const stopIdx = Math.min(
            stops.length - 1,
            Math.floor((i / Math.max(1, fullCells - 1)) * (stops.length - 1))
          );
          fg = stops[stopIdx];
        }
        cells.push({ ch: '━', fg, bold: false, action, glow: false });
      } else if (i === fullCells && hasHalf) {
        const fg =
          status === 'done'
            ? COLORS.emerald
            : status === 'waiting'
              ? COLORS.amber
              : stops[stops.length - 1];
        cells.push({ ch: '╸', fg, bold: false, action, glow: false });
      } else {
        cells.push({ ch: '─', fg: COLORS.track, bold: false, action, glow: false });
      }
    }
    return cells;
  }

  function statusBadgeColor(etaStatus) {
    if (etaStatus === 'fixing errors' || etaStatus === 'tests failing') return COLORS.roseSoft;
    if (etaStatus === 'done' || etaStatus === 'wrapping_up') return COLORS.emerald;
    if (etaStatus === 'verifying') return COLORS.amber;
    return COLORS.iceCore;
  }

  // ---------------------------------------------------------------------------
  // 4. Realistic Live Simulation Data (mirrors src/demo/scenarios.ts + manager.ts)
  // ---------------------------------------------------------------------------
  const INITIAL_SESSIONS = [
    {
      toolDisplayName: 'Antigravity',
      chatName: 'Wire agent-eta lite provider',
      model: 'gemini-4-neon-medium',
      repoName: 'lynxpace',
      status: 'running',
      etaStatus: 'fixing errors',
      etaReason: 'resolving test failure in etaProvider.ts',
      progressPct: 74,
      etaSeconds: 75,
      etaRange: [50, 115],
      deltaSeconds: 24,
      estCostUsd: 0.06,
      elapsedMs: 184_000,
      overrunMs: 0,
      remainingTokens: 2400,
      remainingSteps: 5,
      liveTokPerS: 52.0,
      liveToolS: 2.4,
      toolCalls: 14,
      phaseDurations: { thinking: 33_000, reading: 40_000, coding: 78_000, commands: 33_000 },
      speedNote: 'Scope expanded (+24s) after failed assertion',
      doneHoldTicks: 0,
    },
    {
      toolDisplayName: 'Codex CLI',
      chatName: 'Optimize JSONL tail reader',
      model: 'gpt-6',
      repoName: 'lynxpace',
      status: 'running',
      etaStatus: 'verifying',
      etaReason: 'running final checks & summary',
      progressPct: 86,
      etaSeconds: 26,
      etaRange: [15, 42],
      deltaSeconds: -18,
      estCostUsd: 0.02,
      elapsedMs: 142_000,
      overrunMs: 0,
      remainingTokens: 820,
      remainingSteps: 2,
      liveTokPerS: 54.5,
      liveToolS: 2.1,
      toolCalls: 11,
      phaseDurations: { thinking: 20_000, reading: 26_000, coding: 62_000, commands: 34_000 },
      speedNote: null,
      doneHoldTicks: 0,
    },
    {
      toolDisplayName: 'Claude Code',
      chatName: 'Refine Snow Country gradient',
      model: 'claude-sonnet-4-5',
      repoName: 'lynxpace',
      status: 'running',
      etaStatus: 'reading',
      etaReason: 'inspecting repo context & tests',
      progressPct: 38,
      etaSeconds: 108,
      etaRange: [64, 175],
      deltaSeconds: 0,
      estCostUsd: 0.07,
      elapsedMs: 88_000,
      overrunMs: 0,
      remainingTokens: 3600,
      remainingSteps: 7,
      liveTokPerS: 46.2,
      liveToolS: 2.7,
      toolCalls: 6,
      phaseDurations: { thinking: 23_000, reading: 40_000, coding: 18_000, commands: 7_000 },
      speedNote: null,
      doneHoldTicks: 0,
    },
    {
      toolDisplayName: 'Cursor',
      chatName: 'Add TUI keyboard navigation tests',
      model: 'claude-4-sonnet',
      repoName: 'lynxpace',
      status: 'running',
      etaStatus: 'coding',
      etaReason: 'writing renderer cell assertions',
      progressPct: 58,
      etaSeconds: 62,
      etaRange: [40, 94],
      deltaSeconds: -8,
      estCostUsd: 0.04,
      elapsedMs: 118_000,
      overrunMs: 0,
      remainingTokens: 1750,
      remainingSteps: 4,
      liveTokPerS: 49.8,
      liveToolS: 2.2,
      toolCalls: 9,
      phaseDurations: { thinking: 24_000, reading: 22_000, coding: 52_000, commands: 20_000 },
      speedNote: null,
      doneHoldTicks: 0,
    },
  ];

  const sessions = INITIAL_SESSIONS.map((s) => ({
    ...s,
    etaRange: [...s.etaRange],
    phaseDurations: { ...s.phaseDurations },
  }));

  const recentRuns = [
    {
      tool: 'antigravity',
      chatName: 'Build interactive TUI tabs',
      model: 'gemini-4-neon-medium',
      repoName: 'lynxpace',
      activeDurationMs: 192_000,
      accuracyScore: 94,
      withinRange: true,
      taskSize: 'medium',
      toolCalls: 14,
      phaseDurations: { thinking: 42_000, reading: 38_000, coding: 78_000, commands: 34_000 },
    },
    {
      tool: 'claude-code',
      chatName: 'Add agent-eta model downloader',
      model: 'claude-sonnet-4-5',
      repoName: 'lynxpace',
      activeDurationMs: 288_000,
      accuracyScore: 91,
      withinRange: true,
      taskSize: 'medium',
      toolCalls: 19,
      phaseDurations: { thinking: 76_000, reading: 64_000, coding: 108_000, commands: 40_000 },
    },
    {
      tool: 'codex',
      chatName: 'Fix CRLF tail reader edge case',
      model: 'gpt-6',
      repoName: 'lynxpace',
      activeDurationMs: 115_000,
      accuracyScore: 96,
      withinRange: true,
      taskSize: 'quick',
      toolCalls: 8,
      phaseDurations: { thinking: 22_000, reading: 23_000, coding: 46_000, commands: 24_000 },
    },
    {
      tool: 'cursor',
      chatName: 'Polish vector lynx logo SVG',
      model: 'claude-4-sonnet',
      repoName: 'web-studio',
      activeDurationMs: 154_000,
      accuracyScore: 88,
      withinRange: false,
      taskSize: 'medium',
      toolCalls: 11,
      phaseDurations: { thinking: 34_000, reading: 31_000, coding: 66_000, commands: 23_000 },
    },
    {
      tool: 'antigravity',
      chatName: 'Design adaptive ETA smoother',
      model: 'gemini-4-neon-medium',
      repoName: 'lynxpace',
      activeDurationMs: 215_000,
      accuracyScore: 95,
      withinRange: true,
      taskSize: 'medium',
      toolCalls: 16,
      phaseDurations: { thinking: 52_000, reading: 45_000, coding: 84_000, commands: 34_000 },
    },
    {
      tool: 'gemini-cli',
      chatName: 'Generate 5-tool fixture logs',
      model: 'gemini-2.5-pro',
      repoName: 'lynxpace',
      activeDurationMs: 112_000,
      accuracyScore: 93,
      withinRange: true,
      taskSize: 'quick',
      toolCalls: 10,
      phaseDurations: { thinking: 28_000, reading: 25_000, coding: 39_000, commands: 20_000 },
    },
    {
      tool: 'codex',
      chatName: 'Migrate rate-limiter middleware',
      model: 'gpt-6',
      repoName: 'api-gateway',
      activeDurationMs: 510_000,
      accuracyScore: 92,
      withinRange: true,
      taskSize: 'long',
      toolCalls: 36,
      phaseDurations: { thinking: 122_000, reading: 112_000, coding: 174_000, commands: 102_000 },
    },
    {
      tool: 'claude-code',
      chatName: 'Audit keyboard focus traps',
      model: 'claude-sonnet-4-5',
      repoName: 'web-studio',
      activeDurationMs: 340_000,
      accuracyScore: 90,
      withinRange: true,
      taskSize: 'medium',
      toolCalls: 24,
      phaseDurations: { thinking: 102_000, reading: 88_000, coding: 102_000, commands: 48_000 },
    },
    {
      tool: 'antigravity',
      chatName: 'Build SQLite store & tests',
      model: 'gemini-4-neon-medium',
      repoName: 'lynxpace',
      activeDurationMs: 170_000,
      accuracyScore: 92,
      withinRange: true,
      taskSize: 'medium',
      toolCalls: 13,
      phaseDurations: { thinking: 37_000, reading: 31_000, coding: 71_000, commands: 31_000 },
    },
    {
      tool: 'cursor',
      chatName: 'Fix narrow viewport overflow',
      model: 'claude-4-sonnet',
      repoName: 'lynxpace',
      activeDurationMs: 76_000,
      accuracyScore: 93,
      withinRange: true,
      taskSize: 'quick',
      toolCalls: 7,
      phaseDurations: { thinking: 16_000, reading: 17_000, coding: 30_000, commands: 13_000 },
    },
  ];

  const models = [
    {
      id: 'lite',
      displayName: 'lynxhorizon-1 lite',
      recommended: true,
      installed: true,
      active: true,
      architecture: 'BGE-small + dual-head XGBoost (20/80)',
      hardware: 'CPU only',
      downloadSize: '~4 MB (+ ~130 MB embedder)',
      hfFilename: 'lite.json',
      sizeMb: 4,
      medianErrorSec: 23.8,
      etaMaeSec: 93.1,
      tokenMae: 4027.7,
      stepMae: 5.74,
      latencyMs: 50.4,
      latencyDevice: 'CPU',
      flopsPerQuery: '~1.0e10',
      tradeoffNote:
        'Beats Flash, Pro, and baselines on the full 5,104-example held-out split; bundled in agent-eta (no .pth download).',
      cliCmd: 'lynxpace models install lite',
    },
    {
      id: 'flash',
      displayName: 'lynxhorizon-1 flash',
      recommended: false,
      installed: false,
      active: false,
      architecture: 'RWKV-7 0.4B LoRA (rwkv7-g1d-0.4b)',
      hardware: 'GPU (torch + rwkv)',
      downloadSize: '~0.9 GB (rwkv-0.4b.pth)',
      hfFilename: 'rwkv-0.4b.pth',
      sizeMb: 900,
      medianErrorSec: 25.0,
      etaMaeSec: 107.9,
      tokenMae: 4512.7,
      stepMae: 8.15,
      latencyMs: 1231.6,
      latencyDevice: 'CUDA',
      flopsPerQuery: '~2.7e11',
      tradeoffNote:
        'Measured negative result: higher error and GPU cost than Lite, provided as an optional standalone download.',
      cliCmd: 'lynxpace models install flash',
    },
    {
      id: 'pro',
      displayName: 'lynxhorizon-1 pro',
      recommended: false,
      installed: false,
      active: false,
      architecture: 'RWKV-7 1.5B LoRA (rwkv7-g1n-1.5b)',
      hardware: 'GPU (~100x compute vs Lite)',
      downloadSize: '~3.1 GB (rwkv-1.5b.pth)',
      hfFilename: 'rwkv-1.5b.pth',
      sizeMb: 3100,
      medianErrorSec: 27.4,
      etaMaeSec: 96.7,
      tokenMae: 4072.6,
      stepMae: 6.57,
      latencyMs: 1263.0,
      latencyDevice: 'CUDA',
      flopsPerQuery: '~1.0e12',
      tradeoffNote:
        'Best on early-stage turns (6,454 vs 6,999.9 token MAE), but higher overall ETA error than Lite for ~100x compute.',
      cliCmd: 'lynxpace models install pro',
    },
  ];

  // ---------------------------------------------------------------------------
  // 5. Interactive TUI State (mirrors src/tui/hud.ts)
  // ---------------------------------------------------------------------------
  const TABS = ['live', 'history', 'models'];
  const DESKTOP_ROWS = 32;
  const MOBILE_ROWS = 28;
  const state = {
    mode: 'tui', // 'tui' | 'shell'
    activeTab: 'live',
    selectedSessionIdx: 0,
    inspectSession: false,
    selectedHistoryIdx: 0,
    selectedModelIdx: 0,
    activeModelId: 'lite',
    muted: false,
    modelBusy: false,
    statusBanner: null,
    focused: false,
    cols: 108,
    displayRows: DESKTOP_ROWS,
    shellInput: '',
    shellHistory: [],
  };

  function getTargetRows() {
    return state.cols >= 84 ? DESKTOP_ROWS : MOBILE_ROWS;
  }

  let downloadTimers = [];

  function clearDownloadTimers() {
    for (const id of downloadTimers) clearTimeout(id);
    downloadTimers = [];
  }

  function getActiveModel() {
    return models.find((m) => m.id === state.activeModelId) || models[0];
  }

  function setActiveModelId(id) {
    state.activeModelId = id;
    for (const m of models) {
      m.active = m.id === id;
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Section Renderers (1:1 parity with src/tui/renderer.ts)
  // ---------------------------------------------------------------------------
  function renderCompactSession(s, colWidth, selected, idx) {
    const action = `session:${idx}`;
    const prefix = selected ? seg('▸ ', COLORS.iceBright, { bold: true, action }) : blankCells(2, action);
    const innerWidth = Math.max(24, colWidth - 2);

    const pct = `${Math.round(s.progressPct)}%`;
    const pctColor =
      s.status === 'done'
        ? COLORS.emerald
        : s.status === 'waiting'
          ? COLORS.amber
          : s.status === 'overrunning'
            ? COLORS.rose
            : COLORS.iceBright;

    const pctRight = seg(pct, pctColor, { bold: true, action });
    const maxTitleLeft = Math.max(14, innerWidth - pctRight.length - 3);
    const titlePlain = `${s.toolDisplayName} · ${s.chatName}`;
    const nameColor = selected ? COLORS.iceBright : COLORS.white;
    const chatStr =
      titlePlain.length <= maxTitleLeft
        ? s.chatName
        : truncatePlain(s.chatName, Math.max(8, maxTitleLeft - s.toolDisplayName.length - 3));
    const leftTitle = concatCells(
      seg(s.toolDisplayName, nameColor, { bold: true, action }),
      seg(' · ', COLORS.muted, { action }),
      seg(chatStr, COLORS.secondary, { action })
    );
    const row1 = concatCells(prefix, splitCells(leftTitle, pctRight, innerWidth, action));

    let etaRight;
    if (s.status === 'done') {
      etaRight = concatCells(
        seg('✓ Done', COLORS.emerald, { bold: true, action }),
        seg(` ${formatDurationShort(s.elapsedMs)}`, COLORS.secondary, { action })
      );
    } else if (s.status === 'waiting') {
      etaRight = seg('Waiting for you', COLORS.amber, { bold: true, action });
    } else if (s.status === 'overrunning') {
      const overM = Math.max(1, Math.round(s.overrunMs / 60_000));
      etaRight = seg(`Overrunning (+${overM}m)`, COLORS.roseSoft, { action });
    } else {
      const deltaCells =
        s.deltaSeconds > 0
          ? seg(` +${s.deltaSeconds}s`, COLORS.roseSoft, { action })
          : s.deltaSeconds < 0
            ? seg(` ${s.deltaSeconds}s`, COLORS.emerald, { action })
            : [];
      const [lo, hi] = s.etaRange;
      etaRight = concatCells(
        seg(`${s.etaSeconds}s`, COLORS.white, { action }),
        deltaCells,
        seg(` [${lo}–${hi}s] · $${s.estCostUsd.toFixed(2)}`, COLORS.muted, { action })
      );
    }

    const barWidth = Math.max(10, Math.min(28, innerWidth - etaRight.length - 3));
    const indent = blankCells(2, action);
    const barCells = renderSmoothBarCells(s.progressPct, barWidth, s.status, action);
    const row2 = concatCells(indent, splitCells(barCells, etaRight, innerWidth, action));

    const stageLabel = s.status === 'done' ? 'done' : s.etaStatus;
    const phaseTag = seg(stageLabel, statusBadgeColor(s.etaStatus), { action });
    const modelPlain = truncatePlain(s.model, Math.min(22, Math.floor(innerWidth * 0.42)));
    const maxTask = Math.max(10, innerWidth - modelPlain.length - stageLabel.length - 6);
    const row3Left = concatCells(
      phaseTag,
      seg(` · ${truncatePlain(s.etaReason, maxTask)}`, COLORS.muted, { action })
    );
    const row3Right = seg(modelPlain, COLORS.muted, { action });
    const row3 = concatCells(indent, splitCells(row3Left, row3Right, innerWidth, action));

    return [row1, row2, row3];
  }

  function renderSessionInspector(s, colWidth) {
    const lines = [];
    const totalPhaseMs = Math.max(
      1,
      s.phaseDurations.thinking +
        s.phaseDurations.reading +
        s.phaseDurations.coding +
        s.phaseDurations.commands
    );
    const pctOf = (ms) => Math.round((ms / totalPhaseMs) * 100);
    const activeModel = getActiveModel();

    lines.push(
      concatCells(
        blankCells(2),
        seg('INSPECTING: ', COLORS.iceBright, { bold: true }),
        seg(truncatePlain(`${s.toolDisplayName} · ${s.chatName}`, colWidth - 16), COLORS.white)
      )
    );
    lines.push(
      concatCells(
        blankCells(2),
        seg('Repo: ', COLORS.muted),
        seg(truncatePlain(s.repoName, 22), COLORS.secondary),
        seg('  Model: ', COLORS.muted),
        seg(truncatePlain(s.model, 24), COLORS.secondary)
      )
    );
    lines.push(
      concatCells(
        blankCells(2),
        seg('Remaining: ', COLORS.muted),
        seg(`${s.remainingTokens.toLocaleString()} tok`, COLORS.white),
        seg(' · ', COLORS.muted),
        seg(`${s.remainingSteps} steps`, COLORS.white),
        seg('  Speed: ', COLORS.muted),
        seg(`${s.liveTokPerS.toFixed(1)} tok/s`, COLORS.iceCore),
        seg(` · ${s.liveToolS.toFixed(1)}s/tool`, COLORS.muted)
      )
    );
    lines.push(
      concatCells(
        blankCells(2),
        seg('Phases: ', COLORS.muted),
        seg(
          truncatePlain(
            `Think ${pctOf(s.phaseDurations.thinking)}% · Read ${pctOf(s.phaseDurations.reading)}% · Code ${pctOf(s.phaseDurations.coding)}% · Cmd ${pctOf(s.phaseDurations.commands)}%`,
            colWidth - 11
          ),
          COLORS.secondary
        )
      )
    );
    lines.push(
      concatCells(
        blankCells(2),
        seg('Engine: ', COLORS.muted),
        seg(activeModel.displayName, COLORS.iceBright),
        seg('  Elapsed: ', COLORS.muted),
        seg(formatDurationShort(s.elapsedMs), COLORS.secondary),
        seg('  Tools: ', COLORS.muted),
        seg(String(s.toolCalls), COLORS.secondary)
      )
    );
    if (s.speedNote) {
      lines.push(
        concatCells(
          blankCells(2),
          seg('Note: ', COLORS.amber),
          seg(truncatePlain(s.speedNote, colWidth - 10), COLORS.secondary)
        )
      );
    }
    return lines;
  }

  function buildLiveLeftRows(colWidth) {
    const leftRows = [];
    const maxVisible = state.inspectSession ? 3 : 4;
    const clampedSel = Math.max(0, Math.min(state.selectedSessionIdx, sessions.length - 1));
    const start = Math.max(
      0,
      Math.min(clampedSel - Math.floor(maxVisible / 2), sessions.length - maxVisible)
    );
    const visible = sessions.slice(start, start + maxVisible);
    const gapRows = visible.length <= 3 && !state.inspectSession ? 2 : 1;

    leftRows.push([]);
    visible.forEach((session, idx) => {
      const globalIdx = start + idx;
      const isSelected = globalIdx === clampedSel;
      for (const row of renderCompactSession(session, colWidth, isSelected, globalIdx)) {
        leftRows.push(row);
      }
      if (isSelected && state.inspectSession) {
        leftRows.push([]);
        for (const detailRow of renderSessionInspector(session, colWidth)) {
          leftRows.push(detailRow);
        }
      }
      if (idx < visible.length - 1) {
        for (let g = 0; g < gapRows; g++) leftRows.push([]);
      }
    });

    if (sessions.length > visible.length) {
      leftRows.push([]);
      leftRows.push(
        seg(
          `Showing ${start + 1}–${start + visible.length} of ${sessions.length} · ↑/↓ to scroll`,
          COLORS.muted
        )
      );
    }
    return leftRows;
  }

  function buildRightSummaryLines(rightWidth, doneClock) {
    const activeCount = sessions.filter((s) => s.status !== 'done').length;
    const waitingCount = sessions.filter((s) => s.status === 'waiting').length;
    const activeModel = getActiveModel();
    const lines = [];

    lines.push(
      concatCells(
        seg('ALL DONE BY   ', COLORS.muted),
        seg(doneClock, COLORS.iceBright, { bold: true })
      )
    );

    const waitingPart =
      waitingCount > 0
        ? concatCells(seg('  ·  ', COLORS.muted), seg(`${waitingCount} waiting`, COLORS.amber))
        : [];
    lines.push(
      concatCells(
        seg(String(activeCount), COLORS.white, { bold: true }),
        seg(' running', COLORS.secondary),
        waitingPart
      )
    );

    lines.push(
      concatCells(
        seg('93%', COLORS.emerald, { bold: true }),
        seg(' 7d ETA accuracy', COLORS.muted)
      )
    );

    lines.push(
      concatCells(
        seg('Lv.7 ', COLORS.iceCore),
        seg(truncatePlain('Staff Pace', Math.max(10, rightWidth - 18)), COLORS.secondary),
        seg(' · 42.6h', COLORS.muted)
      )
    );

    lines.push(
      concatCells(
        seg('ENGINE        ', COLORS.muted),
        seg(truncatePlain(activeModel.displayName, Math.max(12, rightWidth - 14)), COLORS.iceBright)
      )
    );

    return lines;
  }

  function renderHistoryLeftRows(colWidth) {
    const rows = [[]];
    const maxVisible = 9;
    const clampedIdx = Math.max(0, Math.min(state.selectedHistoryIdx, recentRuns.length - 1));
    const start = Math.max(
      0,
      Math.min(clampedIdx - Math.floor(maxVisible / 2), recentRuns.length - maxVisible)
    );
    const slice = recentRuns.slice(start, start + maxVisible);

    rows.push(
      splitCells(
        seg(`  RECENT COMPLETED SESSIONS (${recentRuns.length})`, COLORS.muted),
        seg('DURATION · ACCURACY', COLORS.muted),
        colWidth
      )
    );
    rows.push([]);

    slice.forEach((run, i) => {
      const actualIdx = start + i;
      const selected = actualIdx === clampedIdx;
      const action = `history:${actualIdx}`;
      const prefix = selected ? seg('▸ ', COLORS.iceBright, { bold: true, action }) : blankCells(2, action);
      const acc = run.withinRange
        ? seg(`✓ ${run.accuracyScore}%`, COLORS.emerald, { action })
        : seg(`${run.accuracyScore}%`, COLORS.amber, { action });
      const right = concatCells(
        seg(formatDurationShort(run.activeDurationMs), COLORS.white, { action }),
        seg(' · ', COLORS.muted, { action }),
        acc
      );
      const maxLeft = Math.max(14, colWidth - right.length - 4);
      const title = truncatePlain(`${run.tool} · ${run.chatName}`, maxLeft);
      const left = concatCells(
        prefix,
        seg(title, selected ? COLORS.iceBright : COLORS.secondary, { bold: selected, action })
      );
      rows.push(splitCells(left, right, colWidth, action));
    });

    if (recentRuns.length > maxVisible) {
      rows.push([]);
      rows.push(
        seg(
          `  Showing ${start + 1}–${start + slice.length} of ${recentRuns.length} · ↑/↓ to scroll`,
          COLORS.muted
        )
      );
    }

    return rows;
  }

  function renderHistoryRightLines(rightWidth) {
    const run = recentRuns[Math.max(0, Math.min(state.selectedHistoryIdx, recentRuns.length - 1))];
    const totalPhaseMs = Math.max(
      1,
      run.phaseDurations.thinking +
        run.phaseDurations.reading +
        run.phaseDurations.coding +
        run.phaseDurations.commands
    );
    const pct = (ms) => Math.round((ms / totalPhaseMs) * 100);

    return [
      seg('RUN DETAILS', COLORS.iceBright, { bold: true }),
      seg(truncatePlain(run.chatName, rightWidth), COLORS.white),
      seg(truncatePlain(`${run.tool} · ${run.model}`, rightWidth), COLORS.muted),
      concatCells(
        seg('Repo: ', COLORS.muted),
        seg(truncatePlain(run.repoName, rightWidth - 6), COLORS.secondary)
      ),
      concatCells(
        seg('Size: ', COLORS.muted),
        seg(run.taskSize, COLORS.secondary),
        seg('  Tools: ', COLORS.muted),
        seg(String(run.toolCalls), COLORS.white)
      ),
      seg(
        `Think ${pct(run.phaseDurations.thinking)}% · Read ${pct(run.phaseDurations.reading)}%`,
        COLORS.muted
      ),
      seg(
        `Code ${pct(run.phaseDurations.coding)}% · Cmd ${pct(run.phaseDurations.commands)}%`,
        COLORS.muted
      ),
    ];
  }

  function renderModelsLeftRows(colWidth) {
    const rows = [[]];
    const headerHint = colWidth >= 52 ? 'Enter/D: install or switch' : 'Enter/D: use';
    rows.push(
      splitCells(
        seg('lynxhorizon-1 Models', COLORS.white, { bold: true }),
        seg(headerHint, COLORS.muted),
        colWidth
      )
    );
    rows.push([]);

    const allInstalled = models.every((m) => m.installed);
    const items = [
      ...models.map((m) => {
        const badge =
          m.active && m.installed
            ? seg('● ACTIVE', COLORS.emerald, { bold: true })
            : m.installed
              ? seg('✓ INSTALLED', COLORS.iceBright)
              : m.recommended
                ? seg('★ RECOMMENDED', COLORS.amber)
                : seg('○ OPTIONAL', COLORS.muted);
        return {
          title: m.recommended ? `${m.displayName} (Recommended)` : m.displayName,
          badge,
          subtitle: `${m.downloadSize} · ${m.hardware}`,
          metrics: `Med ${m.medianErrorSec}s · ETA MAE ${m.etaMaeSec}s · Tok ${Math.round(m.tokenMae)} · Step ${m.stepMae} · ${Math.round(m.latencyMs)}ms`,
        };
      }),
      {
        title: 'Install all three (lite + flash + pro)',
        badge: allInstalled
          ? seg('✓ ALL INSTALLED', COLORS.emerald)
          : seg('↓ ~4.0 GB TOTAL', COLORS.iceBright),
        subtitle: 'Downloads all 3 checkpoints; sets lite as active default.',
        metrics: 'Hot-swap between all 3 tiers anytime without re-downloading',
      },
    ];

    const clampedIdx = Math.max(0, Math.min(state.selectedModelIdx, items.length - 1));
    items.forEach((item, idx) => {
      const selected = idx === clampedIdx;
      const action = `model:${idx}`;
      const prefix = selected ? seg('▸ ', COLORS.iceBright, { bold: true, action }) : blankCells(2, action);
      const titleCells = concatCells(
        prefix,
        seg(truncatePlain(item.title, Math.max(16, colWidth - 18)), selected ? COLORS.iceBright : COLORS.white, {
          bold: true,
          action,
        })
      );
      const badgeCells = item.badge.map((c) => ({ ...c, action }));
      rows.push(splitCells(titleCells, badgeCells, colWidth, action));
      rows.push(
        applyRowAction(
          concatCells(blankCells(2), seg(truncatePlain(item.subtitle, colWidth - 2), COLORS.secondary)),
          action
        )
      );
      rows.push(
        applyRowAction(
          concatCells(blankCells(2), seg(truncatePlain(item.metrics, colWidth - 2), COLORS.muted)),
          action
        )
      );
      rows.push([]);
    });

    if (state.statusBanner) {
      const color = state.modelBusy ? COLORS.amber : COLORS.iceBright;
      for (const line of wrapPlain(state.statusBanner, colWidth - 2)) {
        rows.push(concatCells(blankCells(2), seg(line, color)));
      }
    }

    return rows;
  }

  function renderModelsRightLines(rightWidth) {
    const lines = [];
    const selected = models[state.selectedModelIdx];

    if (!selected) {
      lines.push(seg('INSTALL ALL THREE MODELS', COLORS.iceBright, { bold: true }));
      lines.push(seg('lite + flash + pro (~4.0 GB total)', COLORS.muted));
      lines.push([]);
      for (const l of wrapPlain(
        'Downloads all three lynxhorizon-1 tiers (CPU lite + GPU flash 0.4B + GPU pro 1.5B) so you can hot-swap between them anytime.',
        rightWidth
      )) {
        lines.push(seg(l, COLORS.secondary));
      }
      lines.push([]);
      lines.push(concatCells(seg('Default active: ', COLORS.muted), seg('lynxhorizon-1 lite', COLORS.emerald)));
      lines.push(
        concatCells(
          seg('CLI: ', COLORS.muted),
          seg(truncatePlain('lynxpace models install all', rightWidth - 5), COLORS.iceCore)
        )
      );
      lines.push([]);
      lines.push(seg('Press Enter or D to download all 3.', COLORS.muted));
      return lines;
    }

    lines.push(seg(selected.displayName.toUpperCase(), COLORS.iceBright, { bold: true }));
    lines.push(seg(truncatePlain(selected.architecture, rightWidth), COLORS.muted));
    lines.push([]);
    lines.push(seg('5,104-example held-out split:', COLORS.muted));
    lines.push(
      concatCells(
        seg('  ETA Median / MAE: ', COLORS.muted),
        seg(`${selected.medianErrorSec}s`, COLORS.white, { bold: true }),
        seg(' / ', COLORS.muted),
        seg(`${selected.etaMaeSec}s`, COLORS.secondary)
      )
    );
    lines.push(
      concatCells(
        seg('  Token / Step MAE: ', COLORS.muted),
        seg(`${selected.tokenMae.toFixed(1)} / ${selected.stepMae}`, COLORS.secondary)
      )
    );
    lines.push(
      concatCells(
        seg('  Speed / Compute: ', COLORS.muted),
        seg(
          truncatePlain(`${selected.latencyMs}ms (${selected.latencyDevice}) · ${selected.flopsPerQuery}`, rightWidth - 19),
          COLORS.secondary
        )
      )
    );
    lines.push(
      concatCells(
        seg('  Download only: ', COLORS.muted),
        seg(truncatePlain(selected.downloadSize, rightWidth - 17), COLORS.iceBright)
      )
    );
    lines.push([]);
    for (const l of wrapPlain(selected.tradeoffNote, rightWidth)) {
      lines.push(seg(l, selected.recommended ? COLORS.emerald : COLORS.amber));
    }
    lines.push([]);
    lines.push(
      concatCells(seg('Baselines: ', COLORS.muted), seg('Stats 24.8s med · Median 27.3s', COLORS.secondary))
    );
    lines.push(
      concatCells(
        seg('100-row slice: ', COLORS.muted),
        seg(truncatePlain('Lite 97.4s ≈ Frontier 94–100s', rightWidth - 15), COLORS.secondary)
      )
    );
    lines.push([]);
    lines.push(seg('CLI Command:', COLORS.muted));
    lines.push(
      concatCells(blankCells(2), seg(truncatePlain(selected.cliCmd, rightWidth - 2), COLORS.iceCore))
    );
    return lines;
  }

  function renderTabStripCells() {
    const tab = (id, label) => {
      const isActive = state.activeTab === id;
      return seg(label, isActive ? COLORS.iceBright : COLORS.muted, {
        bold: isActive,
        action: `tab:${id}`,
      });
    };
    return concatCells(
      tab('live', '[1] Live'),
      blankCells(2),
      tab('history', '[2] History'),
      blankCells(2),
      tab('models', '[3] Models')
    );
  }

  // ---------------------------------------------------------------------------
  // 7. Full Frame Compositor (returns matrix of rows × cols cells)
  // ---------------------------------------------------------------------------
  function buildHudFrameRows(cols, rows) {
    const width = Math.max(40, cols);
    const padX = width >= 88 ? 4 : width >= 60 ? 2 : 1;
    const contentWidth = width - padX * 2;
    const targetRows = Math.max(24, rows);
    const padCells = blankCells(padX);
    const activeTab = state.activeTab;

    const maxEtaSec = Math.max(0, ...sessions.map((s) => (s.status === 'done' ? 0 : s.etaSeconds)));
    const doneClock = formatWallClock(maxEtaSec * 1000);
    if (allDoneBadgeEl) allDoneBadgeEl.textContent = doneClock;

    const activeCount = sessions.filter((s) => s.status !== 'done').length;

    const frameCellRows = [];
    const pushPlainRow = (innerCells) => {
      const padded = padRightCells(innerCells, contentWidth);
      frameCellRows.push(concatCells(padCells, padded, padCells));
    };

    // 1. Borderless top bar
    const tabPart = contentWidth >= 78 ? concatCells(blankCells(3), renderTabStripCells()) : [];
    const heroLeft = concatCells(
      seg('◆', COLORS.iceCore, { bold: true }),
      seg(' ', null),
      seg('LYNX', COLORS.white, { bold: true }),
      seg('PACE', COLORS.iceBright, { bold: true }),
      seg('  ', null),
      seg('● LIVE', COLORS.emerald),
      tabPart
    );
    const heroRight =
      contentWidth >= 56
        ? concatCells(
            seg(`ALL DONE BY ${doneClock}`, COLORS.iceBright, { bold: true }),
            seg(`  ·  ${activeCount} running`, COLORS.muted)
          )
        : seg(`DONE ${doneClock}`, COLORS.iceBright, { bold: true });
    const hairline = seg('─'.repeat(contentWidth), COLORS.hairline);

    pushPlainRow([]);
    pushPlainRow(splitCells(heroLeft, heroRight, contentWidth));
    if (contentWidth < 78) {
      pushPlainRow(renderTabStripCells());
    }
    pushPlainRow(hairline);

    const chromeRows = contentWidth < 78 ? 7 : 6;
    const minBodyRows = Math.max(LYNX_BACKDROP_CHARS.length + 2, targetRows - chromeRows);
    const useSplit = width >= 84;

    if (useSplit) {
      const gutter = 5;
      const rightWidth = Math.max(38, Math.min(44, Math.floor(contentWidth * 0.40)));
      const leftWidth = contentWidth - rightWidth - gutter;
      const gutterCells = blankCells(gutter);

      let leftRows;
      let rightLines;
      let showLynxBackdrop = true;

      if (activeTab === 'history') {
        leftRows = renderHistoryLeftRows(leftWidth);
        rightLines = renderHistoryRightLines(rightWidth);
      } else if (activeTab === 'models') {
        leftRows = renderModelsLeftRows(leftWidth);
        rightLines = renderModelsRightLines(rightWidth);
        showLynxBackdrop = false;
      } else {
        leftRows = buildLiveLeftRows(leftWidth);
        rightLines = buildRightSummaryLines(rightWidth, doneClock);
      }

      const bodyHeight = Math.max(
        minBodyRows,
        leftRows.length + 1,
        showLynxBackdrop
          ? LYNX_BACKDROP_CHARS.length + rightLines.length + 1
          : rightLines.length + 2
      );

      const lynxTop = 1;
      const summaryTop = showLynxBackdrop
        ? Math.max(lynxTop + LYNX_BACKDROP_CHARS.length + 1, bodyHeight - rightLines.length - 1)
        : 1;

      for (let r = 0; r < bodyHeight; r++) {
        const leftCells = padRightCells(leftRows[r] || [], leftWidth);
        const wmIdx = r - lynxTop;
        const wmChars =
          showLynxBackdrop && wmIdx >= 0 && wmIdx < LYNX_BACKDROP_CHARS.length
            ? LYNX_BACKDROP_CHARS[wmIdx]
            : null;
        const wmTones =
          showLynxBackdrop && wmIdx >= 0 && wmIdx < LYNX_BACKDROP_TONES.length
            ? LYNX_BACKDROP_TONES[wmIdx]
            : null;
        const wmBodyColor = lynxBodyCss(Math.max(0, wmIdx), LYNX_BACKDROP_CHARS.length);

        const sumIdx = r - summaryTop;
        const rightContent = sumIdx >= 0 && sumIdx < rightLines.length ? rightLines[sumIdx] : [];
        const rightCells = compositeZoneCells(rightContent, rightWidth, wmChars, wmTones, wmBodyColor);

        frameCellRows.push(concatCells(padCells, leftCells, gutterCells, rightCells, padCells));
      }
    } else {
      let bodyRows;
      if (activeTab === 'history') {
        bodyRows = renderHistoryLeftRows(contentWidth);
      } else if (activeTab === 'models') {
        bodyRows = renderModelsLeftRows(contentWidth);
      } else {
        bodyRows = buildLiveLeftRows(contentWidth);
      }
      while (bodyRows.length < minBodyRows) bodyRows.push([]);
      bodyRows.forEach((rowCells) => {
        const inner = padRightCells(rowCells, contentWidth);
        frameCellRows.push(concatCells(padCells, inner, padCells));
      });
    }

    // 3. Borderless pinned bottom status bar (interactive key hints)
    pushPlainRow(hairline);
    const muteLabel = state.muted ? '[M Unmute]' : '[M Mute]';
    const compactFoot = contentWidth < 68;
    let footLeft;
    if (activeTab === 'models') {
      footLeft = compactFoot
        ? concatCells(
            seg('[↑↓]', COLORS.muted, { action: 'key:down' }),
            seg(' ', null),
            seg('[Enter/D Use]', COLORS.muted, { action: 'key:enter' }),
            seg(' ', null),
            seg('[Tab]', COLORS.muted, { action: 'key:tab' }),
            seg(' ', null),
            seg('[Q]', COLORS.muted, { action: 'key:quit' })
          )
        : concatCells(
            seg('[↑↓ Pick]', COLORS.muted, { action: 'key:down' }),
            seg(' ', null),
            seg('[Enter/D Install/Use]', COLORS.muted, { action: 'key:enter' }),
            seg(' ', null),
            seg('[Tab View]', COLORS.muted, { action: 'key:tab' }),
            seg(' ', null),
            seg('[Q Quit]', COLORS.muted, { action: 'key:quit' })
          );
    } else if (activeTab === 'history') {
      footLeft = compactFoot
        ? concatCells(
            seg('[↑↓]', COLORS.muted, { action: 'key:down' }),
            seg(' ', null),
            seg('[Tab]', COLORS.muted, { action: 'key:tab' }),
            seg(' ', null),
            seg(muteLabel, state.muted ? COLORS.amber : COLORS.muted, { action: 'key:mute' }),
            seg(' ', null),
            seg('[Q]', COLORS.muted, { action: 'key:quit' })
          )
        : concatCells(
            seg('[↑↓ Pick]', COLORS.muted, { action: 'key:down' }),
            seg(' ', null),
            seg('[Tab View]', COLORS.muted, { action: 'key:tab' }),
            seg(' ', null),
            seg(muteLabel, state.muted ? COLORS.amber : COLORS.muted, { action: 'key:mute' }),
            seg(' ', null),
            seg('[Q Quit]', COLORS.muted, { action: 'key:quit' })
          );
    } else {
      footLeft = compactFoot
        ? concatCells(
            seg('[↑↓]', COLORS.muted, { action: 'key:down' }),
            seg(' ', null),
            seg('[Enter]', state.inspectSession ? COLORS.iceBright : COLORS.muted, { action: 'key:enter' }),
            seg(' ', null),
            seg('[Tab]', COLORS.muted, { action: 'key:tab' }),
            seg(' ', null),
            seg(muteLabel, state.muted ? COLORS.amber : COLORS.muted, { action: 'key:mute' }),
            seg(' ', null),
            seg('[Q]', COLORS.muted, { action: 'key:quit' })
          )
        : concatCells(
            seg('[↑↓ Select]', COLORS.muted, { action: 'key:down' }),
            seg(' ', null),
            seg('[Enter Inspect]', state.inspectSession ? COLORS.iceBright : COLORS.muted, { action: 'key:enter' }),
            seg(' ', null),
            seg('[Tab View]', COLORS.muted, { action: 'key:tab' }),
            seg(' ', null),
            seg(muteLabel, state.muted ? COLORS.amber : COLORS.muted, { action: 'key:mute' }),
            seg(' ', null),
            seg('[Q Quit]', COLORS.muted, { action: 'key:quit' })
          );
    }

    const activeModel = getActiveModel();
    const rightFootLabel = compactFoot ? activeModel.id : `agent-eta · ${activeModel.displayName}`;
    const maxRightFoot = contentWidth - footLeft.length - 2;
    if (maxRightFoot >= 4) {
      const footRight = seg(truncatePlain(rightFootLabel, maxRightFoot), COLORS.muted);
      pushPlainRow(splitCells(footLeft, footRight, contentWidth));
    } else {
      pushPlainRow(footLeft);
    }
    // Symmetric 1-row bottom breathing margin inside the Snow Country gradient
    pushPlainRow([]);

    return frameCellRows;
  }

  // ---------------------------------------------------------------------------
  // 8. Shell Mode (when user presses Q / Ctrl+C to leave alternate screen)
  // ---------------------------------------------------------------------------
  function buildShellFrameRows(cols, rows) {
    const width = Math.max(40, cols);
    const padX = width >= 88 ? 4 : width >= 60 ? 2 : 1;
    const contentWidth = width - padX * 2;
    const targetRows = Math.max(24, rows);
    const padCells = blankCells(padX);

    const lines = [
      [],
      concatCells(
        seg('~/projects/lynxpace', COLORS.iceCore, { bold: true }),
        seg(' $ ', COLORS.muted),
        seg('npx github:Zefa77/lynxpace', COLORS.white)
      ),
      concatCells(
        seg('◆ ', COLORS.iceCore, { bold: true }),
        seg('LYNXPACE exited cleanly (code 0). ', COLORS.secondary),
        seg('Session history preserved in ~/.lynxpace/history.db', COLORS.muted)
      ),
      [],
    ];

    for (const entry of state.shellHistory.slice(-10)) {
      lines.push(entry);
    }

    const promptInput = state.shellInput;
    const promptLine = concatCells(
      seg('~/projects/lynxpace', COLORS.iceCore, { bold: true }),
      seg(' $ ', COLORS.muted),
      seg(promptInput, COLORS.white),
      seg('█', COLORS.iceBright, { glow: true })
    );
    lines.push(promptLine);
    lines.push([]);
    lines.push(
      concatCells(
        seg('Tip: Press ', COLORS.muted),
        seg('Enter', COLORS.iceBright, { bold: true, action: 'shell:relaunch' }),
        seg(' or type ', COLORS.muted),
        seg('lynxpace', COLORS.white, { action: 'shell:relaunch' }),
        seg(' / ', COLORS.muted),
        seg('lynxpace models', COLORS.white, { action: 'shell:models' }),
        seg(' to re-enter the TUI.', COLORS.muted)
      )
    );

    while (lines.length < targetRows) {
      lines.push([]);
    }

    return lines.slice(0, targetRows).map((inner) =>
      concatCells(padCells, padRightCells(inner, contentWidth), padCells)
    );
  }

  // ---------------------------------------------------------------------------
  // 9. Fast Cell-Matrix -> Monospace DOM Serializer
  // ---------------------------------------------------------------------------
  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function isFixedCellGlyph(code) {
    // Unicode Braille Patterns (U+2800..U+28FF) can have variable fallback advance
    // widths on some systems; lock each Braille glyph to an exact 1ch cell box.
    return code >= 0x2800 && code <= 0x28ff;
  }

  function serializeRowHtml(cells, bgColor) {
    let html = `<span class="tui-row" style="background:${bgColor}">`;
    let i = 0;
    const len = cells.length;

    while (i < len) {
      const cell = cells[i];
      const code = cell.ch.charCodeAt(0);
      if (isFixedCellGlyph(code)) {
        const cls = cell.glow ? 'tui-glyph tui-glyph--glow' : 'tui-glyph';
        const style = cell.fg ? ` style="color:${cell.fg}"` : '';
        html += `<span class="${cls}"${style}>${cell.ch}</span>`;
        i++;
        continue;
      }

      // Batch consecutive cells sharing exact fg, bold, action, and non-braille
      const fg = cell.fg;
      const bold = cell.bold;
      const action = cell.action;
      const glow = cell.glow;
      let run = cell.ch;
      i++;
      while (i < len) {
        const next = cells[i];
        if (
          next.fg === fg &&
          next.bold === bold &&
          next.action === action &&
          next.glow === glow &&
          !isFixedCellGlyph(next.ch.charCodeAt(0))
        ) {
          run += next.ch;
          i++;
        } else {
          break;
        }
      }

      const escaped = escapeHtml(run);
      const attrs = [];
      const classes = [];
      if (action) {
        classes.push('tui-hit');
        attrs.push(`data-tui-action="${action}"`);
      }
      if (bold) classes.push('tui-b');
      if (glow) classes.push('tui-cursor');
      if (classes.length) attrs.push(`class="${classes.join(' ')}"`);
      if (fg) attrs.push(`style="color:${fg}"`);

      if (attrs.length) {
        html += `<span ${attrs.join(' ')}>${escaped}</span>`;
      } else {
        html += escaped;
      }
    }

    html += '</span>';
    return html;
  }

  // ---------------------------------------------------------------------------
  // 10. Measure Character Grid & Render Screen
  // ---------------------------------------------------------------------------
  let screenPre = null;

  function ensureScreen() {
    if (!screenPre) {
      screenPre = document.createElement('pre');
      screenPre.className = 'tui-screen';
      screenPre.setAttribute('aria-live', 'off');
      host.innerHTML = '';
      host.appendChild(screenPre);
    }
    return screenPre;
  }

  function measureCols() {
    const el = ensureScreen();
    const availWidth = host.clientWidth;
    if (availWidth <= 0) return;

    const probe = document.createElement('span');
    probe.className = 'tui-probe';
    probe.textContent = 'M'.repeat(100);
    el.appendChild(probe);
    const charWidth = probe.getBoundingClientRect().width / 100;
    probe.remove();

    if (charWidth > 0) {
      const fitCols = Math.floor((availWidth - 2) / charWidth);
      const nextCols = Math.max(40, Math.min(118, fitCols));
      if (nextCols !== state.cols) {
        state.cols = nextCols;
      }
    }
  }

  function syncChrome() {
    if (panelEl) {
      panelEl.classList.toggle('is-focused', state.focused);
      panelEl.classList.toggle('is-shell', state.mode === 'shell');
    }
    if (titleEl) {
      if (state.mode === 'shell') {
        titleEl.textContent = state.cols < 64 ? 'zsh — lynxpace' : 'zsh — ~/projects/lynxpace';
      } else {
        titleEl.textContent = state.cols < 64 ? 'lynxpace' : 'lynxpace — live';
      }
    }
    if (dimsEl) {
      dimsEl.textContent = `${state.cols}×${state.displayRows}`;
    }
    if (focusPillEl) {
      if (state.mode === 'shell') {
        focusPillEl.textContent = state.focused ? 'SHELL' : 'EXITED';
      } else if (state.focused) {
        focusPillEl.textContent = state.muted ? 'KEYS · MUTED' : 'KEYS ACTIVE';
      } else {
        focusPillEl.textContent = state.cols < 64 ? 'TAP KEYS' : 'CLICK FOR KEYS';
      }
    }
  }

  function render() {
    const el = ensureScreen();
    const targetRows = getTargetRows();
    let frameRows;
    if (state.mode === 'shell') {
      frameRows = buildShellFrameRows(state.cols, targetRows);
      const total = frameRows.length;
      state.displayRows = total;
      let html = '';
      for (let r = 0; r < total; r++) {
        html += serializeRowHtml(frameRows[r], 'rgb(18,22,29)');
      }
      el.innerHTML = html;
    } else {
      frameRows = buildHudFrameRows(state.cols, targetRows);
      const total = frameRows.length;
      state.displayRows = total;
      let html = '';
      for (let r = 0; r < total; r++) {
        html += serializeRowHtml(frameRows[r], rowBgCss(r, total));
      }
      el.innerHTML = html;
    }
    syncChrome();
  }

  // ---------------------------------------------------------------------------
  // 11. Interactive Actions (mirrors src/tui/hud.ts)
  // ---------------------------------------------------------------------------
  function switchTab(tab) {
    state.activeTab = tab;
    render();
  }

  function moveSelection(delta) {
    if (state.activeTab === 'live') {
      state.selectedSessionIdx = (state.selectedSessionIdx + delta + sessions.length) % sessions.length;
    } else if (state.activeTab === 'history') {
      state.selectedHistoryIdx =
        (state.selectedHistoryIdx + delta + recentRuns.length) % recentRuns.length;
    } else if (state.activeTab === 'models') {
      const count = models.length + 1;
      state.selectedModelIdx = (state.selectedModelIdx + delta + count) % count;
    }
    render();
  }

  function simulateDownloadTier(tier, onComplete) {
    const totalMb = tier.sizeMb;
    const steps = [
      { delay: 0, msg: `Connecting to checkpoint mirror for ${tier.hfFilename} (${tier.downloadSize})...` },
      { delay: 420, msg: `Downloading ${tier.hfFilename}: ${(totalMb * 0.24).toFixed(1)}/${totalMb.toFixed(1)} MB (24%)` },
      { delay: 860, msg: `Downloading ${tier.hfFilename}: ${(totalMb * 0.61).toFixed(1)}/${totalMb.toFixed(1)} MB (61%)` },
      { delay: 1300, msg: `Downloading ${tier.hfFilename}: ${totalMb.toFixed(1)}/${totalMb.toFixed(1)} MB (100%)` },
      { delay: 1680, msg: `Verifying weights & registering ${tier.displayName}...` },
    ];
    for (const s of steps) {
      downloadTimers.push(
        setTimeout(() => {
          state.statusBanner = s.msg;
          render();
        }, s.delay)
      );
    }
    downloadTimers.push(
      setTimeout(() => {
        tier.installed = true;
        onComplete();
      }, 2050)
    );
  }

  function activateSelectedModel() {
    if (state.modelBusy) return;
    const idx = state.selectedModelIdx;

    // Install all three
    if (idx >= models.length) {
      const missing = models.filter((m) => !m.installed);
      if (missing.length === 0) {
        setActiveModelId('lite');
        state.statusBanner = 'All 3 lynxhorizon-1 models are already installed. Active set to lite.';
        render();
        return;
      }

      state.modelBusy = true;
      state.statusBanner = 'Starting download of all 3 lynxhorizon-1 models (~4.0 GB total)...';
      render();

      let i = 0;
      const runNext = () => {
        if (i >= missing.length) {
          setActiveModelId('lite');
          state.modelBusy = false;
          state.statusBanner =
            'Installed all 3 lynxhorizon-1 models (lite, flash, pro). Active default set to lite.';
          render();
          return;
        }
        const m = missing[i++];
        simulateDownloadTier(m, runNext);
      };
      runNext();
      return;
    }

    const selected = models[idx];
    if (selected.installed) {
      setActiveModelId(selected.id);
      state.statusBanner = `Switched active model to ${selected.displayName}.`;
      render();
      return;
    }

    state.modelBusy = true;
    state.statusBanner = `Starting setup for ${selected.displayName}...`;
    render();

    simulateDownloadTier(selected, () => {
      setActiveModelId(selected.id);
      state.modelBusy = false;
      state.statusBanner = `Installed ${selected.displayName} (${selected.hfFilename} only) and set as active model.`;
      render();
    });
  }

  function enterShell() {
    clearDownloadTimers();
    state.modelBusy = false;
    state.mode = 'shell';
    state.shellInput = '';
    state.shellHistory = [];
    render();
  }

  function relaunchTui(targetTab = 'live') {
    state.mode = 'tui';
    state.activeTab = targetTab;
    state.shellInput = '';
    render();
  }

  function runShellCommand(raw) {
    const cmd = raw.trim();
    const echo = concatCells(
      seg('~/projects/lynxpace', COLORS.iceCore, { bold: true }),
      seg(' $ ', COLORS.muted),
      seg(cmd || 'lynxpace', COLORS.white)
    );
    state.shellHistory.push(echo);

    if (!cmd || cmd === 'lynxpace' || cmd.startsWith('npx') || cmd === 'lynxpace --demo') {
      relaunchTui('live');
      return;
    }
    if (cmd.includes('models')) {
      relaunchTui('models');
      return;
    }
    if (cmd.includes('history')) {
      relaunchTui('history');
      return;
    }
    if (cmd === 'clear') {
      state.shellHistory = [];
      state.shellInput = '';
      render();
      return;
    }
    if (cmd === 'help') {
      state.shellHistory.push(
        seg('Commands: lynxpace | lynxpace models | lynxpace history | clear', COLORS.secondary)
      );
      state.shellInput = '';
      render();
      return;
    }

    state.shellHistory.push(
      seg(`zsh: command not found: ${cmd.split(/\s+/)[0]}  (try "lynxpace" or press Enter)`, COLORS.roseSoft)
    );
    state.shellInput = '';
    render();
  }

  function handleAction(action) {
    if (!action) return;
    if (action.startsWith('tab:')) {
      switchTab(action.slice(4));
      return;
    }
    if (action.startsWith('session:')) {
      const idx = Number(action.slice(8));
      if (state.selectedSessionIdx === idx) {
        state.inspectSession = !state.inspectSession;
      } else {
        state.selectedSessionIdx = idx;
        state.inspectSession = true;
      }
      render();
      return;
    }
    if (action.startsWith('history:')) {
      state.selectedHistoryIdx = Number(action.slice(8)) || 0;
      render();
      return;
    }
    if (action.startsWith('model:')) {
      const idx = Number(action.slice(6)) || 0;
      if (state.selectedModelIdx === idx) {
        activateSelectedModel();
      } else {
        state.selectedModelIdx = idx;
        render();
      }
      return;
    }
    if (action === 'key:down') {
      moveSelection(1);
      return;
    }
    if (action === 'key:enter') {
      if (state.activeTab === 'live') {
        state.inspectSession = !state.inspectSession;
        render();
      } else if (state.activeTab === 'models') {
        activateSelectedModel();
      }
      return;
    }
    if (action === 'key:tab') {
      const next = (TABS.indexOf(state.activeTab) + 1) % TABS.length;
      switchTab(TABS[next]);
      return;
    }
    if (action === 'key:mute') {
      state.muted = !state.muted;
      render();
      return;
    }
    if (action === 'key:quit') {
      enterShell();
      return;
    }
    if (action === 'shell:relaunch') {
      relaunchTui('live');
      return;
    }
    if (action === 'shell:models') {
      relaunchTui('models');
    }
  }

  // ---------------------------------------------------------------------------
  // 12. DOM Event Wiring (Keyboard + Click + ResizeObserver)
  // ---------------------------------------------------------------------------
  host.addEventListener('focus', () => {
    state.focused = true;
    syncChrome();
  });

  host.addEventListener('blur', () => {
    state.focused = false;
    syncChrome();
  });

  host.addEventListener('click', (evt) => {
    // Focus without causing unwanted scroll jump
    if (document.activeElement !== host) {
      host.focus({ preventScroll: true });
    }
    const target = evt.target instanceof Element ? evt.target.closest('[data-tui-action]') : null;
    if (target) {
      handleAction(target.getAttribute('data-tui-action'));
      return;
    }
    if (state.mode === 'shell') {
      relaunchTui('live');
    }
  });

  host.addEventListener('keydown', (evt) => {
    if (state.mode === 'shell') {
      if (evt.key === 'Enter') {
        evt.preventDefault();
        runShellCommand(state.shellInput);
        return;
      }
      if (evt.key === 'Backspace') {
        evt.preventDefault();
        state.shellInput = state.shellInput.slice(0, -1);
        render();
        return;
      }
      if (evt.key === 'c' && evt.ctrlKey) {
        evt.preventDefault();
        state.shellInput = '';
        render();
        return;
      }
      if (evt.key.length === 1 && !evt.ctrlKey && !evt.metaKey && !evt.altKey) {
        evt.preventDefault();
        if (state.shellInput.length < 48) {
          state.shellInput += evt.key;
          render();
        }
      }
      return;
    }

    const k = evt.key;
    if ((k === 'c' && evt.ctrlKey) || k === 'q' || k === 'Q') {
      evt.preventDefault();
      enterShell();
      return;
    }
    if (k === 'm' || k === 'M') {
      evt.preventDefault();
      state.muted = !state.muted;
      render();
      return;
    }
    if (k === '1') {
      evt.preventDefault();
      switchTab('live');
      return;
    }
    if (k === '2') {
      evt.preventDefault();
      switchTab('history');
      return;
    }
    if (k === '3') {
      evt.preventDefault();
      switchTab('models');
      return;
    }
    if (k === 'Tab') {
      evt.preventDefault();
      const dir = evt.shiftKey ? -1 : 1;
      const next = (TABS.indexOf(state.activeTab) + dir + TABS.length) % TABS.length;
      switchTab(TABS[next]);
      return;
    }
    if (k === 'ArrowRight' || k === 'l' || k === 'L') {
      evt.preventDefault();
      const next = (TABS.indexOf(state.activeTab) + 1) % TABS.length;
      switchTab(TABS[next]);
      return;
    }
    if (k === 'ArrowLeft' || k === 'h' || k === 'H') {
      evt.preventDefault();
      const prev = (TABS.indexOf(state.activeTab) - 1 + TABS.length) % TABS.length;
      switchTab(TABS[prev]);
      return;
    }
    if (k === 'ArrowUp' || k === 'k' || k === 'K') {
      evt.preventDefault();
      moveSelection(-1);
      return;
    }
    if (k === 'ArrowDown' || k === 'j' || k === 'J') {
      evt.preventDefault();
      moveSelection(1);
      return;
    }
    if (k === 'Escape') {
      evt.preventDefault();
      if (state.activeTab === 'live' && state.inspectSession) {
        state.inspectSession = false;
        render();
      } else if (state.activeTab !== 'live') {
        switchTab('live');
      } else {
        host.blur();
      }
      return;
    }
    if (k === 'Enter' || k === ' ') {
      evt.preventDefault();
      if (state.activeTab === 'live') {
        state.inspectSession = !state.inspectSession;
        render();
      } else if (state.activeTab === 'models') {
        activateSelectedModel();
      }
      return;
    }
    if ((k === 'd' || k === 'D') && state.activeTab === 'models') {
      evt.preventDefault();
      activateSelectedModel();
    }
  });

  // ---------------------------------------------------------------------------
  // 13. Live Telemetry Tick Loop & Responsive Resize Observer
  // ---------------------------------------------------------------------------
  function tickSessions() {
    if (document.hidden || state.mode !== 'tui') return;

    for (let i = 0; i < sessions.length; i++) {
      const s = sessions[i];
      if (s.status === 'done') {
        s.doneHoldTicks++;
        if (s.doneHoldTicks >= 3) {
          // Cycle smoothly into a fresh run so the live preview stays active
          const seed = INITIAL_SESSIONS[i];
          s.status = 'running';
          s.etaStatus = seed.etaStatus;
          s.etaReason = seed.etaReason;
          s.progressPct = 22;
          s.etaSeconds = Math.max(68, seed.etaSeconds);
          s.etaRange = [Math.round(s.etaSeconds * 0.68), Math.round(s.etaSeconds * 1.48)];
          s.deltaSeconds = 0;
          s.elapsedMs = 34_000;
          s.remainingTokens = Math.max(1800, seed.remainingTokens);
          s.remainingSteps = Math.max(4, seed.remainingSteps);
          s.doneHoldTicks = 0;
        }
        continue;
      }

      s.elapsedMs += 2000;
      s.phaseDurations.coding += 1200;
      s.phaseDurations.commands += 800;

      if (s.etaSeconds <= 3) {
        s.status = 'done';
        s.etaStatus = 'done';
        s.progressPct = 100;
        s.etaSeconds = 0;
        s.remainingTokens = 0;
        s.remainingSteps = 0;
        s.doneHoldTicks = 0;
      } else {
        s.etaSeconds = Math.max(2, s.etaSeconds - 2);
        s.etaRange = [
          Math.max(2, s.etaRange[0] - 2),
          Math.max(s.etaRange[0] + 6, s.etaRange[1] - 2),
        ];
        s.remainingTokens = Math.max(80, Math.round(s.remainingTokens - s.liveTokPerS * 1.1));
        if (s.etaSeconds % 18 === 0 && s.remainingSteps > 1) {
          s.remainingSteps--;
          s.toolCalls++;
        }
        s.progressPct = Math.min(98, s.progressPct + 1);
      }
    }

    if (state.activeTab === 'live') {
      render();
    } else {
      const maxEtaSec = Math.max(0, ...sessions.map((s) => (s.status === 'done' ? 0 : s.etaSeconds)));
      if (allDoneBadgeEl) allDoneBadgeEl.textContent = formatWallClock(maxEtaSec * 1000);
    }
  }

  measureCols();
  render();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      measureCols();
      render();
    });
  }

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => {
      measureCols();
      render();
    });
    ro.observe(host);
  } else {
    window.addEventListener('resize', () => {
      measureCols();
      render();
    });
  }

  setInterval(tickSessions, 2000);
})();
