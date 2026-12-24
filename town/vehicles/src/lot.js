// The core bakes six simple parked cars into the lot (game/web/core/shop.js outside(): car(-9.3, -14.4) ... with
// colliders -> 0.95 x 2.25 m boxes). This module's real cars replace them, so at start-up the baked ones are taken out
// WITHOUT editing game/: their triangles are collapsed to a point (same vertex count -> lightmaps / buffers unchanged),
// their colliders removed (nav grid rebuilt), and the same triangles made degenerate in combat's bullet BVH.
// INTEGRATION.md offers the equivalent one-line core patch as the cleaner option; this runtime path is idempotent.
export const BAKED = [-9.3, -6.6, -1.2, 4.2, 6.9, 9.6].map((x) => ({ x, z: -14.45 }));
const inFoot = (x, y, z) => y > -0.12 && y < 1.75 && z > -16.8 && z < -12.1 && BAKED.some((c) => Math.abs(x - c.x) < 1.02);

export function removeBakedCars(G) {
  let verts = 0; const v = new G.THREE.Vector3();
  G.scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.name.startsWith('vehicles:') || !o.geometry?.attributes?.position) return;
    for (let p = o; p; p = p.parent) if (p.name?.startsWith?.('vehicles:') || p.name?.startsWith?.('npc:') || p.name?.startsWith?.('combat:') || p.name?.startsWith?.('events:') || p.name?.startsWith?.('emergency:')) return;
    const P = o.geometry.attributes.position; o.updateWorldMatrix(true, false); const bs = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere);
    if (!bs) return; let hit = 0; let anchor = -1;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (inFoot(v.x, v.y, v.z)) { if (anchor < 0) anchor = i; hit++; P.setXYZ(i, P.getX(anchor), P.getY(anchor), P.getZ(anchor)); } }
    if (hit) { P.needsUpdate = true; verts += hit; }
  });
  // colliders: the six 1.9 x 4.5 m boxes
  const W = G.world; const before = W.colliders.length;
  W.colliders = W.colliders.filter((c) => !(Math.abs(c[1] + 16.7) < 0.05 && Math.abs(c[3] + 12.2) < 0.05 && BAKED.some((b) => Math.abs((c[0] + c[2]) / 2 - b.x) < 0.05)));
  if (W.colliders.length !== before) { try { W.buildNav(); } catch (e) { console.warn('[vehicles] nav rebuild', e); } }
  // combat's bullet BVH copied those triangles at its init: make them degenerate there too
  const C = G.modules.combat?.api?.combat; const T = C?.bvh?.T; let tris = 0;
  if (T) for (let i = 0; i < T.length; i += 9) { if (inFoot(T[i], T[i + 1], T[i + 2]) && inFoot(T[i + 3], T[i + 4], T[i + 5]) && inFoot(T[i + 6], T[i + 7], T[i + 8])) { for (let k = 3; k < 9; k++) T[i + k] = T[i + (k % 3)]; tris++; } }
  console.info(`[vehicles] baked lot cars removed: ${verts} vertices collapsed, ${before - W.colliders.length} colliders, ${tris} bullet triangles`);
  return { verts, colliders: before - W.colliders.length, tris };
}
