import type { GameComponentProps } from './utils';
import { TicTacToeGame } from './tictactoe/TicTacToeGame';
import { ConnectFourGame } from './connect4/ConnectFourGame';
import { RockPaperScissorsGame } from './rps/RockPaperScissorsGame';
import { TriviaGame } from './trivia/TriviaGame';
import { MemoryGame } from './memory/MemoryGame';
import { CheckersGame } from './checkers/CheckersGame';
import { GuessWhoGame } from './guesswho/GuessWhoGame';
import { DrawGuessGame } from './drawguess/DrawGuessGame';
import { WordChainGame } from './wordchain/WordChainGame';
import { AhorcadoGame } from './ahorcado/AhorcadoGame';
import { CharadesGame } from './charades/CharadesGame';
import { TelephoneGame } from './telephone/TelephoneGame';
import { WhoAmIGame } from './whoami/WhoAmIGame';
import { BingoGame } from './bingo/BingoGame';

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
    case 'damas':
      return <CheckersGame {...props} />;
    case 'adivina-quien':
      return <GuessWhoGame {...props} />;
    case 'dibuja-y-adivina':
      return <DrawGuessGame {...props} />;
    case 'palabras':
      return <WordChainGame {...props} />;
    case 'ahorcado':
      return <AhorcadoGame {...props} />;
    case 'charadas':
      return <CharadesGame {...props} />;
    case 'telefono-descompuesto':
      return <TelephoneGame {...props} />;
    case 'quien-soy':
      return <WhoAmIGame {...props} />;
    case 'bingo-familiar':
      return <BingoGame {...props} />;
    default:
      return (
        <div className="card mx-auto max-w-lg p-8 text-center">
          <p className="font-display text-2xl font-bold text-ink">Este juego todavía no está listo.</p>
          <p className="mt-2 text-sm font-semibold text-muted">Vuelve a la sala para elegir otro juego disponible.</p>
        </div>
      );
  }
}
