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
