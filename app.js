/* ==========================================================================
   Lynxpace — WebGL2 Champagne-Gold Shader Hero + Live Preview + Scroll Nav
   ========================================================================== */

(() => {
  // ------------------------------------------------------------------------
  // 1. Theme Toggle + Floating Header Scroll State
  // ------------------------------------------------------------------------
  const root = document.documentElement;
  const savedTheme = localStorage.getItem('lynxpace-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    root.setAttribute('data-theme', savedTheme);
  }

  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      localStorage.setItem('lynxpace-theme', next);
    });
  }

  const header = document.getElementById('site-header');
  if (header) {
    const syncHeader = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 40);
    };
    syncHeader();
    window.addEventListener('scroll', syncHeader, { passive: true });
  }

  // ------------------------------------------------------------------------
  // 2. Animated WebGL2 Shader Hero (from animated-shader-hero.tsx)
  //    Luminous champagne-gold & silver-slate nebula matching Lynxpace mascot
  // ------------------------------------------------------------------------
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
  float bg=clouds(vec2(st.x+T*.5,-st.y));
  uv*=1.-.3*(sin(T*.2)*.5+.5);
  for (float i=1.; i<12.; i++) {
    uv+=.1*cos(i*vec2(.1+.01*i, .8)+i*i+T*.5+.1*uv.x);
    vec2 p=uv;
    float d=length(p);
    col+=.00125/d*(cos(sin(i)*vec3(1.0,1.45,2.2))+1.);
    float b=noise(i+p+bg*1.731);
    col+=.002*b/length(max(p,vec2(b*p.x*.02,p.y)));
    col=mix(col,vec3(bg*.24,bg*.18,bg*.095),d);
  }
  O=vec4(col,1);
}`;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(sh));
        return null;
      }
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
      gl.clearColor(0.03, 0.03, 0.035, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, now * 1e-3);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!reducedMotion) {
        requestAnimationFrame(render);
      }
    }

    requestAnimationFrame(render);
  }

  initShaderHero();

  // ------------------------------------------------------------------------
  // 3. Live Interactive Flight-Tracker Preview (Web Dashboard + Terminal HUD)
  // ------------------------------------------------------------------------
  const mockSessions = [
    {
      tool: 'Antigravity',
      chat: 'Refactor auth middleware',
      model: 'gemini-4-neon',
      task: 'Running unit test suite (step 4/5)',
      pct: 78,
      etaMin: 1,
      etaMax: 2,
      elapsedSec: 194,
    },
    {
      tool: 'Codex CLI',
      chat: 'Add WebSocket reconnect',
      model: 'gpt-6',
      task: 'Editing src/server/wsHub.ts',
      pct: 52,
      etaMin: 3,
      etaMax: 5,
      elapsedSec: 142,
    },
    {
      tool: 'Claude Code',
      chat: 'Polish responsive tokens',
      model: 'claude-sonnet-4-5',
      task: 'Reading web/src/index.css',
      pct: 31,
      etaMin: 5,
      etaMax: 8,
      elapsedSec: 88,
    },
  ];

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
    const container = document.getElementById('mock-session-cards');
    const allDoneEl = document.getElementById('mock-all-done-time');
    const hudPre = document.getElementById('mock-hud-pre');
    if (!container) return;

    const maxEta = Math.max(...mockSessions.map((s) => s.etaMax));
    if (allDoneEl) allDoneEl.textContent = fmtClockOffset(maxEta);

    container.innerHTML = mockSessions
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
          <div class="mock-card">
            <div class="mock-card__top">
              <div class="mock-card__id">
                <span class="mock-tool">${s.tool}</span>
                <span class="mock-chat">· ${s.chat}</span>
              </div>
              <span class="mock-model">${s.model}</span>
            </div>
            <div class="mock-card__task">
              <span>${s.task}</span>
              <span class="mock-pct tabular-nums">${s.pct}%</span>
            </div>
            <div class="seg-bar" aria-hidden="true">${segs}</div>
            <div class="mock-card__meta tabular-nums">
              <span>Est. ${s.etaMin}–${s.etaMax} min left · Done around ${fmtClockOffset(s.etaMax)}</span>
              <span>Elapsed ${fmtElapsed(s.elapsedSec)}</span>
            </div>
          </div>`;
      })
      .join('');

    if (hudPre) {
      const hudRows = mockSessions
        .map((s) => {
          const filled = Math.round((s.pct / 100) * 24);
          const bar = `<span class="hud-gold">${'━'.repeat(filled)}</span><span class="hud-muted">${'─'.repeat(24 - filled)}</span>`;
          return (
            `│ <span class="hud-gold">●</span> ${s.tool.padEnd(12)} ${s.chat.padEnd(26)} <span class="hud-muted">${s.model}</span>\n` +
            `│   ${s.task.padEnd(40)} ${String(s.pct).padStart(3)}%\n` +
            `│   ${bar}  Est. ${s.etaMin}–${s.etaMax}m · Done ~${fmtClockOffset(s.etaMax)}`
          );
        })
        .join('\n│\n');

      hudPre.innerHTML =
        `╭──────────────────────────────────────────────────────────────────────╮\n` +
        `│ <span class="hud-gold">◆ Lynxpace</span>  <span class="hud-green">LIVE</span>                      ALL DONE BY <span class="hud-gold">${fmtClockOffset(maxEta)}</span> (3 running) │\n` +
        `├──────────────────────────────────────────────────────────────────────┤\n` +
        `${hudRows}\n` +
        `╰──────────────────────────────────────────────────────────────────────╯`;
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

  // Preview tab switcher
  const previewTabs = document.querySelectorAll('.preview-tab');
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

  // ------------------------------------------------------------------------
  // 4. Install Tabs & Copy Buttons
  // ------------------------------------------------------------------------
  const installModes = {
    demo: {
      heading: 'Preview all 5 AI tools in 5 seconds',
      tag: 'RECOMMENDED',
      desc: 'Runs Lynxpace in live replay mode simulating Antigravity, Codex CLI, Claude Code, Gemini CLI, and Cursor — no agent setup required.',
      meta: 'macOS, Windows, Linux · Node 22+ · Zero bytes uploaded',
      label: 'TERMINAL · RUN INSTANTLY',
      cmd: 'npx github:Zefa77/ai-eta --demo --open',
      sub: 'Or install globally with <code>npm i -g github:Zefa77/ai-eta</code>, then run <code>lynxpace --open</code> anywhere.',
    },
    live: {
      heading: 'Watch your real local AI sessions',
      tag: 'READ-ONLY',
      desc: 'Auto-discovers local .jsonl transcripts, backfills your last 50 sessions per tool into ~/.lynxpace/history.db, and opens the dashboard.',
      meta: 'Strictly read-only · Zero API keys · Local SQLite',
      label: 'TERMINAL · LIVE MODE',
      cmd: 'npx github:Zefa77/ai-eta --open',
      sub: 'Add <code>--mute</code> to silence chimes, <code>--no-hud</code> for web-only, or <code>-p 4310</code> for a custom port.',
    },
  };

  const installTabs = document.querySelectorAll('.install-tab');
  installTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.getAttribute('data-install');
      const cfg = installModes[key];
      if (!cfg) return;
      installTabs.forEach((t) => {
        t.classList.remove('is-active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('is-active');
      tab.setAttribute('aria-selected', 'true');

      document.getElementById('install-heading').textContent = cfg.heading;
      document.getElementById('install-tag').textContent = cfg.tag;
      document.getElementById('install-desc').textContent = cfg.desc;
      document.getElementById('install-meta').textContent = cfg.meta;
      document.getElementById('install-code-label').textContent = cfg.label;
      document.getElementById('install-cmd').textContent = cfg.cmd;
      document.getElementById('install-cmd-sub').innerHTML = cfg.sub;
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
        // Clipboard unavailable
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

  // ------------------------------------------------------------------------
  // 5. Scroll Reveal
  // ------------------------------------------------------------------------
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
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }
})();
