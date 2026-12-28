/**
 * Ilustraciones propias para las categorías del catálogo.
 * Se dibujan con SVG/CSS (sin imágenes remotas ni iconos genéricos) para dar
 * personalidad gráfica a cada categoría y mantener el despliegue autocontenido.
 */

interface CategoryArtProps {
  category: string;
  className?: string;
}

const PALETTES: Record<string, { bg: string; accent: string }> = {
  Todos: { bg: 'from-[#2b2150] to-[#172235]', accent: '#c4b5fd' },
  Familiares: { bg: 'from-[#153f38] to-[#142436]', accent: '#6ee7b7' },
  Arcade: { bg: 'from-[#193c5c] to-[#221d4a]', accent: '#67e8f9' },
  'Mundo 3D': { bg: 'from-[#2b1c59] to-[#12203d]', accent: '#c4b5fd' },
  'Trivia y conocimiento': { bg: 'from-[#2d2557] to-[#172235]', accent: '#fcd34d' },
  Palabras: { bg: 'from-[#19374a] to-[#142235]', accent: '#67e8f9' },
  Estrategia: { bg: 'from-[#3b2a16] to-[#1d2232]', accent: '#fbbf24' },
  Competitivos: { bg: 'from-[#44202e] to-[#1d2232]', accent: '#fda4af' },
  'Fiesta y reuniones': { bg: 'from-[#3a2150] to-[#1c2940]', accent: '#f9a8d4' },
};

export function categoryPalette(category: string) {
  return PALETTES[category] ?? PALETTES.Todos;
}

export function CategoryArt({ category, className }: CategoryArtProps) {
  return (
    <svg viewBox="0 0 180 92" className={className} role="presentation" aria-hidden focusable="false">
      {category === 'Todos' && <TodosArt />}
      {category === 'Familiares' && <FamiliaresArt />}
      {category === 'Arcade' && <ArcadeArt />}
      {category === 'Mundo 3D' && <Mundo3DArt />}
      {category === 'Trivia y conocimiento' && <TriviaArt />}
      {category === 'Palabras' && <PalabrasArt />}
      {category === 'Estrategia' && <EstrategiaArt />}
      {category === 'Competitivos' && <CompetitivosArt />}
      {category === 'Fiesta y reuniones' && <FiestaArt />}
      {!PALETTES[category] && <TodosArt />}
    </svg>
  );
}

function TodosArt() {
  return (
    <g>
      <circle cx="142" cy="22" r="24" fill="#8b5cf6" opacity="0.25" />
      <rect x="34" y="30" width="36" height="36" rx="9" transform="rotate(-12 52 48)" fill="#8b5cf6" />
      <circle cx="45" cy="42" r="3.2" fill="#fff" />
      <circle cx="59" cy="49" r="3.2" fill="#fff" />
      <circle cx="50" cy="58" r="3.2" fill="#fff" />
      <rect x="76" y="18" width="40" height="40" rx="10" transform="rotate(9 96 38)" fill="#22d3ee" />
      <circle cx="89" cy="31" r="3.2" fill="#0b1120" />
      <circle cx="103" cy="38" r="3.2" fill="#0b1120" />
      <circle cx="94" cy="47" r="3.2" fill="#0b1120" />
      <rect x="112" y="42" width="32" height="32" rx="9" transform="rotate(-5 128 58)" fill="#f59e0b" />
      <path d="M121 57l5 4 9-9" stroke="#241604" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 22l2.4 5.4L34 30l-5.6 2.6L26 38l-2.4-5.4L18 30l5.6-2.6z" fill="#fcd34d" />
    </g>
  );
}

function FamiliaresArt() {
  return (
    <g>
      <circle cx="144" cy="62" r="26" fill="#34d399" opacity="0.18" />
      <path d="M30 52L62 24l32 28v28H30z" fill="#34d399" />
      <path d="M62 24L22 56" stroke="#6ee7b7" strokeWidth="5" strokeLinecap="round" />
      <rect x="54" y="58" width="16" height="22" rx="4" fill="#0f2d28" />
      <rect x="38" y="54" width="11" height="11" rx="3" fill="#fcd34d" />
      <path d="M102 58c-8-8-17-3-15 5 1.5 6 10 10 15 13 5-3 13.5-7 15-13 2-8-7-13-15-5z" fill="#fb7185" />
      <circle cx="126" cy="46" r="11" fill="#fcd34d" />
      <circle cx="126" cy="46" r="4.5" fill="#1d2232" />
      <path d="M146 28l2.5 5.5L154 36l-5.5 2.5L146 44l-2.5-5.5L138 36l5.5-2.5z" fill="#6ee7b7" />
    </g>
  );
}

