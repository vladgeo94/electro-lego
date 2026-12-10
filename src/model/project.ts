import { FAMILY_BY_ID, type FamilyId, type Params } from '../data/library';
import type { Conductor } from './conductors';

export const SCHEMA_VERSION = 4;
export const RAIL_SIZES = [12, 13, 18, 24, 36] as const;

export interface Device {
  id: string;
  family: FamilyId;
  /** Poziția pe șină, în module, de la stânga (0 = primul modul). */
  x: number;
  /** Lățimea în module. */
  width: number;
  params: Params;
  /** Faza la care e legat un aparat monofazat. */
  phase: Conductor;
  /** Numele circuitului, ex. „Prize bucătărie”. */
  label: string;
  /** Codul de produs, scris de utilizator. */
  code: string;
  manufacturer: string;
  /** Alimentat de jos: IN jos, OUT sus (implicit IN sus, OUT jos). */
  feedBottom?: boolean;
}

export interface Rail {
  id: string;
  modules: number;
  /** Bară pieptene pe șină (0 = fără). */
  busbarPoles: number;
  devices: Device[];
}

export type Side = 'top' | 'bottom';

/** O bornă a unui aparat: sus (intrare) sau jos (ieșire), a câta din stânga. */
export interface TerminalRef {
  deviceId: string;
  side: Side;
  index: number;
}

/** Un fir între două borne. */
export interface Wire {
  id: string;
  a: TerminalRef;
  b: TerminalRef;
  conductor: Conductor;
  /** Secțiunea, în mm². */
  section: string;
  /** Ajustări de traseu făcute de mână (lipsă = automat). */
  route?: WireRoute;
}

export interface WireRoute {
  /** Marginea pe care trece firul între rânduri. */
  side?: 'L' | 'R';
  /**
   * Banda segmentului orizontal de la capătul A / B: 2k = canalul de cablu k, 2i+1 = spatele rândului i
   * (lipsă = canalul în care iese borna).
   */
  ba?: number;
  bb?: number;
  /** Decalajul față de mijlocul benzii, la capătul A / B (unități de desen). */
  ya?: number;
  yb?: number;
  /** Distanța în afară față de marginea tabloului; ≤ 0 = segmentul vertical trece prin spatele aparatelor. */
  x?: number;
  /** Fir îndoit de mână: punctele prin care trece curba (lipsă = traseu automat). */
  shape?: ShapePoint[];
}

/** Un punct al unui fir îndoit de mână: x față de marginea stângă a zonei cu aparate, y ca bandă + decalaj. */
export interface ShapePoint {
  x: number;
  band: number;
  off: number;
}

