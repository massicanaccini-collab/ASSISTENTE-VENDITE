import React from 'react';
import { USED_PARTNER_URLS } from '../constants/packages';
import type {
  DealershipCompanyId,
  DealershipSettingsDoc,
  FormulaCode,
  TableRowMap,
  UsedAgeTier,
  UsedMacroFormula,
} from '../types';

export type FinanziariaKey =
  | 'stellantis'
  | 'deutsche-bank'
  | 'insidea'
  | 'avvera'
  | 'agos'
  | 'compass'
  | 'findomestic'
  | 'santander'
  | 'ca-autobank';

interface PalmucciLogoProps {
  variant?: 'dark' | 'light' | 'compact';
  className?: string;
}

/**
 * Corporate Identity Mark for Gruppo Palmucci (Dal 1956)
 */
export const PalmucciLogo: React.FC<PalmucciLogoProps> = ({
  variant = 'light',
  className = '',
}) => {
  const isDarkSurface = variant === 'dark';

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
        <svg
          viewBox="0 0 38 38"
          className="w-8 h-8 shrink-0"
          role="img"
          aria-label="Logo Gruppo Palmucci"
        >
          <defs>
            <linearGradient id="palmucciNavyCompact" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0B1F42" />
              <stop offset="100%" stopColor="#16356B" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="36" height="36" rx="8" fill="url(#palmucciNavyCompact)" />
          <path
            d="M9 28V10h9.5c4.6 0 7.5 2.4 7.5 6.3 0 3.9-2.9 6.3-7.5 6.3H14v5.4H9zm5-9.5h4.2c1.8 0 2.9-.8 2.9-2.2s-1.1-2.2-2.9-2.2H14v4.4z"
            fill="#FFFFFF"
          />
          <path d="M23.5 28L29.5 10H33l-6 18h-3.5z" fill="#C8102E" />
        </svg>
        <span className="font-display font-extrabold text-[15px] tracking-tight text-[#0B1F42] whitespace-nowrap">
          GRUPPO <span className="text-[#B00014]">PALMUCCI</span>
        </span>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3.5 ${className}`}>
      <svg
        viewBox="0 0 56 56"
        className="w-12 h-12 shrink-0 drop-shadow-xs"
        role="img"
        aria-label="Stemma Gruppo Palmucci"
      >
        <defs>
          <linearGradient id="palmucciCrestBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isDarkSurface ? '#152F5C' : '#0B1F42'} />
            <stop offset="100%" stopColor={isDarkSurface ? '#0A1935' : '#16356B'} />
          </linearGradient>
          <linearGradient id="palmucciCrimson" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D61830" />
            <stop offset="100%" stopColor="#9B0012" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="52"
          height="52"
          rx="12"
          fill="url(#palmucciCrestBg)"
          stroke={isDarkSurface ? 'rgba(255,255,255,0.22)' : '#0B1F42'}
          strokeWidth="1.5"
        />
        <rect
          x="5.5"
          y="5.5"
          width="45"
          height="45"
          rx="9"
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />
        <path
          d="M14 40V16h13.2c6.2 0 10.1 3.3 10.1 8.6 0 5.3-3.9 8.6-10.1 8.6H20.8V40H14zm6.8-12.7h5.8c2.6 0 4.1-1.1 4.1-2.8 0-1.8-1.5-2.8-4.1-2.8h-5.8v5.6z"
          fill="#FFFFFF"
        />
        <path d="M33.2 40L41.8 16h5.1L38.3 40h-5.1z" fill="url(#palmucciCrimson)" />
        <rect x="14" y="43.5" width="28" height="2" rx="1" fill="rgba(255,255,255,0.35)" />
      </svg>

      <div className="min-w-0">
        <div
          className={`font-display font-extrabold tracking-tight leading-none ${
            isDarkSurface ? 'text-white text-base' : 'text-[#0B1F42] text-base'
          }`}
        >
          GRUPPO
          <span className={`ml-1.5 font-extrabold ${isDarkSurface ? 'text-[#F87171]' : 'text-[#B00014]'}`}>
            PALMUCCI
          </span>
        </div>
        <div
          className={`text-[11px] font-medium mt-1.5 tracking-wide ${
            isDarkSurface ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          Dott. M. Palmucci S.p.A. · Nuova 4M S.r.l.
        </div>
      </div>
    </div>
  );
};

