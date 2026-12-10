/**
 * Geometria tabloului, în unități de desen.
 * 1 modul = 36 unități = 17,5 mm în realitate.
 */
export const M = 36;
export const MM_PER_UNIT = 17.5 / M;

/** Înălțimea corpului unui aparat. */
export const BODY_H = 150;
/** Poziția bornelor (sus / jos) în corpul aparatului. */
export const TERM_TOP_Y = 24;
export const TERM_BOT_Y = BODY_H - 12;
/** Rândurile de șuruburi ale unui bloc de borne. */
export const BLOCK_TOP_Y = BODY_H / 2 - 11;
export const BLOCK_BOT_Y = BODY_H / 2 + 28;

/** Poziția pe orizontală a bornei `i` din `n`, într-un aparat lat de `w` unități. */
export const terminalX = (w: number, i: number, n: number) => (w * (i + 0.5)) / n;

/** Spațiu deasupra aparatelor (numere module, pieptene). */
export const TOP = 18;
/** Banda de etichete sub aparate. */
export const LABEL_H = 36;
/** Înălțimea unui rând: numere + aparate + etichete. */
export const RAIL_H = TOP + BODY_H + LABEL_H;
/** Rândul de titlu deasupra fiecărei șine. */
export const CAPTION_H = 18;
/** Canalul de cablu orizontal dintre rânduri. */
export const DUCT = 82;
/** Canalele verticale de pe margini (stânga / dreapta). */
export const SIDE = 82;
/** Distanța dintre firele paralele dintr-un canal. */
export const LANE = 5;

/** Partea de sus a canalului `k` (canalul k e deasupra rândului k; ultimul e sub ultimul rând). */
export const ductTop = (k: number) => k * (DUCT + CAPTION_H + RAIL_H);
/** Partea de sus a rândului `i` (unde încep numerele de module). */
export const railY = (i: number) => ductTop(i) + DUCT + CAPTION_H;

export function boardSize(rails: { modules: number }[]) {
  const maxMod = Math.max(12, ...rails.map((r) => r.modules));
  const innerW = maxMod * M;
  return { maxMod, innerW, width: innerW + 2 * SIDE, height: ductTop(rails.length) + DUCT };
}
