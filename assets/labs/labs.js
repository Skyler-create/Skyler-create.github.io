window.SkyLabs = window.SkyLabs || { _labs: {}, register: function (n, d) { this._labs[n] = d; }, get: function (n) { return this._labs[n]; } };

/* Seven small interactive demos, one per project card. No libraries, no requests, nothing stored.
   Each lab: { title, blurb, mount(el, ctx), unmount(), core }. `core` holds the pure logic. */
(function () {
  'use strict';

  /* ================= shared helpers ================= */
  const C = {
    bg: '#0b0f14', surface: '#121924', surface2: '#17202d', line: '#1e2836', line2: '#2a3648',
    steel: '#6d7e95', muted: '#8b9bb0', faint: '#8291a6', text: '#dce5f0', accent: '#57e6a9', amber: '#ffc857'
  };
  const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const VS = '\uFE0E'; // keep symbols as text glyphs

  function put(node, kids) {
    for (const k of [].concat(kids)) {
      if (k == null || k === false) continue;
      node.append(k.nodeType ? k : document.createTextNode(k));
    }
    return node;
  }
  function attrs(node, a) {
    for (const k in a || {}) {
      const v = a[k];
      if (v == null || v === false) continue;
      if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    return node;
  }
  const h = (tag, a, kids) => put(attrs(document.createElement(tag), a), kids == null ? [] : kids);
  const s = (tag, a, kids) => put(attrs(document.createElementNS('http://www.w3.org/2000/svg', tag), a), kids == null ? [] : kids);
  const btn = (label, onclick, extra) => h('button', Object.assign({ type: 'button', class: 'lab-btn', onclick: onclick }, extra), label);
  const go = (label, onclick, extra) => btn(label, onclick, Object.assign({ class: 'lab-btn labx-go' }, extra));

  function css(id, text) {
    if (document.getElementById(id)) return;
    document.head.append(h('style', { id: id }, text));
  }

  /* `[ ] label` switch, the same idiom as the page's filter buttons */
  function check(label, on, onchange) {
    const box = h('span', { class: 'labx-box', 'aria-hidden': 'true' });
    const b = h('button', { type: 'button', class: 'lab-btn labx-check' }, [box, h('span', {}, label)]);
    b.set = (v) => { b.on = !!v; b.setAttribute('aria-pressed', String(b.on)); box.textContent = b.on ? '[x]' : '[ ]'; };
    b.set(on);
    b.addEventListener('click', () => { b.set(!b.on); onchange(b.on); });
    return b;
  }

  /* one-of-n buttons */
  function choice(label, options, value, onchange) {
    const wrap = h('div', { class: 'labx-choice', role: 'group', 'aria-label': label });
    const btns = options.map((o) => {
      const b = btn(o.label, () => { wrap.set(o.value); onchange(o.value); }, { 'aria-label': o.aria });
      wrap.append(b);
      return b;
    });
    wrap.set = (v) => { wrap.value = v; btns.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].value === v))); };
    wrap.set(value);
    return wrap;
  }

  /* everything a mounted lab starts is owned by its scope, so unmount can stop all of it */
  function open(el, ctx, name, intro) {
    const rafs = new Set(), timers = new Set(), offs = [];
    const still = !!(ctx && ctx.reducedMotion);
    const live = h('p', { class: 'labx-sr', 'aria-live': 'polite' });
    const root = h('div', { class: 'labx-root lab-' + name + '-root' + (still ? ' labx-still' : '') },
      [h('div', { class: 'labx-in' }, [h('p', { class: 'labx-intro' }, intro)]), live]);
    let sayT = 0;
    const S = {
      root: root, body: root.firstChild, still: still, dead: false,
      raf(fn) { const id = requestAnimationFrame((t) => { rafs.delete(id); fn(t); }); rafs.add(id); return id; },
      caf(id) { cancelAnimationFrame(id); rafs.delete(id); },
      after(ms, fn) { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; },
      every(ms, fn) { const id = setInterval(fn, ms); timers.add(id); return id; },
      clear(id) { clearTimeout(id); clearInterval(id); timers.delete(id); },
      on(t, type, fn, o) { t.addEventListener(type, fn, o); offs.push(() => t.removeEventListener(type, fn, o)); },
      onClose(fn) { offs.push(fn); },
      say(text) { S.clear(sayT); sayT = S.after(300, () => { live.textContent = text; }); },
      watch(node, fn) {
        const ro = new ResizeObserver(() => { if (!S.dead) fn(); });
        ro.observe(node); offs.push(() => ro.disconnect());
      },
      close() {
        S.dead = true;
        rafs.forEach(cancelAnimationFrame); timers.forEach((id) => { clearTimeout(id); clearInterval(id); });
        rafs.clear(); timers.clear(); offs.splice(0).forEach((f) => f()); root.remove();
      }
    };
    el.append(root);
    return S;
  }

  function lab(name, def) {
    let S = null;
    window.SkyLabs.register(name, {
      title: def.title, blurb: def.blurb, core: def.core,
      mount(el, ctx) {
        if (S) S.close();
        css('labx-css', SHARED); css('lab-' + name + '-css', def.css);
        S = open(el, ctx, name, def.intro);
        def.build(S);
        S.body.append(h('p', { class: 'lab-cap' }, def.caption));
      },
      unmount() { if (S) S.close(); S = null; }
    });
  }

  /* size a canvas to its CSS box (dpr capped at 2); returns a context in CSS pixels */
  function fit(canvas, w, hgt) {
    const d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(hgt * d);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const g = canvas.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    return g;
  }

  const SHARED = `
.labx-root{container-type:inline-size;position:relative;font-family:var(--body);font-size:14px;line-height:1.55;color:var(--text);min-width:0}
.labx-root *{box-sizing:border-box}
.labx-root [hidden]{display:none!important}
.labx-in{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.labx-intro{margin:0;font-size:14.5px;color:var(--muted);max-width:78ch}
.labx-root .lab-cap{margin:0}
.labx-root .lab-btn{line-height:1.45}
.labx-root .lab-btn:focus-visible,.labx-focus:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.labx-root .labx-go{color:var(--accent);border-color:rgba(87,230,169,.45);font-weight:600}
.labx-root .labx-go:hover{color:var(--accent);background:var(--accent-dim,rgba(87,230,169,.12));border-color:var(--accent)}
.labx-cols{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:stretch}
.labx-col{display:flex;flex-direction:column;gap:12px;min-width:0}
.labx-panel{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px;min-width:0}
.labx-stage{position:relative;background:var(--bg);border:1px solid var(--line2);border-radius:12px;overflow:hidden;min-width:0}
.labx-stage canvas,.labx-stage>svg{display:block;width:100%}
.labx-h{margin:0;font-family:var(--mono);font-size:12px;font-weight:600;color:var(--text)}
.labx-h span{font-weight:400;color:var(--faint-text)}
.labx-check{text-align:left;display:inline-flex;gap:8px;align-items:baseline}
.labx-box{white-space:pre}
.labx-choice{display:flex;flex-wrap:wrap;gap:6px}
.labx-choice .lab-btn{flex:1 1 auto;padding-left:10px;padding-right:10px}
.labx-field{display:grid;gap:2px}
.labx-field>span{display:flex;justify-content:space-between;gap:10px}
.labx-field output{font-family:var(--mono);font-size:12.5px;color:var(--text)}
.labx-range{width:100%;height:28px;margin:0;accent-color:var(--accent);color-scheme:dark;cursor:pointer}
.labx-range:focus-visible{outline:2px solid var(--accent);outline-offset:1px;border-radius:6px}
.labx-input{flex:1 1 200px;min-width:0;width:100%;font-family:var(--mono);font-size:16px;color:var(--text);background:var(--bg);border:1px solid var(--line2);border-radius:8px;padding:8px 12px;min-height:42px}
.labx-input::placeholder{color:var(--faint-text);opacity:1;font-size:13px}
.labx-input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.labx-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.labx-still *{transition:none!important;animation:none!important}
`;

  function slider(label, min, max, step, value, fmt, oninput) {
    const out = h('output', {}, fmt(value));
    const input = h('input', { type: 'range', class: 'labx-range', min: min, max: max, step: step, 'aria-label': label });
    input.value = value;
    const show = () => { out.textContent = fmt(+input.value); input.setAttribute('aria-valuetext', out.textContent); };
    input.addEventListener('input', () => { show(); oninput(+input.value); });
    const f = h('label', { class: 'labx-field' }, [h('span', {}, [h('span', { class: 'lab-label' }, label), out]), input]);
    f.input = input;
    f.set = (v) => { input.value = v; show(); };
    show();
    return f;
  }

  /* ================= 1. fpga ================= */
  (function () {
    const W = 320, H = 240;
    const LEVELS = [0.65, 0.7, 0.75, 0.8, 0.9, 1.5];
    const SW = [['invert', 'colour invert'], ['grain', 'grain'], ['gray', 'grayscale'], ['contrast', 'contrast']];
    const byte = (v) => clamp(Math.round(v), 0, 255);

    /* fixed-seed noise, -18..18, same value on R, G and B so gray stays gray */
    const noise = (function () {
      const n = new Int8Array(W * H);
      let a = 0x385;
      for (let i = 0; i < n.length; i++) {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        n[i] = Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * 37) - 18;
      }
      return n;
    })();

    /* order: contrast, grayscale, grain, invert */
    function pixel(rgb, f, n) {
      let r = rgb[0], g = rgb[1], b = rgb[2];
      if (f.contrast) { r = byte((r - 128) * f.k + 128); g = byte((g - 128) * f.k + 128); b = byte((b - 128) * f.k + 128); }
      if (f.gray) r = g = b = (77 * r + 150 * g + 29 * b) >> 8;
      if (f.grain) { r = byte(r + n); g = byte(g + n); b = byte(b + n); }
      if (f.invert) { r = 255 - r; g = 255 - g; b = 255 - b; }
      return [r, g, b];
    }

    function drawScene(g) {
      const sky = g.createLinearGradient(0, 0, 0, 160);
      [[0, '#1b2a6b'], [.35, '#7a3f98'], [.65, '#e8654f'], [1, '#ffc45e']].forEach((c) => sky.addColorStop(c[0], c[1]));
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff';
      [[22, 18], [58, 40], [96, 14], [140, 30], [188, 12], [232, 34], [286, 16], [304, 46], [40, 62], [262, 58]].forEach((p) => g.fillRect(p[0], p[1], 1, 1));
      const halo = g.createRadialGradient(214, 118, 10, 214, 118, 70);
      halo.addColorStop(0, 'rgba(255,236,170,.9)'); halo.addColorStop(1, 'rgba(255,200,110,0)');
      g.fillStyle = halo; g.fillRect(130, 40, 170, 130);
      g.fillStyle = '#fff3b8'; g.beginPath(); g.arc(214, 118, 21, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,214,190,.55)';
      [[60, 74, 38, 4], [84, 79, 30, 3], [246, 82, 36, 4], [150, 60, 30, 3]].forEach((c) => { g.beginPath(); g.ellipse(c[0], c[1], c[2], c[3], 0, 0, 7); g.fill(); });
      const hill = (col, base, a1, f1, p1, a2, f2) => {
        g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 2) g.lineTo(x, base - a1 * Math.sin(x / f1 + p1) - a2 * Math.sin(x / f2));
        g.lineTo(W, H); g.fill();
      };
      hill('#8a4a86', 138, 14, 46, .6, 5, 17);
      hill('#2f6f8f', 160, 10, 60, 2.2, 4, 21);
      /* lake with the sun's reflection */
      g.fillStyle = '#3fa7c4'; g.fillRect(0, 170, W, 30);
      g.fillStyle = '#ffd98a';
      for (let i = 0; i < 8; i++) g.fillRect(214 - 15 + i * 1.5, 172 + i * 3, 30 - i * 3, 1.5);
      hill('#2f8f4e', 194, 8, 52, 4, 2, 13);
      hill('#1c5a38', 212, 5, 38, 1, 2, 9);
      const tree = (x, y, z) => {
        g.fillStyle = '#5b3a24'; g.fillRect(x - 1.5 * z, y - 6 * z, 3 * z, 8 * z);
        g.fillStyle = '#123d2a';
        for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x, y - (34 - i * 8) * z); g.lineTo(x - (6 + i * 3) * z, y - (18 - i * 7) * z); g.lineTo(x + (6 + i * 3) * z, y - (18 - i * 7) * z); g.fill(); }
      };
      tree(30, 214, 1.5); tree(58, 210, 1); tree(82, 215, 1.25); tree(272, 214, 1.4); tree(298, 211, 1);
      /* small red cabin with a lit window */
      g.fillStyle = '#c23b32'; g.fillRect(138, 194, 30, 18);
      g.fillStyle = '#e9e2d4'; g.beginPath(); g.moveTo(133, 195); g.lineTo(153, 181); g.lineTo(173, 195); g.fill();
      g.fillStyle = '#ffe27a'; g.fillRect(145, 199, 7, 7); g.fillStyle = '#4b1f1a'; g.fillRect(157, 200, 6, 12);
      ['#ffffff', '#ffe600', '#00d5e8', '#1fc23a', '#d92bd0', '#e02020', '#2036d8', '#000000'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 40, 222, 40, 18); });
    }

    lab('fpga', {
      title: 'FPGA filter bench',
      blurb: 'Flip the board switches and watch the filters stack, pixel by pixel.',
      intro: 'The board reads a 320×240 image off a micro-SD card and draws it one pixel at a time. Each switch adds one bit of math to every pixel. Flip a few; they stack.',
      caption: '// the same per-pixel math, in JavaScript instead of SystemVerilog · test image is drawn in code',
      core: { pixel: pixel, LEVELS: LEVELS, noise: noise },
      css: `
.lab-fpga-screen{align-self:start}
.lab-fpga-screen canvas{height:auto;touch-action:pan-y;image-rendering:pixelated;cursor:crosshair}
.lab-fpga-probe{position:absolute;width:13px;height:13px;margin:-7px 0 0 -7px;border:2px solid #fff;outline:1px solid #000;pointer-events:none}
.lab-fpga-bank{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.lab-fpga-sw{display:grid;justify-items:center;gap:6px;font-family:var(--mono);font-size:12px;line-height:1.3;color:var(--muted);background:var(--bg);border:1px solid var(--line2);border-radius:8px;padding:9px 2px;cursor:pointer}
.lab-fpga-sw:hover{border-color:var(--muted)}
.lab-fpga-sw:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.lab-fpga-track{position:relative;width:24px;height:46px;border:1.5px solid var(--muted);border-radius:4px;background:var(--surface2)}
.lab-fpga-track::before{content:"";position:absolute;left:3px;right:3px;bottom:3px;height:17px;border-radius:2px;background:repeating-linear-gradient(0deg,#6d7e95 0 2px,#3a485c 2px 4px);transition:transform .12s ease-out}
.lab-fpga-state{font-weight:600}
.lab-fpga-sw[aria-pressed="true"]{color:var(--text);border-color:var(--text);background:var(--surface2)}
.lab-fpga-sw[aria-pressed="true"] .lab-fpga-track{border-color:var(--text)}
.lab-fpga-sw[aria-pressed="true"] .lab-fpga-track::before{transform:translateY(-20px);background:repeating-linear-gradient(0deg,#fff 0 2px,#b9c6d6 2px 4px)}
.lab-fpga-levels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.lab-fpga-levels .lab-btn{padding:6px 2px;line-height:1.35}
.lab-fpga-levels small{display:block;font-size:11px;font-weight:400;color:var(--faint-text)}
.lab-fpga-chain{display:flex;flex-wrap:wrap;gap:6px 7px;align-items:center;font-family:var(--mono);font-size:12.5px;color:var(--muted)}
.lab-fpga-stage{border:1px dashed var(--line2);border-radius:6px;padding:2px 8px;color:var(--faint-text)}
.lab-fpga-stage[data-on="1"]{border:1px solid var(--text);color:var(--text);font-weight:600;background:var(--surface2)}
@container (min-width:420px){.lab-fpga-levels{grid-template-columns:repeat(6,minmax(0,1fr))}}
@container (min-width:640px){.lab-fpga-cols{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}}`,
      build(S) {
        const f = { invert: false, grain: false, gray: false, contrast: false, k: 0.7 };
        const cv = h('canvas', { width: W, height: H, role: 'img', tabindex: '0', class: 'labx-focus', 'aria-label': 'Test picture: sunset over hills, a lake, trees and a cabin, with a colour strip along the bottom. Arrow keys move the pixel probe.' });
        const g = cv.getContext('2d', { willReadFrequently: true });
        drawScene(g);
        const src = g.getImageData(0, 0, W, H), out = g.createImageData(W, H);
        const probe = h('div', { class: 'lab-fpga-probe', 'aria-hidden': 'true' });
        const screen = h('div', { class: 'labx-stage lab-fpga-screen' }, [cv, probe]);
        const at = { x: 214, y: 100 };
        const read = h('div', { class: 'lab-readout' });
        const chain = h('div', { class: 'lab-fpga-chain', role: 'group', 'aria-label': 'Signal chain' });

        const sample = (x, y) => { const i = (y * W + x) * 4; return [src.data[i], src.data[i + 1], src.data[i + 2]]; };
        const fmt = (p) => p.map((v) => String(v).padStart(3)).join(' ');
        function showPixel(announce) {
          const a = sample(at.x, at.y), b = pixel(a, f, noise[at.y * W + at.x]);
          probe.style.left = (at.x + .5) / W * 100 + '%'; probe.style.top = (at.y + .5) / H * 100 + '%';
          read.textContent = 'pixel (' + at.x + ', ' + at.y + ')\nRGB ' + fmt(a) + '  →  ' + fmt(b);
          if (announce) S.say('Pixel ' + at.x + ', ' + at.y + ': RGB ' + a.join(' ') + ' becomes ' + b.join(' '));
        }

        let job = 0;
        function render(sweep) {
          for (let i = 0, p = 0; p < W * H; p++, i += 4) {
            const v = pixel([src.data[i], src.data[i + 1], src.data[i + 2]], f, noise[p]);
            out.data[i] = v[0]; out.data[i + 1] = v[1]; out.data[i + 2] = v[2]; out.data[i + 3] = 255;
          }
          S.caf(job);
          if (!sweep || S.still) { g.putImageData(out, 0, 0); return; }
          let t0 = 0, row = 0;
          const step = (t) => {
            if (!t0) t0 = t;
            const to = Math.min(H, Math.ceil((t - t0) / 350 * H));
            g.putImageData(out, 0, 0, 0, row, W, to - row + 1);
            row = to;
            if (row < H) { g.fillStyle = '#fff'; g.fillRect(0, row, W, 1); job = S.raf(step); }
          };
          job = S.raf(step);
        }

        const sws = SW.map((d, i) => {
          const st = h('span', { class: 'lab-fpga-state' });
          const b = h('button', { type: 'button', class: 'lab-fpga-sw', 'aria-label': 'sw' + i + ' ' + d[1] }, [
            h('span', {}, 'sw' + i), h('span', { class: 'lab-fpga-track', 'aria-hidden': 'true' }), h('span', {}, d[0] === 'gray' ? 'grayscale' : d[0]), st]);
          b.addEventListener('click', () => { f[d[0]] = !f[d[0]]; update(); });
          b.sync = () => { b.setAttribute('aria-pressed', String(f[d[0]])); st.textContent = f[d[0]] ? 'ON' : 'OFF'; };
          return b;
        });
        const lvs = LEVELS.map((k, i) => {
          const b = btn([h('small', {}, 'sw' + (9 + i)), String(k)], () => { f.k = k; update(); }, { 'aria-label': 'sw' + (9 + i) + ' contrast level ' + k });
          b.sync = () => { b.disabled = !f.contrast; b.setAttribute('aria-pressed', String(f.k === k)); };
          return b;
        });
        const levelHead = h('p', { class: 'labx-h' });

        function sync() {
          sws.forEach((b) => b.sync()); lvs.forEach((b) => b.sync());
          levelHead.replaceChildren('contrast level ', h('span', {}, f.contrast ? '// pick one' : '// turn sw3 on first'));
          const stages = [['contrast', f.contrast ? 'contrast ×' + f.k : 'contrast'], ['gray', 'grayscale'], ['grain', 'grain'], ['invert', 'invert']];
          chain.replaceChildren('SD card → SPI → pixel RGB →');
          stages.forEach((x) => chain.append(h('span', { class: 'lab-fpga-stage', 'data-on': f[x[0]] ? 1 : 0 }, x[1] + (f[x[0]] ? ' ✓' : '')), h('span', {}, '→')));
          chain.append(h('span', {}, 'display'));
          showPixel(false);
          return stages.filter((x) => f[x[0]]).map((x) => x[1]);
        }
        function update() { const on = sync(); render(true); S.say(on.length ? 'Active filters: ' + on.join(', ') : 'All filters off'); }
        const preset = (o) => { Object.assign(f, { invert: false, grain: false, gray: false, contrast: false }, o); update(); };

        S.on(cv, 'pointermove', move); S.on(cv, 'pointerdown', move);
        function move(e) {
          const r = cv.getBoundingClientRect();
          at.x = clamp(Math.floor((e.clientX - r.left) / r.width * W), 0, W - 1);
          at.y = clamp(Math.floor((e.clientY - r.top) / r.height * H), 0, H - 1);
          showPixel(false);
        }
        S.on(cv, 'keydown', (e) => {
          const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (!d) return;
          e.preventDefault();
          const n = e.shiftKey ? 1 : 8;
          at.x = clamp(at.x + d[0] * n, 0, W - 1); at.y = clamp(at.y + d[1] * n, 0, H - 1);
          showPixel(true);
        });

        S.body.append(
          h('div', { class: 'labx-cols lab-fpga-cols' }, [
            screen,
            h('div', { class: 'labx-col' }, [
              h('div', { class: 'lab-fpga-bank', role: 'group', 'aria-label': 'Filter switches' }, sws),
              levelHead,
              h('div', { class: 'lab-fpga-levels', role: 'group', 'aria-label': 'Contrast level' }, lvs),
              h('div', { class: 'lab-row' }, [
                go('vintage', () => preset({ grain: true, contrast: true, k: 0.7 }), { 'aria-label': 'vintage preset: grain plus contrast 0.7' }),
                btn('all off', () => preset({}))]),
              read])
          ]),
          chain);
        sync(); render(false);
      }
    });
  })();

  /* ================= 2. glasses ================= */
  (function () {
    const hex = (b) => b.toString(16).toUpperCase().padStart(2, '0');
    const hex4 = (v) => v.toString(16).toUpperCase().padStart(4, '0');
    const list = (a) => a.map(hex).join(' ');
    const CMDS = [['take photo', [2, 1, 1]], ['start video', [2, 1, 2]], ['stop video', [2, 1, 3]], ['start audio', [2, 1, 8]], ['stop audio', [2, 1, 12]], ['media counts', [2, 4]]];
    const nameOf = (p) => { const c = CMDS.find((x) => list(x[1]) === list(p)); return c ? c[0] : null; };

    function crcByte(crc, b) {
      crc ^= b;
      for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xA001 : crc >>> 1;
      return crc;
    }
    const crc16 = (bytes) => bytes.reduce(crcByte, 0xFFFF);
    function frame(p) {
      const c = crc16(p);
      return [0xBC, 0x41, p.length & 255, p.length >> 8, c & 255, c >> 8].concat(p);
    }
    /* returns { bytes } or { error } */
    function parseHex(str) {
      const bytes = [];
      for (const raw of str.trim().split(/[\s,]+/).filter(Boolean)) {
        const t = raw.replace(/^0x/i, '');
        const bad = t.match(/[^0-9a-f]/i);
        if (bad) return { error: '“' + bad[0] + '” is not a hex digit (use 0-9 and A-F)' };
        if (!t || t.length % 2) return { error: '“' + raw.slice(0, 12) + '” needs two digits per byte, e.g. 02' };
        for (let i = 0; i < t.length; i += 2) bytes.push(parseInt(t.substr(i, 2), 16));
      }
      return bytes.length > 512 ? { error: 'keep it to 512 bytes here (you typed ' + bytes.length + ')' } : { bytes: bytes };
    }
    function crcSteps(p) {
      let c = 0xFFFF;
      const steps = p.map((b) => { c = crcByte(c, b); return hex4(c); });
      if (!steps.length) return 'init FFFF → no bytes → FFFF';
      const mid = steps.length > 5 ? steps.slice(0, 2).concat('…', steps.slice(-2)) : steps;
      return 'init FFFF → ' + mid.join(' → ');
    }
    const check = crc16(Array.from('123456789', (c) => c.charCodeAt(0)));

    lab('glasses', {
      title: 'Frame builder',
      blurb: 'Build a real command frame for the camera glasses, byte by byte, checksum included.',
      intro: 'Every command to the glasses travels in the same wrapper: a marker, a command id, a length, a checksum, then the payload. Pick a command or type your own bytes.',
      caption: '// real frame layout and a real CRC, computed in your browser · confirmed vs inferred is tracked the same way in the project notes',
      core: { crc16: crc16, frame: frame, parseHex: parseHex, crcSteps: crcSteps },
      css: `
.lab-glasses-frame{display:flex;flex-wrap:wrap;gap:12px 10px;min-width:0}
.lab-glasses-group{appearance:none;background:none;border:0;padding:2px;border-radius:8px;font-family:var(--mono);color:var(--text);cursor:help;text-align:center;min-width:0}
.lab-glasses-group:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.lab-glasses-cells{display:flex;flex-wrap:wrap;gap:4px;justify-content:center}
.lab-glasses-cell{min-width:34px;padding:7px 5px;font-size:15px;font-weight:600;line-height:1.2;background:var(--bg);border:1.5px solid var(--muted);border-radius:5px}
.lab-glasses-brk{height:7px;margin:6px 1px 4px;border:1.5px solid var(--muted);border-top:0}
.lab-glasses-tag{font-size:12px;color:var(--muted)}
.lab-glasses-group:hover .lab-glasses-tag,.lab-glasses-group[data-on="1"] .lab-glasses-tag{color:var(--text);text-decoration:underline;text-underline-offset:3px}
.lab-glasses-g-id .lab-glasses-cell{border-style:double;border-width:4px;padding:4.5px 2.5px}
.lab-glasses-g-len .lab-glasses-cell,.lab-glasses-g-len .lab-glasses-brk{border-style:dashed;border-top-style:dashed}
.lab-glasses-g-crc .lab-glasses-cell,.lab-glasses-g-crc .lab-glasses-brk{border-style:dotted}
.lab-glasses-g-len .lab-glasses-brk,.lab-glasses-g-crc .lab-glasses-brk{border-top:0}
.lab-glasses-g-pay .lab-glasses-cell{border-color:var(--text);background:var(--surface2)}
.lab-glasses-frame[data-stale="1"]{opacity:.45}
.lab-glasses-air{display:grid;grid-template-columns:64px minmax(0,1fr) 84px;gap:8px;align-items:center;padding:12px 14px}
.lab-glasses-air svg{display:block;width:100%}
.lab-glasses-wire{position:relative;height:62px}
.lab-glasses-wire::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1.5px dashed var(--muted)}
.lab-glasses-wire>p{position:absolute;margin:0;left:0;right:0;top:0;text-align:center}
.lab-glasses-fly{position:absolute;left:0;top:50%;margin-top:-11px;font-family:var(--mono);font-size:12px;font-weight:600;line-height:20px;padding:0 4px;color:var(--text);background:var(--surface2);border:1px solid var(--text);border-radius:4px;will-change:transform}
.lab-glasses-reply{display:grid;gap:10px}
@container (min-width:560px){.lab-glasses-air{grid-template-columns:92px minmax(0,1fr) 128px;gap:16px}}`,
      build(S) {
        let payload = CMDS[0][1].slice(), run = 0;
        const input = h('input', { type: 'text', class: 'labx-input', placeholder: 'type payload bytes, e.g. 02 01 01', 'aria-label': 'Payload bytes in hex', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
        const info = h('div', { class: 'lab-readout' });
        const cells = h('div', { class: 'lab-glasses-frame', role: 'group', 'aria-label': 'Frame bytes, grouped by field' });
        const reply = h('div', { class: 'labx-panel lab-glasses-reply' });
        const wire = h('div', { class: 'lab-glasses-wire', 'aria-hidden': 'true' });
        const wireTag = h('p', { class: 'lab-cap' }, 'BLE write');
        wire.append(wireTag);
        const send = go('send →', transmit);
        const cmdRow = choice('Command', CMDS.map((c) => ({ label: c[0], value: list(c[1]) })), list(payload), (v) => { input.value = v; read(); });

        function groups(p) {
          const f = frame(p), n = p.length, c = crc16(p), nm = nameOf(p);
          return [
            ['magic', 'magic', f.slice(0, 1), 'start marker; every frame begins with BC'],
            ['id', 'cmd id', f.slice(1, 2), 'the glasses-control command id'],
            ['len', 'length (LE)', f.slice(2, 4), 'payload length, low byte first: 0x' + hex4(n) + ' = ' + n + (n === 1 ? ' byte' : ' bytes')],
            ['crc', 'CRC-16 (LE)', f.slice(4, 6), 'CRC-16/MODBUS of the payload, low byte first: 0x' + hex4(c) + (n ? '' : ' (empty payload, so FF FF)')],
            ['pay', 'payload', p, nm ? 'the command itself: ' + nm : n ? 'your bytes, framed correctly; whether the glasses know them is another matter' : 'empty']
          ];
        }
        function drawFrame(box, p, onpick) {
          box.replaceChildren(...groups(p).filter((x) => x[2].length).map((x) => {
            const shown = x[2].length > 24 ? x[2].slice(0, 20) : x[2];
            const inner = [
              h('div', { class: 'lab-glasses-cells' }, shown.map((b) => h('span', { class: 'lab-glasses-cell' }, hex(b))).concat(shown.length < x[2].length ? h('span', { class: 'lab-glasses-cell' }, '+' + (x[2].length - shown.length)) : [])),
              h('div', { class: 'lab-glasses-brk' }), h('div', { class: 'lab-glasses-tag' }, x[1])];
            const b = h('button', { type: 'button', class: 'lab-glasses-group lab-glasses-g-' + x[0], 'aria-label': x[1] + ': ' + list(shown) }, inner);
            const pick = () => { for (const q of box.children) q.removeAttribute('data-on'); b.setAttribute('data-on', '1'); onpick(x); };
            ['pointerenter', 'focus', 'click'].forEach((t) => b.addEventListener(t, pick));
            return b;
          }));
        }
        function explain(x, prefix) {
          const t = (prefix || '') + x[1] + '  ' + list(x[2].slice(0, 8)) + (x[2].length > 8 ? ' …' : '') + '\n' + x[3];
          info.textContent = t; S.say(t);
        }
        function summary() {
          return 'frame  ' + frame(payload).length + ' bytes for a ' + payload.length + '-byte payload\nCRC    ' + crcSteps(payload);
        }
        function read() {
          const r = parseHex(input.value);
          cancel();
          if (r.error) {
            info.textContent = '✗ ' + r.error + '\nshowing the last valid frame';
            cells.setAttribute('data-stale', '1'); send.disabled = true; cmdRow.set(null); S.say(info.textContent);
            return;
          }
          payload = r.bytes; send.disabled = false; cells.removeAttribute('data-stale'); cmdRow.set(list(payload));
          drawFrame(cells, payload, (x) => explain(x));
          info.textContent = summary(); S.say('Frame: ' + list(frame(payload).slice(0, 24)));
          idle();
        }
        function idle() { reply.replaceChildren(h('p', { class: 'labx-h' }, ['reply ', h('span', {}, '// press send')])); wireTag.textContent = 'BLE write'; }
        function cancel() { S.caf(run); wire.querySelectorAll('.lab-glasses-fly').forEach((n) => n.remove()); }

        function fly(bytes, back, done) {
          const show = bytes.slice(0, 12), width = wire.clientWidth;
          const nodes = show.map((b) => h('span', { class: 'lab-glasses-fly' }, hex(b)));
          wire.append(...nodes);
          const gap = 70, dur = 650, w = nodes[0].offsetWidth;
          let t0 = 0;
          const step = (t) => {
            if (!t0) t0 = t;
            nodes.forEach((n, i) => {
              const p = clamp((t - t0 - i * gap) / dur, 0, 1), q = p * p * (3 - 2 * p);
              n.style.transform = 'translateX(' + (back ? 1 - q : q) * (width - w) + 'px)';
              n.style.visibility = p > 0 && p < 1 ? 'visible' : 'hidden';
            });
            if (t - t0 < dur + gap * show.length) run = S.raf(step);
            else { nodes.forEach((n) => n.remove()); done(); }
          };
          nodes.forEach((n) => { n.style.visibility = 'hidden'; });
          run = S.raf(step);
        }
        function transmit() {
          cancel();
          const p = payload, photo = nameOf(p) === 'take photo', ans = photo ? p.concat(0xFF, 0xFF) : null;
          const finish = () => {
            wireTag.textContent = photo ? 'reply received' : 'BLE write · sent';
            if (!photo) {
              reply.replaceChildren(h('p', { class: 'labx-h' }, 'reply'), h('p', { class: 'lab-label' }, 'reply layout not shown — only the photo reply is confirmed on hardware'));
              S.say('Sent. Reply layout not shown: only the photo reply is confirmed on hardware.');
              return;
            }
            const box = h('div', { class: 'lab-glasses-frame', role: 'group', 'aria-label': 'Reply frame bytes' });
            drawFrame(box, ans, (x) => explain(x[0] === 'pay' ? ['pay', 'payload', ans, 'command echoed back (02 01 01), then FF FF = success'] : x, 'reply · '));
            reply.replaceChildren(h('p', { class: 'labx-h' }, ['reply ', h('span', {}, '// photo taken ✓ command echoed + FF FF = success')]), box);
            S.say('Photo reply: ' + list(frame(ans)) + '. Command echoed, success.');
          };
          if (S.still) return finish();
          reply.replaceChildren(h('p', { class: 'labx-h' }, ['reply ', h('span', {}, '// sending…')]));
          wireTag.textContent = 'BLE write →';
          fly(frame(p), false, () => {
            if (!photo) return finish();
            wireTag.textContent = '← reply';
            fly(frame(ans), true, finish);
          });
        }
        S.on(cells, 'pointerleave', () => {
          if (cells.contains(document.activeElement) || send.disabled) return;
          for (const q of cells.children) q.removeAttribute('data-on');
          info.textContent = summary();
        });
        S.on(input, 'input', read);
        S.on(input, 'keydown', (e) => { if (e.key === 'Enter' && !send.disabled) transmit(); });

        const st = { fill: 'none', stroke: C.muted, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true' };
        const laptop = s('svg', Object.assign({ viewBox: '0 0 92 62' }, st), [
          s('rect', { x: 16, y: 6, width: 60, height: 40, rx: 3, fill: C.surface2 }), s('path', { d: 'M6 54h80l-8-8H14Z', fill: C.surface }),
          s('path', { d: 'm26 18 6 5-6 5M37 29h12', stroke: C.text })]);
        const specs = s('svg', Object.assign({ viewBox: '0 0 128 62' }, st), [
          s('rect', { x: 10, y: 20, width: 46, height: 30, rx: 12, fill: C.surface2 }), s('rect', { x: 72, y: 20, width: 46, height: 30, rx: 12, fill: C.surface2 }),
          s('path', { d: 'M56 32q8-7 16 0M11 28 6 10M117 28l5-18' }), s('circle', { cx: 111, cy: 25, r: 3.2, stroke: C.accent, fill: C.bg }),
          s('path', { d: 'M22 42l10-12M84 42l10-12', stroke: C.line2 })]);

        input.value = list(payload);
        S.body.append(
          cmdRow,
          h('div', { class: 'labx-panel labx-col' }, [cells, h('div', { class: 'lab-row' }, [input, send])]),
          info,
          h('div', { class: 'labx-stage lab-glasses-air' }, [laptop, wire, specs]),
          reply,
          h('p', { class: 'lab-label' }, 'self-test: CRC-16/MODBUS("123456789") = ' + hex4(check) + (check === 0x4B37 ? ' ✓' : ' ✗ expected 4B37')));
        read();
      }
    });
  })();

  /* ================= 3. quorum ================= */
  (function () {
    /* confidences are compared in whole hundredths so 0.70 is exactly 0.70 */
    function decide(st) {
      const votes = st.models.map((m) => m.invalid ? { name: m.name, action: 'hold', c: 0, invalid: true } : { name: m.name, action: m.action, c: Math.round(m.conf * 100) });
      const sum = votes.reduce((a, v) => a + v.c, 0), need = 70 * votes.length;
      const mean = (Math.round(sum / votes.length) / 100).toFixed(2);
      const same = votes.every((v) => v.action === votes[0].action), act = votes[0].action, sure = sum >= need;
      const lines = [['parse', votes.map((v) => v.name.toLowerCase() + (v.invalid ? ' ✗ invalid JSON, counts as hold' : ' ✓ ' + v.action + ' ' + (v.c / 100).toFixed(2))).join('   ')]];
      const end = (code, text, risk) => {
        lines.push(['risk', risk || 'not reached'], ['result', text]);
        return { code: code, lines: lines, result: text, quorum: !!risk, ordered: code === 'order' };
      };
      lines.push(['vote', same
        ? 'unanimous ' + act + ' ✓   mean confidence ' + mean + (sure ? ' ≥ 0.70 ✓' : ' < 0.70 ✗')
        : 'split ✗   ' + votes.map((v) => v.action).join(' vs ')]);
      if (!same) return end('split', 'no quorum: models disagree');
      if (act === 'hold') return end('hold', 'hold: nothing to order');
      if (!sure) return end('unsure', 'no quorum: agreed, but not confident enough');
      const buy = act === 'buy';
      const checks = [
        ['kill switch', !st.kill, 'kill', 'blocked: KILL file present'],
        ['drawdown', !st.halt, 'halt', 'halted: equity is more than 15% below its peak'],
        ['orders today ' + st.orders + '/2', st.orders < 2, 'orders', 'blocked: 2 orders already sent today'],
        buy ? ['cash', true] : ['position held', !!st.held, 'short', 'no shorting: nothing to close']
      ];
      if (buy) checks.push(['20% position cap', true]);
      const risk = checks.map((c) => c[0] + (c[1] ? ' ✓' : ' ✗')).join('  ');
      const bad = checks.find((c) => !c[1]);
      if (bad) return end(bad[2], bad[3], risk);
      if (st.shadow) return end('shadow', 'SHADOW MODE: vote logged, no order sent', risk);
      return end('order', buy ? 'paper BUY SAMPLE · 10% of equity · stop-loss 8% below' : 'paper SELL SAMPLE · closes the held position', risk);
    }
    const fresh = () => ({
      models: [{ name: 'Claude', action: 'buy', conf: 0.8, invalid: false }, { name: 'Gemini', action: 'buy', conf: 0.65, invalid: false }],
      shadow: true, kill: false, halt: false, orders: 0, held: false
    });

    lab('quorum', {
      title: 'Run a vote',
      blurb: 'Set how two models vote, then see whether the rules let anything happen.',
      intro: 'Once per trading day both models see identical data and answer in strict JSON. An order needs both to agree with mean confidence of at least 0.70, then plain-code rails get the last word.',
      caption: '// the real voting rule and risk rails, with made-up inputs · paper trading only',
      core: { decide: decide, fresh: fresh },
      css: `
.lab-quorum-card{display:grid;gap:10px;align-content:start}
.lab-quorum-head{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.lab-quorum-json{margin:0;font-family:var(--mono);font-size:12px;line-height:1.55;color:var(--muted);border-left:2px solid var(--line2);padding-left:10px;overflow-wrap:anywhere;min-height:56px}
.lab-quorum-card .labx-check,.lab-quorum-rails .labx-check{width:100%}
.lab-quorum-rails{display:grid;gap:8px;align-content:start}
.lab-quorum-rails .lab-btn{padding:7px 10px;font-size:12.5px;min-height:38px}
.lab-quorum-trace{display:grid;gap:3px}
.lab-quorum-trace>div{display:grid;grid-template-columns:62px minmax(0,1fr)}
.lab-quorum-trace b{font-weight:400;color:var(--faint-text)}
.lab-quorum-trace>div:last-child{border-top:1px dashed var(--line2);padding-top:7px;margin-top:5px;font-weight:600}
.lab-quorum-foot{justify-content:space-between}
@container (min-width:520px){.lab-quorum-cols{grid-template-columns:repeat(2,minmax(0,1fr))}.lab-quorum-rails{grid-column:1/-1;grid-template-columns:repeat(2,minmax(0,1fr))}.lab-quorum-rails>.labx-h{grid-column:1/-1}}
@container (min-width:760px){.lab-quorum-cols{grid-template-columns:repeat(3,minmax(0,1fr))}.lab-quorum-rails{grid-column:auto;grid-template-columns:minmax(0,1fr)}}`,
      build(S) {
        const st = fresh();
        let runs = 0, quorums = 0, orders = 0;
        const trace = h('div', { class: 'lab-readout lab-quorum-trace', role: 'group', 'aria-label': 'Decision trace' });
        const tally = h('span', { class: 'lab-label' });
        const cards = st.models.map((m) => {
          const json = h('p', { class: 'lab-quorum-json' });
          const act = choice(m.name + ' action', ['buy', 'sell', 'hold'].map((a) => ({ label: a, value: a, aria: m.name + ' ' + a })), m.action, (v) => { m.action = v; update(); });
          const conf = slider(m.name + ' confidence', 0, 1, 0.05, m.conf, (v) => v.toFixed(2), (v) => { m.conf = v; update(); });
          const bad = check('returns invalid JSON', m.invalid, (v) => { m.invalid = v; update(); });
          const card = h('div', { class: 'labx-panel lab-quorum-card', role: 'group', 'aria-label': m.name + ' vote' }, [
            h('div', { class: 'lab-quorum-head' }, [h('p', { class: 'labx-h' }, m.name), h('span', { class: 'lab-cap' }, 'ticker SAMPLE')]), act, conf, bad, json]);
          card.sync = () => {
            act.set(m.action); conf.set(m.conf); bad.set(m.invalid);
            json.textContent = m.invalid ? '✗ “Sure! Looking at the data, I would probably lean towards…”'
              : '{"ticker": "SAMPLE", "action": "' + m.action + '", "confidence": ' + m.conf.toFixed(2) + ', "reason": "…"}';
          };
          return card;
        });
        const orderPick = choice('Orders already sent today', [0, 1, 2].map((n) => ({ label: String(n), value: n, aria: n + ' orders already sent today' })), 0, (v) => { st.orders = v; update(); });
        const rails = h('div', { class: 'labx-panel lab-quorum-rails', role: 'group', 'aria-label': 'Risk rails' }, [
          h('p', { class: 'labx-h' }, ['rails ', h('span', {}, '// models can’t override')]),
          check('shadow mode (default)', st.shadow, (v) => { st.shadow = v; update(); }),
          check('KILL file present', st.kill, (v) => { st.kill = v; update(); }),
          check('drawdown halt (−15% from peak)', st.halt, (v) => { st.halt = v; update(); }),
          check('position already held', st.held, (v) => { st.held = v; update(); }),
          h('div', {}, [h('p', { class: 'lab-label', style: 'margin:0 0 4px' }, 'orders already sent today'), orderPick])]);
        function update() {
          const d = decide(st);
          cards.forEach((c) => c.sync());
          trace.replaceChildren(...d.lines.map((l) => h('div', {}, [h('b', {}, l[0]), h('span', {}, l[1])])));
          tally.textContent = 'runs: ' + runs + ' · quorums: ' + quorums + ' · orders: ' + orders;
          S.say(d.lines[1][1] + '. ' + d.result);
          return d;
        }
        const randomise = go('randomise votes', () => {
          for (const m of st.models) {
            m.action = ['buy', 'sell', 'hold'][Math.floor(Math.random() * 3)];
            m.conf = Math.round((0.35 + Math.random() * 0.6) * 20) / 20;
            m.invalid = Math.random() < 0.08;
          }
          runs++;
          const d = decide(st);
          if (d.quorum) quorums++;
          if (d.ordered) orders++;
          update();
        });
        S.body.append(
          h('div', { class: 'labx-cols lab-quorum-cols' }, cards.concat(rails)),
          trace,
          h('div', { class: 'lab-row lab-quorum-foot' }, [h('div', { class: 'lab-row' }, [randomise, tally]), h('span', { class: 'lab-cap' }, 'made-up ticker, dice-roll votes, no real prices')]),
          h('p', { class: 'lab-label' }, 'The likeliest result is no edge. The log shows it either way.'));
        update();
      }
    });
  })();

  /* ================= 4. cipher ================= */
  (function () {
    const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const MESSAGES = ['MEET ME AT THE LIBRARY AT NOON', 'THE SOLDER IRON IS STILL HOT', 'BRING SNACKS FOR THE LONG DRIVE', 'LAST ONE HOME FEEDS THE CAT', 'THE BEST SEATS ARE UP FRONT', 'CHECK UNDER THE BLUE UMBRELLA', 'RAIN TODAY BUT CLEAR BY FRIDAY', 'SAVE ME A SLICE OF PIZZA'];

    /* random derangement of A–Z: reshuffle until no letter maps to itself */
    function makeKey(rnd) {
      rnd = rnd || Math.random;
      for (;;) {
        const a = AZ.split('');
        for (let i = 25; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        if (a.every((c, i) => c !== AZ[i])) return Object.fromEntries(a.map((c, i) => [AZ[i], c]));
      }
    }
    const split = (key) => [AZ.slice(0, 13), AZ.slice(13)].map((half) => Object.fromEntries(Array.from(half, (p) => [p, key[p]])));
    const encrypt = (text, key) => text.replace(/[A-Z]/g, (c) => key[c]);
    function decode(cipher, halves) {
      const back = {};
      halves.forEach((k) => { for (const p in k) back[k[p]] = p; });
      return cipher.replace(/[A-Z]/g, (c) => back[c] || '·');
    }
    const norm = (t) => t.toUpperCase().trim().replace(/\s+/g, ' ');
    function lev(a, b) {
      let row = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        row = next;
      }
      return row[b.length];
    }
    const judge = (answer, plain) => { const d = lev(norm(answer), norm(plain)); return { ok: d <= 2, distance: d }; };

    lab('cipher', {
      title: 'Play a round',
      blurb: 'One coded message, a key torn in half, and neither half is enough.',
      intro: 'Every letter is swapped for another. Player A’s half of the key covers A–M, player B’s covers N–Z. Show one half and try to read it, then show both.',
      caption: '// the real cipher engine, ported · the real game puts each half on a different phone',
      core: { makeKey: makeKey, split: split, encrypt: encrypt, decode: decode, lev: lev, judge: judge, MESSAGES: MESSAGES },
      css: `
.lab-cipher-msg{display:flex;flex-wrap:wrap;gap:12px 22px;padding:18px 16px;justify-content:center}
.lab-cipher-word{display:inline-flex;gap:3px}
.lab-cipher-ch{display:grid;justify-items:center;width:23px;font-family:var(--mono);line-height:1.3}
.lab-cipher-ch b{font-size:23px;font-weight:600;color:var(--text)}
.lab-cipher-ch i{font-style:normal;font-size:16px;color:var(--faint-text);border-top:1px solid var(--line2);width:100%;text-align:center;padding-top:3px;margin-top:3px}
.lab-cipher-ch i[data-on="1"]{color:var(--text);font-weight:600;border-top-color:var(--text)}
.lab-cipher-key{display:grid;gap:10px;align-content:start}
.lab-cipher-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
.lab-cipher-pair{font-family:var(--mono);font-size:13px;text-align:center;white-space:nowrap;color:var(--faint-text);background:var(--bg);border:1px dashed var(--line2);border-radius:5px;padding:4px 0}
.lab-cipher-pair[data-on="1"]{color:var(--text);border-style:solid;border-color:var(--muted)}
@container (min-width:640px){.lab-cipher-cols{grid-template-columns:repeat(2,minmax(0,1fr))}.lab-cipher-grid{grid-template-columns:repeat(7,minmax(0,1fr))}.lab-cipher-ch{width:27px}.lab-cipher-ch b{font-size:28px}}`,
      build(S) {
        let plain = '', cipher = '', halves = [], t0 = 0, done = false, last = -1;
        const shown = [false, false];
        const msg = h('div', { class: 'labx-stage lab-cipher-msg', role: 'group' });
        const status = h('div', { class: 'lab-readout' });
        const input = h('input', { type: 'text', class: 'labx-input', placeholder: 'type the message', 'aria-label': 'Your answer', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
        const say = (t) => { status.textContent = t; S.say(t); };
        const cards = [['Player A', 'letters A–M'], ['Player B', 'letters N–Z']].map((d, i) => {
          const grid = h('div', { class: 'lab-cipher-grid' });
          const tog = check('show this half', false, (v) => { shown[i] = v; draw(); progress(); });
          tog.setAttribute('aria-label', 'show ' + d[0] + ' half, ' + d[1]);
          const card = h('div', { class: 'labx-panel lab-cipher-key' }, [h('p', { class: 'labx-h' }, [d[0] + ' ', h('span', {}, '· ' + d[1])]), tog, grid]);
          card.sync = () => {
            tog.set(shown[i]);
            grid.replaceChildren(...Object.keys(halves[i]).map((p) => h('span', { class: 'lab-cipher-pair', 'data-on': shown[i] ? 1 : 0 }, p + '→' + (shown[i] ? halves[i][p] : '?'))));
          };
          return card;
        });
        const decoded = () => done ? plain : decode(cipher, halves.filter((_, i) => shown[i]));
        function draw() {
          const d = decoded();
          let i = 0;
          msg.replaceChildren(...cipher.split(' ').map((w) => {
            const word = h('span', { class: 'lab-cipher-word', 'aria-hidden': 'true' }, Array.from(w, (c, k) => {
              const p = d[i + k];
              return h('span', { class: 'lab-cipher-ch' }, [h('b', {}, c), h('i', { 'data-on': p === '·' ? 0 : 1 }, p)]);
            }));
            i += w.length + 1;
            return word;
          }));
          msg.setAttribute('aria-label', 'Ciphertext: ' + cipher + '. Decoded so far: ' + d.replace(/·/g, '_'));
          cards.forEach((c) => c.sync());
        }
        function progress() {
          if (done) return;
          const d = decoded(), total = d.replace(/ /g, '').length, left = (d.match(/·/g) || []).length;
          say(left === total ? 'no key shown: 0 of ' + total + ' letters decoded'
            : left ? total - left + ' of ' + total + ' letters decoded: the rest are on the other half'
              : 'both halves shown: all ' + total + ' letters decoded, now type it');
        }
        function fresh() {
          let n;
          do n = Math.floor(Math.random() * MESSAGES.length); while (n === last);
          last = n; plain = MESSAGES[n];
          const key = makeKey();
          halves = split(key); cipher = encrypt(plain, key);
          shown[0] = shown[1] = done = false; input.value = ''; t0 = Date.now();
          draw(); progress();
        }
        function submit() {
          if (done) return say('this one is finished: press new cipher for another');
          if (!input.value.trim()) return say('type an answer first');
          const r = judge(input.value, plain);
          if (!r.ok) return say('not yet ✗ (distance ' + r.distance + ')');
          const sec = Math.floor((Date.now() - t0) / 1000);
          done = true; draw();
          say('solved ✓ in ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') + ' (within 2 typos counts)');
        }
        S.on(input, 'keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
        S.body.append(
          msg,
          h('div', { class: 'labx-cols lab-cipher-cols' }, cards),
          h('div', { class: 'lab-row' }, [input, go('submit', submit), btn('new cipher', fresh),
            btn('give up', () => { if (done) return; done = true; shown[0] = shown[1] = true; draw(); say('revealed: ' + plain); })]),
          status,
          h('p', { class: 'lab-label' }, 'In the real game the answer box is shared: every keystroke syncs live between the two players’ phones.'));
        fresh();
      }
    });
  })();

  /* ================= 5. pedal ================= */
  (function () {
    const F0 = 196, N = 512, AMP = 0.6;
    const gainOf = (v) => Math.pow(40, v / 10);          // ×1 … ×40
    const cutOf = (v) => 400 * Math.pow(30, v / 10);     // 400 Hz … 12 kHz
    const shape = (x, g, mode) => mode === 'soft' ? Math.tanh(g * x) : mode === 'hard' ? clamp(g * x, -1, 1) : x;
    const lpA = (fc, fs) => 1 - Math.exp(-2 * Math.PI * fc / fs);

    /* one settled period of the output (N samples) */
    function wave(gain, tone, mode) {
      const g = gainOf(gain), a = lpA(cutOf(tone), N * F0), out = new Float64Array(N);
      let y = 0;
      for (let i = 0; i < N * 4; i++) {
        const v = shape(AMP * Math.sin(2 * Math.PI * i / N), g, mode);
        y = mode === 'bypass' ? v : y + a * (v - y);
        out[i % N] = y;
      }
      return out;
    }
    /* level of harmonics 1..8 relative to the fundamental */
    function harmonics(w) {
      const amp = [];
      for (let k = 1; k <= 8; k++) {
        let re = 0, im = 0;
        for (let i = 0; i < N; i++) { const t = 2 * Math.PI * k * i / N; re += w[i] * Math.cos(t); im += w[i] * Math.sin(t); }
        amp.push(Math.hypot(re, im));
      }
      return amp.map((a) => a / amp[0]);
    }

    function knob(S, label, size, value, fmt, onchange) {
      const input = h('input', { type: 'range', min: 0, max: 10, step: 0.1, class: 'lab-pedal-range', 'aria-label': label });
      input.value = value;
      const ptr = s('g', {}, [s('path', { d: 'M50 20v14', stroke: C.text, 'stroke-width': 4, 'stroke-linecap': 'round' })]);
      const ticks = [];
      for (let i = 0; i <= 10; i++) ticks.push(s('path', { d: 'M50 4v5', stroke: i % 5 ? C.steel : C.text, 'stroke-width': 1.6, transform: 'rotate(' + (-135 + i * 27) + ' 50 50)' }));
      const face = h('div', { class: 'lab-pedal-knob', style: 'width:' + size + 'px;height:' + size + 'px' }, [input,
        s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, ticks.concat([
          s('circle', { cx: 50, cy: 50, r: 36, fill: '#0a0e13', stroke: '#5a6b84', 'stroke-width': 2 }),
          s('circle', { cx: 50, cy: 50, r: 25, fill: '#1b2430', stroke: '#36445a', 'stroke-width': 1.5 }), ptr]))]);
      const val = h('span', { class: 'lab-label' });
      const show = () => {
        ptr.setAttribute('transform', 'rotate(' + (-135 + input.value * 27) + ' 50 50)');
        val.textContent = fmt(+input.value); input.setAttribute('aria-valuetext', val.textContent);
      };
      input.addEventListener('input', () => { show(); onchange(+input.value); });
      let drag = null;
      const angle = (e) => { const r = face.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; return Math.hypot(x, y) < 6 ? null : Math.atan2(y, x) * 180 / Math.PI; };
      S.on(face, 'pointerdown', (e) => { e.preventDefault(); input.focus({ preventScroll: true }); face.setPointerCapture(e.pointerId); drag = { a: angle(e), v: +input.value }; });
      S.on(face, 'pointermove', (e) => {
        if (!drag) return;
        const a = angle(e);
        if (a == null) return;
        if (drag.a != null) {
          const d = ((a - drag.a + 540) % 360) - 180;   // shortest way round
          drag.v = clamp(drag.v + d / 27, -0.5, 10.5);
          input.value = clamp(drag.v, 0, 10); show(); onchange(+input.value);
        }
        drag.a = a;
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => S.on(face, t, () => { drag = null; }));
      show();
      return h('div', { class: 'lab-pedal-unit' }, [face, h('span', { class: 'labx-h' }, label), val]);
    }

    lab('pedal', {
      title: 'Turn the gain up',
      blurb: 'Push a clean wave until its tops flatten, and watch new harmonics appear.',
      intro: 'Amplify a wave past what a circuit can swing and its tops get clipped. The flattened shape carries new frequencies, and that is the sound of distortion. Drag the knobs.',
      caption: '// what any distortion pedal does to a wave · an illustration, not a model of my circuit',
      core: { wave: wave, harmonics: harmonics, shape: shape, gainOf: gainOf, cutOf: cutOf },
      css: `
.lab-pedal-scope canvas{height:210px}
.lab-pedal-key{display:flex;flex-wrap:wrap;gap:4px 16px;font-family:var(--mono);font-size:12px;color:var(--muted)}
.lab-pedal-key b{font-weight:600;color:var(--text)}
.lab-pedal-bars{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:6px;font-family:var(--mono);font-size:12px;text-align:center;color:var(--muted)}
.lab-pedal-bar{display:grid;grid-template-rows:18px 62px 18px;align-items:end}
.lab-pedal-bar>div{height:100%;display:flex;align-items:flex-end;border-bottom:1px solid var(--muted)}
.lab-pedal-bar i{display:block;width:100%;background:repeating-linear-gradient(135deg,#dce5f0 0 3px,#8b9bb0 3px 6px);border-radius:3px 3px 0 0}
.lab-pedal-bar span:first-child{color:var(--text);font-size:11.5px}
.lab-pedal-box{display:grid;gap:14px;align-content:space-between;justify-items:center;border:1.5px solid var(--muted);border-radius:16px;padding:18px 14px}
.lab-pedal-knobs{display:flex;justify-content:center;gap:22px;align-items:end}
.lab-pedal-unit{display:grid;justify-items:center;gap:2px;text-align:center}
.lab-pedal-unit .lab-label{min-width:10ch}
.lab-pedal-knob{position:relative;cursor:grab;touch-action:none;border-radius:50%;user-select:none;-webkit-user-select:none}
.lab-pedal-knob:active{cursor:grabbing}
.lab-pedal-knob svg{display:block;width:100%;height:100%;pointer-events:none}
.lab-pedal-range{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;pointer-events:none}
.lab-pedal-knob:has(:focus-visible){outline:2px solid var(--accent);outline-offset:3px}
.lab-pedal-box .labx-choice{width:100%;justify-content:center}
.lab-pedal-stomp{appearance:none;background:none;border:0;padding:4px 14px;border-radius:12px;display:grid;justify-items:center;gap:6px;font-family:var(--mono);font-size:13px;font-weight:600;color:var(--text);cursor:pointer}
.lab-pedal-stomp:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.lab-pedal-stomp svg{width:62px;height:62px;display:block;transition:transform .08s}
.lab-pedal-stomp:active svg{transform:scale(.94)}
@container (min-width:640px){.lab-pedal-cols{grid-template-columns:minmax(0,1fr) 270px}}`,
      build(S) {
        const st = { gain: 6, tone: 8, mode: 'soft', last: 'soft' };
        const AC = window.AudioContext || window.webkitAudioContext;
        let audio = null, voice = null;
        const cv = h('canvas', { role: 'img', 'aria-label': 'Oscilloscope: dashed clean input sine and solid output wave' });
        const scope = h('div', { class: 'labx-stage lab-pedal-scope' }, [cv]);
        const bars = [];
        const barBox = h('div', { class: 'lab-pedal-bars', role: 'img' }, [1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
          const v = h('span', {}), i = h('i', {});
          bars.push([v, i]);
          return h('div', { class: 'lab-pedal-bar' }, [v, h('div', {}, i), h('span', {}, k + 'f')]);
        }));
        const read = h('div', { class: 'lab-readout' });

        function drawScope(w) {
          const W = scope.clientWidth, H = 210;
          if (!W) return;
          const g = fit(cv, W, H), mid = H / 2, sc = H / 2 / 1.22;
          g.clearRect(0, 0, W, H);
          g.lineWidth = 1; g.strokeStyle = C.line;
          g.beginPath();
          for (let i = 1; i < 10; i++) { const x = Math.round(W * i / 10) + .5; g.moveTo(x, 0); g.lineTo(x, H); }
          for (let i = 1; i < 8; i++) { const y = Math.round(H * i / 8) + .5; g.moveTo(0, y); g.lineTo(W, y); }
          g.stroke();
          g.strokeStyle = C.line2; g.beginPath(); g.moveTo(0, mid + .5); g.lineTo(W, mid + .5); g.stroke();
          g.setLineDash([2, 5]); g.strokeStyle = C.steel; g.beginPath();
          [1, -1].forEach((v) => { const y = Math.round(mid - v * sc) + .5; g.moveTo(0, y); g.lineTo(W, y); });
          g.stroke();
          g.fillStyle = C.faint; g.font = '11px ' + MONO; g.fillText('clip limit', W * .29, mid - sc + 14);
          const trace = (fn, dash, col, lw) => {
            g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath();
            for (let x = 0; x <= W; x++) g.lineTo(x, mid - fn(x / W * 2 * N) * sc);
            g.stroke();
          };
          trace((i) => AMP * Math.sin(2 * Math.PI * i / N), [5, 5], C.muted, 1.4);
          trace((i) => w[Math.floor(i) % N], [], C.text, 2.6);
          g.setLineDash([]);
        }
        function update() {
          const w = wave(st.gain, st.tone, st.mode), hs = harmonics(w).map((v) => Math.round(v * 100));
          drawScope(w);
          hs.forEach((v, i) => { bars[i][0].textContent = v + '%'; bars[i][1].style.height = Math.max(v, v ? 2 : 0) + '%'; });
          const lst = hs.map((v, i) => (i + 1) + 'f ' + v + '%').join('  ');
          barBox.setAttribute('aria-label', 'Harmonic levels relative to the fundamental: ' + lst);
          const on = st.mode !== 'bypass', added = hs.slice(1).some((v) => v > 0);
          read.textContent = (on ? 'gain ×' + gainOf(st.gain).toFixed(1) + ' · ' + st.mode + ' clip · tone ' + Math.round(cutOf(st.tone) / 100) / 10 + ' kHz' : 'bypass · the clean wave passes straight through')
            + '\n' + lst + '\n' + (added ? 'clipping both sides equally adds only odd harmonics: 3f, 5f, 7f' : 'a pure sine: one frequency, no harmonics');
          stomp.sync(); mode.set(st.mode);
          if (voice) voice.shaper.curve = curve();
          S.say(read.textContent);
        }
        function curve() {
          const c = new Float32Array(4097), g = gainOf(st.gain);
          for (let i = 0; i < c.length; i++) c[i] = shape(i / 2048 - 1, g, st.mode);
          return c;
        }
        function stop() {
          if (!voice) return;
          const v = voice; voice = null;
          v.osc.forEach((o) => { o.onended = null; try { o.stop(); } catch (e) { /* already ended */ } });
          v.out.disconnect(); hear.textContent = '▶' + VS + ' hear it';
        }
        function play() {
          stop();
          try { audio = audio || new AC(); } catch (e) { hear.hidden = halt.hidden = true; return; }
          if (audio.state === 'suspended') audio.resume();
          const t = audio.currentTime + 0.02, end = t + 1.2;
          const env = audio.createGain(), shaper = audio.createWaveShaper(), out = audio.createGain();
          env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(AMP, t + 0.006); env.gain.exponentialRampToValueAtTime(0.02, end);
          shaper.curve = curve(); shaper.oversample = '4x';
          out.gain.setValueAtTime(0.13, t); out.gain.setValueAtTime(0.13, end - 0.25); out.gain.linearRampToValueAtTime(0, end);
          /* same one-pole low-pass as the drawing */
          const a = st.mode === 'bypass' ? 1 : lpA(cutOf(st.tone), audio.sampleRate);
          const tone = audio.createIIRFilter([a], [1, a - 1]);
          const osc = [['triangle', 0.7], ['sawtooth', 0.3]].map((d) => {
            const o = audio.createOscillator(), m = audio.createGain();
            o.type = d[0]; o.frequency.value = F0; m.gain.value = d[1];
            o.connect(m).connect(env); o.start(t); o.stop(end);
            return o;
          });
          env.connect(shaper).connect(tone).connect(out).connect(audio.destination);
          voice = { osc: osc, shaper: shaper, out: out };
          osc[0].onended = stop;
          hear.textContent = '♪ playing';
        }
        S.onClose(() => { stop(); if (audio) audio.close(); audio = null; });

        const setMode = (m) => { st.mode = m; if (m !== 'bypass') st.last = m; update(); };
        const mode = choice('Clipping', [{ label: 'soft clip (tanh)', value: 'soft' }, { label: 'hard clip', value: 'hard' }, { label: 'bypass', value: 'bypass' }], st.mode, setMode);
        const stompText = h('span', {});
        const stomp = h('button', { type: 'button', class: 'lab-pedal-stomp', 'aria-label': 'Footswitch: effect on', onclick: () => setMode(st.mode === 'bypass' ? st.last : 'bypass') }, [
          s('svg', { viewBox: '0 0 62 62', fill: 'none', stroke: C.muted, 'stroke-width': 1.6, 'aria-hidden': 'true' }, [
            s('circle', { cx: 31, cy: 31, r: 29, fill: C.surface2 }), s('path', { d: 'M31 9 50 20v22L31 53 12 42V20Z' }), s('circle', { cx: 31, cy: 31, r: 14, fill: '#2a3648', stroke: C.text })]), stompText]);
        stomp.sync = () => { const on = st.mode !== 'bypass'; stomp.setAttribute('aria-pressed', String(on)); stompText.textContent = on ? '● ON' : '○ BYPASS'; };
        const hear = go('▶' + VS + ' hear it', play), halt = btn('■' + VS + ' stop', stop);
        if (!AC) hear.hidden = halt.hidden = true;

        S.body.append(
          h('div', { class: 'labx-cols lab-pedal-cols' }, [
            h('div', { class: 'labx-col' }, [
              scope,
              h('div', { class: 'lab-pedal-key' }, [h('span', {}, '╌╌ clean input'), h('span', {}, [h('b', {}, '━━ output')])]),
              barBox,
              h('div', { class: 'lab-row' }, [hear, halt, h('span', { class: 'lab-cap' }, 'one quiet plucked note, 196 Hz')])]),
            h('div', { class: 'labx-panel lab-pedal-box' }, [
              h('div', { class: 'lab-pedal-knobs' }, [
                knob(S, 'GAIN', 116, st.gain, (v) => v.toFixed(1) + ' (×' + gainOf(v).toFixed(gainOf(v) < 10 ? 1 : 0) + ')', (v) => { st.gain = v; update(); }),
                knob(S, 'TONE', 80, st.tone, (v) => v.toFixed(1), (v) => { st.tone = v; update(); })]),
              mode, stomp])]),
          read);
        S.watch(scope, () => drawScope(wave(st.gain, st.tone, st.mode)));
        update();
      }
    });
  })();

  /* ================= 6. rover ================= */
  (function () {
    const LIMIT = 2000, R = 21, VMAX = 125, WMAX = 2.7;
    const WIDE = { w: 600, h: 372, start: [70, 318, 0], boxes: [[180, 70, 84, 66], [360, 176, 62, 92], [478, 52, 66, 52], [70, 186, 58, 44]] };
    const SLIM = { w: 340, h: 300, start: [46, 256, 0], boxes: [[92, 64, 64, 50], [224, 120, 50, 66], [50, 164, 46, 34]] };

    /* pure-ish robot: only commands that arrive change what it does; the watchdog is its own */
    function makeBot(world) {
      const b = { act: 'stop', speed: 0.6, last: -Infinity, x: 0, y: 0, a: 0, timedOut: false };
      b.reset = (w) => { world = w || world; [b.x, b.y, b.a] = world.start; };
      b.command = (act, speed, now) => { b.act = act; b.speed = speed; b.last = now; b.timedOut = false; };
      b.hits = (x, y) => x < R || y < R || x > world.w - R || y > world.h - R || world.boxes.some((q) => {
        const dx = x - clamp(x, q[0], q[0] + q[2]), dy = y - clamp(y, q[1], q[1] + q[3]);
        return dx * dx + dy * dy < R * R;
      });
      /* returns true on the step where the watchdog fires */
      b.step = (dt, now) => {
        if (b.act === 'stop') return false;
        if (now - b.last >= LIMIT) { b.act = 'stop'; b.timedOut = true; return true; }
        for (let t = dt; t > 0; t -= 0.01) {
          const d = Math.min(t, 0.01);
          if (b.act === 'left' || b.act === 'right') { b.a += (b.act === 'left' ? -1 : 1) * WMAX * b.speed * d; continue; }
          const v = (b.act === 'back' ? -1 : 1) * VMAX * b.speed * d, x = b.x + Math.cos(b.a) * v, y = b.y + Math.sin(b.a) * v;
          if (b.hits(x, y)) break;
          b.x = x; b.y = y;
        }
        return false;
      };
      b.reset();
      return b;
    }

    lab('rover', {
      title: 'Drive the rover',
      blurb: 'Hold a direction to drive, then cut the connection and count to two.',
      intro: 'Holding a direction sends five commands a second. If none arrive for 2.0 seconds, the rover stops itself, so a lost connection never means a runaway robot.',
      caption: '// the real rover’s command set and 2-second watchdog, in a toy arena',
      core: { makeBot: makeBot, WIDE: WIDE, SLIM: SLIM, LIMIT: LIMIT },
      css: `
.lab-rover-arena{align-self:stretch;border:2px solid #6d7e95}
.lab-rover-arena canvas{touch-action:pan-y;cursor:default}
.lab-rover-arena canvas:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}
.lab-rover-side{display:grid;gap:12px;align-content:start}
.lab-rover-pad{display:grid;grid-template-columns:repeat(3,56px);grid-auto-rows:48px;gap:6px;justify-content:center}
.lab-rover-pad .lab-btn{padding:0;font-size:17px;color:var(--text);touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.lab-rover-pad .lab-btn[data-on="1"]{background:var(--text);color:var(--bg);border-color:var(--text)}
.lab-rover-link{margin:0;font-family:var(--mono);font-size:12.5px;color:var(--text);white-space:pre-wrap}
.lab-rover-dog{display:grid;gap:5px}
.lab-rover-meter{position:relative;height:14px;border:1px solid var(--muted);border-radius:4px;overflow:hidden;background:var(--bg)}
.lab-rover-meter i{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);background:repeating-linear-gradient(135deg,#dce5f0 0 4px,#8b9bb0 4px 8px)}
.lab-rover-dog p{margin:0;min-height:2.9em}
.lab-rover-side .labx-check,.lab-rover-side .labx-go{width:100%}
.lab-rover-log{min-height:calc(6.4em + 22px)}
@container (min-width:640px){.lab-rover-cols{grid-template-columns:minmax(0,1fr) 262px;grid-template-rows:auto 1fr}.lab-rover-side{grid-area:1/2/3/3}}`,
      build(S) {
        let world = null, speed = 0.6, dropped = false, sent = 0, got = 0, lastSent = '', beat = 0, loop = 0, prev = 0, trail = [], demoT = 0;
        const bot = makeBot(WIDE), held = new Map(), log = [];
        const cv = h('canvas', { role: 'img', tabindex: '0', 'aria-label': 'Top-down arena with the rover. Focus here and hold W A S D or the arrow keys to drive.' });
        const arena = h('div', { class: 'labx-stage lab-rover-arena' }, [cv]);
        const link = h('p', { class: 'lab-rover-link' }), bar = h('i', {}), dog = h('p', { class: 'lab-label' });
        const logBox = h('div', { class: 'lab-readout lab-rover-log', 'aria-live': 'polite' });
        const now = () => performance.now();
        const note = (t) => { log.push(t); while (log.length > 4) log.shift(); logBox.replaceChildren(...log.map((x) => h('div', {}, x))); };

        function send(act) {
          sent++;
          const fresh = act !== lastSent;
          lastSent = act;
          if (dropped) { if (fresh) note('✗ ' + act + ' sent, never arrived'); }
          else { got++; bot.command(act, speed, now()); if (fresh) note('→ ' + act + (act === 'stop' ? '' : ' ×' + speed.toFixed(1))); }
          status(); wake();
        }
        const current = () => Array.from(held.values()).pop();
        function press(id, act) {
          if (held.has(id)) return;
          held.set(id, act); pads();
          S.clear(beat); send(act); beat = S.every(200, () => send(current()));
        }
        function release(id) {
          if (!held.delete(id)) return;
          pads();
          if (held.size) { send(current()); return; }
          S.clear(beat); beat = 0; send('stop'); lastSent = '';
        }
        const releaseAll = () => Array.from(held.keys()).forEach(release);
        function setLink(v) { dropped = v; drop.set(v); note(v ? 'connection dropped: commands stop arriving' : 'connection restored'); status(); wake(); }

        function status() {
          link.textContent = (dropped ? 'cmd ' + (sent % 2 ? '╌ ✗' : '✗ ╌') + ' rover  lost' : 'cmd ' + (held.size && sent % 2 ? ' ─→' : '→  ') + ' rover  link ok') + '\nsent ' + sent + ' · arrived ' + got;
          const age = (now() - bot.last) / 1000;
          const moving = bot.act !== 'stop';
          bar.style.transform = 'scaleX(' + (moving ? clamp(age / 2, 0, 1) : bot.timedOut ? 1 : 0) + ')';
          dog.textContent = moving ? 'last command ' + age.toFixed(1) + ' s ago · stops at 2.0 s'
            : bot.timedOut ? 'watchdog fired at 2.0 s · rover is stopped' : 'watchdog ready · rover is stopped';
        }

        function draw() {
          const W = arena.clientWidth;
          if (!W || !world) return;
          const k = W / world.w, g = fit(cv, W, world.h * k);
          cv.style.height = world.h * k + 'px';
          g.scale(k, k);
          g.clearRect(0, 0, world.w, world.h);
          g.lineWidth = 1; g.strokeStyle = C.line; g.beginPath();
          for (let x = 30; x < world.w; x += 30) { g.moveTo(x, 0); g.lineTo(x, world.h); }
          for (let y = 30; y < world.h; y += 30) { g.moveTo(0, y); g.lineTo(world.w, y); }
          g.stroke();
          for (const q of world.boxes) {
            g.fillStyle = C.surface2; g.strokeStyle = C.muted; g.lineWidth = 1.5;
            g.fillRect(q[0], q[1], q[2], q[3]); g.strokeRect(q[0], q[1], q[2], q[3]);
            g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] + q[2], q[1] + q[3]); g.moveTo(q[0] + q[2], q[1]); g.lineTo(q[0], q[1] + q[3]);
            g.strokeStyle = C.line2; g.stroke();
          }
          if (trail.length > 1) {
            g.strokeStyle = C.steel; g.lineWidth = 1.5; g.setLineDash([3, 6]); g.beginPath();
            trail.forEach((p) => g.lineTo(p[0], p[1])); g.lineTo(bot.x, bot.y); g.stroke(); g.setLineDash([]);
          }
          g.save(); g.translate(bot.x, bot.y); g.rotate(bot.a);
          g.lineWidth = 1.6; g.strokeStyle = C.text; g.lineJoin = 'round';
          const box = (x, y, w, hh, r, fill) => { g.beginPath(); g.roundRect(x, y, w, hh, r); g.fillStyle = fill; g.fill(); g.stroke(); };
          [[-17, -19], [5, -19], [-17, 12], [5, 12]].forEach((p) => box(p[0], p[1], 13, 7, 2, C.bg));
          box(-20, -12, 38, 24, 4, C.surface2);
          box(-13, -7, 15, 14, 2, C.bg);
          g.strokeStyle = C.accent; g.beginPath(); g.arc(11, 0, 3.6, 0, 7); g.stroke();
          g.beginPath(); g.moveTo(24, -5); g.lineTo(30, 0); g.lineTo(24, 5); g.stroke();
          g.restore();
          if (bot.timedOut || (dropped && bot.act !== 'stop')) {
            g.font = '600 13px ' + MONO; g.fillStyle = C.text; g.textAlign = 'center';
            const t = bot.timedOut ? '■ stopped itself' : 'no signal…', half = g.measureText(t).width / 2 + 8;
            g.fillText(t, clamp(bot.x, half, world.w - half), bot.y > 60 ? bot.y - 32 : bot.y + 44);
            g.textAlign = 'left';
          }
        }

        function tick(t, dt) {
          if (bot.step(dt, t)) { note('watchdog timeout — stopping robot'); }
          const p = trail[trail.length - 1];
          if (!p || Math.hypot(p[0] - bot.x, p[1] - bot.y) > 5) { trail.push([bot.x, bot.y]); if (trail.length > 260) trail.shift(); }
          status(); draw();
          return bot.act !== 'stop';
        }
        /* the loop only runs while the rover is moving */
        function wake() {
          if (loop || bot.act === 'stop') { if (!loop) draw(); return; }
          prev = now();
          if (S.still) {
            loop = S.every(100, () => { const t = now(), on = tick(t, Math.min(.3, (t - prev) / 1000)); prev = t; if (!on) { S.clear(loop); loop = 0; } });
            return;
          }
          const step = () => { const t = now(), on = tick(t, Math.min(.05, (t - prev) / 1000)); prev = t; loop = on ? S.raf(step) : 0; };
          loop = S.raf(step);
        }

        const PAD = [['forward', '▲', 2, 1], ['left', '◀', 1, 2], ['stop', '■', 2, 2], ['right', '▶', 3, 2], ['back', '▼', 2, 3]];
        const padBtns = {};
        const pad = h('div', { class: 'lab-rover-pad', role: 'group', 'aria-label': 'Drive controls, hold to drive' }, PAD.map((d) => {
          const act = d[0];
          const b = padBtns[act] = h('button', { type: 'button', class: 'lab-btn', 'aria-label': act, style: 'grid-column:' + d[2] + ';grid-row:' + d[3] }, d[1] + VS);
          if (act === 'stop') { b.addEventListener('click', () => { S.clear(demoT); releaseAll(); lastSent = ''; send('stop'); lastSent = ''; }); return b; }
          b.addEventListener('pointerdown', (e) => { if (e.button) return; b.setPointerCapture(e.pointerId); press('p' + e.pointerId, act); });
          ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => b.addEventListener(t, (e) => release('p' + e.pointerId)));
          b.addEventListener('contextmenu', (e) => e.preventDefault());
          b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press('b' + act, act); } });
          b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release('b' + act); } });
          b.addEventListener('blur', () => release('b' + act));
          /* a click with no pointer or key behind it comes from assistive tech: give it a short pulse */
          b.addEventListener('click', (e) => { if (e.detail === 0) { press('at', act); S.after(500, () => release('at')); } });
          return b;
        }));
        const pads = () => { const c = current(); for (const a in padBtns) padBtns[a].setAttribute('data-on', a === c ? '1' : '0'); };

        const KEYS = { w: 'forward', a: 'left', s: 'back', d: 'right', ArrowUp: 'forward', ArrowLeft: 'left', ArrowDown: 'back', ArrowRight: 'right' };
        const keyOf = (e) => e.key.length === 1 ? e.key.toLowerCase() : e.key;
        S.on(S.root, 'keydown', (e) => {
          const k = keyOf(e), act = KEYS[k];
          if (!act || e.ctrlKey || e.metaKey || e.altKey) return;
          const arrow = k.length > 1;
          if (arrow && e.target !== cv) return;       // arrows belong to the slider and the page elsewhere
          if (e.target === cv) e.preventDefault();
          press('k' + k, act);
        });
        S.on(S.root, 'keyup', (e) => release('k' + keyOf(e)));
        S.on(S.root, 'focusout', (e) => { if (!S.root.contains(e.relatedTarget)) Array.from(held.keys()).filter((k) => k[0] === 'k').forEach(release); });
        S.on(window, 'blur', releaseAll);
        S.on(cv, 'pointerdown', () => cv.focus({ preventScroll: true }));

        const drop = check('drop the connection', false, setLink);
        const demo = go('▶' + VS + ' show me the watchdog', () => {
          S.clear(demoT); releaseAll();
          if (dropped) setLink(false);
          bot.reset(); trail = [];
          press('demo', 'forward');
          demoT = S.after(620, () => { setLink(true); release('demo'); });
        });
        const spd = slider('speed', 0, 1, 0.1, speed, (v) => '×' + v.toFixed(1), (v) => { speed = v; });

        S.body.append(
          h('div', { class: 'labx-cols lab-rover-cols' }, [
            arena,
            h('div', { class: 'labx-panel lab-rover-side' }, [
              pad, spd, link,
              h('div', { class: 'lab-rover-dog' }, [h('div', { class: 'lab-rover-meter', 'aria-hidden': 'true' }, bar), dog]),
              drop, demo]),
            logBox]));
        function layout() {
          const w = arena.clientWidth < 460 ? SLIM : WIDE;
          if (w !== world) { world = w; bot.reset(w); trail = []; }
          draw();
        }
        S.watch(arena, layout);
        layout(); pads(); status();
        note('hold W A S D, the arrow keys, or the pad to drive');
      }
    });
  })();

  /* ================= 7. arm ================= */
  (function () {
    const L1 = 170, L2 = 140, RMAX = L1 + L2, RMIN = L1 - L2, FLOOR = -70, HALF = 13;
    const VW = 560, VH = 326, OX = 106, OY = 214;       // shoulder position in the drawing
    const deg = (r) => r * 180 / Math.PI;

    const fk = (t1, t2) => ({ x: L1 * Math.cos(t1) + L2 * Math.cos(t1 + t2), y: L1 * Math.sin(t1) + L2 * Math.sin(t1 + t2) });
    /* pull a target back onto the reachable ring */
    function reach(x, y) {
      const d = Math.hypot(x, y);
      if (d >= RMIN && d <= RMAX) return { x: x, y: y, ok: true };
      const r = d > RMAX ? RMAX : RMIN, a = d ? Math.atan2(y, x) : 0;
      return { x: r * Math.cos(a), y: r * Math.sin(a), ok: false };
    }
    function ik(x, y, elbow) {
      const p = reach(x, y);
      const c = clamp((p.x * p.x + p.y * p.y - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
      const t2 = (elbow === 'up' ? -1 : 1) * Math.acos(c);
      const t1 = Math.atan2(p.y, p.x) - Math.atan2(L2 * Math.sin(t2), L1 + L2 * Math.cos(t2));
      return { t1: t1, t2: t2, x: p.x, y: p.y, ok: p.ok };
    }

    lab('arm', {
      title: 'Move the arm',
      blurb: 'Drag the target; the joint angles are solved for you. Then stack up a few pick-and-places.',
      intro: 'Drag the crosshair. Inverse kinematics finds the joint angles that put the gripper there, and there are usually two answers. This toy has 2 joints and stays in a flat plane.',
      caption: '// forward and inverse kinematics on a 2-joint toy · the real arm was a 6-joint UR3',
      core: { fk: fk, ik: ik, reach: reach, L1: L1, L2: L2 },
      css: `
.lab-arm-stage{background:var(--surface)}
.lab-arm-stage svg{touch-action:none;cursor:crosshair}
.lab-arm-stage svg:focus-visible{outline:2px solid var(--accent);outline-offset:-3px;border-radius:12px}
.lab-arm-t{font-family:var(--mono);font-size:12px;fill:var(--muted)}
.lab-arm-side{display:grid;gap:10px;align-content:start}
.lab-arm-xy{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.lab-arm-acts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.lab-arm-acts .lab-btn{padding-left:6px;padding-right:6px}
.lab-arm-score{margin:0;min-height:3.1em}
@container (max-width:519px){.lab-arm-t{font-size:19px}}
@container (min-width:640px){.lab-arm-cols{grid-template-columns:minmax(0,1fr) 270px}}`,
      build(S) {
        const tgt = { x: 200, y: 60 };
        let elbow = 'up', q = ik(tgt.x, tgt.y, elbow), goal = q, loop = 0, prev = 0, auto = null, holding = false, placed = 0, block = null, zone = 0, nextT = 0, dragging = false;
        const X = (x) => OX + x, Y = (y) => OY - y;
        const st = { fill: 'none', stroke: C.muted, 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
        const arc = (r) => 'M' + X(-r) + ' ' + OY + 'A' + r + ' ' + r + ' 0 0 1 ' + X(r) + ' ' + OY + 'A' + r + ' ' + r + ' 0 0 1 ' + X(-r) + ' ' + OY + 'Z';
        const E = {
          plan: s('path', { stroke: C.muted, 'stroke-dasharray': '2 6', 'stroke-width': 1.8 }), dots: s('g', { fill: C.bg, stroke: C.muted }),
          zone: s('g', {}, [s('path', { d: 'M-22-10V0h44v-10', stroke: C.text, 'stroke-dasharray': '4 3' }), s('text', { class: 'lab-arm-t', y: 24, 'text-anchor': 'middle', stroke: 'none' }, 'drop zone')]),
          block: s('g', {}, [s('rect', { x: -HALF, y: -HALF, width: 26, height: 26, rx: 2, fill: C.surface2, stroke: C.accent, 'stroke-width': 2 }), s('path', { d: 'M-7 7 7-7M-7-1l6-6M1 7l6-6', stroke: C.accent, 'stroke-width': 1.3 })]),
          l1: s('path', { stroke: C.muted, 'stroke-width': 17 }), l1b: s('path', { stroke: C.surface2, 'stroke-width': 13.5 }),
          l2: s('path', { stroke: C.muted, 'stroke-width': 13 }), l2b: s('path', { stroke: C.surface2, 'stroke-width': 9.5 }),
          elbow: s('circle', { r: 10, fill: C.bg, stroke: C.text }), jaw: s('g', { stroke: C.text, 'stroke-width': 2.4 }, [s('path', {})]),
          ghost: s('circle', { r: 9, stroke: C.text, 'stroke-dasharray': '3 3' }),
          cross: s('g', { stroke: C.text, 'stroke-width': 1.8 }, [s('circle', { r: 26, fill: 'transparent', stroke: 'none' }), s('circle', { r: 11 }), s('path', { d: 'M0-18V-5M0 5V18M-18 0H-5M5 0H18' })])
        };
        const svg = s('svg', Object.assign({ viewBox: '0 0 ' + VW + ' ' + VH, tabindex: '0', role: 'img', 'aria-label': 'Workbench with a two-link arm, a block and a drop zone. Arrow keys nudge the target.' }, st), [
          s('rect', { width: VW, height: Y(FLOOR), fill: C.bg, stroke: 'none' }),
          s('path', { d: arc(RMAX) + arc(RMIN), 'fill-rule': 'evenodd', fill: 'rgba(139,155,176,.06)', stroke: C.line2, 'stroke-dasharray': '5 5' }),
          s('rect', { x: 0, y: Y(FLOOR), width: VW, height: VH, fill: C.surface, stroke: 'none' }), s('path', { d: 'M0 ' + Y(FLOOR) + 'H' + VW }),
          s('text', { class: 'lab-arm-t', x: X(0), y: Y(FLOOR) + 24, 'text-anchor': 'middle', stroke: 'none' }, 'base'),
          E.zone, E.plan, E.dots, E.block,
          s('path', { d: 'M' + X(-26) + ' ' + Y(FLOOR) + 'l8-46h36l8 46Z', fill: C.surface2 }),
          E.l1, E.l1b, E.l2, E.l2b, s('circle', { cx: X(0), cy: Y(0), r: 14, fill: C.bg, stroke: C.text }), s('circle', { cx: X(0), cy: Y(0), r: 4, fill: C.text, stroke: 'none' }),
          E.elbow, E.jaw, E.ghost, E.cross]);
        const stage = h('div', { class: 'labx-stage lab-arm-stage' }, [svg]);
        const read = h('div', { class: 'lab-readout' }), score = h('p', { class: 'lab-label lab-arm-score' });
        const f1 = (v) => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1), f0 = (v) => String(Math.round(v) || 0);

        const tell = (t) => { score.textContent = t; S.say(t); };
        function deal() {
          const near = 80 + Math.random() * 60, far = 200 + Math.random() * 75, flip = Math.random() < .5;
          block = { x: Math.round(flip ? far : near), y: FLOOR + HALF }; zone = Math.round(flip ? near : far);
          E.zone.setAttribute('transform', 'translate(' + X(zone) + ' ' + Y(FLOOR) + ')'); E.plan.setAttribute('d', 'M0 0'); E.dots.replaceChildren();
        }
        function draw() {
          const p1 = { x: L1 * Math.cos(q.t1), y: L1 * Math.sin(q.t1) }, p2 = fk(q.t1, q.t2);
          if (holding) { block.x = p2.x; block.y = p2.y; }
          const d1 = 'M' + X(0) + ' ' + Y(0) + 'L' + X(p1.x) + ' ' + Y(p1.y);
          /* the drawn link stops at the wrist, 24 units short of the tool point */
          const a = q.t1 + q.t2, wx = p2.x - 24 * Math.cos(a), wy = p2.y - 24 * Math.sin(a), d2 = 'M' + X(p1.x) + ' ' + Y(p1.y) + 'L' + X(wx) + ' ' + Y(wy);
          E.l1.setAttribute('d', d1); E.l1b.setAttribute('d', d1); E.l2.setAttribute('d', d2); E.l2b.setAttribute('d', d2);
          E.elbow.setAttribute('cx', X(p1.x)); E.elbow.setAttribute('cy', Y(p1.y));
          const w = holding ? 14 : 19;
          E.jaw.setAttribute('transform', 'translate(' + X(p2.x) + ' ' + Y(p2.y) + ') rotate(' + -deg(a) + ')');
          E.jaw.firstChild.setAttribute('d', 'M-22 0h4M-18-' + w + 'V' + w + 'M-18-' + w + 'H8M-18 ' + w + 'H8');
          E.block.setAttribute('transform', 'translate(' + X(block.x) + ' ' + Y(block.y) + ')' + (holding ? ' rotate(' + -deg(a) + ')' : ''));
          E.cross.setAttribute('transform', 'translate(' + X(tgt.x) + ' ' + Y(tgt.y) + ')');
          E.ghost.setAttribute('cx', X(goal.x)); E.ghost.setAttribute('cy', Y(goal.y)); E.ghost.style.display = goal.ok ? 'none' : '';
        }
        function solve(announce) {
          goal = ik(tgt.x, tgt.y, elbow);
          const p = fk(goal.t1, goal.t2), good = Math.hypot(p.x - goal.x, p.y - goal.y) < 0.01;
          const low = L1 * Math.sin(goal.t1) < FLOOR + 8;
          read.textContent = 'target (' + f0(tgt.x) + ', ' + f0(tgt.y) + ')  ' + (goal.ok ? 'in reach ✓' : 'out of reach ✗')
            + '\nθ1 ' + f1(deg(goal.t1)) + '°   θ2 ' + f1(deg(goal.t2)) + '°\nFK(θ1, θ2) = (' + f0(p.x) + ', ' + f0(p.y) + ') ' + (good ? '✓' : '✗')
            + '\n' + (!goal.ok ? 'clamped to the nearest point it can reach' : low ? 'elbow is through the bench: use elbow up' : 'elbow ' + elbow + ' solution');
          sx.set(tgt.x); sy.set(tgt.y);
          if (announce) S.say(read.textContent);
          if (S.still || auto) { q = { t1: goal.t1, t2: goal.t2 }; draw(); } else wake();
        }
        function wake() {
          if (loop) return;
          prev = performance.now();
          const step = () => {
            const t = performance.now(), k = 1 - Math.exp(-(t - prev) / 1000 * 11), a = goal.t1 - q.t1, b = goal.t2 - q.t2;
            prev = t;
            const near = Math.abs(a) + Math.abs(b) < 0.002;
            q = near ? { t1: goal.t1, t2: goal.t2 } : { t1: q.t1 + a * k, t2: q.t2 + b * k };
            draw(); loop = near ? 0 : S.raf(step);
          };
          loop = S.raf(step);
        }
        const moveTo = (x, y, say) => { tgt.x = clamp(x, 0, VW - OX - 14); tgt.y = clamp(y, FLOOR + HALF, OY - 14); solve(say); };
        const tip = () => fk(q.t1, q.t2);

        function setHold(v) { holding = v; grip.textContent = v ? 'release' : 'grab'; draw(); }
        function grab() {
          const p = tip();
          if (Math.hypot(p.x - block.x, p.y - block.y) > 16) { tell('gripper is not on the block ✗ move the crosshair onto it first'); return false; }
          S.clear(nextT); setHold(true); tell('holding the block ✓ carry it to the drop zone');
          return true;
        }
        function release() {
          setHold(false);
          const hit = Math.abs(block.x - zone) <= 16;
          block.x = clamp(block.x, 45, 300); block.y = FLOOR + HALF;
          if (hit) {
            block.x = zone; placed++;
            tell('placed ✓ ' + placed);
            nextT = S.after(1100, () => { if (!holding && !auto) { deal(); draw(); } });
          } else tell('missed the zone ✗ it dropped at x = ' + f0(block.x) + ', try again');
          draw();
        }
        function halt() { if (!auto) return; S.caf(auto.id); auto = null; autoB.textContent = '▶' + VS + ' auto'; }
        function runAuto() {
          if (auto) { halt(); tell('auto stopped'); return; }
          S.clear(nextT);
          if (Math.abs(block.x - zone) < 1 && !holding) deal();
          if (loop) { S.caf(loop); loop = 0; }
          elbow = 'up'; elb.set('up');
          const now = tip(), up = 46, down = FLOOR + HALF, pts = [];
          if (!holding) pts.push([block.x, up], [block.x, down, 'grab']);
          pts.push([holding ? now.x : block.x, up], [zone, up], [zone, down, 'release'], [zone, up]);
          E.plan.setAttribute('d', 'M' + X(now.x) + ' ' + Y(now.y) + pts.map((p) => 'L' + X(p[0]) + ' ' + Y(p[1])).join(''));
          E.dots.replaceChildren(...pts.map((p) => s('circle', { cx: X(p[0]), cy: Y(p[1]), r: 4 })));
          auto = { id: 0 };
          const act = (p) => { if (p[2] === 'grab') setHold(true); else if (p[2] === 'release') release(); };
          if (S.still) { pts.forEach((p) => { moveTo(p[0], p[1]); act(p); }); halt(); return; }
          autoB.textContent = '■' + VS + ' stop';
          tell('auto: following ' + pts.length + ' straight-line waypoints');
          let i = 0, from = [now.x, now.y], t0 = performance.now();
          const step = () => {
            const p = pts[i], len = Math.hypot(p[0] - from[0], p[1] - from[1]), dur = Math.max(120, len / 0.24), u = clamp((performance.now() - t0) / dur, 0, 1), e = u * u * (3 - 2 * u);
            moveTo(from[0] + (p[0] - from[0]) * e, from[1] + (p[1] - from[1]) * e);
            if (u === 1) { act(p); from = [p[0], p[1]]; t0 = performance.now(); i++; }
            if (i < pts.length) auto.id = S.raf(step);
            else { halt(); S.clear(nextT); nextT = S.after(900, () => { if (!holding && !auto) { deal(); draw(); } }); }
          };
          auto.id = S.raf(step);
        }

        const point = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * VW - OX, OY - (e.clientY - r.top) / r.height * VH]; };
        S.on(svg, 'pointerdown', (e) => { if (e.button) return; halt(); dragging = true; svg.setPointerCapture(e.pointerId); moveTo(...point(e)); });
        S.on(svg, 'pointermove', (e) => { if (dragging) moveTo(...point(e)); });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => S.on(svg, t, () => { if (dragging) { dragging = false; S.say(read.textContent); } }));
        S.on(svg, 'keydown', (e) => {
          const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key], n = e.shiftKey ? 2 : 10;
          if (!d) return;
          e.preventDefault(); halt(); moveTo(tgt.x + d[0] * n, tgt.y + d[1] * n, true);
        });

        const elb = choice('Elbow', [{ label: 'elbow up', value: 'up' }, { label: 'elbow down', value: 'down' }], elbow, (v) => { halt(); elbow = v; solve(true); });
        const sx = slider('target x', 0, VW - OX - 14, 1, tgt.x, f0, (v) => { halt(); moveTo(v, tgt.y, true); });
        const sy = slider('target y', FLOOR + HALF, OY - 14, 1, tgt.y, f0, (v) => { halt(); moveTo(tgt.x, v, true); });
        const grip = btn('grab', () => { halt(); if (holding) release(); else grab(); });
        const autoB = go('▶' + VS + ' auto', runAuto, { 'aria-label': 'auto: run the whole pick and place' });

        S.body.append(h('div', { class: 'labx-cols lab-arm-cols' }, [
          stage,
          h('div', { class: 'labx-panel lab-arm-side' }, [elb, h('div', { class: 'lab-arm-xy' }, [sx, sy]), read, h('div', { class: 'lab-arm-acts' }, [grip, autoB]), score])]));
        deal(); solve(false); score.textContent = 'put the crosshair on the block, grab, carry it to the drop zone, release';
      }
    });
  })();
})();
