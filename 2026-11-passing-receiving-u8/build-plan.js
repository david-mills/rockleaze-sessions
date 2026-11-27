#!/usr/bin/env node
// Builds session-plan.pdf (and session-plan.html) for the U8 passing & receiving session.
//   node session-plans/2026-11-passing-receiving-u8/build-plan.js
// Diagrams are drawn here as SVG, in metres, so they stay accurate if the plan changes.
// Practices are our own designs written in our own words: no Football DNA or
// Facebook-group text or images, so this PDF is fine to hand to the coaches.

const fs = require('fs');
const path = require('path');

// ---------- diagram helpers (units: metres, y down) ----------
const S = 15, M = 2.6;                       // px per metre, margin in metres
const px = (m) => ((m + M) * S).toFixed(1);
const C = { red: '#d63a3a', blue: '#2f62c9', yellow: '#f2b61b', cone: '#f07a1a', line: '#3d6b3d', ink: '#1f2a1f' };

function svg(w, h, body) {
  const W = (w + 2 * M) * S, H = (h + 2 * M) * S;
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img">
<defs>
<marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.ink}"/></marker>
</defs>
<rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>
<rect x="${px(0)}" y="${px(0)}" width="${w * S}" height="${h * S}" fill="#e3f1dc" stroke="${C.line}" stroke-width="1.5"/>
${body}</svg>`;
}
const cone = (x, y, col = C.cone) => `<path d="M${px(x)} ${(+px(y) - 4.5).toFixed(1)}l4.5 8h-9z" fill="${col}" stroke="#7a3d08" stroke-width=".5"/>`;
const player = (x, y, col, t = '') => `<circle cx="${px(x)}" cy="${px(y)}" r="6.5" fill="${col}" stroke="#fff" stroke-width="1.2"/>` + (t ? `<text x="${px(x)}" y="${(+px(y) + 3).toFixed(1)}" font-size="8" fill="#fff" text-anchor="middle" font-weight="700">${t}</text>` : '');
const ball = (x, y) => `<circle cx="${px(x)}" cy="${px(y)}" r="3" fill="#fff" stroke="#111" stroke-width="1.2"/>`;
const coach = (x, y, n) => `<rect x="${(+px(x) - 9).toFixed(1)}" y="${(+px(y) - 8).toFixed(1)}" width="18" height="16" rx="3" fill="${C.ink}"/><text x="${px(x)}" y="${(+px(y) + 3.5).toFixed(1)}" font-size="9" fill="#fff" text-anchor="middle" font-weight="700">C${n}</text>`;
const pass = (x1, y1, x2, y2) => `<line x1="${px(x1)}" y1="${px(y1)}" x2="${px(x2)}" y2="${px(y2)}" stroke="${C.ink}" stroke-width="1.3" stroke-dasharray="5 4" marker-end="url(#ah)"/>`;
const run = (x1, y1, x2, y2) => `<line x1="${px(x1)}" y1="${px(y1)}" x2="${px(x2)}" y2="${px(y2)}" stroke="${C.ink}" stroke-width="1.5" marker-end="url(#ah)"/>`;
const label = (x, y, t, o = {}) => `<text x="${px(x)}" y="${px(y)}" font-size="${(o.size || 9) * 1.25}" fill="${o.fill || C.ink}" text-anchor="${o.anchor || 'middle'}" font-weight="${o.bold ? 700 : 400}"${o.italic ? ' font-style="italic"' : ''}>${t}</text>`;
const line = (x1, y1, x2, y2, dash = '') => `<line x1="${px(x1)}" y1="${px(y1)}" x2="${px(x2)}" y2="${px(y2)}" stroke="${C.line}" stroke-width="1.2"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const square = (x, y, s, t) => `<rect x="${px(x)}" y="${px(y)}" width="${s * S}" height="${s * S}" fill="#fff7d6" stroke="${C.cone}" stroke-width="1.2" stroke-dasharray="4 3"/>` +
  [[x, y], [x + s, y], [x, y + s], [x + s, y + s]].map(p => cone(p[0], p[1])).join('') + label(x + s / 2, y + s / 2 + 0.3, t, { bold: true, size: 8.5 });
