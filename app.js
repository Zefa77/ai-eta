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
    col+=.00125/d*(cos(sin(i)*vec3(2.4,1.3,0.9))+1.);
    float b=noise(i+p+bg*1.731);
    col+=.002*b/length(max(p,vec2(b*p.x*.02,p.y)));
    col=mix(col,vec3(bg*.05,bg*.16,bg*.27),d);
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
      { word: 'AI', agent: 'Antigravity', pct: 74, eta: 'Est. 2m' },
      { word: 'Claude', agent: 'Claude Code', pct: 86, eta: 'Est. 1m' },
      { word: 'Codex', agent: 'Codex CLI', pct: 58, eta: 'Est. 3–4m' },
      { word: 'Gemini', agent: 'Gemini CLI', pct: 42, eta: 'Est. 4–6m' },
      { word: 'Cursor', agent: 'Cursor', pct: 91, eta: 'Est. <1m' },
    ];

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

      // Smoothly animate slot width to fit the incoming agent name
      slot.style.width = `${measureWordWidth(next.word)}px`;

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

  // 3. Live Multi-Agent Tracker Bento
  const mockSessions = [
    {
      tool: 'Antigravity',
      chat: 'Build adaptive ETA smoothing',
      model: 'gemini-4-neon-medium',
      phase: 'coding',
      task: 'Editing src/engine/estimator.ts',
      pct: 74,
      etaMin: 1,
      etaMax: 3,
      elapsedSec: 184,
    },
    {
      tool: 'Codex CLI',
      chat: 'Optimize JSONL tail reader',
      model: 'gpt-6',
      phase: 'commands',
      task: 'Running CRLF fixture suite',
      pct: 52,
      etaMin: 3,
      etaMax: 5,
      elapsedSec: 142,
    },
    {
      tool: 'Claude Code',
      chat: 'Refine Snow Country gradient',
      model: 'claude-sonnet-4-5',
      phase: 'reading',
      task: 'Reading src/tui/renderer.ts',
      pct: 31,
      etaMin: 5,
      etaMax: 8,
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
    const container = document.getElementById('preview-web-panel');
    const allDoneEl = document.getElementById('mock-all-done-time');
    const hudPre = document.getElementById('mock-hud-pre');
    if (!container) return;

    const maxEta = Math.max(...mockSessions.map((s) => s.etaMax));
    if (allDoneEl) allDoneEl.textContent = fmtClockOffset(maxEta);

    container.innerHTML =
      `<img src="assets/logo-transparent.png" alt="" class="tracker-watermark" aria-hidden="true" />` +
      mockSessions
        .map((s) => {
          const filled = Math.round((s.pct / 100) * 20);
          let segs = '';
          for (let i = 0; i < 20; i++) {
            let cls = 'seg';
            if (i < filled) {
              if (i === filled - 1) cls = 'seg seg--tip';
              else if (i >= filled - 6) cls = 'seg seg--core';
              else cls = 'seg seg--deep';
            }
            segs += `<span class="${cls}"></span>`;
          }
          return `
            <div class="tracker-row">
              <div class="tracker-row__top">
                <div class="tracker-row__id">
                  <span class="tracker-tool">${s.tool}</span>
                  <span class="tracker-chat">· ${s.chat}</span>
                </div>
                <span class="model-chip">${s.model}</span>
              </div>
              <div class="tracker-row__task">
                <span>${s.task}</span>
                <span class="tracker-pct tabular-nums">${s.pct}%</span>
              </div>
              <div class="seg-bar" aria-hidden="true">${segs}</div>
              <div class="tracker-row__meta tabular-nums">
                <span>Est. ${s.etaMin}–${s.etaMax} min left · Done around ${fmtClockOffset(s.etaMax)}</span>
                <span>Elapsed ${fmtElapsed(s.elapsedSec)}</span>
              </div>
            </div>`;
        })
        .join('');

    if (hudPre) {
      const doneClock = fmtClockOffset(maxEta);
      const hudRows = mockSessions
        .map((s) => {
          const barCols = 22;
          const filled = Math.round((s.pct / 100) * barCols);
          const barHtml = `<span class="hud-ice-bar">${'━'.repeat(filled)}</span><span class="hud-track">${'─'.repeat(barCols - filled)}</span>`;
          return `
            <div class="hud-session">
              <div class="hud-line">
                <span class="hud-title"><strong>${s.tool}</strong> <span class="hud-muted">·</span> <span class="hud-sec">${s.chat}</span></span>
                <span class="hud-ice tabular-nums">${s.pct}%</span>
              </div>
              <div class="hud-line">
                <span class="hud-bar-text">${barHtml}</span>
                <span class="hud-eta tabular-nums">${s.etaMin}–${s.etaMax}m left <span class="hud-muted">· ${fmtClockOffset(s.etaMax)}</span></span>
              </div>
              <div class="hud-line hud-line--sub">
                <span><span class="hud-phase">${s.phase}</span> <span class="hud-muted">· ${s.task}</span></span>
                <span class="hud-muted">${s.model}</span>
              </div>
            </div>`;
        })
        .join('');

      hudPre.innerHTML =
        `<div class="hud-canvas">` +
          `<div class="hud-bar-head">` +
            `<span><span class="hud-phase">◆</span> <strong class="hud-white">LYNX</strong><span class="hud-ice">PACE</span> <span class="hud-ice hud-mode">DEMO</span></span>` +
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
            `<span class="hud-muted">http://localhost:4310</span>` +
          `</div>` +
        `</div>`;
    }
  }

  renderPreview();
  setInterval(() => {
    for (const s of mockSessions) {
      s.elapsedSec += 1;
      s.pct = s.pct >= 96 ? 18 : s.pct + 1;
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

  // 4. Interactive Pre-Run ETA Calculator Bento (Tool + Task Size)
  const calcMatrix = {
    antigravity: {
      quick: { range: '40s – 1m 30s', offsetMin: 2, conf: 'High confidence (42 runs)' },
      medium: { range: '2 – 5 min', offsetMin: 4, conf: 'High confidence (28 runs)' },
      long: { range: '10 – 16 min', offsetMin: 13, conf: 'Medium confidence (11 runs)' },
    },
    codex: {
      quick: { range: '50s – 1m 45s', offsetMin: 2, conf: 'High confidence (35 runs)' },
      medium: { range: '3 – 6 min', offsetMin: 5, conf: 'High confidence (24 runs)' },
      long: { range: '12 – 18 min', offsetMin: 15, conf: 'Medium confidence (9 runs)' },
    },
    'claude-code': {
      quick: { range: '1m 05s – 2m 00s', offsetMin: 2, conf: 'High confidence (31 runs)' },
      medium: { range: '4 – 7 min', offsetMin: 6, conf: 'High confidence (19 runs)' },
      long: { range: '14 – 22 min', offsetMin: 18, conf: 'Medium confidence (8 runs)' },
    },
  };

  let activeTool = 'antigravity';
  let activeSize = 'medium';

  function updateCalc() {
    const p = calcMatrix[activeTool]?.[activeSize];
    if (!p) return;
    const rangeEl = document.getElementById('calc-range-val');
    const metaEl = document.getElementById('calc-meta-val');
    if (rangeEl) rangeEl.textContent = p.range;
    if (metaEl) {
      metaEl.innerHTML = `Done around <strong>${fmtClockOffset(p.offsetMin)}</strong> · ${p.conf}`;
    }
  }

  updateCalc();
  const toolPills = document.querySelectorAll('#calc-tool-pills .calc-pill');
  toolPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      toolPills.forEach((p) => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      activeTool = pill.getAttribute('data-tool') || 'antigravity';
      updateCalc();
    });
  });

  const calcPills = document.querySelectorAll('#calc-size-pills .calc-pill');
  calcPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      calcPills.forEach((p) => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      activeSize = pill.getAttribute('data-size') || 'medium';
      updateCalc();
    });
  });

  // 5. One-Command Terminal Launcher Tabs + Copy
  const installModes = {
    demo: {
      cmd: 'npx github:Zefa77/lynxpace --demo --open',
      hint: 'Replays all 5 coding agents live so you can test the HUD and web dashboard immediately.',
    },
    live: {
      cmd: 'npx github:Zefa77/lynxpace --open',
      hint: 'Watches your real local sessions read-only and backfills up to 50 runs per tool into ~/.lynxpace/history.db.',
    },
    global: {
      cmd: 'npm i -g github:Zefa77/lynxpace',
      hint: 'Installs the lynxpace CLI globally so you can run lynxpace --open from any repo.',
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
