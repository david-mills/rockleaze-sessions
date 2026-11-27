#!/usr/bin/env node
// Builds the 28-player passing, receiving and turning session:
//   index.html        the plan as a web page, with the practices animated
//   session-plan.pdf  the same plan to print (top-down diagrams)
//   videos/*.mp4      the same animations as phone videos   (skip with --no-video)
//   node session-plans/2026-12-passing-turning-28/build.js [--no-video]
// One set of scene data below drives all three. Our own designs, so fine to share.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const OUT = __dirname;

// ======================================================================
// Engine: browser-safe (it is inlined into animations.html and the video page)
// Scene units are metres. x across the pitch, y down it, top goals at y = 0.
// ======================================================================
function engine() {
  const COL = { red: '#d63a3a', yellow: '#f2b61b', coach: '#263238', cone: '#f07a1a' };
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = (u) => { u = Math.max(0, Math.min(1, u)); return 0.5 * u + 0.5 * u * u * (3 - 2 * u); };
  const isAt = (k) => typeof k[1] === 'string';

  function prepScene(sc) {
    sc.total = 0;
    sc.reps.forEach((r) => { r.byId = {}; r.actors.forEach((a) => { r.byId[a.id] = a; }); r.look = r.look || []; sc.total += r.dur; });
    return sc;
  }
  function actorPos(a, t) {
    const k = a.path;
    if (t <= k[0][0]) return [k[0][1], k[0][2]];
    for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
      const p = k[i - 1], q = k[i], u = ease((t - p[0]) / ((q[0] - p[0]) || 1));
      return [lerp(p[1], q[1], u), lerp(p[2], q[2], u)];
    }
    const l = k[k.length - 1]; return [l[1], l[2]];
  }
  function facing(a, t) {
    for (let b = 0; b < 1.5; b += 0.1) {
      const p = actorPos(a, t - b - 0.05), q = actorPos(a, t - b + 0.05);
      const dx = q[0] - p[0], dy = q[1] - p[1], m = Math.hypot(dx, dy);
      if (m > 0.01) return [dx / m, dy / m];
    }
    return a.face || [0, -1];
  }
  function attach(rep, id, t) { const a = rep.byId[id], p = actorPos(a, t), f = facing(a, t); return [p[0] + f[0] * 0.45, p[1] + f[1] * 0.45]; }
  const kfPos = (rep, k, t) => (isAt(k) ? attach(rep, k[1], t) : [k[1], k[2]]);
  function ballPos(rep, b, t) {
    if (t <= b[0][0]) return kfPos(rep, b[0], t);
    for (let i = 1; i < b.length; i++) if (t <= b[i][0]) {
      const p = b[i - 1], q = b[i];
      if (isAt(p) && isAt(q) && p[1] === q[1]) return attach(rep, p[1], t);
      let u = (t - p[0]) / ((q[0] - p[0]) || 1); u = 1 - (1 - u) * (1 - u);
      const A = kfPos(rep, p, p[0]), B = kfPos(rep, q, q[0]);
      return [lerp(A[0], B[0], u), lerp(A[1], B[1], u)];
    }
    return kfPos(rep, b[b.length - 1], t);
  }
  function owners(rep, t) {
    const s = {};
    rep.balls.forEach((b) => {
      const l = b[b.length - 1];
      if (t > l[0]) { if (isAt(l)) s[l[1]] = 1; return; }
      for (let i = 1; i < b.length; i++) if (t <= b[i][0]) { const p = b[i - 1], q = b[i]; if (isAt(p) && isAt(q) && p[1] === q[1]) s[p[1]] = 1; break; }
    });
    return s;
  }
  function locate(sc, T) {
    let t = ((T % sc.total) + sc.total) % sc.total;
    for (const r of sc.reps) { if (t < r.dur) return [r, t]; t -= r.dur; }
    return [sc.reps[0], 0];
  }

  // ---- pseudo-3D camera behind the bottom end, looking up the pitch
  const VW = 1080, VH = 1080, ZN = 40, F = 1990, K = 83580, YN = 1020;
  function P(sc, x, y, h) {
    const z = (sc.h + 2.5 - y) + ZN, s = F / z;
    return [VW / 2 + (x - sc.w / 2) * s, YN + K * (1 / z - 1 / ZN) - (h || 0) * s, s];
  }
  const pts = (a) => a.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const f1 = (v) => v.toFixed(1);

  function person(X, Y, s0, col, label, coach) {
    const s = s0 * 1.15;                       // figures drawn a touch larger than life so they read on a phone
    let g = `<ellipse cx="${f1(X)}" cy="${f1(Y)}" rx="${f1(0.38 * s)}" ry="${f1(0.13 * s)}" fill="rgba(0,0,0,.3)"/>`;
    g += `<rect x="${f1(X - 0.2 * s)}" y="${f1(Y - 0.5 * s)}" width="${f1(0.15 * s)}" height="${f1(0.5 * s)}" rx="${f1(0.05 * s)}" fill="#1b1b1b"/>`;
    g += `<rect x="${f1(X + 0.05 * s)}" y="${f1(Y - 0.5 * s)}" width="${f1(0.15 * s)}" height="${f1(0.5 * s)}" rx="${f1(0.05 * s)}" fill="#1b1b1b"/>`;
    g += `<rect x="${f1(X - 0.25 * s)}" y="${f1(Y - 0.66 * s)}" width="${f1(0.5 * s)}" height="${f1(0.22 * s)}" rx="${f1(0.06 * s)}" fill="${coach ? '#111' : '#f4f4f4'}"/>`;
    g += `<rect x="${f1(X - 0.28 * s)}" y="${f1(Y - 1.12 * s)}" width="${f1(0.56 * s)}" height="${f1(0.52 * s)}" rx="${f1(0.15 * s)}" fill="${col}" stroke="rgba(0,0,0,.35)" stroke-width="${f1(0.03 * s)}"/>`;
    g += `<circle cx="${f1(X)}" cy="${f1(Y - 1.29 * s)}" r="${f1(0.17 * s)}" fill="#e6bf9c"/>`;
    if (label) {
      const L = Math.max(0.4 * s, 21), w = (label.length * 0.66 + 0.8) * L, hh = L * 1.3, cy = Y - 1.55 * s - hh / 2;
      g += `<rect x="${f1(X - w / 2)}" y="${f1(cy - hh / 2)}" width="${f1(w)}" height="${f1(hh)}" rx="${f1(hh / 2)}" fill="${coach ? COL.yellow : 'rgba(0,0,0,.66)'}"/>`;
      g += `<text x="${f1(X)}" y="${f1(cy + L * 0.36)}" font-size="${f1(L)}" font-weight="700" text-anchor="middle" fill="${coach ? '#111' : '#fff'}">${label}</text>`;
    }
    return g;
  }
  function goal3d(sc, x, y, dir) {
    const d = dir * 0.9, p = (xx, yy, h) => P(sc, xx, yy, h);
    const FL0 = p(x - 1, y, 0), FR0 = p(x + 1, y, 0), FL1 = p(x - 1, y, 0.9), FR1 = p(x + 1, y, 0.9);
    const BL0 = p(x - 1, y + d, 0), BR0 = p(x + 1, y + d, 0), BL1 = p(x - 1, y + d, 0.5), BR1 = p(x + 1, y + d, 0.5);
    const net = 'fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.55)" stroke-width="1"';
    const w = f1(0.09 * FL0[2]);
    return `<polygon points="${pts([BL0, BR0, BR1, BL1])}" ${net}/><polygon points="${pts([FL0, FL1, BL1, BL0])}" ${net}/><polygon points="${pts([FR0, FR1, BR1, BR0])}" ${net}/><polygon points="${pts([FL1, FR1, BR1, BL1])}" ${net}/>`
      + `<polyline points="${pts([FL0, FL1, FR1, FR0])}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linejoin="round"/>`;
  }

  function render3d(sc, T) {
    const [rep, t] = locate(sc, T);
    const fade = Math.max(0, Math.min(1, t / 0.3, (rep.dur - t) / 0.3));
    let g = `<rect width="${VW}" height="${VH}" fill="#1f4a25"/>`;
    for (let i = 0; ; i++) {
      const y1 = -6 + i * 2.5, y2 = y1 + 2.5; if (y1 > sc.h + 3) break;
      g += `<polygon points="${pts([P(sc, -24, y1), P(sc, sc.w + 24, y1), P(sc, sc.w + 24, y2), P(sc, -24, y2)])}" fill="${i % 2 ? '#3b8235' : '#428e3b'}"/>`;
    }
    g += `<polygon points="${pts([P(sc, 0, 0), P(sc, sc.w, 0), P(sc, sc.w, sc.h), P(sc, 0, sc.h)])}" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="3"/>`;
    // vision wedge while a player scans over the shoulder
    let ground = '';
    rep.look.forEach(([t1, t2, id]) => {
      if (t < t1 || t > t2) return;
      const u = (t - t1) / (t2 - t1), ang = -Math.PI / 2 + Math.sin(u * Math.PI * 2) * 0.8, a = actorPos(rep.byId[id], t);
      const e = (da) => P(sc, a[0] + Math.cos(ang + da) * 6, a[1] + Math.sin(ang + da) * 6);
      ground += `<polygon points="${pts([P(sc, a[0], a[1]), e(-0.3), e(0.3)])}" fill="rgba(255,226,90,.35)"/>`;
    });
    g += `<g opacity="${f1(fade)}">${ground}</g>`;

    const items = [];
    (sc.cones || []).forEach(([x, y]) => {
      const [X, Y, s] = P(sc, x, y);
      items.push([y, `<path d="M${f1(X - 0.17 * s)} ${f1(Y)}L${f1(X)} ${f1(Y - 0.36 * s)}L${f1(X + 0.17 * s)} ${f1(Y)}Z" fill="${COL.cone}" stroke="#8a4510" stroke-width="1"/>`]);
    });
    (sc.goals || []).forEach(([x, y, d]) => items.push([y, goal3d(sc, x, y, d)]));
    (sc.coaches || []).forEach(([x, y, n]) => { const [X, Y, s] = P(sc, x, y); items.push([y, person(X, Y, s, COL.coach, 'C' + n, true)]); });
    rep.actors.forEach((a) => {
      const [x, y] = actorPos(a, t), [X, Y, s] = P(sc, x, y);
      items.push([y, `<g opacity="${f1(fade)}">${person(X, Y, s, a.col || COL.red, a.label)}</g>`]);
    });
    rep.balls.forEach((b) => {
      const [x, y] = ballPos(rep, b, t), [X, Y, s] = P(sc, x, y);
      items.push([y + 0.01, `<g opacity="${f1(fade)}"><ellipse cx="${f1(X)}" cy="${f1(Y)}" rx="${f1(0.22 * s)}" ry="${f1(0.08 * s)}" fill="rgba(0,0,0,.3)"/><circle cx="${f1(X)}" cy="${f1(Y - 0.2 * s)}" r="${f1(0.2 * s)}" fill="#fff" stroke="#222" stroke-width="${f1(0.04 * s)}"/></g>`]);
    });
    items.sort((p, q) => p[0] - q[0]).forEach((i) => { g += i[1]; });

    // overlays: title bar and step caption
    g += `<rect width="${VW}" height="150" fill="rgba(10,26,12,.84)"/><text x="48" y="74" font-size="46" font-weight="700" fill="#fff">${sc.title}</text><text x="48" y="120" font-size="28" fill="#cfe3cc">${sc.sub}</text>`;
    let st = null; rep.steps.forEach((s) => { if (s[0] <= t) st = s; });
    if (st) {
      g += `<rect y="${VH - 118}" width="${VW}" height="118" fill="rgba(10,26,12,.86)"/>`;
      if (st[1] != null) g += `<circle cx="88" cy="${VH - 59}" r="34" fill="${COL.yellow}"/><text x="88" y="${VH - 46}" font-size="36" font-weight="700" text-anchor="middle" fill="#111">${st[1]}</text>`;
      g += `<text x="${st[1] != null ? 146 : 48}" y="${VH - 47}" font-size="35" font-weight="600" fill="#fff">${st[2]}</text>`;
    }
    return `<svg viewBox="0 0 ${VW} ${VH}" width="${VW}" height="${VH}" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif">${g}</svg>`;
  }
  return { prepScene, actorPos, ballPos, owners, kfPos, isAt, render3d, COL };
}
const E = engine();

