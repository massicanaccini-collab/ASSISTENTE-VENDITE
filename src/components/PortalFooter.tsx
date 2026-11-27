import React from 'react';

export const PortalFooter: React.FC = () => {
  return (
    <footer className="no-print border-t border-slate-200/80 bg-white/80 px-4 sm:px-6 py-2.5 text-[11px] text-slate-500">
      <div className="max-w-[1920px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-1 sm:gap-4 text-center sm:text-left">
        <span className="font-medium text-slate-600">
          Created by <strong className="font-semibold text-[#0B1F42]">Massimiliano Canaccini</strong>{' '}
          <span className="text-slate-400" aria-hidden="true">·</span> F&amp;I Manager Gruppo Palmucci
        </span>
        <span className="text-slate-500">
          Ad uso esclusivamente interno — Materiale riservato, vietata la riproduzione e la divulgazione a terzi.
        </span>
      </div>
    </footer>
  );
};
