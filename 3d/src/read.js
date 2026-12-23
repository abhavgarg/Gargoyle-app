/* A floor plan's walls, doors and windows, measured from the picture itself. Claude says what is where (rooms, doors,
   windows, furniture, roughly); the walls' exact lines come from the drawing's own dark strokes, and what Claude named is
   snapped to them. Everything is kept on a grid of 1.5 inch cells, in feet from the plan's top left corner. */
export const CELL = .125;                                             // feet
const OPEN = new Set(['Living', 'Dining', 'Entrance', 'Corridor/Stairs', 'Kitchen', 'Den / Theatre']);
const OUT = new Set(['Balcony', 'Terrace']);
export const isOut = (t) => OUT.has(t);

function dims(t) { t = String(t || '').replace(/[′’‘]/g, "'").replace(/[″”“]/g, '"'); let m = t.match(/(\d+)'\s*-?\s*(\d+)?"?\s*[x×]\s*~?(\d+)'\s*-?\s*(\d+)?/i); if (m) return [+m[1] + (+m[2] || 0) / 12, +m[3] + (+m[4] || 0) / 12];
  m = t.match(/(\d+(?:\.\d+)?)\s*(mm|cm|m)?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?/i); if (!m) return null; const u = (m[4] || m[2] || (+m[1] > 900 ? 'mm' : /\./.test(m[1] + m[3]) && +m[1] < 15 ? 'm' : '')).toLowerCase(), k = { mm: 1 / 304.8, cm: 1 / 30.48, m: 3.2808 }[u]; return k ? [m[1] * k, m[3] * k] : null; }

/* feet per pixel: the middle of what the marked sizes say */
export function scaleOf(rooms, w, h) {
  const v = [];
  for (const r of rooms) { const d = dims(r.dims) || (r.layout && r.layout.src === 'claude' ? null : null); if (!d || !r.box) continue;
    const pw = (r.box[2] - r.box[0]) * w, ph = (r.box[3] - r.box[1]) * h, [a, b] = (d[0] > d[1]) === (pw > ph) ? d : [d[1], d[0]]; v.push(pw / a, ph / b); }
  if (!v.length) for (const r of rooms) if (r.type === 'Bedroom' && r.box) v.push(Math.sqrt((r.box[2] - r.box[0]) * w * (r.box[3] - r.box[1]) * h / 168));
  v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : w / 45;
}

/* the same from the walls once found: only rooms whose shape agrees with their marked size count */
export function trueScale(m, rooms) { const v = []; for (const r of m.rooms) { const d = dims((rooms.find((q) => q.id === r.id) || {}).dims); if (!d || r.snapped < 3) continue; const w = (r.b[2] - r.b[0]) * m.px, h = (r.b[3] - r.b[1]) * m.px, [a, b] = (d[0] > d[1]) === (w > h) ? d : [d[1], d[0]]; if (Math.abs((w / a) / (h / b) - 1) < .08) v.push(Math.sqrt(w / a * (h / b))); } v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; }

