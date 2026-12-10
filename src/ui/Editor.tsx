import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { FamilyId } from '../data/library';
import { APP_NAME, DISCLAIMER } from '../brand';
import { exportProjectJson } from '../download';
import {
  type Device,
  type Project,
  type TerminalRef,
  canPlace,
  designations,
  findDevice,
  firstFreeSlot,
  nearestFreeSlot,
  newDevice,
  sameTerminal,
  terminalConductor,
  uid,
} from '../model/project';
import { DUCT, SIDE, boardSize, ductTop } from '../model/layout';
import type { WireRoute } from '../model/project';
import { BEHIND_MAX_OFF, DUCT_MAX_OFF, type Pt, type Route, SIDE_MAX_OFF, SIDE_MIN_OFF, railMid, snapLane } from '../model/wiring';
import { saveProject } from '../storage';
import { useProjectHistory } from '../useHistory';
import { BomView } from './BomView';
import { Board, type Preview, type Tool } from './Board';
import { BODY_H, DeviceSvg, M } from './DeviceSvg';
import { Inspector } from './Inspector';
import { Library } from './Library';

interface Drag {
  kind: 'new' | 'move';
  device: Device;
  /** Unde a fost apucat aparatul, în module de la marginea stângă. */
  grab: number;
  sx: number;
  sy: number;
  active: boolean;
}

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);

