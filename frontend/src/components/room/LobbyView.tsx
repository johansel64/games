import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  Brain,
  Check,
  Copy,
  Crown,
  Hourglass,
  Link2,
  MessageCircle,
  Play,
  Plus,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import type { BotDifficulty, CustomQuestion, GameModeType, Player, Snapshot } from '../../types';
import { BOT_DIFFICULTIES, botDifficultyLabel } from '../../lib/bot';
import type { BingoModalityId } from '../../lib/bingo';
import type { MinesweeperDifficulty } from '../../lib/minesweeper';
import { getGameTheme, playersLabel } from '../../lib/games';
import { useToast } from '../../contexts/ToastContext';
import { Avatar } from '../Avatar';
import { GameArt } from '../GameArt';
import { Spinner } from '../Spinner';
import { ModePanel } from './ModePanel';

interface LobbyViewProps {
  snapshot: Snapshot;
  actionPending: string | null;
  onKick: (player: Player) => void;
  onStart: () => void;
  onAddQuestion: () => void;
  onDeleteQuestion: (question: CustomQuestion) => void;
  onSetMode: (mode: GameModeType, playlist?: string[]) => void;
  onSetTeam: (playerId: number, team: number) => void;
  onUpdateCategory: (category: string) => void;
  onUpdateBingoModalities: (modalities: BingoModalityId[]) => void;
  onUpdateBingoHelp: (enabled: boolean) => void;
  onUpdateMinesweeperDifficulty: (difficulty: MinesweeperDifficulty) => void;
  onToggleBot: (enabled: boolean) => void;
  onSetBotDifficulty: (difficulty: BotDifficulty) => void;
  onChangeGame: () => void;
}

