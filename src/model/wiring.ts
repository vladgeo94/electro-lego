import { FAMILY_BY_ID } from '../data/library';
import { CONDUCTORS, minBendRadiusMm, wireDiameterMm } from './conductors';
import { type Pt, filletPath, nearestOnPolyline, polyLength } from './curve';
import {
  DUCT,
  LANE,
  M,
  MM_PER_UNIT,
  SIDE,
  TERM_BOT_Y,
  TERM_TOP_Y,
  BODY_H,
  CAPTION_H,
  RAIL_H,
  TOP,
  boardSize,
  ductTop,
  railY,
  terminalX,
} from './layout';
import type { Project, ShapePoint, TerminalRef, Wire } from './project';

export type { Pt } from './curve';

export interface TerminalPos extends Pt {
  railIndex: number;
  /** Canalul de cablu în care iese firul din această bornă. */
  duct: number;
  /** Marginile aparatului, pe orizontală. */
  x0: number;
  x1: number;
}

/** Unde se află o bornă pe desen. */
export function terminalPos(p: Project, t: TerminalRef): TerminalPos | undefined {
  for (let ri = 0; ri < p.rails.length; ri++) {
    const d = p.rails[ri].devices.find((x) => x.id === t.deviceId);
    if (!d) continue;
    const f = FAMILY_BY_ID[d.family];
    const n = f.conductors(d.params, d.phase).length;
    if (t.index < 0 || t.index >= n) return;
    const [ty, by] = f.terminalRows ?? [TERM_TOP_Y, TERM_BOT_Y];
    const x0 = SIDE + d.x * M;
    return {
      x: x0 + terminalX(d.width * M, t.index, n),
      y: railY(ri) + TOP + (t.side === 'top' ? ty : by),
      railIndex: ri,
      duct: t.side === 'top' ? ri : ri + 1,
      x0,
      x1: x0 + d.width * M,
    };
  }
}

export type SegKind = 'a' | 's' | 'b';
/** Pe unde trece un fir (doar informativ). */
export type Via = 'duct' | 'behind' | 'mixed';

export interface Route {
  points: Pt[];
  /** Lungimea traseului desenat, în mm. */
  lengthMm: number;
  /** Segmentele care se pot muta de mână (traseu automat): `from` = indicele primului punct al segmentului. */
  segments: { kind: SegKind; from: number }[];
  /** Bucățile traseului, în față sau prin spatele aparatelor (desenate diferit). */
  parts: { points: Pt[]; behind: boolean }[];
  /** Pe unde trece firul, pe scurt. */
  via: Via;
  /** Marginea pe care trece firul (doar pentru firele dintre canale diferite). */
  side?: 'L' | 'R';
  /** Grosimea firului (diametrul exterior real), în unități de desen. */
  width: number;
  /** Raza minimă de îndoire, în unități de desen. */
  minRadius: number;
  /** Firul are formă liberă, îndoită de mână. */
  free?: boolean;
  /** Punctele de control ale formei libere. */
  ctrl?: Pt[];
  /** Locurile cu îndoire mai strânsă decât raza minimă. */
  tight: Pt[];
  /** Locurile în care firul stă peste alt fir. */
  overlap: Pt[];
  /** Canalul e plin: firul nu mai are loc lângă celelalte și stă peste ele în desen. */
  overflow?: boolean;
}

/** Grosimea desenată a unui fir și raza lui minimă de îndoire, în unități de desen. */
export const wireWidth = (section: string) => wireDiameterMm(section) / MM_PER_UNIT;
export const bendRadius = (section: string) => minBendRadiusMm(section) / MM_PER_UNIT;

/** Cât de departe de mijlocul canalului orizontal poate sta un fir tras de mână. */
export const DUCT_MAX_OFF = Math.floor((DUCT / 2 - 7) / LANE) * LANE;
/** Distanța minimă / maximă a unui fir față de marginea interioară a canalului lateral. */
export const SIDE_MIN_OFF = 8;
export const SIDE_MAX_OFF = SIDE_MIN_OFF + Math.floor((SIDE - 10 - SIDE_MIN_OFF) / LANE) * LANE;
/** Spațiul util din canalele de cablu (desenate cu 6 unități de margine). */
const DUCT_HALF = DUCT / 2 - 6;
const SIDE_IN = 6;
const SIDE_OUT = SIDE - 6;

export const snapLane = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v / LANE) * LANE));

