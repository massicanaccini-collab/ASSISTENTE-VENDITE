import React, { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface SignaturePadProps {
  value: string;
  onChange: (svgPath: string) => void;
  disabled?: boolean;
}

const WIDTH = 320;
const HEIGHT = 110;

export const SignaturePad: React.FC<SignaturePadProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drawing, setDrawing] = useState(false);

  const getPoint = (e: React.PointerEvent<SVGSVGElement>): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * WIDTH * 10) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * HEIGHT * 10) / 10;
    return {
      x: Math.max(0, Math.min(WIDTH, x)),
      y: Math.max(0, Math.min(HEIGHT, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    setDrawing(true);
    const next = value ? `${value} M ${pt.x} ${pt.y}` : `M ${pt.x} ${pt.y}`;
    onChange(next.slice(0, 15800));
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawing || disabled) return;
    if (value.length >= 15500) return;
    const pt = getPoint(e);
    onChange(`${value} L ${pt.x} ${pt.y}`);
  };

  const handlePointerUp = () => {
    setDrawing(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-600">
          Traccia la tua firma digitale nel riquadro
        </span>
        <button
          type="button"
          disabled={disabled || !value}
          onClick={() => onChange('')}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B00014] disabled:opacity-40 hover:underline cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Cancella firma
        </button>
      </div>

      <div className="rounded-lg border border-slate-300 bg-white overflow-hidden select-none touch-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="w-full h-28 cursor-crosshair block"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <line
            x1="16"
            y1={HEIGHT - 22}
            x2={WIDTH - 16}
            y2={HEIGHT - 22}
            stroke="#E2E8F0"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          {!value && (
            <text
              x={WIDTH / 2}
              y={HEIGHT / 2 + 4}
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="11"
              fontFamily="sans-serif"
            >
              Firma qui con mouse o touch
            </text>
          )}
          {value && (
            <path
              d={value}
              fill="none"
              stroke="#0B1F42"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>
    </div>
  );
};