function fallbackCopy(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function LobbyView({
  snapshot,
  actionPending,
  onKick,
  onStart,
  onAddQuestion,
  onDeleteQuestion,
  onSetMode,
  onSetTeam,
  onUpdateCategory,
  onUpdateBingoModalities,
  onUpdateBingoHelp,
  onUpdateMinesweeperDifficulty,
  onToggleBot,
  onSetBotDifficulty,
  onChangeGame,
}: LobbyViewProps) {
  const { toast } = useToast();
  const game = snapshot.room.game;
  const isMinesweeper = game.slug === 'buscaminas';
  const theme = getGameTheme(game.theme);
  const code = snapshot.room.code;
  const isHost = snapshot.viewer.is_host;
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const inviteUrl = `${window.location.origin}/unirse/${code}`;
  const shareText = `¡Únete a mi sala de Game Hub para jugar ${game.name}! 👉 ${inviteUrl} (Código: ${code})`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const markCopied = (what: 'link' | 'code') => {
    setCopied(what);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(null), 2200);
  };

  const copy = async (text: string, what: 'link' | 'code') => {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = fallbackCopy(text);
    if (ok) {
      markCopied(what);
      toast(what === 'link' ? 'Enlace copiado. Ya puedes pegarlo donde quieras.' : 'Código copiado.', 'success');
    } else {
      toast('No pudimos copiar automáticamente. Selecciona y copia el texto manualmente.', 'error');
    }
  };

  const host = snapshot.players.find((player) => player.is_host);
  const hostName = host?.nickname ?? 'el anfitrión';
  const players = snapshot.players;
  const mode = snapshot.mode;
  const maxPlayers = mode?.max_players ?? game.max_players;
  const minPlayers = mode?.min_players ?? game.min_players;
  const emptySlots = Math.max(0, maxPlayers - players.length);
  const missing = Math.max(0, minPlayers - players.length);
  const canStart = mode ? mode.can_start : missing === 0;
  const startLabel = mode?.start_label ?? 'Empezar partida';
  const startTitle = canStart
    ? '¡Todo listo para jugar!'
    : missing > 0 && mode?.type !== 'tournament' && mode?.type !== 'league'
      ? `Falta${missing === 1 ? '' : 'n'} ${missing} ${missing === 1 ? 'jugador' : 'jugadores'} para empezar`
      : 'Aún no se puede empezar';
  const startHelp = canStart
    ? `Cuando quieras, inicia ${mode?.type === 'tournament' ? 'el torneo' : mode?.type === 'league' ? 'la liga' : game.name}.`
    : missing > 0 && mode?.block_reason && /^Faltan? \d+ jugador/.test(mode.block_reason)
      ? `Comparte el enlace para que se una${missing === 1 ? ' otra persona' : 'n más personas'}.`
      : mode?.block_reason ?? `Se necesitan al menos ${game.min_players} jugadores. Comparte la invitación para que se unan.`;
  const busy = actionPending !== null;
  const hasBot = players.some((player) => player.is_bot);
  const botAvailable = Boolean(game.supports_bot) && mode?.type === 'individual';
  const botDifficulty = mode?.bot_difficulty ?? 'normal';
  const botDifficultyText = botDifficultyLabel(botDifficulty);
  const isTrivia = game.slug === 'trivia-familiar';
  const questions = snapshot.custom_questions ?? [];
  const canAddQuestion = questions.length < 10;

  return (
    <div className="mx-auto w-full max-w-6xl">
      <section className="relative mb-5 overflow-hidden rounded-[32px] border border-white/[0.07] bg-surface shadow-card sm:mb-7">
        <div className="grid items-stretch md:grid-cols-[1.15fr_0.85fr]">
          <div className="relative z-10 flex flex-col items-center justify-center px-5 py-6 text-center sm:px-8 sm:py-8 md:items-start md:text-left">
            <div className="pointer-events-none absolute -left-16 -top-20 size-52 rounded-full bg-grape/15 blur-3xl" aria-hidden />
            <span className={clsx('pill relative', theme.soft, theme.text)}>{game.category}</span>
            <h1 className="relative mt-3 text-[34px] font-bold leading-[1.02] text-ink sm:text-[46px]">{game.name}</h1>
            <p className="relative mt-2.5 max-w-lg text-[15px] font-semibold leading-relaxed text-muted sm:text-base">
              {isMinesweeper
                ? 'Puedes empezar una partida en solitario o invitar a otras personas a competir.'
                : 'Sala de espera · Comparte la invitación y empiecen cuando estén todos.'}
            </p>
            {isHost && (
              <button type="button" onClick={onChangeGame} disabled={busy} className="btn btn-white btn-sm relative mt-4">
                <Shuffle className="size-4" aria-hidden />
                Cambiar de juego
              </button>
            )}
          </div>
          <div className="relative h-40 overflow-hidden md:h-auto md:min-h-[230px]">
            <div className="absolute inset-0">
              <GameArt slug={game.slug} theme={game.theme} />
            </div>
            <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-surface via-transparent to-transparent md:block" aria-hidden />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-surface to-transparent md:hidden" aria-hidden />
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.04fr_0.96fr]">
        {/* Invitación */}
        <section className={clsx('relative overflow-hidden rounded-[32px] p-5 shadow-card sm:p-7', theme.soft)} aria-labelledby="invite-title">
          <div className={clsx('pointer-events-none absolute -right-10 -top-12 size-44 rounded-full opacity-55', theme.blob)} aria-hidden />
          <div className="pointer-events-none absolute -bottom-14 -left-10 size-40 rounded-full border-[3px] border-white/45" aria-hidden />

          <div className="relative">
            <span className="pill bg-white/75 text-ink shadow-sm">
              <Sparkles className="size-3.5" aria-hidden />
              Invitación
            </span>
            <h2 id="invite-title" className="mt-3 text-[28px] font-bold leading-tight text-ink sm:text-[32px]">
              {isMinesweeper ? 'Juega solo o invita a tu familia' : 'Invita a tu familia'}
            </h2>
            <p className="mt-2 max-w-md text-[15px] font-semibold leading-relaxed text-ink/65">
              {isMinesweeper
                ? 'Puedes iniciar la partida tú solo cuando quieras, o compartir el enlace para competir con otras personas.'
                : 'Comparte el enlace por WhatsApp o dicta este código. Cualquiera puede entrar con un apodo, sin crear cuenta.'}
            </p>

            <div
              className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start"
              role="group"
              aria-label={`Código de invitación: ${code}`}
            >
              {code.split('').map((char, index) => (
                <span
                  key={`${char}-${index}`}
                  className="grid size-11 place-items-center rounded-2xl bg-white font-display text-2xl font-bold text-ink shadow-[0_4px_0_0_rgba(43,36,64,0.1)] sm:size-12 sm:text-[26px]"
                >
                  {char}
                </span>
              ))}
            </div>

            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-md w-full">
                <MessageCircle className="size-4.5" aria-hidden />
                Compartir por WhatsApp
              </a>
              <button type="button" onClick={() => void copy(inviteUrl, 'link')} className="btn btn-white btn-md w-full">
                {copied === 'link' ? (
                  <Check className="size-4 text-mint-dark" strokeWidth={3} aria-hidden />
                ) : (
                  <Link2 className="size-4" aria-hidden />
                )}
                {copied === 'link' ? '¡Enlace copiado!' : 'Copiar enlace'}
              </button>
            </div>

            <div className="mt-3 rounded-2xl bg-white/65 px-3.5 py-2.5">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 break-all text-xs font-bold leading-relaxed text-ink/65">{inviteUrl}</p>
                <button
                  type="button"
                  onClick={() => void copy(code, 'code')}
                  className="btn btn-ghost btn-sm shrink-0 -my-1 -mr-1 bg-white/80 px-2.5 text-[11px] text-ink"
                  aria-label="Copiar código de la sala"
                >
                  {copied === 'code' ? <Check className="size-3.5 text-mint-dark" strokeWidth={3} aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                  {copied === 'code' ? 'Copiado' : 'Copiar código'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Jugadores */}
        <section className="card flex flex-col p-5 sm:p-7" aria-labelledby="players-title">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="players-title" className="font-display text-2xl font-bold leading-tight text-ink">
                Jugadores en la sala
              </h2>
              <p className="mt-1 text-sm font-semibold text-muted">
                {mode?.type === 'tournament' ? '4 u 8 jugadores' : playersLabel(minPlayers, maxPlayers)} · Ya entraron {players.length}
              </p>
            </div>
            <span className="pill shrink-0 bg-cream text-ink">
              <Users className="size-3.5" aria-hidden />
              {players.length}/{maxPlayers}
            </span>
          </div>

          <div className={clsx('mt-4 grid gap-2.5', maxPlayers > 2 && 'sm:grid-cols-2')}>
            {players.map((player) => (
              <div
                key={player.id}
                className={clsx(
                  'flex min-h-[68px] items-center gap-3 rounded-[22px] border-2 p-2.5 transition-all',
                  player.is_you ? 'border-mint/40 bg-mint-soft/25' : 'border-ink/[0.06] bg-cream/45',
                )}
              >
                <Avatar avatar={player.avatar} size="md" online={player.online} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-extrabold text-ink">
                    <span className="truncate">{player.nickname}</span>
                    {player.is_you && (
                      <span className="pill shrink-0 bg-white px-2 py-0.5 text-[10px] text-muted">Tú</span>
                    )}
                    {player.is_bot && (
                      <span className="pill shrink-0 bg-mint-soft px-2 py-0.5 text-[9px] text-mint-dark">
                        <Sparkles className="size-3" aria-hidden />
                        IA
                      </span>
                    )}
                    {mode?.type === 'teams' && player.team !== null && (
                      <span
                        className={clsx(
                          'pill shrink-0 px-2 py-0.5 text-[9px]',
                          player.team === 1 ? 'bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
                        )}
                      >
                        {player.team === 1 ? 'Coral' : 'Azul'}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-bold text-muted">
                    {player.is_host ? (
                      <>
                        <Crown className="size-3.5 text-sun-dark" aria-hidden />
                        Anfitrión
                      </>
                    ) : player.is_bot ? (
                      <>
                        <Sparkles className="size-3.5 text-mint-dark" aria-hidden />
                        Jugador IA · Nivel {botDifficultyText.toLowerCase()}
                      </>
                    ) : player.online ? (
                      <>
                        <span className="size-1.5 rounded-full bg-mint" aria-hidden />
                        En línea
                      </>
                    ) : (
                      <>
                        <span className="size-1.5 rounded-full bg-[#C8C2D5]" aria-hidden />
                        Desconectado
                      </>
                    )}
                  </p>
                </div>
                {isHost && !player.is_host && !player.is_bot && (
                  <button
                    type="button"
                    onClick={() => onKick(player)}
                    disabled={busy}
                    className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-coral-soft hover:text-coral-dark disabled:opacity-40"
                    aria-label={`Expulsar a ${player.nickname} de la sala`}
                    title={`Expulsar a ${player.nickname}`}
                  >
                    {actionPending === `kick-${player.id}` ? (
                      <Spinner className="size-4" />
                    ) : (
                      <UserMinus className="size-4" aria-hidden />
                    )}
                  </button>
                )}
              </div>
            ))}

            {Array.from({ length: emptySlots }, (_, index) => (
              <div
                key={`empty-${index}`}
                className="flex min-h-[68px] items-center gap-3 rounded-[22px] border-2 border-dashed border-ink/10 bg-white/45 p-2.5 text-muted/75"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-cream/80" aria-hidden>
                  <Plus className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold">Esperando jugador…</p>
                  <p className="mt-0.5 text-[11px] font-bold">Comparte el enlace para que se una</p>
                </div>
              </div>
            ))}
          </div>

          {botAvailable && (isHost || hasBot) && (
            <div className="mt-3 rounded-2xl bg-mint-soft/45 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-ink">
                  <Sparkles className="size-4 shrink-0 text-mint-dark" aria-hidden />
                  {hasBot ? 'La IA ya está en la sala' : '¿Quieres jugar solo contra la IA?'}
                  {hasBot && !isHost && (
                    <span className="pill bg-white px-2 py-0.5 text-[10px] text-mint-dark">
                      Nivel {botDifficultyText.toLowerCase()}
                    </span>
                  )}
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => onToggleBot(!hasBot)}
                    disabled={busy || (!hasBot && players.length >= maxPlayers)}
                    className="btn btn-white btn-sm shrink-0"
                    title={!hasBot && players.length >= maxPlayers ? 'La sala está llena' : undefined}
                  >
                    {actionPending === 'bot' ? <Spinner className="size-4" /> : null}
                    {hasBot ? 'Quitar IA' : 'Agregar IA'}
                  </button>
                )}
              </div>
              {hasBot && isHost && (
                <div className="mt-2.5 border-t border-mint/20 pt-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">
                    Dificultad de la IA
                  </p>
                  <div
                    role="radiogroup"
                    aria-label="Dificultad de la IA"
                    className="mt-1.5 grid grid-cols-3 gap-1.5"
                  >
                    {BOT_DIFFICULTIES.map((option) => {
                      const active = botDifficulty === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={busy || active}
                          onClick={() => onSetBotDifficulty(option.id)}
                          title={option.hint}
                          className={clsx(
                            'rounded-xl border-2 px-2 py-1.5 text-center text-[11px] font-extrabold transition disabled:cursor-default',
                            active
                              ? 'border-mint bg-white text-mint-dark shadow-sm'
                              : 'border-ink/[0.06] bg-white/70 text-ink hover:border-mint/50 disabled:opacity-60',
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-cream/70 px-3.5 py-3 text-xs font-bold leading-snug text-muted lg:mt-auto lg:translate-y-0">
            <ShieldCheck className="size-4 shrink-0 text-mint-dark" aria-hidden />
            Solo quien tenga el enlace o el código puede entrar a esta sala.
          </div>
        </section>
      </div>

      {/* Modo de juego y ajustes */}
      <ModePanel
        snapshot={snapshot}
        actionPending={actionPending}
        onSetMode={onSetMode}
        onSetTeam={onSetTeam}
        onUpdateCategory={onUpdateCategory}
        onUpdateBingoModalities={onUpdateBingoModalities}
        onUpdateBingoHelp={onUpdateBingoHelp}
        onUpdateMinesweeperDifficulty={onUpdateMinesweeperDifficulty}
      />

      {/* Acción principal */}
      {isHost ? (
        <section className="card mt-5 flex flex-col items-center gap-4 p-5 sm:flex-row sm:p-6">
          <div className="flex-1 text-center sm:text-left">
            <p className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">{startTitle}</p>
            <p className="mt-1.5 text-sm font-semibold leading-relaxed text-muted">{startHelp}</p>
          </div>
          <button
            type="button"
            onClick={onStart}
            disabled={!canStart || busy}
            className="btn btn-mint btn-lg w-full sm:w-auto sm:min-w-[235px]"
          >
            {actionPending === 'start' ? <Spinner className="size-5" /> : <Play className="size-5 fill-current" aria-hidden />}
            {actionPending === 'start' ? 'Iniciando…' : startLabel}
          </button>
        </section>
      ) : (
        <section className="card mt-5 flex items-center gap-4 p-5 sm:p-6">
          <span className="animate-soft-bounce grid size-12 shrink-0 place-items-center rounded-2xl bg-mint-soft text-mint-dark">
            <Hourglass className="size-6" aria-hidden />
          </span>
          <div>
            <p className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
              Esperando a que {hostName} inicie la partida…
            </p>
            <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">
              Puedes ir enviando saludos con las reacciones y mensajes rápidos de abajo.
            </p>
          </div>
        </section>
      )}

      {/* Preguntas personalizadas de trivia */}
      {isTrivia && (
        <section className="card mt-5 p-5 sm:p-7" aria-labelledby="custom-questions-title">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-grape-soft text-grape-dark">
                <Brain className="size-5.5" aria-hidden />
              </span>
              <div>
                <h2 id="custom-questions-title" className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
                  Preguntas personalizadas
                </h2>
                <p className="mt-1 max-w-xl text-sm font-semibold leading-relaxed text-muted">
                  {isHost
                    ? 'Opcional: agrega hasta 10 preguntas propias (por ejemplo, sobre la familia). Se mezclarán con las del banco.'
                    : 'El anfitrión puede añadir preguntas propias para personalizar la trivia. Aquí verás las que agregue.'}
                </p>
              </div>
            </div>
            {isHost && (
              <button
                type="button"
                onClick={onAddQuestion}
                disabled={!canAddQuestion || busy}
                className="btn btn-white btn-sm shrink-0"
                title={canAddQuestion ? 'Agregar una pregunta personalizada' : 'Ya agregaste el máximo de 10 preguntas'}
              >
                <Plus className="size-4" strokeWidth={3} aria-hidden />
                Agregar pregunta
              </button>
            )}
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs font-extrabold text-muted">
            <span className="pill bg-grape-soft text-grape-dark">
              {questions.length} de 10 preguntas
            </span>
            {questions.length >= 10 && <span>Tope alcanzado</span>}
          </div>

          {questions.length === 0 ? (
            <div className="mt-4 rounded-[22px] border-2 border-dashed border-ink/10 bg-cream/40 px-4 py-6 text-center">
              <p className="text-sm font-extrabold text-ink">Aún no hay preguntas personalizadas.</p>
              <p className="mt-1 text-xs font-semibold text-muted">
                {isHost
                  ? 'Si no agregas ninguna, la trivia usará solo las preguntas del banco integrado.'
                  : 'Si el anfitrión no agrega ninguna, se usarán las preguntas del banco integrado.'}
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {questions.map((question, index) => (
                <li key={question.id} className="flex items-start gap-3 rounded-[20px] bg-cream/55 px-3.5 py-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-white font-display text-xs font-bold text-grape-dark shadow-sm">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold leading-snug text-ink">{question.prompt}</p>
                    <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">
                      {question.options.join(' · ')}
                    </p>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onDeleteQuestion(question)}
                      disabled={busy}
                      className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition hover:bg-coral-soft hover:text-coral-dark disabled:opacity-40"
                      aria-label={`Eliminar la pregunta: ${question.prompt}`}
                      title="Eliminar pregunta"
                    >
                      {actionPending === `question-${question.id}` ? (
                        <Spinner className="size-4" />
                      ) : (
                        <Trash2 className="size-4" aria-hidden />
                      )}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
