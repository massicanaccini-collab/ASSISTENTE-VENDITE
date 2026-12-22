import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Fuel, Info, ShieldCheck } from 'lucide-react';
import type { ResolvedInsurancePackageInfo } from '../constants/packages';

interface InsurancePackageTooltipProps {
  pkg: ResolvedInsurancePackageInfo;
  children: React.ReactNode;
}

interface PopoverCoords {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
  arrowLeft: number;
}

const POPOVER_WIDTH = 312;
const VIEWPORT_MARGIN = 12;

export const InsurancePackageTooltip: React.FC<InsurancePackageTooltipProps> = ({
  pkg,
  children,
}) => {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = 250;
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'top' | 'bottom' =
      spaceAbove >= estimatedHeight || spaceAbove >= spaceBelow ? 'top' : 'bottom';

    const triggerCenterX = rect.left + rect.width / 2;
    const rawLeft = triggerCenterX - POPOVER_WIDTH / 2;
    const clampedLeft = Math.max(
      VIEWPORT_MARGIN,
      Math.min(rawLeft, window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN)
    );
    const arrowLeft = Math.max(18, Math.min(triggerCenterX - clampedLeft, POPOVER_WIDTH - 18));

    setCoords({
      top: placement === 'top' ? rect.top - 10 : rect.bottom + 10,
      left: clampedLeft,
      placement,
      arrowLeft,
    });
  }, []);

  const handleOpen = useCallback(() => {
    computeCoords();
    setOpen(true);
  }, [computeCoords]);

  const handleClose = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleViewportChange = () => setOpen(false);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open]);

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={handleOpen}
        onBlur={handleClose}
        className="inline-flex items-center gap-1 cursor-help group focus:outline-none"
      >
        <span className="underline decoration-dotted decoration-slate-400/90 underline-offset-[3px] group-hover:decoration-[#0B1F42]">
          {children}
        </span>
        <Info className="w-3 h-3 text-slate-400 group-hover:text-[#0B1F42] shrink-0 transition-colors" />
      </span>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: POPOVER_WIDTH,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : 'translateY(0)',
            }}
            className="no-print z-[9999] pointer-events-none"
          >
            <div className="relative bg-white rounded-xl border border-slate-200/95 shadow-[0_14px_34px_rgba(11,31,66,0.22)] overflow-hidden">
              {/* Top colored header matching package tier */}
              <div
                style={{ backgroundColor: pkg.swatchBg }}
                className="px-3.5 py-2.5 text-white flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-white/95" />
                    <span className="font-display font-extrabold text-xs tracking-wide leading-tight">
                      {pkg.name}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-white/80 font-medium mt-0.5 leading-tight">
                    {pkg.provider}
                  </div>
                </div>
                <span className="text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/15 text-white/95 whitespace-nowrap shrink-0">
                  {pkg.departmentLabel}
                </span>
              </div>

              {/* Coverages Body */}
              <div className="px-3.5 py-3 bg-white">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Contenuto del pacchetto assicurativo
                </div>

                {pkg.note ? (
                  <p className="text-xs text-slate-600 font-medium leading-relaxed">{pkg.note}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {pkg.coverages.map((cov) => (
                      <li
                        key={cov}
                        className="text-[11.5px] text-slate-800 flex items-start gap-2 leading-snug"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-[1px]" />
                        <span className="font-semibold">{cov}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Optional Salesperson Fuel Voucher Reward */}
              {pkg.voucherReward ? (
                <div className="px-3.5 py-2 bg-amber-50/90 border-t border-amber-200/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
                    <Fuel className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Premio Venditore</span>
                  </div>
                  <span className="font-display font-extrabold text-xs text-amber-950 tabular-nums">
                    € {pkg.voucherReward} buoni benzina
                  </span>
                </div>
              ) : null}
            </div>

            {/* Subtle directional caret */}
            <div
              style={{
                left: coords.arrowLeft - 6,
                backgroundColor: coords.placement === 'bottom' ? pkg.swatchBg : undefined,
              }}
              className={`absolute w-3 h-3 rotate-45 ${
                coords.placement === 'top'
                  ? `-bottom-1.5 border-r border-b border-slate-200/95 ${
                      pkg.voucherReward ? 'bg-amber-50' : 'bg-white'
                    }`
                  : '-top-1.5'
              }`}
            />
          </div>,
          document.body
        )}
    </>
  );
};
