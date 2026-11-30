import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { TRADE_IN_DAMAGE_TYPES } from '../../constants/packages';
import type { TradeInDamageMarker, TradeInDamageType } from '../../types';

interface CarDamageMapProps {
  markers: TradeInDamageMarker[];
  readOnly?: boolean;
  onChange?: (next: TradeInDamageMarker[]) => void;
}

function detectCarZone(xPct: number, yPct: number): string {
  const isLeftSide = yPct < 33;
  const isRightSide = yPct > 67;

  if (xPct < 17) {
    if (isLeftSide) return 'Angolo Ant. Sinistro';
    if (isRightSide) return 'Angolo Ant. Destro';
    return 'Paraurti Anteriore';
  }
  if (xPct < 34) {
    if (isLeftSide) return 'Parafango Ant. SX';
    if (isRightSide) return 'Parafango Ant. DX';
    return 'Cofano Motore';
  }
  if (xPct < 52) {
    if (isLeftSide) return 'Portiera Ant. SX';
    if (isRightSide) return 'Portiera Ant. DX';
    return 'Parabrezza / Tetto Ant.';
  }
  if (xPct < 70) {
    if (isLeftSide) return 'Portiera Post. SX';
    if (isRightSide) return 'Portiera Post. DX';
    return 'Tetto';
  }
  if (xPct < 85) {
    if (isLeftSide) return 'Parafango Post. SX';
    if (isRightSide) return 'Parafango Post. DX';
    return 'Lunotto / Bagagliaio';
  }
  if (isLeftSide) return 'Angolo Post. Sinistro';
  if (isRightSide) return 'Angolo Post. Destro';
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

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly || !onChange) return;
    if (markers.length >= 30) return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const x = Math.max(2, Math.min(98, Math.round(rawX * 10) / 10));
    const y = Math.max(4, Math.min(96, Math.round(rawY * 10) / 10));
    const zone = detectCarZone(x, y);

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

          <div className="text-xs text-slate-500">
            Clicca sulla sagoma per segnalare un danno ({markers.length}/30)
          </div>
        </div>
      )}

      {/* Interactive Top-Down Car Silhouette */}
      <div className="relative bg-[#F8FAFC] border border-slate-200 rounded-xl p-3 sm:p-4 select-none">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1 px-1">
          <span>ANTERIORE</span>
          <span>LATO SINISTRO (SOPRA) · LATO DESTRO (SOTTO)</span>
          <span>POSTERIORE</span>
        </div>

        <svg
          viewBox="0 0 600 260"
          onClick={handleSvgClick}
          className={`w-full h-auto max-h-[240px] block ${
            readOnly ? 'cursor-default' : 'cursor-crosshair'
          }`}
          role="img"
          aria-label="Mappa danni vettura vista dall'alto"
        >
          {/* Subtle alignment grid */}
          <line x1="300" y1="12" x2="300" y2="248" stroke="#E2E8F0" strokeDasharray="4 4" />
          <line x1="20" y1="130" x2="580" y2="130" stroke="#E2E8F0" strokeDasharray="4 4" />

          {/* 4 Wheels */}
          <rect x="108" y="18" width="84" height="18" rx="6" fill="#334155" />
          <rect x="408" y="18" width="84" height="18" rx="6" fill="#334155" />
          <rect x="108" y="224" width="84" height="18" rx="6" fill="#334155" />
          <rect x="408" y="224" width="84" height="18" rx="6" fill="#334155" />

          {/* Side Mirrors */}
          <path d="M 192 34 L 204 16 L 222 20 L 214 36 Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
          <path d="M 192 226 L 204 244 L 222 240 L 214 224 Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />

          {/* Outer Vehicle Body */}
          <path
            d="M 78 36 C 42 38, 28 66, 28 130 C 28 194, 42 222, 78 224 L 512 224 C 550 222, 570 198, 570 130 C 570 62, 550 38, 512 36 Z"
            fill="#FFFFFF"
            stroke="#475569"
            strokeWidth="2.4"
          />

          {/* Hood & Front Bumper Lines */}
          <path d="M 64 54 C 54 88, 54 172, 64 206" fill="none" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="94" y1="62" x2="174" y2="70" stroke="#E2E8F0" strokeWidth="1.4" />
          <line x1="94" y1="198" x2="174" y2="190" stroke="#E2E8F0" strokeWidth="1.4" />

          {/* Headlights & Taillights */}
          <path d="M 38 66 C 44 52, 60 44, 74 44" fill="none" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <path d="M 38 194 C 44 208, 60 216, 74 216" fill="none" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <path d="M 560 66 C 554 52, 540 44, 526 44" fill="none" stroke="#B00014" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
          <path d="M 560 194 C 554 208, 540 216, 526 216" fill="none" stroke="#B00014" strokeWidth="3" strokeLinecap="round" opacity="0.65" />

          {/* Cabin / Greenhouse */}
          <path
            d="M 186 58 L 244 64 L 414 64 L 468 58 C 482 78, 482 182, 468 202 L 414 196 L 244 196 L 186 202 C 166 172, 166 88, 186 58 Z"
            fill="#F1F5F9"
            stroke="#64748B"
            strokeWidth="1.8"
          />

          {/* Roof Panel */}
          <rect
            x="246"
            y="68"
            width="166"
            height="124"
            rx="14"
            fill="#FFFFFF"
            stroke="#94A3B8"
            strokeWidth="1.4"
          />

          {/* Door Split Lines */}
          <line x1="322" y1="36" x2="322" y2="68" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="322" y1="192" x2="322" y2="224" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="428" y1="36" x2="428" y2="64" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="428" y1="196" x2="428" y2="224" stroke="#CBD5E1" strokeWidth="1.5" />

          {/* Rear Trunk Seam */}
          <path d="M 520 52 C 530 88, 530 172, 520 208" fill="none" stroke="#CBD5E1" strokeWidth="1.5" />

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
                <circle cx={cx} cy={cy} r="13" fill={fill} opacity="0.18" />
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
