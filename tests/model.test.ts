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

import { apartmentTemplate } from '../src/data/templates';
import { pruneWires, wireMismatch } from '../src/model/project';
import { routeWires, terminalPos, wireTotals } from '../src/model/wiring';
import { DUCT, ductTop } from '../src/model/layout';

describe('fire', () => {
  it('exemplul are fire valide, fără greșeli', () => {
    const p = apartmentTemplate();
    expect(p.wires.length).toBe(12);
    expect(p.wires.filter((w) => wireMismatch(p, w))).toHaveLength(0);
  });
  it('traseele sunt în unghi drept și trec prin canale', () => {
    const p = apartmentTemplate();
    const routes = routeWires(p);
    expect(routes.size).toBe(p.wires.length);
    for (const r of routes.values()) {
      if (r.via !== 'duct') continue;
      for (let i = 1; i < r.points.length; i++) {
        const [a, b] = [r.points[i - 1], r.points[i]];
        expect(a.x === b.x || a.y === b.y).toBe(true);
      }
      // al doilea punct e în interiorul unui canal
      const y = r.points[1].y;
      const k = [0, 1, 2].find((k) => y > ductTop(k) && y < ductTop(k) + DUCT);
      expect(k).toBeDefined();
      expect(r.lengthMm).toBeGreaterThan(0);
    }
  });
  it('firele paralele din același canal nu se suprapun', () => {
    const p = apartmentTemplate();
    const routes = [...routeWires(p).values()];
    const ys = routes.filter((r) => r.points.length === 4 && r.via === 'duct').map((r) => r.points[1].y);
    // fire diferite pe același traseu orizontal trebuie să aibă benzi diferite
    expect(new Set(ys).size).toBeGreaterThan(1);
  });
  it('borna de sus iese în canalul de deasupra, cea de jos în cel de dedesubt', () => {
    const p = apartmentTemplate();
    const d = p.rails[1].devices[0];
    expect(terminalPos(p, { deviceId: d.id, side: 'top', index: 0 })?.duct).toBe(1);
    expect(terminalPos(p, { deviceId: d.id, side: 'bottom', index: 0 })?.duct).toBe(2);
    expect(terminalPos(p, { deviceId: d.id, side: 'top', index: 5 })).toBeUndefined();
  });
  it('ștergerea unui aparat scoate firele lui', () => {
    const p = apartmentTemplate();
    p.rails[0].devices.shift(); // generalul
    pruneWires(p);
    expect(p.wires.length).toBe(5);
  });
  it('marchează fază legată cu nul', () => {
    const p = apartmentTemplate();
    const w = p.wires[0];
    w.b = { ...w.b, index: 1 };
    expect(wireMismatch(p, w)).toBe(true);
  });
  it('lista de materiale conține metri de conductor pe culori', () => {
    const p = apartmentTemplate();
    const t = wireTotals(p);
    expect(t.map((x) => `${x.conductor}-${x.section}`).sort()).toEqual(['L1-10', 'L1-6', 'N-10', 'N-2.5', 'N-6', 'PE-6'].sort());
    for (const x of t) expect(x.meters * 2).toBe(Math.round(x.meters * 2));
    const bom = buildBom(p);
    const line = bom.find((l) => l.description.includes('10 mm², maro'));
    expect(line?.unit).toBe('m');
    expect(bomToCsv(bom)).toMatch(/H07V-K.*;\d+(,5)?;m/);
  });
  it('importul păstrează firele și scoate pe cele invalide', () => {
    const p = apartmentTemplate();
    const raw = JSON.parse(JSON.stringify(p));
    raw.wires.push({ a: { deviceId: 'nu-exista', side: 'top', index: 0 }, b: raw.wires[0].b, conductor: 'L1' });
    expect(parseProject(raw).wires).toHaveLength(12);
    delete raw.wires;
    expect(parseProject(raw).wires).toEqual([]);
  });
});

describe('trasee ajustabile', () => {
  it('firele dintre rânduri se împart pe ambele margini', () => {
    const p = apartmentTemplate();
    const sides = [...routeWires(p).values()].filter((r) => r.side).map((r) => r.side);
    const l = sides.filter((s) => s === 'L').length;
    const r = sides.filter((s) => s === 'R').length;
    expect(l + r).toBeGreaterThan(2);
    expect(Math.abs(l - r)).toBeLessThanOrEqual(1);
  });
  it('respectă marginea și poziția alese de mână', () => {
    const p = apartmentTemplate();
    const w = p.wires.find((x) => routeWires(p).get(x.id)?.side)!;
    w.route = { side: 'R', x: 18, ya: -10 };
    const r = routeWires(p).get(w.id)!;
    expect(r.side).toBe('R');
    const { innerW } = boardSizeOf(p.rails);
    expect(r.points[2].x).toBe(46 + innerW + 18);
    expect(r.points[1].y).toBe(ductTop(terminalPos(p, w.a)!.duct) + DUCT / 2 - 10);
  });
  it('alte fire se feresc de un fir mutat de mână', () => {
    const p = apartmentTemplate();
    const same = [...routeWires(p).entries()].filter(([, r]) => r.points.length === 4 && r.via === 'duct');
    const [id] = same[0];
    const auto = routeWires(p);
    const w = p.wires.find((x) => x.id === id)!;
    w.route = { ya: auto.get(id)!.points[1].y - (ductTop(terminalPos(p, w.a)!.duct) + DUCT / 2) };
    const after = routeWires(p);
    expect(after.get(id)!.points[1].y).toBe(auto.get(id)!.points[1].y);
  });
  it('importul păstrează ajustările valide', () => {
    const p = apartmentTemplate();
    p.wires[0].route = { side: 'L', x: 13 };
    const raw = JSON.parse(JSON.stringify(p));
    raw.wires[1].route = { side: 'X', ya: 'abc' };
    const back = parseProject(raw);
    expect(back.wires[0].route).toEqual({ side: 'L', x: 13 });
    expect(back.wires[1].route).toBeUndefined();
  });
});

