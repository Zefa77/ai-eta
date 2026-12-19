/* ==========================================================================
   Lynxpace — Arctic Ice WebGL2 Shader Hero + Interactive Bento Telemetry
   ========================================================================== */

(() => {
  // 1. Floating header scroll state + hide scroll cue once scrolled
  const header = document.getElementById('site-header');
  const scrollCue = document.querySelector('.shader-hero__scroll-cue');
  if (header || scrollCue) {
    const syncHeader = () => {
      const scrolled = window.scrollY > 36;
      if (header) header.classList.toggle('is-scrolled', scrolled);
      if (scrollCue) scrollCue.classList.toggle('is-hidden', scrolled);
    };
    syncHeader();
    window.addEventListener('scroll', syncHeader, { passive: true });
  }

  // 2. Animated WebGL2 Shader Hero — Arctic Ice-Cyan & Midnight Obsidian
  function initShaderHero() {
    const canvas = document.getElementById('shader-hero-canvas');
    if (!canvas) return;
    const gl = canvas.getContext('webgl2');
    if (!gl) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const vertexSrc = `#version 300 es
precision highp float;
in vec4 position;
void main(){gl_Position=position;}`;

    const fragmentSrc = `#version 300 es
precision highp float;
out vec4 O;
uniform vec2 resolution;
uniform float time;
#define FC gl_FragCoord.xy
#define T time
#define R resolution
#define MN min(R.x,R.y)

float rnd(vec2 p) {
  p=fract(p*vec2(12.9898,78.233));
  p+=dot(p,p+34.56);
  return fract(p.x*p.y);
}

float noise(in vec2 p) {
  vec2 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
  float a=rnd(i), b=rnd(i+vec2(1,0)), c=rnd(i+vec2(0,1)), d=rnd(i+1.);
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y);
}

float fbm(vec2 p) {
  float t=.0, a=1.; mat2 m=mat2(1.,-.5,.2,1.2);
  for (int i=0; i<5; i++) {
    t+=a*noise(p);
    p*=2.*m;
    a*=.5;
  }
  return t;
}

float clouds(vec2 p) {
  float d=1., t=.0;
  for (float i=.0; i<3.; i++) {
    float a=d*fbm(i*10.+p.x*.2+.2*(1.+i)*p.y+d+i*i+p);
    t=mix(t,d,a);
    d=a;
    p*=2./(i+1.);
  }
  return t;
}

void main(void) {
  vec2 uv=(FC-.5*R)/MN, st=uv*vec2(2,1);
  vec3 col=vec3(0);
  float bg=clouds(vec2(st.x+T*.45,-st.y));
  uv*=1.-.28*(sin(T*.2)*.5+.5);
  for (float i=1.; i<12.; i++) {
    uv+=.1*cos(i*vec2(.1+.01*i, .8)+i*i+T*.48+.1*uv.x);
    vec2 p=uv;
    float d=length(p);
    col+=.00125/d*(cos(sin(i)*vec3(0.35,0.40,0.48))+1.);
    float b=noise(i+p+bg*1.731);
    col+=.002*b/length(max(p,vec2(b*p.x*.02,p.y)));
    col=mix(col,vec3(bg*.20,bg*.22,bg*.25),d);
  }
  O=vec4(col,1);
}`;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, vertexSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragmentSrc);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, -1, -1, 1, 1, 1, -1]), gl.STATIC_DRAW);

    const pos = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, 'resolution');
    const uTime = gl.getUniformLocation(program, 'time');

    function resize() {
      const dpr = Math.max(1, 0.5 * (window.devicePixelRatio || 1));
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    resize();
    window.addEventListener('resize', resize);

    function render(now) {
      gl.clearColor(0.02, 0.03, 0.045, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, now * 1e-3);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!reducedMotion) requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
  }

  initShaderHero();

  // 2b. Kinetic Departure-Board Hero Headline + Synchronized Flight-Path Rail
  function initHeroKineticHeadline() {
    const slot = document.getElementById('hero-agent-slot');
    const railAgent = document.getElementById('hero-rail-agent');
    const railFill = document.getElementById('hero-rail-fill');
    const railEta = document.getElementById('hero-rail-eta');
    const heroEl = document.getElementById('top');
    if (!slot) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const states = [
      { word: 'AI', agent: 'Antigravity', pct: 74, eta: 'Est. 75s', color: '#818cf8' },
      { word: 'Claude', agent: 'Claude Code', pct: 86, eta: 'Est. 42s', color: '#e07a5f' },
      { word: 'Codex', agent: 'Codex CLI', pct: 58, eta: 'Est. 2m 10s', color: '#10b981' },
      { word: 'OpenCode', agent: 'OpenCode', pct: 67, eta: 'Est. 1m 25s', color: '#60a5fa' },
      { word: 'Windsurf', agent: 'Windsurf', pct: 49, eta: 'Est. 2m 40s', color: '#2dd4bf' },
      { word: 'Cline', agent: 'Cline', pct: 81, eta: 'Est. 50s', color: '#c084fc' },
    ];
    const railEl = document.getElementById('hero-flight-rail');
    function applyBrandColor(color) {
      slot.style.setProperty('--slot-color', color);
      if (railEl) railEl.style.setProperty('--slot-color', color);
    }
    applyBrandColor(states[0].color);

    function measureWordWidth(word) {
      const probe = document.createElement('span');
      probe.className = 'hero-slot__word';
      probe.style.visibility = 'hidden';
      probe.style.pointerEvents = 'none';
      probe.style.transform = 'none';
      probe.style.transition = 'none';
      probe.textContent = word;
      slot.appendChild(probe);
      const fontSize = parseFloat(getComputedStyle(slot).fontSize) || 64;
      const pad = Math.round(fontSize * 0.36);
      const w = Math.ceil(probe.getBoundingClientRect().width + pad);
      probe.remove();
      return w;
    }

    let idx = 0;
    let heroVisible = true;
    slot.style.width = `${measureWordWidth(states[0].word)}px`;

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        slot.style.width = `${measureWordWidth(states[idx].word)}px`;
      });
    }

    if (reducedMotion) return;

    if ('IntersectionObserver' in window && heroEl) {
      const io = new IntersectionObserver(
        (entries) => {
          heroVisible = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.1 }
      );
      io.observe(heroEl);
    }

    function advance() {
      if (document.hidden || !heroVisible) return;
      idx = (idx + 1) % states.length;
      const next = states[idx];

      const prevWord = slot.querySelector('.hero-slot__word.is-current');
      const nextWord = document.createElement('span');
      nextWord.className = 'hero-slot__word is-entering';
      nextWord.textContent = next.word;
      slot.appendChild(nextWord);

      // Smoothly animate slot width + brand accent color to fit the incoming agent name
      slot.style.width = `${measureWordWidth(next.word)}px`;
      applyBrandColor(next.color);

      requestAnimationFrame(() => {
        if (prevWord) {
          prevWord.classList.remove('is-current');
          prevWord.classList.add('is-leaving');
          setTimeout(() => prevWord.remove(), 480);
        }
        nextWord.classList.remove('is-entering');
        nextWord.classList.add('is-current');
      });

      if (railAgent) railAgent.textContent = next.agent;
      if (railFill) railFill.style.width = `${next.pct}%`;
      if (railEta) railEta.textContent = `${next.pct}% · ${next.eta}`;
    }

    window.addEventListener('resize', () => {
      slot.style.width = `${measureWordWidth(states[idx].word)}px`;
    });

    setInterval(advance, 2600);
  }

  initHeroKineticHeadline();

  // 3. Interactive Multi-Agent TUI Preview (matches src/tui/renderer.ts + agent-eta schema)
  const mockSessions = [
    {
      tool: 'Antigravity',
      chat: 'Wire agent-eta lite provider',
      model: 'gemini-4-neon-medium',
      repo: 'lynxpace',
      etaStatus: 'fixing errors',
      etaReason: 'resolving test failure in etaProvider.ts',
      pct: 74,
      etaSec: 75,
      etaLow: 50,
      etaHigh: 115,
      deltaSec: 24,
      estCostUsd: 0.06,
      elapsedSec: 184,
      remTokens: 2400,
      remSteps: 5,
      tokPerS: 52.0,
      toolS: 2.4,
      phases: 'Think 18% · Read 22% · Code 42% · Cmd 18%',
    },
    {
      tool: 'Codex CLI',
      chat: 'Optimize JSONL tail reader',
      model: 'gpt-6',
      repo: 'lynxpace',
      etaStatus: 'verifying',
      etaReason: 'running final checks & summary',
      pct: 84,
      etaSec: 26,
      etaLow: 15,
      etaHigh: 42,
      deltaSec: -18,
      estCostUsd: 0.02,
      elapsedSec: 142,
      remTokens: 820,
      remSteps: 2,
      tokPerS: 54.5,
      toolS: 2.1,
      phases: 'Think 14% · Read 18% · Code 44% · Cmd 24%',
    },
    {
      tool: 'Claude Code',
      chat: 'Refine Snow Country gradient',
      model: 'claude-sonnet-4-5',
      repo: 'lynxpace',
      etaStatus: 'reading',
      etaReason: 'inspecting repo context & tests',
      pct: 38,
      etaSec: 108,
      etaLow: 64,
      etaHigh: 175,
      deltaSec: 0,
      estCostUsd: 0.07,
      elapsedSec: 88,
      remTokens: 3600,
      remSteps: 7,
      tokPerS: 46.2,
      toolS: 2.7,
      phases: 'Think 26% · Read 46% · Code 20% · Cmd 8%',
    },
  ];

  const mockHistory = [
    { tool: 'Antigravity', chat: 'Build interactive TUI tabs', model: 'gemini-4-neon-medium', dur: '3m 12s', acc: '✓ 94%', tools: 14 },
    { tool: 'Claude Code', chat: 'Add agent-eta model downloader', model: 'claude-sonnet-4-5', dur: '4m 48s', acc: '✓ 91%', tools: 19 },
    { tool: 'Codex CLI', chat: 'Fix CRLF tail reader edge case', model: 'gpt-6', dur: '1m 55s', acc: '✓ 96%', tools: 8 },
    { tool: 'Cursor', chat: 'Polish vector lynx logo SVG', model: 'claude-sonnet-4-5', dur: '2m 34s', acc: '88%', tools: 11 },
  ];

  const mockModels = [
    {
      id: 'lite',
      name: 'lynxhorizon-1 lite',
      badge: '★ RECOMMENDED',
      desc: 'BGE-small + XGBoost · CPU only (~4 MB + ~130 MB embedder)',
      stats: 'Med 23.8s · ETA MAE 93.1s · Tok 4,028 · Step 5.74 · 50ms CPU',
      note: 'Best overall on 5,104 held-out traces; bundled in agent-eta (no .pth download).',
      cmd: 'lynxpace models install lite',
      sourceLabel: 'github.com/notnotnotnoone/agent-eta',
      sourceHref: 'https://github.com/notnotnotnoone/agent-eta',
    },
    {
      id: 'flash',
      name: 'lynxhorizon-1 flash',
      badge: '○ OPTIONAL GPU',
      desc: 'RWKV-7 0.4B LoRA · downloads ONLY rwkv-0.4b.pth (~0.9 GB)',
      stats: 'Med 25.0s · ETA MAE 107.9s · Tok 4,513 · Step 8.15 · 1.23s GPU',
      note: 'Optional single-file GPU model — higher error than Lite.',
      cmd: 'lynxpace models install flash',
      sourceLabel: 'notnotnotnoone/agent-eta',
      sourceHref: 'https://github.com/notnotnotnoone/agent-eta#results',
    },
    {
      id: 'pro',
      name: 'lynxhorizon-1 pro',
      badge: '○ OPTIONAL GPU',
      desc: 'RWKV-7 1.5B LoRA · downloads ONLY rwkv-1.5b.pth (~3.1 GB)',
      stats: 'Med 27.4s · ETA MAE 96.7s · Tok 4,073 · Step 6.57 · 1.26s GPU',
      note: 'Best on early turns (6,454 tok MAE), higher overall error than Lite for ~100x compute.',
      cmd: 'lynxpace models install pro',
      sourceLabel: 'notnotnotnoone/agent-eta',
      sourceHref: 'https://github.com/notnotnotnoone/agent-eta#results',
    },
  ];

  const tuiState = {
    tab: 'live',
    selectedSession: 0,
    inspect: true,
    selectedHistory: 0,
    activeModel: 'lite',
  };

  const LYNX_BRAILLE_ROWS = [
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

  const LYNX_TONE_ROWS = [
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

  const LYNX_BRAILLE_HTML = LYNX_BRAILLE_ROWS.map((row, rIdx) => {
    const tones = LYNX_TONE_ROWS[rIdx] || '';
    const t = rIdx / Math.max(1, LYNX_BRAILLE_ROWS.length - 1);
    const r = Math.round(184 + (92 - 184) * t);
    const g = Math.round(191 + (100 - 191) * t);
    const b = Math.round(200 + (110 - 200) * t);
    let html = '';
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (tones[i] === 'e') {
        html += `<span class="hud-lynx-glow">${ch}</span>`;
      } else {
        html += ch;
      }
    }
    return `<span class="hud-lynx-row" style="color:rgb(${r},${g},${b})">${html}</span>`;
  }).join('');

  function fmtElapsed(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }

  function fmtClockOffset(minutesFromNow) {
    const d = new Date(Date.now() + minutesFromNow * 60_000);
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function renderPreview() {
    const allDoneEl = document.getElementById('mock-all-done-time');
    const hudPre = document.getElementById('mock-hud-pre');
    if (!hudPre) return;

    const maxEtaMin = Math.max(...mockSessions.map((s) => s.etaSec / 60));
    const doneClock = fmtClockOffset(maxEtaMin);
    if (allDoneEl) allDoneEl.textContent = doneClock;

    const activeModelObj = mockModels.find((m) => m.id === tuiState.activeModel) || mockModels[0];

    const tabBtn = (id, label) =>
      `<button type="button" class="hud-tab-btn${tuiState.tab === id ? ' is-active' : ''}" data-tui-tab="${id}">${label}</button>`;

    let leftHtml = '';
    let rightHtml = '';

    if (tuiState.tab === 'live') {
      leftHtml = mockSessions
        .map((s, idx) => {
          const isSel = idx === tuiState.selectedSession;
          const barCols = 22;
          const filled = Math.round((s.pct / 100) * barCols);
          const barHtml = `<span class="hud-ice-bar">${'━'.repeat(filled)}</span><span class="hud-track">${'─'.repeat(barCols - filled)}</span>`;
          const deltaHtml =
            s.deltaSec > 0
              ? ` <span class="hud-rose">+${s.deltaSec}s</span>`
              : s.deltaSec < 0
                ? ` <span class="hud-green">${s.deltaSec}s</span>`
                : '';
          const statusCls = s.etaStatus === 'fixing errors' ? 'hud-rose' : 'hud-phase';
          const inspectorHtml =
            isSel && tuiState.inspect
              ? `<div class="hud-inspector">` +
                  `<div><span class="hud-ice">INSPECTING:</span> <span class="hud-white">${s.remTokens.toLocaleString()} tok</span> · <span class="hud-white">${s.remSteps} steps</span> · <span class="hud-phase">${s.tokPerS.toFixed(1)} tok/s</span> · <span class="hud-muted">${s.toolS.toFixed(1)}s/tool</span></div>` +
                  `<div><span class="hud-muted">Phases:</span> <span class="hud-sec">${s.phases}</span></div>` +
                `</div>`
              : '';
          return `
            <div class="hud-session hud-session--interactive${isSel ? ' is-selected' : ''}" data-tui-session="${idx}">
              <div class="hud-line">
                <span class="hud-title">${isSel ? '<span class="hud-ice">▸</span> ' : '  '}<strong>${s.tool}</strong> <span class="hud-muted">·</span> <span class="hud-sec">${s.chat}</span></span>
                <span class="hud-ice tabular-nums">${s.pct}%</span>
              </div>
              <div class="hud-line">
                <span class="hud-bar-text">${barHtml}</span>
                <span class="hud-eta tabular-nums"><span class="hud-white">${s.etaSec}s</span>${deltaHtml} <span class="hud-muted">[${s.etaLow}–${s.etaHigh}s] · $${s.estCostUsd.toFixed(2)}</span></span>
              </div>
              <div class="hud-line hud-line--sub">
                <span><span class="${statusCls}">${s.etaStatus}</span> <span class="hud-muted">· ${s.etaReason}</span></span>
                <span class="hud-muted">${s.model}</span>
              </div>
              ${inspectorHtml}
            </div>`;
        })
        .join('');

      rightHtml =
        `<pre class="hud-lynx-art" aria-label="Lynxpace ASCII Braille mascot">${LYNX_BRAILLE_HTML}</pre>` +
        `<div class="hud-summary tabular-nums">` +
          `<div><span class="hud-muted">ALL DONE BY</span> <strong class="hud-ice">${doneClock}</strong></div>` +
          `<div><strong class="hud-white">3</strong> <span class="hud-sec">running</span></div>` +
          `<div><strong class="hud-green">93%</strong> <span class="hud-muted">7d ETA accuracy</span></div>` +
          `<div><span class="hud-muted">ENGINE</span> <strong class="hud-ice">${activeModelObj.name}</strong></div>` +
        `</div>`;
    } else if (tuiState.tab === 'history') {
      leftHtml =
        `<div class="hud-section-kicker">RECENT COMPLETED SESSIONS (${mockHistory.length})</div>` +
        mockHistory
          .map((h, idx) => {
            const isSel = idx === tuiState.selectedHistory;
            return (
              `<div class="hud-list-row${isSel ? ' is-selected' : ''}" data-tui-history="${idx}">` +
                `<span>${isSel ? '<span class="hud-ice">▸</span> ' : '  '}<strong class="hud-white">${h.tool}</strong> <span class="hud-muted">·</span> <span class="hud-sec">${h.chat}</span></span>` +
                `<span class="tabular-nums"><span class="hud-white">${h.dur}</span> <span class="hud-muted">·</span> <span class="hud-green">${h.acc}</span></span>` +
              `</div>`
            );
          })
          .join('');
      const selRun = mockHistory[tuiState.selectedHistory] || mockHistory[0];
      rightHtml =
        `<div class="hud-detail-card">` +
          `<div class="hud-ice"><strong>RUN DETAILS</strong></div>` +
          `<div class="hud-white">${selRun.chat}</div>` +
          `<div class="hud-muted">${selRun.tool} · ${selRun.model}</div>` +
          `<div class="hud-sec">Duration: <strong class="hud-white">${selRun.dur}</strong> · Tools: <strong class="hud-white">${selRun.tools}</strong></div>` +
          `<div class="hud-green">ETA Accuracy: ${selRun.acc}</div>` +
        `</div>`;
    } else {
      leftHtml =
        `<div class="hud-section-kicker">AGENT-ETA MODELS (CLICK TO SELECT)</div>` +
        mockModels
          .map((m) => {
            const isActive = m.id === tuiState.activeModel;
            const badgeHtml = isActive
              ? `<span class="hud-green"><strong>● ACTIVE</strong></span>`
              : `<span class="hud-muted">${m.badge}</span>`;
            return (
              `<div class="hud-model-row${isActive ? ' is-selected' : ''}" data-tui-model="${m.id}">` +
                `<div class="hud-line">` +
                  `<span>${isActive ? '<span class="hud-ice">▸</span> ' : '  '}<strong class="hud-white">${m.name}</strong></span>` +
                  `${badgeHtml}` +
                `</div>` +
                `<div class="hud-line hud-line--sub"><span class="hud-sec">${m.desc}</span></div>` +
                `<div class="hud-line hud-line--sub"><span class="hud-muted">${m.stats}</span></div>` +
              `</div>`
            );
          })
          .join('');

      rightHtml =
        `<div class="hud-detail-card">` +
          `<div class="hud-ice"><strong>${activeModelObj.name.toUpperCase()}</strong></div>` +
          `<div class="hud-sec">${activeModelObj.stats}</div>` +
          `<div class="hud-muted" style="margin-top:6px;">${activeModelObj.note}</div>` +
          `<div class="hud-cmd-chip"><code>${activeModelObj.cmd}</code></div>` +
          `<div class="hud-muted" style="margin-top:8px;">Source: <a href="${activeModelObj.sourceHref}" target="_blank" rel="noopener" class="hud-ice">${activeModelObj.sourceLabel}</a></div>` +
        `</div>`;
    }

    hudPre.innerHTML =
      `<div class="hud-canvas">` +
        `<div class="hud-bar-head">` +
          `<span class="hud-head-left"><span class="hud-phase">◆</span> <strong class="hud-white">LYNX</strong><span class="hud-ice">PACE</span> <span class="hud-green hud-mode">● LIVE</span> <span class="hud-tabs">${tabBtn('live', '[1] Live')}${tabBtn('history', '[2] History')}${tabBtn('models', '[3] Models')}</span></span>` +
          `<span class="tabular-nums"><span class="hud-ice">ALL DONE BY ${doneClock}</span> <span class="hud-muted">· 3 running</span></span>` +
        `</div>` +
        `<div class="hud-cockpit">` +
          `<div class="hud-cockpit__left">${leftHtml}</div>` +
          `<div class="hud-cockpit__right">${rightHtml}</div>` +
        `</div>` +
        `<div class="hud-bar-foot">` +
          `<span class="hud-muted">[↑↓ Select] [Enter Inspect] [1/2/3 Tabs] [D Download Model] [M Mute] [Q Quit]</span>` +
          `<span class="hud-muted">agent-eta · ${activeModelObj.name}</span>` +
        `</div>` +
      `</div>`;
  }

  const hudPreEl = document.getElementById('mock-hud-pre');
  if (hudPreEl) {
    hudPreEl.addEventListener('click', (evt) => {
      const target = evt.target;
      if (!(target instanceof Element)) return;
      const tabEl = target.closest('[data-tui-tab]');
      if (tabEl) {
        tuiState.tab = tabEl.getAttribute('data-tui-tab') || 'live';
        renderPreview();
        return;
      }
      const sessEl = target.closest('[data-tui-session]');
      if (sessEl) {
        const idx = Number(sessEl.getAttribute('data-tui-session'));
        if (tuiState.selectedSession === idx) {
          tuiState.inspect = !tuiState.inspect;
        } else {
          tuiState.selectedSession = idx;
          tuiState.inspect = true;
        }
        renderPreview();
        return;
      }
      const histEl = target.closest('[data-tui-history]');
      if (histEl) {
        tuiState.selectedHistory = Number(histEl.getAttribute('data-tui-history')) || 0;
        renderPreview();
        return;
      }
      const modEl = target.closest('[data-tui-model]');
      if (modEl) {
        tuiState.activeModel = modEl.getAttribute('data-tui-model') || 'lite';
        renderPreview();
      }
    });
  }

  renderPreview();
  setInterval(() => {
    for (const s of mockSessions) {
      s.elapsedSec += 2;
      if (s.etaSec <= 6) {
        s.etaSec = 108;
        s.etaLow = 64;
        s.etaHigh = 175;
        s.pct = 24;
      } else {
        s.etaSec = Math.max(4, s.etaSec - 2);
        s.etaLow = Math.max(2, s.etaLow - 2);
        s.etaHigh = Math.max(s.etaLow + 6, s.etaHigh - 2);
        s.pct = Math.min(96, s.pct + 1);
      }
    }
    renderPreview();
  }, 2200);

  // Dashboard / HUD toggle
  const previewTabs = document.querySelectorAll('[data-preview]');
  const webPanel = document.getElementById('preview-web-panel');
  const hudPanel = document.getElementById('preview-hud-panel');
  previewTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      previewTabs.forEach((t) => {
        t.classList.remove('is-active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('is-active');
      tab.setAttribute('aria-selected', 'true');
      const mode = tab.getAttribute('data-preview');
      if (webPanel && hudPanel) {
        webPanel.hidden = mode !== 'web';
        hudPanel.hidden = mode !== 'hud';
      }
    });
  });

  // 4. One-Command Terminal Launcher Tabs + Copy
  const installModes = {
    live: {
      cmd: 'npx github:Zefa77/lynxpace',
      hint: 'Launches the live Snow Country Terminal HUD and backfills your last 50 runs per tool into ~/.lynxpace/history.db.',
    },
    global: {
      cmd: 'npm i -g github:Zefa77/lynxpace',
      hint: 'Installs the lynxpace CLI globally so you can run lynxpace from any repo.',
    },
  };

  const installTabs = document.querySelectorAll('[data-install]');
  installTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const cfg = installModes[tab.getAttribute('data-install')];
      if (!cfg) return;
      installTabs.forEach((t) => {
        t.classList.remove('is-active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('is-active');
      tab.setAttribute('aria-selected', 'true');
      const cmdEl = document.getElementById('install-cmd');
      const hintEl = document.getElementById('install-hint');
      if (cmdEl) cmdEl.textContent = cfg.cmd;
      if (hintEl) hintEl.textContent = cfg.hint;
    });
  });

  function wireCopy(btn, getText) {
    if (!btn) return;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(getText());
        const prev = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = prev; }, 1600);
      } catch {
        // Ignore clipboard unavailability
      }
    });
  }

  wireCopy(document.getElementById('install-copy-btn'), () => {
    const el = document.getElementById('install-cmd');
    return el ? el.textContent.trim() : '';
  });

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    wireCopy(btn, () => btn.getAttribute('data-copy') || '');
  });

  // 5. Interactive Benchmark Tabs & Model Download Chooser (lynxhorizon-1 only)
  (function initBenchmarkModelChooser() {
    const dock = document.getElementById('bench-download-dock');
    const cmdEl = document.getElementById('bench-install-cmd');
    const summaryEl = document.getElementById('bench-pick-summary');
    const sizeEl = document.getElementById('bench-pick-size');
    const noteEl = document.getElementById('bench-pick-note');

    // Benchmark view tabs (Full Held-Out Split vs 100-Row Slice vs Frontier CLIs)
    const viewTabs = document.querySelectorAll('[data-bench-view]');
    const fullPanel = document.getElementById('bench-view-full');
    const frontierPanel = document.getElementById('bench-view-frontier');
    viewTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const view = tab.getAttribute('data-bench-view');
        viewTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        if (fullPanel) fullPanel.hidden = view !== 'full';
        if (frontierPanel) frontierPanel.hidden = view !== 'frontier';
      });
    });

    if (!dock || !cmdEl) return;

    const catalog = {
      lite: {
        name: 'lynxhorizon-1 lite',
        label: 'lynxhorizon-1 lite (Recommended · CPU)',
        cmd: 'npx github:Zefa77/lynxpace models install lite',
        gb: 0.004,
        sizeLabel: '~4 MB (+ ~130 MB embedder)',
        note: 'Lowest overall error on 5,104 held-out traces (23.8s median, 50.4ms on CPU) — zero GPU required.',
      },
      flash: {
        name: 'lynxhorizon-1 flash',
        label: 'lynxhorizon-1 flash (0.4B · GPU)',
        cmd: 'npx github:Zefa77/lynxpace models install flash',
        gb: 0.9,
        sizeLabel: '~0.9 GB (rwkv-0.4b.pth only)',
        note: 'Downloads ONLY rwkv-0.4b.pth (~0.9 GB). Measured negative result vs Lite, optional for GPU experimentation.',
      },
      pro: {
        name: 'lynxhorizon-1 pro (ep2)',
        label: 'lynxhorizon-1 pro ep2 (1.5B · GPU)',
        cmd: 'npx github:Zefa77/lynxpace models install pro',
        gb: 3.1,
        sizeLabel: '~3.1 GB (rwkv-1.5b.pth only)',
        note: 'Downloads ONLY rwkv-1.5b.pth (~3.1 GB). Best on early turns (6,454 token MAE), higher overall error than Lite.',
      },
      'pro-ep1': {
        name: 'lynxhorizon-1 pro (ep1)',
        label: 'lynxhorizon-1 pro ep1 (1.5B · 19.8s slice)',
        cmd: 'npx github:Zefa77/lynxpace models install pro --file rwkv-1.5b-ep1.pth',
        gb: 3.1,
        sizeLabel: '~3.1 GB (rwkv-1.5b-ep1.pth only)',
        note: 'Downloads ONLY the epoch-1 Pro checkpoint (~3.1 GB), which scored 19.8s median on the 100-row slice.',
      },
    };

    const order = ['lite', 'flash', 'pro', 'pro-ep1'];
    const selected = new Set(['lite']);
    const selectAllBtn = document.getElementById('bench-select-all-btn');

    function isAllThreeSelected() {
      return selected.has('lite') && selected.has('flash') && selected.has('pro') && !selected.has('pro-ep1');
    }

    function syncChooserUI() {
      const activeIds = order.filter((id) => selected.has(id));
      if (activeIds.length === 0) {
        selected.add('lite');
        activeIds.push('lite');
      }

      document.querySelectorAll('[data-pick-model]').forEach((el) => {
        const id = el.getAttribute('data-pick-model');
        const isOn = Boolean(id && selected.has(id));
        el.classList.toggle('is-picked', isOn);
        if (el.getAttribute('role') === 'checkbox') {
          el.setAttribute('aria-checked', String(isOn));
        }
        if (el.hasAttribute('aria-pressed')) {
          el.setAttribute('aria-pressed', String(isOn));
        }
      });

      const allThree = isAllThreeSelected();
      if (selectAllBtn) {
        selectAllBtn.classList.toggle('is-active', allThree);
        selectAllBtn.textContent = allThree ? 'All 3 Selected (Reset to Lite)' : 'Select All 3 (~4.0 GB)';
      }

      if (allThree) {
        if (summaryEl) summaryEl.textContent = 'All 3 lynxhorizon-1 models (lite + flash + pro)';
        if (sizeEl) sizeEl.textContent = '~4.0 GB total';
        if (noteEl) {
          noteEl.textContent =
            'Downloads lite, flash, and pro together so you can hot-swap anytime. Sets lite as your active default.';
        }
        cmdEl.textContent = 'npx github:Zefa77/lynxpace models install all';
      } else if (activeIds.length === 1) {
        const item = catalog[activeIds[0]];
        if (summaryEl) summaryEl.textContent = item.label;
        if (sizeEl) sizeEl.textContent = item.sizeLabel;
        if (noteEl) noteEl.textContent = item.note;
        cmdEl.textContent = item.cmd;
      } else {
        const items = activeIds.map((id) => catalog[id]);
        const totalGb = items.reduce((sum, item) => sum + item.gb, 0);
        if (summaryEl) {
          summaryEl.textContent = `${items.length} models selected: ${items.map((i) => i.name).join(' + ')}`;
        }
        if (sizeEl) {
          sizeEl.textContent =
            totalGb >= 0.1
              ? `~${totalGb.toFixed(1)} GB (${items.length} checkpoints)`
              : '~4 MB (+ ~130 MB embedder)';
        }
        if (noteEl) {
          noteEl.textContent =
            'Installs only the models you selected above — never pulls unselected checkpoints.';
        }
        cmdEl.textContent = items.map((i) => i.cmd).join(' && ');
      }
    }

    if (selectAllBtn) {
      selectAllBtn.addEventListener('click', () => {
        if (isAllThreeSelected()) {
          selected.clear();
          selected.add('lite');
        } else {
          selected.clear();
          selected.add('lite');
          selected.add('flash');
          selected.add('pro');
        }
        syncChooserUI();
      });
    }

    function toggleModel(id) {
      if (!catalog[id]) return;
      if (id === 'pro') selected.delete('pro-ep1');
      if (id === 'pro-ep1') selected.delete('pro');
      if (selected.has(id) && selected.size > 1) {
        selected.delete(id);
      } else {
        selected.add(id);
      }
      syncChooserUI();
    }

    document.querySelectorAll('[data-pick-model]').forEach((el) => {
      const id = el.getAttribute('data-pick-model');
      if (!id) return;
      el.addEventListener('click', () => toggleModel(id));
      if (el.tagName === 'TR') {
        el.addEventListener('keydown', (evt) => {
          if (evt.key === 'Enter' || evt.key === ' ') {
            evt.preventDefault();
            toggleModel(id);
          }
        });
      }
    });

    wireCopy(document.getElementById('bench-copy-btn'), () => cmdEl.textContent.trim());
    syncChooserUI();
  })();

  // 6. Live GitHub Star Count (Hero Pill)
  (async function initGitHubStars() {
    const countEl = document.getElementById('hero-github-stars');
    if (!countEl) return;

    const cacheKey = 'lynxpace-gh-stars';
    const formatStars = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));

    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed.count === 'number' && Date.now() - parsed.ts < 300000) {
          countEl.textContent = formatStars(parsed.count);
          countEl.hidden = false;
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    try {
      const res = await fetch('https://api.github.com/repos/Zefa77/lynxpace', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.stargazers_count === 'number') {
        countEl.textContent = formatStars(data.stargazers_count);
        countEl.hidden = false;
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ count: data.stargazers_count, ts: Date.now() }));
        } catch {
          // Ignore storage errors
        }
      }
    } catch {
      // Offline or rate-limited; keep star icon clean without a number
    }
  })();

  // 7. Scroll Reveal (eager rootMargin so anchor jumps never leave blank cards)
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const delay = Number(entry.target.getAttribute('data-reveal-delay') || 0);
            setTimeout(() => entry.target.classList.add('is-visible'), delay);
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 220px 0px' }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }
})();
