import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Home, KeyRound, RefreshCw, Trophy, Users } from 'lucide-react';
import { api, ApiError, isTerminalRoomError } from '../lib/api';
import { newClientMoveId } from '../lib/id';
import { getGameTheme } from '../lib/games';
import { GameArt } from '../components/GameArt';
import { botDifficultyLabel } from '../lib/bot';
import type { BingoModalityId } from '../lib/bingo';
import type { MinesweeperDifficulty } from '../lib/minesweeper';
import { useRoomState } from '../hooks/useRoomState';
import { useToast } from '../contexts/ToastContext';
import { useSound } from '../contexts/SoundContext';
import type { BotDifficulty, CustomQuestion, GameModeType, Player, Reaction, RoomStatus, Snapshot } from '../types';
import { Logo } from '../components/Logo';
import { SoundToggle } from '../components/SoundToggle';
import { Spinner } from '../components/Spinner';
import { ReactionBar } from '../components/ReactionBar';
import { ReactionLayer, type FloatingReaction } from '../components/ReactionLayer';
import { GameResults } from '../components/GameResults';
import { GameStage } from '../games/GameStage';
import { LobbyView } from '../components/room/LobbyView';
import { LeaguePanel, TeamScoreBar, TournamentPanel } from '../components/room/ModePanels';
import { RoomTopBar, type RoomMenuAction } from '../components/room/RoomTopBar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { QuestionModal, type QuestionPayload } from '../components/QuestionModal';
import { ChangeGameModal } from '../components/ChangeGameModal';
import { GameHelpModal } from '../components/GameHelpModal';

type ConfirmState =
  | { type: 'kick'; player: Player }
  | { type: 'restart' }
  | { type: 'lobby' }
  | { type: 'close' }
  | { type: 'leave' };

export function RoomPage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = (rawCode ?? '').trim().toUpperCase();
  if (code.length === 0) return <Navigate to="/" replace />;
  return <RoomSession key={code} code={code} />;
}

