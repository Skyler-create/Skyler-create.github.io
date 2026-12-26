window.SkyLabs = window.SkyLabs || { _labs: {}, register: function (n, d) { this._labs[n] = d; }, get: function (n) { return this._labs[n]; } };

/* =====================================================================
   Lab 1: arcvision. Take a shot, watch six tests vote on it.
   World units are CSS-like pixels in a fixed court (see COURTS); the
   canvas is scaled to fit. Physics runs at 240 Hz, the tracker at 60.
   ===================================================================== */
(function () {
  "use strict";

  var CSS = [
    ".lab-arc-root{color:var(--text);font-family:var(--body)}",
    ".lab-arc-root *{box-sizing:border-box}",
    ".lab-arc-intro{color:var(--muted);font-size:15px;line-height:1.6;max-width:72ch;margin:0 0 16px}",
    ".lab-arc-grid{display:grid;grid-template-columns:minmax(0,62fr) minmax(0,38fr);gap:20px;align-items:start}",
    ".lab-arc-narrow .lab-arc-grid{grid-template-columns:minmax(0,1fr)}",
    ".lab-arc-left,.lab-arc-panel{display:grid;gap:12px;min-width:0}",
    ".lab-arc-court{position:relative;border:1px solid var(--line2);border-radius:12px;overflow:hidden;background:var(--bg)}",
    ".lab-arc-court canvas{display:block;width:100%}",
    ".lab-arc-grab{position:absolute;width:92px;height:92px;margin:-46px 0 0 -46px;border-radius:50%;cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}",
    ".lab-arc-grab.lab-arc-held{cursor:grabbing}",
    ".lab-arc-busy .lab-arc-shot{opacity:.5;cursor:default}",
    ".lab-arc-btn-main{color:var(--text);border-color:var(--muted);font-weight:600}",
    ".lab-arc-steps{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-family:var(--mono);font-size:12px;color:var(--faint-text);list-style:none;margin:0;padding:0;min-height:32px}",
    ".lab-arc-steps li{display:flex;align-items:center;gap:6px}",
    ".lab-arc-steps b{font-weight:400;padding:4px 7px;border:1px solid transparent;border-radius:6px}",
    ".lab-arc-steps li[aria-current] b{color:var(--text);font-weight:600;border:2px solid var(--text);padding:3px 6px;background:var(--surface2)}",
    ".lab-arc-tests{list-style:none;margin:0;padding:0;border:1px solid var(--line2);border-radius:10px;background:var(--surface);overflow:hidden}",
    ".lab-arc-tests li{display:grid;grid-template-columns:58px minmax(0,1fr);gap:0 8px;padding:6px 12px;font-family:var(--mono);font-size:12px;line-height:1.5;border-top:1px solid var(--line)}",
    ".lab-arc-tests li:first-child{border-top:0}",
    ".lab-arc-mark{color:var(--faint-text)}",
    ".lab-arc-tests li[data-r='pass'] .lab-arc-mark{color:var(--accent);font-weight:600}",
    ".lab-arc-tests li[data-r='fail'] .lab-arc-mark{color:var(--text)}",
    ".lab-arc-name{color:var(--text)}",
    ".lab-arc-tests li[data-r='fail'] .lab-arc-name{color:var(--muted)}",
    ".lab-arc-why{display:block;color:var(--muted);font-size:11.5px}",
    ".lab-arc-verdict{min-height:122px}",
    ".lab-arc-narrow .lab-arc-need .lab-label{flex-basis:100%}",
    ".lab-arc-score{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 18px;align-items:center;border:1px solid var(--line2);border-radius:10px;background:var(--bg2);padding:10px 14px;font-family:var(--mono);font-size:13px;line-height:1.7}",
    ".lab-arc-score pre{font:inherit;margin:0;color:var(--text)}",
    ".lab-arc-score span{font-size:12px;line-height:1.5;color:var(--muted)}",
    ".lab-arc-root .lab-cap{margin:14px 0 0}"
  ].join("\n");

  var C = { bg: "#0b0f14", surface: "#121924", line: "#1e2836", line2: "#2a3648", text: "#dce5f0", muted: "#8b9bb0", faint: "#8291a6", accent: "#57e6a9", amber: "#ffc857" };
  var MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
  var DISP = '"Space Grotesk", Inter, sans-serif';

  var R = 9, GRAV = 700, SUB = 1 / 240, TICK = 1 / 60;
  var MAX_PULL = 135, PULL_POWER = 6.6, PULL_SHOWN = 0.5;
  var NEED_NET = 1.6, NEED_ORANGE = 0.5;

  var COURTS = {
    wide: court(640, 372, 330, 128, 280, 516, 166),
    tall: court(340, 372, 334, 80, 284, 240, 166)
  };
  function court(W, H, floor, bx, by, xL, rimY) {
    var xR = xL + 42, board = xR + 9;
    return {
      W: W, H: H, floor: floor, start: { x: bx, y: by }, xL: xL, xR: xR, rimC: (xL + xR) / 2, rimY: rimY,
      board: board, boardTop: rimY - 74, boardBot: rimY + 14,
      zone: { x1: xL - 8, x2: board, y1: rimY - 36, y2: rimY + 52 },
      net: { x1: xL, x2: xR, y1: rimY + 4, y2: rimY + 38 }
    };
  }

  var TESTS = [
    ["reached_rim", "ball crosses the rim line"],
    ["clean_y_descent", "no bounce back up"],
    ["no_x_bounce", "at most 2 sideways flips"],
    ["net_motion", "the net visibly moves"],
    ["appeared_below", "ball seen under the rim"],
    ["orange_net", "ball colour inside the net"]
  ];

  /* ---------- small helpers ---------- */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.28318 * Math.random()); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- physics ---------- */
  function newBall(x, y, vx, vy) {
    return { x: x, y: y, vx: vx, vy: vy, spin: 0, inNet: false, made: false, rim: 0, board: 0, boardFirst: false, floor: 0, above: false, hit: 0 };
  }
  // ball against a line segment (a rim point is a segment of zero length)
  function collide(b, ax, ay, bx, by, e) {
    var dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    var t = len ? clamp(((b.x - ax) * dx + (b.y - ay) * dy) / len, 0, 1) : 0;
    var nx = b.x - (ax + dx * t), ny = b.y - (ay + dy * t), d = Math.sqrt(nx * nx + ny * ny);
    if (d >= R || d === 0) return 0;
    nx /= d; ny /= d;
    b.x += nx * (R - d); b.y += ny * (R - d);
    var vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return 0;
    b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
    return -vn;
  }
  function stepBall(b, G) {
    var py = b.y, hit;
    b.vy += GRAV * SUB;
    b.x += b.vx * SUB; b.y += b.vy * SUB;
    b.spin += b.vx * SUB * 0.03;
    if (b.y < G.rimY - R) b.above = true;
    if (py < G.rimY && b.y >= G.rimY && b.x > G.xL && b.x < G.xR) { b.made = true; b.inNet = true; }
    if (b.inNet) {
      // the net drags on the ball and keeps it from leaving sideways
      b.vx *= 1 - 9 * SUB; b.vy *= 1 - 2.4 * SUB;
      if (b.x < G.xL + R) { b.x = G.xL + R; b.vx = Math.abs(b.vx) * 0.2; }
      if (b.x > G.xR - R) { b.x = G.xR - R; b.vx = -Math.abs(b.vx) * 0.2; }
      if (b.y > G.net.y2 || b.y < G.rimY - 2) b.inNet = false;
    } else {
      hit = collide(b, G.xL, G.rimY, G.xL, G.rimY, 0.55) || collide(b, G.xR, G.rimY, G.board, G.rimY, 0.5);
      if (hit) {
        b.rim++; b.hit = Math.max(b.hit, hit);
        if (Math.abs(b.vx) + Math.abs(b.vy) < 45) b.vx -= 45;   // never let it balance on the iron
      }
      hit = collide(b, G.board, G.boardTop, G.board, G.boardBot, 0.68);
      if (hit) { if (!b.rim && !b.board) b.boardFirst = true; b.board++; }
    }
    if (b.y > G.floor - R) {
      b.y = G.floor - R; b.vy = -Math.abs(b.vy) * 0.66; b.vx *= 0.8; b.floor++;
    }
  }
  // launch velocity that comes down on (tx, rim height) after peaking h above the rim
  function solve(G, tx, h) {
    var up = Math.sqrt(2 * GRAV * (G.start.y - G.rimY + h));
    var t = (up + Math.sqrt(2 * GRAV * h)) / GRAV;
    return { vx: (tx - G.start.x) / t, vy: -up };
  }
  function trial(G, v) {
    var b = newBall(G.start.x, G.start.y, v.vx, v.vy);
    for (var i = 0; i < 2400 && !b.made && !b.floor; i++) stepBall(b, G);
    return b;
  }
  var KINDS = {
    swish: { aim: function (G) { return G.rimC + rnd(-7, 7); }, ok: function (b) { return b.made && !b.rim && !b.board; } },
    rimout: { aim: function (G) { return Math.random() < 0.6 ? G.xL + rnd(-9, 9) : G.xR + rnd(-6, 10); }, ok: function (b) { return !b.made && b.rim; } },
    airball: { aim: function (G) { return G.xL - rnd(34, 95); }, ok: function (b) { return !b.made && !b.rim && !b.board; } },
    bank: { aim: function (G) { return G.board - R + (G.board - R - G.rimC) / 0.68 + rnd(-8, 8); }, ok: function (b) { return b.made && b.boardFirst; } },
    random: { aim: function (G) { return G.rimC + gauss() * 21; }, ok: function () { return true; } }
  };
  // Presets pick a launch whose real flight matches the button. What the tracker calls it is never scripted.
  function pickShot(G, kind) {
    var k = KINDS[kind], v;
    for (var i = 0; i < 400; i++) {
      v = solve(G, k.aim(G), rnd(66, 112));
      if (k.ok(trial(G, v))) break;
    }
    return v;
  }

  /* ---------- the net: a little cloth hanging from the rim ---------- */
  var NC = 6, NR = 5;
  function makeNet(G) {
    var n = [], r, c, w;
    for (r = 0; r < NR; r++) {
      w = 42 - r * 5.4;
      for (c = 0; c < NC; c++) {
        var x = G.rimC - w / 2 + w * c / (NC - 1), y = G.rimY + r * 9;
        n.push({ x: x, y: y, px: x, py: y, rx: x, ry: y });
      }
    }
    return n;
  }
  function link(a, b, pinA) {
    var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var rest = Math.sqrt((b.rx - a.rx) * (b.rx - a.rx) + (b.ry - a.ry) * (b.ry - a.ry));
    var k = (d - rest) / d * 0.35;
    if (pinA) { b.x -= dx * k; b.y -= dy * k; } else { a.x += dx * k / 2; a.y += dy * k / 2; b.x -= dx * k / 2; b.y -= dy * k / 2; }
  }
  function stepNet(net, b) {
    var i, p, vx, vy, dx, dy, d, sum = 0, pull = b ? 0.0035 : 0.012;   // firmer once the ball is gone, so it always hangs straight again
    for (i = NC; i < net.length; i++) {
      p = net[i];
      vx = (p.x - p.px) * 0.986; vy = (p.y - p.py) * 0.986;
      p.px = p.x; p.py = p.y;
      p.x += vx + (p.rx - p.x) * pull; p.y += vy + (p.ry - p.y) * pull;
      if (b) {
        dx = p.x - b.x; dy = p.y - b.y; d = Math.sqrt(dx * dx + dy * dy);
        if (d < R + 1.5 && d > 0) {
          p.x += dx / d * (R + 1.5 - d) * 0.5; p.y += dy / d * (R + 1.5 - d) * 0.3;
          p.py -= b.vy * SUB * 0.12; p.px -= b.vx * SUB * 0.05;
        }
      }
    }
    for (i = NC; i < net.length; i++) {
      link(net[i - NC], net[i], i < 2 * NC);
      if (i % NC) link(net[i - 1], net[i], false);
    }
    for (i = NC; i < net.length; i++) { p = net[i]; sum += Math.abs(p.x - p.rx) + Math.abs(p.y - p.ry); }
    return sum / (net.length - NC);
  }

  /* ---------- tracker: noisy detections in, one steady identity out ---------- */
  function axis(p) { return { p: p, v: 0, a: 4, b: 0, c: 90000 }; }   // position, velocity, covariance
  function predict(k, u) {
    var q = 2600 * TICK;
    k.p += k.v * TICK + u * TICK * TICK / 2; k.v += u * TICK;
    k.a += 2 * TICK * k.b + TICK * TICK * k.c + 0.2; k.b += TICK * k.c; k.c += q * q;
  }
  function correct(k, z) {
    var s = k.a + 2, g1 = k.a / s, g2 = k.b / s, e = z - k.p, a = k.a, b = k.b;
    k.p += g1 * e; k.v += g2 * e;
    k.a = (1 - g1) * a; k.c -= g2 * b; k.b = (1 - g1) * b;
  }
  function newTrack(id, x, y) { return { id: id, kx: axis(x), ky: axis(y), missed: 0, gap: 0, conf: 0.95, seen: true, pts: [] }; }
  function track(t, b, G) {
    predict(t.kx, 0); predict(t.ky, GRAV);
    if (t.gap > 0) t.gap--;
    else if (Math.random() < 0.016) t.gap = Math.floor(rnd(4, 8));    // short dropouts, about 8% of frames
    var zx = b.x + gauss() * 0.9, zy = b.y + gauss() * 0.9;
    var visible = t.gap === 0 && zx > -R && zx < G.W + R && zy > -R;
    var ex = zx - t.kx.p, ey = zy - t.ky.p;
    if (visible && Math.sqrt(ex * ex + ey * ey) < 40 + 10 * t.missed) {
      correct(t.kx, zx); correct(t.ky, zy);
      t.missed = 0; t.seen = true; t.conf = clamp(0.95 + gauss() * 0.02, 0.9, 0.99);
    } else { t.missed++; t.seen = false; }
    t.pts.push({ x: t.kx.p, y: t.ky.p, seen: t.seen });
  }

  /* ---------- evidence for the six tests, gathered only from what the tracker saw ---------- */
  function newEvidence() { return { entered: false, reached: false, up: 0, flips: 0, dir: 0, net: 0, below: false, orange: 0, last: null }; }
  function observe(ev, t, b, netMove, G) {
    var x = t.kx.p, y = t.ky.p, z = G.zone, l = ev.last, inside = x > z.x1 && x < z.x2 && y > z.y1 && y < z.y2;
    if (l && l.y < G.rimY && y >= G.rimY && x > z.x1 && x < z.x2) ev.reached = true;
    if (inside) {
      if (ev.entered && l) {
        if (l.y - y > 1.7) ev.up += l.y - y;
        var dx = x - l.x;
        if (Math.abs(dx) > 1.1) { if (ev.dir && (dx > 0) !== (ev.dir > 0)) ev.flips++; ev.dir = dx; }
      }
      ev.entered = true;
      if (y > G.rimY + 14 && y < G.net.y2 + 6 && x > G.xL + 3 && x < G.xR - 3) ev.below = true;
    }
    ev.net = Math.max(ev.net, netMove + Math.abs(gauss()) * 0.12);
    // share of the ball's pixels inside the net crop (bounding-box overlap), plus a little colour noise
    var n = G.net, ox = Math.min(b.x + R, n.x2) - Math.max(b.x - R, n.x1), oy = Math.min(b.y + R, n.y2) - Math.max(b.y - R, n.y1);
    var share = ox > 0 && oy > 0 ? ox * oy / (4 * R * R) : 0;
    ev.orange = Math.max(ev.orange, clamp(share * 0.9 + gauss() * 0.03, 0, 1));
    ev.last = { x: x, y: y };
  }
  function judge(ev) {
    var never = "never entered the zone";
    var flips = ev.flips + " sideways flip" + (ev.flips === 1 ? "" : "s") + ", limit 2";
    return [
      { ok: ev.reached, why: ev.reached ? "crossed rim line inside zone" : "never crossed inside the zone" },
      { ok: ev.entered && ev.up === 0, why: !ev.entered ? never : ev.up ? "bounced back up " + Math.max(1, Math.round(ev.up)) + " px" : "kept falling, no rebound" },
      { ok: ev.entered && ev.flips <= 2, why: ev.entered ? flips : never },
      { ok: ev.net >= NEED_NET, why: "net moved " + ev.net.toFixed(1) + ", needs " + NEED_NET.toFixed(1) },
      { ok: ev.below, why: ev.below ? "seen just under the rim" : "never seen under the rim" },
      { ok: ev.orange >= NEED_ORANGE, why: "ball colour " + Math.round(ev.orange * 100) + "%, needs " + Math.round(NEED_ORANGE * 100) + "%" }
    ];
  }

  /* ---------- the lab ---------- */
  var S = null;

  function html() {
    return '<p class="lab-arc-intro">Every shot becomes one attempt and resolves exactly once. Six independent tests vote; a make needs most of them. Drag the ball back and let go.</p>' +
      '<div class="lab-arc-grid"><div class="lab-arc-left">' +
      '<div class="lab-arc-court"><canvas role="img" aria-label="Side view of a basketball court: a camera and a ball on the left, a hoop on the right, with the tracker’s detection box and trail drawn over the ball. Use the shot buttons below to shoot."></canvas><div class="lab-arc-grab" aria-hidden="true"></div></div>' +
      '<div class="lab-row" role="group" aria-label="Take a shot">' +
      '<button type="button" class="lab-btn lab-arc-shot lab-arc-btn-main" data-shot="random">▶\uFE0E random shot</button>' +
      '<button type="button" class="lab-btn lab-arc-shot" data-shot="swish">swish</button>' +
      '<button type="button" class="lab-btn lab-arc-shot" data-shot="rimout">rim-out</button>' +
      '<button type="button" class="lab-btn lab-arc-shot" data-shot="airball">airball</button>' +
      '<button type="button" class="lab-btn lab-arc-shot" data-shot="bank">bank shot</button>' +
      '<button type="button" class="lab-btn" data-reset>reset</button></div>' +
      '<div class="lab-row lab-arc-need" role="group" aria-label="Tests required for a make"><span class="lab-label">tests required</span>' +
      '<button type="button" class="lab-btn" data-need="2" aria-pressed="false">2 lenient</button>' +
      '<button type="button" class="lab-btn" data-need="3" aria-pressed="true">3 balanced</button>' +
      '<button type="button" class="lab-btn" data-need="4" aria-pressed="false">4 strict</button></div>' +
      '</div><div class="lab-arc-panel">' +
      '<ol class="lab-arc-steps" aria-label="Shot state"><li data-st="IDLE"><b>IDLE</b><span aria-hidden="true">→</span></li><li data-st="ATTEMPTING"><b>ATTEMPTING</b><span aria-hidden="true">→</span></li><li data-st="RESOLVED"><b>RESOLVED</b></li></ol>' +
      '<ul class="lab-arc-tests" aria-label="The six tests">' + TESTS.map(function (t) {
        return '<li><span class="lab-arc-mark"></span><span><span class="lab-arc-name">' + t[0] + '</span><span class="lab-arc-why"></span></span></li>';
      }).join("") + '</ul>' +
      '<div class="lab-readout lab-arc-verdict" aria-live="polite"></div>' +
      '<div class="lab-arc-score"><pre></pre><span></span></div>' +
      '</div></div>' +
      '<p class="lab-cap">// a simplified browser version of the real tracker’s logic — the real one runs on YOLO detections from video</p>';
  }

  function mount(el, ctx) {
    if (S) unmount();
    if (!document.getElementById("lab-arc-css")) {
      var st = document.createElement("style"); st.id = "lab-arc-css"; st.textContent = CSS; document.head.appendChild(st);
    }
    var root = document.createElement("div");
    root.className = "lab-arc-root";
    root.innerHTML = html();
    el.appendChild(root);
    var q = function (s) { return root.querySelector(s); };
    S = {
      root: root, still: !!(ctx && ctx.reducedMotion), cv: q("canvas"), grab: q(".lab-arc-grab"), verdict: q(".lab-arc-verdict"),
      rows: root.querySelectorAll(".lab-arc-tests li"), steps: root.querySelectorAll(".lab-arc-steps li"),
      score: q(".lab-arc-score pre"), acc: q(".lab-arc-score span"),
      raf: 0, prev: 0, acum: 0, paused: false, clock: 0, clockAt: performance.now(),
      frame: 0, id: 1, need: 3, shots: [], state: "IDLE", G: null, s: 1,
      ball: null, trk: null, ev: null, flying: false, drag: null, stamp: null, dash: 0, touched: false, netMove: 0
    };
    S.c = S.cv.getContext("2d");
    root.addEventListener("click", onClick);
    S.grab.addEventListener("pointerdown", onDown);
    S.grab.addEventListener("pointermove", onMove);
    S.grab.addEventListener("pointerup", onUp);
    S.grab.addEventListener("pointercancel", onCancel);
    var me = S;
    S.ro = new ResizeObserver(function () { if (S === me) layout(); });
    S.ro.observe(root);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (S === me) draw(); });
    layout(); clearTests(); setState("IDLE"); showScore();
    S.verdict.textContent = "Waiting for a shot. Drag the ball back like a slingshot, or press a button.";
    kick();
  }
  function unmount() {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    S.ro.disconnect();
    S.root.remove();
    S = null;
  }
  function pause() {
    if (!S || S.paused) return;
    S.paused = true; S.clock += performance.now() - S.clockAt;
    cancelAnimationFrame(S.raf); S.raf = 0;
  }
  function resume() {
    if (!S || !S.paused) return;
    S.paused = false; S.clockAt = performance.now(); kick();
  }

  function layout() {
    var w = S.root.clientWidth;
    if (!w) return;
    S.root.classList.toggle("lab-arc-narrow", w < 720);
    var cw = S.cv.parentNode.clientWidth, G = cw < 460 ? COURTS.tall : COURTS.wide;
    if (G !== S.G) {   // the court changed shape: put a fresh ball on it
      S.G = G; S.net = makeNet(G); S.drag = null; S.stamp = null; S.trk = null;
      if (S.flying && S.state !== "RESOLVED") setState("IDLE");
      S.flying = false; busy(false); placeBall();
    }
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    S.s = cw / G.W;
    S.cv.style.height = Math.round(G.H * S.s) + "px";
    S.cv.width = Math.round(cw * dpr); S.cv.height = Math.round(G.H * S.s * dpr);
    S.k = S.s * dpr;
    S.grab.style.left = G.start.x * S.s + "px"; S.grab.style.top = G.start.y * S.s + "px";
    draw();
  }
  function placeBall() { S.ball = newBall(S.G.start.x, S.G.start.y, 0, 0); }
  function busy(on) {
    S.root.classList.toggle("lab-arc-busy", on);
    [].forEach.call(S.root.querySelectorAll(".lab-arc-shot"), function (b) { b.setAttribute("aria-disabled", on ? "true" : "false"); });
  }
  function nowFrame() { return Math.floor((S.clock + (S.paused ? 0 : performance.now() - S.clockAt)) * 0.06); }

  /* ---------- input ---------- */
  function onClick(e) {
    var b = e.target.closest ? e.target.closest("button") : null;
    if (!b) return;
    if (b.hasAttribute("data-shot")) {
      if (canShoot()) shoot(S.G.start, pickShot(S.G, b.getAttribute("data-shot")));
    } else if (b.hasAttribute("data-need")) {
      S.need = +b.getAttribute("data-need");
      [].forEach.call(S.root.querySelectorAll("[data-need]"), function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      if (S.shots.length && !(S.flying && S.state !== "RESOLVED") && S.state === "RESOLVED") score();
    } else if (b.hasAttribute("data-reset")) {
      S.shots = []; S.flying = false; S.drag = null; S.trk = null; S.stamp = null; S.net = makeNet(S.G);
      busy(false); placeBall(); clearTests(); setState("IDLE"); showScore();
      S.verdict.textContent = "Scoreboard cleared. Take a shot."; draw();
    }
  }
  function canShoot() { return !S.drag && (!S.flying || S.state === "RESOLVED"); }

  function onDown(e) {
    if (!canShoot() || (e.button && e.button !== 0)) return;
    e.preventDefault();
    if (S.flying) { S.flying = false; placeBall(); }
    S.trk = null; S.stamp = null; S.touched = true;
    S.drag = { x0: e.clientX, y0: e.clientY, px: 0, py: 0 };
    try { S.grab.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers cannot be captured */ }
    S.grab.classList.add("lab-arc-held");
    draw();
  }
  function onMove(e) {
    if (!S.drag) return;
    var dx = (e.clientX - S.drag.x0) / S.s, dy = (e.clientY - S.drag.y0) / S.s, d = Math.sqrt(dx * dx + dy * dy);
    if (d > MAX_PULL) { dx *= MAX_PULL / d; dy *= MAX_PULL / d; }
    S.drag.px = dx; S.drag.py = dy;
    var a = aim();
    S.ball.x = a.x; S.ball.y = a.y;
    draw();
  }
  function aim() {
    var d = S.drag, G = S.G;
    return {
      x: Math.max(R + 2, G.start.x + d.px * PULL_SHOWN), y: Math.min(G.floor - R, G.start.y + d.py * PULL_SHOWN),
      vx: -d.px * PULL_POWER, vy: -d.py * PULL_POWER, pull: Math.sqrt(d.px * d.px + d.py * d.py)
    };
  }
  function onUp(e) {
    if (!S.drag) return;
    onMove(e);
    var a = aim();
    S.drag = null; S.grab.classList.remove("lab-arc-held");
    if (a.pull < 16) {
      placeBall(); draw();
      S.verdict.textContent = "Pull further back, then let go. Down and to the left sends it up and to the right.";
      return;
    }
    shoot(a, a);
  }
  function onCancel() {
    if (!S.drag) return;
    S.drag = null; S.grab.classList.remove("lab-arc-held"); placeBall(); draw();
  }

  /* ---------- one shot ---------- */
  function shoot(from, v) {
    S.touched = true; S.stamp = null; S.flying = true; S.after = 0; S.ticks = 0; S.acum = 0;
    S.ball = newBall(from.x, from.y, v.vx, v.vy);
    S.trk = newTrack(S.id++, from.x, from.y);
    S.ev = newEvidence();
    S.frame = Math.max(S.frame + 1, nowFrame());
    clearTests("watching"); setState("IDLE"); busy(true);
    S.verdict.textContent = "Ball " + S.trk.id + " is in the air…";
    if (S.still) {   // no animation: run the whole flight now and show the finished trail
      while (S.flying && S.state !== "RESOLVED") tick();
      S.flying = false; S.net = makeNet(S.G); S.netMove = 0; busy(false); placeBall(); draw();
    } else kick();
  }
  function tick() {
    var i, b = S.ball, G = S.G, move = 0;
    for (i = 0; i < 4; i++) {
      b.hit = 0;
      stepBall(b, G);
      if (b.hit > 60) S.net.forEach(function (p, n) { if (n >= NC) p.py -= Math.min(b.hit, 300) * 0.0011 * (n % 2 ? 1 : 0.6); });
      move = Math.max(move, stepNet(S.net, b));
    }
    S.netMove = move; S.ticks++; S.frame++;
    if (S.state !== "RESOLVED") {
      track(S.trk, b, G);
      var x = S.trk.kx.p, y = S.trk.ky.p;
      if (S.state === "IDLE" && y < G.rimY && S.trk.ky.v > 60 && S.ticks > 6) { setState("ATTEMPTING"); S.ev.last = { x: x, y: y }; }
      if (S.state === "ATTEMPTING") {
        observe(S.ev, S.trk, b, move, G);
        if (y > G.zone.y2 || b.floor || S.ticks > 900) resolve();
      } else if (b.floor) noAttempt();
    } else if (++S.after > 75 || b.floor > 1) settle();
  }
  function settle() { S.flying = false; placeBall(); }
  function noAttempt() {
    S.flying = false; busy(false); placeBall(); clearTests();
    S.verdict.textContent = "No attempt logged for ball " + S.trk.id + ": it never dropped from above the rim, so there was nothing to call. Pull back further.";
  }
  function resolve() {
    setState("RESOLVED"); busy(false);
    S.shots.push({ tests: judge(S.ev), truth: S.ball.made, frame: S.frame, id: S.trk.id, make: false });
    score();
  }
  // (re)score the most recent shot against the current threshold
  function score() {
    var sh = S.shots[S.shots.length - 1], pass = [], fail = [];
    sh.tests.forEach(function (t, i) {
      (t.ok ? pass : fail).push(TESTS[i][0]);
      setRow(i, t.ok ? "pass" : "fail", t.ok ? "✓ pass" : "✗ fail", t.why);
    });
    sh.make = pass.length >= S.need;
    var tail = "  frame " + sh.frame + "  ball=" + sh.id;
    var log = sh.make ? "MAKE" + tail + "  [" + pass.length + "/6 " + pass.join(",") + "]"
      : "MISS (" + pass.length + "/6 failed:" + fail.join(",") + ")" + tail;
    var said = sh.make ? "MAKE" : "MISS", was = sh.truth ? "went in" : "missed";
    S.verdict.textContent = "";
    log.split(",").forEach(function (part, i) {   // let long lines break after a comma, not inside a test name
      if (i) { S.verdict.appendChild(document.createTextNode(",")); S.verdict.appendChild(document.createElement("wbr")); }
      S.verdict.appendChild(document.createTextNode(part));
    });
    S.verdict.appendChild(document.createTextNode("\n" + (sh.make === sh.truth ? "✓ correct: the ball really " + was : "✗ wrong: called " + said + ", actually " + was)));
    S.stamp = { make: sh.make, n: pass.length, wrong: sh.make !== sh.truth, t: S.still ? 1 : 0 };
    showScore(); draw(); kick();
  }
  function showScore() {
    var m = 0, ok = 0, n = S.shots.length;
    S.shots.forEach(function (s) { if (s.make) m++; if (s.make === s.truth) ok++; });
    S.score.textContent = "MAKES  " + m + " ✓\nMISSES " + (n - m) + " ✗";
    S.acc.textContent = "tracker vs truth: " + ok + " of " + n + " calls correct";
  }
  function setState(s) {
    S.state = s;
    [].forEach.call(S.steps, function (li) {
      if (li.getAttribute("data-st") === s) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
  }
  function setRow(i, r, mark, why) {
    var li = S.rows[i];
    li.setAttribute("data-r", r);
    li.querySelector(".lab-arc-mark").textContent = mark;
    li.querySelector(".lab-arc-why").textContent = why;
  }
  function clearTests(word) { TESTS.forEach(function (t, i) { setRow(i, "", word ? "…" : "· test", t[1]); }); }

  /* ---------- loop: runs only while something is moving ---------- */
  function moving() { return !S.still && (S.flying || S.netMove > 0.05 || (S.stamp && S.stamp.t < 1) || !S.touched); }
  function kick() { if (S && !S.raf && !S.paused && moving()) { S.prev = 0; S.raf = requestAnimationFrame(loop); } }
  function loop(now) {
    if (!S) return;   // S.raf stays set while this runs, so kick() cannot start a second loop
    var dt = S.prev ? Math.min(0.05, (now - S.prev) / 1000) : TICK;
    S.prev = now; S.acum += dt;
    while (S && S.acum >= TICK) {
      S.acum -= TICK;
      if (S.flying) tick();
      else if (S.netMove > 0.05) for (var i = 0; i < 4; i++) S.netMove = stepNet(S.net, null);
    }
    if (S.stamp && S.stamp.t < 1) S.stamp.t = Math.min(1, S.stamp.t + dt / 0.22);
    S.dash = (S.dash + dt * 24) % 44;
    draw();
    S.raf = moving() ? requestAnimationFrame(loop) : 0;
  }

  /* ---------- drawing ---------- */
  function text(str, x, y, size, color, align, weight, face) {
    var c = S.c;
    c.font = (weight || 400) + " " + size / S.s + "px " + (face || MONO);
    c.textAlign = align || "left"; c.fillStyle = color; c.fillText(str, x, y);
  }
  function seg(x1, y1, x2, y2, color, w) {
    var c = S.c; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = color; c.lineWidth = w; c.stroke();
  }
  function box(x, y, h, dash, color, w) {
    var c = S.c; c.setLineDash(dash); c.strokeStyle = color; c.lineWidth = w; c.strokeRect(x - h, y - h, 2 * h, 2 * h); c.setLineDash([]);
  }
  function draw() {
    if (!S || !S.G || !S.ball) return;
    var c = S.c, G = S.G, u = 1 / S.s, i, p, b = S.ball;
    c.setTransform(S.k, 0, 0, S.k, 0, 0);
    c.clearRect(0, 0, G.W, G.H);
    c.lineJoin = c.lineCap = "round";

    // floor and camera
    seg(10, G.floor, G.W - 10, G.floor, C.line2, 1.6);
    c.save(); c.translate(28, G.floor - 26); c.rotate(-0.21);
    c.fillStyle = C.surface; c.strokeStyle = C.amber; c.lineWidth = 1.4;
    c.beginPath(); c.rect(-10, -20, 20, 40); c.fill(); c.stroke();
    c.beginPath(); c.arc(0, -12, 2.4, 0, 7); c.fillStyle = C.amber; c.fill(); c.restore();
    text("one camera · no sensors", 12, G.floor + 24, 11, C.faint);

    // hoop zone and rim line, as the tracker sees them
    var z = G.zone;
    c.setLineDash([3, 5]); c.strokeStyle = C.muted; c.lineWidth = 1; c.strokeRect(z.x1, z.y1, z.x2 - z.x1 - 4, z.y2 - z.y1);
    c.setLineDash([8, 4]); seg(z.x1 - 62, G.rimY, G.xL - 4, G.rimY, C.muted, 1); c.setLineDash([]);
    text("rim line", z.x1 - 8, G.rimY + 15 * u, 11, C.faint, "right");
    text("hoop zone", z.x2 - 6, z.y2 + 16 * u, 11, C.faint, "right");

    // stand, backboard, net, rim
    var pole = G.board + 20;
    seg(G.board, G.rimY - 26, pole, G.rimY - 10, C.muted, 1.6);
    seg(pole, G.rimY - 10, pole, G.floor, C.muted, 2);
    seg(G.board, G.boardTop, G.board, G.boardBot, C.muted, 3);
    c.strokeStyle = "#6d7e95"; c.lineWidth = 1.1; c.beginPath();
    for (i = NC; i < S.net.length; i++) {
      p = S.net[i];
      if (i % NC) { c.moveTo(S.net[i - NC - 1].x, S.net[i - NC - 1].y); c.lineTo(p.x, p.y); }
      if (i % NC < NC - 1) { c.moveTo(S.net[i - NC + 1].x, S.net[i - NC + 1].y); c.lineTo(p.x, p.y); }
    }
    c.stroke();
    seg(G.xL, G.rimY, G.board, G.rimY, C.accent, 3);

    // before the first shot: a marching example arc, like the diagram above
    if (!S.touched) {
      var v = solve(G, G.rimC, 92);
      arc(G.start.x, G.start.y, v, (-v.vy + Math.sqrt(2 * GRAV * 92)) / GRAV, [6, 5], 0.45);
    }
    // trail of tracked centroids: dots = detected, open squares = predicted through a gap
    var t = S.trk;
    if (t && t.pts.length) {
      c.beginPath();
      t.pts.forEach(function (q, n) { if (n) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); });
      c.strokeStyle = "rgba(87,230,169,.5)"; c.lineWidth = 1.2; c.stroke();
      t.pts.forEach(function (q, n) {
        if (!q.seen) { if (n % 2) { c.strokeStyle = C.text; c.lineWidth = 1; c.strokeRect(q.x - 2.6, q.y - 2.6, 5.2, 5.2); } }
        else if (n % 3 === 0) { c.beginPath(); c.arc(q.x, q.y, 1.7, 0, 7); c.fillStyle = C.accent; c.fill(); }
      });
    }

    // slingshot
    if (S.drag) {
      var a = aim(), deg = Math.round(Math.atan2(-a.vy, a.vx) * 57.3);
      c.setLineDash([2, 4]); c.strokeStyle = C.muted; c.lineWidth = 1.2;
      c.beginPath(); c.arc(G.start.x, G.start.y, R, 0, 7); c.stroke(); c.setLineDash([]);
      seg(G.start.x, G.start.y, a.x, a.y, C.text, 1.4);
      if (a.pull >= 16) {
        c.fillStyle = C.amber;
        for (i = 1; i <= 15; i++) {
          var tt = i * 0.046;
          c.globalAlpha = 1 - i * 0.052;
          c.beginPath(); c.arc(a.x + a.vx * tt, a.y + a.vy * tt + GRAV * tt * tt / 2, 2.4, 0, 7); c.fill();
        }
        c.globalAlpha = 1;
        text("power " + Math.round(a.pull / MAX_PULL * 100) + "% · " + deg + "°", G.start.x + 30, G.start.y + 26, 12, C.text, "left", 600);
      }
    }

    // ball
    c.save(); c.translate(b.x, b.y); c.rotate(b.spin);
    c.beginPath(); c.arc(0, 0, R, 0, 7); c.fillStyle = "#2b2517"; c.fill();
    c.strokeStyle = C.amber; c.lineWidth = 1.7; c.stroke();
    c.lineWidth = 0.9; c.beginPath(); c.moveTo(-R, 0); c.lineTo(R, 0); c.moveTo(0, -R); c.lineTo(0, R); c.stroke();
    c.restore();

    // detector / tracker overlay
    if (!S.drag) {
      if (S.flying && t && S.state !== "RESOLVED") {
        var bx = t.kx.p, by = t.ky.p, left = bx > G.xL - 30;
        if (t.seen) { box(bx, by, 15, [5, 3], C.accent, 1.3); label("ball " + t.conf.toFixed(2), bx, by - 20, C.accent); }
        else { box(bx, by, 17, [2, 4], C.text, 1.5); label("predicted", bx, by - 22, C.text); }
        text("id " + t.id, left ? bx - 21 : bx + 21, by + 4, 11, C.text, left ? "right" : "left");
      } else if (!S.flying) {
        box(b.x, b.y, 15, [5, 3], C.accent, 1.3); label("ball 0.97", b.x, b.y - 20, C.accent);
        if (!S.touched) text("← drag back, let go", b.x + 23, b.y + 4, 12, C.text, "left", 600);
        else text("id " + S.id, b.x + 21, b.y + 4, 11, C.text);
      }
    }

    // the call
    if (S.stamp) {
      var e = 1 - Math.pow(1 - S.stamp.t, 3);
      c.save(); c.globalAlpha = e; c.translate(16, 38 * u); c.scale(1.25 - 0.25 * e, 1.25 - 0.25 * e);
      text(S.stamp.make ? "MAKE ✓" : "MISS ✗", 0, 0, 27, S.stamp.make ? C.accent : C.text, "left", 700, DISP);
      text(S.stamp.n + " of 6 tests passed", 1, 20 * u, 11.5, C.muted);
      if (S.stamp.wrong) text("✗ wrong call", 1, 38 * u, 11.5, C.amber, "left", 600);
      c.restore();
    }
  }
  function label(str, x, y, color) {
    var half = str.length * 3.4 / S.s;
    text(str, clamp(x, half + 4, S.G.W - half - 4), Math.max(y, 12), 11, color, "center");
  }
  function arc(x, y, v, T, dash, alpha) {
    var c = S.c; c.beginPath();
    for (var i = 4; i <= 40; i++) { var t = T * i / 40; c.lineTo(x + v.vx * t, y + v.vy * t + GRAV * t * t / 2); }
    c.setLineDash(dash); c.lineDashOffset = -S.dash; c.globalAlpha = alpha; c.strokeStyle = C.amber; c.lineWidth = 1.8; c.stroke();
    c.setLineDash([]); c.lineDashOffset = 0; c.globalAlpha = 1;
  }

  window.SkyLabs.register("arcvision", {
    title: "Take a few shots",
    blurb: "Take a few shots and watch the tracker call them.",
    mount: mount, unmount: unmount, pause: pause, resume: resume
  });
})();

