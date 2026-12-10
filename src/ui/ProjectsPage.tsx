import { useEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME, APP_TAGLINE, DISCLAIMER } from '../brand';
import { apartmentTemplate } from '../data/templates';
import { exportProjectJson } from '../download';
import { type Project, newProject, parseProject, uid } from '../model/project';
import { type ProjectSummary, deleteProject, listProjects, loadProject, saveProject } from '../storage';

const fmt = new Intl.DateTimeFormat('ro-RO', { dateStyle: 'medium', timeStyle: 'short' });

export function ProjectsPage({ onOpen }: { onOpen(id: string): void }) {
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => listProjects().then(setList, () => setError('Browserul nu permite salvarea locală (mod privat?).'));
  useEffect(() => void refresh(), []);

  const create = async (p: Project) => {
    await saveProject(p);
    onOpen(p.id);
  };

  const duplicate = async (id: string) => {
    const p = await loadProject(id);
    if (!p) return;
    const now = Date.now();
    await saveProject({ ...p, id: uid(), name: `${p.name} (copie)`, createdAt: now, updatedAt: now });
    refresh();
  };

  const remove = async (s: ProjectSummary) => {
    if (!confirm(`Ștergi definitiv proiectul „${s.name}”?`)) return;
    await deleteProject(s.id);
    refresh();
  };

  const exportOne = async (id: string) => {
    const p = await loadProject(id);
    if (p) exportProjectJson(p);
  };

  const onImport = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const p = parseProject(JSON.parse(await file.text()));
      if (list?.some((s) => s.id === p.id)) p.id = uid();
      await saveProject(p);
      onOpen(p.id);
    } catch (err) {
      setError(err instanceof Error && err.message.includes('proiect') ? err.message : 'Fișierul nu a putut fi citit.');
    }
  };

  return (
    <div class="home">
      <header class="hero">
        <div class="logo">
          <img src="icon.svg" alt="" width={56} height={56} />
          <div>
            <h1>{APP_NAME}</h1>
            <p>{APP_TAGLINE}</p>
          </div>
        </div>
        <p class="lead">
          Pui piesele pe șină, iar aplicația face lista de materiale. Gratuit, fără cont. Proiectele rămân doar pe acest calculator.
        </p>
        <div class="row-btns">
          <button class="primary big" onClick={() => create(newProject())}>
            + Tablou nou
          </button>
          <button class="big" onClick={() => create(apartmentTemplate())}>
            Pornește de la exemplu (apartament)
          </button>
          <button class="big" onClick={() => fileRef.current?.click()}>
            Importă fișier
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={onImport} />
        </div>
        {error && <p class="note">{error}</p>}
      </header>

      <section class="project-list">
        <h2>Proiectele mele</h2>
        {list === null ? (
          <p class="muted">Se încarcă…</p>
        ) : list.length === 0 ? (
          <p class="muted">Niciun proiect încă. Începe cu „Tablou nou”.</p>
        ) : (
          <ul>
            {list.map((s) => (
              <li key={s.id} class="project-card">
                <button class="open" onClick={() => onOpen(s.id)}>
                  <b>{s.name}</b>
                  <span class="muted small">
                    {s.client ? `${s.client} · ` : ''}
                    {s.devices} aparate · modificat {fmt.format(s.updatedAt)}
                  </span>
                </button>
                <div class="row-btns">
                  <button onClick={() => duplicate(s.id)}>Duplică</button>
                  <button onClick={() => exportOne(s.id)}>Export</button>
                  <button class="danger" onClick={() => remove(s)}>
                    Șterge
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <footer class="disclaimer">{DISCLAIMER}</footer>
    </div>
  );
}
