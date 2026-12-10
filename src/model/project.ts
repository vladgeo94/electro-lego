import { FAMILY_BY_ID, type FamilyId, type Params } from '../data/library';
import type { Conductor } from './conductors';

export const SCHEMA_VERSION = 1;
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
}

export interface Rail {
  id: string;
  modules: number;
  /** Bară pieptene pe șină (0 = fără). */
  busbarPoles: number;
  devices: Device[];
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
    }));
    return {
      id: String(r.id || uid()),
      modules: Math.max(1, Math.floor(r.modules)),
      busbarPoles: Math.max(0, Math.min(4, Math.floor(Number(r.busbarPoles) || 0))),
      devices,
    };
  });
  const now = Date.now();
  return {
    version: SCHEMA_VERSION,
    id: String(p.id || uid()),
    name: String(p.name || 'Proiect importat'),
    client: String(p.client ?? ''),
    address: String(p.address ?? ''),
    notes: String(p.notes ?? ''),
    supply: p.supply === 'tri' ? 'tri' : 'mono',
    rails,
    createdAt: Number(p.createdAt) || now,
    updatedAt: Number(p.updatedAt) || now,
  };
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
