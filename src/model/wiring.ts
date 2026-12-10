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
  segments: { kind: SegKind; from: number; duct?: number; side?: 'L' | 'R'; behind?: number }[];
  /** Firul trece prin spatele aparatelor (pe sub șină). */
  behind?: boolean;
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

/** Cât de departe de mijlocul șinei poate trece un fir prin spate. */
export const BEHIND_MAX_OFF = 45;
/** Linia de mijloc a șinei DIN de pe rândul `ri`. */
export const railMid = (ri: number) => railY(ri) + TOP + BODY_H / 2;

export type SegKind = 'a' | 's' | 'b';

/**
 * Traseele firelor: din bornă în canalul de cablu, pe orizontală prin canal,
 * iar între rânduri diferite prin canalul vertical de pe o margine.
 * Firele dintre rânduri se împart echilibrat pe stânga și pe dreapta.
 */
export function routeWires(p: Project): Map<string, Route> {
  const { innerW } = boardSize(p.rails);
  const ductLanes = (2 * DUCT_MAX_OFF) / LANE + 1;
  const sideLanes = Math.max(1, (SIDE_MAX_OFF - SIDE_MIN_OFF) / LANE + 1);
  const leftX = SIDE;
  const rightX = SIDE + innerW;

  interface Plan {
    w: Wire;
    A: TerminalPos;
    B: TerminalPos;
    side?: 'L' | 'R';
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

  // Firele prin spate: coboară din bornă pe sub șina rândului de plecare, merg pe orizontală, apoi urcă / coboară la bornă
  const behindByRail: Record<number, (LaneItem & { A: TerminalPos; B: TerminalPos })[]> = {};
  for (const w of p.wires) {
    if (w.route?.mode !== 'behind') continue;
    const A = terminalPos(p, w.a);
    const B = terminalPos(p, w.b);
    if (!A || !B) continue;
    const fx = w.route.ya;
    (behindByRail[A.railIndex] ??= []).push({
      key: w.id,
      lo: Math.min(A.x, B.x),
      hi: Math.max(A.x, B.x),
      fixed: fx === undefined ? undefined : laneOfOffset(snapLane(fx, -BEHIND_MAX_OFF, BEHIND_MAX_OFF)),
      A,
      B,
    });
  }
  const behindLanes = (2 * BEHIND_MAX_OFF) / LANE + 1;
  for (const [ri, items] of Object.entries(behindByRail)) {
    const lanes = assignLanes(items, 3);
    for (const it of items) {
      const y = railMid(Number(ri)) + laneOffset(lanes.get(it.key)!, behindLanes);
      const points = [it.A, { x: it.A.x, y }, { x: it.B.x, y }, it.B].map(({ x, y }) => ({ x, y }));
      out.set(it.key, { points, lengthMm: lengthOf(points), segments: [{ kind: 'a', from: 1, behind: Number(ri) }], behind: true });
    }
  }

  for (const w of p.wires) {
    if (w.route?.mode === 'behind') continue;
    const A = terminalPos(p, w.a);
    const B = terminalPos(p, w.b);
    if (!A || !B) continue;
    const costL = A.x - leftX + (B.x - leftX);
    const costR = rightX - A.x + (rightX - B.x);
    const plan: Plan = { w, A, B, extraR: costR - costL };
    if (A.duct !== B.duct) plan.side = w.route?.side ?? (costL <= costR ? 'L' : 'R');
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

  // 1. Benzi în canalele verticale (după intervalul de canale străbătut)
  const sideX = new Map<string, number>();
  for (const s of ['L', 'R'] as const) {
    const items: LaneItem[] = plans
      .filter((pl) => pl.side === s)
      .map((pl) => {
        const fx = pl.w.route?.x;
        return {
          key: pl.w.id,
          lo: ductTop(Math.min(pl.A.duct, pl.B.duct)),
          hi: ductTop(Math.max(pl.A.duct, pl.B.duct)) + DUCT,
          fixed: fx === undefined ? undefined : Math.round((snapLane(fx, SIDE_MIN_OFF, SIDE_MAX_OFF) - SIDE_MIN_OFF) / LANE),
        };
      });
    for (const [key, lane] of assignLanes(items, 1)) {
      const off = SIDE_MIN_OFF + (lane % sideLanes) * LANE;
      sideX.set(key, s === 'L' ? leftX - off : rightX + off);
    }
  }

  // 2. Benzi în canalele orizontale
  const segs: Record<number, LaneItem[]> = {};
  const addSeg = (duct: number, key: string, x1: number, x2: number, fixedOff?: number) =>
    (segs[duct] ??= []).push({
      key,
      lo: Math.min(x1, x2),
      hi: Math.max(x1, x2),
      fixed: fixedOff === undefined ? undefined : laneOfOffset(snapLane(fixedOff, -DUCT_MAX_OFF, DUCT_MAX_OFF)),
    });
  for (const pl of plans) {
    const r = pl.w.route;
    if (!pl.side) addSeg(pl.A.duct, `${pl.w.id}:a`, pl.A.x, pl.B.x, r?.ya);
    else {
      const xs = sideX.get(pl.w.id)!;
      addSeg(pl.A.duct, `${pl.w.id}:a`, pl.A.x, xs, r?.ya);
      addSeg(pl.B.duct, `${pl.w.id}:b`, pl.B.x, xs, r?.yb);
    }
  }
  const laneY = new Map<string, number>();
  for (const [duct, items] of Object.entries(segs)) {
    const mid = ductTop(Number(duct)) + DUCT / 2;
    for (const [key, lane] of assignLanes(items, 3)) laneY.set(key, mid + laneOffset(lane, ductLanes));
  }

  // 3. Puncte și lungimi
  for (const pl of plans) {
    const { A, B } = pl;
    const ya = laneY.get(`${pl.w.id}:a`)!;
    let points: Pt[];
    let segments: Route['segments'];
    if (!pl.side) {
      points = [A, { x: A.x, y: ya }, { x: B.x, y: ya }, B];
      segments = [{ kind: 'a', from: 1, duct: A.duct }];
    } else {
      const xs = sideX.get(pl.w.id)!;
      const yb = laneY.get(`${pl.w.id}:b`)!;
      points = [A, { x: A.x, y: ya }, { x: xs, y: ya }, { x: xs, y: yb }, { x: B.x, y: yb }, B];
      segments = [
        { kind: 'a', from: 1, duct: A.duct },
        { kind: 's', from: 2, side: pl.side },
        { kind: 'b', from: 3, duct: B.duct },
      ];
    }
    const pts = points.map(({ x, y }) => ({ x, y }));
    out.set(pl.w.id, { points: pts, lengthMm: lengthOf(pts), segments, side: pl.side });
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
