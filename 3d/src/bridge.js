/* between the project's saved rooms and the 3D: one model a floor, its furniture, and each room as the app's own
   placement rules see it */
import { CELL, readPlan, scaleOf, trueScale, finish, isOut } from './read.js';
import { kindOf, typical } from './furniture.js';
import { placeDevices } from './place.js';

export function modelsOf(gray, project, read) {
  const plan = project.plans[0], ppf0 = scaleOf(project.rooms, plan.w, plan.h), levels = read.levels || [[0, 0, plan.w, 0, plan.h]];
  return levels.map(([n, a, b, c = 0, d = plan.h]) => { const inside = (x, y) => x * plan.w >= a && x * plan.w < b && y * plan.h >= c && y * plan.h < d;
    const rooms = project.rooms.filter((r) => r.box && inside((r.box[0] + r.box[2]) / 2, (r.box[1] + r.box[3]) / 2)), openings = read.openings.filter((o) => inside(o.x, o.y)); if (!rooms.length) return null; const go = (f) => readPlan(gray, plan, rooms, { ppf: f, openings: openings.map((o) => ({ ...o, len: o.lenPx / f })) });
    /* the first pass finds the walls; the marked sizes, wall to wall, then give the true scale */
    let ppf = ppf0, m = go(ppf); const f = trueScale(m, project.rooms); if (f && Math.abs(f / ppf - 1) > .012) m = go(ppf = f);
    m.level = n; const fx = (x) => (x - m.origin[0]) / ppf, fz = (y) => (y - m.origin[1]) / ppf;
    m.furniture = read.furniture.filter((f) => inside((f[1] + f[3]) / 2 / plan.w, (f[2] + f[4]) / 2 / plan.h)).map(([t, x0, y0, x1, y1, face, extra]) => ({ kind: kindOf(t), box: [fx(x0), fz(y0), fx(x1), fz(y1)], face, ...extra })).filter((f) => f.kind);
    m.furniture.forEach((f) => { settle(m, f); }); m.crop = { x: m.origin[0], y: m.origin[1], w: m.nx * m.px, h: m.nz * m.px }; furnish(m); return m; }).filter(Boolean);
}
export const roomAt = (m, x, y) => { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); return i >= 0 && j >= 0 && i < m.nx && j < m.nz ? m.id[j * m.nx + i] : -1; };
/* out of the walls, and into a room */
export function settle(m, f) { const g = (x, y) => { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); return i >= 0 && j >= 0 && i < m.nx && j < m.nz && m.shut[j * m.nx + i]; }, b = f.box;
  for (let t = 0; t < 10; t++) { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; const l = g(b[0] + .1, cy), r = g(b[2] - .1, cy), u = g(cx, b[1] + .1), d = g(cx, b[3] - .1); if (l && !r) { b[0] += CELL; b[2] += CELL; } else if (r && !l) { b[0] -= CELL; b[2] -= CELL; } if (u && !d) { b[1] += CELL; b[3] += CELL; } else if (d && !u) { b[1] -= CELL; b[3] -= CELL; } if (!(l || r || u || d)) break; }
  f.room = roomAt(m, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2); return f; }
/* a room's wall faces in runs, longest first; a run that takes in a window is marked */
export function walls(m, n) { const r = m.rooms[n], { nx, wall, ops } = m, out = [], b = r.b.map(Math.round);
  for (const [side, axis, e, sg] of [['left', 1, b[0], -1], ['right', 1, b[2] - 1, 1], ['top', 0, b[1], -1], ['bottom', 0, b[3] - 1, 1]]) { const [p, q] = axis ? [b[1], b[3]] : [b[0], b[2]];
    const what = (c) => { const o = ops.find((o) => (o.axis === 'z') === !!axis && c >= o.a && c < o.b && Math.min(Math.abs(o.t0 - e), Math.abs(o.t1 - e)) < 9); if (o) return o.type === 'window' ? 'w' : 'd'; for (let d = -2; d < 7; d++) { const v = e + sg * d, k = axis ? c * nx + v : v * nx + c; if (v >= 0 && wall[k]) return 's'; } return ''; };
    for (const win of [false, true]) { let s = null; for (let c = p; c <= q; c++) { const t = c < q ? what(c) : '', on = t === 's' || (win && t === 'w'); if (on && s === null) s = c; if (!on && s !== null) { if ((c - s) * CELL > 1.5) out.push({ side, a: s * CELL, b: c * CELL, win }); s = null; } } } }
  return out.sort((a, c) => (a.win - c.win) || (c.b - c.a) - (a.b - a.a)); }
