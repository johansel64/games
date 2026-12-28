import { useId } from 'react';
import clsx from 'clsx';
import { Bomb, Circle, Crown, Sparkles, Search, X } from 'lucide-react';
import { getGameTheme } from '../lib/games';

interface GameArtProps {
  slug: string;
  theme: string;
  compact?: boolean;
}

const TIC_TAC_TOE: Array<'X' | 'O' | null> = ['X', 'O', 'O', null, 'X', null, 'X', null, 'X'];

const CONNECT_FOUR_PIECES: Record<number, 'sun' | 'coral'> = {
  12: 'sun',
  13: 'coral',
  9: 'sun',
  10: 'coral',
  6: 'sun',
  3: 'sun',
  14: 'coral',
};

export function GameArt({ slug, theme, compact = false }: GameArtProps) {
  const t = getGameTheme(theme);

  return (
    <div
      aria-hidden
      className={clsx('game-art relative h-full w-full overflow-hidden bg-gradient-to-br', t.gradient)}
    >
      <div
        className={clsx(
          'absolute rounded-full opacity-65',
          t.blob,
          compact ? '-right-5 -top-7 size-24' : '-right-8 -top-12 size-44',
        )}
      />
      <div
        className={clsx(
          'absolute rounded-full border-[3px] border-white/45',
          compact ? '-bottom-8 -left-5 size-20' : '-bottom-10 -left-6 size-32',
        )}
      />
      <span className={clsx('absolute rounded-full bg-white/75', compact ? 'left-4 top-3 size-2' : 'left-6 top-5 size-2.5')} />
      <span className={clsx('absolute rounded-full bg-ink/10', compact ? 'right-1/3 top-3 size-1.5' : 'right-1/3 top-5 size-2')} />

      <div className={clsx('absolute inset-0 grid place-items-center', compact && 'scale-[0.8]')}>
        {slug === 'tres-en-raya' && <TicTacToeArt />}
        {slug === 'cuatro-en-linea' && <ConnectFourArt />}
        {slug === 'memoria' && <MemoryArt />}
        {slug === 'piedra-papel-tijera' && <RpsArt />}
        {slug === 'trivia-familiar' && <TriviaArt />}
        {slug === 'dibuja-y-adivina' && <DrawArt />}
        {slug === 'adivina-quien' && <GuessWhoArt />}
        {slug === 'damas' && <CheckersArt />}
        {slug === 'ajedrez' && <ChessArt />}
        {slug === 'buscaminas' && <MinesweeperArt />}
        {slug === 'carrera-nube' && <CarreraNubeArt />}
        {slug === 'circuito-neon' && <CircuitoNeonArt />}
        {slug === 'veintiuno-familiar' && <VeintiunoArt />}
        {slug === 'memoria-galactica' && <MemoriaGalacticaArt />}
        {slug === 'diana-cosmica' && <DianaCosmicaArt />}
        {slug === 'saltarin-estelar' && <SaltarinEstelarArt />}
        {slug === 'palabras' && <WordsArt />}
        {slug === 'quien-soy' && <WhoAmIArt />}
        {slug === 'charadas' && <CharadasArt />}
        {slug === 'telefono-descompuesto' && <TelefonoArt />}
        {slug === 'ahorcado' && <AhorcadoArt />}
        {slug === 'bingo-familiar' && <BingoArt />}
        {![
          'tres-en-raya', 'cuatro-en-linea', 'memoria', 'piedra-papel-tijera', 'trivia-familiar',
          'dibuja-y-adivina', 'adivina-quien', 'damas', 'palabras',
          'quien-soy', 'charadas', 'telefono-descompuesto', 'ahorcado', 'bingo-familiar', 'ajedrez', 'buscaminas',
          'carrera-nube', 'circuito-neon', 'veintiuno-familiar', 'memoria-galactica', 'diana-cosmica', 'saltarin-estelar',
        ].includes(slug) && (
          <Sparkles className="size-16 text-white" />
        )}
      </div>
    </div>
  );
}

