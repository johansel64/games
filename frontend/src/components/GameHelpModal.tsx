import { CheckCircle2, Keyboard, Lightbulb, Sparkles, Target, Trophy, Users } from 'lucide-react';
import type { Snapshot } from '../types';
import { GAME_HELP } from '../lib/gameHelp';
import { getGameIcon, getGameTheme, playersLabel } from '../lib/games';
import { botDifficultyLabel } from '../lib/bot';
import { Modal } from './Modal';

interface GameHelpModalProps {
  open: boolean;
  snapshot: Snapshot;
  onClose: () => void;
}

export function GameHelpModal({ open, snapshot, onClose }: GameHelpModalProps) {
  const game = snapshot.room.game;
  const help = GAME_HELP[game.slug];
  const theme = getGameTheme(game.theme);
  const Icon = getGameIcon(game.icon);
  const hasBot = snapshot.players.some((player) => player.is_bot);
  const difficulty = snapshot.mode?.bot_difficulty;

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidth="max-w-xl"
      title="Cómo jugar"
      subtitle="Reglas rápidas, controles y atajos para disfrutar la partida sin dudas."
    >
      <div className="space-y-4">
        <div className={`flex flex-wrap items-center gap-3 rounded-[24px] p-3.5 sm:p-4 ${theme.soft}`}>
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/90 shadow-sm">
            <Icon className={`size-6 ${theme.text}`} strokeWidth={2.4} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-bold leading-tight text-ink">{game.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-extrabold text-ink/65">
              <span>{game.category}</span>
              <span className="inline-flex items-center gap-1">
                <Users className="size-3.5" aria-hidden />
                {playersLabel(game.min_players, game.max_players)}
              </span>
              {hasBot && (
                <span className="pill bg-white px-2 py-0.5 text-[9px] text-mint-dark">
                  <Sparkles className="size-3" aria-hidden />
                  IA · {botDifficultyLabel(difficulty)}
                </span>
              )}
            </div>
          </div>
        </div>

        {help ? (
          <>
            <div className="rounded-[22px] border-2 border-ink/[0.06] bg-white p-4">
              <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
                <Target className="size-4 text-coral" aria-hidden />
                Objetivo
              </p>
              <p className="mt-1.5 text-[15px] font-extrabold leading-snug text-ink">{help.objective}</p>
            </div>

            <div className="rounded-[22px] border-2 border-ink/[0.06] bg-white p-4">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">Cómo se juega</p>
              <ol className="mt-2.5 space-y-2.5">
                {help.steps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2.5 text-sm font-semibold leading-snug text-ink/80">
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-cream font-display text-xs font-bold text-ink">
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-[22px] bg-sky-soft/55 p-4">
                <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-sky-dark">
                  <Keyboard className="size-4" aria-hidden />
                  Controles
                </p>
                <p className="mt-1.5 text-sm font-bold leading-relaxed text-ink/80">{help.controls}</p>
              </div>
              <div className="rounded-[22px] bg-sun-soft/65 p-4">
                <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#8A5C00]">
                  <Trophy className="size-4" aria-hidden />
                  Puntuación
                </p>
                <p className="mt-1.5 text-sm font-bold leading-relaxed text-ink/80">{help.points}</p>
              </div>
            </div>

            {help.tip && (
              <div className="flex items-start gap-2.5 rounded-[22px] bg-mint-soft/55 px-4 py-3">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-mint-dark" aria-hidden />
                <p className="text-sm font-bold leading-snug text-ink/80">
                  <span className="font-extrabold text-mint-dark">Consejo: </span>
                  {help.tip}
                </p>
              </div>
            )}
          </>
        ) : (
          <p className="rounded-[22px] bg-cream px-4 py-3 text-sm font-bold text-muted">
            Las reglas se muestran dentro del tablero. ¡A jugar!
          </p>
        )}

        <button type="button" onClick={onClose} data-autofocus className="btn btn-primary btn-lg w-full">
          <CheckCircle2 className="size-5" aria-hidden />
          Entendido, ¡a jugar!
        </button>
      </div>
    </Modal>
  );
}
