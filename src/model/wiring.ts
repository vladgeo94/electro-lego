import { FAMILY_BY_ID } from '../data/library';
import { CONDUCTORS } from './conductors';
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
import type { Project, TerminalRef, Wire } from './project';

export interface Pt {
  x: number;
  y: number;
}

export interface TerminalPos extends Pt {
  railIndex: number;
  /** Canalul de cablu în care iese firul din această bornă. */
  duct: number;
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
    return {
      x: SIDE + d.x * M + terminalX(d.width * M, t.index, n),
      y: railY(ri) + TOP + (t.side === 'top' ? ty : by),
      railIndex: ri,
      duct: t.side === 'top' ? ri : ri + 1,
    };
  }
}

export interface Route {
  points: Pt[];
  /** Lungimea traseului desenat, în mm. */
  lengthMm: number;
  /** Segmentele care se pot muta de mână: `from` = indicele primului punct al segmentului. */
  segments: { kind: SegKind; from: number }[];
  /** Bucățile traseului, în față sau prin spatele aparatelor (desenate diferit). */
  parts: { points: Pt[]; behind: boolean }[];
  /** Pe unde trece firul, pe scurt. */
  via: Via;
  /** Marginea pe care trece firul (doar pentru firele dintre canale diferite). */
  side?: 'L' | 'R';
}

interface LaneItem {
  key: string;
  lo: number;
  hi: number;
  /** Banda aleasă de utilizator (dacă a mutat firul de mână). */
  fixed?: number;
}

/** Așază segmentele paralele pe „benzi” diferite, ca să nu se suprapună. Benzile fixate de utilizator se respectă. */
function assignLanes(items: LaneItem[], gap: number): Map<string, number> {
  const lanes: number[][] = []; // pentru fiecare bandă: capetele intervalelor ocupate [lo, hi, lo, hi...]
  const out = new Map<string, number>();
  const take = (lane: number, it: LaneItem) => {
    while (lanes.length <= lane) lanes.push([]);
    lanes[lane].push(it.lo, it.hi);
    out.set(it.key, lane);
  };
  for (const it of items) if (it.fixed !== undefined) take(it.fixed, it);
  for (const it of items.filter((i) => i.fixed === undefined).sort((a, b) => a.lo - b.lo || b.hi - a.hi)) {
    let lane = lanes.findIndex((occ) => {
      for (let i = 0; i < occ.length; i += 2) if (it.lo < occ[i + 1] + gap && occ[i] < it.hi + gap) return false;
      return true;
    });
    if (lane < 0) lane = lanes.length;
    take(lane, it);
  }
  return out;
}

/** Benzile din mijlocul canalului spre margini: 0, +1, -1, +2, -2… (în unități de desen) */
const laneOffset = (lane: number, max: number) => {
  const l = lane % max;
  return (l % 2 === 0 ? l / 2 : -(l + 1) / 2) * LANE;
};
/** Inversul lui laneOffset: din decalaj (multiplu de LANE) în indicele benzii. */
const laneOfOffset = (off: number) => {
  const k = Math.round(off / LANE);
  return k >= 0 ? 2 * k : -2 * k - 1;
};

/** Cât de departe de mijlocul canalului orizontal poate sta un fir. */
export const DUCT_MAX_OFF = Math.floor((DUCT / 2 - 7) / LANE) * LANE;
/** Distanța minimă / maximă a unui fir față de marginea interioară a canalului lateral. */
export const SIDE_MIN_OFF = 8;
export const SIDE_MAX_OFF = SIDE_MIN_OFF + Math.floor((SIDE - 10 - SIDE_MIN_OFF) / LANE) * LANE;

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
const clampBand = (b: number, rails: number) => Math.max(0, Math.min(2 * rails, Math.round(b)));

/** Unde ajunge un segment orizontal lăsat la înălțimea `y`. */
export function placeY(y: number, rails: number): { band: number; off: number } {
  let band = 2 * rails;
  for (let b = 0; b < 2 * rails; b++)
    if (y < bandBottom(b)) {
      band = b;
      break;
    }
  const max = bandMaxOff(band);
  return { band, off: snapLane(y - bandMid(band), -max, max) };
}

/** Unde ajunge segmentul vertical lăsat la `x`: pe o margine, în canalul lateral (off > 0) sau prin spatele aparatelor (off ≤ 0). */
export function placeX(x: number, innerW: number): { side: 'L' | 'R'; off: number } {
  const side = x < SIDE + innerW / 2 ? 'L' : 'R';
  const raw = side === 'L' ? SIDE - x : x - (SIDE + innerW);
  return { side, off: raw >= SIDE_MIN_OFF / 2 ? snapLane(raw, SIDE_MIN_OFF, SIDE_MAX_OFF) : snapLane(raw, -innerW / 2, 0) };
}

export type SegKind = 'a' | 's' | 'b';
/** Pe unde trece un fir (doar informativ). */
export type Via = 'duct' | 'behind' | 'mixed';

