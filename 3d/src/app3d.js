/* What the Quotes app loads when it needs 3D: reading a plan, keeping it, correcting it, and showing it */
import { makeHome } from './home3d.js'; import * as B from './bridge.js'; import { finish, rects, CELL } from './read.js'; import { KINDS, SIZE } from './furniture.js';
export { makeHome, KINDS, SIZE, CELL }; export const { EDIT, layoutOf, devicesOf, isOut, roomAt, settle } = B;

/* the plan picture as greys. Where the drawing cannot be trusted, a blank sheet: every wall then comes from the rooms' boxes */
export async function greyOf(blob) { const im = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114; return { g, w: im.width, h: im.height }; }

/* read: { levels: [[x0, y0, x1, y1]], openings: [{ type, axis, x, y, len, main }], furniture: [[type, x0, y0, x1, y1, face]] }, all in fractions of the picture */
export function floorsOf(grey, rooms, read, blank) { const { w, h } = grey, g = blank ? new Uint8Array(w * h).fill(255) : grey.g;
  const px = { levels: (read.levels && read.levels.length > 1 ? read.levels : [[0, 0, 1, 1]]).map(([a, b, c, d], n) => [n, a * w, c * w + 1, b * h, d * h + 1]),
    openings: read.openings.map((o) => ({ type: o.type, axis: o.axis, x: o.x, y: o.y, main: o.main || undefined, lenPx: o.len * (o.axis === 'v' ? h : w) })), furniture: read.furniture.map(([t, a, b, c, d, f]) => [t, a * w, b * h, c * w, d * h, f]) };
  return B.modelsOf(g, { plans: [{ w, h }], rooms }, px); }

const R2 = (v) => Math.round(v * 100) / 100;
export function pack(m) { const wall = (k) => rects(m.nx, m.nz, (q) => m.wall[q] === k).map((r) => r.join(' ')).join(',');
  return JSON.stringify({ n: [m.nx, m.nz, m.ppf, m.px, R2(m.origin[0]), R2(m.origin[1])], w: wall(1), t: wall(2), o: m.ops.map((o) => [o.type, o.axis, o.a, o.b, o.t0, o.t1, o.main ? 1 : 0]), r: m.rooms.map((r) => [r.id, ...r.b.map(R2), r.snapped || 0]), f: m.furniture.map((f) => [f.kind, ...f.box.map(R2), f.face, f.assumed ? 1 : 0]), x: Array.isArray(m.missed) ? m.missed.length : +m.missed || 0 }); }
export function unpack(s, roomOf) { const j = JSON.parse(s), [nx, nz, ppf, px, ox, oz] = j.n, wall = new Uint8Array(nx * nz); for (const [k, t] of [[1, j.w], [2, j.t]]) if (t) for (const r of t.split(',')) { const [a, b, c, d] = r.split(' ').map(Number); for (let z = b; z < d; z++) wall.fill(k, z * nx + a, z * nx + c); }
  const m = finish({ nx, nz, ppf, px, origin: [ox, oz], wall, line: new Uint8Array(0), ops: j.o.map(([type, axis, a, b, t0, t1, main]) => ({ type, axis, a, b, t0, t1, ...(main ? { main: true } : {}) })), rooms: j.r.map(([id, a, b, c, d, snapped]) => { const r = roomOf(id) || {}; return { id, name: r.name || 'Space', type: r.type || 'Store', b: [a, b, c, d], snapped }; }), missed: j.x });
  m.crop = { x: ox, y: oz, w: nx * px, h: nz * px }; m.furniture = j.f.map(([kind, a, b, c, d, face, assumed]) => ({ kind, box: [a, b, c, d], face, ...(assumed ? { assumed: true } : {}), room: B.roomAt(m, (a + c) / 2, (b + d) / 2) })); return kitchens(m); }
/* the longest run of counter carries the hob, the next one the sink */
export function kitchens(m) { m.rooms.forEach((r, n) => { const c = m.furniture.filter((f) => f.kind === 'counter' && f.room === n), L = (f) => Math.max(f.box[2] - f.box[0], f.box[3] - f.box[1]); c.forEach((f) => { delete f.hob; delete f.sink; }); c.sort((a, b) => L(b) - L(a)); if (c[0]) { c[0].hob = 1; (c[1] || c[0]).sink = 1; } }); return m; }
