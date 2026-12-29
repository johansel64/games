import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Coins, Hand, Plus, Sparkles } from 'lucide-react';
import { useSound } from '../../../contexts/SoundContext';
import type { InstantGameProps } from '../../instant';

type Suit = '♠' | '♥' | '♦' | '♣';
type CardRank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

interface Card {
  id: string;
  rank: CardRank;
  suit: Suit;
  value: number;
}

type Outcome = 'win' | 'blackjack' | 'loss' | 'push';

interface SessionState {
  deck: Card[];
  player: Card[];
  dealer: Card[];
  bankroll: number;
  handsPlayed: number;
  wins: number;
  phase: 'player' | 'round_over';
  outcome: Outcome | null;
  dealerHidden: boolean;
  message: string;
  delta: number;
}

const START_BANKROLL = 100;
const BET = 10;
const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS: Array<{ rank: CardRank; value: number }> = [
  { rank: 'A', value: 11 },
  { rank: '2', value: 2 },
  { rank: '3', value: 3 },
  { rank: '4', value: 4 },
  { rank: '5', value: 5 },
  { rank: '6', value: 6 },
  { rank: '7', value: 7 },
  { rank: '8', value: 8 },
  { rank: '9', value: 9 },
  { rank: '10', value: 10 },
  { rank: 'J', value: 10 },
  { rank: 'Q', value: 10 },
  { rank: 'K', value: 10 },
];

let serial = 0;

