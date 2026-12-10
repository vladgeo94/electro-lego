import { FAMILY_BY_ID } from '../data/library';
import { CONDUCTORS, type Conductor } from '../model/conductors';
import { BLOCK_BOT_Y, BLOCK_TOP_Y, BODY_H, M, TERM_BOT_Y, TERM_TOP_Y, terminalX } from '../model/layout';
import { type Device, terminalRole } from '../model/project';

export { BODY_H, M };

const LAMP_COLORS: Record<string, string> = {
  Verde: '#3fb950',
  Roșu: '#e5484d',
  Galben: '#f5c518',
  Alb: '#f4f4f4',
};

function Terminals({ list, w, y }: { list: Conductor[]; w: number; y: number }) {
  return (
    <g>
      {list.map((c, i) => {
        const info = CONDUCTORS[c];
        const cx = terminalX(w, i, list.length);
        return (
          <g key={i}>
            <circle cx={cx} cy={y} r={5} fill={info.color} stroke="#fff" stroke-width={1.2} />
            {info.stripe && <circle cx={cx} cy={y} r={2.3} fill={info.stripe} />}
          </g>
        );
      })}
    </g>
  );
}

function Glyph({ d, w }: { d: Device; w: number }) {
  const f = FAMILY_BY_ID[d.family];
  const cy = BODY_H / 2;
  const p = d.params;
  switch (f.glyph) {
    case 'lever':
    case 'lever-test': {
      const lw = Math.min(w - 12, 14 + (w - M) * 0.8);
      return (
        <g>
          <rect x={(w - lw) / 2} y={cy - 22} width={lw} height={44} rx={4} fill="#e6e2d8" stroke="#b7b0a2" />
          <rect x={(w - lw) / 2 + 3} y={cy - 18} width={lw - 6} height={18} rx={3} fill="#27313d" />
          <rect x={w / 2 - 5} y={cy + 6} width={10} height={4} rx={1} fill="#3fb950" />
          {f.glyph === 'lever-test' && (
            <g>
              <circle cx={w - 9} cy={cy + 34} r={6} fill="#f5c518" stroke="#a88a0e" />
              <text x={w - 9} y={cy + 37} font-size={8} text-anchor="middle" font-weight={700} fill="#4a3c00">
                T
              </text>
            </g>
          )}
        </g>
      );
    }
    case 'spd':
    case 'fuse': {
      const n = Math.max(1, d.width);
      return (
        <g>
          {Array.from({ length: n }, (_, i) => {
            const x = i * M + 7;
            return (
              <g key={i}>
                <rect x={x} y={cy - 30} width={M - 14} height={60} rx={3} fill="#e6e2d8" stroke="#b7b0a2" />
                {f.glyph === 'spd' ? (
                  <rect x={x + 5} y={cy - 6} width={M - 24} height={12} rx={2} fill="#3fb950" />
                ) : (
                  <g>
                    <rect x={x + 4} y={cy - 20} width={M - 22} height={40} rx={5} fill="#fff" stroke="#999" />
                    <line x1={x + (M - 14) / 2} y1={cy - 14} x2={x + (M - 14) / 2} y2={cy + 14} stroke="#c07b2a" stroke-width={2} />
                  </g>
                )}
              </g>
            );
          })}
        </g>
      );
    }
    case 'contactor':
    case 'relay':
      return (
        <g>
          <rect x={6} y={cy - 26} width={w - 12} height={30} rx={3} fill="#e6e2d8" stroke="#b7b0a2" />
          <rect x={w / 2 - 6} y={cy - 18} width={12} height={14} rx={2} fill="#27313d" />
          <circle cx={w / 2} cy={cy + 18} r={4} fill="#f2994a" />
          <text x={w / 2} y={cy + 38} font-size={8} text-anchor="middle" fill="#555">
            {f.glyph === 'contactor' ? 'A1 A2' : p.contacts}
          </text>
        </g>
      );
    case 'timer':
      return (
        <g>
          <circle cx={w / 2} cy={cy - 14} r={11} fill="#e6e2d8" stroke="#8b8478" />
          <line x1={w / 2} y1={cy - 14} x2={w / 2 + 6} y2={cy - 22} stroke="#27313d" stroke-width={2} />
          <circle cx={w / 2} cy={cy + 16} r={7} fill="#e6e2d8" stroke="#8b8478" />
          <circle cx={w / 2} cy={cy + 34} r={3} fill="#3fb950" />
        </g>
      );
    case 'clock':
      return p.kind === 'Analogic zilnic' ? (
        <g>
          <circle cx={w / 2} cy={cy} r={Math.min(30, w / 2 - 6)} fill="#fff" stroke="#8b8478" stroke-width={2} />
          <line x1={w / 2} y1={cy} x2={w / 2} y2={cy - 18} stroke="#27313d" stroke-width={2} />
          <line x1={w / 2} y1={cy} x2={w / 2 + 12} y2={cy + 4} stroke="#27313d" stroke-width={2} />
        </g>
      ) : (
        <g>
          <rect x={5} y={cy - 24} width={w - 10} height={22} rx={2} fill="#b8d8c0" stroke="#6f8f77" />
          <text x={w / 2} y={cy - 9} font-size={9} text-anchor="middle" font-family="monospace" fill="#1d3b26">
            12:00
          </text>
          <rect x={7} y={cy + 6} width={8} height={6} rx={1} fill="#999" />
          <rect x={w - 15} y={cy + 6} width={8} height={6} rx={1} fill="#999" />
        </g>
      );
    case 'terminal': {
      const n = Math.max(1, Number(p.count) || 1);
      const color = CONDUCTORS[(p.kind as Conductor) || 'PE'];
      const r = Math.min(3.6, w / n / 2 - 1);
      return (
        <g>
          <rect x={3} y={cy - 22} width={w - 6} height={62} rx={2} fill={color.color} opacity={0.9} />
          {color.stripe && <rect x={3} y={cy + 3} width={w - 6} height={12} fill={color.stripe} />}
          {Array.from({ length: n }, (_, i) => {
            const x = terminalX(w, i, n);
            return (
              <g key={i}>
                <circle cx={x} cy={BLOCK_TOP_Y} r={r} fill="#e6e6e6" stroke="#333" stroke-width={0.8} />
                <circle cx={x} cy={BLOCK_BOT_Y} r={r} fill="#e6e6e6" stroke="#333" stroke-width={0.8} />
              </g>
            );
          })}
        </g>
      );
    }
    case 'lamp': {
      const three = p.count === '3';
      const cols = three ? ['#e5484d', '#f5c518', '#3fb950'] : [LAMP_COLORS[p.color] ?? '#3fb950'];
      return (
        <g>
          {cols.map((c, i) => (
            <circle key={i} cx={w / 2} cy={cy + (three ? (i - 1) * 22 : 0)} r={three ? 8 : 12} fill={c} stroke="#6b6458" stroke-width={2} />
          ))}
        </g>
      );
    }
    case 'socket':
      return (
        <g>
          <circle cx={w / 2} cy={cy} r={Math.min(34, w / 2 - 6)} fill="#ece8df" stroke="#8b8478" stroke-width={2} />
          <circle cx={w / 2 - 10} cy={cy} r={3.5} fill="#27313d" />
          <circle cx={w / 2 + 10} cy={cy} r={3.5} fill="#27313d" />
          <rect x={w / 2 - 3} y={cy - 30} width={6} height={6} fill="#b7b0a2" />
          <rect x={w / 2 - 3} y={cy + 24} width={6} height={6} fill="#b7b0a2" />
        </g>
      );
    case 'meter':
      return (
        <g>
          <rect x={5} y={cy - 30} width={w - 10} height={24} rx={2} fill="#b8d8c0" stroke="#6f8f77" />
          <text x={w / 2} y={cy - 14} font-size={w > M ? 10 : 7} text-anchor="middle" font-family="monospace" fill="#1d3b26">
            {w > M ? '00123.4' : '0123'}
          </text>
          <circle cx={w / 2} cy={cy + 10} r={3} fill="#e5484d" />
        </g>
      );
  }
}