export function furnish(m) { m.rooms.forEach((r, n) => { m.furniture = m.furniture.filter((f) => !(f.assumed && f.room === n)); if (r.cells < 60 || m.furniture.some((f) => f.room === n)) return;
    const doors = m.ops.filter((o) => o.type !== 'window').map((o) => { const e = 2.5 / CELL; return o.axis === 'x' ? [o.a - 2, o.t0 - e, o.b + 2, o.t1 + e] : [o.t0 - e, o.a - 2, o.t1 + e, o.b + 2]; });
    const free = (x0, y0, x1, y1) => { const [a, b, c, d] = [x0, y0, x1, y1].map((v) => v / CELL); if (doors.some((k) => k[0] < c && k[2] > a && k[1] < d && k[3] > b)) return false; for (let j = Math.floor(b) + 1; j < d; j += 3) for (let i = Math.floor(a) + 1; i < c; i += 3) if (m.id[j * m.nx + i] !== n) return false; return true; };
    for (const f of typical(r, r.b.map((v) => v * CELL), walls(m, n), free)) m.furniture.push({ ...f, room: n }); }); }

/* the app's room layout (fractions of the room), from the measured floor */
export function layoutOf(m, n) { const r = m.rooms[n], [x0, y0, x1, y1] = r.b, W = x1 - x0, D = y1 - y0, doors = [], windows = [];
  for (const o of m.ops) { const v = o.axis === 'z', c = (o.a + o.b) / 2, near = v ? [[x0, 'left', o.t1], [x1, 'right', o.t0]] : [[y0, 'top', o.t1], [y1, 'bottom', o.t0]]; if (c < (v ? y0 : x0) - 2 || c > (v ? y1 : x1) + 2) continue; const hit = near.find(([e, , t]) => Math.abs(e - t) < 9); if (!hit) continue;
    const at = (c - (v ? y0 : x0)) / (v ? D : W), len = (o.b - o.a) / (v ? D : W); if (o.type === 'window' || o.type === 'slider') windows.push({ wall: hit[1], at, len }); else doors.push({ wall: hit[1], at, width: len, main: o.main, private: neighbourRank(m, o, n) }); }
  doors.sort((a, b) => (b.main ? 9 : b.private) - (a.main ? 9 : a.private));
  if (!doors.length) { /* an open plan's room is entered where it runs into the next one */ let best = null; const [X0, Y0, X1, Y1] = r.b.map(Math.round); for (const [wall, ax, e, sg] of [['left', 1, X0, -1], ['right', 1, X1 - 1, 1], ['top', 0, Y0, -1], ['bottom', 0, Y1 - 1, 1]]) { const [p, q] = ax ? [Y0, Y1] : [X0, X1]; let s = null; for (let c = p; c <= q; c++) { let on = c < q; for (let d = 0; d < 7 && on; d++) { const v = e + sg * d, k = ax ? c * m.nx + v : v * m.nx + c; if (m.shut[k]) on = false; } if (on) { const v = e + sg * 6, k = m.id[ax ? c * m.nx + v : v * m.nx + c]; on = k >= 0 && k !== n && !isOut(m.rooms[k].type); } if (on && s === null) s = c; if (!on && s !== null) { if (!best || c - s > best.l) best = { wall, l: c - s, at: ((s + c) / 2 - p) / (q - p), width: Math.min(.8, (c - s) / (q - p)) }; s = null; } } }
    doors.push(best ? { wall: best.wall, at: best.at, width: best.width, none: true } : { wall: 'bottom', at: .5, width: .3, none: true }); }
  return { w_ft: W * CELL, h_ft: D * CELL, doors, windows, furniture: m.furniture.filter((f) => f.room === n).map((f) => ({ type: f.kind === 'screen' ? 'tv' : f.kind, x: (f.box[0] / CELL - x0) / W, y: (f.box[1] / CELL - y0) / D, w: (f.box[2] - f.box[0]) / CELL / W, h: (f.box[3] - f.box[1]) / CELL / D })) }; }
function neighbourRank(m, o, n) { const c = Math.round((o.a + o.b) / 2); for (const v of [o.t0 - 4, o.t1 + 3]) { const q = o.axis === 'x' ? v * m.nx + c : c * m.nx + v, k = m.id[q]; if (k >= 0 && k !== n) return { 'Corridor/Stairs': 5, Entrance: 5, Living: 4, Dining: 4, Bedroom: 3, Wardrobe: 2 }[m.rooms[k].type] || 1; } return 0; }

/* the package's devices for this floor, in feet on the plan. pos holds what was moved by hand, as the app saves it */
export function devicesOf(m, items, pos, lights, app = {}) { const list = [], lamps = m.rooms.map(() => []), curtains = [], strips = [], notes = {}, sheets = {};
  m.rooms.forEach((r, n) => { const its = (items[r.id] || []).map((i) => ({ ...i, item: i.item ?? i.name })), L = (app.layout && app.layout(r.id)) || layoutOf(m, n), [x0, y0, x1, y1] = r.b.map((v) => v * CELL), P = (app.place || placeDevices)((app.room && app.room(r.id)) || { name: r.name, type: r.type, pos: pos[r.id] }, L, its); notes[r.id] = P.notes; sheets[r.id] = { L, place: P, items: its };
    for (const p of P.pts) { let x = x0 + p.x * (x1 - x0), y = y0 + p.y * (y1 - y0); const d = { room: n, rid: r.id, code: p.code, name: p.item, area: p.area, x, y, tag: p.tag, key: p.key, moved: p.moved }; list.push(d); if (p.code === 'L') lamps[n].push([x, y]); }
    if (its.some((i) => i.code === 'CM' || i.code === 'TR')) curtains.push(n); if (its.some((i) => i.code === 'RGB')) strips.push(n);
    /* the home's own lights, where the package only brings their switch */
    if (!lamps[n].length && r.cells) { const W = x1 - x0, D = y1 - y0, k = Math.max(1, Math.min(6, lights[r.id] || 2)), c = Math.max(1, Math.round(Math.sqrt(k * W / D))), q = Math.max(1, Math.round(k / c)); for (let i = 0; i < c; i++) for (let j = 0; j < q; j++) lamps[n].push([x0 + W * (i + .5) / c, y0 + D * (j + .5) / q]); }
    if (lamps[n].length > 8) lamps[n] = lamps[n].filter((_, i) => i % Math.ceil(lamps[n].length / 8) === 0); });
  return { list, lamps, curtains, strips, notes, sheets }; }