// ======================================================================
// Scenes. Actor path keyframes: [t, x, y, badge?]. Ball keyframes: [t, x, y, badge?]
// or [t, 'actorId', badge?] (= at that player's feet). badge = step number on the PDF diagram.
// ======================================================================
const R = E.COL.red, Y = E.COL.yellow;
const PW = 15, PH = 20;
const TOP_GOALS = [[3.5, 0, -1], [11.5, 0, -1]];
const LANE_X = [4, 11];
const laneCones = LANE_X.flatMap((x) => [[x - 1, 3.2], [x + 1, 3.2], [x, 10], [x - 1, 16.8], [x + 1, 16.8]]);
const corners = [[0, 0], [PW, 0], [0, PH], [PW, PH]];

// ---- Warm-up: dribble and turn on the call
function warmUp() {
  const starts = [[3, 4, 1, 0.5], [11, 4, -0.6, 0.8], [7.5, 9, 0.9, -0.4], [3, 13, 0.7, -0.7], [12, 12, -0.8, -0.5], [5, 17, 0.6, -0.8], [11, 17, -0.4, -0.9]];
  const rep = (side, call) => {
    const actors = starts.map(([x, y, dx, dy], i) => {
      const m = Math.hypot(dx, dy); dx /= m; dy /= m;
      const nx = -dy * side, ny = dx * side, at = (a, b) => [x + dx * a + nx * b, y + dy * a + ny * b];
      return { id: 'p' + i, path: [[0, x, y], [2.6, ...at(4, 0), i ? undefined : 1].filter((v) => v !== undefined), [3.0, ...at(4.5, 0.5)], [3.4, ...at(3.8, 1.0), ...(i ? [] : [2])], [5.6, ...at(0.8, 1.2)]] };
    });
    return { dur: 6.4, actors, balls: actors.map((a) => [[0, a.id]]),
      steps: [[0, 1, 'A ball each: dribble round your pitch'], [2.5, 2, call]] };
  };
  return { file: '0-warm-up', title: 'Warm-up · Dribble and Turn', sub: 'Each team on its own pitch · a ball each', w: PW, h: PH,
    goals: TOP_GOALS, cones: corners, coaches: [[-1.4, 8, 1], [16.4, 12, 5]],
    reps: [rep(1, 'Coach calls “Inside!”: hook it back'), rep(-1, 'Coach calls “Outside!”: turn with the outside')] };
}