function RoomSession({ code }: { code: string }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { play } = useSound();

  const [floating, setFloating] = useState<FloatingReaction[]>([]);
  const reactionTimers = useRef<Set<number>>(new Set());

  useEffect(
    () => () => {
      for (const timer of reactionTimers.current) window.clearTimeout(timer);
      reactionTimers.current.clear();
    },
    [],
  );

  const pushReactions = useCallback((reactions: Reaction[]) => {
    if (reactions.length === 0) return;
    const stamp = Date.now();
    const items: FloatingReaction[] = reactions.map((reaction, index) => ({
      key: `${reaction.id}-${stamp}-${index}`,
      reaction,
      left: 8 + Math.round(Math.random() * 76),
    }));
    setFloating((current) => [...current.slice(-14), ...items]);
    const keys = new Set(items.map((item) => item.key));
    const timer = window.setTimeout(() => {
      reactionTimers.current.delete(timer);
      setFloating((current) => current.filter((item) => !keys.has(item.key)));
    }, 3350);
    reactionTimers.current.add(timer);
  }, []);

  const { snapshot, loading, terminalError, reconnecting, clockOffset, applySnapshot, emitReaction, refresh } =
    useRoomState(code, pushReactions);

  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);
  const [mutationError, setMutationError] = useState<ApiError | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [changeGameOpen, setChangeGameOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [resultsVisible, setResultsVisible] = useState(true);

  const sessionKey = snapshot?.session
    ? `${snapshot.session.round_number}-${snapshot.session.started_at ?? ''}-${snapshot.session.status}`
    : 'none';
  const previousSessionKey = useRef<string | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    if (previousSessionKey.current !== sessionKey) {
      previousSessionKey.current = sessionKey;
      setResultsVisible(true);
    }
  }, [sessionKey, snapshot]);

  // Sonidos de inicio y de turno, y título de la pestaña según el estado de la partida.
  const previousStatus = useRef<RoomStatus | null>(null);
  const previousTurn = useRef<boolean | null>(null);
  useEffect(() => {
    if (!snapshot) return;
    const status = snapshot.room.status;
    if (previousStatus.current !== null && previousStatus.current !== 'playing' && status === 'playing') {
      play('start');
    }
    previousStatus.current = status;
    if (status !== 'playing') {
      previousTurn.current = null;
      return;
    }
    const turn = snapshot.session?.state?.turn_player_id;
    if (typeof turn !== 'number') {
      previousTurn.current = null;
      return;
    }
    const mine = turn === snapshot.viewer.player_id;
    if (mine && previousTurn.current === false) play('turn');
    previousTurn.current = mine;
  }, [snapshot, play]);

  useEffect(() => {
    if (!snapshot) return;
    const gameName = snapshot.room.game.name;
    const status = snapshot.room.status;
    if (status === 'playing') {
      const myTurn = snapshot.session?.state?.turn_player_id === snapshot.viewer.player_id;
      document.title = myTurn ? `¡Tu turno! · ${gameName} · Game Hub` : `${gameName} · En partida · Game Hub`;
    } else if (status === 'finished') {
      document.title = `Resultados · ${gameName} · Game Hub`;
    } else {
      document.title = `${gameName} · Sala de espera · Game Hub`;
    }
  }, [snapshot]);

  useEffect(
    () => () => {
      document.title = 'Game Hub · Juegos para compartir en familia';
    },
    [],
  );

  const terminal = terminalError ?? mutationError;

  const handleMutationError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError) {
        if (isTerminalRoomError(error)) {
          setMutationError(error);
          return;
        }
        toast(error.message, error.code === 'SLOW_DOWN' ? 'info' : 'error');
        if (error.code !== 'RATE_LIMITED' && error.code !== 'SLOW_DOWN') refresh();
      } else {
        toast('No pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo.', 'error');
        refresh();
      }
    },
    [refresh, toast],
  );

  const runMutation = useCallback(
    async (key: string, action: () => Promise<any>): Promise<boolean> => {
      if (pendingRef.current !== null) return false;
      pendingRef.current = key;
      setPendingAction(key);
      try {
        const data = await action();
        if (data && typeof data === 'object' && 'room' in data) {
          setMutationError(null);
          applySnapshot(data);
        }
        return true;
      } catch (error) {
        handleMutationError(error);
        return false;
      } finally {
        pendingRef.current = null;
        setPendingAction(null);
      }
    },
    [applySnapshot, handleMutationError],
  );

  const handleGameAction = useCallback(
    async (type: string, payload: Record<string, unknown>): Promise<Snapshot | null> => {
      try {
        const data = await api.gameAction(code, {
          client_move_id: newClientMoveId(),
          type,
          payload,
        });
        setMutationError(null);
        applySnapshot(data);
        return data;
      } catch (error) {
        if (error instanceof ApiError) {
          if (isTerminalRoomError(error)) {
            setMutationError(error);
            return null;
          }
          toast(error.message, error.code === 'SLOW_DOWN' ? 'info' : 'error');
        } else {
          toast('No pudimos enviar la jugada. Revisa tu conexión e inténtalo de nuevo.', 'error');
        }
        refresh();
        return null;
      }
    },
    [applySnapshot, code, refresh, toast],
  );

  const handleReaction = useCallback(
    async (kind: 'emoji' | 'quick', content: string) => {
      try {
        const response = await api.sendReaction(code, kind, content);
        emitReaction(response.reaction);
      } catch (error) {
        if (error instanceof ApiError) {
          if (isTerminalRoomError(error)) {
            setMutationError(error);
            return;
          }
          if (error.code === 'SLOW_DOWN') return;
          toast(error.message, 'error');
        } else {
          toast('No pudimos enviar la reacción. Revisa tu conexión.', 'error');
        }
      }
    },
    [code, emitReaction, toast],
  );

  const handleStart = useCallback(async () => {
    await runMutation('start', () => api.startGame(code));
  }, [code, runMutation]);

  const handleRematch = useCallback(async () => {
    await runMutation('rematch', () => api.rematch(code));
  }, [code, runMutation]);

  const handleBackToLobby = useCallback(async () => {
    await runMutation('lobby', () => api.backToLobby(code));
  }, [code, runMutation]);

  const handleSetMode = useCallback(
    async (mode: GameModeType, playlist?: string[]) => {
      await runMutation('mode', () => api.setMode(code, playlist ? { mode, playlist } : { mode }));
    },
    [code, runMutation],
  );

  const handleSetTeam = useCallback(
    async (playerId: number, team: number) => {
      await runMutation(`team-${playerId}`, () => api.setTeam(code, { player_id: playerId, team }));
    },
    [code, runMutation],
  );

  const handleUpdateCategory = useCallback(
    async (category: string) => {
      await runMutation('settings', () => api.updateSettings(code, { category }));
    },
    [code, runMutation],
  );

  const handleUpdateBingoModalities = useCallback(
    async (modalities: BingoModalityId[]) => {
      await runMutation('settings', () => api.updateSettings(code, { bingo_modalities: modalities }));
    },
    [code, runMutation],
  );

  const handleUpdateBingoHelp = useCallback(
    async (enabled: boolean): Promise<boolean> => {
      return runMutation('bingo-help', () => api.updateSettings(code, { bingo_highlight_called: enabled }));
    },
    [code, runMutation],
  );

  const handleUpdateMinesweeperDifficulty = useCallback(
    async (difficulty: MinesweeperDifficulty) => {
      await runMutation('settings', () => api.updateSettings(code, { minesweeper_difficulty: difficulty }));
    },
    [code, runMutation],
  );

  const handleLeagueNext = useCallback(async () => {
    await runMutation('league-next', () => api.leagueNext(code));
  }, [code, runMutation]);

  const handleToggleBot = useCallback(
    async (enabled: boolean) => {
      const ok = await runMutation('bot', () => api.setBot(code, { enabled }));
      if (ok) toast(enabled ? 'La IA se unió a la sala.' : 'Quitaste la IA de la sala.', 'info');
    },
    [code, runMutation, toast],
  );

  const handleSetBotDifficulty = useCallback(
    async (difficulty: BotDifficulty) => {
      const ok = await runMutation('bot', () => api.setBot(code, { enabled: true, difficulty }));
      if (ok) toast(`Dificultad de la IA: ${botDifficultyLabel(difficulty)}.`, 'info');
    },
    [code, runMutation, toast],
  );

  const handleChangeGame = useCallback(
    async (gameSlug: string): Promise<boolean> => {
      const ok = await runMutation('change-game', () => api.changeGame(code, { game_slug: gameSlug }));
      if (ok) {
        play('click');
        toast('Cambiaron de juego. Ya están en la sala de espera.', 'success');
      }
      return ok;
    },
    [code, play, runMutation, toast],
  );

  const handleDeleteQuestion = useCallback(
    async (question: CustomQuestion) => {
      await runMutation(`question-${question.id}`, () => api.deleteQuestion(code, question.id));
    },
    [code, runMutation],
  );

  const handleAddQuestion = useCallback(
    async (payload: QuestionPayload): Promise<string | null> => {
      if (pendingRef.current !== null) return 'Hay otra acción en curso. Espera un segundo e inténtalo de nuevo.';
      pendingRef.current = 'add-question';
      setPendingAction('add-question');
      try {
        const data = await api.addQuestion(code, payload);
        setMutationError(null);
        applySnapshot(data);
        toast('Pregunta agregada a la trivia.', 'success');
        return null;
      } catch (error) {
        if (error instanceof ApiError) {
          if (isTerminalRoomError(error)) {
            setMutationError(error);
            return error.message;
          }
          return error.message;
        }
        return 'No pudimos agregar la pregunta. Revisa tu conexión e inténtalo de nuevo.';
      } finally {
        pendingRef.current = null;
        setPendingAction(null);
      }
    },
    [applySnapshot, code, toast],
  );

  const handleMenuAction = useCallback(
    (action: RoomMenuAction) => {
      if (pendingRef.current !== null) return;
      const status = snapshot?.room.status;
      if (action === 'restart') {
        if (snapshot?.mode.type === 'tournament' || snapshot?.mode.type === 'league') return;
        setConfirm({ type: 'restart' });
      } else if (action === 'lobby') {
        if (status === 'playing') setConfirm({ type: 'lobby' });
        else void handleBackToLobby();
      } else if (action === 'change-game') {
        if (status === 'lobby' || status === 'finished') setChangeGameOpen(true);
      } else if (action === 'close') setConfirm({ type: 'close' });
      else if (action === 'leave') setConfirm({ type: 'leave' });
    },
    [handleBackToLobby, snapshot?.room.status],
  );

  const executeConfirm = useCallback(async () => {
    if (!confirm || pendingRef.current !== null) return;
    const current = confirm;
    let ok = false;
    let exitMessage: string | null = null;

    if (current.type === 'kick') {
      ok = await runMutation(`kick-${current.player.id}`, () => api.kickPlayer(code, current.player.id));
      if (ok) toast(`${current.player.nickname} ya no está en la sala.`, 'info');
    } else if (current.type === 'restart') {
      ok = await runMutation('restart', () => api.restartGame(code));
      if (ok) play('start');
    } else if (current.type === 'lobby') {
      ok = await runMutation('lobby', () => api.backToLobby(code));
    } else if (current.type === 'close') {
      ok = await runMutation('close', async () => {
        await api.closeRoom(code);
      });
      if (ok) exitMessage = 'La sala se cerró para todos.';
    } else if (current.type === 'leave') {
      ok = await runMutation('leave', async () => {
        await api.leaveRoom(code);
      });
      if (ok) exitMessage = 'Saliste de la sala.';
    }

    setConfirm(null);
    if (ok && exitMessage) {
      toast(exitMessage, 'info');
      navigate('/', { replace: true });
    }
  }, [code, confirm, navigate, play, runMutation, toast]);

  const confirmCopy = useMemo(() => {
    if (!confirm) return null;
    const status = snapshot?.room.status;
    switch (confirm.type) {
      case 'kick':
        return {
          title: `¿Expulsar a ${confirm.player.nickname}?`,
          message:
            'Ya no podrá volver a esta sala con su invitación. Su apodo quedará libre para otro jugador.',
          confirmLabel: 'Expulsar',
        };
      case 'restart':
        return {
          title: '¿Reiniciar la partida?',
          message:
            'Se cancelará la partida actual y se empezará una nueva con los mismos jugadores. Los marcadores vuelven a cero.',
          confirmLabel: 'Reiniciar partida',
        };
      case 'lobby':
        return {
          title: '¿Volver a la sala de espera?',
          message:
            status === 'playing'
              ? 'Se cancelará la partida actual para todos. Podrán invitar a más jugadores y empezar de nuevo.'
              : 'Volverán a la sala de espera. Podrán invitar a más jugadores y empezar otra partida.',
          confirmLabel: 'Volver a la sala',
        };
      case 'close':
        return {
          title: '¿Cerrar la sala?',
          message: 'La sala se cerrará para todos y nadie podrá volver a entrar con este enlace.',
          confirmLabel: 'Cerrar sala',
        };
      case 'leave':
        return {
          title: '¿Salir de la sala?',
          message:
            status === 'playing'
              ? 'Si estás en una partida, tu salida puede hacer que termine antes. Podrás volver a entrar con el mismo enlace mientras siga abierta.'
              : 'Podrás volver a entrar con el mismo enlace mientras la sala siga abierta.',
          confirmLabel: 'Salir de la sala',
        };
    }
  }, [confirm, snapshot?.room.status]);

  if (terminal) {
    if (terminal.code === 'GUEST_REQUIRED' || terminal.code === 'NOT_IN_ROOM') {
      return <Navigate to={`/unirse/${code}`} replace />;
    }
    return <TerminalScreen error={terminal} />;
  }

  if (loading && !snapshot) return <LoadingScreen />;

  if (!snapshot) {
    return (
      <SimpleScreen>
        <div className="card w-full max-w-md p-7 text-center">
          <span className="mx-auto grid size-16 place-items-center rounded-[22px] bg-sky-soft text-3xl" aria-hidden>
            📡
          </span>
          <h1 className="mt-4 text-2xl font-bold text-ink">No pudimos conectar con la sala</h1>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-muted">
            Revisa tu conexión. Lo estamos intentando de nuevo automáticamente.
          </p>
          <button type="button" onClick={refresh} className="btn btn-primary btn-md mt-5">
            <RefreshCw className="size-4" aria-hidden />
            Reintentar ahora
          </button>
        </div>
      </SimpleScreen>
    );
  }

  const isHost = snapshot.viewer.is_host;
  const status = snapshot.room.status;
  const mode = snapshot.mode;
  const game = snapshot.room.game;
  const isTelephone = game.slug === 'telefono-descompuesto';
  const isFinished = status === 'finished' && Boolean(snapshot.session) && Boolean(snapshot.results);
  const showResults = isFinished && resultsVisible && !isTelephone;
  const canRestart = mode.type !== 'tournament' && mode.type !== 'league';
  const theme = getGameTheme(game.theme);
  const session = snapshot.session;
  const currentMatch =
    mode.type === 'tournament' && mode.current_match_index !== null
      ? mode.matches.find((match) => match.index === mode.current_match_index)
      : undefined;
  const isTournamentSpectator =
    status === 'playing' &&
    mode.type === 'tournament' &&
    currentMatch !== undefined &&
    currentMatch.p1 !== snapshot.viewer.player_id &&
    currentMatch.p2 !== snapshot.viewer.player_id;
  const modeLabel =
    mode.type === 'individual'
      ? 'Individual'
      : mode.type === 'teams'
        ? 'Por equipos'
        : mode.type === 'tournament'
          ? 'Torneo'
          : 'Todos contra todos';

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-cream">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
        <div className={clsx('absolute -left-28 top-24 size-80 rounded-full opacity-35 blur-3xl', theme.soft)} />
        <div className={clsx('absolute -right-24 bottom-10 size-96 rounded-full opacity-30 blur-3xl', theme.soft)} />
      </div>
      <RoomTopBar
        code={snapshot.room.code}
        status={status}
        isHost={isHost}
        canRestart={canRestart}
        pendingAction={pendingAction}
        onAction={handleMenuAction}
        onHelp={() => setHelpOpen(true)}
      />

      {reconnecting && (
        <div className="pointer-events-none fixed inset-x-0 top-[72px] z-40 flex justify-center px-4">
          <span className="animate-pop-in flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-xs font-extrabold text-white shadow-card">
            <Spinner className="size-3.5" />
            Reconectando…
          </span>
        </div>
      )}

      <main
        className={clsx(
          'relative z-10 mx-auto w-full px-4 pt-5 sm:px-6 sm:pt-7',
          status === 'lobby' ? 'max-w-6xl' : 'max-w-5xl',
          'pb-36',
        )}
      >
        {status === 'lobby' ? (
          <LobbyView
            snapshot={snapshot}
            actionPending={pendingAction}
            onKick={(player) => setConfirm({ type: 'kick', player })}
            onStart={() => void handleStart()}
            onAddQuestion={() => setQuestionModalOpen(true)}
            onDeleteQuestion={(question) => void handleDeleteQuestion(question)}
            onSetMode={(modeKey, playlist) => void handleSetMode(modeKey, playlist)}
            onSetTeam={(playerId, team) => void handleSetTeam(playerId, team)}
            onUpdateCategory={(category) => void handleUpdateCategory(category)}
            onUpdateBingoModalities={(modalities) => void handleUpdateBingoModalities(modalities)}
            onUpdateBingoHelp={(enabled) => void handleUpdateBingoHelp(enabled)}
            onUpdateMinesweeperDifficulty={(difficulty) => void handleUpdateMinesweeperDifficulty(difficulty)}
            onToggleBot={(enabled) => void handleToggleBot(enabled)}
            onSetBotDifficulty={(difficulty) => void handleSetBotDifficulty(difficulty)}
            onChangeGame={() => setChangeGameOpen(true)}
          />
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="relative block size-[76px] shrink-0 overflow-hidden rounded-[24px] border-2 border-white/15 shadow-[0_12px_24px_-12px_rgba(0,0,0,0.65)] ring-1 ring-white/10 sm:size-[88px] sm:rounded-[27px]" aria-hidden>
                  <GameArt slug={game.slug} theme={game.theme} compact />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={clsx('pill', theme.soft, theme.text)}>
                      {game.category}
                    </span>
                    <span className="pill bg-white text-muted">
                      {modeLabel}
                      {mode.type === 'league' && mode.total > 0
                        ? ` · Juego ${Math.min(mode.index + 1, mode.total)} de ${mode.total}`
                        : ''}
                    </span>
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">
                      Sala {snapshot.room.code}
                    </span>
                  </div>
                  <h1 className="mt-1.5 text-[30px] font-bold leading-none text-ink sm:text-4xl">{game.name}</h1>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {session && session.round_number > 1 && (
                  <span className="pill bg-white text-muted">Partida {session.round_number}</span>
                )}
                <span className="pill bg-white text-muted">
                  <Users className="size-3.5" aria-hidden />
                  {snapshot.players.length} {snapshot.players.length === 1 ? 'jugador' : 'jugadores'}
                </span>
              </div>
            </div>

            {isFinished && !resultsVisible && !isTelephone && (
              <div className="mb-5 flex justify-center">
                <button type="button" onClick={() => setResultsVisible(true)} className="btn btn-sun btn-md">
                  <Trophy className="size-4" aria-hidden />
                  Ver resultados de la partida
                </button>
              </div>
            )}

            <TeamScoreBar snapshot={snapshot} />

            {isTournamentSpectator && (
              <div className="mb-4 flex items-center gap-2 rounded-2xl bg-sky-soft/80 px-4 py-3 text-sm font-extrabold text-sky-dark">
                <span aria-hidden>👀</span>
                Estás mirando este partido de la llave. El tablero está en modo espectador hasta el siguiente turno.
              </div>
            )}

            <div
              className={clsx(isTournamentSpectator && 'pointer-events-none select-none opacity-75')}
              aria-disabled={isTournamentSpectator}
              inert={isTournamentSpectator}
            >
              <GameStage
                snapshot={snapshot}
                clockOffset={clockOffset}
                onAction={isTournamentSpectator ? async () => null : handleGameAction}
                onUpdateBingoHelp={handleUpdateBingoHelp}
              />
            </div>

            {isTelephone && isFinished && (
              <section className="card mt-4 flex flex-col items-center gap-3 p-5 text-center sm:flex-row sm:justify-between sm:text-left">
                <div>
                  <p className="font-display text-xl font-bold leading-tight text-ink">
                    {isHost ? '¿Jugamos otra cadena?' : 'El anfitrión puede iniciar otra cadena'}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-muted">
                    {isHost
                      ? 'Inicia la revancha con los mismos jugadores o vuelve a la sala de espera.'
                      : 'Mientras tanto, puedes mirar la cadena o salir cuando quieras.'}
                  </p>
                </div>
                {isHost ? (
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                    <button
                      type="button"
                      onClick={() => void handleRematch()}
                      disabled={pendingAction !== null}
                      className="btn btn-primary btn-md"
                    >
                      {pendingAction === 'rematch' ? <Spinner className="size-4" /> : null}
                      Jugar revancha
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBackToLobby()}
                      disabled={pendingAction !== null}
                      className="btn btn-white btn-md"
                    >
                      {pendingAction === 'lobby' ? <Spinner className="size-4" /> : null}
                      Volver a la sala
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirm({ type: 'leave' })}
                    disabled={pendingAction !== null}
                    className="btn btn-white btn-md"
                  >
                    Salir de la sala
                  </button>
                )}
              </section>
            )}

            {mode.type === 'league' && <LeaguePanel snapshot={snapshot} />}
            {mode.type === 'tournament' && <div className="mt-4"><TournamentPanel snapshot={snapshot} /></div>}
          </>
        )}
      </main>

      <ReactionBar onReact={(kind, content) => void handleReaction(kind, content)} />
      <ReactionLayer items={floating} />

      {showResults && (
        <GameResults
          snapshot={snapshot}
          resultPending={pendingAction}
          onHide={() => setResultsVisible(false)}
          onRematch={() => void handleRematch()}
          onLeagueNext={() => void handleLeagueNext()}
          onChangeGame={() => setChangeGameOpen(true)}
          onBackToLobby={() => void handleBackToLobby()}
          onLeave={() => setConfirm({ type: 'leave' })}
          onCloseRoom={() => setConfirm({ type: 'close' })}
        />
      )}

      {questionModalOpen && (
        <QuestionModal
          open
          onClose={() => setQuestionModalOpen(false)}
          onSubmit={handleAddQuestion}
        />
      )}

      <ChangeGameModal
        open={changeGameOpen}
        snapshot={snapshot}
        pending={pendingAction === 'change-game'}
        onClose={() => {
          if (pendingAction === null) setChangeGameOpen(false);
        }}
        onSelect={handleChangeGame}
      />

      <GameHelpModal open={helpOpen} snapshot={snapshot} onClose={() => setHelpOpen(false)} />

      <ConfirmDialog
        open={confirm !== null && confirmCopy !== null}
        title={confirmCopy?.title ?? ''}
        message={confirmCopy?.message ?? ''}
        confirmLabel={confirmCopy?.confirmLabel ?? 'Confirmar'}
        loading={pendingAction !== null}
        onConfirm={() => void executeConfirm()}
        onClose={() => {
          if (pendingAction === null) setConfirm(null);
        }}
      />
    </div>
  );
}

