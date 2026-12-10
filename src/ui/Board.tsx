import { useMemo } from 'preact/hooks';
import { FAMILY_BY_ID } from '../data/library';
import { CONDUCTORS } from '../model/conductors';
import { BODY_H, DUCT, LABEL_H, M, RAIL_H, SIDE, TOP, boardSize, ductTop, railY } from '../model/layout';
import { type Device, type Project, type TerminalRef, sameTerminal, terminalRole, usedModules, wireMismatch } from '../model/project';
import { type Pt, type Route, routeWires, terminalPos } from '../model/wiring';
import { DeviceSvg } from './DeviceSvg';

export interface Preview {
  railId: string;
  device: Device;
  valid: boolean;
}

export type Tool = 'move' | 'wire';

interface Props {
  project: Project;
  zoom: number;
  tool: Tool;
  selectedId: string | null;
  selectedWireId: string | null;
  movingId: string | null;
  preview: Preview | null;
  names: Map<string, string>;
  /** Prima bornă aleasă când tragi un fir. */
  wireStart: TerminalRef | null;
  /** Poziția mouse-ului (în unități de desen) cât timp tragi un fir. */
  cursor: Pt | null;
  /** Apăsare pe un fir: îl selectează și, dacă tragi, îl îndoaie. */
  onWirePointerDown(e: PointerEvent, wireId: string): void;
  /** Tragerea / ștergerea unui punct de îndoire al firului selectat. */
  onCtrlPointerDown(e: PointerEvent, wireId: string, index: number): void;
  onCtrlDelete(wireId: string, index: number): void;
  onDevicePointerDown(e: PointerEvent, d: Device): void;
  onTerminalClick(t: TerminalRef): void;
  /** Începe mutarea unui segment al firului selectat. */
  onSegmentPointerDown(e: PointerEvent, wireId: string, seg: Route['segments'][number]): void;
  onBackgroundClick(): void;
}

const fit = (s: string, w: number) => {
  const max = Math.max(3, Math.floor(w / 5.6));
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
};