import { boardSize as boardSizeOf } from '../src/model/layout';

describe('fire prin spate și borne multiple', () => {
  it('blocul de borne are câte o bornă pe fiecare șurub, sus și jos', () => {
    const p = apartmentTemplate();
    const bar = p.rails[1].devices.find((d) => d.family === 'terminal')!;
    expect(FAMILY_BY_ID.terminal.conductors(bar.params, 'L1')).toHaveLength(8);
    const a = terminalPos(p, { deviceId: bar.id, side: 'top', index: 0 })!;
    const b = terminalPos(p, { deviceId: bar.id, side: 'top', index: 7 })!;
    expect(b.x).toBeGreaterThan(a.x);
    expect(terminalPos(p, { deviceId: bar.id, side: 'bottom', index: 7 })!.y).toBeGreaterThan(a.y);
    expect(terminalPos(p, { deviceId: bar.id, side: 'top', index: 8 })).toBeUndefined();
  });
  it('micșorarea blocului scoate firele de pe bornele dispărute', () => {
    const p = apartmentTemplate();
    const bar = p.rails[1].devices.find((d) => d.family === 'terminal' && d.params.kind === 'N')!;
    bar.params.count = '2';
    pruneWires(p);
    expect(p.wires.some((w) => w.a.deviceId === bar.id && w.a.index >= 2)).toBe(false);
  });
  it('firul prin spate trece pe sub șina rândului 2', () => {
    const p = apartmentTemplate();
    const routes = routeWires(p);
    const behind = p.wires.filter((w) => w.route?.ba === 3);
    expect(behind).toHaveLength(2);
    const ys = behind.map((w) => routes.get(w.id)!.points[1].y);
    for (const w of behind) {
      const r = routes.get(w.id)!;
      expect(r.via).toBe('behind');
      expect(r.parts.some((x) => x.behind)).toBe(true);
      expect(Math.abs(r.points[1].y - railMid(1))).toBeLessThanOrEqual(BEHIND_MAX_OFF);
    }
    expect(ys[0]).not.toBe(ys[1]); // nu se suprapun
    behind[0].route = { ba: 3, ya: -30 };
    expect(routeWires(p).get(behind[0].id)!.points[1].y).toBe(railMid(1) - 30);
  });
  it('un segment tras de mână merge oriunde: din canal în spate și înapoi', () => {
    const p = apartmentTemplate();
    const w = p.wires.find((x) => routeWires(p).get(x.id)!.via === 'duct' && !routeWires(p).get(x.id)!.side)!;
    // tras în spatele rândului 1
    const at = placeY(railMid(0) + 12, p.rails.length);
    expect(at).toEqual({ band: 1, off: 10 });
    w.route = { ba: at.band, ya: at.off };
    let r = routeWires(p).get(w.id)!;
    expect(r.points[1].y).toBe(railMid(0) + 10);
    expect(r.via).not.toBe('duct');
    expect(r.parts.some((x) => x.behind)).toBe(true);
    // înapoi în canalul de jos
    const back = placeY(ductTop(2) + DUCT / 2, p.rails.length);
    expect(back.band).toBe(4);
    w.route = { ba: back.band, ya: back.off };
    r = routeWires(p).get(w.id)!;
    expect(r.points[1].y).toBe(ductTop(2) + DUCT / 2);
  });
  it('segmentul vertical se poate trage pe cealaltă margine sau prin spatele aparatelor', () => {
    const p = apartmentTemplate();
    const { innerW } = boardSizeOf(p.rails);
    expect(placeX(46 + innerW + 20, innerW)).toEqual({ side: 'R', off: 20 });
    const inside = placeX(46 + 100, innerW);
    expect(inside.side).toBe('L');
    expect(inside.off).toBe(-100);
    const w = p.wires.find((x) => routeWires(p).get(x.id)?.side)!;
    w.route = { side: inside.side, x: inside.off };
    const r = routeWires(p).get(w.id)!;
    expect(r.points[2].x).toBe(146);
    expect(r.parts.some((x) => x.behind)).toBe(true);
  });
  it('fișierele vechi cu „prin spate” se citesc corect', () => {
    const p = apartmentTemplate();
    const raw = JSON.parse(JSON.stringify(p));
    raw.version = 2;
    for (const w of raw.wires) if (w.route?.ba === 3) w.route = { mode: 'behind', ya: 5 };
    const back = parseProject(raw);
    expect(back.wires.filter((w) => w.route?.ba === 3 && w.route.ya === 5)).toHaveLength(2);
  });
});

import { BEHIND_MAX_OFF, placeX, placeY, railMid } from '../src/model/wiring';