/* ---------- corrections by hand ---------- */
const cells = (m, o, v) => { for (let a = o.a; a < o.b; a++) for (let t = o.t0; t < o.t1; t++) { const i = o.axis === 'x' ? a : t, j = o.axis === 'x' ? t : a; if (i >= 0 && j >= 0 && i < m.nx && j < m.nz) m.wall[j * m.nx + i] = v; } };
export const EDIT = {
  remove(m, o) { cells(m, o, 1); m.ops.splice(m.ops.indexOf(o), 1); },
  slide(m, o, a, b) { cells(m, o, 1); o.a = Math.round(a); o.b = Math.round(b); cells(m, o, 0); },
  /* an opening cut into the wall nearest a point */
  add(m, x, y, type) { const i = Math.round(x / CELL), j = Math.round(y / CELL), W = (a, b) => a >= 0 && b >= 0 && a < m.nx && b < m.nz && m.wall[b * m.nx + a]; let best = null; for (let e = -10; e <= 10; e++) for (const ax of [0, 1]) { const a = ax ? i + e : i, b = ax ? j : j + e; if (W(a, b) && (!best || Math.abs(e) < best.d)) best = { d: Math.abs(e), a, b }; } if (!best) return null;
    const run = (u, v) => { let s = 0, t = 0; while (s < 60 && W(best.a - u * (s + 1), best.b - v * (s + 1))) s++; while (t < 60 && W(best.a + u * (t + 1), best.b + v * (t + 1))) t++; return [s, t]; }, h = run(1, 0), v = run(0, 1), x0 = h[0] + h[1] >= v[0] + v[1], [l, r] = x0 ? h : v, [p, q] = x0 ? v : h, c = x0 ? best.a : best.b, t = x0 ? best.b : best.a, half = { door: 12, window: 16, slider: 26, open: 16 }[type]; if (l + r < 14) return null;
    const a = Math.max(c - l, c - half), b = Math.min(c + r + 1, c + half), o = { type, axis: x0 ? 'x' : 'z', a, b, t0: t - Math.min(p, 8), t1: t + 1 + Math.min(q, 8) }; if (m.ops.some((k) => k.axis === o.axis && k.a < o.b && k.b > o.a && k.t0 < o.t1 && k.t1 > o.t0)) return null; cells(m, o, 0); m.ops.push(o); return o; },
  wall(m, x0, y0, x1, y1) { const h = Math.abs(x1 - x0) >= Math.abs(y1 - y0), t = Math.round((h ? y0 : x0) / CELL), a = Math.round(Math.min(h ? x0 : y0, h ? x1 : y1) / CELL), b = Math.round(Math.max(h ? x0 : y0, h ? x1 : y1) / CELL); if (b - a < 5) return false; for (let q = a; q < b; q++) for (const d of [-1, 0, 1]) { const i = h ? q : t + d, j = h ? t + d : q; if (i >= 0 && j >= 0 && i < m.nx && j < m.nz && !m.wall[j * m.nx + i]) m.wall[j * m.nx + i] = 2; } return true; },
  erase(m, x0, y0, x1, y1) { const [a, b, c, d] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)].map((v) => Math.round(v / CELL)); for (let j = Math.max(0, b); j < Math.min(m.nz, d); j++) for (let i = Math.max(0, a); i < Math.min(m.nx, c); i++) m.wall[j * m.nx + i] = 0; m.ops = m.ops.filter((o) => { const [p, q, r, s] = o.axis === 'x' ? [o.a, o.t0, o.b, o.t1] : [o.t0, o.a, o.t1, o.b]; return !(p >= a && q >= b && r <= c && s <= d); }); },
  done(m) { finish(m); m.furniture.forEach((f) => { f.room = roomAt(m, (f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2); }); },
  copy: (m) => ({ wall: m.wall.slice(), ops: m.ops.map((o) => ({ ...o })), furniture: m.furniture.map((f) => ({ ...f, box: f.box.slice() })) }),
  back(m, c) { m.wall.set(c.wall); m.ops = c.ops.map((o) => ({ ...o })); m.furniture = c.furniture.map((f) => ({ ...f, box: f.box.slice() })); EDIT.done(m); },
};
export { isOut, CELL };
