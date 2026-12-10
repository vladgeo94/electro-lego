import { useEffect, useState } from 'preact/hooks';
import type { Project } from './model/project';
import { loadProject } from './storage';
import { Editor } from './ui/Editor';
import { ProjectsPage } from './ui/ProjectsPage';

const route = () => /^#\/p\/(.+)$/.exec(location.hash)?.[1] ?? null;

export function App() {
  const [id, setId] = useState(route());
  const [project, setProject] = useState<Project | null | undefined>(undefined);

  useEffect(() => {
    const on = () => setId(route());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    setProject(undefined);
    if (id) loadProject(decodeURIComponent(id)).then((p) => setProject(p ?? null), () => setProject(null));
  }, [id]);

  if (!id) return <ProjectsPage onOpen={(pid) => (location.hash = `#/p/${encodeURIComponent(pid)}`)} />;
  if (project === undefined) return <p class="loading">Se încarcă proiectul…</p>;
  if (project === null)
    return (
      <div class="loading">
        <p>Proiectul nu a fost găsit pe acest dispozitiv.</p>
        <a href="#/">Înapoi la proiecte</a>
      </div>
    );
  return <Editor key={project.id} initial={project} onClose={() => (location.hash = '#/')} />;
}
