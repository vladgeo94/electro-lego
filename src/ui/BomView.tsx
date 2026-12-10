import { useMemo } from 'preact/hooks';
import { bomToCsv, buildBom } from '../model/bom';
import { type Project, usedModules } from '../model/project';
import { download, safeName } from '../download';

/** Lista de cumpărături, făcută automat din tablou. */
export function BomView({ project }: { project: Project }) {
  const lines = useMemo(() => buildBom(project), [project]);
  const used = project.rails.reduce((s, r) => s + usedModules(r), 0);
  const total = project.rails.reduce((s, r) => s + r.modules, 0);
  const missing = project.rails.flatMap((r) => r.devices).filter((d) => !d.code.trim()).length;
  let cat = '';
  return (
    <div class="bom">
      <div class="bom-head">
        <div>
          <h2>Listă de materiale</h2>
          <p class="muted">
            {project.name}
            {project.client && ` · ${project.client}`} · {used}/{total} module ocupate
          </p>
        </div>
        <div class="row-btns no-print">
          <button class="primary" onClick={() => download(`${safeName(project.name)}_materiale.csv`, bomToCsv(lines), 'text/csv;charset=utf-8')}>
            Descarcă CSV (Excel)
          </button>
          <button onClick={() => window.print()}>Tipărește</button>
        </div>
      </div>
      {missing > 0 && (
        <p class="note no-print">
          {missing} {missing === 1 ? 'aparat nu are' : 'aparate nu au'} cod de produs. Îl poți completa selectând aparatul pe șină.
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>Nr.</th>
            <th>Denumire</th>
            <th>Cod</th>
            <th>Producător</th>
            <th class="num">Cant.</th>
            <th>UM</th>
          </tr>
        </thead>
        <tbody>
          {lines.flatMap((l, i) => {
            const rows = [];
            if (l.category !== cat) {
              cat = l.category;
              rows.push(
                <tr class="cat" key={`c-${cat}`}>
                  <td colSpan={6}>{cat}</td>
                </tr>,
              );
            }
            rows.push(
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{l.description}</td>
                <td>{l.code || <span class="muted">—</span>}</td>
                <td>{l.manufacturer || <span class="muted">—</span>}</td>
                <td class="num">{l.qty.toLocaleString('ro-RO')}</td>
                <td>{l.unit}</td>
              </tr>,
            );
            return rows;
          })}
        </tbody>
      </table>
      <p class="muted small">Lungimea conductoarelor e estimată din traseul desenat, plus 20 cm de fir pentru capete. Accesoriile de montaj (papuci, cleme, etichete, canal de cablu) nu sunt incluse.</p>
    </div>
  );
}
