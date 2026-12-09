/**
 * Jednoduché 3D sítě pro procedurální modely (tramvaj Vánočního města).
 *
 * Souřadnice modelu v metrech: x vpřed (podél vozu), y nahoru, z doleva. Uzly tvoří strom
 * s lokální afinní transformací (3×4, řádkově); dynamické uzly (dveře, kola, lyra) mění transformaci
 * za běhu. Síť: pole vrcholů (pozice + normála), trojúhelníky a index materiálu na trojúhelník.
 * Bez závislostí – stejný kód běží v Node (export, testy) i v prohlížeči / workeru.
 */
export type V3 = [number, number, number];
/** Afinní transformace 3×4 (řádky [m00 m01 m02 tx], …) */
export type M34 = Float64Array;

export interface Material {
  name: string;
  /** základní barva sRGB 0–1 */ color: V3;
  /** vlastní svit 0–1 (okna interiéru, světla) */ emit?: number;
  /** barva svitu (výchozí = color) */ emitColor?: V3;
  /** průhlednost (sklo) 0–1; 1 = neprůhledné */ alpha?: number;
  /** odlesk (kov, lak) 0–1 */ spec?: number;
  metal?: number;
}

export interface Mesh { pos: number[]; nrm: number[]; tri: number[]; mat: number[] }
export interface Node3 {
  name: string; T: M34; mesh?: Mesh; children: Node3[];
  /** jen pro prohlížeč: nezahrnout do vzdálené úrovně detailu (LOD) */ lodNear?: boolean;
}

