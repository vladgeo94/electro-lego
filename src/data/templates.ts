import { type Project, newDevice, newProject, newRail } from '../model/project';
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
  return p;
}
