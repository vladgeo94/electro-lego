# Electro LEGO

„LEGO” pentru tablouri electrice. Pui piesele pe șina DIN, iar aplicația face lista de materiale. Gratuit, fără cont, merge și fără internet. Proiectele rămân doar în browserul utilizatorului.

> Aplicația ajută la proiectare, nu înlocuiește electricianul autorizat.

## Etapa 1 – „Casa” (gata)

- **Bibliotecă cu 14 familii:** MCB, RCD, RCBO, descărcător, separator de sarcină, separator cu fuzibil, contactor, releu, releu de timp, ceas programator, borne, lampă, priză pe șină, contor. Codul și producătorul le scrie utilizatorul.
- **Șină DIN:** tragi piesele cu mouse-ul, ele se lipesc pe module și nu se suprapun. Zoom (Ctrl + rotiță), mai multe rânduri, bară pieptene.
- **Culori conductoare:** L1 maro, L2 negru, L3 gri, N albastru, PE verde-galben.
- **Listă de materiale automată**, cu export CSV pentru Excel și tipărire.
- **Marcaje IN / OUT** pe aparate (implicit IN sus, OUT jos; bifa „Alimentat de jos” le inversează).
- **Fire între borne** (unealta „Leagă fire”, tasta F): clic pe o bornă, apoi pe a doua. Firul trece în unghi drept prin canalele de cablu, ia culoarea bornei și are secțiune aleasă de tine. Firele dintre rânduri se împart echilibrat pe marginea din stânga și din dreapta. Firele au **grosimea reală** a conductorului (H07V-K, după secțiune) și se așază unul lângă altul în canal. **Tragi de un fir ca să-l îndoi** ca pe un cablu: îndoirile sunt arcuri cu raza minimă de îndoire (aprox. 4 × diametrul); locurile prea strânse sau firele puse peste alte fire sunt semnalate. Dublu-clic pe un punct de îndoire îl șterge. Firul automat are și mânere portocalii: tragi de ele ca să-l muți **oriunde** – în alt canal, pe cealaltă margine sau **prin spate**, pe sub șina DIN și prin spatele aparatelor (se vede punctat). Panoul firului arată doar informativ pe unde trece. Poți reveni oricând la traseul automat. Blocurile de borne au câte o bornă pe fiecare șurub, sus și jos. Legăturile greșite (ex. fază cu nul) apar cu linie roșie punctată. Lungimea estimată intră în lista de materiale.
- **Salvare automată** în browser (IndexedDB), plus export și import JSON.
- **Scurtături:** F (fire) / M (mută), Delete, Ctrl+Z / Ctrl+Y, Ctrl+D (duplicare), ← → (mutare), Esc.

## Rulare

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # teste de logică
npm run build && npx vite preview --port 4173 &
npm run e2e        # test în browser (Playwright)
```

Numele aplicației stă în `src/brand.ts`.

## Structură

| Fișier | Ce face |
| --- | --- |
| `src/data/library.ts` | Cutia cu piese: familii, parametri, lățimi, descrieri |
| `src/model/project.ts` | Proiect → rânduri de șină → aparate; locuri libere, coliziuni |
| `src/model/bom.ts` | Lista de materiale + CSV |
| `src/model/conductors.ts` | Culori conductoare, poli, secțiuni |
| `src/model/layout.ts` | Geometria tabloului (module, canale de cablu) |
| `src/model/wiring.ts` | Traseele firelor și lungimile lor |
| `src/storage.ts` | Salvare locală |
| `src/ui/*` | Interfața (bibliotecă, șină, editor, listă, proiecte) |

## Următoarele etape

2. Schemă monofilară, verificări I7 (reguli într-un fișier separat, cu articolul), PDF pentru client.
3. Banc de test contactoare, ghid de depanare.
4. Versiune pentru telefon, testare cu electricieni, lansare.
