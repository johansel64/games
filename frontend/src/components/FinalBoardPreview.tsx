import type { ReactNode } from 'react';
import clsx from 'clsx';
import type { Snapshot } from '../types';
import { CharacterAvatar, type GuessCharacter } from '../games/guesswho/CharacterAvatar';
import { MemoryCreature } from '../games/memory/MemoryCreature';

/**
 * Resumen visual de la jugada final dentro del panel de resultados:
 * evita que el jugador tenga que cerrar los resultados y pulsar «Ver tablero»
 * para entender cómo se ganó la partida.
 */
export function FinalBoardPreview({ snapshot }: { snapshot: Snapshot }) {
  const slug = snapshot.room.game.slug;
  const state = snapshot.session?.state as Record<string, any> | undefined;
  if (!state) return null;

  let content: ReactNode = null;
  let caption = '';
  let note = '';

  if (slug === 'tres-en-raya' && Array.isArray(state.board)) {
    const board: Array<number | null> = state.board;
    const symbols: Record<string, string> = state.symbols ?? {};
    const winning = new Set<number>(Array.isArray(state.winning_line) ? state.winning_line : []);
    const firstId = state.player_ids?.[0];
    const secondId = state.player_ids?.[1];
    caption = 'Tablero final';
    note = winning.size > 0 ? 'Las casillas doradas forman la línea ganadora.' : 'Así quedó el tablero.';
    content = (
      <div className="mx-auto grid w-full max-w-[190px] grid-cols-3 gap-1.5" role="img" aria-label="Tablero final de tres en raya">
        {board.map((cell, index) => (
          <span
            key={index}
            className={clsx(
              'grid aspect-square place-items-center rounded-xl border-2 font-display text-2xl font-bold',
              winning.has(index)
                ? 'border-sun bg-sun-soft text-sun-dark shadow-[0_0_0_2px_rgba(245,158,11,0.25)]'
                : 'border-white/[0.06] bg-white/[0.035] text-ink',
            )}
          >
            {cell === null ? '' : symbols[String(cell)] ?? (cell === firstId ? 'X' : cell === secondId ? 'O' : '•')}
          </span>
        ))}
      </div>
    );
  } else if (slug === 'cuatro-en-linea' && Array.isArray(state.board)) {
    const board: Array<number | null> = state.board;
    const winning = new Set<number>(Array.isArray(state.winning_line) ? state.winning_line : []);
    const firstId = state.player_ids?.[0];
    caption = 'Tablero final';
    note = winning.size > 0 ? 'Las cuatro fichas con anillo dorado están en línea.' : 'Así quedó el tablero.';
    content = (
      <div className="mx-auto w-full max-w-[270px] rounded-[22px] border border-sky/25 bg-gradient-to-b from-[#3c55c9] to-[#2b3d9c] p-2 shadow-inner" role="img" aria-label="Tablero final de cuatro en línea">
        <div className="grid grid-cols-7 gap-1.5">
          {board.map((cell, index) => (
            <span
              key={index}
              className={clsx(
                'grid aspect-square place-items-center rounded-full',
                cell === null
                  ? 'bg-[#141b33]/80 shadow-inner'
                  : cell === firstId
                    ? 'bg-gradient-to-br from-[#ffe680] to-[#eab308]'
                    : 'bg-gradient-to-br from-[#ffa093] to-[#dc4b40]',
                winning.has(index) && 'ring-[3px] ring-sun ring-offset-2 ring-offset-[#2b3d9c]',
              )}
            />
          ))}
        </div>
      </div>
    );
  } else if (slug === 'damas' && Array.isArray(state.board)) {
    const board: Array<{ p: number; k: boolean } | null> = state.board;
    const firstId = state.player_ids?.[0];
    const lastMove = state.last_move as { from?: number; to?: number } | null;
    caption = 'Tablero final';
    note = lastMove && typeof lastMove.to === 'number' ? 'La última jugada está resaltada en dorado.' : 'Así quedó el tablero.';
    content = (
      <div className="mx-auto w-full max-w-[250px] rounded-[20px] bg-gradient-to-br from-[#b67b3c] to-[#8a5a28] p-2 shadow-inner" role="img" aria-label="Tablero final de damas">
        <div className="grid grid-cols-8 gap-0.5">
          {board.map((piece, index) => {
            const row = Math.floor(index / 8);
            const col = index % 8;
            const dark = (row + col) % 2 === 1;
            const isLast = lastMove && (lastMove.from === index || lastMove.to === index);
            return (
              <span
                key={index}
                className={clsx(
                  'grid aspect-square place-items-center',
                  dark ? 'bg-[#5b3a1e]/70' : 'bg-[#f1ddbe]',
                  isLast && 'ring-2 ring-inset ring-sun',
                )}
              >
                {piece && (
                  <span
                    className={clsx(
                      'grid size-[78%] place-items-center rounded-full text-[9px] font-bold shadow',
                      piece.p === firstId
                        ? 'bg-gradient-to-br from-[#ff9a8a] to-[#d94335] text-white'
                        : 'bg-gradient-to-br from-[#8fb4ff] to-[#3558cf] text-white',
                    )}
                  >
                    {piece.k ? '♛' : ''}
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>
    );
  } else if (slug === 'memoria' && Array.isArray(state.cards)) {
    const cards: Array<{ icon: string | null; matched: boolean }> = state.cards;
    caption = 'Tablero final';
    note = 'Todas las parejas descubiertas.';
    content = (
      <div className="mx-auto grid w-full max-w-[250px] grid-cols-4 gap-1.5" role="img" aria-label="Tablero final de memoria">
        {cards.map((card, index) => (
          <span
            key={index}
            className={clsx(
              'grid aspect-square place-items-center overflow-hidden rounded-xl border-2 bg-gradient-to-br from-[#FFFDF4] to-[#E7F7F1] p-0.5',
              card.matched ? 'border-mint/55 shadow-[0_3px_0_rgba(54,169,132,0.2)]' : 'border-white/10',
            )}
          >
            {card.icon ? <MemoryCreature icon={card.icon} className="size-full" /> : '?'}
          </span>
        ))}
      </div>
    );
  } else if (slug === 'adivina-quien' && Array.isArray(state.characters)) {
    const characters: GuessCharacter[] = state.characters;
    const mine = characters.find((character) => character.id === state.your_secret_id) ?? null;
    const rival = characters.find((character) => character.id === state.opponent_secret_id) ?? null;
    if (mine && rival) {
      const rivalId = state.player_ids?.find((id: number) => id !== snapshot.viewer.player_id);
      const rivalPlayer = snapshot.players.find((player) => player.id === rivalId);
      caption = 'Los personajes de la partida';
      note = 'Cada uno intentaba adivinar el personaje del otro.';
      content = (
        <div className="mx-auto grid max-w-md grid-cols-2 gap-3">
          <div className="rounded-2xl border border-mint/25 bg-mint-soft/25 p-3 text-center">
            <CharacterAvatar character={mine} className="max-w-[72px]" />
            <p className="mt-1 text-[10px] font-extrabold uppercase tracking-wide text-mint-dark">Tu personaje</p>
            <p className="font-display text-lg font-bold text-ink">{mine.name}</p>
          </div>
          <div className="rounded-2xl border border-sun/30 bg-sun-soft/30 p-3 text-center">
            <CharacterAvatar character={rival} className="max-w-[72px]" />
            <p className="mt-1 text-[10px] font-extrabold uppercase tracking-wide text-sun-dark">
              {rivalPlayer ? `Personaje de ${rivalPlayer.nickname}` : 'Personaje rival'}
            </p>
            <p className="font-display text-lg font-bold text-ink">{rival.name}</p>
          </div>
        </div>
      );
    }
  } else if (slug === 'palabras' && Array.isArray(state.chain) && state.chain.length > 0) {
    const chain: Array<{ word?: string; player_id?: number }> = state.chain;
    caption = 'Cadena final';
    note = 'Estas fueron las palabras que encadenaron.';
    content = (
      <div className="mx-auto flex max-w-lg flex-wrap justify-center gap-1.5">
        {chain.map((link, index) => (
          <span key={`${link.word}-${index}`} className="rounded-full border border-grape/30 bg-grape-soft/50 px-3 py-1 text-xs font-extrabold text-ink">
            {link.word}
          </span>
        ))}
      </div>
    );
  }

  if (!content) return null;

  return (
    <section
      className="mt-4 rounded-[24px] border border-white/[0.07] bg-[#121726] p-3.5 sm:p-4"
      aria-label="Resumen visual de la jugada final"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">{caption}</p>
        <p className="text-[11px] font-semibold text-muted">{note}</p>
      </div>
      {content}
    </section>
  );
}