// gate: two cones 2 m apart. a=0 -> cones side by side (pass goes up/down); a=90 -> cones stacked (pass goes across)
const gate = (x, y, a) => a ? cone(x, y - 1) + cone(x, y + 1) : cone(x - 1, y) + cone(x + 1, y);
// mini goal on an end line. dir -1 = sits above the line (top end), +1 = below (bottom end)
const goal = (x, y, dir) => `<rect x="${(+px(x) - 1.0 * S).toFixed(1)}" y="${dir < 0 ? (+px(y) - 0.9 * S).toFixed(1) : px(y)}" width="${2 * S}" height="${0.9 * S}" fill="#fff" stroke="#111" stroke-width="2"/>`;
const dim = (w, h) => label(w / 2, h + 1.9, `${w} m`, { size: 8.5, italic: true }) + `<text x="${(+px(-1.6)).toFixed(1)}" y="${px(h / 2)}" font-size="8.5" font-style="italic" fill="${C.ink}" text-anchor="middle" transform="rotate(-90 ${px(-1.6)} ${px(h / 2)})">${h} m</text>`;

const W = 30, H = 20;
const GATES = [[7, 5, 0], [15, 4, 90], [23, 5, 0], [11, 10, 90], [19, 10, 0], [5, 14, 90], [14, 16, 0], [25, 14, 90]];
const gatesSvg = GATES.map(g => gate(...g)).join('');

// --- lanes for Practice 1: five gates in a row, three level cones each side
const LANES = [6.5, 10.75, 15, 19.25, 23.5];
const LV = [2, 4, 6];                                   // metres from the gate
const lanesSvg = LANES.map(x => gate(x, 10, 0) + LV.map(d => cone(x + 1.5, 10 - d, '#c9a227') + cone(x + 1.5, 10 + d, '#c9a227')).join('')).join('');
const levelLabels = LV.map((d, i) => label(3.2, 10 - d + 0.3, `L${i + 1}`, { size: 8, bold: true }) + label(3.2, 10 + d + 0.3, `L${i + 1}`, { size: 8, bold: true })).join('');

// Group 1 (5 players) is red and always on the left; Group 2 (4) is blue, on the right.
const A = C.red, B = C.blue;

// --- D0 set-up
const d0 = svg(W, H, [
  square(0, 0, 5, 'A'), square(25, 0, 5, 'B'), square(0, 15, 5, 'C'), square(25, 15, 5, 'D'),
  lanesSvg, levelLabels,
  LANES.map((x, i) => label(x - 0.2, 18.4, `Lane ${i + 1}`, { size: 7.5 })).join(''),
  goal(11, 0, -1), goal(13.6, 0, -1), goal(16.4, 0, -1), goal(19, 0, -1),
  label(15, -1.6, '4 goals parked behind the top line until Practice 3', { size: 8.5, italic: true }),
  dim(W, H)].join(''));

// --- D1 warm-up: all nine, a ball each (Round 2)
const mid = [[10, 7], [13, 11], [16, 6], [9, 11], [12, 14], [19, 9], [17, 13], [21, 12], [19.5, 15.5]];
const d1 = svg(W, H, [
  square(0, 0, 5, 'ANIMALS'), square(25, 0, 5, 'FOOD'), square(0, 15, 5, 'COLOURS'), square(25, 15, 5, 'SPORTS'),
  mid.map((p, i) => player(p[0], p[1], i < 5 ? A : B) + ball(p[0] + 0.7, p[1] + 0.5)).join(''),
  run(16.6, 5.6, 24.6, 3), run(19.6, 8.4, 25.4, 4.2), run(21.6, 11.4, 26, 5.3),
  coach(15, 17.2, 1), label(15, 19, 'calls: “Banana!”', { size: 8.5, italic: true }),
  coach(31.3, 10, 2), cone(30, 9), cone(30, 11), label(31.3, 12.3, 'Back-in', { size: 8 }), label(31.3, 13.1, 'gate', { size: 8 }),
  coach(-1.4, 10, 3), label(-1.4, 12.3, 'balls', { size: 8 }),
  dim(W, H)].join(''));

