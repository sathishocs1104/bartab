import { memo, useId } from 'react';

// Crisp isometric 3D-style table illustrations matching the Waiter Tables view.
export const TableIllustration = memo(function TableIllustration({ number = '1', seats = 4, round = true, ring = 'mint' }) {
  const id = useId().replace(/:/g, '');
  const ringColors = {
    mint: { stroke: '#6ee7b7', glow: 'rgba(110, 231, 183, 0.30)' },
    amber: { stroke: '#fcd34d', glow: 'rgba(252, 211, 77, 0.30)' },
    coral: { stroke: '#fda4af', glow: 'rgba(253, 164, 175, 0.30)' },
  }[ring] || { stroke: '#6ee7b7', glow: 'rgba(110, 231, 183, 0.30)' };

  const count = Math.max(1, Math.floor(Number(seats) || 4));
  const presetAngles = {
    1: [180],
    2: [180, 0],
    3: [210, 330, 90],
    4: [220, 320, 40, 140],
    6: [210, 270, 330, 30, 90, 150],
    8: [210, 250, 290, 330, 30, 70, 110, 150],
  };
  const chairAngles = presetAngles[count] || Array.from({ length: count }, (_, i) => -90 + (360 / count) * i);

  const renderChair = (deg, idx) => {
    const rad = (deg * Math.PI) / 180;
    const rx = round ? 46 : 45;
    const ry = round ? 30 : 29;
    const cx = 70 + Math.cos(rad) * rx;
    const cy = 62 + Math.sin(rad) * ry;
    const isBack = Math.sin(rad) < 0;
    return (
      <g key={idx} data-table-chair="" transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`} opacity={isBack ? 0.92 : 1}>
        {/* Chair legs */}
        <line x1="-8" y1="8" x2="-8" y2="20" stroke="#3b261d" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="8" y1="8" x2="8" y2="20" stroke="#3b261d" strokeWidth="2.4" strokeLinecap="round" />
        {/* Seat cushion */}
        <ellipse cx="0" cy="6" rx="11" ry="6.5" fill="#6d48a8" stroke="#4c2d7a" strokeWidth="1" />
        {/* Backrest */}
        <path
          d={isBack ? 'M-10,3 Q-11,-12 0,-13 Q11,-12 10,3 Z' : 'M-9,5 Q-10,-8 0,-9 Q10,-8 9,5 Z'}
          fill={`url(#${id}-chairGrad)`}
          stroke="#4c2d7a"
          strokeWidth="1"
        />
      </g>
    );
  };

  const backChairs = chairAngles.map((deg, idx) => (Math.sin((deg * Math.PI) / 180) < 0 ? renderChair(deg, idx) : null));
  const frontChairs = chairAngles.map((deg, idx) => (Math.sin((deg * Math.PI) / 180) >= 0 ? renderChair(deg, idx) : null));

  return (
    <svg viewBox="0 0 140 120" className="h-auto w-full select-none drop-shadow-sm" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-woodTop`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#eab377" />
          <stop offset="55%" stopColor="#d49254" />
          <stop offset="100%" stopColor="#b87339" />
        </linearGradient>
        <linearGradient id={`${id}-woodEdge`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b87339" />
          <stop offset="100%" stopColor="#854d22" />
        </linearGradient>
        <linearGradient id={`${id}-chairGrad`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#5b3596" />
        </linearGradient>
      </defs>

      {/* Soft colored floor ring */}
      <ellipse cx="70" cy="86" rx="54" ry="26" fill={ringColors.glow} stroke={ringColors.stroke} strokeWidth="2.5" />

      {/* Back chairs */}
      {backChairs}

      {/* Table pedestal / legs */}
      <rect x="65" y="60" width="10" height="24" rx="3" fill="#4a2e1f" />
      <ellipse cx="70" cy="84" rx="18" ry="6.5" fill="#3a2317" />

      {/* Tabletop */}
      {round ? (
        <>
          <ellipse cx="70" cy="56" rx="36" ry="21" fill={`url(#${id}-woodEdge)`} />
          <ellipse cx="70" cy="52" rx="36" ry="20" fill={`url(#${id}-woodTop)`} stroke="#f6cda0" strokeWidth="1" />
        </>
      ) : (
        <>
          <path d="M32,53 L70,34 L108,53 L108,58 L70,77 L32,58 Z" fill={`url(#${id}-woodEdge)`} />
          <path d="M32,52 L70,33 L108,52 L70,71 Z" fill={`url(#${id}-woodTop)`} stroke="#f6cda0" strokeWidth="1" />
        </>
      )}

      {/* Small centerpiece plant */}
      <g transform="translate(70, 39)">
        <ellipse cx="0" cy="6" rx="5.5" ry="3" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="0.8" />
        <path d="M-4,5 L-3,0 L3,0 L4,5 Z" fill="#f8fafc" />
        <circle cx="-3" cy="-3" r="3.5" fill="#22c55e" />
        <circle cx="3" cy="-3" r="3.5" fill="#16a34a" />
        <circle cx="0" cy="-6" r="3.8" fill="#4ade80" />
      </g>

      {/* Numbered table tent card */}
      <g transform="translate(52, 45)">
        <path d="M0 18 5 0h29l3 18Z" fill="#fff" stroke="#cbd5e1" strokeWidth=".9" />
        <path d="m34 0 6 15-3 3Z" fill="#e2e8f0" />
        <text x="18" y="13" textAnchor="middle" fontSize="11" fontWeight="900" fill="#1e1b4b" textLength={String(number).length > 4 ? 29 : undefined} lengthAdjust="spacingAndGlyphs">{number}</text>
      </g>

      {/* Front chairs */}
      {frontChairs}
    </svg>
  );
});