/* =====================================================================
   Lab 2: twin. A generic leaf-spine toy: break it, then see which of
   four checks notices.
   ===================================================================== */
(function () {
  "use strict";

  var CSS = [
    ".lab-twin-root{color:var(--text);font-family:var(--body)}",
    ".lab-twin-root *{box-sizing:border-box}",
    ".lab-twin-intro{color:var(--muted);font-size:15px;line-height:1.6;max-width:72ch;margin:0 0 16px}",
    ".lab-twin-grid{display:grid;grid-template-columns:minmax(0,58fr) minmax(0,42fr);gap:20px;align-items:start}",
    ".lab-twin-narrow .lab-twin-grid{grid-template-columns:minmax(0,1fr)}",
    ".lab-twin-left,.lab-twin-right{display:grid;gap:12px;min-width:0}",
    ".lab-twin-right{gap:16px}",
    ".lab-twin-block{display:grid;gap:8px;min-width:0}",
    ".lab-twin-fabric{border:1px solid var(--line2);border-radius:12px;background:var(--bg);overflow:hidden}",
    ".lab-twin-status{font-family:var(--mono);font-size:12px;line-height:1.6;color:var(--text);padding:9px 14px;border-bottom:1px solid var(--line2);background:var(--surface)}",
    ".lab-twin-hint{font-family:var(--mono);font-size:12px;line-height:1.6;color:var(--muted);padding:8px 14px;border-top:1px solid var(--line2);min-height:56px}",
    ".lab-twin-fabric svg{display:block;width:100%;height:auto;font-family:var(--mono)}",
    ".lab-twin-fabric svg text{text-anchor:middle;pointer-events:none}",
    ".lab-twin-wire{stroke:#4a5a72;stroke-width:1.4;fill:none}",
    ".lab-twin-hit{stroke:transparent;stroke-width:17;fill:none}",
    ".lab-twin-node rect{fill:var(--surface);stroke:var(--muted);stroke-width:1.4}",
    ".lab-twin-spine rect{stroke:var(--accent);stroke-width:1.6}",
    ".lab-twin-node text{fill:var(--text);font-size:12px}",
    ".lab-twin-row{fill:var(--faint-text);font-size:11.5px}",
    ".lab-twin-live{cursor:pointer;outline:none}",
    ".lab-twin-live:hover .lab-twin-wire,.lab-twin-live:focus-visible .lab-twin-wire{stroke:var(--text);stroke-width:3}",
    ".lab-twin-live:hover rect,.lab-twin-live:focus-visible rect{stroke:var(--text);stroke-width:3}",
    ".lab-twin-cut .lab-twin-wire{stroke:var(--text);stroke-width:1.6;stroke-dasharray:1.5 7;stroke-linecap:round}",
    ".lab-twin-node.lab-twin-down rect{fill:url(#lab-twin-hatch);stroke:var(--text);stroke-dasharray:5 4}",
    ".lab-twin-down text{font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:4px}",
    ".lab-twin-tag rect{fill:var(--bg);stroke:var(--text);stroke-width:1.2}",
    ".lab-twin-tag text{fill:var(--text);font-size:11.5px;font-weight:600}",
    ".lab-twin-path{fill:none;stroke:var(--amber);stroke-width:2.2;stroke-dasharray:6 5}",
    ".lab-twin-ttl rect{fill:var(--bg);stroke:var(--amber);stroke-width:1}",
    ".lab-twin-ttl text{fill:var(--amber);font-size:11px}",
    ".lab-twin-pkt{fill:var(--amber);stroke:var(--bg);stroke-width:2}",
    ".lab-twin-dead{fill:var(--text);font-size:20px;font-weight:600;paint-order:stroke;stroke:var(--bg);stroke-width:5px}",
    ".lab-twin-scan rect{stroke:var(--text);stroke-width:2.6}",
    ".lab-twin-scan .lab-twin-wire{stroke:var(--muted);stroke-width:2.2}",
    ".lab-twin-root select.lab-btn{color:var(--text);padding:9px 10px}",
    ".lab-twin-root select option{background:var(--surface);color:var(--text)}",
    ".lab-twin-ping{min-height:82px}",
    ".lab-twin-go{color:var(--text);border-color:var(--muted);font-weight:600}",
    ".lab-twin-table{width:100%;border-collapse:separate;border-spacing:0;border:1px solid var(--line2);border-radius:10px;background:var(--surface);font-family:var(--mono);font-size:12px;line-height:1.5;table-layout:fixed}",
    ".lab-twin-table th,.lab-twin-table td{text-align:left;vertical-align:top;padding:7px 6px 7px 10px;font-weight:400;border-top:1px solid var(--line);overflow-wrap:anywhere}",
    ".lab-twin-table tr:first-child th,.lab-twin-table tr:first-child td{border-top:0}",
    ".lab-twin-table th{width:36%;color:var(--text)}",
    ".lab-twin-table td{color:var(--muted)}",
    ".lab-twin-table td:nth-child(2){width:68px;padding-left:4px;white-space:nowrap}",
    ".lab-twin-table tr[data-r='pass'] td:nth-child(2){color:var(--accent);font-weight:600}",
    ".lab-twin-table tr[data-r='fail'] td{color:var(--text)}",
    ".lab-twin-table tr[data-r='fail'] td:nth-child(2){font-weight:600}",
    ".lab-twin-table tr[data-r='run'] th{font-weight:600}",
    ".lab-twin-take{min-height:62px}",
    ".lab-twin-root .lab-cap{margin:14px 0 0}"
  ].join("\n");

  var NS = "http://www.w3.org/2000/svg", SP = 3, LF = 4;
  var LAYERS = ["LLDP wiring", "BGP sessions", "route tables", "TTL-checked ping"];
  var ASKS = ["every expected neighbour seen?", "every session Established?", "every leaf can reach every server?", "all server pairs reply, ttl=61?"];
  var MODES = {
    cut: "Click a cable between a leaf and a spine to cut it. Click again to repair.",
    bgp: "Click a spine to kill its BGP. Its cables stay up. Click again to repair.",
    route: "Click a leaf so it stops advertising its server. Click again to repair."
  };
  var S = null;

  function svg(tag, attrs, parent, txt) {
    var e = document.createElementNS(NS, tag), k;
    for (k in attrs) e.setAttribute(k, attrs[k]);
    if (txt != null) e.textContent = txt;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- the model: what is broken, and what follows from it ---------- */
  function noFaults() { return { cut: {}, bgp: {}, route: {} }; }
  function linkUp(l, s) { return !S.f.cut[l + "-" + s]; }
  function session(l, s) { return linkUp(l, s) && !S.f.bgp[s]; }
  // spines a leaf can use to reach the server under another leaf (its equal-cost paths)
  function paths(from, to) {
    var out = [];
    if (S.f.route[to]) return out;
    for (var s = 0; s < SP; s++) if (session(from, s) && session(to, s)) out.push(s);
    return out;
  }
  function pick(from, to) { var p = paths(from, to); return p.length ? p[(from + to + 1) % p.length] : -1; }
  function reaches(a, b) { return pick(a, b) >= 0 && pick(b, a) >= 0; }
  function eachPair(fn) { for (var a = 0; a < LF; a++) for (var b = 0; b < LF; b++) if (a !== b) fn(a, b); }
  function count(o) { return Object.keys(o).length; }

  function verify() {
    var miss = [], down = [], est = 0, l, s;
    for (l = 0; l < LF; l++) for (s = 0; s < SP; s++) {
      if (!linkUp(l, s)) miss.push("leaf" + (l + 1) + " ↔ spine" + (s + 1));
      if (session(l, s)) est++; else if (!S.f.bgp[s]) down.push("leaf" + (l + 1) + " ↔ spine" + (s + 1) + " down");
    }
    for (s = 0; s < SP; s++) if (S.f.bgp[s]) down.push("spine" + (s + 1) + ": all sessions down");
    var none = {}, byN = {}, bad = [], pairs = 0;
    eachPair(function (a, b) {
      var n = paths(a, b).length;
      pairs++;
      if (!n) (none[b] = none[b] || []).push("leaf" + (a + 1)); else byN[n] = (byN[n] || 0) + 1;
      if (!reaches(a, b)) bad.push([a, b]);
    });
    var rt = Object.keys(none).map(function (b) { return "no route ✗ to srv" + (+b + 1) + " from " + none[b].join(", "); });
    if (rt.length === LF && !count(byN)) rt = ["no route ✗ from any leaf to any other server"];
    [2, 1].forEach(function (n) { if (byN[n]) rt.push(byN[n] + " of " + pairs + " routes: " + n + " path" + (n > 1 ? "s" : "") + " ⚠\uFE0E expected 3"); });
    // name the server every failed pair has in common, when there is one
    var common = -1;
    for (l = 0; l < LF; l++) if (bad.length && bad.every(function (p) { return p[0] === l || p[1] === l; })) common = l;
    return [
      { ok: !miss.length, why: miss.length ? miss.join(", ") + " missing" : "12 of 12 cables as designed" },
      { ok: !down.length, why: down.length ? est + " of 12 Established. " + down.join(", ") : "12 of 12 Established" },
      { ok: !rt.length, why: rt.length ? rt.join("; ") : "every leaf → every server, 3 paths" },
      { ok: !bad.length, why: bad.length ? "unreachable ✗ " + bad.length + " of " + pairs + " pairs" + (common >= 0 ? ", all involving srv" + (common + 1) : "") : pairs + " of " + pairs + " pairs replied, ttl=61" }
    ];
  }
  function takeaway(r) {
    var c = count(S.f.cut), b = count(S.f.bgp), t = count(S.f.route), ping = r[3].ok;
    if (!c && !b && !t) return "All four layers agree. Now break something.";
    if ((c ? 1 : 0) + (b ? 1 : 0) + (t ? 1 : 0) > 1) {
      var hit = r.map(function (x, i) { return x.ok ? 0 : i + 1; }).filter(Boolean);
      return "Several kinds of fault at once: layer" + (hit.length > 1 ? "s " : " ") + hit.join(", ") + " caught something" + (ping ? ", while ping alone still says everything is fine." : ".");
    }
    if (c) return ping ? "Caught at layer 1: the wiring itself is wrong." : "Caught at layer 1: the wiring itself is wrong, and this time enough is cut that ping fails too.";
    if (t) return "Wiring and sessions are fine; only the route table and ping show it.";
    if (!ping) return "The wiring is perfect and nothing gets through: with every spine’s BGP down, layers 2, 3 and 4 all fail.";
    return "Ping still passed — traffic quietly took another spine. Only the BGP and route checks saw the dead switch" + (b > 1 ? "es." : ".");
  }

  /* ---------- lab ---------- */
  function html() {
    var opts = "", i;
    for (i = 1; i <= LF; i++) opts += '<option value="' + (i - 1) + '">srv' + i + "</option>";
    return '<p class="lab-twin-intro">A fabric can look healthy while part of it is dead, because traffic reroutes around the hole. So each layer gets its own check. Break something and run them.</p>' +
      '<div class="lab-twin-grid"><div class="lab-twin-left"><div class="lab-twin-fabric">' +
      '<div class="lab-twin-status">deploy status: 7 switches up, 4 servers up ✓ — looks healthy</div>' +
      '<div data-svg></div><div class="lab-twin-hint" aria-live="polite"></div></div></div>' +
      '<div class="lab-twin-right">' +
      '<div class="lab-twin-block"><span class="lab-label">1 · break something</span>' +
      '<div class="lab-row" role="group" aria-label="Fault tool">' +
      '<button type="button" class="lab-btn" data-mode="cut">cut a cable</button>' +
      '<button type="button" class="lab-btn" data-mode="bgp">kill BGP on a switch</button>' +
      '<button type="button" class="lab-btn" data-mode="route">drop a route</button></div>' +
      '<div class="lab-row"><button type="button" class="lab-btn" data-surprise>surprise me</button>' +
      '<button type="button" class="lab-btn" data-repair>repair everything</button></div></div>' +
      '<div class="lab-twin-block"><span class="lab-label">2 · ping across it</span>' +
      '<div class="lab-row"><select class="lab-btn" data-src aria-label="Ping from">' + opts + '</select><span class="lab-label" aria-hidden="true">→</span>' +
      '<select class="lab-btn" data-dst aria-label="Ping to">' + opts + '</select><button type="button" class="lab-btn lab-twin-go" data-ping>ping</button></div>' +
      '<div class="lab-readout lab-twin-ping" aria-live="polite">pick two servers and ping</div></div>' +
      '<div class="lab-twin-block"><span class="lab-label">3 · check every layer</span>' +
      '<div class="lab-row"><button type="button" class="lab-btn lab-twin-go" data-verify>▶\uFE0E run verification</button></div>' +
      '<table class="lab-twin-table" aria-label="Verification results"><tbody>' + LAYERS.map(function (n, k) {
        return '<tr><th scope="row">' + (k + 1) + " " + n + "</th><td></td><td></td></tr>";
      }).join("") + '</tbody></table>' +
      '<div class="lab-readout lab-twin-take" aria-live="polite"></div></div>' +
      '</div></div>' +
      '<p class="lab-cap">// a generic leaf-spine toy in your browser — not Lenovo’s code, data or topology</p>';
  }

  function mount(el, ctx) {
    if (S) unmount();
    if (!document.getElementById("lab-twin-css")) {
      var st = document.createElement("style"); st.id = "lab-twin-css"; st.textContent = CSS; document.head.appendChild(st);
    }
    var root = document.createElement("div");
    root.className = "lab-twin-root";
    root.innerHTML = html();
    el.appendChild(root);
    var q = function (s) { return root.querySelector(s); };
    S = {
      root: root, still: !!(ctx && ctx.reducedMotion), f: noFaults(), hidden: null, mode: "cut", narrow: null,
      holder: q("[data-svg]"), hint: q(".lab-twin-hint"), src: q("[data-src]"), dst: q("[data-dst]"),
      ping: q(".lab-twin-ping"), take: q(".lab-twin-take"), rows: root.querySelectorAll(".lab-twin-table tr"),
      raf: 0, prev: 0, queue: null, at: 0, paused: false
    };
    S.dst.value = "3";
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    S.src.addEventListener("change", function () { keepApart(S.src, S.dst); });
    S.dst.addEventListener("change", function () { keepApart(S.dst, S.src); });
    var me = S;
    S.ro = new ResizeObserver(function () { if (S === me) layout(); });
    S.ro.observe(root);
    layout(); setMode("cut"); clearResults("Nothing checked yet. Run it once healthy, then break something.");
  }
  function unmount() {
    if (!S) return;
    cancelAnimationFrame(S.raf);
    S.ro.disconnect(); S.root.remove(); S = null;
  }
  function pause() { if (S) { S.paused = true; cancelAnimationFrame(S.raf); S.raf = 0; } }
  function resume() { if (S && S.paused) { S.paused = false; S.prev = 0; if (S.queue) S.raf = requestAnimationFrame(loop); } }

  function keepApart(changed, other) {
    if (changed.value === other.value) other.value = String((+changed.value + 1) % LF);
    stop(); S.fx.textContent = ""; S.ping.textContent = "srv" + (+S.src.value + 1) + " → srv" + (+S.dst.value + 1) + ": press ping";
  }

  /* ---------- drawing the fabric ---------- */
  function layout() {
    var w = S.root.clientWidth;
    if (!w) return;
    S.root.classList.toggle("lab-twin-narrow", w < 720);
    var narrow = S.holder.clientWidth < 460;
    if (narrow !== S.narrow) { S.narrow = narrow; stop(true); build(); paint(); }
  }
  function build() {
    var n = S.narrow, W = n ? 340 : 560, H = n ? 392 : 500;
    var g = S.g = { W: W, H: H, ys: n ? 96 : 118, yl: n ? 236 : 300, yv: n ? 346 : 434 };
    g.sp = [1, 3, 5].map(function (k) { return W * k / 6; });
    g.lf = [1, 3, 5, 7].map(function (k) { return W * k / 8; });
    S.holder.textContent = "";
    var root = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "group", "aria-label": "Fabric: 3 spine switches, each cabled to 4 leaf switches, with one server under each leaf" }, S.holder);
    var defs = svg("defs", {}, root), pat = svg("pattern", { id: "lab-twin-hatch", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    svg("rect", { width: 7, height: 7, fill: "#0b0f14" }, pat);
    svg("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: "#8b9bb0", "stroke-width": 2 }, pat);
    svg("text", { x: W / 2, y: n ? 26 : 32, "class": "lab-twin-row" }, root, "core / spine");
    S.links = {}; S.spines = []; S.leaves = [];
    var wires = svg("g", {}, root), l, s;
    g.lf.forEach(function (x) { svg("line", { x1: x, y1: g.yl, x2: x, y2: g.yv, "class": "lab-twin-wire" }, wires); });
    for (l = 0; l < LF; l++) for (s = 0; s < SP; s++) {
      var a = svg("g", { "data-cut": l + "-" + s }, wires), at = { x1: g.lf[l], y1: g.yl, x2: g.sp[s], y2: g.ys };
      svg("line", at, a).setAttribute("class", "lab-twin-wire");
      svg("line", at, a).setAttribute("class", "lab-twin-hit");
      S.links[l + "-" + s] = a;
    }
    S.trace = svg("g", { "pointer-events": "none" }, root);
    for (s = 0; s < SP; s++) S.spines.push(node(root, g.sp[s], g.ys, n ? 80 : 98, n ? 36 : 42, "spine" + (s + 1), "lab-twin-spine", { "data-bgp": s }));
    for (l = 0; l < LF; l++) {
      S.leaves.push(node(root, g.lf[l], g.yl, n ? 66 : 88, n ? 34 : 38, "leaf" + (l + 1), "", { "data-route": l }));
      node(root, g.lf[l], g.yv, n ? 56 : 72, n ? 30 : 34, "srv" + (l + 1), "", {});
    }
    S.tags = svg("g", { "pointer-events": "none" }, root);
    S.fx = svg("g", { "pointer-events": "none" }, root);
  }
  function node(parent, x, y, w, h, name, cls, attrs) {
    var a = svg("g", attrs, parent);
    a.setAttribute("class", "lab-twin-node " + cls);
    svg("rect", { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 7 }, a);
    svg("text", { x: x, y: y + 4 }, a, name);
    return a;
  }
  function tag(parent, x, y, lines, cls) {
    var w = Math.max.apply(null, lines.map(function (t) { return t.length; })) * 7.2 + 12, h = lines.length * 15 + 5;
    var a = svg("g", { "class": cls }, parent);
    svg("rect", { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 5 }, a);
    lines.forEach(function (t, i) { svg("text", { x: x, y: y - h / 2 + 14 + i * 15 }, a, t); });
    return a;
  }
  function isHidden(kind, key) { return !!S.hidden && S.hidden.kind === kind && S.hidden.key === String(key); }
  function shown(kind, key) { return !!S.f[kind][key] && !isHidden(kind, key); }
  // reflect faults, tool mode and labels on the existing elements (keeps keyboard focus where it is)
  function paint() {
    var g = S.g;
    S.tags.textContent = "";
    function live(e, kind, what, on) {
      var active = S.mode === kind;
      e.classList.toggle("lab-twin-live", active);
      if (active) {
        e.setAttribute("role", "button"); e.setAttribute("tabindex", "0");
        e.setAttribute("aria-pressed", on ? "true" : "false"); e.setAttribute("aria-label", what);
      } else ["role", "tabindex", "aria-pressed", "aria-label"].forEach(function (k) { e.removeAttribute(k); });
    }
    Object.keys(S.links).forEach(function (k) {
      var l = +k[0], s = +k[2], on = shown("cut", k);
      S.links[k].classList.toggle("lab-twin-cut", on);
      live(S.links[k], "cut", "cable leaf" + (l + 1) + " to spine" + (s + 1) + (on ? ", cut" : ""), on);
      if (on) {
        var mx = (g.lf[l] + g.sp[s]) / 2, my = (g.yl + g.ys) / 2, t = svg("g", { "class": "lab-twin-tag" }, S.tags);
        svg("circle", { cx: mx, cy: my, r: 11, fill: "#0b0f14", stroke: "#dce5f0", "stroke-width": 1.2 }, t);
        svg("text", { x: mx, y: my + 5 }, t, "✂\uFE0E").style.fontSize = "14px";
      }
    });
    S.spines.forEach(function (e, s) {
      var on = shown("bgp", s);
      e.classList.toggle("lab-twin-down", on);
      live(e, "bgp", "spine" + (s + 1) + (on ? ", BGP down" : ""), on);
      if (on) tag(S.tags, g.sp[s], g.ys - (S.narrow ? 34 : 40), ["BGP ✗"], "lab-twin-tag");
    });
    S.leaves.forEach(function (e, l) {
      var on = shown("route", l);
      live(e, "route", "leaf" + (l + 1) + (on ? ", not advertising srv" + (l + 1) : ""), on);
      if (on) tag(S.tags, g.lf[l], (g.yl + g.yv) / 2, ["no route", "to srv" + (l + 1)], "lab-twin-tag");
    });
  }

  /* ---------- input ---------- */
  function onKey(e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var t = e.target.closest ? e.target.closest(".lab-twin-live") : null;
    if (t) { e.preventDefault(); hit(t); }
  }
  function onClick(e) {
    var t = e.target, b = t.closest && t.closest("button");
    if (b) {
      if (b.hasAttribute("data-mode")) setMode(b.getAttribute("data-mode"));
      else if (b.hasAttribute("data-repair")) { S.f = noFaults(); S.hidden = null; changed("Everything repaired."); }
      else if (b.hasAttribute("data-surprise")) surprise();
      else if (b.hasAttribute("data-ping")) ping();
      else if (b.hasAttribute("data-verify")) runVerify();
      return;
    }
    var n = t.closest && t.closest("[data-cut],[data-bgp],[data-route]");
    if (!n) return;
    if (n.classList.contains("lab-twin-live")) hit(n);
    else S.hint.textContent = n.hasAttribute("data-bgp") ? "That is a spine. Pick “kill BGP on a switch” to break it."
      : n.hasAttribute("data-route") ? "That is a leaf. Pick “drop a route” to break it." : "That is a cable. Pick “cut a cable” to break it.";
  }
  function setMode(m) {
    S.mode = m;
    [].forEach.call(S.root.querySelectorAll("[data-mode]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-mode") === m ? "true" : "false"); });
    paint(); S.hint.textContent = MODES[m];
  }
  function hit(n) {
    var kind = S.mode, key = n.getAttribute("data-" + kind);
    if (isHidden(kind, key)) { S.hidden = null; changed("You found the hidden fault: " + describe(kind, key) + "."); return; }
    if (S.f[kind][key]) { delete S.f[kind][key]; changed("Repaired: " + describe(kind, key, true) + "."); }
    else { S.f[kind][key] = true; changed("Broken: " + describe(kind, key) + ". The status line above has not noticed."); }
  }
  function describe(kind, key, fixed) {
    var n = +key[0] + 1;
    if (kind === "cut") return "cable leaf" + n + " ↔ spine" + (+key[2] + 1) + (fixed ? "" : " is cut");
    if (kind === "bgp") return "BGP on spine" + n + (fixed ? "" : " is down");
    return "leaf" + n + (fixed ? " advertises srv" + n + " again" : " stopped advertising srv" + n);
  }
  function changed(msg) {
    stop(true); paint();
    S.ping.textContent = "fabric changed: ping again";
    clearResults("The fabric changed since the last check. Run verification.");
    S.hint.textContent = msg;
  }
  function surprise() {
    var kind = ["cut", "bgp", "route"][Math.floor(Math.random() * 3)];
    var key = kind === "cut" ? Math.floor(Math.random() * LF) + "-" + Math.floor(Math.random() * SP) : String(Math.floor(Math.random() * (kind === "bgp" ? SP : LF)));
    S.f = noFaults(); S.f[kind][key] = true; S.hidden = { kind: kind, key: key };
    changed("One hidden fault is in there somewhere. Ping if you like, then run verification to find it.");
  }

  /* ---------- a tiny timeline: one RAF loop, only while something plays ---------- */
  function play(steps) {
    stop();
    if (S.still) { steps.forEach(function (s) { s.fn(1); }); return; }
    S.queue = steps; S.at = 0; S.prev = 0;
    if (!S.paused) S.raf = requestAnimationFrame(loop);
  }
  function stop(clear) {
    cancelAnimationFrame(S.raf); S.raf = 0; S.queue = null;
    if (S.g) { scan(-1); if (clear) { S.fx.textContent = ""; S.trace.textContent = ""; } }
  }
  function loop(now) {
    if (!S || !S.queue) return;
    S.raf = 0;
    S.at += S.prev ? Math.min(50, now - S.prev) : 0; S.prev = now;
    while (S.queue && S.queue.length) {
      var s = S.queue[0], p = Math.min(1, S.at / s.ms);
      if (p < 1) { s.fn(p); break; }
      S.at -= s.ms; S.queue.shift(); s.fn(1);
    }
    if (S.queue && S.queue.length) S.raf = requestAnimationFrame(loop); else S.queue = null;
  }

  /* ---------- ping ---------- */
  function ping() {
    var a = +S.src.value, b = +S.dst.value, g = S.g;
    stop(true);
    var go = pick(a, b), back = pick(b, a), head = "srv" + (a + 1) + " → srv" + (b + 1);
    var A = [g.lf[a], g.yv], LA = [g.lf[a], g.yl], LB = [g.lf[b], g.yl], B = [g.lf[b], g.yv];
    var steps = [], out = go < 0 ? [A, LA] : [A, LA, [g.sp[go], g.ys], LB, B];
    if (go >= 0) svg("path", { d: "M" + out.map(function (p) { return p.join(" "); }).join(" L"), "class": "lab-twin-path" }, S.trace);
    var pkt = svg("g", {}, S.fx), badge = svg("g", {}, S.fx);
    function leg(from, to, ttl, reply, ms) {
      var last = false;
      steps.push({
        ms: ms, fn: function (p) {
          var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, x = from[0] + (to[0] - from[0]) * e, y = from[1] + (to[1] - from[1]) * e;
          pkt.textContent = "";
          if (reply) svg("rect", { x: x - 6, y: y - 6, width: 12, height: 12, "class": "lab-twin-pkt" }, pkt);
          else svg("circle", { cx: x, cy: y, r: 7, "class": "lab-twin-pkt" }, pkt);
          tag(pkt, x > g.W - 74 ? x - 42 : x + 42, y - 2, [(reply ? "reply " : "ttl ") + ttl], "lab-twin-ttl");
          if (p === 1 && !reply && !last) {   // leave the TTL written on each hop
            last = true;
            var up = from[0] === to[0];
            tag(badge, (from[0] + to[0]) / 2, up ? g.yv - (S.narrow ? 27 : 32) : (from[1] + to[1]) / 2, [String(ttl)], "lab-twin-ttl");
          }
        }
      });
    }
    function end(msg, dead) {
      steps.push({
        ms: 1, fn: function () {
          pkt.textContent = "";
          if (dead) svg("text", { x: dead[0] + (S.narrow ? 26 : 36), y: dead[1] - (S.narrow ? 14 : 16), "class": "lab-twin-dead" }, S.fx, "✗");
          S.ping.textContent = msg;
        }
      });
    }
    S.ping.textContent = head + "\nsending…";
    if (go < 0) {
      leg(A, LA, 64, false, 420);
      end(head + "\nunreachable ✗\nleaf" + (a + 1) + " has no route to srv" + (b + 1), LA);
    } else {
      out.slice(1).forEach(function (p, i) { leg(out[i], p, 64 - i, false, 380); });
      if (back < 0) {
        leg(B, LB, 64, true, 260);
        end(head + "\nunreachable ✗\nrequest arrived, but leaf" + (b + 1) + " has no route back to srv" + (a + 1), LB);
      } else {
        var home = [B, LB, [g.sp[back], g.ys], LA, A];
        home.slice(1).forEach(function (p, i) { leg(home[i], p, 64 - i, true, 190); });
        end(head + "  reply ttl=61 ✓\nleaf" + (a + 1) + " → spine" + (go + 1) + " → leaf" + (b + 1) + "  (1 of " + paths(a, b).length + " paths)\nttl 64 → 63 → 62 → 61");
      }
    }
    play(steps);
  }

  /* ---------- verification ---------- */
  function setRow(i, r, mark, why) {
    var tr = S.rows[i];
    tr.setAttribute("data-r", r); tr.children[1].textContent = mark; tr.children[2].textContent = why;
  }
  function clearResults(msg) {
    for (var i = 0; i < 4; i++) setRow(i, "", "· not run", ASKS[i]);
    S.take.textContent = msg;
  }
  // light up the part of the fabric each layer looks at
  function scan(k) {
    Object.keys(S.links).forEach(function (l) { S.links[l].classList.toggle("lab-twin-scan", k === 0 || k === 3); });
    S.spines.forEach(function (e) { e.classList.toggle("lab-twin-scan", k === 1); });
    S.leaves.forEach(function (e) { e.classList.toggle("lab-twin-scan", k === 1 || k === 2); });
  }
  function runVerify() {
    stop(true);
    if (S.ping.textContent.indexOf("sending") >= 0) S.ping.textContent = "ping again";
    clearResults("Checking…");
    var r = verify(), steps = [];
    r.forEach(function (x, i) {
      var begun = false;
      steps.push({
        ms: 520, fn: function (p) {
          if (!begun) { begun = true; setRow(i, "run", "…", "checking"); if (!S.still) scan(i); }
          if (p === 1) setRow(i, x.ok ? "pass" : "fail", x.ok ? "✓ pass" : "✗ fail", x.why);
        }
      });
    });
    steps.push({
      ms: 1, fn: function () {
        scan(-1);
        if (S.hidden) {
          var h = S.hidden; S.hidden = null; paint();
          S.hint.textContent = "Found it: " + describe(h.kind, h.key) + ".";
        }
        S.take.textContent = takeaway(r);
      }
    });
    play(steps);
  }

  window.SkyLabs.register("twin", {
    title: "Break the fabric",
    blurb: "Cut a cable, then see which check catches it.",
    mount: mount, unmount: unmount, pause: pause, resume: resume
  });
})();