interface Props {
  d: Device;
  selected?: boolean;
  ghost?: boolean;
  invalid?: boolean;
}

/** Desenul unui aparat, în coordonate locale (0,0 = colțul stânga-sus al corpului). */
export function DeviceSvg({ d, selected, ghost, invalid }: Props) {
  const f = FAMILY_BY_ID[d.family];
  const w = d.width * M;
  const list = f.conductors(d.params, d.phase);
  return (
    <g opacity={ghost ? 0.75 : 1}>
      <rect
        x={1}
        y={0}
        width={w - 2}
        height={BODY_H}
        rx={4}
        fill={invalid ? '#fde2e1' : '#fbfaf7'}
        stroke={invalid ? '#e5484d' : selected ? '#d9822b' : '#9aa0a6'}
        stroke-width={selected || invalid ? 3 : 1}
      />
      <rect x={2} y={1} width={w - 4} height={13} rx={3} fill={f.color} />
      <text x={w / 2} y={11} font-size={9} text-anchor="middle" fill="#fff" font-weight={700}>
        {w >= 2 * M ? f.short : f.short.slice(0, 4)}
      </text>
      {!f.terminalRows && <Terminals list={list} w={w} y={TERM_TOP_Y} />}
      {f.flow && (['top', 'bottom'] as const).map((side) => {
        const role = terminalRole(d, side)!;
        return (
          <text
            key={side}
            class={`flow-mark flow-${role.toLowerCase()}`}
            data-flow={`${side}:${role}`}
            x={w / 2}
            y={side === 'top' ? TERM_TOP_Y + 13 : TERM_BOT_Y - 8}
            font-size={7}
            font-weight={800}
            text-anchor="middle"
            fill={role === 'IN' ? '#1a7f37' : '#bc4c00'}
          >
            {`${d.feedBottom ? '▲' : '▼'} ${role}`}
          </text>
        );
      })}
      <text x={w / 2} y={f.flow ? 50 : 44} font-size={w >= 2 * M ? 12 : 10} text-anchor="middle" font-weight={700} fill="#1b2430">
        {f.rating(d.params)}
      </text>
      <Glyph d={d} w={w} />
      {!f.terminalRows && <Terminals list={list} w={w} y={TERM_BOT_Y} />}
    </g>
  );
}