// ---- Practice 1: pass, turn, go. Lane of 4 (left) and lane of 3 (right) on every pitch
function passTurnGo() {
  const lanes = [{ x: 4, t0: 0, st: { bot: ['a', 'b'], mid: 'c', top: ['d'] } }, { x: 11, t0: 0.6, st: { bot: ['e', 'h'], mid: 'f', top: ['g'] } }];
  const FRONT = { bot: 16.8, top: 3.2 }, OUTW = { bot: 1, top: -1 };
  const TURN = [['inside', 'Turn with the inside of the foot'], ['outside', 'Turn with the outside of the foot'], ['run', 'Open up and let it run across you']];
  const reps = TURN.map(([turn, txt], r) => {
    const up = r % 2 === 0, pe = up ? 'bot' : 'top', re = up ? 'top' : 'bot', u = up ? -1 : 1;
    const actors = [], balls = [];
    lanes.forEach(({ x, t0, st }) => {
      const ta = t0 + 1.1, q = (end, i) => [x, FRONT[end] + OUTW[end] * 1.1 * i];
      const P = st[pe][0], M = st.mid;
      st[pe].forEach((id, i) => {
        const p = q(pe, i);
        if (i === 0) actors.push({ id, label: 'P', face: [0, u], path: [[0, ...p], [t0 + 0.5, ...p], [t0 + 2.7, x, 10, 4]] });
        else actors.push({ id, face: [0, u], path: [[0, ...p], [t0 + 1.2, ...p], [t0 + 2.2, ...q(pe, i - 1)]] });
      });
      st[re].forEach((id, i) => actors.push({ id, face: [0, -u], path: [[0, ...q(re, i)]] }));
      const end = [x + (st[re].length ? 1.1 : 0), FRONT[re]];
      let mp, bp;
      if (turn === 'run') {
        mp = [[0, x, 10], [t0 + 0.7, x, 10], [ta - 0.1, x + 0.55, 10 - u * 0.15], [ta + 0.55, x + 0.3, 10 + u * 1.2, 2], [t0 + 4.4, ...end, 3]];
        bp = [[0, P], [ta, x + 0.1, 10, 1], [ta + 0.5, x + 0.2, 10 + u * 1.5], [ta + 0.62, M], [t0 + 4.4, M]];
      } else {
        const sd = turn === 'inside' ? 1 : -1;
        mp = [[0, x, 10], [t0 + 0.6, x, 10], [ta, x, 10 - u * 0.4], [ta + 0.35, x + sd * 0.6, 10 - u * 0.1], [ta + 0.8, x + sd * 0.3, 10 + u * 0.8, 2], [t0 + 4.4, ...end, 3]];
        bp = [[0, P], [ta, M, 1], [t0 + 4.4, M]];
      }
      actors.push({ id: M, label: 'M', face: [0, -u], path: mp }); balls.push(bp);
      st[pe].shift(); st[re].push(M); st.mid = P;           // rotate for the next rep
    });
    return { dur: 5.8, actors, balls, steps: [[0, 1, 'Pass into the middle player'], [1.0, 2, txt], [2.0, 3, 'Dribble to the other end'], [3.0, 4, 'Passer jogs into the middle']] };
  });
  return { file: '1-pass-turn-go', title: '1 · Pass, Turn, Go', sub: '7 lanes of 4 · a coach per lane', w: PW, h: PH,
    goals: TOP_GOALS, cones: [...corners, ...laneCones], coaches: [[1.4, 10, 1], [13.6, 10, 5]], reps,
    what: ['Pass into the middle player.', 'They turn: inside, outside, or let it run.', 'Dribble to the far end.', 'Passer jogs into the middle. Keep it going.'] };
}

