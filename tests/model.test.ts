import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { FAMILIES, FAMILY_BY_ID } from '../src/data/library';
import { conductorsFor } from '../src/model/conductors';
import { buildBom, bomToCsv } from '../src/model/bom';
import { canPlace, firstFreeSlot, nearestFreeSlot, newDevice, newProject, newRail, parseProject } from '../src/model/project';
import { deleteProject, listProjects, loadProject, saveProject } from '../src/storage';

describe('bibliotecă', () => {
  it('are 14 familii, fiecare cu valori implicite valide', () => {
    expect(FAMILIES).toHaveLength(14);
    for (const f of FAMILIES) {
      for (const p of f.params) expect(p.options, `${f.id}.${p.key}`).toContain(f.defaults[p.key]);
      expect(f.width(f.defaults)).toBeGreaterThanOrEqual(1);
      expect(f.describe(f.defaults).length).toBeGreaterThan(3);
    }
  });
  it('lățimi tipice', () => {
    expect(FAMILY_BY_ID.mcb.width({ ...FAMILY_BY_ID.mcb.defaults, poles: '1P' })).toBe(1);
    expect(FAMILY_BY_ID.mcb.width({ ...FAMILY_BY_ID.mcb.defaults, poles: '3P' })).toBe(3);
    expect(FAMILY_BY_ID.rcd.width({ ...FAMILY_BY_ID.rcd.defaults, poles: '4P' })).toBe(4);
  });
});

describe('conductoare', () => {
  it('monofazat pe L2', () => expect(conductorsFor('1P+N', 'L2')).toEqual(['L2', 'N']));
  it('trifazat cu nul', () => expect(conductorsFor('4P')).toEqual(['L1', 'L2', 'L3', 'N']));
  it('SPD are și PE', () => expect(FAMILY_BY_ID.spd.conductors({ poles: '1P+N' }, 'L1')).toEqual(['L1', 'N', 'PE']));
});

describe('șină DIN', () => {
  const rail = newRail(12);
  rail.devices.push({ ...newDevice('rcd', 0), width: 2 }, { ...newDevice('mcb', 4), width: 1 });
  it('nu permite suprapuneri sau ieșire din șină', () => {
    expect(canPlace(rail, 1, 1)).toBe(false);
    expect(canPlace(rail, 2, 2)).toBe(true);
    expect(canPlace(rail, 3, 2)).toBe(false);
    expect(canPlace(rail, 11, 2)).toBe(false);
    expect(canPlace(rail, -1, 1)).toBe(false);
  });
  it('ignoră aparatul mutat', () => expect(canPlace(rail, 1, 2, rail.devices[0].id)).toBe(true));
  it('găsește locuri libere', () => {
    expect(firstFreeSlot(rail, 2)).toBe(2);
    expect(firstFreeSlot(rail, 7)).toBe(5);
    expect(firstFreeSlot(rail, 8)).toBe(-1);
    expect(nearestFreeSlot(rail, 4, 1)).toBe(3);
  });
});

describe('listă de materiale', () => {
  it('grupează aparate identice și numără masca', () => {
    const p = newProject();
    p.rails = [newRail(12)];
    p.rails[0].busbarPoles = 2;
    const a = newDevice('mcb', 2);
    const b = { ...newDevice('mcb', 4), code: 'X1' };
    const c = newDevice('mcb', 6);
    p.rails[0].devices.push(newDevice('rcd', 0), a, b, c);
    const bom = buildBom(p);
    const mcb = bom.filter((l) => l.description.startsWith('Întrerupător automat 1P+N'));
    expect(mcb.map((l) => l.qty).sort()).toEqual([1, 2]);
    expect(bom.find((l) => l.description.startsWith('Mască'))?.qty).toBe(12 - 8);
    expect(bom.find((l) => l.description.startsWith('Bară pieptene'))?.qty).toBe(1);
    expect(bom.find((l) => l.description.startsWith('Cofret'))?.description).toBe('Cofret 1 rând × 12 module');
    const csv = bomToCsv(bom);
    expect(csv.startsWith('﻿Nr.;')).toBe(true);
    expect(csv).toContain('X1');
  });
});

describe('salvare', () => {
  it('salvează, listează, încarcă și șterge', async () => {
    const p = newProject('Apartament 2 camere');
    p.rails[0].devices.push(newDevice('mcb', 0));
    await saveProject(p);
    expect((await listProjects()).map((s) => s.name)).toContain('Apartament 2 camere');
    const back = await loadProject(p.id);
    expect(back?.rails[0].devices[0].family).toBe('mcb');
    await deleteProject(p.id);
    expect(await loadProject(p.id)).toBeUndefined();
  });
  it('respinge fișiere invalide și repară câmpuri lipsă', () => {
    expect(() => parseProject({ foo: 1 })).toThrow();
    const p = parseProject({ rails: [{ modules: 12, devices: [{ family: 'rcd', x: 0, width: 2 }, { family: 'necunoscut' }] }] });
    expect(p.rails[0].devices).toHaveLength(1);
    expect(p.rails[0].devices[0].params.idn).toBe('30');
  });
});