/** Cât de departe de mijlocul șinei stau firele din spate așezate automat. */
export const BEHIND_MAX_OFF = 45;
/** Linia de mijloc a șinei DIN de pe rândul `ri`. */
export const railMid = (ri: number) => railY(ri) + TOP + BODY_H / 2;

/**
 * „Benzile” tabloului, de sus în jos: 2k = canalul de cablu k, 2i+1 = spatele rândului i.
 * Un segment orizontal tras de mână se ține minte ca bandă + decalaj față de mijlocul ei,
 * ca să rămână la locul lui și când se adaugă rânduri.
 */
export const isRailBand = (b: number) => b % 2 === 1;
export const bandMid = (b: number) => (isRailBand(b) ? railMid((b - 1) / 2) : ductTop(b / 2) + DUCT / 2);
const RAIL_MAX_OFF = Math.floor(((CAPTION_H + RAIL_H) / 2 - 6) / LANE) * LANE;
export const bandMaxOff = (b: number) => (isRailBand(b) ? RAIL_MAX_OFF : DUCT_MAX_OFF);
const bandBottom = (b: number) => (isRailBand(b) ? ductTop((b + 1) / 2) : ductTop(b / 2) + DUCT);
export const clampBand = (b: number, rails: number) => Math.max(0, Math.min(2 * rails, Math.round(b)));

/** Banda în care se află înălțimea `y`. */
export function bandAt(y: number, rails: number): number {
  for (let b = 0; b < 2 * rails; b++) if (y < bandBottom(b)) return b;
  return 2 * rails;
}

/** Unde ajunge un segment orizontal lăsat la înălțimea `y`. */
export function placeY(y: number, rails: number): { band: number; off: number } {
  const band = bandAt(y, rails);
  const max = bandMaxOff(band);
  return { band, off: snapLane(y - bandMid(band), -max, max) };
}

/** Un punct al unei forme libere, ținut minte față de bandă (rămâne la loc când se adaugă rânduri). */
export function toShapePoint(p: Pt, rails: number): ShapePoint {
  const band = bandAt(p.y, rails);
  return { x: Math.round((p.x - SIDE) * 10) / 10, band, off: Math.round((p.y - bandMid(band)) * 10) / 10 };
}
export const fromShapePoint = (s: ShapePoint, rails: number): Pt => ({ x: SIDE + s.x, y: bandMid(clampBand(s.band, rails)) + s.off });

/** Unde ajunge segmentul vertical lăsat la `x`: pe o margine, în canalul lateral (off > 0) sau prin spatele aparatelor (off ≤ 0). */
export function placeX(x: number, innerW: number): { side: 'L' | 'R'; off: number } {
  const side = x < SIDE + innerW / 2 ? 'L' : 'R';
  const raw = side === 'L' ? SIDE - x : x - (SIDE + innerW);
  return { side, off: raw >= SIDE_MIN_OFF / 2 ? snapLane(raw, SIDE_MIN_OFF, SIDE_MAX_OFF) : snapLane(raw, -innerW / 2, 0) };
}


interface PackItem {
  key: string;
  /** Intervalul ocupat de-a lungul canalului. */
  lo: number;
  hi: number;
  /** Grosimea firului. */
  w: number;
  /** Poziția aleasă de mână (decalaj). */
  fixed?: number;
}

/**
 * Așază firele paralele unul lângă altul, după grosimea lor reală, ca să nu se suprapună.
 * `order` = pozițiile de încercat, în ordinea preferinței, pentru un fir de grosime `w`.
 * Dacă nu mai e loc, firul se pune unde se suprapune cel mai puțin și se marchează.
 */
function packWires(items: PackItem[], order: (w: number) => number[], gap: number): Map<string, { off: number; overflow: boolean }> {
  const placed: { lo: number; hi: number; off: number; w: number }[] = [];
  const out = new Map<string, { off: number; overflow: boolean }>();
  const clashes = (it: PackItem, c: number) =>
    placed.filter((p) => it.lo < p.hi + gap && p.lo < it.hi + gap && Math.abs(c - p.off) < (it.w + p.w) / 2 + 0.4).length;
  for (const it of items) {
    if (it.fixed === undefined) continue;
    placed.push({ lo: it.lo, hi: it.hi, off: it.fixed, w: it.w });
    out.set(it.key, { off: it.fixed, overflow: false });
  }
  const auto = items.filter((i) => i.fixed === undefined).sort((a, b) => a.lo - b.lo || b.hi - a.hi || b.w - a.w);
  for (const it of auto) {
    const cands = order(it.w);
    let best = cands[0] ?? 0;
    let bestN = Infinity;
    for (const c of cands) {
      const n = clashes(it, c);
      if (n < bestN) [best, bestN] = [c, n];
      if (n === 0) break;
    }
    placed.push({ lo: it.lo, hi: it.hi, off: best, w: it.w });
    out.set(it.key, { off: best, overflow: bestN > 0 });
  }
  return out;
}

