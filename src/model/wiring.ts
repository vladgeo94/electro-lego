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
  TOP,
  boardSize,
  ductTop,
  railY,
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
    const n = FAMILY_BY_ID[d.family].conductors(d.params, d.phase).length;
    if (t.index < 0 || t.index >= n) return;
    const w = d.width * M;
    return {
      x: SIDE + d.x * M + (w * (t.index + 0.5)) / n,
      y: railY(ri) + TOP + (t.side === 'top' ? TERM_TOP_Y : TERM_BOT_Y),
      railIndex: ri,
      duct: t.side === 'top' ? ri : ri + 1,
    };
  }
}

export interface Route {
  points: Pt[];
  /** Lungimea traseului desenat, în mm. */
  lengthMm: number;
}

/** Așază segmente paralele pe „benzi” diferite, ca să nu se suprapună. */
function assignLanes(items: { key: string; lo: number; hi: number }[], gap: number): Map<string, number> {
  const lanes: number[][] = []; // pentru fiecare bandă: capetele intervalelor ocupate [lo, hi, lo, hi...]
  const out = new Map<string, number>();
  for (const it of [...items].sort((a, b) => a.lo - b.lo || b.hi - a.hi)) {
    let lane = lanes.findIndex((occ) => {
      for (let i = 0; i < occ.length; i += 2) if (it.lo < occ[i + 1] + gap && occ[i] < it.hi + gap) return false;
      return true;
    });
    if (lane < 0) lane = lanes.push([]) - 1;
    lanes[lane].push(it.lo, it.hi);
    out.set(it.key, lane);
  }
  return out;
}

/** Benzile din mijlocul canalului spre margini: 0, +1, -1, +2, -2… */
const laneOffset = (lane: number, max: number) => {
  const l = lane % max;
  return (l % 2 === 0 ? l / 2 : -(l + 1) / 2) * LANE;
};

/**
 * Traseele firelor: din bornă în canalul de cablu, pe orizontală prin canal,
 * iar între rânduri diferite prin canalul vertical de pe margine.
 */
export function routeWires(p: Project): Map<string, Route> {
  const { innerW } = boardSize(p.rails);
  const ductLanes = Math.max(1, Math.floor((DUCT - 10) / LANE));
  const sideLanes = Math.max(1, Math.floor((SIDE - 10) / LANE));

  interface Plan {
    w: Wire;
    A: TerminalPos;
    B: TerminalPos;
    side?: 'L' | 'R';
  }
  const plans: Plan[] = [];
  for (const w of p.wires) {
    const A = terminalPos(p, w.a);
    const B = terminalPos(p, w.b);
    if (!A || !B) continue;
    const plan: Plan = { w, A, B };
    if (A.duct !== B.duct) plan.side = (A.x + B.x) / 2 <= SIDE + innerW / 2 ? 'L' : 'R';
    plans.push(plan);
  }

  // 1. Benzi în canalele verticale (după intervalul de canale străbătut)
  const sideX = new Map<string, number>();
  for (const s of ['L', 'R'] as const) {
    const items = plans
      .filter((pl) => pl.side === s)
      .map((pl) => ({ key: pl.w.id, lo: ductTop(Math.min(pl.A.duct, pl.B.duct)), hi: ductTop(Math.max(pl.A.duct, pl.B.duct)) + DUCT }));
    for (const [key, lane] of assignLanes(items, 1)) {
      const off = 8 + (lane % sideLanes) * LANE;
      sideX.set(key, s === 'L' ? SIDE - off : SIDE + innerW + off);
    }
  }

  // 2. Benzi în canalele orizontale
  const segs: Record<number, { key: string; lo: number; hi: number }[]> = {};
  const addSeg = (duct: number, key: string, x1: number, x2: number) =>
    (segs[duct] ??= []).push({ key, lo: Math.min(x1, x2), hi: Math.max(x1, x2) });
  for (const pl of plans) {
    if (!pl.side) addSeg(pl.A.duct, `${pl.w.id}:a`, pl.A.x, pl.B.x);
    else {
      const xs = sideX.get(pl.w.id)!;
      addSeg(pl.A.duct, `${pl.w.id}:a`, pl.A.x, xs);
      addSeg(pl.B.duct, `${pl.w.id}:b`, pl.B.x, xs);
    }
  }
  const laneY = new Map<string, number>();
  for (const [duct, items] of Object.entries(segs)) {
    const mid = ductTop(Number(duct)) + DUCT / 2;
    for (const [key, lane] of assignLanes(items, 3)) laneY.set(key, mid + laneOffset(lane, ductLanes));
  }

  // 3. Puncte și lungimi
  const out = new Map<string, Route>();
  for (const pl of plans) {
    const { A, B } = pl;
    const ya = laneY.get(`${pl.w.id}:a`)!;
    let points: Pt[];
    if (!pl.side) points = [A, { x: A.x, y: ya }, { x: B.x, y: ya }, B];
    else {
      const xs = sideX.get(pl.w.id)!;
      const yb = laneY.get(`${pl.w.id}:b`)!;
      points = [A, { x: A.x, y: ya }, { x: xs, y: ya }, { x: xs, y: yb }, { x: B.x, y: yb }, B];
    }
    let len = 0;
    for (let i = 1; i < points.length; i++) len += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
    out.set(pl.w.id, { points: points.map(({ x, y }) => ({ x, y })), lengthMm: len * MM_PER_UNIT });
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