// --- D2 level-up lanes. Each entry: level index of the top and bottom player (0..2)
const stage = [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]];
const d2 = svg(W, H, [lanesSvg, levelLabels,
  LANES.map((x, i) => {
    const yt = 10 - LV[stage[i][0]], yb = 10 + LV[stage[i][1]], col = i < 3 ? A : B;
    return pass(x, yb - 0.6, x, yt + 0.6) + player(x, yt, col) + (i === 2 ? coach(x, yb, 3) : player(x, yb, col)) + ball(x + 0.7, yb - 0.6)
      + label(x - 0.2, 18.2, `Lane ${i + 1}`, { size: 7.5 });
  }).join(''),
  label(8.6, -1.2, 'GROUP 1: lanes 1, 2 and the ninth player', { bold: true, size: 8.5 }), label(21.4, -1.2, 'GROUP 2: lanes 4 and 5', { bold: true, size: 8.5 }),
  label(6.5, 1.4, 'just started', { size: 8, italic: true }), label(23.5, 1.4, 'both on Level 3: winners', { size: 8, italic: true }),
  label(15, 19.5, 'pass through the gate · partner controls it · passer steps back a level', { size: 8, italic: true }),
  coach(-1.4, 10, 1), coach(31.3, 10, 2), dim(W, H)].join(''));

// --- D3 scan and turn. g = which gate the guard has shut (-1 left, +1 right)
function turnLane(x, g, col, extra) {
  const open = -g;
  return [cone(x - 2, 8), cone(x, 8), cone(x + 2, 8),
    player(x, 18, col, 'P'), ball(x + 0.7, 17.5), extra ? player(x, 19.8, col) + ball(x + 0.7, 20.2) : '',
    player(x, 11.2, col, 'R'), player(x + g, 8, C.yellow, 'G'), player(x, 2, col, 'E'),
    pass(x, 17.3, x, 12),
    run(x + open * 0.4, 10.6, x + open * 1, 8.5), run(x + open * 1, 7.5, x + open * 0.3, 2.8),
    `<path d="M${px(x + g * 0.7)} ${px(2)} H${px(x + g * 6.3)} V${px(17.6)}" fill="none" stroke="${C.ink}" stroke-width="1.2" stroke-dasharray="1 4" marker-end="url(#ah)"/>`,
    label(x - g * 0.9, 15.6, '1 pass in', { size: 8, anchor: g > 0 ? 'end' : 'start' }),
    label(x + g * 2.5, 9.6, '2 guard', { size: 8, anchor: g > 0 ? 'start' : 'end' }), label(x + g * 2.5, 10.5, 'shuts a gate', { size: 8, anchor: g > 0 ? 'start' : 'end' }),
    label(x + open * 1.7, 12.6, '3 look behind,', { size: 8, anchor: open > 0 ? 'start' : 'end' }),
    label(x + open * 1.7, 13.5, 'turn to open gate', { size: 8, anchor: open > 0 ? 'start' : 'end' }),
    label(x + open * 1.6, 5.2, '4 dribble to the end', { size: 8, anchor: open > 0 ? 'start' : 'end' }),
  ].join('');
}
const d3 = svg(W, H, [turnLane(8, 1, A, true), turnLane(22, -1, B, false),
  label(8, -1.2, 'GROUP 1: 5 players, 2 balls', { bold: true }), label(22, -1.2, 'GROUP 2: 4 players, 1 ball', { bold: true }),
  label(15, 18.3, 'dotted: E takes the ball', { size: 8, italic: true }), label(15, 19.2, 'back round the outside', { size: 8, italic: true }),
  coach(-1.4, 10, 1), coach(31.3, 10, 2), coach(15, 21.4, 3)].join(''));