function TicTacToeArt() {
  return (
    <div className="relative">
      <div className="absolute -left-9 -top-4 grid size-10 -rotate-12 place-items-center rounded-2xl bg-white shadow-[0_8px_20px_-8px_rgba(43,36,64,0.35)]">
        <X className="size-5 text-coral" strokeWidth={3.4} />
      </div>
      <div className="absolute -bottom-4 -right-8 grid size-10 rotate-12 place-items-center rounded-2xl bg-sun shadow-[0_8px_20px_-8px_rgba(43,36,64,0.35)]">
        <Circle className="size-5 text-ink" strokeWidth={3.4} />
      </div>
      <div className="rotate-[-5deg] rounded-[24px] bg-white p-2.5 shadow-[0_18px_25px_-14px_rgba(43,36,64,0.45)]">
        <div className="grid grid-cols-3 gap-2">
          {TIC_TAC_TOE.map((cell, index) => (
            <span
              key={index}
              className="grid size-10 place-items-center rounded-[14px] bg-[#FFF8EE] shadow-[inset_0_2px_4px_rgba(43,36,64,0.06)] sm:size-11"
            >
              {cell === 'X' && <X className="size-6 text-coral" strokeWidth={3.4} />}
              {cell === 'O' && <Circle className="size-5 text-sky-dark" strokeWidth={3.4} />}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function ConnectFourArt() {
  return (
    <div className="relative">
      <span className="absolute -left-8 top-2 size-6 rounded-full bg-sun shadow-[0_5px_10px_-4px_rgba(43,36,64,0.4)] ring-2 ring-white/60" />
      <span className="absolute -right-7 bottom-3 size-6 rotate-12 rounded-full bg-coral shadow-[0_5px_10px_-4px_rgba(43,36,64,0.4)] ring-2 ring-white/60" />
      <div className="rotate-[4deg] rounded-[24px] bg-[#5D7CF7] p-2.5 shadow-[0_18px_25px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/35">
        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: 16 }, (_, index) => {
            const piece = CONNECT_FOUR_PIECES[index];
            return (
              <span
                key={index}
                className="grid size-8 place-items-center rounded-full bg-white/95 shadow-[inset_0_2px_4px_rgba(43,36,64,0.16)] sm:size-9"
              >
                {piece && (
                  <span
                    className={clsx(
                      'size-full rounded-full ring-[3px] ring-white/35',
                      piece === 'sun'
                        ? 'bg-gradient-to-br from-[#FFE07A] to-sun'
                        : 'bg-gradient-to-br from-[#FF9A8B] to-coral',
                    )}
                  />
                )}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MemoryArt() {
  return (
    <div className="relative h-36 w-44">
      <MiniMemoryCard className="left-4 top-4 -rotate-[14deg] bg-white" content="🦊" />
      <MiniMemoryCard className="left-[68px] top-0 rotate-[3deg] bg-mint text-white" content="?" back />
      <MiniMemoryCard className="right-2 top-5 rotate-[14deg] bg-sky text-white" content="?" back />
      <MiniMemoryCard className="bottom-0 left-1/2 -translate-x-1/2 -rotate-[3deg] bg-white" content="🐼" />
      <Sparkles className="absolute -right-1 top-0 size-6 text-white drop-shadow" />
    </div>
  );
}

function MiniMemoryCard({ className, content, back = false }: { className: string; content: string; back?: boolean }) {
  return (
    <span
      className={clsx(
        'absolute grid h-[74px] w-[58px] place-items-center rounded-2xl text-[34px] font-bold shadow-[0_12px_20px_-10px_rgba(43,36,64,0.4)] ring-2 ring-white/70',
        className,
      )}
    >
      {back ? (
        <span className="grid size-9 place-items-center rounded-full bg-white/25 font-display text-2xl">{content}</span>
      ) : (
        content
      )}
    </span>
  );
}

function RpsArt() {
  return (
    <div className="relative flex items-center justify-center">
      <div className="-mr-4 grid size-[86px] -rotate-[14deg] place-items-center rounded-[26px] bg-white text-[44px] shadow-[0_16px_24px_-12px_rgba(43,36,64,0.4)] ring-2 ring-white/60">
        ✊
      </div>
      <div className="z-10 grid size-[98px] -translate-y-2 place-items-center rounded-[30px] bg-sun text-[52px] shadow-[0_20px_26px_-12px_rgba(43,36,64,0.45)] ring-4 ring-white">
        ✋
      </div>
      <div className="-ml-4 grid size-[86px] rotate-[14deg] place-items-center rounded-[26px] bg-white text-[44px] shadow-[0_16px_24px_-12px_rgba(43,36,64,0.4)] ring-2 ring-white/60">
        ✌️
      </div>
      <span className="absolute -right-2 -top-4 grid size-9 rotate-12 place-items-center rounded-full bg-coral text-sm font-extrabold text-white shadow">
        VS
      </span>
    </div>
  );
}

function TriviaArt() {
  return (
    <div className="relative">
      <div className="absolute -right-9 -top-5 z-10 grid size-14 rotate-12 place-items-center rounded-full bg-sun text-2xl shadow-[0_10px_18px_-8px_rgba(43,36,64,0.4)] ring-4 ring-white/70">
        💡
      </div>
      <div className="w-[190px] -rotate-2 rounded-[26px] bg-white p-3.5 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.45)]">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-grape font-display text-lg font-bold text-white">
            ?
          </span>
          <span className="space-y-1.5">
            <span className="block h-2 w-24 rounded-full bg-ink/20" />
            <span className="block h-2 w-16 rounded-full bg-ink/10" />
          </span>
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-2 rounded-xl bg-grape px-2 py-2 text-white shadow-sm">
            <span className="grid size-5 place-items-center rounded-lg bg-white/20 text-[10px] font-extrabold">A</span>
            <span className="h-2 w-20 rounded-full bg-white/75" />
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-grape-soft px-2 py-2">
            <span className="grid size-5 place-items-center rounded-lg bg-white text-[10px] font-extrabold text-grape-dark">B</span>
            <span className="h-2 w-24 rounded-full bg-grape/25" />
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-grape-soft px-2 py-2">
            <span className="grid size-5 place-items-center rounded-lg bg-white text-[10px] font-extrabold text-grape-dark">C</span>
            <span className="h-2 w-16 rounded-full bg-grape/25" />
          </div>
        </div>
      </div>
    </div>
  );
}

function DrawArt() {
  return (
    <div className="relative">
      <div className="w-[180px] -rotate-[5deg] rounded-[22px] bg-white p-4 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.45)]">
        <svg viewBox="0 0 160 82" className="h-[82px] w-full" fill="none">
          <path
            d="M12 58c16-34 30-38 34-18s-6 26 8 16 20-38 30-30 2 34 16 30 16-26 28-22 10 18 22 12"
            stroke="#F472B6"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="132" cy="22" r="9" fill="#FFC93C" />
        </svg>
      </div>
      <span className="absolute -bottom-4 -right-4 grid size-14 -rotate-12 place-items-center rounded-2xl bg-sun text-3xl shadow-[0_10px_18px_-8px_rgba(43,36,64,0.4)]">
        ✏️
      </span>
    </div>
  );
}

function GuessWhoArt() {
  return (
    <div className="relative flex items-center">
      <div className="grid size-[86px] -rotate-6 place-items-center rounded-[24px] bg-white text-[46px] shadow-[0_14px_22px_-12px_rgba(43,36,64,0.4)] ring-2 ring-white/70">
        🦊
      </div>
      <div className="z-10 -ml-5 grid size-[86px] rotate-6 place-items-center rounded-[24px] bg-white text-[46px] shadow-[0_14px_22px_-12px_rgba(43,36,64,0.4)] ring-2 ring-white/70">
        🐼
      </div>
      <span className="absolute -right-8 -top-5 grid size-14 place-items-center rounded-full bg-ink text-white shadow-[0_10px_18px_-8px_rgba(43,36,64,0.5)] ring-4 ring-white/80">
        <Search className="size-6" strokeWidth={2.8} />
      </span>
    </div>
  );
}

function CheckersArt() {
  return (
    <div className="rotate-[-4deg] overflow-hidden rounded-[22px] bg-[#F8E4C4] p-1.5 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.45)] ring-4 ring-white/60">
      <div className="grid grid-cols-4 overflow-hidden rounded-[16px]">
        {Array.from({ length: 16 }, (_, index) => {
          const row = Math.floor(index / 4);
          const col = index % 4;
          const dark = (row + col) % 2 === 1;
          const piece = index === 5 ? 'coral' : index === 10 ? 'cream' : index === 12 ? 'coral' : index === 3 ? 'cream' : null;
          return (
            <span key={index} className={clsx('grid size-10 place-items-center', dark ? 'bg-[#D99A5B]' : 'bg-[#FFE9C9]')}>
              {piece && (
                <span
                  className={clsx(
                    'size-7 rounded-full ring-2 shadow-[0_3px_0_0_rgba(43,36,64,0.2)]',
                    piece === 'coral'
                      ? 'bg-coral ring-white/80'
                      : 'bg-[#FFFDF8] ring-ink/15',
                  )}
                />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function ChessArt() {
  return (
    <div className="relative">
      <div className="rotate-[-5deg] rounded-[22px] border-4 border-[#76513A] bg-[#C49A6C] p-1.5 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/55">
        <div className="grid grid-cols-4 overflow-hidden rounded-[12px]">
          {['♜', '', '♝', '', '', '♟', '', '♟', '♙', '', '♙', '', '', '♘', '', '♔'].map((piece, index) => (
            <span
              key={index}
              className={clsx(
                'grid size-10 place-items-center text-[27px] leading-none sm:size-11',
                (Math.floor(index / 4) + (index % 4)) % 2 === 0 ? 'bg-[#F1D9B5]' : 'bg-[#8D6049]',
                index === 15 ? 'text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.55)]' : 'text-[#20232C]',
              )}
            >
              {piece}
            </span>
          ))}
        </div>
      </div>
      <span className="absolute -right-7 -top-5 grid size-12 rotate-12 place-items-center rounded-2xl bg-sun text-ink shadow-lg">
        <Crown className="size-7" aria-hidden />
      </span>
    </div>
  );
}

function MinesweeperArt() {
  return (
    <div className="relative">
      <div className="rotate-[4deg] rounded-[22px] border-4 border-[#353D54] bg-[#222A3D] p-2 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.55)] ring-4 ring-white/45">
        <div className="grid grid-cols-4 gap-1">
          {['1', '2', '', '1', '1', '', '2', '💣', '', '1', '💣', '1', '1', '', '1', ''].map((cell, index) => (
            <span
              key={index}
              className={clsx(
                'grid size-8 place-items-center rounded-md text-xs font-black shadow-sm sm:size-9',
                cell === '' ? 'bg-[#CBD5E1]/90' : 'bg-gradient-to-br from-[#515D78] to-[#374159] text-white',
                cell === '1' && 'text-sky',
                cell === '2' && 'text-mint',
              )}
            >
              {cell || (index === 5 ? <Bomb className="size-4 text-coral" /> : '')}
            </span>
          ))}
        </div>
      </div>
      <span className="absolute -bottom-5 -left-6 grid size-11 -rotate-12 place-items-center rounded-2xl bg-sun text-ink shadow-lg">
        <Bomb className="size-6" aria-hidden />
      </span>
    </div>
  );
}

function CarreraNubeArt() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const skyId = `cn-sky-${id}`;
  const trackId = `cn-track-${id}`;
  return (
    <div className="relative h-32 w-48">
      <svg viewBox="0 0 230 150" className="h-full w-full drop-shadow-[0_12px_18px_rgba(23,32,74,0.25)]" aria-hidden>
        <defs>
          <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#17336b" />
            <stop offset="0.58" stopColor="#4f60c4" />
            <stop offset="1" stopColor="#f59ac0" />
          </linearGradient>
          <linearGradient id={trackId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#19255a" />
            <stop offset="1" stopColor="#51348d" />
          </linearGradient>
        </defs>
        <rect x="8" y="8" width="214" height="130" rx="28" fill={`url(#${skyId})`} />
        <circle cx="178" cy="36" r="17" fill="#fef3c7" opacity="0.95" />
        <circle cx="178" cy="36" r="27" fill="#fef3c7" opacity="0.14" />
        <circle cx="44" cy="32" r="1.8" fill="#fff" />
        <circle cx="82" cy="21" r="1.2" fill="#fff" opacity="0.8" />
        <circle cx="128" cy="34" r="1.4" fill="#fff" opacity="0.75" />
        <path d="M8 104c25-18 50-18 74-2 25 16 56 11 82-7 18-13 37-15 58-3v46H8z" fill={`url(#${trackId})`} />
        <path d="M8 104c25-18 50-18 74-2 25 16 56 11 82-7 18-13 37-15 58-3" fill="none" stroke="#22d3ee" strokeWidth="4" strokeLinecap="round" />
        <path d="M8 138h214" stroke="#f472b6" strokeWidth="2" opacity="0.5" />
        <path d="M78 89l8-23 8 23z" fill="#fb7185" />
        <path d="M86 66l4 12-7 8" fill="none" stroke="#fecdd3" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M142 92l7-20 7 20z" fill="#f472b6" />
        <ellipse cx="115" cy="54" rx="26" ry="20" fill="#67e8f9" />
        <circle cx="97" cy="58" r="12" fill="#67e8f9" />
        <circle cx="133" cy="57" r="12" fill="#67e8f9" />
        <ellipse cx="115" cy="63" rx="19" ry="11" fill="#e0f2fe" />
        <circle cx="106" cy="51" r="2.8" fill="#0b1230" />
        <circle cx="123" cy="51" r="2.8" fill="#0b1230" />
        <circle cx="105" cy="50" r="1" fill="#fff" />
        <circle cx="122" cy="50" r="1" fill="#fff" />
        <circle cx="98" cy="58" r="3" fill="#fb7185" opacity="0.65" />
        <circle cx="132" cy="58" r="3" fill="#fb7185" opacity="0.65" />
        <path d="M111 59l4 3 4-3" fill="none" stroke="#0b1230" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M166 44l3.2 6.4 7.1 1-5.1 5 1.2 7.1-6.4-3.4-6.4 3.4 1.2-7.1-5.1-5 7.1-1z" fill="#fcd34d" />
        <circle cx="48" cy="62" r="25" fill="#fff" opacity="0.14" />
        <circle cx="38" cy="66" r="14" fill="#fff" opacity="0.22" />
        <circle cx="58" cy="62" r="17" fill="#fff" opacity="0.18" />
      </svg>
      <span className="absolute -left-5 -top-4 grid size-10 -rotate-12 place-items-center rounded-2xl bg-sky text-[#06222a] shadow-[0_8px_16px_-8px_rgba(23,32,74,0.45)] ring-4 ring-white/50">
        <Sparkles className="size-5" aria-hidden />
      </span>
    </div>
  );
}

function CircuitoNeonArt() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const roadId = `cn3-road-${id}`;
  const skyId = `cn3-sky-${id}`;
  return (
    <div className="relative h-32 w-48">
      <svg viewBox="0 0 230 150" className="h-full w-full drop-shadow-[0_12px_18px_rgba(23,20,68,0.3)]" aria-hidden>
        <defs>
          <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#050818" />
            <stop offset="0.58" stopColor="#1a1452" />
            <stop offset="1" stopColor="#5b2472" />
          </linearGradient>
          <linearGradient id={roadId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a1f65" />
            <stop offset="1" stopColor="#0b1233" />
          </linearGradient>
        </defs>
        <rect x="8" y="8" width="214" height="130" rx="28" fill={`url(#${skyId})`} />
        <circle cx="132" cy="48" r="26" fill="#f472b6" opacity="0.2" />
        <circle cx="132" cy="48" r="17" fill="#fb7185" opacity="0.35" />
        <circle cx="132" cy="48" r="17" fill="none" stroke="#fda4af" strokeWidth="2.5" />
        <path d="M62 44h28M76 30v28" stroke="#22d3ee" strokeWidth="2" opacity="0.55" strokeLinecap="round" />
        <path d="M78 138L102 72h26l24 66z" fill={`url(#${roadId})`} />
        <path d="M78 138L102 72M148 138l-24-66" stroke="#22d3ee" strokeWidth="2.4" opacity="0.9" strokeLinecap="round" />
        <path d="M102 72l24 66M148 138l-24-66" stroke="#f472b6" strokeWidth="2.2" opacity="0.65" strokeLinecap="round" />
        <path d="M115 138l13-66M115 138l-13-66" stroke="#a78bfa" strokeWidth="1.4" strokeDasharray="5 6" opacity="0.8" />
        <rect x="97" y="42" width="8" height="36" rx="2" transform="rotate(-8 101 60)" fill="#fb7185" opacity="0.85" />
        <rect x="136" y="34" width="8" height="44" rx="2" transform="rotate(7 140 56)" fill="#a855f7" opacity="0.9" />
        <circle cx="115" cy="103" r="10" fill="#22d3ee" opacity="0.25" />
        <circle cx="115" cy="103" r="6.5" fill="#67e8f9" />
        <ellipse cx="115" cy="103" rx="11" ry="4" fill="none" stroke="#f472b6" strokeWidth="2" transform="rotate(-18 115 103)" />
        <path d="M115 111l-3 10 3-4 3 4z" fill="#22d3ee" opacity="0.6" />
        <circle cx="164" cy="86" r="4" fill="#fde047" />
        <circle cx="164" cy="86" r="7" fill="none" stroke="#fef3c7" strokeWidth="1.5" opacity="0.75" />
        <circle cx="68" cy="72" r="3" fill="#fde047" />
        <path d="M32 106l18-5m-6-16l12 6m118 11l-14-4" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      </svg>
      <span className="absolute -left-5 -top-4 grid size-10 -rotate-12 place-items-center rounded-2xl bg-grape text-white shadow-[0_8px_16px_-8px_rgba(23,20,68,0.5)] ring-4 ring-white/50">
        <Sparkles className="size-5" aria-hidden />
      </span>
    </div>
  );
}

function VeintiunoArt() {
  return (
    <div className="relative h-32 w-44">
      <div className="absolute left-4 top-4 -rotate-[16deg] rounded-[18px] border-2 border-white/70 bg-white px-3 py-2.5 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.55)]">
        <p className="font-display text-2xl font-black leading-none text-[#dc2626]">10<span className="ml-0.5 text-base">♥</span></p>
        <HeartMini className="mx-auto mt-2 size-7 fill-[#f87171] text-[#dc2626]" />
      </div>
      <div className="absolute left-1/2 top-1 z-10 -translate-x-1/2 rotate-[2deg] rounded-[18px] border-2 border-white/70 bg-white px-3 py-2.5 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.55)]">
        <p className="font-display text-2xl font-black leading-none text-[#111827]">A<span className="ml-0.5 text-base">♠</span></p>
        <p className="mt-1 text-center text-2xl text-[#111827]">♠</p>
      </div>
      <div className="absolute right-3 top-5 rotate-[14deg] rounded-[18px] border-2 border-white/70 bg-gradient-to-br from-[#4c1d95] to-[#312e81] p-2 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.65)]">
        <div className="grid h-[68px] w-[48px] place-items-center rounded-xl border border-white/30 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.35)_1px,transparent_1.4px)] [background-size:8px_8px] text-lg text-white/85">
          ✦
        </div>
      </div>
      <span className="absolute -bottom-2 left-1/2 z-20 -translate-x-1/2 rounded-full bg-sun px-3 py-1 font-display text-[11px] font-black text-[#241604] shadow-lg ring-2 ring-white/70">
        21
      </span>
      <span className="absolute -left-6 top-0 grid size-9 -rotate-12 place-items-center rounded-full bg-coral text-[10px] font-black text-white shadow-lg ring-4 ring-white/55">
        +10
      </span>
    </div>
  );
}

function HeartMini({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M12 21s-7.5-4.6-9.4-9.1C1.1 8 3.6 4.6 7.2 5.2c2 .3 3.5 1.7 4.8 3.3 1.3-1.6 2.8-3 4.8-3.3 3.6-.6 6.1 2.8 4.6 6.7C19.5 16.4 12 21 12 21z" fill="currentColor" />
    </svg>
  );
}

function MemoriaGalacticaArt() {
  const cards = [
    { icon: '🪐', back: false, rotate: '-rotate-6' },
    { icon: '✦', back: true, rotate: 'rotate-3' },
    { icon: '🚀', back: false, rotate: 'rotate-2' },
    { icon: '★', back: false, rotate: '-rotate-3' },
  ];
  return (
    <div className="relative h-32 w-40">
      <div className="grid grid-cols-2 gap-2 rounded-[22px] border border-white/55 bg-[radial-gradient(circle_at_top,_#4c1d95,_#11113a_70%)] p-2.5 shadow-[0_18px_28px_-14px_rgba(23,20,68,0.6)]">
        {cards.map((card, index) => (
          <span
            key={index}
            className={clsx(
              'grid aspect-[4/5] place-items-center rounded-xl border-2 text-2xl shadow-[0_6px_12px_-6px_rgba(0,0,0,0.5)]',
              card.rotate,
              card.back
                ? 'border-sky/40 bg-gradient-to-br from-[#312e81] to-[#1e1b4b] text-sky'
                : 'border-white/70 bg-[#f8fafc] text-grape-dark',
            )}
          >
            {card.icon}
          </span>
        ))}
      </div>
      <span className="absolute -right-5 top-2 rounded-full bg-sun px-2.5 py-1 font-display text-[11px] font-black text-[#241604] shadow-lg ring-2 ring-white/60">
        8 parejas
      </span>
      <Sparkles className="absolute -left-4 bottom-1 size-6 text-white drop-shadow" aria-hidden />
    </div>
  );
}

function DianaCosmicaArt() {
  return (
    <div className="relative h-32 w-40">
      <div className="absolute left-1/2 top-1/2 grid size-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[7px] border-white/85 bg-[radial-gradient(circle,_#fb7185_0_26%,#fff7ed_26%_49%,#f59e0b_49%_72%,#7c3aed_72%_100%)] shadow-[0_16px_28px_-14px_rgba(23,20,68,0.65)]">
        <span className="size-4 rounded-full bg-white shadow" />
      </div>
      <span className="absolute right-1 top-1 grid size-8 place-items-center rounded-full border-2 border-white/70 bg-sky text-[14px] font-black text-white shadow-lg">
        ✦
      </span>
      <span className="absolute bottom-1 left-1 size-6 rounded-full border-2 border-white/70 bg-mint shadow-lg" />
      <span className="absolute bottom-6 right-2 size-4 rounded-full border-2 border-white/70 bg-sun shadow-lg" />
      <Sparkles className="absolute left-4 top-2 size-5 text-white drop-shadow" aria-hidden />
    </div>
  );
}

function SaltarinEstelarArt() {
  return (
    <div className="relative h-32 w-40">
      <span className="absolute inset-x-3 bottom-4 h-6 rounded-full border-2 border-white/70 bg-gradient-to-r from-sky via-grape to-rose shadow-[0_10px_18px_-10px_rgba(23,20,68,0.6)]" />
      <span className="absolute inset-x-6 bottom-7 h-2.5 rounded-full bg-white/55 blur-[1px]" />
      <span className="absolute bottom-9 left-1/2 grid size-16 -translate-x-1/2 rotate-[-6deg] place-items-center rounded-full border-4 border-white/80 bg-sun text-3xl shadow-[0_12px_22px_-10px_rgba(23,20,68,0.65)]">
        ⭐
      </span>
      <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-full border-2 border-white/70 bg-white/90 text-base shadow">
        ✨
      </span>
      <span className="absolute left-3 top-6 size-4 rounded-full bg-white/70 shadow" />
      <Sparkles className="absolute right-5 bottom-2 size-5 text-white drop-shadow" aria-hidden />
    </div>
  );
}

function BingoArt() {
  const letters = ['B', 'I', 'N', 'G', 'O'];
  const rows: Array<Array<number | string | null>> = [
    [7, 19, 33, 51, 68],
    [12, 26, '★', 57, 72],
    [3, 22, 41, 49, 65],
    [14, 18, 38, 60, 74],
    [9, 30, 44, 54, 61],
  ];
  const marked = new Set(['7,0', '1,1', '1,2', '2,2', '3,3', '4,4', '0,4']);
  return (
    <div className="relative">
      <span className="absolute -left-8 -top-4 z-10 grid size-11 -rotate-12 place-items-center rounded-full bg-coral font-display text-lg font-bold text-white shadow-[0_8px_16px_-8px_rgba(43,36,64,0.45)] ring-4 ring-white/60">
        B
      </span>
      <span className="absolute -bottom-4 -right-8 z-10 grid size-12 rotate-12 place-items-center rounded-full bg-sun font-display text-lg font-bold text-ink shadow-[0_8px_16px_-8px_rgba(43,36,64,0.45)] ring-4 ring-white/60">
        42
      </span>
      <div className="rotate-[-3deg] rounded-[24px] bg-white p-2.5 shadow-[0_18px_25px_-14px_rgba(43,36,64,0.45)]">
        <div className="grid grid-cols-5 gap-1.5">
          {letters.map((letter) => (
            <span key={letter} className="grid h-7 place-items-center rounded-lg bg-grape font-display text-sm font-bold text-white">
              {letter}
            </span>
          ))}
          {rows.flatMap((row, r) =>
            row.map((value, c) => {
              const isMarked = marked.has(`${r},${c}`);
              return (
                <span
                  key={`${r}-${c}`}
                  className={clsx(
                    'grid size-8 place-items-center rounded-lg font-display text-[11px] font-bold shadow-[inset_0_1px_3px_rgba(43,36,64,0.08)] sm:size-9',
                    isMarked ? 'bg-mint text-white' : 'bg-[#FFF8EE] text-ink/70',
                  )}
                >
                  {value}
                </span>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}

function WordsArt() {
  const tiles = [
    { letter: 'H', className: 'left-1 top-6 -rotate-[10deg] bg-white text-grape' },
    { letter: 'O', className: 'left-[42px] top-2 rotate-[5deg] bg-white text-coral' },
    { letter: 'L', className: 'left-[82px] top-7 -rotate-[4deg] bg-white text-sky-dark' },
    { letter: 'A', className: 'left-[122px] top-1 rotate-[10deg] bg-white text-mint-dark' },
  ];
  return (
    <div className="relative h-32 w-44">
      {tiles.map((tile) => (
        <span
          key={tile.letter}
          className={clsx(
            'absolute grid size-12 place-items-center rounded-2xl font-display text-3xl font-bold shadow-[0_12px_18px_-10px_rgba(43,36,64,0.4)] ring-2 ring-white/70',
            tile.className,
          )}
        >
          {tile.letter}
        </span>
      ))}
      <Sparkles className="absolute -right-2 top-12 size-7 text-white drop-shadow" />
    </div>
  );
}

function WhoAmIArt() {
  return (
    <div className="relative h-32 w-44">
      <span className="absolute left-0 top-6 grid size-[74px] -rotate-6 place-items-center rounded-[24px] bg-gradient-to-br from-sky to-[#0369a1] text-4xl shadow-[0_16px_24px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/50" aria-hidden>
        🦁
      </span>
      <span className="absolute left-[46px] top-1 grid size-[76px] rotate-3 place-items-center rounded-[24px] bg-gradient-to-br from-grape to-[#4c1d95] text-4xl shadow-[0_16px_24px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/40" aria-hidden>
        🧑‍🚀
      </span>
      <span className="absolute right-0 top-5 grid size-[82px] -rotate-3 place-items-center rounded-[26px] bg-white shadow-[0_18px_26px_-14px_rgba(43,36,64,0.55)]" aria-hidden>
        <span className="grid size-16 place-items-center rounded-[20px] bg-gradient-to-br from-grape-soft to-sky-soft font-display text-5xl font-bold text-grape">
          ?
        </span>
      </span>
      <span className="absolute -right-1 -top-1 grid size-8 rotate-12 place-items-center rounded-xl bg-sun font-display text-sm font-bold text-ink shadow" aria-hidden>
        ?
      </span>
    </div>
  );
}

function CharadasArt() {
  return (
    <div className="relative h-32 w-44">
      <span className="absolute left-3 top-4 grid size-[74px] -rotate-12 place-items-center rounded-[24px] bg-gradient-to-br from-[#f472b6] to-[#be185d] text-4xl shadow-[0_16px_24px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/50" aria-hidden>
        🎭
      </span>
      <span className="absolute right-3 top-1 grid size-[84px] rotate-6 place-items-center rounded-[28px] bg-white shadow-[0_18px_26px_-14px_rgba(43,36,64,0.5)]" aria-hidden>
        <span className="grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-sun to-[#f97316] text-4xl">
          🎪
        </span>
      </span>
      <span className="absolute bottom-0 left-[70px] grid size-9 -rotate-6 place-items-center rounded-2xl bg-sky text-lg font-bold text-ink shadow" aria-hidden>
        ✨
      </span>
    </div>
  );
}

function TelefonoArt() {
  return (
    <div className="relative h-32 w-44">
      <div className="absolute left-0 top-2 -rotate-6 rounded-[20px] bg-white p-2 shadow-[0_14px_22px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/40">
        <div className="rounded-2xl bg-rose-soft px-3 py-2 font-display text-2xl font-bold leading-none text-rose-dark">💬</div>
        <span className="mt-1.5 block rounded-full bg-cream px-2 py-1 text-center text-[10px] font-extrabold text-ink/70">«Un gato…»</span>
      </div>
      <div className="absolute right-2 top-0 rotate-6 rounded-[20px] bg-white p-2 shadow-[0_14px_22px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/40">
        <div className="rounded-2xl bg-sky-soft px-3 py-2 font-display text-2xl font-bold leading-none text-sky-dark">✏️</div>
        <span className="mt-1.5 block rounded-full bg-cream px-2 py-1 text-center text-[10px] font-extrabold text-ink/70">garabato</span>
      </div>
      <div className="absolute bottom-0 left-[62px] -rotate-3 rounded-[20px] bg-white p-2 shadow-[0_16px_24px_-14px_rgba(43,36,64,0.55)] ring-4 ring-white/50">
        <div className="rounded-2xl bg-grape-soft px-3 py-2 font-display text-2xl font-bold leading-none text-grape-dark">❓</div>
        <span className="mt-1.5 block rounded-full bg-cream px-2 py-1 text-center text-[10px] font-extrabold text-ink/70">¿un pez?</span>
      </div>
    </div>
  );
}

function AhorcadoArt() {
  return (
    <div className="relative h-32 w-44">
      <div className="absolute left-4 top-1 rotate-[-4deg] rounded-[24px] bg-white p-3 shadow-[0_18px_26px_-14px_rgba(43,36,64,0.5)] ring-4 ring-white/45">
        <svg viewBox="0 0 110 86" className="h-[86px] w-[118px]" aria-hidden>
          <path d="M18 78h74M40 78V14m0 0h40m0 0v14" fill="none" stroke="#2b2440" strokeWidth="7" strokeLinecap="round" />
          <circle cx="80" cy="40" r="11" fill="none" stroke="#2b2440" strokeWidth="6" />
          <path d="M80 51v20m0-10l-11 10m11-10l11 10" fill="none" stroke="#2b2440" strokeWidth="6" strokeLinecap="round" />
        </svg>
      </div>
      <div className="absolute -right-1 top-1 flex -rotate-6 gap-1">
        {['A', '?', 'E'].map((letter, index) => (
          <span
            key={`${letter}-${index}`}
            className={clsx(
              'grid size-9 place-items-center rounded-xl font-display text-lg font-bold shadow-[0_8px_14px_-8px_rgba(43,36,64,0.45)] ring-2 ring-white/50',
              letter === '?'
                ? 'bg-sun text-ink'
                : index === 0
                  ? 'bg-sky text-[#06222a]'
                  : 'bg-coral text-white',
            )}
          >
            {letter}
          </span>
        ))}
      </div>
      <Sparkles className="absolute bottom-1 right-4 size-6 text-white drop-shadow" />
    </div>
  );
}
