import clsx from 'clsx';

type CreatureKind = 'fox' | 'panda' | 'frog' | 'octopus' | 'lion' | 'penguin' | 'unicorn' | 'monkey';

const CREATURES: Record<string, { kind: CreatureKind; name: string; fur: string; light: string; dark: string; accent: string }> = {
  '🦊': { kind: 'fox', name: 'Zorrito', fur: '#F58B4B', light: '#FFF0D7', dark: '#633C39', accent: '#F5B640' },
  '🐼': { kind: 'panda', name: 'Panda', fur: '#F8F4EA', light: '#FFFFFF', dark: '#30374A', accent: '#8DD8C6' },
  '🐸': { kind: 'frog', name: 'Ranita', fur: '#6BD89A', light: '#C8F279', dark: '#27664B', accent: '#55C7B5' },
  '🐙': { kind: 'octopus', name: 'Pulpi', fur: '#B58AF1', light: '#E8D6FF', dark: '#583C86', accent: '#F17FBC' },
  '🦁': { kind: 'lion', name: 'Leoncito', fur: '#F7B84C', light: '#FFE6A5', dark: '#744526', accent: '#EF8052' },
  '🐧': { kind: 'penguin', name: 'Pingüi', fur: '#4978A8', light: '#F8FBFF', dark: '#24384E', accent: '#FFAA4B' },
  '🦄': { kind: 'unicorn', name: 'Unicornio', fur: '#EACAF5', light: '#FFF7FF', dark: '#69518D', accent: '#F58EBF' },
  '🐵': { kind: 'monkey', name: 'Monito', fur: '#A76A48', light: '#F3D0A7', dark: '#51372F', accent: '#F49A65' },
};

export function memoryCreatureName(icon: string): string {
  return CREATURES[icon]?.name ?? 'Amiguito';
}