// ---- Practice 2: round the goal 1 v 1
// half the team attacks (queue behind the server, a ball each), half defends (waits behind the goals)
const QUEUE = [[7.5, 16.4], [7.5, 17.5]];
const DWAIT = [[6.6, -2.6], [8.4, -2.6]];
const waitDef = (spots) => spots.map((p, i) => ({ id: 'w' + i, col: Y, face: [0, 1], path: [[0, ...p]] }));
function oneVone() {
  const rep = (side) => {
    const gx = side > 0 ? 11.5 : 3.5, ox = side > 0 ? 3.5 : 11.5, sx = side;   // defender's goal, open goal
    const actors = [
      { id: 'S', label: 'S', face: [0, -1], path: [[0, 7.5, 15]] },
      { id: 'R', label: 'R', face: [0, 1], path: [[0, 7.5, 7.5], [1.0, 7.5, 8.0], [1.25, 7.5, 8.1], [1.7, 7.5 - sx * 0.5, 7.6, 3], [3.0, ox + sx * 1.1, 3.2]] },
      { id: 'D', label: 'D', col: Y, face: [0, 1], path: [[0, 7.5, 0.6], [0.3, 7.5, 0.6], [0.8, 7.5 + sx * 2.1, -1.5], [1.3, gx + sx * 1.1, -1.6, 2], [1.8, gx + sx * 1.5, 0.6], [3.4, 7.5 - sx * 1.0, 3.2]] },
      ...QUEUE.map((p, i) => ({ id: 'q' + i, face: [0, -1], path: [[0, ...p]] })),
      ...waitDef(DWAIT),
    ];
    return { dur: 5.0, actors, look: [[0.5, 1.5, 'R']],
      balls: [[[0, 'S'], [1.25, 'R', 1], [3.0, 'R'], [3.4, ox, -0.5, 4]], ...QUEUE.map((_, i) => [[0, 'q' + i]])],
      steps: [[0, 1, 'Server passes in'], [0.3, 2, 'Defender runs round a goal'], [0.9, 3, 'Receiver looks over the shoulder… turns away'], [3.0, 4, 'Score in the other goal']] };
  };
  const r2 = rep(-1); r2.steps.push([4.0, null, 'Next defender from behind the goals. Swap after 5 min']);
  return { file: '2-round-the-goal-1v1', title: '2 · Round the Goal 1 v 1', sub: 'Each team on its own pitch · 2 goals on the top line', w: PW, h: PH,
    goals: TOP_GOALS, cones: corners, coaches: [[-1.4, 10, 1], [16.4, 10, 5]], reps: [rep(1), r2],
    what: ['Server passes in to the receiver.', 'Defender runs round a goal: their choice.', 'Receiver looks over the shoulder and turns away.', 'Score in the other goal.'] };
}

// ---- Practice 3: round the goal 2 v 2 (two defenders, server joins in)
function twoVtwo() {
  const Q3 = QUEUE;
  const base = (S, Rp, D1, D2, ball, steps) => ({ dur: 5.4, look: [[0.5, 1.6, 'R']], steps,
    actors: [{ id: 'S', label: 'S', face: [0, -1], path: S }, { id: 'R', label: 'R', face: [0, 1], path: Rp },
      { id: 'D1', label: 'D', col: Y, face: [0, 1], path: D1 }, { id: 'D2', label: 'D', col: Y, face: [0, 1], path: D2 },
      ...Q3.map((p, i) => ({ id: 'q' + i, face: [0, -1], path: [[0, ...p]] })), ...waitDef([[7.5, -2.6]])],
    balls: [ball, ...Q3.map((_, i) => [[0, 'q' + i]])] });
  // both defenders go round the SAME goal, one just behind the other; receiver turns away from them
  const rep1 = base(
    [[0, 7.5, 15], [0.4, 7.5, 15], [3.0, 2.4, 5.6]],
    [[0, 7.5, 7.5], [1.0, 7.5, 8.0], [1.3, 7.5, 8.1], [1.75, 6.9, 7.6, 3], [2.9, 5.4, 5.0]],
    [[0, 7, 0.6], [0.3, 7, 0.6], [0.8, 9.6, -1.5], [1.3, 12.6, -1.6, 2], [1.8, 13.0, 0.6], [3.5, 5.0, 3.4]],
    [[0, 8, 0.6], [0.7, 8, 0.6], [1.2, 9.8, -1.9], [1.7, 12.9, -2.0], [2.2, 13.4, 0.6], [3.4, 9.5, 4.5]],
    [[0, 'S'], [1.3, 'R', 1], [2.9, 'R'], [3.25, 'S', 4], [3.45, 'S'], [3.9, 3.4, -0.5, 5]],
    [[0, 1, 'Server passes in, then joins in'], [0.3, 2, 'Both defenders run round the same goal'], [0.9, 3, 'Receiver looks… turns away from them'], [2.9, 4, '2 v 2: use your team-mate'], [3.6, 5, 'Score in either goal']]);
  const rep2 = base(
    [[0, 7.5, 15], [0.4, 7.5, 15], [2.6, 8.8, 8.6]],
    [[0, 7.5, 7.5], [1.0, 7.5, 8.0], [1.3, 7.5, 8.1], [1.75, 8.1, 7.6], [2.6, 9.6, 4.6]],
    [[0, 8, 0.6], [0.3, 8, 0.6], [0.8, 5.4, -1.5], [1.3, 2.4, -1.6], [1.8, 2.0, 0.6], [3.2, 7.5, 3.4]],
    [[0, 7, 0.6], [0.7, 7, 0.6], [1.2, 5.2, -1.9], [1.7, 2.1, -2.0], [2.2, 1.6, 0.6], [3.4, 5.5, 4.5]],
    [[0, 'S'], [1.3, 'R'], [2.6, 'R'], [3.05, 11.6, -0.5]],
    [[0, 1, 'Server passes in, then joins in'], [0.3, 2, 'This time round the other goal'], [0.9, 3, 'Receiver looks… turns away from them'], [2.6, 4, 'Space to go? Score quickly'], [4.0, null, 'Next pairs in. Swap attackers and defenders after 5 min']]);
  return { file: '3-round-the-goal-2v2', title: '3 · Round the Goal 2 v 2', sub: 'Each team on its own pitch · 2 defenders, server joins in', w: PW, h: PH,
    goals: TOP_GOALS, cones: corners, coaches: [[-1.4, 10, 1], [16.4, 10, 5]], reps: [rep1, rep2],
    what: ['Server passes in, then joins in.', 'Both defenders run round the same goal.', 'Receiver looks and turns away from them.', '2 v 2: use your team-mate.', 'Score in either goal.'] };
}

