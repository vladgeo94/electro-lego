import { type Project, type Side, newDevice, newProject, newRail, terminalConductor, uid } from '../model/project';
import type { FamilyId, Params } from './library';
import { FAMILY_BY_ID } from './library';

type Item = [FamilyId, Params, string];

/**
 * Exemplu de pornire pentru un apartament (orientativ).
 * Valorile NU sunt verificate față de I7: proiectantul le confirmă pentru fiecare caz.
 */
export function apartmentTemplate(): Project {
  const p = newProject('Apartament – exemplu');
  p.notes = 'Exemplu orientativ. Verificați secțiunile, protecțiile și diferențialele conform I7 pentru fiecare lucrare.';
  const rows: Item[][] = [
    [
      ['isolator', { poles: '2P', in: '40' }, 'General'],
      ['spd', { class: 'T2', poles: '1P+N', uc: '275', imax: '40' }, 'Descărcător'],
      ['rcd', { poles: '2P', in: '40', idn: '30', type: 'A' }, 'Diferențial prize'],
      ['mcb', { poles: '1P+N', curve: 'C', in: '16', icn: '6' }, 'Prize camere'],
      ['mcb', { poles: '1P+N', curve: 'C', in: '16', icn: '6' }, 'Prize bucătărie'],
      ['mcb', { poles: '1P+N', curve: 'C', in: '16', icn: '6' }, 'Mașină spălat'],
    ],
    [
      ['mcb', { poles: '1P+N', curve: 'B', in: '10', icn: '6' }, 'Iluminat'],
      ['rcbo', { poles: '1P+N', curve: 'C', in: '16', idn: '30', type: 'A' }, 'Baie'],
      ['mcb', { poles: '1P+N', curve: 'C', in: '16', icn: '6' }, 'Aer condiționat'],
      ['mcb', { poles: '1P+N', curve: 'C', in: '20', icn: '6' }, 'Plită'],
      ['terminal', { kind: 'N', section: '16', count: '8' }, 'Bară N'],
      ['terminal', { kind: 'PE', section: '16', count: '8' }, 'Bară PE'],
    ],
  ];
  p.rails = rows.map((items) => {
    const rail = newRail(18);
    let x = 0;
    for (const [fam, params, label] of items) {
      const d = newDevice(fam, x);
      d.params = { ...FAMILY_BY_ID[fam].defaults, ...params };
      d.width = FAMILY_BY_ID[fam].width(d.params);
      d.label = label;
      rail.devices.push(d);
      x += d.width;
    }
    return rail;
  });
  p.rails[0].busbarPoles = 2;

  // Câteva fire de exemplu: generalul alimentează descărcătorul, diferențialul și rândul 2
  const [r0, r1] = p.rails.map((r) => r.devices);
  const wire = (a: [string, Side, number], b: [string, Side, number], section: string, behind = false) => {
    const ta = { deviceId: a[0], side: a[1], index: a[2] };
    const tb = { deviceId: b[0], side: b[1], index: b[2] };
    p.wires.push({
      id: uid(),
      a: ta,
      b: tb,
      conductor: terminalConductor(p, ta) ?? 'L1',
      section,
      // banda 3 = spatele rândului 2
      ...(behind ? { route: { ba: 3 } } : {}),
    });
  };
  const [gen, spd, rcd] = r0;
  const [ilum, baie, ac, plita, barN, barPE] = r1;
  wire([gen.id, 'bottom', 0], [rcd.id, 'top', 0], '10');
  wire([gen.id, 'bottom', 1], [rcd.id, 'top', 1], '10');
  wire([gen.id, 'bottom', 0], [spd.id, 'top', 0], '6');
  wire([gen.id, 'bottom', 1], [spd.id, 'top', 1], '6');
  wire([spd.id, 'bottom', 2], [barPE.id, 'top', 0], '6');
  wire([gen.id, 'bottom', 0], [ilum.id, 'top', 0], '6');
  wire([gen.id, 'bottom', 0], [baie.id, 'top', 0], '6');
  wire([gen.id, 'bottom', 1], [barN.id, 'top', 0], '6');
  wire([barN.id, 'bottom', 0], [ilum.id, 'top', 1], '2.5');
  wire([barN.id, 'bottom', 1], [baie.id, 'top', 1], '2.5');
  // Nulurile pentru aer condiționat și plită trec prin spatele aparatelor, pe sub șină
  wire([barN.id, 'bottom', 2], [ac.id, 'top', 1], '2.5', true);
  wire([barN.id, 'bottom', 3], [plita.id, 'top', 1], '2.5', true);
  return p;
}
