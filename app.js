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
      { word: 'OpenCode', agent: 'OpenCode', pct: 67, eta: 'Est. 1m 25s', color: '#38bdf8' },
      { word: 'Cursor', agent: 'Cursor', pct: 81, eta: 'Est. 50s', color: '#a78bfa' },
      { word: 'Windsurf', agent: 'Windsurf', pct: 49, eta: 'Est. 2m 40s', color: '#2dd4bf' },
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
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      probe.style.pointerEvents = 'none';
      probe.textContent = word;
      slot.appendChild(probe);
      const pad = parseFloat(getComputedStyle(slot).paddingLeft) * 2 + 6;
      const w = Math.ceil(probe.getBoundingClientRect().width + pad);
      probe.remove();
      return w;
    }

    let idx = 0;
    let heroVisible = true;
    slot.style.width = `${measureWordWidth(states[0].word)}px`;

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

  // 3. Live Multi-Agent Tracker Bento (matches src/tui/renderer.ts + LinkHorizon-1 schema)
  const mockSessions = [
    {
      tool: 'Antigravity',
      chat: 'Wire LinkHorizon-1 EtaProvider',
      model: 'gemini-4-neon-medium',
      etaStatus: 'editing',
      etaReason: 'editing implementation, checks pending',
      pct: 74,
      etaSec: 75,
      etaLow: 50,
      etaHigh: 115,
      deltaSec: 24,
      estCostUsd: 0.06,
      elapsedSec: 184,
    },
    {
      tool: 'Codex CLI',
      chat: 'Optimize JSONL tail reader',
      model: 'gpt-6',
      etaStatus: 'verifying',
      etaReason: 'running final checks & summary',
      pct: 84,
      etaSec: 26,
      etaLow: 15,
      etaHigh: 42,
      deltaSec: -18,
      estCostUsd: 0.02,
      elapsedSec: 142,
    },
    {
      tool: 'Claude Code',
      chat: 'Refine Snow Country gradient',
      model: 'claude-sonnet-4-5',
      etaStatus: 'reading',
      etaReason: 'inspecting repo context & tests',
      pct: 38,
      etaSec: 108,
      etaLow: 64,
      etaHigh: 175,
      deltaSec: 0,
      estCostUsd: 0.07,
      elapsedSec: 88,
    },
  ];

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

    const hudRows = mockSessions
      .map((s) => {
        const barCols = 22;
        const filled = Math.round((s.pct / 100) * barCols);
        const barHtml = `<span class="hud-ice-bar">${'━'.repeat(filled)}</span><span class="hud-track">${'─'.repeat(barCols - filled)}</span>`;
        const deltaHtml =
          s.deltaSec > 0
            ? ` <span class="hud-rose">+${s.deltaSec}s</span>`
            : s.deltaSec < 0
              ? ` <span class="hud-green">${s.deltaSec}s</span>`
              : '';
        return `
          <div class="hud-session">
            <div class="hud-line">
              <span class="hud-title"><strong>${s.tool}</strong> <span class="hud-muted">·</span> <span class="hud-sec">${s.chat}</span></span>
              <span class="hud-ice tabular-nums">${s.pct}%</span>
            </div>
            <div class="hud-line">
              <span class="hud-bar-text">${barHtml}</span>
              <span class="hud-eta tabular-nums"><span class="hud-white">${s.etaSec}s</span>${deltaHtml} <span class="hud-muted">[${s.etaLow}–${s.etaHigh}s] · $${s.estCostUsd.toFixed(2)}</span></span>
            </div>
            <div class="hud-line hud-line--sub">
              <span><span class="hud-phase">${s.etaStatus}</span> <span class="hud-muted">· ${s.etaReason}</span></span>
              <span class="hud-muted">${s.model}</span>
            </div>
          </div>`;
      })
      .join('');

    hudPre.innerHTML =
      `<div class="hud-canvas">` +
        `<div class="hud-bar-head">` +
          `<span><span class="hud-phase">◆</span> <strong class="hud-white">LYNX</strong><span class="hud-ice">PACE</span> <span class="hud-green hud-mode">● LIVE</span></span>` +
          `<span class="tabular-nums"><span class="hud-ice">ALL DONE BY ${doneClock}</span> <span class="hud-muted">· 3 running</span></span>` +
        `</div>` +
        `<div class="hud-cockpit">` +
          `<div class="hud-cockpit__left">${hudRows}</div>` +
          `<div class="hud-cockpit__right">` +
            `<pre class="hud-lynx-art" aria-label="Lynxpace ASCII Braille mascot">${LYNX_BRAILLE_HTML}</pre>` +
            `<div class="hud-summary tabular-nums">` +
              `<div><span class="hud-muted">ALL DONE BY</span> <strong class="hud-ice">${doneClock}</strong></div>` +
              `<div><strong class="hud-white">3</strong> <span class="hud-sec">running</span></div>` +
              `<div><strong class="hud-green">93%</strong> <span class="hud-muted">7d ETA accuracy</span></div>` +
              `<div><span class="hud-phase">Lv.5</span> <span class="hud-sec">Loop Runner</span> <span class="hud-muted">· 1.2h</span></div>` +
            `</div>` +
          `</div>` +
        `</div>` +
        `<div class="hud-bar-foot">` +
          `<span class="hud-muted">[M Mute]   [Q Quit]</span>` +
          `<span class="hud-muted">100% local · read-only</span>` +
        `</div>` +
      `</div>`;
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

  // 4. Interactive Pre-Run ETA Calculator + Synced Phase Breakdown Bento
  const toolLabels = {
    antigravity: 'ANTIGRAVITY',
    codex: 'CODEX CLI',
    'claude-code': 'CLAUDE CODE',
  };
  const sizeLabels = {
    quick: 'QUICK',
    medium: 'MEDIUM',
    long: 'LONG',
  };

  const calcMatrix = {
    antigravity: {
      quick: {
        range: '40s – 1m 30s',
        offsetMin: 2,
        totalSec: 68,
        confLevel: 'High confidence',
        confRuns: '42 local runs',
        mediumConf: false,
        phases: [20, 24, 38, 18],
      },
      medium: {
        range: '2 – 5 min',
        offsetMin: 4,
        totalSec: 210,
        confLevel: 'High confidence',
        confRuns: '28 local runs',
        mediumConf: false,
        phases: [22, 19, 41, 18],
      },
      long: {
        range: '10 – 16 min',
        offsetMin: 13,
        totalSec: 780,
        confLevel: 'Medium confidence',
        confRuns: '11 local runs',
        mediumConf: true,
        phases: [26, 17, 36, 21],
      },
    },
    codex: {
      quick: {
        range: '50s – 1m 45s',
        offsetMin: 2,
        totalSec: 78,
        confLevel: 'High confidence',
        confRuns: '35 local runs',
        mediumConf: false,
        phases: [18, 22, 42, 18],
      },
      medium: {
        range: '3 – 6 min',
        offsetMin: 5,
        totalSec: 264,
        confLevel: 'High confidence',
        confRuns: '24 local runs',
        mediumConf: false,
        phases: [21, 18, 39, 22],
      },
      long: {
        range: '12 – 18 min',
        offsetMin: 15,
        totalSec: 900,
        confLevel: 'Medium confidence',
        confRuns: '9 local runs',
        mediumConf: true,
        phases: [24, 16, 35, 25],
      },
    },
    'claude-code': {
      quick: {
        range: '1m 05s – 2m 00s',
        offsetMin: 2,
        totalSec: 92,
        confLevel: 'High confidence',
        confRuns: '31 local runs',
        mediumConf: false,
        phases: [25, 21, 37, 17],
      },
      medium: {
        range: '4 – 7 min',
        offsetMin: 6,
        totalSec: 325,
        confLevel: 'High confidence',
        confRuns: '19 local runs',
        mediumConf: false,
        phases: [27, 20, 36, 17],
      },
      long: {
        range: '14 – 22 min',
        offsetMin: 18,
        totalSec: 1080,
        confLevel: 'Medium confidence',
        confRuns: '8 local runs',
        mediumConf: true,
        phases: [30, 18, 33, 19],
      },
    },
  };

  function fmtDur(sec) {
    const s = Math.max(1, Math.round(sec));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem === 0 ? `${m}m` : `${m}m ${String(rem).padStart(2, '0')}s`;
  }

  let activeTool = 'antigravity';
  let activeSize = 'medium';

  function updateCalc() {
    const p = calcMatrix[activeTool]?.[activeSize];
    if (!p) return;
    const rangeEl = document.getElementById('calc-range-val');
    const metaEl = document.getElementById('calc-meta-val');
    const confEl = document.getElementById('calc-conf-val');
    if (rangeEl) rangeEl.textContent = p.range;
    if (metaEl) {
      metaEl.innerHTML = `Done around <strong>${fmtClockOffset(p.offsetMin)}</strong>`;
    }
    if (confEl) {
      confEl.innerHTML = `<span class="calc-conf__level${p.mediumConf ? ' is-medium' : ''}">${p.confLevel}</span><span class="calc-conf__runs">${p.confRuns}</span>`;
    }

    const phaseTag = document.getElementById('phase-context-tag');
    if (phaseTag) {
      phaseTag.textContent = `${toolLabels[activeTool] || 'AGENT'} · ${sizeLabels[activeSize] || 'RUN'}`;
    }

    const keys = ['thinking', 'reading', 'coding', 'commands'];
    keys.forEach((key, idx) => {
      const pct = p.phases[idx];
      const seg = document.getElementById(`phase-seg-${key}`);
      const timeEl = document.getElementById(`phase-time-${key}`);
      const pctEl = document.getElementById(`phase-pct-${key}`);
      if (seg) seg.style.width = `${pct}%`;
      if (timeEl) timeEl.textContent = fmtDur((p.totalSec * pct) / 100);
      if (pctEl) pctEl.textContent = `${pct}%`;
    });
  }

  updateCalc();
  const toolPills = document.querySelectorAll('#calc-tool-pills .calc-pill');
  toolPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      toolPills.forEach((p) => {
        p.classList.remove('is-active');
        p.setAttribute('aria-pressed', 'false');
      });
      pill.classList.add('is-active');
      pill.setAttribute('aria-pressed', 'true');
      activeTool = pill.getAttribute('data-tool') || 'antigravity';
      updateCalc();
    });
  });

  const calcPills = document.querySelectorAll('#calc-size-pills .calc-pill');
  calcPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      calcPills.forEach((p) => {
        p.classList.remove('is-active');
        p.setAttribute('aria-pressed', 'false');
      });
      pill.classList.add('is-active');
      pill.setAttribute('aria-pressed', 'true');
      activeSize = pill.getAttribute('data-size') || 'medium';
      updateCalc();
    });
  });

  // 5. One-Command Terminal Launcher Tabs + Copy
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