// ---- Games: 4 v 3, one goal each end
function games() {
  const actors = [
    { id: 'r1', face: [0, -1], path: [[0, 7.5, 16.5], [0.5, 7.5, 16.5], [3.0, 7.5, 13]] },
    { id: 'r2', face: [0.6, 0.8], path: [[0, 3, 12.2], [0.8, 3.2, 12.8], [1.0, 3.2, 12.9], [1.4, 3.7, 12.3], [2.3, 4.6, 9.0]] },
    { id: 'r3', face: [0, -1], path: [[0, 12, 11], [2.5, 12, 9], [3.6, 11, 5.5]] },
    { id: 'r4', face: [0, 1], path: [[0, 8, 5.2], [2.2, 8, 5.2], [2.7, 7.8, 6.0], [2.9, 7.8, 6.1], [3.25, 7.2, 5.5], [3.9, 6.6, 2.6]] },
    { id: 'y1', col: Y, face: [0, 1], path: [[0, 7, 10], [1.0, 6.2, 10.6], [2.3, 5.4, 9.4], [3.2, 6.2, 8.0]] },
    { id: 'y2', col: Y, face: [0, 1], path: [[0, 8.8, 4.0], [2.8, 8.6, 4.9], [3.4, 8.0, 4.6], [4.0, 7.4, 2.6]] },
    { id: 'y3', col: Y, face: [0, 1], path: [[0, 5, 3.5], [2.5, 5.5, 3.8], [3.6, 10, 5]] },
    { id: 'y4', col: Y, face: [0, 1], path: [[0, 10, 14], [2.0, 9.6, 12], [3.6, 8.6, 9.2]] },
  ];
  return { file: '4-games', title: 'Games: even teams', sub: '4 v 4 on Pitches 1–2 · 3 v 3 on Pitches 3–4', w: PW, h: PH,
    goals: [[7.5, 0, -1], [7.5, PH, 1]], cones: corners, coaches: [[-1.4, 10, 1], [16.4, 10, 5]],
    reps: [{ dur: 6.0, actors, look: [[1.8, 2.7, 'r4']], balls: [[[0, 'r1'], [1.0, 'r2'], [2.3, 'r2'], [2.9, 'r4'], [3.9, 'r4'], [4.4, 6.9, -0.5]]],
      steps: [[0, 1, 'Even games. No goalkeepers'], [0.9, 2, 'Open up to receive'], [2.4, 3, 'Look, turn and play forward'], [4.2, 4, 'Score!']] }],
    what: ['A straight game on each pitch.', 'No goalkeepers. Let them play.'], noBadges: true };
}

const SCENES = [passTurnGo(), oneVone(), twoVtwo(), games()];
const SCENES_JSON = JSON.stringify(SCENES);
SCENES.forEach(E.prepScene);