export function MemoryCreature({ icon, className }: { icon: string; className?: string }) {
  const creature = CREATURES[icon] ?? CREATURES['🦊'];
  const { kind, fur, light, dark, accent } = creature;
  const earShape = kind === 'fox' || kind === 'unicorn'
    ? <><path d="M22 39 28 12 45 34M74 39 68 12 51 34" fill={fur} stroke={dark} strokeWidth="3" strokeLinejoin="round" /><path d="m28 25 4-7 7 11M68 25l-4-7-7 11" fill={light} /></>
    : <><circle cx="27" cy="33" r="13" fill={kind === 'panda' ? dark : fur} stroke={dark} strokeWidth="3" /><circle cx="69" cy="33" r="13" fill={kind === 'panda' ? dark : fur} stroke={dark} strokeWidth="3" /></>;

  return (
    <svg
      viewBox="0 0 96 96"
      className={clsx('memory-creature h-full w-full drop-shadow-[0_4px_3px_rgba(27,39,58,0.2)]', className)}
      aria-hidden
    >
      <ellipse cx="48" cy="84" rx="26" ry="5" fill={dark} opacity=".12" />
      {kind === 'octopus' ? (
        <g fill="none" stroke={fur} strokeWidth="11" strokeLinecap="round">
          <path d="M28 66 Q19 76 25 82" /><path d="M41 69 Q36 81 42 84" />
          <path d="M55 69 Q61 81 55 84" /><path d="M68 65 Q78 74 71 82" />
        </g>
      ) : kind === 'penguin' ? (
        <ellipse cx="48" cy="56" rx="30" ry="34" fill={dark} stroke="#FFFFFF" strokeWidth="3" />
      ) : kind === 'lion' ? (
        <path d="M48 13 56 19 67 15 71 26 82 31 78 43 85 52 77 62 79 74 66 78 60 88 48 83 36 88 30 78 17 74 19 62 11 52 18 42 14 31 26 26 30 15 41 19Z" fill={fur} stroke={dark} strokeWidth="3" strokeLinejoin="round" />
      ) : kind === 'frog' ? (
        <path d="M19 54 Q18 28 48 28 Q78 28 77 54 L73 73 Q48 87 23 73Z" fill={fur} stroke={dark} strokeWidth="3" />
      ) : kind === 'unicorn' ? (
        <g>
          <path d="M40 31 48 7 57 32" fill={accent} stroke={dark} strokeWidth="3" strokeLinejoin="round" />
          <path d="M53 34 Q77 25 78 50 Q88 67 66 80 Q45 91 27 77 Q10 62 21 44 Q27 32 40 34" fill={fur} stroke={dark} strokeWidth="3" />
          <path d="M65 36 Q83 41 77 57" fill="none" stroke="#9D73D7" strokeWidth="8" strokeLinecap="round" />
        </g>
      ) : (
        <g>{earShape}<path d="M18 53 Q18 35 33 32 Q48 26 63 32 Q78 36 78 54 L75 68 Q68 83 48 84 Q28 83 21 69Z" fill={fur} stroke={dark} strokeWidth="3" /></g>
      )}

      {kind === 'panda' && (
        <g fill={dark}>
          <ellipse cx="35" cy="52" rx="9" ry="12" transform="rotate(28 35 52)" />
          <ellipse cx="61" cy="52" rx="9" ry="12" transform="rotate(-28 61 52)" />
        </g>
      )}
      {kind === 'monkey' && <ellipse cx="48" cy="64" rx="24" ry="16" fill={light} />}
      {kind === 'penguin' && <ellipse cx="48" cy="65" rx="20" ry="23" fill={light} />}
      {kind === 'fox' && <path d="M30 66 Q48 54 66 66 Q63 81 48 82 Q33 81 30 66Z" fill={light} />}
      {kind === 'lion' && <ellipse cx="48" cy="56" rx="23" ry="25" fill={light} stroke={dark} strokeWidth="2" />}
      {kind === 'octopus' && <path d="M22 55 Q20 31 48 29 Q76 31 74 55 Q71 73 48 75 Q25 73 22 55Z" fill={fur} stroke={dark} strokeWidth="3" />}

      {kind === 'frog' && <g><circle cx="32" cy="38" r="13" fill={light} stroke={dark} strokeWidth="3" /><circle cx="64" cy="38" r="13" fill={light} stroke={dark} strokeWidth="3" /></g>}
      {kind !== 'panda' && kind !== 'penguin' && (
        <g fill={light} opacity=".85">
          <circle cx="38" cy="51" r="9" /><circle cx="58" cy="51" r="9" />
        </g>
      )}
      <g fill={dark}>
        <ellipse cx="38" cy={kind === 'frog' ? 39 : 52} rx="3.2" ry="4.3" />
        <ellipse cx="58" cy={kind === 'frog' ? 39 : 52} rx="3.2" ry="4.3" />
      </g>
      <g fill={accent} opacity=".75">
        <ellipse cx="27" cy="63" rx="5" ry="3" /><ellipse cx="69" cy="63" rx="5" ry="3" />
      </g>
      {kind === 'penguin' ? (
        <path d="m42 58 6 7 6-7-6-4Z" fill={accent} stroke={dark} strokeWidth="1.5" strokeLinejoin="round" />
      ) : kind === 'fox' || kind === 'monkey' ? (
        <g><ellipse cx="48" cy="66" rx="4" ry="3" fill={dark} /><path d="M48 69 Q43 75 39 70 M48 69 Q53 75 57 70" fill="none" stroke={dark} strokeWidth="2" strokeLinecap="round" /></g>
      ) : (
        <path d="M43 67 Q48 72 53 67" fill="none" stroke={dark} strokeWidth="2.5" strokeLinecap="round" />
      )}
      <path d="M25 42 Q29 23 47 20" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity=".5" />
      <path d="M72 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#FFFFFF" opacity=".9" />
    </svg>
  );
}