/** Pozițiile de încercat de la mijloc spre margini: 0, +1, -1, +2… până la `half`. */
const fromCenter = (half: number) => {
  const out = [0];
  for (let k = 1; k <= Math.floor(half); k++) out.push(k, -k);
  return out;
};

/** Zona din spatele aparatelor: între rândul de borne de sus și cel de jos. */
function behindZone(p: Pt, rails: number, innerW: number): boolean {
  if (p.x <= SIDE || p.x >= SIDE + innerW) return false;
  for (let i = 0; i < rails; i++) {
    const t = railY(i) + TOP;
    if (p.y > t + TERM_TOP_Y && p.y < t + TERM_BOT_Y) return true;
  }
  return false;
}
/** Fața aparatului între bornă și marginea pe unde iese firul: firul trece prin față, nu prin spate. */
function exitZone(p: Pt, T: TerminalPos): boolean {
  if (p.x < T.x0 || p.x > T.x1) return false;
  return T.duct === T.railIndex ? p.y <= T.y + 0.01 : p.y >= T.y - 0.01;
}

/** Împarte traseul în bucăți „în față” și „în spatele aparatelor”. */
function splitParts(points: Pt[], A: TerminalPos, B: TerminalPos, rails: number, innerW: number): Route['parts'] {
  const cutsY: number[] = [];
  for (let i = 0; i < rails; i++) cutsY.push(railY(i) + TOP + TERM_TOP_Y, railY(i) + TOP + TERM_BOT_Y);
  const cutsX = [SIDE, SIDE + innerW];
  const pieces: { a: Pt; b: Pt; behind: boolean }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p, q] = [points[i], points[i + 1]];
    if (p.x === q.x && p.y === q.y) continue;
    const vertical = p.x === q.x;
    const horizontal = p.y === q.y;
    let stops: Pt[] = [p, q];
    if (vertical || horizontal) {
      const [v1, v2] = vertical ? [p.y, q.y] : [p.x, q.x];
      const cuts = (vertical ? cutsY : cutsX).filter((c) => c > Math.min(v1, v2) && c < Math.max(v1, v2)).sort((m, n) => (v1 < v2 ? m - n : n - m));
      stops = [p, ...cuts.map((c) => (vertical ? { x: p.x, y: c } : { x: c, y: p.y })), q];
    }
    for (let k = 0; k < stops.length - 1; k++) {
      const [a, b] = [stops[k], stops[k + 1]];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      pieces.push({ a, b, behind: behindZone(mid, rails, innerW) && !exitZone(mid, A) && !exitZone(mid, B) });
    }
  }
  const parts: Route['parts'] = [];
  for (const pc of pieces) {
    const cur = parts[parts.length - 1];
    if (cur && cur.behind === pc.behind) cur.points.push(pc.b);
    else parts.push({ behind: pc.behind, points: [pc.a, pc.b] });
  }
  return parts;
}

/** Colțurile unui traseu automat care nu permit raza minimă de îndoire. */
function tightCorners(pts: Pt[], R: number): Pt[] {
  const out: Pt[] = [];
  const len = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
  for (let i = 1; i < pts.length - 1; i++) {
    const before = len(pts[i - 1], pts[i]) / (i - 1 === 0 ? 1 : 2);
    const after = len(pts[i], pts[i + 1]) / (i + 1 === pts.length - 1 ? 1 : 2);
    if (Math.min(before, after) < R * 0.95) out.push(pts[i]);
  }
  return out;
}

/** Scoate punctele care se repetă (segmente de lungime zero). */
const dedupe = (pts: Pt[]) => pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);

/**
 * Traseele firelor: din bornă în canalul de cablu, pe orizontală prin canal,
 * iar între rânduri diferite prin canalul vertical de pe o margine.
 * Firele dintre rânduri se împart echilibrat pe stânga și pe dreapta.
 * Firele paralele se așază după grosimea lor reală. Un fir îndoit de mână devine o curbă liberă.
 */
