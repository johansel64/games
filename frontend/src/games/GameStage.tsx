import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import type { GameComponentProps } from './utils';
import { Spinner } from '../components/Spinner';

const GAME_COMPONENTS: Record<string, LazyExoticComponent<ComponentType<GameComponentProps>>> = {
  'tres-en-raya': lazy(() =>
    import('./tictactoe/TicTacToeGame').then(({ TicTacToeGame }) => ({ default: TicTacToeGame })),
  ),
  'cuatro-en-linea': lazy(() =>
    import('./connect4/ConnectFourGame').then(({ ConnectFourGame }) => ({ default: ConnectFourGame })),
  ),
  'piedra-papel-tijera': lazy(() =>
    import('./rps/RockPaperScissorsGame').then(({ RockPaperScissorsGame }) => ({ default: RockPaperScissorsGame })),
  ),
  'trivia-familiar': lazy(() =>
    import('./trivia/TriviaGame').then(({ TriviaGame }) => ({ default: TriviaGame })),
  ),
  memoria: lazy(() => import('./memory/MemoryGame').then(({ MemoryGame }) => ({ default: MemoryGame }))),
  damas: lazy(() => import('./checkers/CheckersGame').then(({ CheckersGame }) => ({ default: CheckersGame }))),
  ajedrez: lazy(() => import('./chess/ChessGame').then(({ ChessGame }) => ({ default: ChessGame }))),
  buscaminas: lazy(() =>
    import('./minesweeper/MinesweeperGame').then(({ MinesweeperGame }) => ({ default: MinesweeperGame })),
  ),
  'adivina-quien': lazy(() =>
    import('./guesswho/GuessWhoGame').then(({ GuessWhoGame }) => ({ default: GuessWhoGame })),
  ),
  'dibuja-y-adivina': lazy(() =>
    import('./drawguess/DrawGuessGame').then(({ DrawGuessGame }) => ({ default: DrawGuessGame })),
  ),
  palabras: lazy(() => import('./wordchain/WordChainGame').then(({ WordChainGame }) => ({ default: WordChainGame }))),
  ahorcado: lazy(() => import('./ahorcado/AhorcadoGame').then(({ AhorcadoGame }) => ({ default: AhorcadoGame }))),
  charadas: lazy(() => import('./charades/CharadesGame').then(({ CharadesGame }) => ({ default: CharadesGame }))),
  'telefono-descompuesto': lazy(() =>
    import('./telephone/TelephoneGame').then(({ TelephoneGame }) => ({ default: TelephoneGame })),
  ),
  'quien-soy': lazy(() => import('./whoami/WhoAmIGame').then(({ WhoAmIGame }) => ({ default: WhoAmIGame }))),
  'bingo-familiar': lazy(() => import('./bingo/BingoGame').then(({ BingoGame }) => ({ default: BingoGame }))),
};

export function GameStage(props: GameComponentProps) {
  const GameComponent = GAME_COMPONENTS[props.snapshot.room.game.slug];
  if (!GameComponent) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="font-display text-2xl font-bold text-ink">Este juego todavía no está listo.</p>
        <p className="mt-2 text-sm font-semibold text-muted">Vuelve a la sala para elegir otro juego disponible.</p>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="card mx-auto max-w-lg p-8 text-center">
          <div className="flex items-center justify-center gap-2 text-sm font-bold text-muted" role="status">
            <Spinner className="size-4" />
            Cargando juego…
          </div>
        </div>
      }
    >
      <GameComponent {...props} />
    </Suspense>
  );
}