// --- D4 1 v 1 to two goals. side = which goal the defender comes out from (-1 left, +1 right)
function turnScore(ox, side, col, waiting) {
  const o = -side, c = ox + 7.5;
  return [goal(ox + 3, 0, -1), goal(ox + 12, 0, -1),
    player(c, 19, col, 'S'), ball(c + 0.7, 18.5),
    waiting === 2 ? player(c - 2.2, 21.3, col) + player(c + 2.2, 21.3, col) : player(c + 2.2, 21.3, col),
    player(c, 11.5, col, 'R'), player(c + side * 4.5, 0.9, col, 'D'),
    pass(c, 18.3, c, 12.3),
    run(c + side * 4.2, 1.6, c + side * 1.6, 7.6),
    run(c + o * 0.6, 11, c + o * 3.7, 5.2), pass(c + o * 4, 4.6, c + o * 4.4, 0.7),
    label(c + o * 0.9, 15.6, '1 pass in', { size: 8, anchor: o > 0 ? 'start' : 'end' }),
    label(c + side * 3.3, 5.6, '2 defender', { size: 8, anchor: side > 0 ? 'start' : 'end' }), label(c + side * 3.4, 6.5, 'comes out', { size: 8, anchor: side > 0 ? 'start' : 'end' }),
    label(c + o * 2.3, 9.4, '3 look behind,', { size: 8, anchor: o > 0 ? 'start' : 'end' }), label(c + o * 2.3, 10.3, 'turn the other way', { size: 8, anchor: o > 0 ? 'start' : 'end' }),
    label(c + o * 5, 3.2, '4 score', { size: 8, anchor: o > 0 ? 'start' : 'end' })].join('');
}
const d4 = svg(W, H, [line(15, 0, 15, 20), cone(15, 0), cone(15, 10), cone(15, 20),
  turnScore(0, 1, A, 2), turnScore(15, -1, B, 1),
  label(7.5, -1.5, 'PITCH 1: 5', { bold: true }), label(22.5, -1.5, 'PITCH 2: 4', { bold: true }),
  coach(-1.4, 13, 1), coach(31.3, 13, 2), coach(15, -1.4, 3)].join(''));

// --- D5 games (Game 1 with nine players). Yellow = the team in bibs.
function gamePitch(ox, a, b, three) {
  return [goal(ox + 7.5, 0, -1), goal(ox + 7.5, 20, 1),
    player(ox + 3.5, 13.5, a), player(ox + 11.5, 13, a), three ? player(ox + 7.5, 17, a) : '',
    three ? ball(ox + 8.2, 16.5) : ball(ox + 4.2, 13),
    player(ox + 5.5, 8.5, b), player(ox + 9.5, 6.5, b),
    three ? pass(ox + 8.2, 16.3, ox + 11.3, 13.8) + run(ox + 3.5, 12.8, ox + 3.5, 6) : pass(ox + 4.3, 12.8, ox + 10.9, 12.9),
    ball(ox + 5.6, -1.3), ball(ox + 4.8, -1.3), ball(ox + 5.6, 21.3), ball(ox + 4.8, 21.3)].join('');
}
const d5 = svg(W, H, [line(15, 0, 15, 20), cone(15, 0), cone(15, 10), cone(15, 20),
  gamePitch(0, A, C.yellow, true), gamePitch(15, B, C.yellow, false),
  label(11.5, -1.5, 'PITCH 1: 3 v 2', { bold: true }), label(26.5, -1.5, 'PITCH 2: 2 v 2', { bold: true }),
  coach(-1.4, 10, 1), coach(31.3, 10, 2)].join(''));

// ---------- page content ----------
// Kept deliberately short: each activity is a diagram plus four lines a coach can take in at a glance.
const legend = `<div class="legend"><span><i class="dot" style="background:${A}"></i> Group 1</span><span><i class="dot" style="background:${B}"></i> Group 2</span><span><i class="dot" style="background:${C.yellow}"></i> guard / bibs</span><span><i class="sq">C1</i> coach</span><span><i class="tri"></i> cone</span><span><i class="dash"></i> pass</span><span><i class="solid"></i> run</span></div>`;
const ul = (a) => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;

