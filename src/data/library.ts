import { type Conductor, type Poles, POLE_COUNT, conductorsFor } from '../model/conductors';
import { BLOCK_BOT_Y, BLOCK_TOP_Y } from '../model/layout';

export type Params = Record<string, string>;

export interface ParamDef {
  key: string;
  label: string;
  options: string[];
  unit?: string;
}

export type Glyph =
  | 'lever'
  | 'lever-test'
  | 'spd'
  | 'fuse'
  | 'contactor'
  | 'relay'
  | 'timer'
  | 'clock'
  | 'terminal'
  | 'lamp'
  | 'socket'
  | 'meter';

export type FamilyId =
  | 'mcb'
  | 'rcd'
  | 'rcbo'
  | 'spd'
  | 'isolator'
  | 'fuse'
  | 'contactor'
  | 'relay'
  | 'timer'
  | 'clock'
  | 'terminal'
  | 'lamp'
  | 'socket'
  | 'meter';

export interface Family {
  id: FamilyId;
  /** Numele complet, în română. */
  name: string;
  /** Prescurtarea folosită pe aparat și în listă. */
  short: string;
  /** Litera de identificare în schemă (Q, F, K...). */
  tag: string;
  /** Explicație pe înțelesul tuturor. */
  hint: string;
  group: 'Protecție' | 'Comandă' | 'Conexiuni' | 'Semnalizare și măsură';
  color: string;
  glyph: Glyph;
  params: ParamDef[];
  defaults: Params;
  /** Lățimea implicită, în module (1 modul = 17,5 mm). */
  width(p: Params): number;
  /** O bornă pentru fiecare conductor, sus și jos. */
  conductors(p: Params, phase: Conductor): Conductor[];
  /** Aparatul are intrare (IN) și ieșire (OUT) pentru alimentare. */
  flow?: true;
  /** Înălțimea bornelor (sus, jos), dacă nu sunt la marginile aparatului. */
  terminalRows?: [number, number];
  /** Text scurt scris pe aparat (ex. „C16”). */
  rating(p: Params): string;
  /** Descriere pentru lista de materiale. */
  describe(p: Params): string;
}

const IN_MCB = ['6', '10', '13', '16', '20', '25', '32', '40', '50', '63'];
const IN_MAIN = ['25', '32', '40', '63', '80', '100', '125'];
const IDN = ['10', '30', '100', '300', '500'];
const RCD_TYPE = ['AC', 'A', 'F', 'B'];
const CURVES = ['B', 'C', 'D'];

const poles = (p: Params) => (p.poles as Poles) || '1P';
const byPoles = (p: Params, phase: Conductor) => conductorsFor(poles(p), phase);
const poleWidth = (p: Params) => POLE_COUNT[poles(p)];