/* gray: one byte a pixel; plan: {w, h}; read: {doors, windows} in fractions of the picture */
export function readPlan(gray, plan, rooms, read = {}) {
  const { w, h } = plan, ppf = read.ppf || scaleOf(rooms, w, h), px = ppf * CELL;
  const bx = rooms.filter((r) => r.box), pad = 1.6 * ppf;
  const X0 = Math.max(0, Math.min(...bx.map((r) => r.box[0])) * w - pad), Y0 = Math.max(0, Math.min(...bx.map((r) => r.box[1])) * h - pad);
  const X1 = Math.min(w, Math.max(...bx.map((r) => r.box[2])) * w + pad), Y1 = Math.min(h, Math.max(...bx.map((r) => r.box[3])) * h + pad);
  const nx = Math.ceil((X1 - X0) / px), nz = Math.ceil((Y1 - Y0) / px), N = nx * nz, at = (i, j) => j * nx + i;
  const cx = (f) => (f * w - X0) / px, cz = (f) => (f * h - Y0) / px;

  /* solid walls: dark ink at least a hand wide both ways */
  const dark = new Uint8Array(w * h); for (let i = 0; i < dark.length; i++) dark[i] = gray[i] < 150 ? 1 : 0;
  const sum = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += dark[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + s; } }
  const area = (x0, y0, x1, y1) => { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1); return x1 <= x0 || y1 <= y0 ? 0 : sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]; };
  const k = Math.max(4, Math.round(.27 * ppf)), hit = new Uint8Array(w * h);
  for (let y = 0; y + k <= h; y++) for (let x = 0; x + k <= w; x++) if (area(x, y, x + k, y + k) >= k * k * .97) hit[y * w + x] = 1;
  const hs = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += hit[y * w + x]; hs[(y + 1) * (w + 1) + x + 1] = hs[y * (w + 1) + x + 1] + s; } }
  const solidPx = (x, y) => { const a = Math.max(0, x - k + 1), b = Math.max(0, y - k + 1); return hs[(y + 1) * (w + 1) + x + 1] - hs[b * (w + 1) + x + 1] - hs[(y + 1) * (w + 1) + a] + hs[b * (w + 1) + a] > 0; };
  const wall = new Uint8Array(N), line = new Uint8Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = Math.round(X0 + i * px), b = Math.round(Y0 + j * px), c = Math.max(a + 1, Math.round(X0 + (i + 1) * px)), d = Math.max(b + 1, Math.round(Y0 + (j + 1) * px));
    let s = 0, n = 0; for (let y = b; y < d && y < h; y++) for (let x = a; x < c && x < w; x++) { n++; if (solidPx(x, y)) s++; }
    if (n && s >= n * .5) wall[at(i, j)] = 1; if (area(a, b, c, d) > 0) line[at(i, j)] = 1; }
  /* small dark things (a speaker, a stove) are not walls */
  { const seen = new Uint8Array(N); for (let s = 0; s < N; s++) { if (!wall[s] || seen[s]) continue; const st = [s], c = []; seen[s] = 1; let a = nx, b = nz, e = 0, f = 0;
    while (st.length) { const q = st.pop(), i = q % nx, j = (q / nx) | 0; c.push(q); a = Math.min(a, i); e = Math.max(e, i); b = Math.min(b, j); f = Math.max(f, j); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + u, J = j + v; if (I >= 0 && J >= 0 && I < nx && J < nz && wall[at(I, J)] && !seen[at(I, J)]) { seen[at(I, J)] = 1; st.push(at(I, J)); } } }
    if (Math.max(e - a, f - b) * CELL < 1.7) for (const q of c) wall[q] = 0; } }

  /* rooms, their edges drawn to the nearest wall face */
  const R = bx.map((r) => ({ id: r.id, name: r.name, type: r.type, b: [cx(r.box[0]), cz(r.box[1]), cx(r.box[2]), cz(r.box[3])] }));
  const cover = (axis, u, a, b, grid) => { let n = 0; a = Math.max(0, Math.round(a)); b = Math.round(b); u = Math.round(u); for (let q = a; q < b; q++) { const i = axis ? u : q, j = axis ? q : u; if (i >= 0 && j >= 0 && i < nx && j < nz && grid[at(i, j)]) n++; } return n / Math.max(1, b - a); };
  const FT = 1 / CELL, snap = [];
  for (const r of R) { const o = r.b.slice();
    for (const [e, axis, sg] of [[0, 1, 1], [2, 1, -1], [1, 0, 1], [3, 0, -1]]) { const [a, b] = axis ? [o[1], o[3]] : [o[0], o[2]], m = (b - a) * .12; let best = null;
      for (let d = -1.7 * FT; d <= 1.7 * FT; d++) { const u = Math.round(o[e] + d), c = cover(axis, u, a + m, b - m, wall); if (c < .3) continue; const inn = cover(axis, u + sg, a + m, b - m, wall); if (inn > c * .6) continue; const sc = c - Math.abs(d) / FT * .16; if (!best || sc > best[0]) best = [sc, u + (sg > 0 ? 1 : 0)]; }
      if (best) { r.b[e] = best[1]; snap.push(r.id + e); } } }
  for (const r of R) r.snapped = [0, 1, 2, 3].filter((e) => snap.includes(r.id + e)).length;
  const has = (r, e) => snap.includes(r.id + e);

  /* walls drawn as thin lines, or not inked at all: every edge of a closed room that has no solid wall becomes one, on the
     drawing's own line where there is one. An open plan's rooms run into each other, and an edge inside another room is no wall */
  const EDGES = [[0, 1, -1], [2, 1, 1], [1, 0, -1], [3, 0, 1]], fill = (axis, v, a, b, only) => { for (let s = Math.round(a); s < b; s++) for (const o of [-1, 0, 1]) { const i = axis ? v + o : s, j = axis ? s : v + o; if (i >= 0 && j >= 0 && i < nx && j < nz && !wall[at(i, j)] && (!only || only(s))) wall[at(i, j)] = 2; } };
  const neighbour = (r, axis, u, sg, q, far = 9) => { const x = axis ? u + sg * far : q, z = axis ? q : u + sg * far; return R.find((n) => n !== r && x > n.b[0] - 3 && x < n.b[2] + 3 && z > n.b[1] - 3 && z < n.b[3] + 3); };
  const spans = (r, axis, u, sg, a, b, ok) => { const out = []; let s = null; b = Math.round(b); for (let q = Math.round(a); q <= b; q++) { const y = q < b && ok(neighbour(r, axis, u, sg, q)); if (y && s === null) s = q; if (!y && s !== null) { if (q - s > 6) out.push([s, q]); s = null; } } return out; };
  for (const r of R) for (const [e, axis, sg] of EDGES) { if (has(r, e) || isOut(r.type)) continue; const [a, b] = axis ? [r.b[1], r.b[3]] : [r.b[0], r.b[2]], u = r.b[e];
    for (const [p, q] of spans(r, axis, u, sg, a, b, (n) => !n || !(OPEN.has(n.type) && OPEN.has(r.type)))) {
      if (R.some((n) => n !== r && (axis ? u > n.b[0] + 9 && u < n.b[2] - 9 && n.b[1] < q - 6 && n.b[3] > p + 6 : u > n.b[1] + 9 && u < n.b[3] - 9 && n.b[0] < q - 6 && n.b[2] > p + 6))) continue;
      let best = [0, Math.round(u)]; for (let d = -1.1 * FT; d <= 1.1 * FT; d++) { const v = Math.round(u + d), c = Math.max(cover(axis, v, p, q, line), cover(axis, v, p, q, wall) * 1.3) - Math.abs(d) / FT * .1; if (c > best[0]) best = [c, v]; }
      if ((q - p) * CELL < 3 && best[0] < .92) continue;
      const mid = (p + q) >> 1; if (best[0] < .7 && !neighbour(r, axis, u, sg, mid) && [20, 34, 48].some((f) => { const n = neighbour(r, axis, u, sg, mid, f); return n && !isOut(n.type); })) continue;
      fill(axis, best[1], p - 2, q + 2); r.b[e] = best[1] - sg * 1.5; } }

  /* doors and windows: from where Claude saw one, out along the wall to the solid either side */
  const W = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && wall[at(i, j)], ops = [];
  const op = (o, type, axis, a, b, t0, t1) => ({ type, axis: axis ? 'z' : 'x', a, b, t0, t1, ...(o.main ? { main: true } : {}) });
  const place = (o, type) => { const max = (o.len ? o.len * 1.7 : 6) * FT; let best = null;
    /* in a wall the drawing only outlines, the opening is cut to the size Claude gave */
    const near = (axis) => { for (let d = 0; d <= 1.6 * FT; d++) for (const g of [1, -1]) { const u = Math.round((axis ? cx(o.x) : cz(o.y)) + d * g), c = Math.round(axis ? cz(o.y) : cx(o.x)), q = axis ? at(u, c) : at(c, u); if (wall[q] === 1) return null; if (wall[q] === 2) return [u, c]; } return null; };
    for (const axis of o.axis === 'v' ? [1] : o.axis === 'h' ? [0] : [0, 1]) { const f = near(axis); if (!f) continue; const L = (o.len || 3) * FT / 2, two = (v, q) => wall[axis ? at(v, q) : at(q, v)] === 2; let [u, c] = f, s = u, e = u; while (two(s - 1, c) && u - s < 5) s--; while (two(e + 1, c) && e - u < 5) e++;
      const a = Math.round(c - L), b = Math.round(c + L); for (let q = a; q < b; q++) for (let v = s; v <= e; v++) wall[axis ? at(v, q) : at(q, v)] = 0;
      ops.push(op(o, type, axis, a, b, s, e + 1)); return true; }
    for (const axis of o.axis === 'v' ? [1] : o.axis === 'h' ? [0] : [0, 1]) for (let d = -1.6 * FT; d <= 1.6 * FT; d++) { const c = axis ? cz(o.y) : cx(o.x), u = Math.round((axis ? cx(o.x) : cz(o.y)) + d), g = (q) => axis ? W(u, q) : W(q, u);
      let a = Math.round(c), b = a; if (g(a)) { let s = 0; while (s < 1.2 * FT && g(a + s) && g(a - s)) s++; if (s >= 1.2 * FT) continue; a = b = g(a + s) ? a - s : a + s; }
      while (!g(a - 1) && b - a < max) a--; while (!g(b) && b - a < max) b++; if (b - a >= max || b - a < 1.2 * FT) continue;
      const sc = Math.abs(d) / FT + Math.abs((a + b) / 2 - c) / FT * .5 + (o.len ? Math.abs((b - a) * CELL - o.len) * .3 : 0); if (!best || sc < best.sc - 1e-6) best = { sc, axis, u, a, b }; }
    if (!best) return false; const { axis, u, a, b } = best;
    /* as thick as the wall it stands in */
    const thick = (q) => { let s = u, e = u; const g = (v) => axis ? W(v, q) : W(q, v); if (!g(u)) return null; while (g(s - 1) && u - s < 10) s--; while (g(e + 1) && e - u < 10) e++; return [s, e + 1]; };
    const t = [thick(a - 1), thick(b)].filter((v) => v && v[1] - v[0] < 13).sort((p, q) => p[1] - p[0] - q[1] + q[0])[0] || [u - 1, u + 2];
    ops.push(op(o, type, axis, a, b, t[0], t[1])); return true; };
  const missed = [];
  for (const o of read.openings || []) if (!place(o, o.type)) missed.push(o);

  /* what is left open on a solid wall's line: closed where nothing lies beyond it, or where the drawing has a line across */
  for (const r of R) for (const [e, axis, sg] of EDGES) { if (!has(r, e) || isOut(r.type)) continue; const [a, b] = axis ? [r.b[1], r.b[3]] : [r.b[0], r.b[2]], u = Math.round(r.b[e]) + (sg > 0 ? 1 : -2);
    const free = (q) => !ops.some((o) => (o.axis === 'z') === !!axis && q >= o.a - 1 && q <= o.b && u >= o.t0 - 12 && u <= o.t1 + 12);
    for (const [p, q] of spans(r, axis, u, sg, a, b, (n) => !n || !(OPEN.has(n.type) && OPEN.has(r.type)))) { let s = null;
      for (let c = p; c <= q; c++) { let g = c < q && free(c); if (g) for (let d = -4; d <= 4 && g; d++) if (W(axis ? u + d : c, axis ? c : u + d)) g = false;
        if (g && s === null) s = c; if (!g && s !== null) { const n = neighbour(r, axis, u, sg, (s + c) / 2 | 0); let l = 0; for (let d = -3; d <= 3; d++) l = Math.max(l, cover(axis, u + d, s, c, line)); const lone = !n && ![20, 34, 48].some((f) => { const o = neighbour(r, axis, u, sg, (s + c) >> 1, f); return o && !isOut(o.type); }); if (lone || l > .45) fill(axis, u, s, c, free); s = null; } } } }

  for (const o of missed.splice(0)) if (!place(o, o.type)) missed.push(o);
  if (read.debug) read.debug(R, snap);

  return finish({ nx, nz, ppf, origin: [X0, Y0], px, wall, line, ops, rooms: R, missed });
}

