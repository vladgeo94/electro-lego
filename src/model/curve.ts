/** Geometria firelor îndoite liber: curbe netede, raze de îndoire, distanțe. */

export interface Pt {
  x: number;
  y: number;
}

const sub = (a: Pt, b: Pt) => ({ x: a.x - b.x, y: a.y - b.y });
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Firul ca un cablu real: drept între punctele de îndoire, iar la fiecare îndoire un arc de cerc
 * cu raza `want` (sau cât încape între puncte). Întoarce polilinia fină și locurile unde raza
 * a ieșit mai mică decât `minR`.
 */
export function filletPath(pts: Pt[], want: number, minR: number): { points: Pt[]; tight: Pt[] } {
  const p = pts.filter((q, i) => i === 0 || dist(q, pts[i - 1]) > 1e-6);
  const out: Pt[] = [p[0]];
  const tight: Pt[] = [];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const la = dist(a, b);
    const lc = dist(b, c);
    const u1 = { x: (a.x - b.x) / la, y: (a.y - b.y) / la };
    const u2 = { x: (c.x - b.x) / lc, y: (c.y - b.y) / lc };
    const cos = Math.max(-1, Math.min(1, u1.x * u2.x + u1.y * u2.y));
    const theta = Math.acos(cos); // unghiul dintre cele două brațe (π = în linie dreaptă)
    if (theta > Math.PI - 1e-3) {
      out.push(b);
      continue;
    }
    const tanHalf = Math.tan(theta / 2);
    // cât din fiecare braț poate folosi arcul: tot capătul liber, sau jumătate dacă urmează altă îndoire
    const avail = Math.min(la / (i - 1 === 0 ? 1 : 2), lc / (i + 1 === p.length - 1 ? 1 : 2));
    const r = Math.min(want, avail * tanHalf);
    if (r < minR * 0.95) tight.push(b);
    const t = r / tanHalf;
    const p1 = { x: b.x + u1.x * t, y: b.y + u1.y * t };
    const p2 = { x: b.x + u2.x * t, y: b.y + u2.y * t };
    const bis = { x: u1.x + u2.x, y: u1.y + u2.y };
    const lb = Math.hypot(bis.x, bis.y) || 1;
    const cd = r / Math.sin(theta / 2);
    const ctr = { x: b.x + (bis.x / lb) * cd, y: b.y + (bis.y / lb) * cd };
    const a1 = Math.atan2(p1.y - ctr.y, p1.x - ctr.x);
    const a2 = Math.atan2(p2.y - ctr.y, p2.x - ctr.x);
    let da = a2 - a1;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    const steps = Math.max(2, Math.ceil((Math.abs(da) * r) / 3));
    for (let k = 0; k <= steps; k++) {
      const ang = a1 + (da * k) / steps;
      out.push({ x: ctr.x + Math.cos(ang) * r, y: ctr.y + Math.sin(ang) * r });
    }
  }
  out.push(p[p.length - 1]);
  return { points: out, tight };
}

/** Cel mai apropiat punct de pe o polilinie. */
export function nearestOnPolyline(pts: Pt[], p: Pt): { q: Pt; d: number; seg: number } {
  let best = { q: pts[0], d: dist(pts[0], p), seg: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const ab = sub(b, a);
    const l2 = ab.x * ab.x + ab.y * ab.y;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / l2)) : 0;
    const q = { x: a.x + ab.x * t, y: a.y + ab.y * t };
    const d = dist(q, p);
    if (d < best.d) best = { q, d, seg: i };
  }
  return best;
}

/** Lungimea unei polilinii. */
export const polyLength = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);