const card = (p) => `<article class="card">
<header><span class="when">${p.when}</span><h2>${p.title}</h2><span class="tag">${p.tag}</span></header>
<div class="body"><figure>${p.diagram}</figure>
<dl>
<dt>What happens</dt><dd>${ul(p.what)}</dd>
<dt>Groups</dt><dd>${p.groups}</dd>
<dt>Coaches</dt><dd>${p.coach}</dd>
<dt>Then</dt><dd>${p.then}</dd>
</dl></div>
</article>`;

const acts = [
  {
    when: '0:00 · 8 min', title: 'Warm-up: Four Corners', tag: 'Everyone together', diagram: d1,
    what: ['Each corner square has a subject.', 'Coach calls a word, players race to the right square.', 'No ball, then a ball each, then in pairs.'],
    groups: 'All 9 together. Pairs are made in the last round.',
    coach: 'C1 leads. C2 and C3 help.',
    then: 'Pairs go straight to a lane.',
  },
  {
    when: '0:08 · 10 min', title: '1 Level Up', tag: 'Unopposed', diagram: d2,
    what: ['Pass to your partner through the gate.', 'Partner controls it: passer steps back a level.', 'First pair with both on Level 3 wins.'],
    groups: 'Four pairs, and the ninth player with C3.',
    coach: 'C1 takes Group 1 (lanes 1–2). C2 takes Group 2 (lanes 4–5).',
    then: 'Drinks. Lanes become two double gates.',
  },
  {
    when: '0:20 · 9 min', title: '2 Scan and Turn', tag: 'Interference', diagram: d3,
    what: ['Pass in to the receiver.', 'Guard steps into one gate.', 'Receiver looks behind, turns through the open gate, dribbles to the end.'],
    groups: 'Group 1 (5) on the left. Group 2 (4) on the right.',
    coach: 'C1 takes Group 1. C2 takes Group 2.',
    then: 'Drinks. Gates up, goals on the top line.',
  },
  {
    when: '0:31 · 12 min', title: '3 Turn and Score 1 v 1', tag: 'Matched up', diagram: d4,
    what: ['Server passes in to a receiver with their back to goal.', 'Defender comes out from one goal.', 'Receiver looks behind, turns to the open goal and scores.'],
    groups: 'Group 1 on Pitch 1. Group 2 on Pitch 2.',
    coach: 'C1 takes Group 1. C2 takes Group 2.',
    then: 'Drinks. One goal on each pitch moves to the bottom line.',
  },
  {
    when: '0:45 · 13 min', title: 'Games', tag: 'Small-sided game', diagram: d5,
    what: ['A straight game on each pitch.', 'No goalkeepers. Let them play.'],
    groups: 'Pitch 1: 3 v 2. Pitch 2: 2 v 2.',
    coach: 'C1 takes Pitch 1. C2 takes Pitch 2.',
    then: '0:58 everyone in, a word of praise, pack away.',
  },
];

