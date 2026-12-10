import { FAMILY_BY_ID } from '../data/library';
import { type Device, type Project, usedModules } from '../model/project';
import { BODY_H, DeviceSvg, M } from './DeviceSvg';

export const TOP = 18;
const LABEL_H = 36;
export const RAIL_SVG_H = TOP + BODY_H + LABEL_H;

export interface Preview {
  railId: string;
  device: Device;
  valid: boolean;
}

interface Props {
  project: Project;
  zoom: number;
  selectedId: string | null;
  movingId: string | null;
  preview: Preview | null;
  names: Map<string, string>;
  onSelect(id: string | null): void;
  onDevicePointerDown(e: PointerEvent, d: Device): void;
}

const fit = (s: string, w: number) => {
  const max = Math.max(3, Math.floor(w / 5.6));
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
};

/** Cofretul: rânduri de șină DIN cu aparatele montate. */
export function Board({ project, zoom, selectedId, movingId, preview, names, onSelect, onDevicePointerDown }: Props) {
  const maxMod = Math.max(...project.rails.map((r) => r.modules), 12);
  return (
    <div class="board" style={{ '--zoom': zoom } as never} onPointerDown={(e) => e.target === e.currentTarget && onSelect(null)}>
      <div class="enclosure" style={{ width: `${maxMod * M * zoom + 48}px` }}>
        {project.rails.map((rail, ri) => {
          const W = rail.modules * M;
          const used = usedModules(rail);
          const pv = preview && preview.railId === rail.id ? preview : null;
          return (
            <div class="rail-row" key={rail.id}>
              <div class="rail-caption">
                <b>Rândul {ri + 1}</b>
                <span class={used > rail.modules ? 'warn' : ''}>
                  {rail.busbarPoles > 0 && `pieptene ${rail.busbarPoles}P · `}
                  {used}/{rail.modules} module
                </span>
              </div>
              <svg
                data-rail-id={rail.id}
                class="rail-svg"
                width={W * zoom}
                height={RAIL_SVG_H * zoom}
                viewBox={`0 0 ${W} ${RAIL_SVG_H}`}
                onPointerDown={(e) => e.target === e.currentTarget && onSelect(null)}
              >
                {/* Șina DIN 35 mm */}
                <rect x={0} y={TOP + BODY_H / 2 - 30} width={W} height={60} fill="#c9cdd2" stroke="#9097a0" />
                <rect x={0} y={TOP + BODY_H / 2 - 22} width={W} height={44} fill="#b3b9c0" />
                {Array.from({ length: rail.modules }, (_, i) => (
                  <g key={i} class="slot">
                    <rect x={i * M + 10} y={TOP + BODY_H / 2 - 6} width={M - 20} height={12} rx={3} fill="#9aa1a9" />
                    <text x={i * M + M / 2} y={TOP - 5} font-size={8} text-anchor="middle" fill="#8a8172">
                      {i + 1}
                    </text>
                  </g>
                ))}
                {rail.devices.map((d) => {
                  const w = d.width * M;
                  const name = names.get(d.id) ?? '';
                  const f = FAMILY_BY_ID[d.family];
                  return (
                    <g
                      key={d.id}
                      class="device"
                      data-device-id={d.id}
                      transform={`translate(${d.x * M},${TOP})`}
                      opacity={movingId === d.id ? 0.3 : 1}
                      onPointerDown={(e) => onDevicePointerDown(e as unknown as PointerEvent, d)}
                    >
                      <title>{`${name} – ${f.describe(d.params)}${d.label ? `\n${d.label}` : ''}`}</title>
                      <DeviceSvg d={d} selected={selectedId === d.id} />
                      <g transform={`translate(0,${BODY_H})`}>
                        <rect x={1} y={3} width={w - 2} height={LABEL_H - 6} rx={2} fill="#fffdf6" stroke="#ddd5c3" />
                        <text x={w / 2} y={15} font-size={9} font-weight={700} text-anchor="middle" fill="#1f3a5f">
                          {name}
                        </text>
                        <text x={w / 2} y={26} font-size={8.5} text-anchor="middle" fill="#333">
                          {fit(d.label, w)}
                        </text>
                      </g>
                    </g>
                  );
                })}
                {/* Bară pieptene */}
                {rail.busbarPoles > 0 && (
                  <g pointer-events="none">
                    <rect x={2} y={TOP + 16} width={W - 4} height={5} rx={2} fill="#c97b3a" opacity={0.75} />
                  </g>
                )}
                {pv && (
                  <g transform={`translate(${pv.device.x * M},${TOP})`} pointer-events="none">
                    <DeviceSvg d={pv.device} ghost invalid={!pv.valid} />
                  </g>
                )}
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
}