export interface Project {
  version: number;
  id: string;
  name: string;
  client: string;
  address: string;
  notes: string;
  supply: 'mono' | 'tri';
  rails: Rail[];
  wires: Wire[];
  createdAt: number;
  updatedAt: number;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`).slice(0, 18);

export function newRail(modules = 18): Rail {
  return { id: uid(), modules, busbarPoles: 0, devices: [] };
}

export function newProject(name = 'Tablou nou'): Project {
  const now = Date.now();
  return {
    version: SCHEMA_VERSION,
    id: uid(),
    name,
    client: '',
    address: '',
    notes: '',
    supply: 'mono',
    rails: [newRail(18), newRail(18)],
    wires: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function newDevice(family: FamilyId, x = 0): Device {
  const f = FAMILY_BY_ID[family];
  const params = { ...f.defaults };
  return {
    id: uid(),
    family,
    x,
    width: f.width(params),
    params,
    phase: 'L1',
    label: '',
    code: '',
    manufacturer: '',
  };
}

/** Încape un aparat de lățime `width` la poziția `x`? (fără suprapuneri, în limitele șinei) */
export function canPlace(rail: Rail, x: number, width: number, ignoreId?: string): boolean {
  if (!Number.isInteger(x) || x < 0 || x + width > rail.modules) return false;
  return rail.devices.every((d) => d.id === ignoreId || x + width <= d.x || d.x + d.width <= x);
}

/** Primul loc liber de la stânga, sau -1 dacă nu încape. */
export function firstFreeSlot(rail: Rail, width: number, ignoreId?: string): number {
  for (let x = 0; x + width <= rail.modules; x++) if (canPlace(rail, x, width, ignoreId)) return x;
  return -1;
}

/** Cel mai apropiat loc liber de poziția dorită (pentru „lipire” la tragere). */
export function nearestFreeSlot(rail: Rail, want: number, width: number, ignoreId?: string): number {
  let best = -1;
  for (let x = 0; x + width <= rail.modules; x++) {
    if (canPlace(rail, x, width, ignoreId) && (best < 0 || Math.abs(x - want) < Math.abs(best - want))) best = x;
  }
  return best;
}

export function usedModules(rail: Rail): number {
  return rail.devices.reduce((s, d) => s + d.width, 0);
}

export function findDevice(p: Project, id: string): { rail: Rail; device: Device } | undefined {
  for (const rail of p.rails) {
    const device = rail.devices.find((d) => d.id === id);
    if (device) return { rail, device };
  }
}

/** Verifică și completează un proiect importat (fișier JSON). Aruncă eroare dacă e invalid. */
export function parseProject(raw: unknown): Project {
  const p = raw as Partial<Project>;
  if (!p || typeof p !== 'object' || !Array.isArray(p.rails)) throw new Error('Fișierul nu este un proiect valid.');
  const rails: Rail[] = p.rails.map((r) => {
    if (!r || !Array.isArray(r.devices) || typeof r.modules !== 'number') throw new Error('Șină invalidă în fișier.');
    const devices = r.devices.filter((d) => d && FAMILY_BY_ID[d.family as FamilyId]).map((d) => ({
      id: String(d.id || uid()),
      family: d.family,
      x: Math.max(0, Math.floor(Number(d.x) || 0)),
      width: Math.max(1, Math.floor(Number(d.width) || 1)),
      params: { ...FAMILY_BY_ID[d.family].defaults, ...(d.params || {}) },
      phase: (['L1', 'L2', 'L3'].includes(d.phase) ? d.phase : 'L1') as Conductor,
      label: String(d.label ?? ''),
      code: String(d.code ?? ''),
      manufacturer: String(d.manufacturer ?? ''),
      ...(d.feedBottom === true ? { feedBottom: true } : {}),
    }));
    return {
      id: String(r.id || uid()),
      modules: Math.max(1, Math.floor(r.modules)),
      busbarPoles: Math.max(0, Math.min(4, Math.floor(Number(r.busbarPoles) || 0))),
      devices,
    };
  });
  const now = Date.now();
  const okRef = (t: unknown): t is TerminalRef =>
    !!t && typeof t === 'object' && typeof (t as TerminalRef).deviceId === 'string' &&
    ((t as TerminalRef).side === 'top' || (t as TerminalRef).side === 'bottom') && Number.isInteger((t as TerminalRef).index);
  const railOf = (id: string) => rails.findIndex((r) => r.devices.some((d) => d.id === id));
  const withRoute = (r?: WireRoute) => (r ? { route: r } : {});
  const wires: Wire[] = (Array.isArray(p.wires) ? p.wires : [])
    .filter((w) => w && okRef(w.a) && okRef(w.b))
    .map((w) => ({
      id: String(w.id || uid()),
      a: { deviceId: w.a.deviceId, side: w.a.side, index: w.a.index },
      b: { deviceId: w.b.deviceId, side: w.b.side, index: w.b.index },
      conductor: (['L1', 'L2', 'L3', 'N', 'PE'].includes(w.conductor) ? w.conductor : 'L1') as Conductor,
      section: String(w.section || '2.5'),
      ...withRoute(cleanRoute(w.route, railOf(w.a.deviceId))),
    }));
  const out: Project = {
    version: SCHEMA_VERSION,
    id: String(p.id || uid()),
    name: String(p.name || 'Proiect importat'),
    client: String(p.client ?? ''),
    address: String(p.address ?? ''),
    notes: String(p.notes ?? ''),
    supply: p.supply === 'tri' ? 'tri' : 'mono',
    rails,
    wires,
    createdAt: Number(p.createdAt) || now,
    updatedAt: Number(p.updatedAt) || now,
  };
  pruneWires(out);
  return out;
}

function cleanRoute(r: unknown, railA: number): WireRoute | undefined {
  if (!r || typeof r !== 'object') return;
  const src = r as WireRoute & { mode?: string };
  const out: WireRoute = {};
  if (src.side === 'L' || src.side === 'R') out.side = src.side;
  for (const k of ['ba', 'bb'] as const) if (Number.isInteger(src[k]) && src[k]! >= 0) out[k] = src[k];
  for (const k of ['ya', 'yb', 'x'] as const) if (Number.isFinite(src[k])) out[k] = Number(src[k]);
  if (Array.isArray(src.shape)) {
    const shape = src.shape
      .filter((q) => q && Number.isFinite(q.x) && Number.isInteger(q.band) && q.band >= 0 && Number.isFinite(q.off))
      .slice(0, 60)
      .map((q) => ({ x: Number(q.x), band: q.band, off: Number(q.off) }));
    if (shape.length) out.shape = shape;
  }
  // Fișiere vechi: „prin spate” = pe sub șina rândului de plecare
  if (src.mode === 'behind' && out.ba === undefined && railA >= 0) out.ba = 2 * railA + 1;
  return Object.keys(out).length ? out : undefined;
}

/** Borna e intrare (IN) sau ieșire (OUT) de alimentare? (doar pentru aparatele cu sens) */
export function terminalRole(d: Device, side: Side): 'IN' | 'OUT' | undefined {
  if (!FAMILY_BY_ID[d.family].flow) return;
  return (side === 'top') !== !!d.feedBottom ? 'IN' : 'OUT';
}

/** Ce conductor are o bornă (după familia, polii și faza aparatului). */
export function terminalConductor(p: Project, t: TerminalRef): Conductor | undefined {
  const hit = findDevice(p, t.deviceId);
  if (!hit) return;
  return FAMILY_BY_ID[hit.device.family].conductors(hit.device.params, hit.device.phase)[t.index];
}

export const sameTerminal = (x: TerminalRef, y: TerminalRef) =>
  x.deviceId === y.deviceId && x.side === y.side && x.index === y.index;

/** Scoate firele legate la aparate șterse sau la borne care nu mai există (ex. după schimbarea polilor). */
export function pruneWires(p: Project): void {
  p.wires = p.wires.filter((w) => terminalConductor(p, w.a) && terminalConductor(p, w.b) && !sameTerminal(w.a, w.b));
}

/** Firul leagă conductoare diferite (ex. fază cu nul)? */
export function wireMismatch(p: Project, w: Wire): boolean {
  const ca = terminalConductor(p, w.a);
  const cb = terminalConductor(p, w.b);
  return ca !== w.conductor || cb !== w.conductor;
}

/** Denumiri automate de tip Q1, Q2, K1... în ordinea de pe șine (stânga → dreapta, sus → jos). */
export function designations(p: Project): Map<string, string> {
  const counters: Record<string, number> = {};
  const out = new Map<string, string>();
  for (const rail of p.rails)
    for (const d of [...rail.devices].sort((a, b) => a.x - b.x)) {
      const tag = FAMILY_BY_ID[d.family].tag;
      counters[tag] = (counters[tag] ?? 0) + 1;
      out.set(d.id, `${tag}${counters[tag]}`);
    }
  return out;
}
