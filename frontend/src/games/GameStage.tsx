import type { GameComponentProps } from './utils';
import { TicTacToeGame } from './tictactoe/TicTacToeGame';
import { ConnectFourGame } from './connect4/ConnectFourGame';
import { RockPaperScissorsGame } from './rps/RockPaperScissorsGame';
import { TriviaGame } from './trivia/TriviaGame';
import { MemoryGame } from './memory/MemoryGame';

export function GameStage(props: GameComponentProps) {
  switch (props.snapshot.room.game.slug) {
    case 'tres-en-raya':
      return <TicTacToeGame {...props} />;
    case 'cuatro-en-linea':
      return <ConnectFourGame {...props} />;
    case 'piedra-papel-tijera':
      return <RockPaperScissorsGame {...props} />;
    case 'trivia-familiar':
      return <TriviaGame {...props} />;
    case 'memoria':
      return <MemoryGame {...props} />;
    default:
      return (
        <div className="card mx-auto max-w-lg p-8 text-center">
          <p className="font-display text-2xl font-bold text-ink">Este juego todavía no está listo.</p>
          <p className="mt-2 text-sm font-semibold text-muted">Vuelve a la sala para elegir otro juego disponible.</p>
        </div>
      );
  }
}
