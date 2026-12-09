/**
 * Export stromu uzlů do glTF 2.0 binárního souboru (GLB) – přenosný model tramvaje.
 *
 * Model používá osy x vpřed, y nahoru, z doleva (levotočivé); glTF je pravotočivý, proto se z
 * zrcadlí (z_gltf = −z, tj. +Z = pravý bok) a obrátí se pořadí vrcholů. Každý uzel nese svou
 * lokální matici (jména uzlů = jména z modelu: TramRoot, Body, Wheel_FL, Door_Left_Front_A …).
 * Materiály: pbrMetallicRoughness (základní barva, kovovost) + emissiveFactor; sklo s alfa BLEND.
 */
import type { Material, Node3 } from './mesh';

export function toGLB(root: Node3, mats: Material[]): Uint8Array {
  const bin: number[][] = []; let binLen = 0;
  const bufferViews: object[] = [], accessors: object[] = [], meshes: object[] = [], nodes: object[] = [];
  const pushBuf = (arr: Float32Array | Uint32Array, target: number) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (binLen % 4)) % 4;
    if (pad) { bin.push(new Array(pad).fill(0)); binLen += pad; }
    bufferViews.push({ buffer: 0, byteOffset: binLen, byteLength: bytes.length, target });
    bin.push(Array.from(bytes)); binLen += bytes.length; return bufferViews.length - 1;
  };
  const S = (m: Float64Array) => [ // S·M·S, S = diag(1,1,−1), sloupcově 4×4
    m[0], m[4], -m[8], 0, m[1], m[5], -m[9], 0, -m[2], -m[6], m[10], 0, m[3], m[7], -m[11], 1,
  ];
  const visit = (n: Node3): number => {
    const idx = nodes.length; const nd: Record<string, unknown> = { name: n.name, matrix: S(n.T) }; nodes.push(nd);
    if (n.mesh && n.mesh.tri.length) {
      const m = n.mesh, nv = m.pos.length / 3;
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3);
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < nv; i++) {
        pos[i * 3] = m.pos[i * 3]; pos[i * 3 + 1] = m.pos[i * 3 + 1]; pos[i * 3 + 2] = -m.pos[i * 3 + 2];
        nrm[i * 3] = m.nrm[i * 3]; nrm[i * 3 + 1] = m.nrm[i * 3 + 1]; nrm[i * 3 + 2] = -m.nrm[i * 3 + 2];
        for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i * 3 + k]); mx[k] = Math.max(mx[k], pos[i * 3 + k]); }
      }
      const pv = pushBuf(pos, 34962), nvw = pushBuf(nrm, 34962);
      accessors.push({ bufferView: pv, componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx }); const pa = accessors.length - 1;
      accessors.push({ bufferView: nvw, componentType: 5126, count: nv, type: 'VEC3' }); const na = accessors.length - 1;
      const byMat = new Map<number, number[]>();
      for (let t = 0; t < m.tri.length; t += 3) { const k = m.mat[t / 3]; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k)!.push(m.tri[t], m.tri[t + 2], m.tri[t + 1]); }
      const prims = [...byMat.entries()].map(([k, ix]) => {
        const iv = pushBuf(new Uint32Array(ix), 34963); accessors.push({ bufferView: iv, componentType: 5125, count: ix.length, type: 'SCALAR' });
        return { attributes: { POSITION: pa, NORMAL: na }, indices: accessors.length - 1, material: k };
      });
      meshes.push({ name: n.name, primitives: prims }); nd.mesh = meshes.length - 1;
    }
    const ch = n.children.map(visit); if (ch.length) nd.children = ch;
    return idx;
  };
  visit(root);
  const materials = mats.map((m) => ({
    name: m.name, doubleSided: true,
    pbrMetallicRoughness: { baseColorFactor: [...m.color, m.alpha ?? 1], metallicFactor: m.metal ?? 0, roughnessFactor: 1 - 0.6 * (m.spec ?? 0) },
    ...(m.emit ? { emissiveFactor: (m.emitColor ?? m.color).map((c) => c * (m.emit ?? 0)) } : {}),
    ...((m.alpha ?? 1) < 1 ? { alphaMode: 'BLEND' } : {}),
  }));
  const json = {
    asset: { version: '2.0', generator: 'zimni-scena r3d (procedurální tramvaj)' },
    scene: 0, scenes: [{ name: 'Tramvaj', nodes: [0] }], nodes, meshes, materials, accessors, bufferViews, buffers: [{ byteLength: binLen }],
  };
  const jb = new TextEncoder().encode(JSON.stringify(json)), jp = (4 - (jb.length % 4)) % 4, bp = (4 - (binLen % 4)) % 4;
  const total = 12 + 8 + jb.length + jp + 8 + binLen + bp, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jb.length + jp, true); dv.setUint32(16, 0x4e4f534a, true); out.set(jb, 20); for (let i = 0; i < jp; i++) out[20 + jb.length + i] = 0x20;
  let o = 20 + jb.length + jp; dv.setUint32(o, binLen + bp, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
  for (const c of bin) { out.set(c, o); o += c.length; }
  return out;
}