interface DealershipCompanyLogoProps {
  companyId: DealershipCompanyId;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

/**
 * Official dealership logo plate for Dott. M. Palmucci S.p.A. and Nuova 4M S.r.l.
 */
export const DealershipCompanyLogo: React.FC<DealershipCompanyLogoProps> = ({
  companyId,
  size = 'md',
  className = '',
}) => {
  if (companyId === 'nuova-4m') {
    const dims =
      size === 'xl'
        ? 'h-24 sm:h-28 w-full px-5 py-2.5 rounded-xl shadow-[0_2px_10px_rgba(11,31,66,0.06)]'
        : size === 'lg'
          ? 'h-16 w-24 px-2 py-1 rounded-xl'
          : size === 'sm'
            ? 'h-9 w-14 px-1.5 py-0.5 rounded-lg'
            : 'h-12 w-18 px-2 py-1 rounded-xl';
    return (
      <div
        className={`bg-white border border-slate-200/90 flex items-center justify-center overflow-hidden shrink-0 select-none ${dims} ${className}`}
      >
        <img
          src="/assets/aistudio/NUOVA_4M_d697391d.jpg"
          alt="Logo Nuova 4M S.r.l."
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const dims =
    size === 'xl'
      ? 'h-24 sm:h-28 w-full px-5 py-2.5 rounded-xl shadow-[0_2px_10px_rgba(11,31,66,0.06)]'
      : size === 'lg'
        ? 'h-16 w-48 px-3 py-1.5 rounded-xl'
        : size === 'sm'
          ? 'h-9 w-28 px-2 py-1 rounded-lg'
          : 'h-12 w-40 px-2.5 py-1 rounded-xl';
  return (
    <div
      className={`bg-white border border-slate-200/90 flex items-center justify-center overflow-hidden shrink-0 select-none ${dims} ${className}`}
    >
      <img
        src="/assets/aistudio/PALMUCCI_873cd7c5.jpg"
        alt="Logo Dott. M. Palmucci S.p.A."
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-full h-full object-contain"
      />
    </div>
  );
};

interface BrandLogoProps {
  brandId?: string;
  brandName: string;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

function normalizeBrandKey(brandId: string | undefined, brandName: string): string {
  const idLower = (brandId || '').trim().toLowerCase();
  const nameLower = (brandName || '').trim().toLowerCase();
  const raw = `${idLower} ${nameLower}`;
  if (raw.includes('fiat') && (raw.includes('prof') || raw.includes('commercial')))
    return 'fiat-professional';
  if (raw.includes('fiat')) return 'fiat';
  if (raw.includes('jeep')) return 'jeep';
  if (raw.includes('alfa')) return 'alfa-romeo';
  if (raw.includes('lancia')) return 'lancia';
  if (raw.includes('abarth')) return 'abarth';
  if (raw.includes('peugeot')) return 'peugeot';
  if (raw.includes('opel')) return 'opel';
  if (raw.includes('citro')) return 'citroen';
  if (raw.includes('mitsubishi')) return 'mitsubishi';
  if (raw.includes('leapmotor') || raw.includes('leap')) return 'leapmotor';
  if (raw.includes('dfsk')) return 'dfsk';
  if (raw.includes('faw')) return 'faw';
  if (raw.includes('volvo')) return 'volvo';
  if (raw.includes('mazda')) return 'mazda';
  if (
    idLower === '4m-dr' ||
    idLower === 'dr' ||
    nameLower === 'dr' ||
    /(?:^|[\s_-])dr(?:$|[\s_-])/.test(nameLower)
  )
    return 'dr';
  if (
    idLower === '4m-evo' ||
    idLower === 'evo' ||
    nameLower === 'evo' ||
    /(?:^|[\s_-])evo(?:$|[\s_-])/.test(nameLower)
  )
    return 'evo';
  if (raw.includes('usato') || raw.includes('selection')) return 'usato';
  return 'generic';
}

interface OfficialBrandAsset {
  src: string;
  alt: string;
  containerBg: string;
  imgClass: string;
  borderClass: string;
}

const OFFICIAL_BRAND_ASSETS: Record<string, OfficialBrandAsset> = {
  fiat: {
    src: '/assets/aistudio/image_cfb182a3.png',
    alt: 'Logo ufficiale FIAT',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain px-1.5 py-0.5',
    borderClass: 'border-slate-800/80',
  },
  leapmotor: {
    src: '/assets/aistudio/image_cd9559b8.png',
    alt: 'Logo ufficiale Leapmotor',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain scale-[1.08]',
    borderClass: 'border-slate-800/80',
  },
  jeep: {
    src: '/assets/aistudio/image_b315a5cb.png',
    alt: 'Logo ufficiale Jeep',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain scale-[1.15] [filter:brightness(0.7)_contrast(5)]',
    borderClass: 'border-slate-800/80',
  },
  'alfa-romeo': {
    src: '/assets/aistudio/image_ec3b3449.png',
    alt: 'Logo ufficiale Alfa Romeo',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain p-0.5',
    borderClass: 'border-slate-800/80',
  },
  lancia: {
    src: '/assets/aistudio/image_1c42fa04.png',
    alt: 'Logo ufficiale Lancia',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-cover scale-[1.22]',
    borderClass: 'border-slate-800/80',
  },
  peugeot: {
    src: '/assets/aistudio/image_d3a173d0.png',
    alt: 'Logo ufficiale Peugeot',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain p-0.5',
    borderClass: 'border-slate-800/80',
  },
  mitsubishi: {
    src: '/assets/aistudio/image_849950a6.png',
    alt: 'Logo ufficiale Mitsubishi',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain p-0.5',
    borderClass: 'border-slate-800/80',
  },
  'fiat-professional': {
    src: '/assets/aistudio/image_e43584a8.png',
    alt: 'Logo ufficiale FIAT Professional',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-cover scale-[1.06]',
    borderClass: 'border-slate-800/80',
  },
  dfsk: {
    src: '/assets/aistudio/image_0b582696.png',
    alt: 'Logo ufficiale DFSK',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-cover scale-[1.18]',
    borderClass: 'border-slate-800/80',
  },
  faw: {
    src: '/assets/aistudio/image_6a519670.png',
    alt: 'Logo ufficiale FAW',
    containerBg: 'bg-[#191919]',
    imgClass: 'w-full h-full object-contain scale-[1.35]',
    borderClass: 'border-slate-800/80',
  },
  volvo: {
    src: '/assets/aistudio/image_57eae64c.png',
    alt: 'Logo ufficiale VOLVO',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-cover scale-[1.04]',
    borderClass: 'border-slate-800/80',
  },
  mazda: {
    src: '/assets/aistudio/image_b6688503.png',
    alt: 'Logo ufficiale MAZDA',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-cover scale-[1.02]',
    borderClass: 'border-slate-800/80',
  },
  dr: {
    src: '/assets/aistudio/image_3d2471ec.png',
    alt: 'Logo ufficiale DR',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain scale-[1.16]',
    borderClass: 'border-slate-800/80',
  },
  evo: {
    src: '/assets/aistudio/image_2853825d.png',
    alt: 'Logo ufficiale EVO',
    containerBg: 'bg-black',
    imgClass: 'w-full h-full object-contain scale-[1.16]',
    borderClass: 'border-slate-800/80',
  },
};

/**
 * Official automotive brand marks for Dott. M. Palmucci S.p.A.
 * Uses the dealership's official uploaded PNG logos with clean executive framing.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  brandId,
  brandName,
  accentColor = '#B00014',
  size = 'md',
  inverted = false,
}) => {
  const key = normalizeBrandKey(brandId, brandName);
  const official = OFFICIAL_BRAND_ASSETS[key];

  if (official) {
    const boxSize =
      size === 'lg'
        ? 'h-14 w-28 rounded-xl'
        : size === 'sm'
        ? 'h-9 w-20 rounded-lg'
        : 'h-11 w-24 rounded-lg';

    const ringOverride = inverted ? 'border-white/25' : official.borderClass;

    return (
      <div
        className={`relative overflow-hidden border flex items-center justify-center shrink-0 select-none ${boxSize} ${official.containerBg} ${ringOverride}`}
      >
        <img
          src={official.src}
          alt={official.alt}
          referrerPolicy="no-referrer"
          draggable={false}
          className={official.imgClass}
        />
      </div>
    );
  }

  const dims =
    size === 'lg'
      ? 'h-14 w-28'
      : size === 'sm'
      ? 'h-9 w-20'
      : 'h-11 w-24';

  switch (key) {
    case 'abarth':
      return (
        <svg viewBox="0 0 138 46" className={dims} role="img" aria-label="Logo Abarth">
          <rect x="2" y="3" width="134" height="40" rx="7" fill="#111827" stroke="#DC2626" strokeWidth="1.5" />
          <path d="M14 10h22v16c0 6-11 10-11 10s-11-4-11-10V10z" fill="#FACC15" stroke="#E5E7EB" strokeWidth="1.3" />
          <path d="M25 10h11v16c0 6-11 10-11 10V10z" fill="#DC2626" />
          <rect x="14" y="10" width="22" height="6" fill="#0F172A" />
          <path
            d="M25 19c1.5 0 2.5 1.2 2.5 2.8 0 2-1.5 3.8-2.5 5.2-1-1.4-2.5-3.2-2.5-5.2 0-1.6 1-2.8 2.5-2.8zm-5 2.5l2.5 1.5m7.5-1.5L27.5 23m-4.5 2.5l-2 2.5m6-2.5l2 2.5"
            stroke="#0F172A"
            strokeWidth="1.6"
            fill="#0F172A"
            strokeLinecap="round"
          />
          <text
            x="86"
            y="28"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="900"
            fontSize="15"
            letterSpacing="2"
          >
            ABARTH
          </text>
        </svg>
      );

    case 'opel':
      return (
        <svg viewBox="0 0 132 46" className={dims} role="img" aria-label="Logo Opel">
          <rect x="2" y="3" width="128" height="40" rx="7" fill="#111827" stroke="#EAB308" strokeWidth="1.5" />
          <circle cx="26" cy="23" r="11" fill="none" stroke="#FACC15" strokeWidth="2.2" />
          <path d="M11 24l14-4-2 5 17-3-14 4 2-5-17 3z" fill="#FACC15" />
          <text
            x="84"
            y="29"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="17"
            letterSpacing="3"
          >
            OPEL
          </text>
        </svg>
      );

    case 'citroen':
      return (
        <svg viewBox="0 0 142 46" className={dims} role="img" aria-label="Logo Citroën">
          <rect x="2" y="3" width="138" height="40" rx="7" fill="#18181B" stroke="#B91C1C" strokeWidth="1.5" />
          <ellipse cx="26" cy="23" rx="11" ry="13.5" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
          <path
            d="M19 22l7-6 7 6M19 29l7-6 7 6"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="88"
            y="28"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="14"
            letterSpacing="2"
          >
            CITROËN
          </text>
        </svg>
      );

    case 'usato':
      return (
        <svg viewBox="0 0 142 46" className={dims} role="img" aria-label="Logo Usato Garantito">
          <rect x="2" y="3" width="138" height="40" rx="7" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.5" />
          <path
            d="M18 23l5 5 11-11"
            stroke="#34D399"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="86"
            y="22"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="12.5"
            letterSpacing="1.8"
          >
            USATO
          </text>
          <text
            x="86"
            y="34"
            textAnchor="middle"
            fill="#94A3B8"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="8.5"
            letterSpacing="1.8"
          >
            CERTIFICATO
          </text>
        </svg>
      );

    default: {
      const cleanLabel = brandName.trim().toUpperCase().slice(0, 12) || 'BRAND';
      const initials = cleanLabel.slice(0, 2);
      return (
        <svg viewBox="0 0 140 46" className={dims} role="img" aria-label={`Logo ${brandName}`}>
          <rect
            x="2"
            y="3"
            width="136"
            height="40"
            rx="7"
            fill={accentColor}
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.5"
          />
          <circle cx="24" cy="23" r="11" fill="rgba(255,255,255,0.18)" />
          <text
            x="24"
            y="27"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="11"
          >
            {initials}
          </text>
          <text
            x="84"
            y="28"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="13"
            letterSpacing="1.2"
          >
            {cleanLabel}
          </text>
        </svg>
      );
    }
  }
};

interface FinanziariaLogoProps {
  provider: FinanziariaKey;
  size?: 'xs' | 'sm' | 'md';
}

/**
 * Official corporate logos for Stellantis F.S., Deutsche Bank, Avvera, Agos, Compass, Findomestic, and Insidea
 */
export const FinanziariaLogo: React.FC<FinanziariaLogoProps> = ({ provider, size = 'md' }) => {
  if (provider === 'stellantis') {
    const box =
      size === 'xs'
        ? 'h-6 w-24 rounded'
        : size === 'sm'
          ? 'h-9 w-36 rounded-md'
          : 'h-11 w-44 rounded-lg';
    return (
      <div
        className={`relative overflow-hidden bg-[#233A7E] flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <img
          src="/assets/aistudio/image_51023467.png"
          alt="Stellantis Financial Services"
          referrerPolicy="no-referrer"
          draggable={false}
          className="h-[172%] w-auto max-w-none object-contain"
        />
      </div>
    );
  }

  if (provider === 'deutsche-bank') {
    const box =
      size === 'xs'
        ? 'h-6 w-24 rounded px-1.5 py-0.5'
        : size === 'sm'
          ? 'h-8 w-36 rounded-md px-2 py-1'
          : 'h-10 w-44 rounded-lg px-2.5 py-1.5';
    return (
      <div
        className={`relative overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <img
          src="/assets/aistudio/image_7dcf456d.png"
          alt="Deutsche Bank"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (provider === 'avvera') {
    const box =
      size === 'xs'
        ? 'h-6 w-22 rounded px-1.5 py-0.5'
        : size === 'sm'
          ? 'h-8 w-32 rounded-md px-2 py-1'
          : 'h-10 w-40 rounded-lg px-2.5 py-1';
    return (
      <div
        className={`relative overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <img
          src="/assets/aistudio/image_131a2980.png"
          alt="Avvera Gruppo Credem"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (provider === 'agos') {
    const box =
      size === 'xs'
        ? 'h-6 w-20 rounded px-1.5 py-0.5'
        : size === 'sm'
          ? 'h-8 w-32 rounded-md px-2 py-0.5'
          : 'h-10 w-40 rounded-lg px-2.5 py-1';
    return (
      <div
        className={`relative overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <img
          src="/assets/aistudio/image_9a16ad53.png"
          alt="Agos"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (provider === 'compass') {
    const box =
      size === 'xs'
        ? 'h-6 w-24 rounded px-1.5 py-0.5'
        : size === 'sm'
          ? 'h-8 w-36 rounded-md px-2 py-1'
          : 'h-10 w-44 rounded-lg px-2.5 py-1';
    return (
      <div
        className={`relative overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <img
          src="/assets/aistudio/image_946c8f5a.png"
          alt="Compass Gruppo Mediobanca"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (provider === 'findomestic') {
    const box =
      size === 'xs'
        ? 'h-6 w-24 rounded px-1.5 py-0.5'
        : size === 'sm'
          ? 'h-8 w-36 rounded-md px-2 py-1'
          : 'h-10 w-44 rounded-lg px-2.5 py-1';
    return (
      <div
        className={`relative overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <img
          src="/assets/aistudio/image_ca16f6a5.png"
          alt="Findomestic Gruppo BNP Paribas"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  if (provider === 'santander') {
    const box =
      size === 'xs'
        ? 'h-6 w-24 rounded px-1.5 py-0.5'
        : size === 'sm'
          ? 'h-8 w-36 rounded-md px-2 py-0.5'
          : 'h-10 w-44 rounded-lg px-2.5 py-1';
    return (
      <div
        className={`relative overflow-hidden bg-[#EC0000] border border-[#C80000] flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <svg
          viewBox="0 0 180 36"
          className="w-full h-full"
          role="img"
          aria-label="Santander Consumer Bank"
        >
          <path
            d="M24 25.5c-4.2 0-7.4-2.1-7.4-5.1 0-2 1.3-3.5 3.1-4.6-.4 1.3.2 2.4 1.4 3.3l1.9 1.3c1 .7 1.5 1.4 1.5 2.2 0 .7-.5 1.2-1.3 1.5 1.8-.3 3.2-1.5 3.2-3 0-1.3-.8-2.4-2.4-3.5l-1.9-1.3c-1.5-1-2.2-2.1-2.2-3.4 0-1.3.8-2.4 2.2-3.2-.5 1.2-.1 2.2 1 3l1.7 1.2c1.7 1.2 2.7 2.4 2.7 4.2 0 .9-.3 1.7-.9 2.4 1.6-.7 2.8-2.2 2.8-4 0-2.1-1.3-3.7-3.4-5.1-1-.7-1.5-1.5-1.4-2.5 3.8 1.4 7.7 4.4 7.7 8.4 0 4.8-3.8 8.2-7.3 8.2z"
            fill="#FFFFFF"
          />
          <text
            x="40"
            y="22.5"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="16"
            letterSpacing="0.2"
          >
            Santander
          </text>
          <text
            x="41"
            y="31"
            fill="#FEE2E2"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
            fontSize="6.5"
            letterSpacing="0.9"
          >
            CONSUMER BANK
          </text>
        </svg>
      </div>
    );
  }

  if (provider === 'ca-autobank') {
    const box =
      size === 'xs'
        ? 'h-6 w-24 rounded px-1.5 py-0.5'
        : size === 'sm'
          ? 'h-8 w-36 rounded-md px-2 py-0.5'
          : 'h-10 w-44 rounded-lg px-2.5 py-1';
    return (
      <div
        className={`relative overflow-hidden bg-white border border-slate-200/90 flex items-center justify-center shrink-0 select-none ${box}`}
      >
        <svg
          viewBox="0 0 184 36"
          className="w-full h-full"
          role="img"
          aria-label="CA Auto Bank"
        >
          <rect x="6" y="7" width="28" height="22" rx="4" fill="#007D8F" />
          <text
            x="20"
            y="22"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="900"
            fontSize="12.5"
            letterSpacing="0.4"
          >
            CA
          </text>
          <rect x="6" y="25.5" width="28" height="3.5" rx="1.2" fill="#E30613" />
          <text
            x="41"
            y="20.5"
            fill="#0B1F42"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="800"
            fontSize="13.5"
            letterSpacing="0.3"
          >
            AUTO BANK
          </text>
          <text
            x="41.5"
            y="29.5"
            fill="#007D8F"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            fontSize="6.3"
            letterSpacing="0.8"
          >
            CRÉDIT AGRICOLE
          </text>
        </svg>
      </div>
    );
  }

  // Insidea
  const box =
    size === 'xs'
      ? 'h-6 w-22 rounded px-1.5 py-0.5'
      : size === 'sm'
        ? 'h-8 w-32 rounded-md px-2 py-0.5'
        : 'h-10 w-40 rounded-lg px-2.5 py-0.5';
  return (
    <div
      className={`relative overflow-hidden bg-white border border-slate-200/80 flex items-center justify-center shrink-0 select-none ${box}`}
    >
      <img
        src="/assets/aistudio/image_3d8fa1ef.png"
        alt="Insidea Only For Dealer"
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-full h-full object-contain"
      />
    </div>
  );
};

interface UsedTierLogoProps {
  tier: UsedAgeTier;
  size?: 'sm' | 'md';
}

/**
 * Crisp executive emblems for the 3 Used Vehicle Age Tiers: EVOLUTION, SMART, VINTAGE
 */
export const UsedTierLogo: React.FC<UsedTierLogoProps> = ({ tier, size = 'sm' }) => {
  const dims = size === 'md' ? 'w-12 h-12' : 'w-10 h-10';

  if (tier === 'EVOLUTION') {
    return (
      <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} role="img" aria-label="Emblema Evolution">
        <rect x="1.5" y="1.5" width="41" height="41" rx="10" fill="#0B1F42" stroke="#1E3A6D" strokeWidth="1.2" />
        <path
          d="M12 28l7.5-7.5 4.5 4.5L32 16"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M26 16h6v6"
          fill="none"
          stroke="#F87171"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="12" y1="32.5" x2="32" y2="32.5" stroke="rgba(255,255,255,0.35)" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (tier === 'SMART') {
    return (
      <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} role="img" aria-label="Emblema Smart">
        <rect x="1.5" y="1.5" width="41" height="41" rx="10" fill="#1E293B" stroke="#475569" strokeWidth="1.2" />
        <polygon
          points="22,9.5 33,16 33,28 22,34.5 11,28 11,16"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <circle cx="22" cy="22" r="4.2" fill="#F87171" />
      </svg>
    );
  }

  // VINTAGE
  return (
    <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} role="img" aria-label="Emblema Vintage">
      <rect x="1.5" y="1.5" width="41" height="41" rx="10" fill="#B00014" stroke="#991B1B" strokeWidth="1.2" />
      <circle cx="22" cy="22" r="10.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
      <path
        d="M22 15.5V22l4.8 3.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="22" cy="22" r="1.6" fill="#FFFFFF" />
    </svg>
  );
};

interface UsedMacroLogoProps {
  macro: UsedMacroFormula;
  selected?: boolean;
  compact?: boolean;
}

/**
 * Distinct executive brand emblems for Used Cars Macro Formulas:
 * - PROMO: Formula Promo Palmucci (crimson crest with gold campaign star & ribbon)
 * - STANDARD: Formula Standard Prezzo Contanti (corporate navy architectural seal)
 */
export const UsedMacroLogo: React.FC<UsedMacroLogoProps> = ({
  macro,
  selected = false,
  compact = false,
}) => {
  const dims = compact ? 'w-9 h-9' : 'w-12 h-12';
  if (macro === 'PROMO') {
    return (
      <svg
        viewBox="0 0 56 56"
        className={`${dims} shrink-0`}
        role="img"
        aria-label="Logo Formula Promo Palmucci"
      >
        <defs>
          <linearGradient id="promoCrestGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#C8102E" />
            <stop offset="100%" stopColor="#8A0010" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="52"
          height="52"
          rx="14"
          fill="url(#promoCrestGrad)"
          stroke={selected ? '#F59E0B' : '#991B1B'}
          strokeWidth={selected ? '2' : '1.2'}
        />
        {/* Inner precision shield */}
        <path
          d="M28 10.5l14 5.2v11.6c0 8.6-6 15.2-14 17.7-8-2.5-14-9.1-14-17.7V15.7l14-5.2z"
          fill="rgba(255,255,255,0.12)"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        {/* Campaign star emblem */}
        <path
          d="M28 17.5l2.45 5.15 5.65.72-4.15 3.92 1.06 5.61L28 30.15 22.99 32.9l1.06-5.61-4.15-3.92 5.65-.72L28 17.5z"
          fill="#FBBF24"
          stroke="#FFFFFF"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Executive bottom bar */}
        <line
          x1="19"
          y1="47.2"
          x2="37"
          y2="47.2"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // STANDARD — Prezzo Contanti
  return (
    <svg
      viewBox="0 0 56 56"
      className={`${dims} shrink-0`}
      role="img"
      aria-label="Logo Formula Standard"
    >
      <defs>
        <linearGradient id="standardNavyGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0F2957" />
          <stop offset="100%" stopColor="#081630" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="52"
        height="52"
        rx="14"
        fill="url(#standardNavyGrad)"
        stroke={selected ? '#94A3B8' : '#1E3A6D'}
        strokeWidth={selected ? '2' : '1.2'}
      />
      {/* Architectural pediment & classic financial columns */}
      <path
        d="M14.5 21.5L28 13l13.5 8.5H14.5z"
        fill="rgba(255,255,255,0.14)"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <line x1="19" y1="25.5" x2="19" y2="36.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
      <line x1="28" y1="25.5" x2="28" y2="36.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
      <line x1="37" y1="25.5" x2="37" y2="36.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
      {/* Base plinth & crimson Palmucci signature stripe */}
      <line x1="14" y1="40.2" x2="42" y2="40.2" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="18" y1="45.2" x2="38" y2="45.2" stroke="#E11D48" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
};

interface FormulaLogoProps {
  formula: FormulaCode;
  selected?: boolean;
  compact?: boolean;
}

/**
 * Custom executive emblems for each financing formula (Lineare, Valore VGF, Flex Steps, Leasing)
 */
export const FormulaLogo: React.FC<FormulaLogoProps> = ({
  formula,
  selected = false,
  compact = false,
}) => {
  const plateBg = selected ? '#FFFFFF' : '#F1F5F9';
  const plateStroke = selected ? '#64748B' : '#CBD5E1';
  const primary = '#0B1F42';
  const accent = '#B00014';
  const soft = selected ? '#64748B' : '#94A3B8';
  const dims = compact ? 'w-8 h-8' : 'w-10 h-10';

  switch (formula) {
    case 'L':
      // Formula Lineare: balanced constant monthly bars + precision baseline
      return (
        <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} role="img" aria-label="Logo Formula Lineare">
          <rect x="1.5" y="1.5" width="41" height="41" rx="10" fill={plateBg} stroke={plateStroke} strokeWidth="1.2" />
          <rect x="10" y="15" width="4.5" height="14" rx="1.8" fill={primary} />
          <rect x="17" y="15" width="4.5" height="14" rx="1.8" fill={primary} />
          <rect x="24" y="15" width="4.5" height="14" rx="1.8" fill={primary} />
          <rect x="31" y="15" width="4.5" height="14" rx="1.8" fill={accent} />
          <line x1="9" y1="32.5" x2="35.5" y2="32.5" stroke={soft} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="10" y1="11.5" x2="35" y2="11.5" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'V':
      // Formula Valore (VGF): guaranteed future value protective shield + ascending value diamond
      return (
        <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} role="img" aria-label="Logo Formula Valore VGF">
          <rect x="1.5" y="1.5" width="41" height="41" rx="10" fill={plateBg} stroke={plateStroke} strokeWidth="1.2" />
          <path
            d="M22 8.5l11 4.2v8.8c0 6.8-4.7 12.1-11 14-6.3-1.9-11-7.2-11-14v-8.8L22 8.5z"
            fill="none"
            stroke={primary}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M16.5 22.5l3.8 3.8 7.5-8"
            fill="none"
            stroke={accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="13.5" r="1.4" fill={soft} />
        </svg>
      );

    case 'D':
      // Formula Flex (Rateale Steps): architectural two-stage step progression with dynamic transition
      return (
        <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} role="img" aria-label="Logo Formula Flex Steps">
          <rect x="1.5" y="1.5" width="41" height="41" rx="10" fill={plateBg} stroke={plateStroke} strokeWidth="1.2" />
          <rect x="9.5" y="24" width="10.5" height="9" rx="2" fill={primary} />
          <rect x="24" y="14" width="10.5" height="19" rx="2" fill={accent} />
          <path
            d="M12 19.5h5.5l4-5.5"
            fill="none"
            stroke={primary}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M18.2 14h3.3v3.3"
            fill="none"
            stroke={primary}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'E':
    default:
      // Formula Leasing: executive mobility key & contract wheel-arc emblem
      return (
        <svg viewBox="0 0 44 44" className={`${dims} shrink-0`} role="img" aria-label="Logo Formula Leasing">
          <rect x="1.5" y="1.5" width="41" height="41" rx="10" fill={plateBg} stroke={plateStroke} strokeWidth="1.2" />
          <circle cx="17" cy="22" r="6.2" fill="none" stroke={primary} strokeWidth="2.3" />
          <circle cx="17" cy="22" r="2" fill={accent} />
          <path
            d="M23.2 22H35m-4.2 0v4.2m4.2-4.2v3"
            fill="none"
            stroke={primary}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 11.5h19"
            stroke={soft}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M12.5 32.5h13"
            stroke={accent}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};

export interface ResolvedFinanziariaTarget {
  provider: FinanziariaKey;
  label: string;
  url: string;
  hasInsideaPackage: boolean;
  insideaUrl: string;
}

/**
 * Inspects a financing solution row and resolves the matching financial partner portal URL.
 */
export function resolveFinanziariaForRow(
  row: TableRowMap,
  headers: string[],
  settings: DealershipSettingsDoc
): ResolvedFinanziariaTarget {
  const finColIdx = headers.findIndex((h) => /finanziaria|banca|istituto/i.test(h));
  const finValue = (finColIdx >= 0 ? row[String(finColIdx)] : Object.values(row).join(' ')) || '';
  const allValues = Object.values(row).join(' ').toUpperCase();
  const finUpper = finValue.toUpperCase();

  const hasInsideaPackage = allValues.includes('INSIDEA');

  if (finUpper.includes('AVVERA') || finUpper.includes('CREDEM')) {
    return {
      provider: 'avvera',
      label: 'Avvera (Gruppo Credem)',
      url: settings.avveraUrl || 'https://crea.avverafinanziamenti.it/sales-network-fe/dashboard',
      hasInsideaPackage,
      insideaUrl: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
    };
  }

  if (finUpper.includes('AGOS')) {
    return {
      provider: 'agos',
      label: 'Agos',
      url: USED_PARTNER_URLS.agos,
      hasInsideaPackage,
      insideaUrl: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
    };
  }

  if (finUpper.includes('COMPASS')) {
    return {
      provider: 'compass',
      label: 'Compass',
      url: USED_PARTNER_URLS.compass,
      hasInsideaPackage,
      insideaUrl: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
    };
  }

  if (finUpper.includes('FINDOMESTIC')) {
    return {
      provider: 'findomestic',
      label: 'Findomestic',
      url: USED_PARTNER_URLS.findomestic,
      hasInsideaPackage,
      insideaUrl: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
    };
  }

  if (finUpper.includes('DEUTSCHE') || finUpper.includes('DB ')) {
    return {
      provider: 'deutsche-bank',
      label: 'Deutsche Bank (db easy)',
      url: settings.deutscheBankUrl || 'https://dbeasy.it',
      hasInsideaPackage,
      insideaUrl: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
    };
  }

  if (finUpper.includes('INSIDEA')) {
    return {
      provider: 'insidea',
      label: 'Insidea Preventivatore',
      url: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
      hasInsideaPackage: true,
      insideaUrl: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
    };
  }

  return {
    provider: 'stellantis',
    label: 'Stellantis Financial Services',
    url: settings.stellantisUrl || 'https://it-dealer-finance.stellantis.com/',
    hasInsideaPackage,
    insideaUrl: settings.insideaUrl || 'https://preventivatore.insidea.it/login',
  };
}
