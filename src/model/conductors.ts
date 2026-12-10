export type Conductor = 'L1' | 'L2' | 'L3' | 'N' | 'PE';

export interface ConductorInfo {
  id: Conductor;
  name: string;
  /** Culoarea izolației, în cuvinte (pentru lista de materiale). */
  colorName: string;
  /** Culoarea principală a izolației. */
  color: string;
  /** A doua culoare (dungă), doar pentru PE. */
  stripe?: string;
}

export const CONDUCTORS: Record<Conductor, ConductorInfo> = {
  L1: { id: 'L1', colorName: 'maro', name: 'Fază L1', color: '#7a4a24' }, // maro
  L2: { id: 'L2', colorName: 'negru', name: 'Fază L2', color: '#1d1d1d' }, // negru
  L3: { id: 'L3', colorName: 'gri', name: 'Fază L3', color: '#8c8c8c' }, // gri
  N: { id: 'N', colorName: 'albastru', name: 'Neutru', color: '#2f6fd6' }, // albastru
  PE: { id: 'PE', colorName: 'verde-galben', name: 'Protecție', color: '#2e9e3f', stripe: '#f2d21b' }, // verde-galben
};

export const PHASES: Conductor[] = ['L1', 'L2', 'L3'];

export type Poles = '1P' | '1P+N' | '2P' | '3P' | '3P+N' | '4P';

export const POLE_COUNT: Record<Poles, number> = {
  '1P': 1,
  '1P+N': 2,
  '2P': 2,
  '3P': 3,
  '3P+N': 4,
  '4P': 4,
};

/**
 * Ce conductoare intră într-un aparat, în funcție de numărul de poli,
 * faza aleasă (pentru aparatele monofazate) și tipul alimentării.
 */
export function conductorsFor(poles: Poles, phase: Conductor = 'L1'): Conductor[] {
  const p = PHASES.includes(phase) ? phase : 'L1';
  switch (poles) {
    case '1P':
      return [p];
    case '1P+N':
    case '2P':
      return [p, 'N'];
    case '3P':
      return ['L1', 'L2', 'L3'];
    case '3P+N':
    case '4P':
      return ['L1', 'L2', 'L3', 'N'];
  }
}

/** Secțiuni uzuale de conductor, în mm². */
export const SECTIONS = ['0.75', '1', '1.5', '2.5', '4', '6', '10', '16', '25', '35'];

/** Numele afișat: la alimentarea monofazată faza se numește simplu „L”. */
export const conductorLabel = (c: Conductor, mono: boolean) => (mono && PHASES.includes(c) ? 'L' : c);

/** Diametrul exterior aproximativ al conductorului flexibil H07V-K, în mm, după secțiune. */
export const WIRE_DIAMETER_MM: Record<string, number> = {
  '0.75': 2.4,
  '1': 2.6,
  '1.5': 3.0,
  '2.5': 3.6,
  '4': 4.2,
  '6': 4.8,
  '10': 6.2,
  '16': 7.3,
  '25': 9.0,
  '35': 10.3,
};
export const wireDiameterMm = (section: string) => WIRE_DIAMETER_MM[section] ?? 3.6;
/** Raza minimă de îndoire recomandată: aprox. 4 × diametrul exterior. */
export const minBendRadiusMm = (section: string) => 4 * wireDiameterMm(section);