export function HeroCornerArt() {
  return (
    <svg viewBox="0 0 280 120" className="pointer-events-none h-[96px] w-[224px] select-none sm:h-[112px] sm:w-[262px]" aria-hidden="true">
      <defs>
        <radialGradient id="lampGlow" cx="50%" cy="22%" r="60%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.80" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="heroWood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#eab377" />
          <stop offset="100%" stopColor="#c98245" />
        </linearGradient>
        <linearGradient id="heroChair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8b6eb8" />
          <stop offset="100%" stopColor="#654994" />
        </linearGradient>
      </defs>
      <circle cx="150" cy="36" r="56" fill="url(#lampGlow)" />
      <line x1="150" y1="0" x2="150" y2="22" stroke="#94a3b8" strokeWidth="1.8" />
      <path d="M128,34 Q150,11 172,34 Z" fill="#d97706" />
      <ellipse cx="150" cy="34" rx="22" ry="4.5" fill="#fef3c7" />
      {/* Background purple chairs */}
      <path d="M68,94 Q70,64 90,64 Q110,64 112,94 Z" fill="url(#heroChair)" opacity="0.85" />
      <path d="M192,94 Q194,64 214,64 Q234,64 236,94 Z" fill="url(#heroChair)" opacity="0.85" />
      <path d="M22,120 Q24,84 46,84 Q68,84 70,120 Z" fill="url(#heroChair)" opacity="0.72" />
      {/* Wooden tabletop */}
      <ellipse cx="152" cy="108" rx="82" ry="20" fill="#b87339" opacity="0.92" />
      <ellipse cx="152" cy="103" rx="82" ry="18" fill="url(#heroWood)" />
      {/* Table centerpiece plant */}
      <g transform="translate(152, 88)">
        <rect x="-6" y="4" width="12" height="10" rx="2.5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.8" />
        <circle cx="-4" cy="-1" r="4.5" fill="#22c55e" />
        <circle cx="4" cy="-1" r="4.5" fill="#16a34a" />
        <circle cx="0" cy="-5" r="5" fill="#4ade80" />
      </g>
      <rect x="128" y="96" width="4" height="6" rx="1" fill="#e2e8f0" />
      <rect x="172" y="94" width="5" height="7" rx="1.5" fill="#f8fafc" />
    </svg>
  );
}