export function Editor({ initial, onClose }: { initial: Project; onClose(): void }) {
  const { project, update, undo, redo, canUndo, canRedo } = useProjectHistory(initial);
  const [selectedId, setSelectedIdRaw] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireIdRaw] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('move');
  const [wireStart, setWireStart] = useState<TerminalRef | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [section, setSection] = useState('2.5');
  /** Pe unde trec firele noi: prin canal sau prin spatele aparatelor. */
  const [newMode, setNewMode] = useState<'duct' | 'behind'>('duct');
  // Traseul unui fir cât timp e tras de mână (se salvează la eliberarea mouse-ului)
  const [routePatch, setRoutePatch] = useState<{ wireId: string; route: WireRoute } | null>(null);
  // Se selectează fie un aparat, fie un fir
  const setSelectedId = useCallback((id: string | null) => {
    setSelectedIdRaw(id);
    if (id) setSelectedWireIdRaw(null);
  }, []);
  const setSelectedWireId = useCallback((id: string | null) => {
    setSelectedWireIdRaw(id);
    if (id) setSelectedIdRaw(null);
  }, []);
  const [tab, setTab] = useState<'board' | 'bom'>('board');
  const [zoom, setZoom] = useState(1);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; device: Device } | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [saved, setSaved] = useState<'saved' | 'saving' | 'error'>('saved');
  const [toast, setToast] = useState<string | null>(null);

  const projectRef = useRef(project);
  projectRef.current = project;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const wireSelRef = useRef(selectedWireId);
  wireSelRef.current = selectedWireId;
  const wireStartRef = useRef(wireStart);
  wireStartRef.current = wireStart;
  const dragRef = useRef<Drag | null>(null);
  const previewRef = useRef<Preview | null>(null);

  const names = useMemo(() => designations(project), [project]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout((notify as unknown as { t?: number }).t);
    (notify as unknown as { t?: number }).t = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Salvare automată în browser
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaved('saving');
    const t = window.setTimeout(() => {
      saveProject(project).then(
        () => setSaved('saved'),
        () => setSaved('error'),
      );
    }, 350);
    return () => window.clearTimeout(t);
  }, [project]);

  useEffect(() => () => void saveProject(projectRef.current), []);

  // ---------- Adăugare / mutare ----------
  const addDevice = useCallback(
    (family: FamilyId) => {
      const p = projectRef.current;
      const d = newDevice(family);
      const sel = selectedRef.current ? findDevice(p, selectedRef.current) : undefined;
      const order = sel ? [sel.rail, ...p.rails.filter((r) => r !== sel.rail)] : p.rails;
      for (const rail of order) {
        const x = firstFreeSlot(rail, d.width);
        if (x >= 0) {
          d.x = x;
          update((draft) => draft.rails.find((r) => r.id === rail.id)!.devices.push(d));
          setSelectedId(d.id);
          return;
        }
      }
      notify('Nu mai e loc pe șine. Adaugă un rând nou din panoul Proiect.');
    },
    [update, notify],
  );

  const computePreview = (cx: number, cy: number, drag: Drag): Preview | null => {
    const el = document.elementFromPoint(cx, cy);
    const g = el?.closest('[data-rail-id]') as SVGGElement | null;
    const area = g?.querySelector('.rail-area');
    if (!g || !area) return null;
    const rail = projectRef.current.rails.find((r) => r.id === g.dataset.railId);
    if (!rail) return null;
    const rect = area.getBoundingClientRect();
    const modPx = rect.width / rail.modules;
    const w = drag.device.width;
    const want = Math.round((cx - rect.left) / modPx - drag.grab);
    const ignore = drag.kind === 'move' ? drag.device.id : undefined;
    let x = canPlace(rail, want, w, ignore) ? want : nearestFreeSlot(rail, want, w, ignore);
    const valid = x >= 0 && Math.abs(x - want) <= Math.max(1, Math.ceil(w / 2));
    if (!valid) x = Math.max(0, Math.min(rail.modules - w, want));
    return { railId: rail.id, device: { ...drag.device, x }, valid };
  };

  const endDrag = useCallback(() => {
    dragRef.current = null;
    previewRef.current = null;
    setPreview(null);
    setGhost(null);
    setMovingId(null);
    document.body.classList.remove('dragging');
  }, []);

  const onMove = useCallback((e: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
      drag.active = true;
      document.body.classList.add('dragging');
      if (drag.kind === 'move') setMovingId(drag.device.id);
    }
    const pv = computePreview(e.clientX, e.clientY, drag);
    previewRef.current = pv;
    setPreview(pv);
    setGhost(pv ? null : { x: e.clientX, y: e.clientY, device: drag.device });
  }, []);

  const onUp = useCallback(() => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    const drag = dragRef.current;
    const pv = previewRef.current;
    if (drag && !drag.active && drag.kind === 'new') addDevice(drag.device.family);
    if (drag?.active && pv?.valid) {
      const dev = pv.device;
      update((p) => {
        if (drag.kind === 'move') p.rails.forEach((r) => (r.devices = r.devices.filter((d) => d.id !== dev.id)));
        p.rails.find((r) => r.id === pv.railId)!.devices.push(dev);
      });
      setSelectedId(dev.id);
    }
    endDrag();
  }, [addDevice, endDrag, onMove, update]);

  const startDrag = (e: PointerEvent, drag: Drag) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // preventDefault oprește și schimbarea focusului: ieșim manual din câmpul de text, ca tastele (Delete etc.) să meargă pe aparat.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    dragRef.current = drag;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const onLibraryDown = (e: PointerEvent, family: FamilyId) => {
    const device = newDevice(family);
    startDrag(e, { kind: 'new', device, grab: device.width / 2, sx: e.clientX, sy: e.clientY, active: false });
  };

  const onDeviceDown = (e: PointerEvent, d: Device) => {
    e.stopPropagation();
    setSelectedId(d.id);
    if (tool === 'wire') return;
    const g = (e.currentTarget as Element).closest('[data-rail-id]') as SVGGElement;
    const rail = project.rails.find((r) => r.id === g.dataset.railId)!;
    const rect = g.querySelector('.rail-area')!.getBoundingClientRect();
    const modPx = rect.width / rail.modules;
    const grab = (e.clientX - rect.left) / modPx - d.x;
    startDrag(e, { kind: 'move', device: structuredClone(d), grab, sx: e.clientX, sy: e.clientY, active: false });
  };

  // ---------- Acțiuni pe aparatul selectat ----------
  const deleteSelected = useCallback(() => {
    const wid = wireSelRef.current;
    if (wid) {
      update((p) => (p.wires = p.wires.filter((w) => w.id !== wid)));
      setSelectedWireId(null);
      return;
    }
    const id = selectedRef.current;
    if (!id) return;
    update((p) => p.rails.forEach((r) => (r.devices = r.devices.filter((d) => d.id !== id))));
    setSelectedId(null);
  }, [update, setSelectedWireId]);

  // ---------- Fire ----------
  const cancelWire = useCallback(() => {
    setWireStart(null);
    setCursor(null);
  }, []);

  const onTerminalClick = useCallback(
    (t: TerminalRef) => {
      const start = wireStartRef.current;
      if (!start) {
        setWireStart(t);
        return;
      }
      cancelWire();
      if (sameTerminal(start, t)) return;
      const p = projectRef.current;
      if (p.wires.some((w) => (sameTerminal(w.a, start) && sameTerminal(w.b, t)) || (sameTerminal(w.a, t) && sameTerminal(w.b, start))))
        return notify('Aceste borne sunt deja legate.');
      const conductor = terminalConductor(p, start) ?? 'L1';
      const id = uid();
      update((draft) => draft.wires.push({ id, a: start, b: t, conductor, section, ...(newMode === 'behind' ? { route: { mode: 'behind' as const } } : {}) }));
      setSelectedWireId(id);
      const other = terminalConductor(p, t);
      if (other && other !== conductor) notify(`Atenție: legi ${conductor} cu ${other}.`);
    },
    [update, notify, section, newMode, cancelWire, setSelectedWireId],
  );

  /** Coordonatele mouse-ului în unități de desen. */
  const toBoard = (e: PointerEvent): Pt | null => {
    const svg = document.querySelector('svg[data-board]') as SVGSVGElement | null;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    const k = svg.viewBox.baseVal.width / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  };

  const onBoardPointerMove = (e: PointerEvent) => {
    if (!wireStartRef.current) return;
    setCursor(toBoard(e));
  };

  const onSegmentDown = (e: PointerEvent, wireId: string, seg: Route['segments'][number]) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const wire = projectRef.current.wires.find((w) => w.id === wireId);
    if (!wire) return;
    const { innerW } = boardSize(projectRef.current.rails);
    // Firul rămâne pe marginea pe care e acum, chiar dacă echilibrarea automată l-ar muta
    const base: WireRoute = { ...wire.route, ...(seg.side ? { side: seg.side } : {}) };
    let latest: WireRoute | null = null;
    document.body.classList.add('dragging');
    const move = (ev: PointerEvent) => {
      const pt = toBoard(ev);
      if (!pt) return;
      const next = { ...base };
      if (seg.behind !== undefined) {
        next.ya = snapLane(pt.y - railMid(seg.behind), -BEHIND_MAX_OFF, BEHIND_MAX_OFF);
      } else if (seg.kind === 's') {
        const off = seg.side === 'L' ? SIDE - pt.x : pt.x - (SIDE + innerW);
        next.x = snapLane(off, SIDE_MIN_OFF, SIDE_MAX_OFF);
      } else {
        const off = snapLane(pt.y - (ductTop(seg.duct!) + DUCT / 2), -DUCT_MAX_OFF, DUCT_MAX_OFF);
        if (seg.kind === 'a') next.ya = off;
        else next.yb = off;
      }
      latest = next;
      setRoutePatch({ wireId, route: next });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('dragging');
      setRoutePatch(null);
      const r = latest;
      if (r) update((p) => (p.wires.find((w) => w.id === wireId)!.route = r));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  // Ce se desenează: proiectul, plus traseul tras de mână în acest moment
  const viewProject = useMemo(() => {
    if (!routePatch) return project;
    return { ...project, wires: project.wires.map((w) => (w.id === routePatch.wireId ? { ...w, route: routePatch.route } : w)) };
  }, [project, routePatch]);

  const onBackgroundClick = useCallback(() => {
    setSelectedId(null);
    setSelectedWireId(null);
    cancelWire();
  }, [setSelectedId, setSelectedWireId, cancelWire]);

  const duplicateSelected = useCallback(() => {
    const p = projectRef.current;
    const hit = selectedRef.current ? findDevice(p, selectedRef.current) : undefined;
    if (!hit) return;
    const copy: Device = { ...structuredClone(hit.device), id: uid() };
    const order = [hit.rail, ...p.rails.filter((r) => r !== hit.rail)];
    for (const rail of order) {
      const x = rail === hit.rail ? nearestFreeSlot(rail, hit.device.x + hit.device.width, copy.width) : firstFreeSlot(rail, copy.width);
      if (x >= 0) {
        copy.x = x;
        update((draft) => draft.rails.find((r) => r.id === rail.id)!.devices.push(copy));
        setSelectedId(copy.id);
        return;
      }
    }
    notify('Nu mai e loc pentru copie.');
  }, [update, notify]);

  const nudge = useCallback(
    (dx: number) => {
      const p = projectRef.current;
      const hit = selectedRef.current ? findDevice(p, selectedRef.current) : undefined;
      if (!hit || !canPlace(hit.rail, hit.device.x + dx, hit.device.width, hit.device.id)) return;
      update((draft) => (findDevice(draft, hit.device.id)!.device.x += dx), `nudge-${hit.device.id}`);
    },
    [update],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (dragRef.current) {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          endDrag();
        } else if (wireStartRef.current) cancelWire();
        else onBackgroundClick();
        return;
      }
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) (e.preventDefault(), undo());
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) (e.preventDefault(), redo());
      else if (mod && k === 'd') (e.preventDefault(), duplicateSelected());
      else if (!mod && k === 'f') setTool((t) => (t === 'wire' ? 'move' : 'wire'));
      else if (!mod && k === 'm') setTool('move');
      else if (e.key === 'Delete' || e.key === 'Backspace') (e.preventDefault(), deleteSelected());
      else if (e.key === 'ArrowLeft') (e.preventDefault(), nudge(-1));
      else if (e.key === 'ArrowRight') (e.preventDefault(), nudge(1));
      else if (mod && (k === '=' || k === '+')) (e.preventDefault(), setZoom((z) => Math.min(2, +(z + 0.1).toFixed(1))));
      else if (mod && k === '-') (e.preventDefault(), setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1))));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, duplicateSelected, deleteSelected, nudge, onMove, onUp, endDrag, cancelWire, onBackgroundClick]);

  useEffect(() => {
    if (tool === 'move') cancelWire();
  }, [tool, cancelWire]);

  const onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom((z) => Math.max(0.5, Math.min(2, +(z - Math.sign(e.deltaY) * 0.1).toFixed(1))));
  };

  return (
    <div class="app">
      <header class="topbar">
        <button class="ghost" onClick={onClose} title="Înapoi la proiecte">
          ← Proiecte
        </button>
        <span class="brand-mini">{APP_NAME}</span>
        <input
          class="title-input"
          value={project.name}
          aria-label="Nume proiect"
          onInput={(e) => {
            const v = e.currentTarget.value;
            update((p) => (p.name = v), 'proj-name');
          }}
        />
        <nav class="tabs">
          <button class={tab === 'board' ? 'on' : ''} onClick={() => setTab('board')}>
            Tablou
          </button>
          <button class={tab === 'bom' ? 'on' : ''} onClick={() => setTab('bom')}>
            Listă de materiale
          </button>
        </nav>
        {tab === 'board' && (
          <div class="toolswitch" role="group" aria-label="Unealtă">
            <button class={tool === 'move' ? 'on' : ''} onClick={() => setTool('move')} title="Mută piese (M)">
              ✥ Mută piese
            </button>
            <button class={tool === 'wire' ? 'on' : ''} onClick={() => setTool('wire')} title="Leagă fire (F)">
              〰 Leagă fire
            </button>
          </div>
        )}
        <div class="spacer" />
        <button class="icon" onClick={undo} disabled={!canUndo} title="Anulează (Ctrl+Z)">
          ↶
        </button>
        <button class="icon" onClick={redo} disabled={!canRedo} title="Refă (Ctrl+Y)">
          ↷
        </button>
        {tab === 'board' && (
          <div class="zoom">
            <button class="icon" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))} title="Micșorează">
              −
            </button>
            <button class="zoom-val" onClick={() => setZoom(1)} title="100%">
              {Math.round(zoom * 100)}%
            </button>
            <button class="icon" onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(1)))} title="Mărește">
              +
            </button>
          </div>
        )}
        <button onClick={() => exportProjectJson(project)} title="Salvează o copie a proiectului ca fișier">
          Export
        </button>
        <span class={`save ${saved}`}>{saved === 'saved' ? '✓ Salvat' : saved === 'saving' ? 'Se salvează…' : 'Eroare la salvare'}</span>
      </header>

      {tab === 'board' ? (
        <main class="workspace">
          <Library onPointerDown={onLibraryDown} />
          <section class="canvas" onWheel={onWheel as never} onPointerMove={onBoardPointerMove as never}>
            {tool === 'wire' && (
              <div class="hint">
                <span>
                  {wireStart
                    ? 'Acum dă clic pe a doua bornă. Esc anulează.'
                    : 'Dă clic pe o bornă, apoi pe a doua. Firul ia culoarea primei borne.'}
                </span>
                <span class="hint-toggle" role="group" aria-label="Traseu fire noi">
                  <button class={newMode === 'duct' ? 'on' : ''} onClick={() => setNewMode('duct')} title="Firul trece prin canalul de cablu">
                    Prin canal
                  </button>
                  <button class={newMode === 'behind' ? 'on' : ''} onClick={() => setNewMode('behind')} title="Firul trece prin spatele aparatelor, pe sub șina DIN">
                    Prin spate
                  </button>
                </span>
              </div>
            )}
            <Board
              project={viewProject}
              zoom={zoom}
              tool={tool}
              selectedId={selectedId}
              selectedWireId={selectedWireId}
              movingId={movingId}
              preview={preview}
              names={names}
              wireStart={wireStart}
              cursor={cursor}
              onSelectWire={setSelectedWireId}
              onDevicePointerDown={onDeviceDown}
              onTerminalClick={onTerminalClick}
              onSegmentPointerDown={onSegmentDown}
              onBackgroundClick={onBackgroundClick}
            />
          </section>
          <Inspector
            project={project}
            selectedId={selectedId}
            selectedWireId={selectedWireId}
            section={section}
            onSectionChange={setSection}
            onModeChange={setNewMode}
            names={names}
            update={update}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            notify={notify}
          />
        </main>
      ) : (
        <main class="workspace single">
          <BomView project={project} />
        </main>
      )}

      <footer class="disclaimer">{DISCLAIMER}</footer>

      {ghost && (
        <svg
          class="drag-ghost"
          style={{ left: ghost.x - (ghost.device.width * M * zoom) / 2, top: ghost.y - 40 * zoom }}
          width={ghost.device.width * M * zoom}
          height={BODY_H * zoom}
          viewBox={`0 0 ${ghost.device.width * M} ${BODY_H}`}
        >
          <DeviceSvg d={ghost.device} ghost />
        </svg>
      )}
      {toast && <div class="toast">{toast}</div>}
    </div>
  );
}