/** Împarte traseul în bucăți „în față” și „în spatele aparatelor”. */
function splitParts(points: Pt[], A: TerminalPos, B: TerminalPos, rails: number, innerW: number): Route['parts'] {
  const cutsY: number[] = [];
  for (let i = 0; i < rails; i++) cutsY.push(railY(i) + TOP, railY(i) + TOP + BODY_H);
  const cutsX = [SIDE, SIDE + innerW];
  const inBody = (p: Pt) =>
    p.x > SIDE && p.x < SIDE + innerW && Array.from({ length: rails }, (_, i) => railY(i) + TOP).some((t) => p.y > t && p.y < t + BODY_H);
  const pieces: { a: Pt; b: Pt; behind: boolean }[] = [];
  const last = points.length - 2;
  for (let i = 0; i <= last; i++) {
    const [p, q] = [points[i], points[i + 1]];
    if (p.x === q.x && p.y === q.y) continue;
    const vertical = p.x === q.x;
    const [v1, v2] = vertical ? [p.y, q.y] : [p.x, q.x];
    const cuts = (vertical ? cutsY : cutsX).filter((c) => c > Math.min(v1, v2) && c < Math.max(v1, v2)).sort((m, n) => (v1 < v2 ? m - n : n - m));
    const stops = [v1, ...cuts, v2];
    for (let k = 0; k < stops.length - 1; k++) {
      const a = vertical ? { x: p.x, y: stops[k] } : { x: stops[k], y: p.y };
      const b = vertical ? { x: p.x, y: stops[k + 1] } : { x: stops[k + 1], y: p.y };
      let behind = inBody({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      // Firul iese din bornă spre canalul ei pe fața aparatului, nu prin spate
      if (behind && vertical && i === 0 && k === 0) behind = A.duct === A.railIndex ? b.y > a.y : b.y < a.y;
      if (behind && vertical && i === last && k === stops.length - 2) behind = B.duct === B.railIndex ? a.y > b.y : a.y < b.y;
      pieces.push({ a, b, behind });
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

/**
 * Traseele firelor: din bornă în canalul de cablu, pe orizontală prin canal,
 * iar între rânduri diferite prin canalul vertical de pe o margine.
 * Firele dintre rânduri se împart echilibrat pe stânga și pe dreapta.
 * Orice segment poate fi tras de mână oriunde: în alt canal sau prin spatele aparatelor.
 */
export function routeWires(p: Project): Map<string, Route> {
  const nR = p.rails.length;
  const { innerW } = boardSize(p.rails);
  const sideLanes = Math.max(1, (SIDE_MAX_OFF - SIDE_MIN_OFF) / LANE + 1);
  const leftX = SIDE;
  const rightX = SIDE + innerW;

  interface Plan {
    w: Wire;
    A: TerminalPos;
    B: TerminalPos;
    side?: 'L' | 'R';
    /** Benzile segmentelor orizontale de la capătul A / B. */
    ba: number;
    bb: number;
    /** Cât de mult mai lung e traseul pe dreapta decât pe stânga. */
    extraR: number;
  }
  const plans: Plan[] = [];
  const out = new Map<string, Route>();
  const lengthOf = (pts: Pt[]) => {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.abs(pts[i].x - pts[i - 1].x) + Math.abs(pts[i].y - pts[i - 1].y);
    return len * MM_PER_UNIT;
  };

  for (const w of p.wires) {
    const A = terminalPos(p, w.a);
    const B = terminalPos(p, w.b);
    if (!A || !B) continue;
    const r = w.route;
    const costL = A.x - leftX + (B.x - leftX);
    const costR = rightX - A.x + (rightX - B.x);
    const plan: Plan = {
      w,
      A,
      B,
      extraR: costR - costL,
      ba: clampBand(r?.ba ?? 2 * A.duct, nR),
      bb: clampBand(r?.bb ?? 2 * B.duct, nR),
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

  // 1. Segmentele verticale: în canalul lateral (pe benzi) sau, dacă au fost trase înăuntru, prin spatele aparatelor
  const sideX = new Map<string, number>();
  for (const s of ['L', 'R'] as const) {
    const items: LaneItem[] = [];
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
        fixed: fx === undefined ? undefined : Math.round((snapLane(fx, SIDE_MIN_OFF, SIDE_MAX_OFF) - SIDE_MIN_OFF) / LANE),
      });
    }
    for (const [key, lane] of assignLanes(items, 1)) {
      const off = SIDE_MIN_OFF + (lane % sideLanes) * LANE;
      sideX.set(key, s === 'L' ? leftX - off : rightX + off);
    }
  }

  // 2. Segmentele orizontale, pe benzi, în canal sau în spatele șinei
  const segs: Record<number, (LaneItem & { off?: number })[]> = {};
  const addSeg = (band: number, key: string, x1: number, x2: number, off?: number) => {
    const max = bandMaxOff(band);
    const o = off === undefined ? undefined : snapLane(off, -max, max);
    (segs[band] ??= []).push({ key, lo: Math.min(x1, x2), hi: Math.max(x1, x2), off: o, fixed: o === undefined ? undefined : laneOfOffset(o) });
  };
  for (const pl of plans) {
    const r = pl.w.route;
    if (!pl.side) addSeg(pl.ba, `${pl.w.id}:a`, pl.A.x, pl.B.x, r?.ya);
    else {
      const xs = sideX.get(pl.w.id)!;
      addSeg(pl.ba, `${pl.w.id}:a`, pl.A.x, xs, r?.ya);
      addSeg(pl.bb, `${pl.w.id}:b`, pl.B.x, xs, r?.yb);
    }
  }
  const laneY = new Map<string, number>();
  for (const [band, items] of Object.entries(segs)) {
    const b = Number(band);
    const autoLanes = (2 * (isRailBand(b) ? BEHIND_MAX_OFF : DUCT_MAX_OFF)) / LANE + 1;
    const lanes = assignLanes(items, 3);
    for (const it of items) laneY.set(it.key, bandMid(b) + (it.off ?? laneOffset(lanes.get(it.key)!, autoLanes)));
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
    out.set(pl.w.id, { points: pts, lengthMm: lengthOf(pts), segments, side: pl.side, parts, via });
  }
  return out;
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