export function routeWires(p: Project): Map<string, Route> {
  const nR = p.rails.length;
  const { innerW } = boardSize(p.rails);
  const leftX = SIDE;
  const rightX = SIDE + innerW;

  interface Plan {
    w: Wire;
    A: TerminalPos;
    B: TerminalPos;
    side?: 'L' | 'R';
    ba: number;
    bb: number;
    width: number;
    /** Cât de mult mai lung e traseul pe dreapta decât pe stânga. */
    extraR: number;
  }
  const plans: Plan[] = [];
  const free: { w: Wire; A: TerminalPos; B: TerminalPos }[] = [];
  const out = new Map<string, Route>();
  const lengthOf = (pts: Pt[]) => polyLength(pts) * MM_PER_UNIT;

  for (const w of p.wires) {
    const A = terminalPos(p, w.a);
    const B = terminalPos(p, w.b);
    if (!A || !B) continue;
    const r = w.route;
    if (r?.shape?.length) {
      free.push({ w, A, B });
      continue;
    }
    const costL = A.x - leftX + (B.x - leftX);
    const costR = rightX - A.x + (rightX - B.x);
    const plan: Plan = {
      w,
      A,
      B,
      extraR: costR - costL,
      ba: clampBand(r?.ba ?? 2 * A.duct, nR),
      bb: clampBand(r?.bb ?? 2 * B.duct, nR),
      width: wireWidth(w.section),
    };
    // Între canale diferite firul trece pe o margine, afară de cazul în care a fost tras direct prin spatele șinei
    const direct = r?.ba !== undefined && isRailBand(r.ba) && !r.side;
    if (A.duct !== B.duct && !direct) plan.side = r?.side ?? (costL <= costR ? 'L' : 'R');
    plans.push(plan);
  }

  // 0. Echilibrare: mutăm pe cealaltă margine firele „automate” care se lungesc cel mai puțin
  const auto = plans.filter((pl) => pl.side && !pl.w.route?.side);
  const count = (s: 'L' | 'R') => plans.filter((pl) => pl.side === s).length;
  for (let guard = 0; guard < plans.length; guard++) {
    const diff = count('L') - count('R');
    if (Math.abs(diff) <= 1) break;
    const from = diff > 0 ? 'L' : 'R';
    const cand = auto
      .filter((pl) => pl.side === from)
      .sort((x, y) => (from === 'L' ? x.extraR - y.extraR : y.extraR - x.extraR))[0];
    if (!cand) break;
    cand.side = from === 'L' ? 'R' : 'L';
  }

  const overflow = new Set<string>();

  // 1. Segmentele verticale: în canalul lateral, unul lângă altul după grosime, sau trase înăuntru, prin spatele aparatelor
  const sideX = new Map<string, number>();
  for (const s of ['L', 'R'] as const) {
    const items: PackItem[] = [];
    for (const pl of plans.filter((x) => x.side === s)) {
      const fx = pl.w.route?.x;
      if (fx !== undefined && fx < SIDE_MIN_OFF) {
        const off = Math.max(-innerW, Math.min(0, fx));
        sideX.set(pl.w.id, s === 'L' ? leftX - off : rightX + off);
        continue;
      }
      items.push({
        key: pl.w.id,
        lo: ductTop(Math.min(pl.A.duct, pl.B.duct)),
        hi: ductTop(Math.max(pl.A.duct, pl.B.duct)) + DUCT,
        w: pl.width,
        fixed: fx === undefined ? undefined : Math.max(SIDE_MIN_OFF, Math.min(SIDE_MAX_OFF, fx)),
      });
    }
    const order = (w: number) => {
      const res: number[] = [];
      for (let c = Math.ceil(SIDE_IN + w / 2); c <= SIDE_OUT - w / 2; c++) res.push(c);
      return res.length ? res : [Math.round((SIDE_IN + SIDE_OUT) / 2)];
    };
    for (const [key, v] of packWires(items, order, 1)) {
      sideX.set(key, s === 'L' ? leftX - v.off : rightX + v.off);
      if (v.overflow) overflow.add(key);
    }
  }

  // 2. Segmentele orizontale, în canal sau în spatele șinei, unul lângă altul după grosime
  const segs: Record<number, PackItem[]> = {};
  const addSeg = (band: number, key: string, x1: number, x2: number, w: number, off?: number) => {
    const max = bandMaxOff(band);
    (segs[band] ??= []).push({ key, lo: Math.min(x1, x2), hi: Math.max(x1, x2), w, fixed: off === undefined ? undefined : snapLane(off, -max, max) });
  };
  for (const pl of plans) {
    const r = pl.w.route;
    if (!pl.side) addSeg(pl.ba, `${pl.w.id}:a`, pl.A.x, pl.B.x, pl.width, r?.ya);
    else {
      const xs = sideX.get(pl.w.id)!;
      addSeg(pl.ba, `${pl.w.id}:a`, pl.A.x, xs, pl.width, r?.ya);
      addSeg(pl.bb, `${pl.w.id}:b`, pl.B.x, xs, pl.width, r?.yb);
    }
  }
  const laneY = new Map<string, number>();
  for (const [band, items] of Object.entries(segs)) {
    const b = Number(band);
    const half = isRailBand(b) ? BEHIND_MAX_OFF : DUCT_HALF;
    for (const [key, v] of packWires(items, (w) => fromCenter(Math.max(0, half - w / 2)), 3)) {
      laneY.set(key, bandMid(b) + v.off);
      if (v.overflow) overflow.add(key.split(':')[0]);
    }
  }

  // 3. Puncte, lungimi și ce bucăți trec prin spate
  for (const pl of plans) {
    const { A, B } = pl;
    const ya = laneY.get(`${pl.w.id}:a`)!;
    let points: Pt[];
    let segments: Route['segments'];
    let viaBehind: boolean;
    if (!pl.side) {
      points = [A, { x: A.x, y: ya }, { x: B.x, y: ya }, B];
      segments = [{ kind: 'a', from: 1 }];
      viaBehind = isRailBand(pl.ba);
    } else {
      const xs = sideX.get(pl.w.id)!;
      const yb = laneY.get(`${pl.w.id}:b`)!;
      points = [A, { x: A.x, y: ya }, { x: xs, y: ya }, { x: xs, y: yb }, { x: B.x, y: yb }, B];
      segments = [
        { kind: 'a', from: 1 },
        { kind: 's', from: 2 },
        { kind: 'b', from: 3 },
      ];
      viaBehind = isRailBand(pl.ba) && isRailBand(pl.bb) && xs > leftX && xs < rightX;
    }
    const pts = points.map(({ x, y }) => ({ x, y }));
    const parts = splitParts(pts, A, B, nR, innerW);
    const via: Via = !parts.some((x) => x.behind) ? 'duct' : viaBehind ? 'behind' : 'mixed';
    const minRadius = bendRadius(pl.w.section);
    out.set(pl.w.id, {
      points: pts,
      lengthMm: lengthOf(pts),
      segments,
      side: pl.side,
      parts,
      via,
      width: pl.width,
      minRadius,
      tight: tightCorners(dedupe(pts), minRadius),
      overlap: [],
      overflow: overflow.has(pl.w.id),
    });
  }

  // 4. Firele îndoite de mână: curbă netedă prin punctele alese, cu intrare dreaptă în borne
  for (const { w, A, B } of free) {
    const width = wireWidth(w.section);
    const minRadius = bendRadius(w.section);
    // firul iese drept din bornă cel puțin cât raza de îndoire, apoi se poate curba
    const stub = minRadius;
    const dirA = A.duct === A.railIndex ? -1 : 1;
    const dirB = B.duct === B.railIndex ? -1 : 1;
    const A2 = { x: A.x, y: A.y + dirA * stub };
    const B2 = { x: B.x, y: B.y + dirB * stub };
    const ctrl = w.route!.shape!.map((s) => fromShapePoint(s, nR));
    // drept între puncte, cu arcuri de 1,5 × raza minimă la îndoiri (cât încape)
    const { points: pts, tight } = filletPath([{ x: A.x, y: A.y }, A2, ...ctrl, B2, { x: B.x, y: B.y }], minRadius * 1.5, minRadius);
    const parts = splitParts(pts, A, B, nR, innerW);
    const behindLen = parts.filter((x) => x.behind).reduce((s, x) => s + polyLength(x.points), 0);
    const total = polyLength(pts) - 2 * stub;
    const via: Via = behindLen < 1 ? 'duct' : behindLen >= 0.75 * total ? 'behind' : 'mixed';
    out.set(w.id, {
      points: pts,
      lengthMm: lengthOf(pts),
      segments: [],
      parts,
      via,
      width,
      minRadius,
      free: true,
      ctrl,
      tight,
      overlap: [],
    });
  }

  // 5. Firele îndoite de mână nu trebuie să stea peste alte fire (încrucișările sunt permise)
  const ends = new Map<string, Pt[]>();
  for (const w of p.wires) {
    const r = out.get(w.id);
    if (r) ends.set(w.id, [r.points[0], r.points[r.points.length - 1]]);
  }
  const freeIds = free.map((f) => f.w.id);
  const done = new Set<string>();
  for (const id of freeIds) {
    const r = out.get(id)!;
    for (const [oid, o] of out) {
      if (oid === id || done.has(`${oid}|${id}`)) continue;
      done.add(`${id}|${oid}`);
      const need = (r.width + o.width) / 2 - 0.5;
      // lângă bornele lor, firele se pot atinge (mai multe fire în aceeași bornă)
      const nearEnd = (pt: Pt) =>
        [...ends.get(id)!, ...ends.get(oid)!].some((e) => Math.hypot(e.x - pt.x, e.y - pt.y) < Math.max(r.minRadius, o.minRadius) + need);
      let run: Pt[] = [];
      let runLen = 0;
      const flush = () => {
        if (runLen > 2.5 * (r.width + o.width) + 4) {
          const at = run[Math.floor(run.length / 2)];
          r.overlap.push(at);
          o.overlap.push(at);
        }
        run = [];
        runLen = 0;
      };
      for (let i = 0; i < r.points.length; i++) {
        const pt = r.points[i];
        const close = !nearEnd(pt) && nearestOnPolyline(o.points, pt).d < need;
        if (close) {
          if (run.length) runLen += Math.hypot(pt.x - run[run.length - 1].x, pt.y - run[run.length - 1].y);
          run.push(pt);
        } else flush();
      }
      flush();
    }
  }
  return out;
}

