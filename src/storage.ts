import { createStore, del, entries, get, set } from 'idb-keyval';
import { type Project, parseProject } from './model/project';

/** Proiectele stau doar pe dispozitivul utilizatorului (IndexedDB în browser). */
const store = () => createStore('electro-lego', 'projects');
let cached: ReturnType<typeof createStore> | undefined;
const db = () => (cached ??= store());

export interface ProjectSummary {
  id: string;
  name: string;
  client: string;
  updatedAt: number;
  devices: number;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const all = await entries<string, Project>(db());
  return all
    .map(([, p]) => ({
      id: p.id,
      name: p.name,
      client: p.client,
      updatedAt: p.updatedAt,
      devices: p.rails.reduce((s, r) => s + r.devices.length, 0),
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadProject(id: string): Promise<Project | undefined> {
  const raw = await get(id, db());
  return raw ? parseProject(raw) : undefined;
}

export async function saveProject(p: Project): Promise<void> {
  await set(p.id, JSON.parse(JSON.stringify(p)), db());
}

export async function deleteProject(id: string): Promise<void> {
  await del(id, db());
}
