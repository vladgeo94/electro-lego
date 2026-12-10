import { FAMILY_BY_ID } from '../data/library';
import { CONDUCTORS, type Conductor, PHASES } from '../model/conductors';
import { type Device, type Project, RAIL_SIZES, canPlace, findDevice, nearestFreeSlot, newRail, usedModules } from '../model/project';

interface Props {
  project: Project;
  selectedId: string | null;
  names: Map<string, string>;
  update(fn: (p: Project) => void, mergeKey?: string): void;
  onDuplicate(): void;
  onDelete(): void;
  notify(msg: string): void;
}

export function ConductorChip({ c, mono }: { c: Conductor; mono?: boolean }) {
  const i = CONDUCTORS[c];
  const label = mono && PHASES.includes(c) ? 'L' : c;
  return (
    <span class="chip" title={i.name}>
      <span
        class="swatch"
        style={{ background: i.stripe ? `repeating-linear-gradient(45deg, ${i.color} 0 4px, ${i.stripe} 4px 8px)` : i.color }}
      />
      {label}
    </span>
  );
}

function Field({ label, children }: { label: string; children: preact.ComponentChildren }) {
  return (
    <label class="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Încearcă să schimbe un aparat; dacă noua lățime nu încape, îl mută în cel mai apropiat loc liber. */
function applyDeviceChange(p: Project, id: string, change: (d: Device) => void): string | null {
  const hit = findDevice(p, id);
  if (!hit) return null;
  const { rail, device } = hit;
  const before = { ...device, params: { ...device.params } };
  change(device);
  if (canPlace(rail, device.x, device.width, device.id)) return null;
  const x = nearestFreeSlot(rail, device.x, device.width, device.id);
  if (x >= 0) {
    device.x = x;
    return null;
  }
  Object.assign(device, before);
  return `Nu încape pe rând: aparatul ar avea ${device.width} module.`;
}

function DeviceForm({ project, device, name, update, onDuplicate, onDelete, notify }: Omit<Props, 'selectedId' | 'names'> & { device: Device; name: string }) {
  const f = FAMILY_BY_ID[device.family];
  const mono = project.supply === 'mono';
  const conductors = f.conductors(device.params, device.phase);
  const usesPhase = conductors.some((c) => PHASES.includes(c)) && !(conductors.includes('L2') && conductors.includes('L3'));
  const defWidth = f.width(device.params);

  const change = (fn: (d: Device) => void, key?: string) => {
    // Verificăm întâi pe o copie, ca să nu adăugăm un pas inutil în istoric.
    const err = applyDeviceChange(structuredClone(project), device.id, fn);
    if (err) return notify(err);
    update((p) => void applyDeviceChange(p, device.id, fn), key);
  };

  return (
    <div class="inspector-body">
      <div class="insp-head" style={{ borderColor: f.color }}>
        <span class="tag" style={{ background: f.color }}>
          {name}
        </span>
        <div>
          <b>{f.name}</b>
          <p class="muted small">{f.hint}</p>
        </div>
      </div>

      <Field label="Nume circuit">
        <input value={device.label} placeholder="ex. Prize bucătărie" onInput={(e) => { const v = e.currentTarget.value; change((d) => (d.label = v), `label-${device.id}`); }} />
      </Field>

      <div class="grid2">
        {f.params.map((pd) => (
          <Field key={pd.key} label={pd.label + (pd.unit ? ` (${pd.unit})` : '')}>
            <select
              value={device.params[pd.key]}
              onChange={(e) => {
                const v = e.currentTarget.value;
                change((d) => {
                  const autoWidth = d.width === f.width(d.params);
                  d.params = { ...d.params, [pd.key]: v };
                  if (autoWidth) d.width = f.width(d.params);
                });
              }}
            >
              {pd.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </Field>
        ))}
        {usesPhase && !mono && (
          <Field label="Fază">
            <select value={device.phase} onChange={(e) => { const v = e.currentTarget.value as Conductor; change((d) => (d.phase = v)); }}>
              {PHASES.map((ph) => (
                <option key={ph} value={ph}>
                  {ph}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label={`Lățime (module)${device.width !== defWidth ? ' *' : ''}`}>
          <input
            type="number"
            min={1}
            max={36}
            value={device.width}
            onChange={(e) => {
              const v = Math.max(1, Math.min(36, Math.round(Number(e.currentTarget.value) || 1)));
              change((d) => (d.width = v));
            }}
          />
        </Field>
      </div>

      <div class="grid2">
        <Field label="Cod produs">
          <input value={device.code} placeholder="scris de tine" onInput={(e) => { const v = e.currentTarget.value; change((d) => (d.code = v), `code-${device.id}`); }} />
        </Field>
        <Field label="Producător">
          <input
            value={device.manufacturer}
            placeholder="scris de tine"
            list="manufacturers"
            onInput={(e) => { const v = e.currentTarget.value; change((d) => (d.manufacturer = v), `man-${device.id}`); }}
          />
        </Field>
      </div>

      <div class="field">
        <span>Conductoare</span>
        <div class="chips">
          {conductors.map((c, i) => (
            <ConductorChip key={i} c={c} mono={mono} />
          ))}
        </div>
      </div>

      <div class="row-btns">
        <button onClick={onDuplicate} title="Ctrl+D">
          Duplică
        </button>
        <button class="danger" onClick={onDelete} title="Delete">
          Șterge
        </button>
      </div>
      <p class="muted small">Săgețile ← → mută aparatul pe șină. Ctrl+Z anulează.</p>
    </div>
  );
}

function ProjectForm({ project, update, notify }: Pick<Props, 'project' | 'update' | 'notify'>) {
  const set = (k: 'name' | 'client' | 'address' | 'notes') => (e: Event) => {
    const v = (e.currentTarget as HTMLInputElement).value;
    update((p) => (p[k] = v), `proj-${k}`);
  };
  return (
    <div class="inspector-body">
      <h2>Proiect</h2>
      <Field label="Nume proiect">
        <input value={project.name} onInput={set('name')} />
      </Field>
      <Field label="Client">
        <input value={project.client} onInput={set('client')} />
      </Field>
      <Field label="Adresă">
        <input value={project.address} onInput={set('address')} />
      </Field>
      <Field label="Alimentare">
        <select
          value={project.supply}
          onChange={(e) => {
            const v = e.currentTarget.value as Project['supply'];
            update((p) => {
              p.supply = v;
              if (v === 'mono') p.rails.forEach((r) => r.devices.forEach((d) => (d.phase = 'L1')));
            });
          }}
        >
          <option value="mono">Monofazată (230 V)</option>
          <option value="tri">Trifazată (400 V)</option>
        </select>
      </Field>
      <Field label="Observații">
        <textarea rows={3} value={project.notes} onInput={set('notes')} />
      </Field>

      <h3>Rânduri de șină</h3>
      {project.rails.map((r, i) => (
        <div class="rail-cfg" key={r.id}>
          <b title={`${usedModules(r)} module ocupate`}>{i + 1}.</b>
          <select
            value={r.modules}
            title="Module pe rând"
            onChange={(e) => {
              const v = Number(e.currentTarget.value);
              const maxEnd = Math.max(0, ...r.devices.map((d) => d.x + d.width));
              if (v < maxEnd) return notify(`Mută întâi aparatele: rândul folosește până la modulul ${maxEnd}.`);
              update((p) => (p.rails[i].modules = v));
            }}
          >
            {RAIL_SIZES.map((s) => (
              <option key={s} value={s}>
                {s} mod.
              </option>
            ))}
          </select>
          <select value={r.busbarPoles} title="Bară pieptene" onChange={(e) => {
              const v = Number(e.currentTarget.value);
              update((p) => (p.rails[i].busbarPoles = v));
            }}>
            <option value={0}>fără pieptene</option>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                pieptene {n}P
              </option>
            ))}
          </select>
          <button
            class="icon danger"
            title="Șterge rândul"
            disabled={project.rails.length <= 1}
            onClick={() => {
              if (r.devices.length && !confirm(`Rândul ${i + 1} are ${r.devices.length} aparate. Îl ștergi?`)) return;
              update((p) => p.rails.splice(i, 1));
            }}
          >
            ✕
          </button>
        </div>
      ))}
      <button onClick={() => update((p) => p.rails.push(newRail(p.rails.at(-1)?.modules ?? 18)))}>+ Adaugă rând</button>

      <h3>Culori conductoare</h3>
      <div class="chips">
        {(['L1', 'L2', 'L3', 'N', 'PE'] as Conductor[]).map((c) => (
          <span key={c} class="legend">
            <ConductorChip c={c} /> {CONDUCTORS[c].name}
          </span>
        ))}
      </div>
      <p class="muted small">Selectează un aparat de pe șină ca să-l editezi.</p>
    </div>
  );
}

export function Inspector(props: Props) {
  const hit = props.selectedId ? findDevice(props.project, props.selectedId) : undefined;
  return (
    <aside class="panel inspector">
      {hit ? (
        <DeviceForm {...props} device={hit.device} name={props.names.get(hit.device.id) ?? ''} />
      ) : (
        <ProjectForm project={props.project} update={props.update} notify={props.notify} />
      )}
      <datalist id="manufacturers">
        {[...new Set(props.project.rails.flatMap((r) => r.devices.map((d) => d.manufacturer.trim())).filter(Boolean))].map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
    </aside>
  );
}