function createDeck(): Card[] {
  const cards: Card[] = [];
  for (let copy = 0; copy < 4; copy++) {
    for (const suit of SUITS) {
      for (const entry of RANKS) {
        serial++;
        cards.push({ id: `c${serial}`, rank: entry.rank, suit, value: entry.value });
      }
    }
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function takeCard(deck: Card[]): { card: Card; deck: Card[] } {
  const current = deck.length > 0 ? deck : createDeck();
  const card = current[current.length - 1];
  return { card, deck: current.slice(0, -1) };
}

function handValue(cards: Card[]): { total: number; soft: boolean } {
  let total = cards.reduce((sum, card) => sum + card.value, 0);
  let aces = cards.filter((card) => card.rank === 'A').length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  // Queda blanda si todavía hay un as valiendo 11 (p. ej. A+A+9 = 21 blanda).
  return { total, soft: total <= 21 && aces > 0 };
}

function isNatural(cards: Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

function resolveStand(state: SessionState, natural = false): SessionState {
  let deck = state.deck;
  let dealer = [...state.dealer];
  const playerTotal = handValue(state.player).total;
  const dealerNatural = isNatural(dealer);

  if (!natural) {
    while (handValue(dealer).total < 17) {
      const drawn = takeCard(deck);
      deck = drawn.deck;
      dealer = [...dealer, drawn.card];
    }
  }

  const dealerTotal = handValue(dealer).total;
  let outcome: Outcome;
  let delta: number;
  if (natural && dealerNatural) {
    outcome = 'push';
    delta = 0;
  } else if (natural) {
    outcome = 'blackjack';
    delta = BET * 3;
  } else if (dealerNatural) {
    // La banca con blackjack natural gana incluso a un 21 normal de 3+ cartas.
    outcome = 'loss';
    delta = -BET;
  } else if (dealerTotal > 21 || playerTotal > dealerTotal) {
    outcome = 'win';
    delta = BET * 2;
  } else if (playerTotal < dealerTotal) {
    outcome = 'loss';
    delta = -BET;
  } else {
    outcome = 'push';
    delta = 0;
  }

  const message =
    outcome === 'blackjack'
      ? `¡Blackjack! Ganaste ${delta} fichas.`
      : outcome === 'win'
        ? `¡Ganaste la mano! +${delta} fichas.`
        : outcome === 'loss'
          ? `La banca gana esta mano. ${delta} fichas.`
          : 'Empate: recuperas tu apuesta.';

  return {
    ...state,
    deck,
    dealer,
    bankroll: Math.max(0, state.bankroll + delta),
    handsPlayed: state.handsPlayed + 1,
    wins: state.wins + (outcome === 'win' || outcome === 'blackjack' ? 1 : 0),
    phase: 'round_over',
    outcome,
    dealerHidden: false,
    delta,
    message,
  };
}

function dealHand(deck: Card[], bankroll: number, handsPlayed: number, wins: number): SessionState {
  let currentDeck = deck;
  const player: Card[] = [];
  const dealer: Card[] = [];
  for (let i = 0; i < 2; i++) {
    const p = takeCard(currentDeck);
    currentDeck = p.deck;
    player.push(p.card);
    const d = takeCard(currentDeck);
    currentDeck = d.deck;
    dealer.push(d.card);
  }
  const base: SessionState = {
    deck: currentDeck,
    player,
    dealer,
    bankroll,
    handsPlayed,
    wins,
    phase: 'player',
    outcome: null,
    dealerHidden: true,
    message: '¿Pides otra carta o te plantas?',
    delta: 0,
  };
  if (handValue(player).total === 21) {
    return resolveStand(base, true);
  }
  return base;
}

function startSession(): SessionState {
  return dealHand(createDeck(), START_BANKROLL, 0, 0);
}

function suitGlyph(suit: Suit): string {
  return `${suit}\uFE0E`;
}

function PlayingCard({ card, hidden = false, large = false }: { card: Card; hidden?: boolean; large?: boolean }) {
  // En pantalla completa la altura manda: las cartas se adaptan a viewports bajos
  // (móvil en horizontal) para que las acciones sigan siendo visibles.
  const size = large
    ? 'w-[clamp(54px,11vh,68px)] sm:w-[clamp(58px,16vh,96px)] lg:w-[clamp(64px,18vh,112px)]'
    : 'w-14 sm:w-[76px] lg:w-20';
  if (hidden) {
    return (
      <div
        aria-label="Carta oculta de la banca"
        className={clsx(
          'relative aspect-[2/3] shrink-0 animate-pop-in overflow-hidden rounded-[13px] border-2 border-white/35 bg-gradient-to-br from-[#4c1d95] via-[#6d28d9] to-[#312e81] shadow-[0_10px_22px_-10px_rgba(0,0,0,0.85)]',
          size,
        )}
      >
        <div className="absolute inset-1.5 rounded-[9px] border border-white/25 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.28)_1px,transparent_1.4px)] [background-size:9px_9px]" />
        <span className="absolute inset-0 grid place-items-center font-display text-lg font-bold text-white/80 sm:text-2xl">
          ✦
        </span>
      </div>
    );
  }
  const red = card.suit === '♥' || card.suit === '♦';
  const label = `${card.rank} de ${card.suit === '♠' ? 'picas' : card.suit === '♥' ? 'corazones' : card.suit === '♦' ? 'diamantes' : 'tréboles'}`;
  return (
    <div
      role="img"
      aria-label={label}
      className={clsx(
        // No usamos bg-white: el tema oscuro lo sobrescribe a superficie oscura y
        // las cartas dejaban de parecer naipes (y las picas/tréboles no se leían).
        'playing-card relative aspect-[2/3] shrink-0 animate-pop-in overflow-hidden rounded-[13px] border border-black/15 bg-[#fbf7ee] p-1.5 text-[#111827] shadow-[0_12px_24px_-12px_rgba(0,0,0,0.75)] sm:p-2',
        red && 'text-[#c81e2b]',
        size,
      )}
    >
      <div className="flex items-start justify-between leading-none">
        <span className="font-display text-sm font-black sm:text-lg">{card.rank}</span>
        <span className="text-sm sm:text-lg" aria-hidden>
          {suitGlyph(card.suit)}
        </span>
      </div>
      <span className="absolute inset-0 grid place-items-center text-2xl sm:text-4xl" aria-hidden>
        {suitGlyph(card.suit)}
      </span>
      <div className="absolute bottom-1.5 right-1.5 rotate-180 leading-none sm:bottom-2 sm:right-2">
        <span className="font-display text-sm font-black sm:text-lg">{card.rank}</span>
      </div>
    </div>
  );
}

export function Veintiuno({ paused = false, fullscreen = false, restartToken, onProgress, onFinish }: InstantGameProps) {
  const [state, setState] = useState<SessionState>(() => startSession());
  const initialToken = useRef(restartToken);
  const finishedRef = useRef(false);
  const callbacksRef = useRef({ onProgress, onFinish });
  const { play } = useSound();
  const playRef = useRef(play);

  callbacksRef.current = { onProgress, onFinish };
  playRef.current = play;

  useEffect(() => {
    if (initialToken.current === restartToken) return;
    initialToken.current = restartToken;
    finishedRef.current = false;
    setState(startSession());
  }, [restartToken]);

  useEffect(() => {
    const detail = `${state.handsPlayed} ${state.handsPlayed === 1 ? 'mano' : 'manos'} · ${state.wins} ${
      state.wins === 1 ? 'ganada' : 'ganadas'
    }`;
    callbacksRef.current.onProgress({ score: state.bankroll, detail });
  }, [state.bankroll, state.handsPlayed, state.wins]);

  const finishSession = useCallback(
    (title: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      callbacksRef.current.onFinish({
        score: state.bankroll,
        metricLabel: 'fichas',
        title,
        details: {
          Manos: state.handsPlayed,
          Ganadas: state.wins,
          Apuesta: BET,
        },
      });
    },
    [state.bankroll, state.handsPlayed, state.wins],
  );

  useEffect(() => {
    if (!paused && state.bankroll <= 0 && state.phase === 'round_over') {
      const timer = window.setTimeout(() => finishSession('¡Te quedaste sin fichas!'), 700);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [paused, state.bankroll, state.phase, finishSession]);

  const hit = useCallback(() => {
    if (state.phase !== 'player' || state.bankroll <= 0) return;
    playRef.current('click');
    const drawn = takeCard(state.deck);
    const player = [...state.player, drawn.card];
    const total = handValue(player).total;
    if (total > 21) {
      playRef.current('lose');
      setState({
        ...state,
        deck: drawn.deck,
        player,
        bankroll: Math.max(0, state.bankroll - BET),
        handsPlayed: state.handsPlayed + 1,
        phase: 'round_over',
        outcome: 'loss',
        dealerHidden: false,
        delta: -BET,
        message: `Te pasaste de 21. Pierdes ${BET} fichas.`,
      });
      return;
    }
    if (total === 21) {
      const next = resolveStand({ ...state, deck: drawn.deck, player }, false);
      if (next.outcome === 'win' || next.outcome === 'blackjack') playRef.current('match');
      setState(next);
      return;
    }
    setState({ ...state, deck: drawn.deck, player, message: `Tienes ${total}. ¿Pides otra o te plantas?` });
  }, [state]);

  const stand = useCallback(() => {
    if (state.phase !== 'player' || state.bankroll <= 0) return;
    playRef.current('click');
    const next = resolveStand(state, false);
    if (next.outcome === 'win' || next.outcome === 'blackjack') playRef.current('match');
    else if (next.outcome === 'loss') playRef.current('lose');
    setState(next);
  }, [state]);

  const nextHand = useCallback(() => {
    if (state.phase !== 'round_over' || state.bankroll <= 0) return;
    playRef.current('click');
    setState(dealHand(state.deck, state.bankroll, state.handsPlayed, state.wins));
  }, [state]);

  const playerValue = handValue(state.player);
  const dealerValue = handValue(state.dealer);
  const visibleDealerValue = state.dealerHidden
    ? handValue(state.dealer.slice(0, 1)).total
    : dealerValue.total;
  const dealerBust = !state.dealerHidden && dealerValue.total > 21;

  return (
    <div className={clsx('w-full', fullscreen && 'flex h-full min-h-0 flex-col')}>
      <div
        className={clsx(
          'relative flex w-full flex-col border border-emerald-200/10 bg-[radial-gradient(ellipse_at_center,_#155e52_0%,_#0b3532_55%,_#071c20_100%)] shadow-[inset_0_0_80px_rgba(0,0,0,0.35)]',
          fullscreen
            ? 'veintiuno-fullscreen min-h-0 flex-1 justify-evenly overflow-y-auto rounded-none p-4 pt-14 sm:p-6 sm:pt-16'
            : 'min-h-[450px] justify-between overflow-hidden rounded-[22px] p-4 pt-20 sm:min-h-[540px] sm:p-6 sm:pt-20',
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.13]"
          style={{
            backgroundImage:
              'radial-gradient(circle at center, rgba(255,255,255,0.55) 1px, transparent 1.2px)',
            backgroundSize: '18px 18px',
          }}
          aria-hidden
        />

        <section className="relative flex flex-col items-center gap-2" aria-label="Mano de la banca">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/10 bg-black/25 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/75">
              Banca
            </span>
            <span
              className={clsx(
                'rounded-full px-2.5 py-1 font-display text-sm font-bold',
                dealerBust ? 'bg-coral/20 text-[#fecdd3]' : 'bg-white/10 text-white',
              )}
            >
              {visibleDealerValue}
              {state.dealerHidden ? ' + ?' : dealerBust ? ' · se pasó' : ''}
            </span>
          </div>
          <div
            className={clsx(
              'flex flex-wrap items-center justify-center gap-1.5 sm:gap-2',
              !fullscreen && 'min-h-[92px] sm:min-h-[120px]',
            )}
          >
            {state.dealer.map((card, index) => (
              <PlayingCard key={card.id} card={card} hidden={state.dealerHidden && index === 1} large={fullscreen} />
            ))}
          </div>
        </section>

        <div className="relative my-2 flex flex-col items-center gap-2 text-center" aria-live="polite">
          <span
            className={clsx(
              'inline-flex max-w-full items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-extrabold sm:text-sm',
              state.phase === 'round_over'
                ? state.outcome === 'win' || state.outcome === 'blackjack'
                  ? 'border-mint/40 bg-mint/15 text-mint'
                  : state.outcome === 'loss'
                    ? 'border-coral/40 bg-coral/15 text-[#fecdd3]'
                    : 'border-sun/40 bg-sun/15 text-[#fde68a]'
                : 'border-white/10 bg-black/25 text-white/80',
            )}
          >
            {state.phase === 'round_over' && (state.outcome === 'win' || state.outcome === 'blackjack') ? (
              <Sparkles className="size-3.5" aria-hidden />
            ) : null}
            <span>{state.message}</span>
          </span>
          {state.phase === 'round_over' && state.delta !== 0 && (
            <span
              className={clsx(
                'font-display text-2xl font-bold leading-none',
                state.delta > 0 ? 'text-mint' : 'text-[#fecdd3]',
              )}
            >
              {state.delta > 0 ? `+${state.delta}` : state.delta} fichas
            </span>
          )}
        </div>

        <section className="relative flex flex-col items-center gap-2" aria-label="Tu mano">
          <div
            className={clsx(
              'flex flex-wrap items-center justify-center gap-1.5 sm:gap-2',
              !fullscreen && 'min-h-[92px] sm:min-h-[120px]',
            )}
          >
            {state.player.map((card) => (
              <PlayingCard key={card.id} card={card} large={fullscreen} />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/10 bg-black/25 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/75">
              Tú
            </span>
            <span
              className={clsx(
                'rounded-full px-2.5 py-1 font-display text-sm font-bold',
                playerValue.total > 21
                  ? 'bg-coral/25 text-[#fecdd3]'
                  : playerValue.total === 21
                    ? 'bg-sun/20 text-[#fde68a]'
                    : 'bg-white/10 text-white',
              )}
            >
              {playerValue.total}
              {playerValue.total > 21 ? ' · se pasó' : playerValue.soft ? ' · blanda' : ''}
            </span>
          </div>
        </section>

        <div
          className={clsx(
            'relative flex min-h-[48px] flex-wrap items-center justify-center gap-2.5',
            fullscreen ? 'mt-2' : 'mt-4',
          )}
        >
          {state.phase === 'player' ? (
            <>
              <button type="button" onClick={hit} className="btn btn-primary btn-md min-w-[142px]">
                <Plus className="size-4" strokeWidth={3} aria-hidden />
                Pedir carta
              </button>
              <button type="button" onClick={stand} className="btn btn-white btn-md min-w-[142px]">
                <Hand className="size-4" aria-hidden />
                Plantarse
              </button>
            </>
          ) : (
            <>
              {state.bankroll > 0 && (
                <button type="button" onClick={nextHand} className="btn btn-primary btn-md min-w-[160px]">
                  <Plus className="size-4" strokeWidth={3} aria-hidden />
                  Siguiente mano
                </button>
              )}
              <button
                type="button"
                onClick={() => finishSession('¡Sesión terminada!')}
                className="btn btn-white btn-md min-w-[160px]"
              >
                <Coins className="size-4 text-sun" aria-hidden />
                Cobrar y terminar
              </button>
            </>
          )}
        </div>
      </div>

      {!fullscreen && (
        <p className="mt-3 text-xs font-semibold leading-relaxed text-muted">
          Apuesta fija de <span className="font-extrabold text-ink">{BET} fichas</span>. Acércate a 21 sin pasarte:
          la banca se planta en 17. Blackjack paga 30 fichas; mano ganada, 20; derrota, −10.
        </p>
      )}
    </div>
  );
}
