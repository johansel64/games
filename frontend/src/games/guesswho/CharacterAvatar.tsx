import clsx from 'clsx';

export interface GuessCharacter {
  id: number;
  name: string;
  skin: string;
  hair: string;
  accessory: string;
}

const SKIN_COLORS: Record<string, string> = {
  verde: '#72D18E',
  azul: '#6DB8F2',
  rosa: '#F59BC0',
  amarillo: '#FFD65C',
  naranja: '#FFA65C',
  morado: '#B58AF0',
};

const HAIR_COLORS: Record<string, string> = {
  rojo: '#E8574A',
  azul: '#3F7DE0',
  amarillo: '#F5C63D',
  verde: '#3FAE6A',
  morado: '#7B4DD6',
  naranja: '#F08A36',
};

export function characterAttributes(character: GuessCharacter): string {
  const accessory = character.accessory === 'ninguno' ? 'sin accesorio' : character.accessory;
  return `piel ${character.skin} · pelo ${character.hair} · ${accessory}`;
}

interface CharacterAvatarProps {
  character: GuessCharacter;
  className?: string;
  eliminated?: boolean;
}

export function CharacterAvatar({ character, className, eliminated = false }: CharacterAvatarProps) {
  const skin = SKIN_COLORS[character.skin] ?? '#B58AF0';
  const hair = HAIR_COLORS[character.hair] ?? '#3F7DE0';
  const ink = '#2B2440';

  return (
    <svg
      viewBox="0 0 100 100"
      className={clsx('mx-auto h-auto w-full max-w-[72px]', eliminated && 'grayscale', className)}
      role="img"
      aria-label={`${character.name}: ${characterAttributes(character)}`}
    >
      {/* orejas */}
      <circle cx="19" cy="56" r="8" fill={skin} />
      <circle cx="81" cy="56" r="8" fill={skin} />
      {/* cara */}
      <circle cx="50" cy="56" r="31" fill={skin} />
      {/* pelo */}
      <path
        d="M18 52 C15 22 40 12 50 14 C62 11 86 22 82 52 C73 37 63 38 50 37 C37 38 27 37 18 52 Z"
        fill={hair}
      />
      {/* ojos */}
      <circle cx="38" cy="57" r="5.2" fill="#FFFFFF" />
      <circle cx="62" cy="57" r="5.2" fill="#FFFFFF" />
      <circle cx="39" cy="58" r="2.6" fill={ink} />
      <circle cx="61" cy="58" r="2.6" fill={ink} />
      {/* sonrisa */}
      <path d="M41 71 Q50 78 59 71" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />

      {character.accessory === 'gafas' && (
        <g fill="none" stroke={ink} strokeWidth="3">
          <circle cx="38" cy="57" r="9" fill="rgba(255,255,255,0.18)" />
          <circle cx="62" cy="57" r="9" fill="rgba(255,255,255,0.18)" />
          <path d="M47 57 L53 57" />
          <path d="M29 55 L20 52 M71 55 L80 52" />
        </g>
      )}

      {character.accessory === 'sombrero' && (
        <g>
          <path d="M34 34 L40 13 Q50 9 60 13 L66 34 Z" fill="#7A4E2E" />
          <rect x="26" y="30" width="48" height="7" rx="3.5" fill="#6B4226" />
          <rect x="35" y="25" width="30" height="4" rx="2" fill="#FFC93C" />
        </g>
      )}

      {character.accessory === 'corona' && (
        <g>
          <path
            d="M29 35 L34 12 L43 23 L50 8 L57 23 L66 12 L71 35 Z"
            fill="#FFC93C"
            stroke="#D59A0C"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="31" r="2.4" fill="#E85043" />
          <circle cx="39" cy="31" r="2" fill="#45C4EC" />
          <circle cx="61" cy="31" r="2" fill="#2EC4A6" />
        </g>
      )}

      {character.accessory === 'bigote' && (
        <path
          d="M50 66 C46 62 37 62 34 68 C39 74 47 72 50 68 C53 72 61 74 66 68 C63 62 54 62 50 66 Z"
          fill={ink}
        />
      )}
    </svg>
  );
}