function ArcadeArt() {
  return (
    <g>
      <circle cx="145" cy="28" r="24" fill="#22d3ee" opacity="0.18" />
      <path d="M16 72c28-20 55-20 84-2s58 15 82-7v22H16z" fill="#22d3ee" opacity="0.55" />
      <path d="M16 76c30-12 58-10 86 2s54 8 78-5v14H16z" fill="#8b5cf6" opacity="0.7" />
      <circle cx="66" cy="42" r="18" fill="#67e8f9" />
      <circle cx="59" cy="39" r="2.5" fill="#0b1120" />
      <circle cx="73" cy="39" r="2.5" fill="#0b1120" />
      <path d="M62 47c3 3 6 3 9 0" stroke="#0b1120" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M118 22l3.8 7.7 8.5 1.2-6.1 6 1.4 8.4-7.6-4-7.6 4 1.4-8.4-6.1-6 8.5-1.2z" fill="#fcd34d" />
      <path d="M130 52l8 16 8-16z" fill="#fb7185" />
      <path d="M28 26l2.5 5.5L36 34l-5.5 2.5L28 42l-2.5-5.5L20 34l5.5-2.5z" fill="#f9a8d4" />
      <circle cx="154" cy="58" r="4.5" fill="#fcd34d" />
    </g>
  );
}

function Mundo3DArt() {
  return (
    <g>
      <circle cx="146" cy="24" r="23" fill="#c4b5fd" opacity="0.18" />
      <path d="M56 20l32 16v31L56 51V20z" fill="#8b5cf6" />
      <path d="M88 36l32-16v31L88 67V36z" fill="#4c1d95" />
      <path d="M56 20l32-16 32 16-32 16-32-16z" fill="#a78bfa" />
      <path d="M56 51v24l32 18V87m0 6l32-18V51" fill="none" stroke="#c4b5fd" strokeWidth="2.6" strokeLinejoin="round" opacity="0.75" />
      <path d="M118 79l15 8v17l-15-8z" fill="#22d3ee" opacity="0.85" />
      <circle cx="144" cy="58" r="7" fill="#fde047" />
      <circle cx="144" cy="58" r="12" fill="none" stroke="#fef3c7" strokeWidth="2" opacity="0.7" />
      <path d="M26 62l2.6 5.6L34 70l-5.4 2.5L26 78l-2.5-5.5L18 70l5.5-2.4z" fill="#f9a8d4" />
      <circle cx="154" cy="38" r="3" fill="#67e8f9" />
    </g>
  );
}

function TriviaArt() {
  return (
    <g>
      <circle cx="40" cy="48" r="28" fill="#f59e0b" opacity="0.16" />
      <circle cx="44" cy="40" r="20" fill="#fcd34d" />
      <path d="M42 59h8v6a4 4 0 01-8 0z" fill="#b45309" />
      <text x="44" y="49" textAnchor="middle" fontSize="27" fontWeight="800" fill="#241604" fontFamily="Fredoka, sans-serif">?</text>
      <circle cx="98" cy="34" r="17" fill="#22d3ee" />
      <ellipse cx="98" cy="34" rx="29" ry="8" fill="none" stroke="#67e8f9" strokeWidth="3" transform="rotate(-18 98 34)" />
      <circle cx="119" cy="60" r="4" fill="#c4b5fd" />
      <circle cx="142" cy="50" r="24" fill="#8b5cf6" opacity="0.22" />
      <path d="M136 44h12M142 38v12" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" />
      <path d="M150 22l2.5 5.5L158 30l-5.5 2.5L150 38l-2.5-5.5L142 30l5.5-2.5z" fill="#fcd34d" />
    </g>
  );
}

