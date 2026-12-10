import { useMemo, useState } from 'preact/hooks';
import { FAMILIES, type FamilyId, GROUPS } from '../data/library';
import { newDevice } from '../model/project';
import { BODY_H, DeviceSvg, M } from './DeviceSvg';

interface Props {
  onPointerDown(e: PointerEvent, family: FamilyId): void;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Cutia cu piese. Tragi o piesă pe șină sau dai clic ca s-o pui în primul loc liber. */
export function Library({ onPointerDown }: Props) {
  const [q, setQ] = useState('');
  const previews = useMemo(() => Object.fromEntries(FAMILIES.map((f) => [f.id, newDevice(f.id)])), []);
  const list = FAMILIES.filter((f) => !q || norm(`${f.name} ${f.short} ${f.hint}`).includes(norm(q)));
  return (
    <aside class="panel library">
      <h2>Piese</h2>
      <input class="search" type="search" placeholder="Caută (ex. diferențial)" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      <p class="muted small">Trage pe șină sau dă clic pentru a adăuga.</p>
      {GROUPS.map((g) => {
        const items = list.filter((f) => f.group === g);
        if (!items.length) return null;
        return (
          <section key={g}>
            <h3>{g}</h3>
            <div class="lib-grid">
              {items.map((f) => {
                const d = previews[f.id];
                return (
                  <button
                    key={f.id}
                    class="lib-item"
                    data-family={f.id}
                    title={f.hint}
                    onPointerDown={(e) => onPointerDown(e as unknown as PointerEvent, f.id)}
                  >
                    <svg viewBox={`0 0 ${Math.max(d.width, 2) * M} ${BODY_H}`} class="lib-thumb">
                      <g transform={`translate(${((Math.max(d.width, 2) - d.width) * M) / 2},0)`}>
                        <DeviceSvg d={d} />
                      </g>
                    </svg>
                    <span class="lib-name">{f.name}</span>
                    <span class="lib-short">{f.short}</span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </aside>
  );
}
