import * as THREE from 'three';
import { PI, lampMat } from './kit.js';
export function poche(pos) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  m.userData.poche = m.userData.noAO = true; m.visible = false;
  return m;
}
export function pleats(b, u0, u1, at, y0, y1, m, { axis = 'x', depth = .05, n = 7, hem = .02 } = {}) {
  const cols = Math.ceil(n * 10), pos = [], idx = [], w = u1 - u0;
  for (let j = 0; j <= 1; j++) for (let i = 0; i <= cols; i++) {
    const t = i / cols, u = u0 + t * w, o = Math.sin(t * n * 2 * PI) * depth / 2 + (j ? 0 : Math.sin(t * n * 4 * PI + 1) * hem);
    const y = j ? y1 : y0;
    if (axis === 'x') pos.push(u, y, at + o); else pos.push(at + o, y, u);
  }
  for (let i = 0; i < cols; i++) { const a = i, b2 = i + 1, c = i + cols + 1, d = i + cols + 2; idx.push(a, b2, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.custom(g.toNonIndexed(), m);
}
export function rug(B, x0, z0, x1, z1, y) {
  B.piece((b) => { b.box(x0, y, z0, x1, y + .014, z1, 'rug', .01); b.box(x0 + .03, y + .014, z0 + .03, x1 - .03, y + .0145, z0 + .05, 'linen_oat'); });
}
export function floorLamp(B, x, z, y, group) {
  const shade = lampMat('shade', group);
  B.piece((b) => { b.cyl(x, y, z, .14, .02, 'ink', 32); b.cyl(x, y + .02, z, .011, 1.3, 'ink', 12); b.cyl(x, y + 1.285, z, .19, .3, shade, 40, .17); });
}
export function tableLamp(B, x, y, z, group, s = 1) {
  const shade = lampMat('shade', group);
  B.piece((b) => { b.cyl(x, y, z, .07 * s, .05 * s, 'ceramic', 24); b.cyl(x, y + .05 * s, z, .055 * s, .24 * s, 'ceramic', 24, .03 * s); b.cyl(x, y + .27 * s, z, .17 * s, .2 * s, shade, 40, .13 * s); });
}