function LoadingScreen() {
  return (
    <div className="grid min-h-dvh place-items-center bg-cream px-4">
      <div className="text-center">
        <Logo size="lg" linked={false} />
        <div className="mt-6 flex items-center justify-center gap-2 text-sm font-bold text-muted">
          <Spinner className="size-5 text-coral" />
          Abriendo la sala…
        </div>
      </div>
    </div>
  );
}

function SimpleScreen({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-cream">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -left-24 top-16 size-72 rounded-full bg-coral-soft/70 blur-3xl" />
        <div className="absolute -right-24 bottom-0 size-80 rounded-full bg-sun-soft/80 blur-3xl" />
      </div>
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
        <Logo />
        <SoundToggle />
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-16">{children}</main>
    </div>
  );
}

function TerminalScreen({ error }: { error: ApiError }) {
  let emoji = '🚪';
  let title = 'No pudimos entrar a la sala';
  let message = error.message;
  let tone = 'bg-coral-soft';

  if (error.code === 'ROOM_CLOSED') {
    emoji = '🚪';
    title = 'Esta sala ya cerró';
    message = 'El anfitrión cerró la sala o expiró por inactividad. Puedes crear una nueva o unirte con otro código.';
    tone = 'bg-sun-soft';
  } else if (error.code === 'ROOM_NOT_FOUND') {
    emoji = '🔍';
    title = 'No encontramos esta sala';
    message = 'Revisa que el enlace o el código estén completos. Puede que la sala ya haya expirado.';
    tone = 'bg-sky-soft';
  } else if (error.code === 'KICKED') {
    emoji = '🥺';
    title = 'Te quedaste fuera de la sala';
    message = 'El anfitrión te sacó de esta sala. Puedes volver al inicio y buscar otra partida.';
    tone = 'bg-coral-soft';
  }

  return (
    <SimpleScreen>
      <div className="card w-full max-w-md p-7 text-center sm:p-9">
        <span className={clsx('mx-auto grid size-20 place-items-center rounded-[26px] text-4xl', tone)} aria-hidden>
          {emoji}
        </span>
        <h1 className="mt-5 text-[28px] font-bold leading-tight text-ink sm:text-3xl">{title}</h1>
        <p className="mt-2 text-[15px] font-semibold leading-relaxed text-muted">{message}</p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Link to="/" className="btn btn-primary btn-lg flex-1">
            <Home className="size-5" aria-hidden />
            Volver al inicio
          </Link>
          <Link to="/unirse" className="btn btn-white btn-lg flex-1">
            <KeyRound className="size-5" aria-hidden />
            Otro código
          </Link>
        </div>
      </div>
    </SimpleScreen>
  );
}
