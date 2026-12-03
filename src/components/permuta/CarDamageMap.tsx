import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { TRADE_IN_DAMAGE_TYPES } from '../../constants/packages';
import type { TradeInDamageMarker, TradeInDamageType } from '../../types';

interface CarDamageMapProps {
  markers: TradeInDamageMarker[];
  readOnly?: boolean;
  onChange?: (next: TradeInDamageMarker[]) => void;
}

interface HitZoneDef {
  id: string;
  label: string;
  d: string;
  fill: string;
  hoverFill: string;
  stroke?: string;
}

/**
 * Interior-perspective top-down layout (viewBox 600 x 260):
 * - LEFT (x -> 24): ANTERIORE
 * - RIGHT (x -> 576): POSTERIORE
 * - BOTTOM (y > 130): LATO SINISTRO (LATO GUIDA — steering wheel on front-left seat)
 * - TOP (y < 130): LATO DESTRO (LATO PASSEGGERO)
 */
const CAR_PANEL_ZONES: HitZoneDef[] = [
  // Wheels (outside body)
  {
    id: 'wheel_fr_dx',
    label: 'Ruota / Cerchio Ant. DX (Pass.)',
    d: 'M 110 14 H 184 Q 190 14 190 20 V 34 H 104 V 20 Q 104 14 110 14 Z',
    fill: '#334155',
    hoverFill: '#475569',
    stroke: '#1E293B',
  },
  {
    id: 'wheel_rr_dx',
    label: 'Ruota / Cerchio Post. DX (Pass.)',
    d: 'M 422 14 H 496 Q 502 14 502 20 V 34 H 416 V 20 Q 416 14 422 14 Z',
    fill: '#334155',
    hoverFill: '#475569',
    stroke: '#1E293B',
  },
  {
    id: 'wheel_fl_sx',
    label: 'Ruota / Cerchio Ant. SX (Guida)',
    d: 'M 104 226 H 190 V 240 Q 190 246 184 246 H 110 Q 104 246 104 240 Z',
    fill: '#334155',
    hoverFill: '#475569',
    stroke: '#1E293B',
  },
  {
    id: 'wheel_rl_sx',
    label: 'Ruota / Cerchio Post. SX (Guida)',
    d: 'M 416 226 H 502 V 240 Q 502 246 496 246 H 422 Q 416 246 416 240 Z',
    fill: '#334155',
    hoverFill: '#475569',
    stroke: '#1E293B',
  },

  // Side mirrors
  {
    id: 'mirror_dx',
    label: 'Specchietto DX (Passeggero)',
    d: 'M 192 36 L 204 15 L 224 19 L 216 36 Z',
    fill: '#CBD5E1',
    hoverFill: '#94A3B8',
    stroke: '#64748B',
  },
  {
    id: 'mirror_sx',
    label: 'Specchietto SX (Lato Guida)',
    d: 'M 192 224 L 204 245 L 224 241 L 216 224 Z',
    fill: '#CBD5E1',
    hoverFill: '#94A3B8',
    stroke: '#64748B',
  },

  // Front bumper & corners
  {
    id: 'bumper_front',
    label: 'Paraurti Anteriore',
    d: 'M 24 130 C 24 94, 31 72, 46 64 L 72 68 V 192 L 46 196 C 31 188, 24 166, 24 130 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'corner_fr_dx',
    label: 'Angolo / Faro Ant. DX (Pass.)',
    d: 'M 46 64 C 55 45, 70 36, 94 36 V 68 H 72 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'corner_fl_sx',
    label: 'Angolo / Faro Ant. SX (Guida)',
    d: 'M 46 196 C 55 215, 70 224, 94 224 V 192 H 72 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },

  // Hood & Front Fenders
  {
    id: 'hood',
    label: 'Cofano Motore',
    d: 'M 72 68 L 190 66 C 178 96, 178 164, 190 194 L 72 192 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'fender_fr_dx',
    label: 'Parafango Ant. DX (Pass.)',
    d: 'M 94 36 H 198 V 66 L 94 68 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'fender_fl_sx',
    label: 'Parafango Ant. SX (Guida)',
    d: 'M 94 224 H 198 V 194 L 94 192 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },

  // Windshield
  {
    id: 'windshield',
    label: 'Parabrezza',
    d: 'M 190 66 L 248 70 V 190 L 190 194 C 178 164, 178 96, 190 66 Z',
    fill: '#E2E8F0',
    hoverFill: '#FECACA',
  },

  // Front Doors
  {
    id: 'door_fr_dx',
    label: 'Portiera Ant. DX (Pass.)',
    d: 'M 198 36 H 322 V 70 L 198 66 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'door_fl_sx',
    label: 'Portiera Ant. SX (Guida)',
    d: 'M 198 224 H 322 V 190 L 198 194 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },

  // Rear Doors
  {
    id: 'door_rr_dx',
    label: 'Portiera Post. DX (Pass.)',
    d: 'M 322 36 H 434 V 68 L 322 70 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'door_rl_sx',
    label: 'Portiera Post. SX (Guida)',
    d: 'M 322 224 H 434 V 192 L 322 190 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },

  // Roof
  {
    id: 'roof',
    label: 'Tetto',
    d: 'M 248 70 H 416 V 190 H 248 Z',
    fill: '#F8FAFC',
    hoverFill: '#FEE2E2',
  },

  // Rear Windshield
  {
    id: 'rear_window',
    label: 'Lunotto Posteriore',
    d: 'M 416 70 L 470 66 C 480 96, 480 164, 470 194 L 416 190 Z',
    fill: '#E2E8F0',
    hoverFill: '#FECACA',
  },

  // Rear Quarter Panels / Fenders
  {
    id: 'fender_rr_dx',
    label: 'Parafango Post. DX (Pass.)',
    d: 'M 434 36 H 524 V 68 H 434 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'fender_rl_sx',
    label: 'Parafango Post. SX (Guida)',
    d: 'M 434 224 H 524 V 192 H 434 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },

  // Trunk / Tailgate
  {
    id: 'trunk',
    label: 'Bagagliaio / Portellone',
    d: 'M 470 66 L 532 68 V 192 L 470 194 C 480 164, 480 96, 470 66 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },

  // Rear Corners & Rear Bumper
  {
    id: 'corner_rr_dx',
    label: 'Angolo / Fanale Post. DX (Pass.)',
    d: 'M 524 36 C 544 36, 558 46, 566 66 L 532 68 H 524 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'corner_rl_sx',
    label: 'Angolo / Fanale Post. SX (Guida)',
    d: 'M 524 224 C 544 224, 558 214, 566 194 L 532 192 H 524 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
  {
    id: 'bumper_rear',
    label: 'Paraurti Posteriore',
    d: 'M 532 68 L 566 66 C 574 86, 576 108, 576 130 C 576 152, 574 174, 566 194 L 532 192 Z',
    fill: '#FFFFFF',
    hoverFill: '#FEE2E2',
  },
];

/**
 * Fallback coordinate-to-zone mapper calibrated to exact SVG viewBox (0..600 x 0..260),
 * interior perspective: TOP = DX (Passeggero), BOTTOM = SX (Lato Guida).
 */
function detectCarZoneFromViewBox(vx: number, vy: number): string {
  const isRightSideDx = vy < 68; // Top = Passeggero (DX)
  const isLeftSideSx = vy > 192; // Bottom = Lato Guida (SX)

  if (vx < 72) {
    if (isLeftSideSx) return 'Angolo / Faro Ant. SX (Guida)';
    if (isRightSideDx) return 'Angolo / Faro Ant. DX (Pass.)';
    return 'Paraurti Anteriore';
  }
  if (vx < 194) {
    if (isLeftSideSx) return 'Parafango Ant. SX (Guida)';
    if (isRightSideDx) return 'Parafango Ant. DX (Pass.)';
    return 'Cofano Motore';
  }
  if (vx < 248) {
    if (isLeftSideSx) return 'Portiera Ant. SX (Guida)';
    if (isRightSideDx) return 'Portiera Ant. DX (Pass.)';
    return 'Parabrezza';
  }
  if (vx < 322) {
    if (isLeftSideSx) return 'Portiera Ant. SX (Guida)';
    if (isRightSideDx) return 'Portiera Ant. DX (Pass.)';
    return 'Tetto';
  }
  if (vx < 416) {
    if (isLeftSideSx) return 'Portiera Post. SX (Guida)';
    if (isRightSideDx) return 'Portiera Post. DX (Pass.)';
    return 'Tetto';
  }
  if (vx < 474) {
    if (isLeftSideSx) return 'Parafango Post. SX (Guida)';
    if (isRightSideDx) return 'Parafango Post. DX (Pass.)';
    return 'Lunotto Posteriore';
  }
  if (vx < 532) {
    if (isLeftSideSx) return 'Parafango Post. SX (Guida)';
    if (isRightSideDx) return 'Parafango Post. DX (Pass.)';
    return 'Bagagliaio / Portellone';
  }
  if (isLeftSideSx) return 'Angolo / Fanale Post. SX (Guida)';
  if (isRightSideDx) return 'Angolo / Fanale Post. DX (Pass.)';
  return 'Paraurti Posteriore';
}

function getMarkerColor(type: TradeInDamageType): string {
  const found = TRADE_IN_DAMAGE_TYPES.find((t) => t.value === type);
  return found?.color || '#B00014';
}

export const CarDamageMap: React.FC<CarDamageMapProps> = ({
  markers,
  readOnly = false,
  onChange,
}) => {
  const [selectedType, setSelectedType] = useState<TradeInDamageType>('Ammaccatura');
  const [hoveredZone, setHoveredZone] = useState<string | null>(null);

  const getSvgViewBoxCoords = (
    e: React.MouseEvent<SVGSVGElement>
  ): { vx: number; vy: number } | null => {
    const svg = e.currentTarget;
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return { vx: transformed.x, vy: transformed.y };
    }
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      vx: ((e.clientX - rect.left) / rect.width) * 600,
      vy: ((e.clientY - rect.top) / rect.height) * 260,
    };
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly || !onChange) return;
    if (markers.length >= 30) return;

    const coords = getSvgViewBoxCoords(e);
    if (!coords) return;

    // Ignore clicks well outside the vehicle silhouette
    if (coords.vx < 18 || coords.vx > 582 || coords.vy < 10 || coords.vy > 250) {
      return;
    }

    const targetEl = e.target as Element | null;
    const explicitZone = targetEl?.closest('[data-zone]')?.getAttribute('data-zone') || null;
    const zone = explicitZone || detectCarZoneFromViewBox(coords.vx, coords.vy);

    const x = Math.max(2, Math.min(98, Math.round((coords.vx / 600) * 1000) / 10));
    const y = Math.max(4, Math.min(96, Math.round((coords.vy / 260) * 1000) / 10));

    const newMarker: TradeInDamageMarker = {
      id: `dmg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x,
      y,
      zone,
      type: selectedType,
    };
    onChange([...markers, newMarker]);
  };

  const handleRemoveMarker = (id: string) => {
    if (readOnly || !onChange) return;
    onChange(markers.filter((m) => m.id !== id));
  };

  return (
    <div className="space-y-3">
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {TRADE_IN_DAMAGE_TYPES.map((item) => {
              const active = selectedType === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSelectedType(item.value)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    active
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-xs text-slate-600 flex items-center gap-2">
            {hoveredZone ? (
              <span className="px-2.5 py-1 rounded-md bg-[#0B1F42] text-white font-semibold">
                Zona: {hoveredZone}
              </span>
            ) : (
              <span className="text-slate-500">
                Clicca sulla parte della vettura ({markers.length}/30)
              </span>
            )}
          </div>
        </div>
      )}

      {/* Interactive Top-Down Car Silhouette (Interior Perspective: Bottom = SX Guida, Top = DX Passeggero) */}
      <div className="relative bg-[#F8FAFC] border border-slate-200 rounded-xl p-3 sm:p-4 select-none">
        <div className="flex items-center justify-between text-[11px] font-mono font-semibold text-slate-500 mb-1.5 px-1">
          <span>← ANTERIORE</span>
          <span className="text-slate-600">LATO DESTRO · PASSEGGERO (DX)</span>
          <span>POSTERIORE →</span>
        </div>

        <div className="w-full max-w-[660px] mx-auto">
          <svg
            viewBox="0 0 600 260"
            onClick={handleSvgClick}
            onMouseLeave={() => setHoveredZone(null)}
            className={`w-full aspect-[600/260] block ${
              readOnly ? 'cursor-default' : 'cursor-crosshair'
            }`}
            role="img"
            aria-label="Mappa danni vettura vista dall'alto con prospettiva dall'interno (Lato Guida SX in basso, Lato Passeggero DX in alto)"
          >
            {/* Subtle alignment guide */}
            <line
              x1="300"
              y1="10"
              x2="300"
              y2="250"
              stroke="#E2E8F0"
              strokeDasharray="4 4"
              pointerEvents="none"
            />
            <line
              x1="16"
              y1="130"
              x2="584"
              y2="130"
              stroke="#E2E8F0"
              strokeDasharray="4 4"
              pointerEvents="none"
            />

            {/* Interactive Individual Vehicle Panels */}
            {CAR_PANEL_ZONES.map((panel) => {
              const isHovered = !readOnly && hoveredZone === panel.label;
              return (
                <path
                  key={panel.id}
                  data-zone={panel.label}
                  d={panel.d}
                  fill={isHovered ? panel.hoverFill : panel.fill}
                  stroke={panel.stroke || '#94A3B8'}
                  strokeWidth={isHovered ? '2' : '1.25'}
                  strokeLinejoin="round"
                  onMouseEnter={() => {
                    if (!readOnly) setHoveredZone(panel.label);
                  }}
                  className="transition-colors duration-100"
                >
                  <title>{panel.label}</title>
                </path>
              );
            })}

            {/* Crisp Outer Vehicle Contour (non-blocking) */}
            <path
              d="M 94 36 C 58 36, 24 66, 24 130 C 24 194, 58 224, 94 224 H 524 C 556 224, 576 196, 576 130 C 576 64, 556 36, 524 36 Z"
              fill="none"
              stroke="#334155"
              strokeWidth="2.4"
              pointerEvents="none"
            />

            {/* Headlights (Front Left/Right) & Taillights (Rear Left/Right) */}
            <path
              d="M 36 68 C 44 52, 60 44, 76 44"
              fill="none"
              stroke="#64748B"
              strokeWidth="3.2"
              strokeLinecap="round"
              pointerEvents="none"
            />
            <path
              d="M 36 192 C 44 208, 60 216, 76 216"
              fill="none"
              stroke="#64748B"
              strokeWidth="3.2"
              strokeLinecap="round"
              pointerEvents="none"
            />
            <path
              d="M 564 68 C 556 52, 542 44, 526 44"
              fill="none"
              stroke="#B00014"
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.78"
              pointerEvents="none"
            />
            <path
              d="M 564 192 C 556 208, 542 216, 526 216"
              fill="none"
              stroke="#B00014"
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.78"
              pointerEvents="none"
            />

            {/* Hood Accent Creases */}
            <line
              x1="92"
              y1="82"
              x2="174"
              y2="88"
              stroke="#CBD5E1"
              strokeWidth="1.2"
              pointerEvents="none"
            />
            <line
              x1="92"
              y1="178"
              x2="174"
              y2="172"
              stroke="#CBD5E1"
              strokeWidth="1.2"
              pointerEvents="none"
            />

            {/* Driver Steering Wheel Indicator on Front-Left Seat (SX / Bottom-Left of Cabin) */}
            <g pointerEvents="none" opacity="0.88">
              <circle
                cx="266"
                cy="160"
                r="11"
                fill="#FFFFFF"
                stroke="#0B1F42"
                strokeWidth="2.2"
              />
              <circle cx="266" cy="160" r="3" fill="#0B1F42" />
              <line x1="256" y1="160" x2="276" y2="160" stroke="#0B1F42" strokeWidth="1.6" />
              <line x1="266" y1="160" x2="266" y2="170" stroke="#0B1F42" strokeWidth="1.6" />
              <text
                x="283"
                y="163"
                fill="#0B1F42"
                fontSize="9"
                fontWeight="700"
                fontFamily="monospace"
              >
                GUIDA (SX)
              </text>
            </g>

            {/* Damage Pins */}
            {markers.map((marker, idx) => {
              const cx = (marker.x / 100) * 600;
              const cy = (marker.y / 100) * 260;
              const fill = getMarkerColor(marker.type);
              return (
                <g
                  key={marker.id}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (!readOnly) handleRemoveMarker(marker.id);
                  }}
                  className={readOnly ? '' : 'cursor-pointer'}
                >
                  <title>
                    #{idx + 1} · {marker.type} · {marker.zone}
                    {readOnly ? '' : ' (clicca per rimuovere)'}
                  </title>
                  <circle cx={cx} cy={cy} r="13" fill={fill} opacity="0.2" />
                  <circle cx={cx} cy={cy} r="9.5" fill={fill} stroke="#FFFFFF" strokeWidth="2" />
                  <text
                    x={cx}
                    y={cy + 3.5}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono font-semibold text-slate-500 mt-1.5 px-1">
          <span>ANT. SX = LATO GUIDA</span>
          <span className="text-[#0B1F42] font-bold">LATO SINISTRO · LATO GUIDA (SX)</span>
          <span>POST. SX</span>
        </div>
      </div>

      {/* Indexed Damage List */}
      {markers.length > 0 ? (
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white overflow-hidden">
          {markers.map((marker, idx) => (
            <div
              key={marker.id}
              className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-5 h-5 rounded-full text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: getMarkerColor(marker.type) }}
                >
                  {idx + 1}
                </span>
                <span className="font-semibold text-[#0B1F42] truncate">{marker.zone}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 whitespace-nowrap">{marker.type}</span>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleRemoveMarker(marker.id)}
                  title="Rimuovi punto danno"
                  className="p-1 text-slate-400 hover:text-[#B00014] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Nessun danno carrozzeria segnalato sulla sagoma veicolo.
        </p>
      )}
    </div>
  );
};