export const ident = (): M34 => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
export function mul(a: M34, b: M34): M34 {
  const r = new Float64Array(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j];
    r[i * 4 + 3] = a[i * 4] * b[3] + a[i * 4 + 1] * b[7] + a[i * 4 + 2] * b[11] + a[i * 4 + 3];
  }
  return r;
}
export const translate = (x: number, y: number, z: number): M34 => new Float64Array([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]);
export function rotY(a: number): M34 { const c = Math.cos(a), s = Math.sin(a); return new Float64Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }
export function rotZ(a: number): M34 { const c = Math.cos(a), s = Math.sin(a); return new Float64Array([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }
export function rotX(a: number): M34 { const c = Math.cos(a), s = Math.sin(a); return new Float64Array([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); }
export const apply = (m: M34, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3], m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7], m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11]];
export const applyDir = (m: M34, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Stavitel sítě: vrcholy s normálou, trojúhelníky s materiálem. */
export class MB {
  m: Mesh = { pos: [], nrm: [], tri: [], mat: [] };
  cur = 0;
  T: M34 = ident();
  use(mat: number) { this.cur = mat; return this; }
  vert(p: V3, n: V3): number {
    const q = apply(this.T, p), r = norm(applyDir(this.T, n));
    this.m.pos.push(q[0], q[1], q[2]); this.m.nrm.push(r[0], r[1], r[2]); return this.m.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.m.tri.push(a, b, c); this.m.mat.push(this.cur); }
  /** plochý čtyřúhelník (a b c d proti směru hodinových ručiček při pohledu zvenku) */
  quad(a: V3, b: V3, c: V3, d: V3) {
    const n = norm(cross(sub(b, a), sub(d, a)));
    const i = this.vert(a, n), j = this.vert(b, n), k = this.vert(c, n), l = this.vert(d, n);
    this.tri(i, j, k); this.tri(i, k, l);
  }
  triF(a: V3, b: V3, c: V3) { const n = norm(cross(sub(b, a), sub(c, a))); this.tri(this.vert(a, n), this.vert(b, n), this.vert(c, n)); }
  /** kvádr [x0,x1]×[y0,y1]×[z0,z1]; `skip` vynechá stěny (např. 'b' spodní) */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skip = '') {
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (!skip.includes('f')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!skip.includes('r')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!skip.includes('l')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (!skip.includes('s')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  }
  /** válec podél osy (a → b), poloměr r, n segmentů; zaoblené normály, víčka volitelně */
  cyl(a: V3, b: V3, r: number, n = 12, caps = true, r2 = r) {
    const ax = norm(sub(b, a)), up: V3 = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm(cross(ax, up)), v = cross(u, ax);
    const ring = (c: V3, rr: number, k: number): { p: V3; n: V3 } => {
      const t = (k / n) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
      const d: V3 = [u[0] * cs + v[0] * sn, u[1] * cs + v[1] * sn, u[2] * cs + v[2] * sn];
      return { p: [c[0] + d[0] * rr, c[1] + d[1] * rr, c[2] + d[2] * rr], n: d };
    };
    const A: number[] = [], B: number[] = [];
    for (let k = 0; k <= n; k++) { const p = ring(a, r, k), q = ring(b, r2, k); A.push(this.vert(p.p, p.n)); B.push(this.vert(q.p, q.n)); }
    for (let k = 0; k < n; k++) { this.tri(A[k], A[k + 1], B[k + 1]); this.tri(A[k], B[k + 1], B[k]); }
    if (caps) {
      const na: V3 = [-ax[0], -ax[1], -ax[2]], ca = this.vert(a, na), cb = this.vert(b, ax);
      const ra: number[] = [], rb: number[] = [];
      for (let k = 0; k <= n; k++) { ra.push(this.vert(ring(a, r, k).p, na)); rb.push(this.vert(ring(b, r2, k).p, ax)); }
      for (let k = 0; k < n; k++) { this.tri(ca, ra[k + 1], ra[k]); this.tri(cb, rb[k], rb[k + 1]); }
    }
  }
  /** rotační plocha kolem osy y: profil [r, y] zdola nahoru */
  lathe(prof: [number, number][], n = 16, c: V3 = [0, 0, 0]) {
    const rings: number[][] = [];
    for (let i = 0; i < prof.length; i++) {
      const [r, y] = prof[i], [r0, y0] = prof[Math.max(0, i - 1)], [r1, y1] = prof[Math.min(prof.length - 1, i + 1)];
      const dr = r1 - r0, dy = y1 - y0, row: number[] = [];
      for (let k = 0; k <= n; k++) {
        const t = (k / n) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
        row.push(this.vert([c[0] + r * cs, c[1] + y, c[2] + r * sn], norm([dy * cs, -dr, dy * sn])));
      }
      rings.push(row);
    }
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const a = rings[i], b = rings[i + 1]; this.tri(a[k], b[k + 1], a[k + 1]); this.tri(a[k], b[k], b[k + 1]); }
  }
  /** svislý pás podél lomené čáry v půdorysu (x, z) od y0 do y1; normály ven (doprava od směru) */
  wall(line: [number, number][], y0: number, y1: number, smooth = true) {
    const N = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [dz / l, -dx / l] as [number, number];
    });
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      if (smooth) {
        const na: V3 = [N[i][0], 0, N[i][1]], nb: V3 = [N[i + 1][0], 0, N[i + 1][1]];
        const a0 = this.vert([ax, y0, az], na), b0 = this.vert([bx, y0, bz], nb), b1 = this.vert([bx, y1, bz], nb), a1 = this.vert([ax, y1, az], na);
        this.tri(a0, b0, b1); this.tri(a0, b1, a1);
      } else this.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]);
    }
  }
  /** vodorovná plocha uzavřeného konvexního obrysu (vějíř ze středu); up = normála nahoru */
  cap(line: [number, number][], y: number, up = true) {
    let cx = 0, cz = 0; for (const [x, z] of line) { cx += x; cz += z; } cx /= line.length; cz /= line.length;
    const n: V3 = [0, up ? 1 : -1, 0], c = this.vert([cx, y, cz], n), r = line.map(([x, z]) => this.vert([x, y, z], n));
    for (let i = 0; i < r.length; i++) { const j = (i + 1) % r.length; if (up) this.tri(c, r[j], r[i]); else this.tri(c, r[i], r[j]); }
  }
  /** přidat jinou síť (už v souřadnicích tohoto stavitele) */
  merge(o: Mesh, matMap?: (m: number) => number) {
    const base = this.m.pos.length / 3;
    for (let i = 0; i < o.pos.length; i += 3) this.vert([o.pos[i], o.pos[i + 1], o.pos[i + 2]], [o.nrm[i], o.nrm[i + 1], o.nrm[i + 2]]);
    for (let i = 0; i < o.tri.length; i += 3) { this.m.tri.push(o.tri[i] + base, o.tri[i + 1] + base, o.tri[i + 2] + base); this.m.mat.push(matMap ? matMap(o.mat[i / 3]) : o.mat[i / 3]); }
  }
  /** dočasně stavět v transformaci */
  with(T: M34, fn: () => void) { const old = this.T; this.T = mul(old, T); fn(); this.T = old; }
}

export const node = (name: string, T: M34 = ident(), mesh?: Mesh, children: Node3[] = []): Node3 => ({ name, T, mesh, children });
export function triCount(n: Node3, lodFar = false): number {
  if (lodFar && n.lodNear) return 0;
  return (n.mesh ? n.mesh.tri.length / 3 : 0) + n.children.reduce((s, c) => s + triCount(c, lodFar), 0);
}
export function findNode(n: Node3, name: string): Node3 | undefined {
  if (n.name === name) return n;
  for (const c of n.children) { const f = findNode(c, name); if (f) return f; }
  return undefined;
}