/**
 * Împinge un punct tras de mână astfel încât firul să nu stea peste alte fire:
 * centrul lui rămâne la cel puțin o grosime de celelalte.
 */
export function keepClear(routes: Map<string, Route>, wireId: string, width: number, pt: Pt): Pt {
  let p = { ...pt };
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const [id, o] of routes) {
      if (id === wireId) continue;
      const need = (width + o.width) / 2 + 0.5;
      const n = nearestOnPolyline(o.points, p);
      if (n.d >= need) continue;
      // lângă capete nu împingem: acolo firele intră în borne
      const [e0, e1] = [o.points[0], o.points[o.points.length - 1]];
      if (Math.min(Math.hypot(p.x - e0.x, p.y - e0.y), Math.hypot(p.x - e1.x, p.y - e1.y)) < o.minRadius) continue;
      let dx = p.x - n.q.x;
      let dy = p.y - n.q.y;
      if (Math.hypot(dx, dy) < 1e-6) {
        const [a, b] = [o.points[n.seg], o.points[n.seg + 1]];
        [dx, dy] = [-(b.y - a.y), b.x - a.x];
      }
      const l = Math.hypot(dx, dy) || 1;
      p = { x: n.q.x + (dx / l) * need, y: n.q.y + (dy / l) * need };
      moved = true;
    }
    if (!moved) break;
  }
  return p;
}