const timeline = [
  ['0:00', '8', 'Warm-up: Four Corners', 'All together'],
  ['0:08', '10', '1 Level Up', 'Pairs'],
  ['0:20', '9', '2 Scan and Turn', 'Two groups'],
  ['0:31', '12', '3 Turn and Score 1 v 1', 'Two groups, a pitch each'],
  ['0:45', '13', 'Games', '3 v 2 and 2 v 2'],
];

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>U8 Passing and Receiving Session</title>
<style>
@page { size: A4; margin: 11mm 12mm; }
* { box-sizing: border-box; }
body { font: 10.5pt/1.35 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #1c241c; margin: 0; }
.page { page-break-after: always; }
.page:last-child { page-break-after: auto; }
h1 { font-size: 22pt; margin: 0 0 1mm; letter-spacing: -.01em; }
h2 { font-size: 15pt; margin: 0; display: inline; }
h3 { font-size: 9.5pt; margin: 4mm 0 1.2mm; text-transform: uppercase; letter-spacing: .05em; color: #2c6b2c; }
ul { margin: 0; padding-left: 4.4mm; } li { margin-bottom: .8mm; }
.sub { font-size: 11pt; color: #4a554a; margin-bottom: 4mm; }
figure { margin: 0; text-align: center; }
figure svg { width: 100%; display: block; }
table { border-collapse: collapse; width: 100%; font-size: 11pt; }
th, td { border: 1px solid #c9d6c5; padding: 1.6mm 2.4mm; text-align: left; }
thead th { background: #2c6b2c; color: #fff; border-color: #2c6b2c; }
.num { text-align: right; white-space: nowrap; width: 14mm; }
.grid2 { display: grid; grid-template-columns: 1.5fr 1fr; gap: 7mm; align-items: start; }
.box { border: 1px solid #c9d6c5; border-radius: 1.5mm; padding: 3mm 3.4mm; margin-top: 4mm; }
.box h3:first-child { margin-top: 0; }
.card { break-inside: avoid; margin-bottom: 4mm; }
.card header { border-bottom: 2px solid #2c6b2c; padding-bottom: 1mm; margin-bottom: 1.5mm; display: flex; align-items: baseline; gap: 3mm; }
.when { font-size: 10pt; font-weight: 700; color: #fff; background: #2c6b2c; padding: .5mm 2mm; border-radius: 1mm; white-space: nowrap; }
.tag { font-size: 9.5pt; color: #4a554a; margin-left: auto; }
.body { display: grid; grid-template-columns: 100mm 1fr; gap: 6mm; align-items: center; }
dl { margin: 0; }
dt { font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #2c6b2c; margin-top: 2.2mm; }
dt:first-child { margin-top: 0; }
dd { margin: .4mm 0 0; }
.legend { font-size: 8.5pt; color: #4a554a; display: flex; gap: 5mm; justify-content: center; align-items: center; margin: 0 0 3mm; }
.legend span { display: inline-flex; align-items: center; gap: 1.2mm; }
.dot { width: 3mm; height: 3mm; border-radius: 50%; display: inline-block; }
.sq { background: #1f2a1f; color: #fff; font-style: normal; font-size: 6.5pt; font-weight: 700; padding: .3mm 1mm; border-radius: .7mm; }
.tri { width: 0; height: 0; border-left: 1.5mm solid transparent; border-right: 1.5mm solid transparent; border-bottom: 2.8mm solid #f07a1a; display: inline-block; }
.dash { width: 7mm; border-top: 1.4px dashed #1f2a1f; display: inline-block; }
.solid { width: 7mm; border-top: 1.6px solid #1f2a1f; display: inline-block; }
</style></head><body>

<section class="page">
<h1>Passing and receiving</h1>
<div class="sub">Under 8s · 9 players · 60 minutes · 3 coaches · look, turn, play forward</div>
<h3 style="margin-top:0">The hour</h3>
<table><thead><tr><th>Start</th><th>Min</th><th>Activity</th><th>Players</th></tr></thead>
${timeline.map(r => `<tr><td class="num">${r[0]}</td><td class="num">${r[1]}</td><td><b>${r[2]}</b></td><td>${r[3]}</td></tr>`).join('')}
</table>
<div class="grid2">
<div>
<h3>Set out before the players arrive</h3>
<figure>${d0}</figure>
</div>
<div>
<div class="box">
<h3>Groups</h3>
${ul(['<b>Group 1</b> (5 players): left half, with <b>C1</b>.', '<b>Group 2</b> (4 players): right half, with <b>C2</b>.', '<b>C3</b>: kit, change-overs, partners the odd player.', 'Groups keep their half and their coach all session.', 'A tenth player joins Group 2.'])}
</div>
<div class="box">
<h3>Kit</h3>
${ul(['4 small goals', '65 cones', '10 balls', '4 bibs'])}
</div>
</div>
</div>
</section>

<section class="page">${legend}${acts.slice(0, 3).map(card).join('\n')}</section>
<section class="page">${legend}${acts.slice(3).map(card).join('\n')}</section>
</body></html>`;

const out = __dirname;
fs.writeFileSync(path.join(out, 'session-plan.html'), html);
(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  const page = await b.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({ path: path.join(out, 'session-plan.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  await b.close();
  console.log('Wrote', path.join(out, 'session-plan.pdf'));
})();