/** Traseu cu colțuri rotunjite cu raza de îndoire a firului (cât încape). */
const pathOf = (pts: Pt[], R: number) => {
  const p = pts.filter((q, i) => i === 0 || q.x !== pts[i - 1].x || q.y !== pts[i - 1].y);
  if (p.length < 2) return '';
  let d = `M${p[0].x},${p[0].y}`;
  const unit = (a: Pt, b: Pt) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const before = Math.hypot(b.x - a.x, b.y - a.y) / (i - 1 === 0 ? 1 : 2);
    const after = Math.hypot(c.x - b.x, c.y - b.y) / (i + 1 === p.length - 1 ? 1 : 2);
    const r = Math.min(R, before, after);
    const i1 = unit(b, a);
    const i2 = unit(b, c);
    d += `L${b.x + i1.x * r},${b.y + i1.y * r}Q${b.x},${b.y} ${b.x + i2.x * r},${b.y + i2.y * r}`;
  }
  const last = p[p.length - 1];
  return d + `L${last.x},${last.y}`;
};
/** Polilinie fină (firele îndoite de mână sunt deja netede). */
const polyPath = (pts: Pt[]) => pts.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)},${q.y.toFixed(1)}`).join('');

/** Cofretul: rânduri de șină DIN, canale de cablu, aparate și fire. */
export function Board(props: Props) {
  const { project, zoom, tool, selectedId, selectedWireId, movingId, preview, names, wireStart, cursor } = props;
  const { innerW, width, height } = boardSize(project.rails);
  const routes = useMemo(() => routeWires(project), [project]);
  const startPos = wireStart ? terminalPos(project, wireStart) : undefined;

  const drawPath = (r: Route, pts: Pt[]) => (r.free ? polyPath(pts) : pathOf(pts, r.minRadius));
  const renderWire = (w: Project['wires'][number]) => {
    const r = routes.get(w.id);
    if (!r) return null;
    const c = CONDUCTORS[w.conductor];
    const sel = selectedWireId === w.id;
    const bad = wireMismatch(project, w);
    const ends = [r.points[0], r.points[r.points.length - 1]];
    const W = r.width;
    return (
      <g
        key={w.id}
        class={`wire${sel ? ' selected' : ''}${r.free ? ' free' : ''}`}
        data-wire-id={w.id}
        onPointerDown={(e) => {
          e.stopPropagation();
          props.onWirePointerDown(e as unknown as PointerEvent, w.id);
        }}
      >
        {r.parts
          .filter((pt) => !pt.behind)
          .map((pt, i) => {
            const d = drawPath(r, pt.points);
            return (
              <g key={i}>
                <path d={d} fill="none" stroke="transparent" stroke-width={Math.max(10, W + 4)} />
                <path d={d} fill="none" stroke="#000" stroke-width={W + 2.5} stroke-linejoin="round" stroke-linecap="round" opacity={0.18} transform="translate(0.8,1.4)" />
                {sel && <path d={d} fill="none" stroke="#d9822b" stroke-width={W + 7} stroke-linejoin="round" stroke-linecap="round" opacity={0.5} />}
                <path d={d} fill="none" stroke="#fff" stroke-width={W + 1.6} stroke-linejoin="round" stroke-linecap="round" opacity={0.9} />
                <path d={d} fill="none" stroke={c.color} stroke-width={W} stroke-linejoin="round" stroke-linecap="round" />
                {c.stripe && <path d={d} fill="none" stroke={c.stripe} stroke-width={W} stroke-dasharray={`${W * 1.6} ${W * 1.6}`} />}
                {bad && <path d={d} fill="none" stroke="#e5484d" stroke-width={1.4} stroke-dasharray="3 3" />}
              </g>
            );
          })}
        {ends.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={Math.max(3.2, W / 2 + 0.8)} fill={c.color} stroke="#fff" stroke-width={1} />
        ))}
      </g>
    );
  };
  // Firele îndoite de mână trec peste cele automate; firul selectat e deasupra tuturor
  const wireOrder = [...project.wires].sort((x, y) => {
    const rank = (w: Project['wires'][number]) => (w.id === selectedWireId ? 2 : routes.get(w.id)?.free ? 1 : 0);
    return rank(x) - rank(y);
  });
  /** Bucățile din spate, desenate sub șină și sub aparate. */
  const renderBehind = (w: Project['wires'][number]) => {
    const r = routes.get(w.id);
    const parts = r?.parts.filter((pt) => pt.behind) ?? [];
    if (!parts.length) return null;
    const c = CONDUCTORS[w.conductor];
    return (
      <g key={w.id}>
        {parts.map((pt, i) => (
          <path key={i} d={drawPath(r!, pt.points)} fill="none" stroke={c.color} stroke-width={r!.width} stroke-linejoin="round" stroke-linecap="round" />
        ))}
      </g>
    );
  };

  return (
    <div class={`board tool-${tool}`} onPointerDown={(e) => e.target === e.currentTarget && props.onBackgroundClick()}>
      <div class="enclosure" style={{ width: `${width * zoom + 4}px` }}>
        <svg
          class="board-svg"
          data-board
          width={width * zoom}
          height={height * zoom}
          viewBox={`0 0 ${width} ${height}`}
          onPointerDown={(e) => {
            const t = e.target as Element;
            if (t.classList.contains('bg') || t.closest('.duct') || t.classList.contains('rail-area')) props.onBackgroundClick();
          }}
        >
          <rect class="bg" x={0} y={0} width={width} height={height} fill="#e9e6df" />

          {/* Canale de cablu */}
          <g class="duct">
            {Array.from({ length: project.rails.length + 1 }, (_, k) => (
              <g key={k}>
                <rect x={SIDE - 4} y={ductTop(k) + 6} width={innerW + 8} height={DUCT - 12} rx={3} fill="#dcd8cf" stroke="#c9c3b6" />
                <rect x={SIDE - 4} y={ductTop(k) + DUCT / 2 - 0.5} width={innerW + 8} height={1} fill="#cfc9bc" />
              </g>
            ))}
            <rect x={6} y={6} width={SIDE - 12} height={height - 12} rx={3} fill="#dcd8cf" stroke="#c9c3b6" />
            <rect x={SIDE + innerW + 6} y={6} width={SIDE - 12} height={height - 12} rx={3} fill="#dcd8cf" stroke="#c9c3b6" />
          </g>

          {/* Fire prin spate: desenate sub șină și sub aparate */}
          <g class="wires behind" pointer-events="none">{project.wires.map(renderBehind)}</g>

          {project.rails.map((rail, ri) => {
            const W = rail.modules * M;
            const y0 = railY(ri);
            const used = usedModules(rail);
            const pv = preview && preview.railId === rail.id ? preview : null;
            return (
              <g key={rail.id} data-rail-id={rail.id}>
                <text x={SIDE} y={y0 - 5} font-size={11} font-weight={700} fill="#4a463e" pointer-events="none">
                  Rândul {ri + 1}
                </text>
                <text x={SIDE + W} y={y0 - 5} font-size={11} text-anchor="end" fill={used > rail.modules ? '#b42318' : '#6f6a60'} pointer-events="none">
                  {rail.busbarPoles > 0 ? `pieptene ${rail.busbarPoles}P · ` : ''}
                  {used}/{rail.modules} module
                </text>
                {/* Zona în care se pun aparatele (folosită și la calculul tragerii) */}
                <rect class="rail-area" x={SIDE} y={y0} width={W} height={RAIL_H} fill="transparent" />
                <g pointer-events="none">
                  <rect x={SIDE} y={y0 + TOP + BODY_H / 2 - 30} width={W} height={60} fill="#c9cdd2" stroke="#9097a0" />
                  <rect x={SIDE} y={y0 + TOP + BODY_H / 2 - 22} width={W} height={44} fill="#b3b9c0" />
                  {Array.from({ length: rail.modules }, (_, i) => (
                    <g key={i}>
                      <rect x={SIDE + i * M + 10} y={y0 + TOP + BODY_H / 2 - 6} width={M - 20} height={12} rx={3} fill="#9aa1a9" />
                      <text x={SIDE + i * M + M / 2} y={y0 + TOP - 5} font-size={8} text-anchor="middle" fill="#8a8172">
                        {i + 1}
                      </text>
                    </g>
                  ))}
                </g>
                {rail.devices.map((d) => (
                  <g
                    key={d.id}
                    class="device"
                    data-device-id={d.id}
                    transform={`translate(${SIDE + d.x * M},${y0 + TOP})`}
                    opacity={movingId === d.id ? 0.3 : 1}
                    onPointerDown={(e) => props.onDevicePointerDown(e as unknown as PointerEvent, d)}
                  >
                    <title>{`${names.get(d.id) ?? ''} – ${FAMILY_BY_ID[d.family].describe(d.params)}${d.label ? `\n${d.label}` : ''}`}</title>
                    <DeviceSvg d={d} selected={selectedId === d.id} />
                  </g>
                ))}
                {rail.busbarPoles > 0 && (
                  <rect x={SIDE + 2} y={y0 + TOP + 16} width={W - 4} height={5} rx={2} fill="#c97b3a" opacity={0.75} pointer-events="none" />
                )}
                {pv && (
                  <g transform={`translate(${SIDE + pv.device.x * M},${y0 + TOP})`} pointer-events="none">
                    <DeviceSvg d={pv.device} ghost invalid={!pv.valid} />
                  </g>
                )}
              </g>
            );
          })}

          {/* Firele, partea din față */}
          <g class="wires">{wireOrder.map(renderWire)}</g>

          {/* Firele din spate se văd „prin” aparate ca linie punctată; în modul „Leagă fire” se pot selecta */}
          <g class="behind-ghost" pointer-events={tool === 'wire' ? 'auto' : 'none'}>
            {project.wires.map((w) => {
              const r = routes.get(w.id);
              const parts = r?.parts.filter((pt) => pt.behind) ?? [];
              if (!r || !parts.length) return null;
              const c = CONDUCTORS[w.conductor];
              const d = parts.map((pt) => drawPath(r, pt.points)).join('');
              const sel = selectedWireId === w.id;
              return (
                <g
                  key={w.id}
                  class="wire-ghost"
                  data-ghost-id={w.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    props.onWirePointerDown(e as unknown as PointerEvent, w.id);
                  }}
                >
                  <path d={d} fill="none" stroke="transparent" stroke-width={Math.max(7, r.width)} />
                  {sel && <path d={d} fill="none" stroke="#d9822b" stroke-width={r.width + 5} opacity={0.45} />}
                  <path
                    d={d}
                    fill="none"
                    stroke={c.color}
                    stroke-width={Math.max(1.6, r.width * (sel ? 0.55 : 0.4))}
                    stroke-dasharray="5 4"
                    opacity={sel ? 1 : 0.6}
                  />
                </g>
              );
            })}
          </g>

          {/* Mânere pentru mutarea segmentelor firului selectat */}
          {selectedWireId &&
            (() => {
              const r = routes.get(selectedWireId);
              if (!r) return null;
              return (
                <g class="seg-handles">
                  {r.segments.map((seg) => {
                    const p1 = r.points[seg.from];
                    const p2 = r.points[seg.from + 1];
                    const vertical = seg.kind === 's';
                    const mx = (p1.x + p2.x) / 2;
                    const my = (p1.y + p2.y) / 2;
                    return (
                      <g
                        key={seg.kind}
                        class={`seg-handle ${vertical ? 'ew' : 'ns'}`}
                        data-seg={seg.kind}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          props.onSegmentPointerDown(e as unknown as PointerEvent, selectedWireId, seg);
                        }}
                      >
                        <path d={`M${p1.x},${p1.y}L${p2.x},${p2.y}`} stroke="transparent" stroke-width={12} />
                        <rect
                          x={mx - (vertical ? 5 : 9)}
                          y={my - (vertical ? 9 : 5)}
                          width={vertical ? 10 : 18}
                          height={vertical ? 18 : 10}
                          rx={4}
                          fill="#fff"
                          stroke="#d9822b"
                          stroke-width={2}
                        />
                        <path
                          d={vertical ? `M${mx - 2},${my - 4}v8M${mx + 2},${my - 4}v8` : `M${mx - 4},${my - 2}h8M${mx - 4},${my + 2}h8`}
                          stroke="#d9822b"
                          stroke-width={1.2}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })()}

          {/* Firul selectat: punctele de îndoire și locurile cu probleme */}
          {selectedWireId &&
            (() => {
              const r = routes.get(selectedWireId);
              if (!r) return null;
              return (
                <g class="wire-marks">
                  {r.tight.map((q, i) => (
                    <circle key={`t${i}`} class="mark-tight" cx={q.x} cy={q.y} r={r.width / 2 + 4} fill="none" stroke="#e5484d" stroke-width={1.6}>
                      <title>Îndoire prea strânsă</title>
                    </circle>
                  ))}
                  {r.overlap.map((q, i) => (
                    <circle key={`o${i}`} class="mark-overlap" cx={q.x} cy={q.y} r={r.width / 2 + 6} fill="#e5484d" fill-opacity={0.15} stroke="#e5484d" stroke-dasharray="3 2">
                      <title>Firul stă peste alt fir</title>
                    </circle>
                  ))}
                  {r.ctrl?.map((q, i) => (
                    <circle
                      key={`c${i}`}
                      class="ctrl-handle"
                      data-ctrl={i}
                      cx={q.x}
                      cy={q.y}
                      r={5.5}
                      fill="#fff"
                      stroke="#d9822b"
                      stroke-width={2.2}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        props.onCtrlPointerDown(e as unknown as PointerEvent, selectedWireId, i);
                      }}
                      onDblClick={(e) => {
                        e.stopPropagation();
                        props.onCtrlDelete(selectedWireId, i);
                      }}
                    >
                      <title>Trage ca să îndoi firul · dublu-clic îl șterge</title>
                    </circle>
                  ))}
                </g>
              );
            })()}

          {/* Etichetele aparatelor, peste fire (firele trec „pe sub” etichetă) */}
          <g pointer-events="none">
            {project.rails.map((rail, ri) =>
              rail.devices.map((d) => {
                const w = d.width * M;
                return (
                  <g key={d.id} transform={`translate(${SIDE + d.x * M},${railY(ri) + TOP + BODY_H})`} opacity={movingId === d.id ? 0.3 : 1}>
                    <rect x={1} y={3} width={w - 2} height={LABEL_H - 6} rx={2} fill="#fffdf6" stroke="#ddd5c3" />
                    <text x={w / 2} y={15} font-size={9} font-weight={700} text-anchor="middle" fill="#1f3a5f">
                      {names.get(d.id)}
                    </text>
                    <text x={w / 2} y={26} font-size={8.5} text-anchor="middle" fill="#333">
                      {fit(d.label, w)}
                    </text>
                  </g>
                );
              }),
            )}
          </g>

          {/* Bornele pe care se poate da clic, doar în modul „Leagă fire” */}
          {tool === 'wire' && (
            <g class="term-hits">
              {project.rails.flatMap((rail) =>
                rail.devices.flatMap((d) => {
                  const n = FAMILY_BY_ID[d.family].conductors(d.params, d.phase).length;
                  const hitR = Math.min(8, (d.width * M) / n / 2 - 0.5);
                  return (['top', 'bottom'] as const).flatMap((side) =>
                    Array.from({ length: n }, (_, index) => {
                      const t: TerminalRef = { deviceId: d.id, side, index };
                      const pos = terminalPos(project, t)!;
                      const active = !!wireStart && sameTerminal(wireStart, t);
                      return (
                        <circle
                          key={`${d.id}-${side}-${index}`}
                          class={`term-hit${active ? ' active' : ''}`}
                          data-term={`${d.id}:${side}:${index}`}
                          cx={pos.x}
                          cy={pos.y}
                          r={hitR}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            props.onTerminalClick(t);
                          }}
                        >
                          <title>{`${names.get(d.id) ?? ''} · ${side === 'top' ? 'sus' : 'jos'}${terminalRole(d, side) ? ` · ${terminalRole(d, side)}` : ''}`}</title>
                        </circle>
                      );
                    }),
                  );
                }),
              )}
            </g>
          )}

          {startPos && cursor && (
            <path
              d={`M${startPos.x},${startPos.y}L${cursor.x},${cursor.y}`}
              stroke="#d9822b"
              stroke-width={2.5}
              stroke-dasharray="6 4"
              fill="none"
              pointer-events="none"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