/** Punctele de pornire ale unei forme libere: cele ale firului îndoit deja, sau colțurile traseului automat. */
export function shapeFromRoute(r: Route): Pt[] {
  if (r.free) return r.ctrl!.slice();
  return dedupe(r.points).slice(1, -1);
}
/** Rezervă la capete pentru dezizolare și curbe, în mm. */
export const WIRE_RESERVE_MM = 200;

/** Metri de conductor pe culoare și secțiune, rotunjiți în sus la 0,5 m. */
export function wireTotals(p: Project): { conductor: Wire['conductor']; section: string; meters: number; count: number }[] {
  const routes = routeWires(p);
  const acc = new Map<string, { conductor: Wire['conductor']; section: string; mm: number; count: number }>();
  for (const w of p.wires) {
    const r = routes.get(w.id);
    if (!r) continue;
    // L1/L2/L3 au culori diferite, deci se cumpără separat
    const key = `${CONDUCTORS[w.conductor].colorName}|${w.section}`;
    const e = acc.get(key) ?? { conductor: w.conductor, section: w.section, mm: 0, count: 0 };
    e.mm += r.lengthMm + WIRE_RESERVE_MM;
    e.count++;
    acc.set(key, e);
  }
  return [...acc.values()].map((e) => ({ conductor: e.conductor, section: e.section, count: e.count, meters: Math.ceil(e.mm / 500) / 2 }));
}