export const FAMILIES: Family[] = [
  {
    id: 'mcb',
    flow: true,
    name: 'Întrerupător automat',
    short: 'MCB',
    tag: 'Q',
    hint: 'Siguranța automată: oprește curentul la suprasarcină sau scurtcircuit.',
    group: 'Protecție',
    color: '#1f3a5f',
    glyph: 'lever',
    params: [
      { key: 'poles', label: 'Poli', options: ['1P', '1P+N', '2P', '3P', '3P+N', '4P'] },
      { key: 'curve', label: 'Curbă', options: CURVES },
      { key: 'in', label: 'Curent nominal', options: IN_MCB, unit: 'A' },
      { key: 'icn', label: 'Putere de rupere', options: ['4.5', '6', '10'], unit: 'kA' },
    ],
    defaults: { poles: '1P+N', curve: 'C', in: '16', icn: '6' },
    width: (p) => (p.poles === '1P+N' ? 2 : poleWidth(p)),
    conductors: byPoles,
    rating: (p) => `${p.curve}${p.in}`,
    describe: (p) => `Întrerupător automat ${p.poles} ${p.curve}${p.in} ${p.icn}kA`,
  },
  {
    id: 'rcd',
    flow: true,
    name: 'Întrerupător diferențial',
    short: 'RCD',
    tag: 'Q',
    hint: 'Diferențialul: oprește curentul când „fuge” spre pământ (protejează oamenii).',
    group: 'Protecție',
    color: '#2b6c8f',
    glyph: 'lever-test',
    params: [
      { key: 'poles', label: 'Poli', options: ['2P', '4P'] },
      { key: 'in', label: 'Curent nominal', options: IN_MAIN, unit: 'A' },
      { key: 'idn', label: 'Sensibilitate IΔn', options: IDN, unit: 'mA' },
      { key: 'type', label: 'Tip', options: RCD_TYPE },
    ],
    defaults: { poles: '2P', in: '40', idn: '30', type: 'A' },
    width: poleWidth,
    conductors: byPoles,
    rating: (p) => `${p.in}A ${p.idn}mA`,
    describe: (p) => `Întrerupător diferențial ${p.poles} ${p.in}A ${p.idn}mA tip ${p.type}`,
  },
  {
    id: 'rcbo',
    flow: true,
    name: 'Întrerupător automat cu diferențial',
    short: 'RCBO',
    tag: 'Q',
    hint: 'Siguranță automată și diferențial într-un singur aparat.',
    group: 'Protecție',
    color: '#3d5a80',
    glyph: 'lever-test',
    params: [
      { key: 'poles', label: 'Poli', options: ['1P+N', '3P+N'] },
      { key: 'curve', label: 'Curbă', options: CURVES },
      { key: 'in', label: 'Curent nominal', options: IN_MCB, unit: 'A' },
      { key: 'idn', label: 'Sensibilitate IΔn', options: IDN, unit: 'mA' },
      { key: 'type', label: 'Tip', options: RCD_TYPE },
    ],
    defaults: { poles: '1P+N', curve: 'C', in: '16', idn: '30', type: 'A' },
    width: (p) => (p.poles === '3P+N' ? 4 : 2),
    conductors: byPoles,
    rating: (p) => `${p.curve}${p.in} ${p.idn}mA`,
    describe: (p) => `Întrerupător automat cu diferențial ${p.poles} ${p.curve}${p.in} ${p.idn}mA tip ${p.type}`,
  },
  {
    id: 'spd',
    name: 'Descărcător de supratensiune',
    short: 'SPD',
    tag: 'F',
    hint: 'Descărcătorul: apără aparatele de vârfurile de tensiune (de ex. de la trăsnete).',
    group: 'Protecție',
    color: '#8a5a12',
    glyph: 'spd',
    params: [
      { key: 'class', label: 'Clasă', options: ['T1', 'T1+T2', 'T2', 'T3'] },
      { key: 'poles', label: 'Poli', options: ['1P', '1P+N', '2P', '3P', '3P+N', '4P'] },
      { key: 'uc', label: 'Tensiune Uc', options: ['275', '320', '385', '440'], unit: 'V' },
      { key: 'imax', label: 'Curent Imax', options: ['20', '40', '65'], unit: 'kA' },
    ],
    defaults: { class: 'T2', poles: '1P+N', uc: '275', imax: '40' },
    width: poleWidth,
    conductors: (p, ph) => [...byPoles(p, ph), 'PE'],
    rating: (p) => p.class,
    describe: (p) => `Descărcător supratensiune ${p.class} ${p.poles} Uc ${p.uc}V Imax ${p.imax}kA`,
  },
  {
    id: 'isolator',
    flow: true,
    name: 'Separator de sarcină',
    short: 'SEP',
    tag: 'Q',
    hint: 'Întrerupătorul general fără protecție: taie tot tabloul dintr-o mișcare.',
    group: 'Protecție',
    color: '#9b2226',
    glyph: 'lever',
    params: [
      { key: 'poles', label: 'Poli', options: ['1P', '2P', '3P', '4P'] },
      { key: 'in', label: 'Curent nominal', options: IN_MAIN, unit: 'A' },
    ],
    defaults: { poles: '2P', in: '63' },
    width: poleWidth,
    conductors: byPoles,
    rating: (p) => `${p.in}A`,
    describe: (p) => `Separator de sarcină ${p.poles} ${p.in}A`,
  },
  {
    id: 'fuse',
    flow: true,
    name: 'Separator cu siguranță fuzibilă',
    short: 'FUZ',
    tag: 'F',
    hint: 'Suport cu siguranță fuzibilă (cartuș), care se schimbă după ce se arde.',
    group: 'Protecție',
    color: '#6b4f3a',
    glyph: 'fuse',
    params: [
      { key: 'poles', label: 'Poli', options: ['1P', '1P+N', '2P', '3P', '3P+N', '4P'] },
      { key: 'size', label: 'Cartuș', options: ['8x32', '10x38', '14x51', '22x58'], unit: 'mm' },
      { key: 'in', label: 'Curent fuzibil', options: ['2', '4', '6', '10', '16', '20', '25', '32', '50', '63'], unit: 'A' },
      { key: 'gl', label: 'Caracteristică', options: ['gG', 'aM', 'gPV'] },
    ],
    defaults: { poles: '1P', size: '10x38', in: '10', gl: 'gG' },
    width: (p) => (p.poles === '1P+N' ? 2 : poleWidth(p)),
    conductors: byPoles,
    rating: (p) => `${p.in}A ${p.gl}`,
    describe: (p) => `Separator portsiguranță ${p.poles} ${p.size} cu fuzibil ${p.in}A ${p.gl}`,
  },
  {
    id: 'contactor',
    flow: true,
    name: 'Contactor modular',
    short: 'K',
    tag: 'K',
    hint: 'Un întrerupător comandat de la distanță: bobina trage și închide contactele.',
    group: 'Comandă',
    color: '#386641',
    glyph: 'contactor',
    params: [
      { key: 'contacts', label: 'Contacte', options: ['1NO', '2NO', '1NO+1NC', '2NC', '3NO', '4NO', '3NO+1NC', '2NO+2NC'] },
      { key: 'in', label: 'Curent AC-1', options: ['16', '20', '25', '40', '63'], unit: 'A' },
      { key: 'coil', label: 'Bobină', options: ['24 V c.a.', '230 V c.a.', '24 V c.c.'] },
    ],
    defaults: { contacts: '2NO', in: '25', coil: '230 V c.a.' },
    width: (p) => {
      const four = /^(3|4)NO|2NO\+2NC/.test(p.contacts);
      const big = Number(p.in) >= 40;
      return big ? (four ? 3 : 2) : four ? 2 : 1;
    },
    conductors: (p, ph) => (/^(3|4)NO|3NO\+1NC|2NO\+2NC/.test(p.contacts) ? ['L1', 'L2', 'L3', 'N'] : [ph, 'N']),
    rating: (p) => `${p.in}A`,
    describe: (p) => `Contactor modular ${p.contacts} ${p.in}A bobină ${p.coil}`,
  },
  {
    id: 'relay',
    flow: true,
    name: 'Releu',
    short: 'REL',
    tag: 'K',
    hint: 'Releu de comandă: pas cu pas, de prioritate sau de supraveghere a tensiunii.',
    group: 'Comandă',
    color: '#6a994e',
    glyph: 'relay',
    params: [
      { key: 'kind', label: 'Tip', options: ['Pas cu pas (bistabil)', 'Monostabil', 'Supraveghere tensiune', 'Prioritate sarcină'] },
      { key: 'coil', label: 'Alimentare', options: ['12 V', '24 V', '230 V'] },
      { key: 'contacts', label: 'Contacte', options: ['1NO', '2NO', '1CO', '2CO'] },
    ],
    defaults: { kind: 'Pas cu pas (bistabil)', coil: '230 V', contacts: '1NO' },
    width: (p) => (p.kind === 'Supraveghere tensiune' ? 2 : 1),
    conductors: (_p, ph) => [ph, 'N'],
    rating: (p) => p.contacts,
    describe: (p) => `Releu ${p.kind.toLowerCase()} ${p.contacts} ${p.coil}`,
  },
  {
    id: 'timer',
    flow: true,
    name: 'Releu de timp',
    short: 'KT',
    tag: 'KT',
    hint: 'Pornește sau oprește ceva după un timp reglat (ex. lumina pe scară).',
    group: 'Comandă',
    color: '#a7c957',
    glyph: 'timer',
    params: [
      { key: 'fn', label: 'Funcție', options: ['Temporizare la anclanșare', 'Temporizare la declanșare', 'Intermitent', 'Multifuncție', 'Automat de scară'] },
      { key: 'range', label: 'Domeniu', options: ['0,1 s–10 min', '1 s–1 h', '0,1 s–100 h'] },
      { key: 'coil', label: 'Alimentare', options: ['12–240 V c.a./c.c.', '230 V'] },
    ],
    defaults: { fn: 'Multifuncție', range: '0,1 s–100 h', coil: '12–240 V c.a./c.c.' },
    width: () => 1,
    conductors: (_p, ph) => [ph, 'N'],
    rating: () => 'T',
    describe: (p) => `Releu de timp ${p.fn.toLowerCase()} ${p.range}`,
  },
  {
    id: 'clock',
    name: 'Ceas programator',
    short: 'CP',
    tag: 'KT',
    hint: 'Pornește și oprește circuite la ore fixe (boiler, iluminat exterior).',
    group: 'Comandă',
    color: '#bc6c25',
    glyph: 'clock',
    params: [
      { key: 'kind', label: 'Tip', options: ['Analogic zilnic', 'Digital săptămânal', 'Astronomic'] },
      { key: 'channels', label: 'Canale', options: ['1', '2'] },
    ],
    defaults: { kind: 'Digital săptămânal', channels: '1' },
    width: (p) => (p.kind === 'Analogic zilnic' ? 3 : p.channels === '2' ? 2 : 1),
    conductors: (_p, ph) => [ph, 'N'],
    rating: (p) => (p.kind === 'Astronomic' ? 'ASTRO' : '24h'),
    describe: (p) => `Ceas programator ${p.kind.toLowerCase()} ${p.channels} canal${p.channels === '1' ? '' : 'e'}`,
  },
  {
    id: 'terminal',
    name: 'Bloc de borne',
    short: 'X',
    tag: 'X',
    hint: 'Borne pe șină: aici se leagă nulurile, împământarea sau plecările.',
    group: 'Conexiuni',
    color: '#5c677d',
    glyph: 'terminal',
    params: [
      { key: 'kind', label: 'Conductor', options: ['PE', 'N', 'L1', 'L2', 'L3'] },
      { key: 'section', label: 'Secțiune maximă', options: ['2.5', '4', '6', '10', '16', '25', '35'], unit: 'mm²' },
      { key: 'count', label: 'Număr borne', options: ['1', '2', '3', '4', '6', '8', '12'] },
    ],
    defaults: { kind: 'PE', section: '4', count: '6' },
    width: (p) => Math.max(1, Math.ceil((Number(p.count) * 6) / 17.5)),
    // Fiecare șurub e o bornă în care se poate lega un fir
    conductors: (p) => Array.from({ length: Math.max(1, Number(p.count) || 1) }, () => (p.kind as Conductor) || 'PE'),
    terminalRows: [BLOCK_TOP_Y, BLOCK_BOT_Y],
    rating: (p) => `${p.kind} ${p.section}`,
    describe: (p) => `Borne ${p.kind} ${p.section} mm² (${p.count} buc.)`,
  },
  {
    id: 'lamp',
    name: 'Lampă de semnalizare',
    short: 'H',
    tag: 'H',
    hint: 'Beculeț care arată că e tensiune pe fază.',
    group: 'Semnalizare și măsură',
    color: '#e09f3e',
    glyph: 'lamp',
    params: [
      { key: 'count', label: 'Lămpi', options: ['1', '3'] },
      { key: 'color', label: 'Culoare', options: ['Verde', 'Roșu', 'Galben', 'Alb', 'R-G-V (3 faze)'] },
      { key: 'voltage', label: 'Tensiune', options: ['230 V', '24 V'] },
    ],
    defaults: { count: '1', color: 'Verde', voltage: '230 V' },
    width: () => 1,
    conductors: (p, ph) => (p.count === '3' ? ['L1', 'L2', 'L3', 'N'] : [ph, 'N']),
    rating: (p) => (p.count === '3' ? '3×' : '●'),
    describe: (p) => `Lampă de semnalizare ${p.count === '3' ? 'triplă ' : ''}${p.color.toLowerCase()} ${p.voltage}`,
  },
  {
    id: 'socket',
    name: 'Priză pe șină',
    short: 'XS',
    tag: 'XS',
    hint: 'Priză în tablou, pentru unelte sau un router.',
    group: 'Semnalizare și măsură',
    color: '#7d8597',
    glyph: 'socket',
    params: [{ key: 'in', label: 'Curent', options: ['10', '16'], unit: 'A' }],
    defaults: { in: '16' },
    width: () => 3,
    conductors: (_p, ph) => [ph, 'N', 'PE'],
    rating: (p) => `${p.in}A`,
    describe: (p) => `Priză modulară Schuko ${p.in}A`,
  },
  {
    id: 'meter',
    flow: true,
    name: 'Contor / analizor',
    short: 'P',
    tag: 'P',
    hint: 'Măsoară energia consumată (kWh) sau tensiunea și curentul.',
    group: 'Semnalizare și măsură',
    color: '#0f4c5c',
    glyph: 'meter',
    params: [
      { key: 'kind', label: 'Tip', options: ['Contor monofazat', 'Contor trifazat', 'Voltmetru', 'Ampermetru', 'Analizor rețea'] },
      { key: 'in', label: 'Curent maxim', options: ['5', '32', '45', '65', '80', '100'], unit: 'A' },
      { key: 'comm', label: 'Comunicație', options: ['Fără', 'Modbus RS485', 'Impuls S0'] },
    ],
    defaults: { kind: 'Contor monofazat', in: '45', comm: 'Fără' },
    width: (p) => (p.kind === 'Contor trifazat' || p.kind === 'Analizor rețea' ? 4 : p.kind === 'Contor monofazat' ? 1 : 2),
    conductors: (p, ph) =>
      p.kind === 'Contor trifazat' || p.kind === 'Analizor rețea' ? ['L1', 'L2', 'L3', 'N'] : [ph, 'N'],
    rating: (p) => (p.kind.startsWith('Contor') ? 'kWh' : p.kind === 'Voltmetru' ? 'V' : p.kind === 'Ampermetru' ? 'A' : 'PQ'),
    describe: (p) => `${p.kind} ${p.in}A${p.comm === 'Fără' ? '' : ', ' + p.comm}`,
  },
];

export const FAMILY_BY_ID: Record<FamilyId, Family> = Object.fromEntries(
  FAMILIES.map((f) => [f.id, f]),
) as Record<FamilyId, Family>;

export const GROUPS = ['Protecție', 'Comandă', 'Conexiuni', 'Semnalizare și măsură'] as const;
