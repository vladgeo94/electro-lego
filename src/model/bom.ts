import { FAMILY_BY_ID } from '../data/library';
import { CONDUCTORS } from './conductors';
import { type Project, usedModules } from './project';
import { wireTotals } from './wiring';

export interface BomLine {
  description: string;
  code: string;
  manufacturer: string;
  qty: number;
  unit: string;
  category: string;
}

/** Lista de materiale, făcută automat din tablou. */
export function buildBom(p: Project): BomLine[] {
  const lines = new Map<string, BomLine>();
  const add = (l: Omit<BomLine, 'qty'>, qty = 1) => {
    if (qty <= 0) return;
    const key = [l.category, l.description, l.code.trim().toLowerCase(), l.manufacturer.trim().toLowerCase()].join('|');
    const ex = lines.get(key);
    if (ex) ex.qty += qty;
    else lines.set(key, { ...l, qty });
  };

  for (const rail of p.rails) {
    for (const d of rail.devices) {
      const f = FAMILY_BY_ID[d.family];
      add({ category: f.group, description: f.describe(d.params), code: d.code.trim(), manufacturer: d.manufacturer.trim(), unit: 'buc.' });
    }
  }

  if (p.rails.length) {
    const maxMod = Math.max(...p.rails.map((r) => r.modules));
    add({ category: 'Carcasă', description: `Cofret ${p.rails.length} ${p.rails.length === 1 ? 'rând' : 'rânduri'} × ${maxMod} module`, code: '', manufacturer: '', unit: 'buc.' });
    for (const r of p.rails) add({ category: 'Carcasă', description: `Șină DIN 35 mm, ${r.modules} module (${(r.modules * 17.5).toFixed(0)} mm)`, code: '', manufacturer: '', unit: 'buc.' });
    for (const r of p.rails)
      if (r.busbarPoles > 0) add({ category: 'Conexiuni', description: `Bară pieptene ${r.busbarPoles}P, ${r.modules} module`, code: '', manufacturer: '', unit: 'buc.' });
    const free = p.rails.reduce((s, r) => s + Math.max(0, r.modules - usedModules(r)), 0);
    add({ category: 'Carcasă', description: 'Mască pentru module libere (1 modul)', code: '', manufacturer: '', unit: 'buc.' }, free);
  }

  for (const t of wireTotals(p)) {
    const c = CONDUCTORS[t.conductor];
    add(
      {
        category: 'Conductoare',
        description: `Conductor flexibil H07V-K (MYF) ${t.section.replace('.', ',')} mm², ${c.colorName} – ${t.count} ${t.count === 1 ? 'fir' : 'fire'} (estimat)`,
        code: '',
        manufacturer: '',
        unit: 'm',
      },
      t.meters,
    );
  }

  const order = ['Protecție', 'Comandă', 'Conexiuni', 'Semnalizare și măsură', 'Conductoare', 'Carcasă'];
  return [...lines.values()].sort(
    (a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.description.localeCompare(b.description, 'ro'),
  );
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV cu „;” și BOM UTF-8, ca să se deschidă corect în Excel (setări românești). */
export function bomToCsv(lines: BomLine[]): string {
  const rows = [['Nr.', 'Categorie', 'Denumire', 'Cod', 'Producător', 'Cantitate', 'UM']];
  lines.forEach((l, i) => rows.push([String(i + 1), l.category, l.description, l.code, l.manufacturer, String(l.qty).replace('.', ','), l.unit]));
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