function PalabrasArt() {
  return (
    <g>
      <rect x="24" y="26" width="34" height="36" rx="9" transform="rotate(-8 41 44)" fill="#f8fafc" />
      <text x="41" y="52" textAnchor="middle" fontSize="24" fontWeight="800" fill="#0e7490" fontFamily="Fredoka, sans-serif">A</text>
      <rect x="58" y="16" width="34" height="36" rx="9" transform="rotate(4 75 34)" fill="#fcd34d" />
      <text x="75" y="42" textAnchor="middle" fontSize="24" fontWeight="800" fill="#3b2506" fontFamily="Fredoka, sans-serif">B</text>
      <rect x="92" y="28" width="34" height="36" rx="9" transform="rotate(-4 109 46)" fill="#67e8f9" />
      <text x="109" y="54" textAnchor="middle" fontSize="24" fontWeight="800" fill="#082f49" fontFamily="Fredoka, sans-serif">C</text>
      <path d="M136 72l18-30" stroke="#f472b6" strokeWidth="6" strokeLinecap="round" />
      <path d="M131 76l6-2-4-4z" fill="#fbcfe8" />
      <path d="M142 26c8-7 17-3 15 5-1.5 6-10 10-15 12-5-2-13.5-6-15-12-2-8 7-12 15-5z" fill="#f472b6" opacity="0.35" />
    </g>
  );
}

function EstrategiaArt() {
  return (
    <g>
      <circle cx="142" cy="26" r="25" fill="#f59e0b" opacity="0.16" />
      <circle cx="54" cy="56" r="25" fill="#fcd34d" />
      <circle cx="54" cy="56" r="17" fill="none" stroke="#b45309" strokeWidth="3" />
      <circle cx="54" cy="56" r="8" fill="#b45309" />
      <path d="M78 24l9 5-7 8 14 4 14-4-7-8 9-5-5 14 5 14-11-5-6 13-6-13-11 5 5-14z" fill="#fb7185" transform="translate(34 2) scale(0.86)" />
      <circle cx="127" cy="60" r="14" fill="#22d3ee" />
      <path d="M121 60l4 4 8-9" stroke="#062b36" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function CompetitivosArt() {
  return (
    <g>
      <circle cx="150" cy="26" r="23" fill="#fb7185" opacity="0.16" />
      <circle cx="46" cy="60" r="23" fill="#fcd34d" />
      <path d="M46 48l3.7 7.5 8.3 1.2-6 5.9 1.4 8.2-7.4-3.9-7.4 3.9 1.4-8.2-6-5.9 8.3-1.2z" fill="#3b2506" />
      <circle cx="108" cy="60" r="23" fill="#fb7185" />
      <path d="M108 48l3.7 7.5 8.3 1.2-6 5.9 1.4 8.2-7.4-3.9-7.4 3.9 1.4-8.2-6-5.9 8.3-1.2z" fill="#3b0a10" />
      <path d="M64 26h44M86 20v14" stroke="#67e8f9" strokeWidth="5" strokeLinecap="round" />
      <path d="M131 20l10 18h-20z" fill="#22d3ee" />
    </g>
  );
}

function FiestaArt() {
  return (
    <g>
      <circle cx="42" cy="46" r="22" fill="#fb7185" />
      <ellipse cx="42" cy="68" rx="7" ry="9" fill="#be123c" />
      <path d="M42 68c-2 9 8 12 12 18" stroke="#fda4af" strokeWidth="1.5" fill="none" />
      <circle cx="88" cy="34" r="21" fill="#fcd34d" />
      <path d="M88 55c-2 10 7 15 12 22" stroke="#fde68a" strokeWidth="1.5" fill="none" />
      <circle cx="130" cy="48" r="21" fill="#22d3ee" />
      <path d="M130 69c-2 10 6 12 11 19" stroke="#a5f3fc" strokeWidth="1.5" fill="none" />
      <path d="M104 16l6-3 1 7z" fill="#c4b5fd" />
      <circle cx="66" cy="16" r="3" fill="#f9a8d4" />
      <path d="M150 14l7 5m-7 0l7-5" stroke="#fcd34d" strokeWidth="3" strokeLinecap="round" />
      <rect x="20" y="18" width="8" height="4" rx="2" transform="rotate(32 24 20)" fill="#67e8f9" />
    </g>
  );
}