/* the rest follows from walls and openings, so a correction by hand runs only this */
export function finish(m) {
  const { nx, nz, wall, ops, rooms } = m, N = nx * nz, at = (i, j) => j * nx + i;
  const shut = Uint8Array.from(wall); for (const o of ops) if (o.type !== 'open') for (let q = o.a; q < o.b; q++) for (let t = o.t0; t < o.t1; t++) { const i = o.axis === 'z' ? t : q, j = o.axis === 'z' ? q : t; if (i >= 0 && j >= 0 && i < nx && j < nz) shut[at(i, j)] = 3; }
  /* each free cell belongs to the room whose box holds it most deeply; cells just outside a box follow their neighbours */
  const id = new Int16Array(N).fill(-1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (shut[at(i, j)]) continue; let b = 1e9, w = -1; rooms.forEach((r, n) => { const d = Math.min(i + .5 - r.b[0], r.b[2] - i - .5, j + .5 - r.b[1], r.b[3] - j - .5), s = (r.b[2] - r.b[0]) * (r.b[3] - r.b[1]); if (d > -.6 && s < b) { b = s; w = n; } }); id[at(i, j)] = w; }
  const outside = new Uint8Array(N), st = [0]; outside[0] = 1; while (st.length) { const q = st.pop(), i = q % nx, j = (q / nx) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + u, J = j + v; if (I >= 0 && J >= 0 && I < nx && J < nz && !outside[at(I, J)] && !shut[at(I, J)] && (id[at(I, J)] < 0 || isOut(rooms[id[at(I, J)]].type))) { outside[at(I, J)] = 1; st.push(at(I, J)); } } }
  /* a balcony reaches the wall it serves */
  for (let step = 0; step < 9; step++) { const add = []; for (let q = 0; q < N; q++) { if (id[q] < 0 || !isOut(rooms[id[q]].type)) continue; const i = q % nx, j = (q / nx) | 0, b = rooms[id[q]].b; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + u, J = j + v; if (I < 0 || J < 0 || I >= nx || J >= nz) continue; const p = at(I, J); if (id[p] >= 0 || shut[p]) continue; let near = false; for (let d = 1; d < 10 && !near; d++) { const x = I + u * d, z = J + v * d; if (x >= 0 && z >= 0 && x < nx && z < nz && shut[at(x, z)]) near = true; } if (near && (u ? J > b[1] && J < b[3] : I > b[0] && I < b[2])) add.push([p, id[q]]); } } for (const [p, r] of add) id[p] = r; }
  let front = []; for (let q = 0; q < N; q++) if (id[q] >= 0 && !isOut(rooms[id[q]].type)) front.push(q);
  for (let step = 0; step < 400 && front.length; step++) { const nf = []; for (const q of front) { const i = q % nx, j = (q / nx) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + u, J = j + v; if (I < 1 || J < 1 || I >= nx - 1 || J >= nz - 1) continue; const p = at(I, J); if (id[p] < 0 && !shut[p] && !outside[p]) { id[p] = id[q]; nf.push(p); } } } front = nf; }
  /* an open doorway still parts two rooms' light only by distance: a zone is what one can walk through without a door */
  const zone = new Int16Array(N).fill(-1); let nzn = 0;
  for (let s = 0; s < N; s++) { if (id[s] < 0 || zone[s] >= 0) continue; const out = isOut(rooms[id[s]].type), st = [s]; zone[s] = nzn; while (st.length) { const q = st.pop(), i = q % nx, j = (q / nx) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + u, J = j + v; if (I < 0 || J < 0 || I >= nx || J >= nz) continue; const p = at(I, J); if (id[p] >= 0 && zone[p] < 0 && !shut[p] && isOut(rooms[id[p]].type) === out) { zone[p] = nzn; st.push(p); } } } nzn++; }
  rooms.forEach((r, n) => { let c = 0; const z = {}; for (let q = 0; q < N; q++) if (id[q] === n) { c++; z[zone[q]] = (z[zone[q]] || 0) + 1; } r.cells = c; r.zone = +(Object.entries(z).sort((a, b) => b[1] - a[1])[0] || [-1])[0]; });
  return Object.assign(m, { shut, id, zone, zones: nzn });
}
/* a grid's cells of one value, as few rectangles as a greedy sweep finds */
export function rects(nx, nz, test) {
  const used = new Uint8Array(nx * nz), out = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (used[j * nx + i] || !test(j * nx + i)) continue; let e = i; while (e < nx && !used[j * nx + e] && test(j * nx + e)) e++; let f = j + 1; for (; f < nz; f++) { let ok = true; for (let q = i; q < e; q++) if (used[f * nx + q] || !test(f * nx + q)) { ok = false; break; } if (!ok) break; }
    /* the taller of the two sweeps wins, so a long wall is one piece */
    let g = j; while (g < nz && !used[g * nx + i] && test(g * nx + i)) g++; let e2 = i + 1; for (; e2 < nx; e2++) { let ok = true; for (let q = j; q < g; q++) if (used[q * nx + e2] || !test(q * nx + e2)) { ok = false; break; } if (!ok) break; }
    if ((g - j) * (e2 - i) > (e - i) * (f - j)) { e = e2; f = g; }
    for (let b = j; b < f; b++) for (let a = i; a < e; a++) used[b * nx + a] = 1; out.push([i, j, e, f]); }
  return out;
}