// ======================================================================
// Static top-down diagrams for the PDF
// ======================================================================
const S = 15, MG = 2.6, INK = '#1f2a1f', LINE = '#3d6b3d';
const px = (m) => ((m + MG) * S).toFixed(1);
function svgWrap(w, h, body) {
  const W = (w + 2 * MG) * S, H = (h + 2 * MG) * S;
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif">
<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${INK}"/></marker></defs>
<rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>`;
}
const pitchRect = (x, y, w, h) => `<rect x="${px(x)}" y="${px(y)}" width="${w * S}" height="${h * S}" fill="#e3f1dc" stroke="${LINE}" stroke-width="1.5"/>`;
const cone = (x, y) => `<path d="M${px(x)} ${(+px(y) - 4).toFixed(1)}l4 7h-8z" fill="${E.COL.cone}" stroke="#7a3d08" stroke-width=".5"/>`;
const goal = (x, y, dir) => `<rect x="${(+px(x) - S).toFixed(1)}" y="${dir < 0 ? (+px(y) - 0.9 * S).toFixed(1) : px(y)}" width="${2 * S}" height="${0.9 * S}" fill="#fff" stroke="#111" stroke-width="2"/>`;
const player = (x, y, col, t) => `<circle cx="${px(x)}" cy="${px(y)}" r="6.5" fill="${col}" stroke="#fff" stroke-width="1.2"/>` + (t ? `<text x="${px(x)}" y="${(+px(y) + 3).toFixed(1)}" font-size="8" fill="${col === Y ? '#111' : '#fff'}" text-anchor="middle" font-weight="700">${t}</text>` : '');
const ballDot = (x, y) => `<circle cx="${px(x)}" cy="${px(y)}" r="3" fill="#fff" stroke="#111" stroke-width="1.2"/>`;
const coachMark = (x, y, n) => `<rect x="${(+px(x) - 9).toFixed(1)}" y="${(+px(y) - 8).toFixed(1)}" width="18" height="16" rx="3" fill="${INK}"/><text x="${px(x)}" y="${(+px(y) + 3.5).toFixed(1)}" font-size="9" fill="#fff" text-anchor="middle" font-weight="700">C${n}</text>`;
const badge = (x, y, n) => `<circle cx="${px(x)}" cy="${px(y)}" r="6.5" fill="${E.COL.yellow}" stroke="${INK}" stroke-width=".8"/><text x="${px(x)}" y="${(+px(y) + 3).toFixed(1)}" font-size="8.5" font-weight="700" text-anchor="middle" fill="#111">${n}</text>`;
const text = (x, y, t, o = {}) => `<text x="${px(x)}" y="${px(y)}" font-size="${o.size || 11}" fill="${o.fill || INK}" text-anchor="${o.anchor || 'middle'}" font-weight="${o.bold ? 700 : 400}">${t}</text>`;

function trim(p, a, b) {                       // shorten a polyline by a metres at the start and b at the end
  const q = p.map((v) => v.slice());
  const cut = (arr, d) => { const [x0, y0] = arr[0], [x1, y1] = arr[1], L = Math.hypot(x1 - x0, y1 - y0); if (L > d) { arr[0] = [x0 + (x1 - x0) * d / L, y0 + (y1 - y0) * d / L]; } };
  cut(q, a); q.reverse(); cut(q, b); q.reverse(); return q;
}
const polyD = (p) => 'M' + p.map((v) => px(v[0]) + ' ' + px(v[1])).join('L');
function wavyD(p) {
  const out = []; let acc = 0;
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1], [x1, y1] = p[i], L = Math.hypot(x1 - x0, y1 - y0); if (!L) continue;
    const nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    for (let d = 0; d < L; d += 0.15) { const o = 0.2 * Math.sin((acc + d) / 0.9 * Math.PI * 2); out.push([x0 + (x1 - x0) * d / L + nx * o, y0 + (y1 - y0) * d / L + ny * o]); }
    acc += L;
  }
  out.push(p[p.length - 1]); return polyD(out);
}

function staticSvg(sc) {
  const r = sc.reps[0], b = [];
  b.push(pitchRect(0, 0, sc.w, sc.h));
  sc.goals.forEach((g) => b.push(goal(...g)));
  sc.cones.forEach((c) => b.push(cone(...c)));
  const badges = [];
  // movement arrows: solid = run, wavy = dribble
  r.actors.forEach((a) => {
    const k = a.path; let run = null;
    const flush = () => { if (run && run.pts.length > 1) b.push(`<path d="${run.mode === 'drib' ? wavyD(trim(run.pts, 0.5, 0.25)) : polyD(trim(run.pts, 0.5, 0.25))}" fill="none" stroke="${INK}" stroke-width="1.4" marker-end="url(#ah)"/>`); run = null; };
    for (let i = 1; i < k.length; i++) {
      const p = [k[i - 1][1], k[i - 1][2]], q = [k[i][1], k[i][2]];
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05) { flush(); continue; }
      const mode = E.owners(r, (k[i - 1][0] + k[i][0]) / 2)[a.id] ? 'drib' : 'run';
      if (!run || run.mode !== mode) { flush(); run = { mode, pts: [p] }; }
      run.pts.push(q);
      if (k[i][3]) badges.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, k[i][3], q[0] - p[0], q[1] - p[1]]);
    }
    flush();
  });
  // passes and shots: dashed
  r.balls.forEach((bl) => {
    for (let i = 1; i < bl.length; i++) {
      const p = bl[i - 1], q = bl[i];
      if (E.isAt(p) && E.isAt(q) && p[1] === q[1]) continue;
      const A = E.kfPos(r, p, p[0]), B = E.kfPos(r, q, q[0]);
      const n = E.isAt(q) ? q[2] : q[3];
      if (Math.hypot(B[0] - A[0], B[1] - A[1]) > 0.8) b.push(`<path d="${polyD(trim([A, B], 0.2, 0.35))}" stroke="${INK}" stroke-width="1.3" stroke-dasharray="5 4" fill="none" marker-end="url(#ah)"/>`);
      if (n) badges.push([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, n, B[0] - A[0], B[1] - A[1]]);
    }
  });
  sc.coaches.forEach((c) => b.push(coachMark(...c)));
  r.actors.forEach((a) => { const [x, y] = E.actorPos(a, 0); b.push(player(x, y, a.col || R, a.label)); });
  r.balls.forEach((bl) => { const [x, y] = E.ballPos(r, bl, 0); b.push(ballDot(x, y)); });
  if (!sc.noBadges) badges.forEach(([x, y, n, dx, dy]) => { const L = Math.hypot(dx, dy) || 1; b.push(badge(x - dy / L * 0.9, y + dx / L * 0.9, n)); });
  return svgWrap(sc.w, sc.h, b.join(''));
}

// whole-area layout: 4 pitches in a 2 x 2 block
const TEAMS = [['Lanes 1–2', 'C1 + C5'], ['Lanes 3–4', 'C2 + C6'], ['Lanes 5–6', 'C3 + C7'], ['Lane 7', 'C4']];
function overviewSvg() {
  const O = [[0, 0], [19, 0], [0, 24], [19, 24]], b = [];
  O.forEach(([ox, oy], i) => {
    b.push(pitchRect(ox, oy, PW, PH));
    TOP_GOALS.forEach(([x, y, d]) => b.push(goal(ox + x, oy + y, d)));
    [...corners, ...(i === 3 ? laneCones.slice(0, 5) : laneCones)].forEach(([x, y]) => b.push(cone(ox + x, oy + y)));
    b.push(text(ox + 7.5, oy + 8.6, `Pitch ${i + 1}`, { size: 24, bold: true }));
    b.push(text(ox + 7.5, oy + 11, TEAMS[i][0], { size: 17 }));
    b.push(text(ox + 7.5, oy + 13.2, TEAMS[i][1], { size: 17, bold: true, fill: '#2c6b2c' }));
  });
  b.push(text(7.5, 21.9, '15 × 20 m each', { size: 10 }));
  return svgWrap(34, 44, b.join(''));
}

// ======================================================================
// PDF
// ======================================================================
const ol = (a) => `<ol>${a.map((x) => `<li>${x}</li>`).join('')}</ol>`;
const ul = (a) => `<ul>${a.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const CARDS = [
  { sc: 0, when: '~12 min', tag: 'Unopposed',
    setup: '7 lanes of 4 · a coach per lane',
    groups: 'Each lane: 2 at one end, 1 in the middle, 1 at the other end. Pitches 1–3 have 2 lanes, Pitch 4 has 1.', coach: 'Pitch 1: C1, C5 · Pitch 2: C2, C6 · Pitch 3: C3, C7 · Pitch 4: C4.', then: 'Drinks. One player from each of Pitches 1–3 walks to Pitch 4, so every pitch has 7.' },
  { sc: 1, when: '~10 min', tag: 'Matched up 1 v 1',
    setup: '4 groups of 7 · one per pitch · half attack, half defend · swap after 5 min',
    groups: 'Attackers (3–4) line up behind the server: server → receiver → back of the line. Defenders (3–4) wait behind the goals and take turns. Swap after about 5 minutes.', coach: 'Same coaches, same pitch.', then: 'Drinks. Same groups, defenders go in twos.' },
  { sc: 2, when: '~10 min', tag: 'Matched up 2 v 2',
    setup: '4 groups of 7 · one per pitch · half attack, half defend · swap after 5 min',
    groups: 'Attackers go in pairs from the line (server and receiver). Defenders go in pairs from behind the goals. Swap after about 5 minutes.', coach: 'Same coaches, same pitch.', then: 'Drinks. One goal moves to the bottom line. One player from Pitch 3 joins Pitch 1, one from Pitch 4 joins Pitch 2.' },
  { sc: 3, when: '~15 min', tag: 'Even games',
    setup: '4 v 4 on Pitches 1 and 2 · 3 v 3 on Pitches 3 and 4',
    what: ['Even teams, one goal each end.', 'No goalkeepers. Let them play.'],
    groups: 'Pitch 1: 4 v 4 · Pitch 2: 4 v 4 · Pitch 3: 3 v 3 · Pitch 4: 3 v 3.', coach: 'Same coaches, same pitch.', then: 'Everyone in, a word of praise, pack away.' },
];
const card = (c) => {
  const sc = SCENES[c.sc];
  return `<article class="card">
<header><span class="when">${c.when}</span><h2>${sc.title.replace(' · ', ' ')}</h2><span class="tag">${c.tag}</span></header>
<div class="setup">${c.setup}</div>
<div class="body"><figure><div class="anim" data-sc="${c.sc}" title="Tap to pause"></div><div class="stat">${staticSvg(sc)}</div></figure>
<dl>
<dt>What happens</dt><dd>${sc.noBadges ? ul(c.what || sc.what) : ol(c.what || sc.what)}</dd>
<dt>Groups</dt><dd>${c.groups}</dd>
<dt>Coaches</dt><dd>${c.coach}</dd>
<dt>Then</dt><dd>${c.then}</dd>
<dt>Video</dt><dd class="vid"><a href="videos/${sc.file}.mp4">videos/${sc.file}.mp4</a></dd>
</dl></div></article>`;
};
const legend = `<div class="legend"><span><i class="dot" style="background:${R}"></i> team</span><span><i class="dot" style="background:${Y}"></i> defender / bibs</span><span><i class="sq">C1</i> coach</span><span><i class="badge">1</i> step</span><span><i class="dash"></i> pass</span><span><i class="solid"></i> run</span><span>〰 dribble</span></div>`;
const timeline = [
  ['~5 min', 'Warm-up', 'Coach’s choice'],
  ['~12 min', '1 Pass, Turn, Go', '7 lanes of 4, a coach each'],
  ['~10 min', '2 Round the Goal 1 v 1', '4 groups of 7, one per pitch. Swap attackers and defenders halfway'],
  ['~10 min', '3 Round the Goal 2 v 2', 'Same groups. Swap attackers and defenders halfway'],
  ['~15 min', 'Games', '4 v 4 on Pitches 1–2, 3 v 3 on Pitches 3–4'],
];
const WHO = [
  ['Coaches', 'C1 + C5', 'C2 + C6', 'C3 + C7', 'C4'],
  ['Pass, Turn, Go', '2 lanes (8)', '2 lanes (8)', '2 lanes (8)', '1 lane (4)'],
  ['Round the Goal', '7 <i>(1 to P4)</i>', '7 <i>(1 to P4)</i>', '7 <i>(1 to P4)</i>', '7 <i>(+3)</i>'],
  ['Games', '4 v 4 <i>(+1 from P3)</i>', '4 v 4 <i>(+1 from P4)</i>', '3 v 3 <i>(1 to P1)</i>', '3 v 3 <i>(1 to P2)</i>'],
];

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Passing and Turning Session</title>
<style>
@page { size: A4; margin: 10mm 12mm; }
* { box-sizing: border-box; }
body { font: 10pt/1.33 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #1c241c; margin: 0; }
.page { page-break-after: always; }
.page:last-child { page-break-after: auto; }
h1 { font-size: 22pt; margin: 0 0 1mm; letter-spacing: -.01em; }
h2 { font-size: 14pt; margin: 0; display: inline; }
h3 { font-size: 9.5pt; margin: 4mm 0 1.2mm; text-transform: uppercase; letter-spacing: .05em; color: #2c6b2c; }
ul, ol { margin: 0; padding-left: 4.6mm; } li { margin-bottom: .6mm; }
.sub { font-size: 11pt; color: #4a554a; margin-bottom: 4mm; }
figure { margin: 0; } figure svg { width: 100%; display: block; }
table { border-collapse: collapse; width: 100%; font-size: 10.5pt; }
th, td { border: 1px solid #c9d6c5; padding: 1.4mm 2.4mm; text-align: left; }
thead th { background: #2c6b2c; color: #fff; border-color: #2c6b2c; }
.num { text-align: right; white-space: nowrap; width: 14mm; }
.grid2 { display: grid; grid-template-columns: 86mm 1fr; gap: 6mm; align-items: start; }
.box { border: 1px solid #c9d6c5; border-radius: 1.5mm; padding: 2.6mm 3.4mm; margin-top: 4mm; }
.box h3:first-child { margin-top: 0; }
.card { break-inside: avoid; margin-bottom: 3.5mm; }
.card header { border-bottom: 2px solid #2c6b2c; padding-bottom: 1mm; display: flex; align-items: baseline; gap: 3mm; }
.when { font-size: 10pt; font-weight: 700; color: #fff; background: #2c6b2c; padding: .5mm 2mm; border-radius: 1mm; white-space: nowrap; }
.tag { font-size: 9.5pt; color: #4a554a; margin-left: auto; }
.setup { background: #fff4cf; font-weight: 700; padding: 1.2mm 2.4mm; margin: 1.5mm 0; border-radius: 1mm; }
.body { display: grid; grid-template-columns: 46mm 1fr; gap: 6mm; align-items: center; }
dl { margin: 0; }
dt { font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #2c6b2c; margin-top: 1.8mm; }
dt:first-child { margin-top: 0; }
dd { margin: .3mm 0 0; }
.vid { font-family: Menlo, monospace; font-size: 8.5pt; color: #4a554a; }
.legend { font-size: 8.5pt; color: #4a554a; display: flex; gap: 4.5mm; justify-content: center; align-items: center; margin: 0 0 2.5mm; }
.legend span { display: inline-flex; align-items: center; gap: 1.2mm; }
.dot { width: 3mm; height: 3mm; border-radius: 50%; display: inline-block; }
.sq { background: #1f2a1f; color: #fff; font-style: normal; font-size: 6.5pt; font-weight: 700; padding: .3mm 1mm; border-radius: .7mm; }
.badge { background: #f2b61b; color: #111; font-style: normal; font-size: 6.5pt; font-weight: 700; width: 3.4mm; height: 3.4mm; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; border: .2mm solid #1f2a1f; }
.dash { width: 7mm; border-top: 1.4px dashed #1f2a1f; display: inline-block; }
.solid { width: 7mm; border-top: 1.6px solid #1f2a1f; display: inline-block; }
.vid a { color: inherit; }
.who { font-size: 10pt; } .who th, .who td { padding: 1mm 1.6mm; } .who tbody th { background: #eef5eb; color: #1c241c; text-align: left; white-space: nowrap; } .who i { color: #4a554a; font-style: normal; font-size: 8pt; display: block; }
.note { font-size: 9pt; color: #4a554a; margin: 2mm 0 0; }
@media screen {
  body { max-width: 980px; margin: 0 auto; padding: 16px; font-size: 15px; background: #fff; }
  .stat { display: none; }
  .grid2, .body { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
  .anim svg { width: 100%; height: auto; display: block; border-radius: 8px; cursor: pointer; }
  .card { margin-bottom: 28px; }
  .links { margin: -2mm 0 4mm; } .links a { color: #2c6b2c; font-weight: 700; }
}
@media screen and (max-width: 720px) {
  .grid2, .body { grid-template-columns: minmax(0, 1fr); }
  .legend { flex-wrap: wrap; gap: 8px 14px; }
  table { font-size: 13px; }
}
@media print { .anim, .links { display: none; } }
</style></head><body>

<section class="page">
<h1>Passing, receiving and turning</h1>
<div class="sub">Under 8s · 28 players · 7 coaches · 4 pitches · about an hour · look, turn, play forward</div>
<div class="links"><a href="../">All sessions</a> · <a href="session-plan.pdf">Download the PDF</a> · tap an animation to pause it</div>
<h3 style="margin-top:0">The hour</h3>
<table><thead><tr><th>Time</th><th>Activity</th><th>Set-up</th></tr></thead>
${timeline.map((r) => `<tr><td class="num">${r[0]}</td><td><b>${r[1]}</b></td><td>${r[2]}</td></tr>`).join('')}
</table>
<h3>Who is where</h3>
<table class="who"><thead><tr><th></th><th>Pitch 1</th><th>Pitch 2</th><th>Pitch 3</th><th>Pitch 4</th></tr></thead>
${WHO.map((r) => `<tr><th>${r[0]}</th>${r.slice(1).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>
<p class="note">Pick the 3 movers at the start, so they know they go to Pitch 4 after the first practice.</p>
<div class="grid2">
<div><h3>Set out before the players arrive</h3><figure>${overviewSvg()}</figure></div>
<div>
<div class="box"><h3>Kit</h3>
${ul(['8 small goals: 2 per pitch', 'About 50 cones', 'About 20 balls: 1 per lane, then a ball for each attacker in the line', '16 bibs: 4 per pitch, for defenders and games'])}
</div>
<div class="box"><h3>Videos</h3>
Each practice has a short video (link on its card) to send to the coaches on WhatsApp.
</div>
</div></div>
</section>

<section class="page">${legend}${CARDS.map(card).join('\n')}</section>
<script>
const E = (${engine.toString()})();
const SC = ${SCENES_JSON}; SC.forEach(E.prepScene);
const A = [...document.querySelectorAll('.anim')].map((el) => ({ el, sc: SC[+el.dataset.sc], t0: performance.now() - 1500, paused: false, at: 0, seen: true }));
A.forEach((a) => { a.el.onclick = () => { if (a.paused) { a.t0 = performance.now() - a.at * 1000; a.paused = false; } else { a.at = (performance.now() - a.t0) / 1000; a.paused = true; } }; });
if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => es.forEach((e) => { A.find((a) => a.el === e.target).seen = e.isIntersecting; })); A.forEach((a) => io.observe(a.el)); }
function tick(now) { A.forEach((a) => { if (!a.paused && (a.seen || !a.el.firstChild)) a.el.innerHTML = E.render3d(a.sc, (now - a.t0) / 1000); }); requestAnimationFrame(tick); }
requestAnimationFrame(tick);
</script>
</body></html>`;

fs.writeFileSync(path.join(OUT, 'index.html'), html);

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({ path: path.join(OUT, 'session-plan.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log('Wrote index.html and session-plan.pdf');

  if (!process.argv.includes('--no-video')) {
    const vdir = path.join(OUT, 'videos'); fs.mkdirSync(vdir, { recursive: true });
    const vp = await browser.newPage({ viewport: { width: 1080, height: 1080 } });
    await vp.setContent(`<!doctype html><html><body style="margin:0"><div id="v"></div><script>const E=(${engine.toString()})();const SC=${SCENES_JSON};SC.forEach(E.prepScene);window.frame=(i,t)=>{document.getElementById('v').innerHTML=E.render3d(SC[i],t)};</script></body></html>`);
    const FPS = 30;
    for (let i = 0; i < SCENES.length; i++) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'anim-'));
      const n = Math.round(SCENES[i].total * FPS);
      for (let f = 0; f < n; f++) {
        await vp.evaluate(([a, b]) => window.frame(a, b), [i, f / FPS]);
        await vp.screenshot({ path: path.join(tmp, `f${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
      }
      const out = path.join(vdir, `${SCENES[i].file}.mp4`);
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-movflags', '+faststart', out]);
      fs.rmSync(tmp, { recursive: true, force: true });
      console.log('Wrote', path.relative(OUT, out));
    }
  }
  await browser.close();
})();
