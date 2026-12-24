// Builder: collects every still part (geometry + material + colour + transform), then merges all parts that share a
// material into ONE mesh. Part colour and a cheap baked contact-AO go into vertex colours; materials flagged with
// userData.wuv get world-space box-mapped UVs so scanned textures keep one texel density everywhere.
// (Same idea as bakeGroup in Wick-Dev/openworld/public/look.js, rewritten for a building interior.)
import * as THREE from 'three';

const _m = new THREE.Matrix4(); const _q = new THREE.Quaternion(); const _e = new THREE.Euler(); const _s = new THREE.Vector3(); const _p = new THREE.Vector3();
export const GEO = {};
function boxGeo() { return GEO.box ||= new THREE.BoxGeometry(1, 1, 1); }
function cylGeo(seg) { return (GEO['cyl' + seg] ||= new THREE.CylinderGeometry(0.5, 0.5, 1, seg)); }
// a rounded box (every edge softened) - catches highlights the way real sheet metal does
export function rboxGeo(w, h, d, r = 0.04, seg = 2) {
  const k = `rb${w},${h},${d},${r},${seg}`; if (GEO[k]) return GEO[k];
  r = Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002);
  const iw = w - 2 * r; const ih = h - 2 * r; const rc = Math.min(r * 0.8, iw / 2 - 0.0005, ih / 2 - 0.0005);
  const s = new THREE.Shape(); const x = -iw / 2; const y = -ih / 2;
  if (rc > 0.001) {
    s.moveTo(x + rc, y); s.lineTo(x + iw - rc, y); s.quadraticCurveTo(x + iw, y, x + iw, y + rc); s.lineTo(x + iw, y + ih - rc); s.quadraticCurveTo(x + iw, y + ih, x + iw - rc, y + ih);
    s.lineTo(x + rc, y + ih); s.quadraticCurveTo(x, y + ih, x, y + ih - rc); s.lineTo(x, y + rc); s.quadraticCurveTo(x, y, x + rc, y);
  } else { s.moveTo(x, y); s.lineTo(x + iw, y); s.lineTo(x + iw, y + ih); s.lineTo(x, y + ih); s.lineTo(x, y); }
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0001, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: seg, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * r) / 2); g.computeVertexNormals();
  return (GEO[k] = g);
}

export class Builder {
  static fakeAO = false; // B2: the baked lightmap replaces the old vertex-colour contact AO
  constructor(M) { this.M = M; this.parts = new Map(); this.colliders = []; this.footprints = []; }
  // add any geometry. o: {x,y,z, rx,ry,rz, sx,sy,sz, col, ao(bool, default true), matrix}
  geo(mat, g, o = {}) {
    const m = typeof mat === 'string' ? this.M[mat] : mat; if (!m) throw new Error('no material ' + mat);
    let M4;
    if (o.matrix) M4 = o.matrix.clone();
    else { _e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ'); _q.setFromEuler(_e); _p.set(o.x || 0, o.y || 0, o.z || 0); _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); M4 = new THREE.Matrix4().compose(_p, _q, _s); }
    if (o.parent) M4.premultiply(o.parent);
    let b = this.parts.get(m); if (!b) this.parts.set(m, (b = []));
    b.push({ g, M4, col: new THREE.Color(o.col ?? 0xffffff), ao: o.ao !== false });
    return M4;
  }
  // a box by size and CENTRE position
  box(mat, w, h, d, x, y, z, o = {}) { return this.geo(mat, o.r ? rboxGeo(w, h, d, o.r, o.seg ?? 2) : boxGeo(), o.r ? { ...o, x, y, z } : { ...o, x, y, z, sx: w, sy: h, sz: d }); }
  // a box by size, sitting ON y (bottom at y)
  boxOn(mat, w, h, d, x, y, z, o = {}) { return this.box(mat, w, h, d, x, y + h / 2, z, o); }
  cyl(mat, r, h, x, y, z, o = {}) { return this.geo(mat, cylGeo(o.seg || 16), { ...o, x, y, z, sx: r * 2 * (o.sxk ?? 1), sy: h, sz: r * 2 * (o.szk ?? 1) }); }
  collide(x0, z0, x1, z1) { this.colliders.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]); }
  foot(x0, z0, x1, z1, k = 1) { this.footprints.push([x0, z0, x1, z1, k]); }

  build(scene) {
    const out = [];
    const n3 = new THREE.Matrix3(); const v = new THREE.Vector3(); const nn = new THREE.Vector3();
    for (const [mat, list] of this.parts) {
      let count = 0; const geos = [];
      for (const p of list) { const g = p.g.index ? p.g.toNonIndexed() : p.g; geos.push(g); count += g.attributes.position.count; }
      const pos = new Float32Array(count * 3); const nor = new Float32Array(count * 3); const uv = new Float32Array(count * 2); const col = new Float32Array(count * 3);
      const wuv = mat.userData.wuv || 0; let o = 0;
      list.forEach((p, idx) => {
        const g = geos[idx]; const P = g.attributes.position; const N = g.attributes.normal; const U = g.attributes.uv; n3.getNormalMatrix(p.M4);
        for (let i = 0; i < P.count; i++, o++) {
          v.fromBufferAttribute(P, i).applyMatrix4(p.M4); nn.fromBufferAttribute(N, i).applyMatrix3(n3).normalize();
          pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z; nor[o * 3] = nn.x; nor[o * 3 + 1] = nn.y; nor[o * 3 + 2] = nn.z;
          if (wuv) { const ax = Math.abs(nn.x); const ay = Math.abs(nn.y); const az = Math.abs(nn.z);
            let a; let c; if (ay >= ax && ay >= az) { a = v.x; c = v.z; } else if (ax >= az) { a = v.z * Math.sign(nn.x || 1); c = v.y; } else { a = -v.x * Math.sign(nn.z || 1); c = v.y; }
            uv[o * 2] = a / wuv; uv[o * 2 + 1] = c / wuv;
          } else if (U) { uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i); }
          let k = 1;
          if (p.ao && Builder.fakeAO) { k = 0.5 + 0.5 * THREE.MathUtils.smoothstep(v.y, -0.02, 0.9); if (nn.y < -0.5) k *= 0.62; else if (nn.y > 0.5) k *= 1.0; }
          col[o * 3] = p.col.r * k; col[o * 3 + 1] = p.col.g * k; col[o * 3 + 2] = p.col.b * k;
        }
        if (g !== p.g) g.dispose();
      });
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); mg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      mg.computeBoundingSphere();
      const mesh = new THREE.Mesh(mg, mat); mesh.name = 'merged:' + mat.name;
      mesh.castShadow = !mat.userData.noShadow && !mat.transparent; mesh.receiveShadow = true;
      if (mat.transparent) mesh.renderOrder = 2;
      scene.add(mesh); out.push(mesh);
    }
    return out;
  }
}
