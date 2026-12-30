import { useEffect, useMemo, useRef } from 'react';
import clsx from 'clsx';
import confetti from 'canvas-confetti';
import { Eye, ListOrdered, LogOut, RotateCcw, Shuffle, Sparkles, Trophy, Users, X } from 'lucide-react';
import type { GameResult, Snapshot } from '../types';
import { getGameTheme, scoreText } from '../lib/games';
import { botDifficultyLabel } from '../lib/bot';
import { useSound } from '../contexts/SoundContext';
import { Avatar } from './Avatar';
import { FinalBoardPreview } from './FinalBoardPreview';
import { Spinner } from './Spinner';

interface GameResultsProps {
  snapshot: Snapshot;
  resultPending: string | null;
  onHide: () => void;
  onRematch: () => void;
  onLeagueNext: () => void;
  onChangeGame: () => void;
  onBackToLobby: () => void;
  onLeave: () => void;
  onCloseRoom: () => void;
}

function fireConfetti() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#FF6B5E', '#FFC93C', '#45C4EC', '#2EC4A6', '#8B5CF6', '#F472B6'];
  confetti({
    particleCount: 90,
    spread: 78,
    startVelocity: 42,
    origin: { y: 0.38 },
    colors,
    zIndex: 110,
  });
  const end = Date.now() + 1300;
  const frame = () => {
    confetti({
      particleCount: 3,
      angle: 60,
      spread: 58,
      origin: { x: 0, y: 0.72 },
      colors,
      zIndex: 110,
    });
    confetti({
      particleCount: 3,
      angle: 120,
      spread: 58,
      origin: { x: 1, y: 0.72 },
      colors,
      zIndex: 110,
    });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function medal(position: number): string {
  if (position === 1) return '🥇';
  if (position === 2) return '🥈';
  if (position === 3) return '🥉';
  return String(position);
}

function resultSubline(slug: string, result: GameResult): string {
  if (result.outcome === 'win' && result.details?.reason === 'abandono') return 'Victoria por abandono';
  if (slug === 'trivia-familiar' && typeof result.details?.correct === 'number') {
    const n = result.details.correct as number;
    return `${n} ${n === 1 ? 'acierto' : 'aciertos'}`;
  }
  if (result.outcome === 'win') return '¡Ganó la partida!';
  if (result.outcome === 'draw') return 'Empate';
  if (slug === 'buscaminas' && result.details?.reason === 'mina') return 'Pisaste una mina';
  return 'Buen intento';
}

export function GameResults({
  snapshot,
  resultPending,
  onHide,
  onRematch,
  onLeagueNext,
  onChangeGame,
  onBackToLobby,
  onLeave,
  onCloseRoom,
}: GameResultsProps) {
  const { play } = useSound();
  const game = snapshot.room.game;
  const theme = getGameTheme(game.theme);
  const results = useMemo(() => snapshot.results ?? [], [snapshot.results]);
  const mode = snapshot.mode;
  const isLeague = mode?.type === 'league';
  const isTournament = mode?.type === 'tournament';
  const isTeams = mode?.type === 'teams';
  const isLeagueIntermediate = isLeague && Boolean(mode?.next_game);
  const isLeagueFinal = isLeague && !mode?.next_game;
  const firedRef = useRef(false);

  const top = results.filter((result) => result.position === 1);
  const winners = results.filter((result) => result.position === 1 && result.outcome === 'win');
  const viewer = results.find((result) => result.is_you);
  const viewerPlayer = snapshot.players.find((player) => player.is_you);
  const viewerId = snapshot.viewer.player_id;
  const uniqueWinner = winners.length === 1 ? winners[0] : null;
  const forfeit = uniqueWinner?.details?.reason === 'abandono';

  // Ganadores de modos especiales.
  const teams = mode?.teams ?? [];
  const winningTeamIds = mode?.winning_team_ids ?? [];
  const viewerTeam = viewerPlayer?.team ?? null;
  const viewerTeamWon = isTeams && viewerTeam !== null && winningTeamIds.includes(viewerTeam);
  const viewerTeamDraw = isTeams && winningTeamIds.length > 1 && viewerTeam !== null;
  const tournamentChampion = mode?.champion_player_id ?? null;
  const tournamentChampionName =
    snapshot.players.find((player) => player.id === tournamentChampion)?.nickname ??
    mode?.matches.find((match) => match.winner === tournamentChampion)?.winner_name ??
    'el campeón';
  const leagueChampionIds = mode?.champion_player_ids ?? [];
  const leagueStandings = mode?.league_standings ?? [];
  const leagueChampionNames = leagueChampionIds
    .map((id) => leagueStandings.find((row) => row.player_id === id)?.nickname ?? snapshot.players.find((p) => p.id === id)?.nickname ?? 'Jugador')
    .filter((name, index, array) => array.indexOf(name) === index);
  const viewerIsLeagueChampion = leagueChampionIds.includes(viewerId);

  const viewerWon = isTournament
    ? tournamentChampion === viewerId
    : isLeague
      ? viewerIsLeagueChampion
      : isTeams
        ? viewerTeamWon
        : viewer?.outcome === 'win';
  const viewerDraw = isTeams ? viewerTeamDraw : viewer?.outcome === 'draw';

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    const celebrate = isLeagueIntermediate || viewerWon || viewerDraw;
    if (celebrate) fireConfetti();
    play(celebrate ? 'win' : 'lose');
    // Solo al montar el panel de resultados de esta partida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let headline = '¡Partida terminada!';
  let subline = 'Lo importante fue jugar juntos.';
  let badgeLabel = 'Fin de la partida';
  let gameLine = `${game.name} · Partida ${snapshot.session?.round_number ?? 1}`;
  let trophyEmoji = viewerDraw ? '🤝' : uniqueWinner?.is_you ? '🏆' : top.length > 1 ? '🤝' : '🎉';

  if (isLeagueIntermediate) {
    badgeLabel = 'Fin del juego de liga';
    gameLine = `Liga · Juego ${mode!.index + 1} de ${mode!.total} · ${game.name}`;
    headline = `¡${game.name} terminado!`;
    subline = mode!.next_game
      ? `Así va la tabla. El siguiente juego es ${mode!.next_game.name}.`
      : 'Así va la tabla de la liga.';
    trophyEmoji = '📊';
  } else if (isLeagueFinal) {
    badgeLabel = 'Fin de la liga';
    gameLine = `Liga · ${mode!.total} juegos completados`;
    if (leagueChampionNames.length === 1) {
      const champion = leagueChampionNames[0];
      headline = champion === viewerPlayer?.nickname ? `¡Ganaste la liga, ${champion}! 🏆` : `¡${champion} gana la liga!`;
      subline = 'Terminó la liga de todos contra todos. ¡Qué buena remontada y qué buen rato!';
      trophyEmoji = champion === viewerPlayer?.nickname ? '🏆' : '🎉';
    } else if (leagueChampionNames.length > 1) {
      headline = '¡Empate en la cima de la liga!';
      subline = `Comparten el título: ${leagueChampionNames.join(', ')}.`;
      trophyEmoji = '🤝';
    } else {
      headline = '¡Liga terminada!';
      subline = 'Se completaron todos los juegos de la liga.';
    }
  } else if (isTournament) {
    badgeLabel = 'Fin del torneo';
    gameLine = `Torneo · Final de ${game.name}`;
    if (tournamentChampion !== null) {
      const isViewerChampion = tournamentChampion === viewerId;
      headline = isViewerChampion ? `¡Eres el campeón, ${tournamentChampionName}! 🏆` : `¡${tournamentChampionName} es el campeón!`;
      subline = `Ganó la final del torneo de ${game.name}. ¡Prepárense para el próximo!`;
      trophyEmoji = isViewerChampion ? '🏆' : '🎉';
    } else {
      headline = '¡Torneo terminado!';
      subline = 'La llave llegó a su final.';
    }
  } else if (isTeams) {
    badgeLabel = 'Fin de la partida';
    const teamA = teams[0];
    const teamB = teams[1];
    const scoreLine = teamA && teamB ? `${teamA.name} ${teamA.score} · ${teamB.name} ${teamB.score}` : '';
    if (winningTeamIds.length > 1) {
      headline = '¡Empate entre equipos!';
      subline = `${scoreLine}. ¡Nadie se queda atrás!`;
      trophyEmoji = '🤝';
    } else if (winningTeamIds.length === 1) {
      const winnerTeam = teams.find((team) => team.id === winningTeamIds[0]);
      const teamName = winnerTeam?.name ?? 'El equipo ganador';
      headline = winnerTeam?.id === viewerTeam ? `¡${teamName} gana! ¡Tu equipo celebró! 🎉` : `¡${teamName} gana la partida!`;
      subline = `${scoreLine}. ¡Buen trabajo en equipo!`;
      trophyEmoji = winnerTeam?.id === viewerTeam ? '🏆' : '🎉';
    } else {
      headline = '¡Partida terminada!';
      subline = scoreLine || 'Lo importante fue jugar juntos.';
    }
  } else if (uniqueWinner) {
    if (uniqueWinner.is_you) {
      headline = `¡Ganaste, ${uniqueWinner.nickname}! 🎉`;
      subline = forfeit
        ? 'La partida terminó porque tu rival salió de la sala. ¡La victoria es tuya!'
        : '¡Qué buena partida! Disfruta tu victoria y prepárate para la revancha.';
    } else {
      headline = `¡${uniqueWinner.nickname} gana la partida!`;
      subline = forfeit
        ? 'La partida terminó antes de tiempo porque alguien salió de la sala.'
        : '¡Buen intento! La revancha puede ser tuya.';
    }
  } else if (top.length > 1) {
    const names = top.map((result) => result.nickname);
    if (top.length === results.length) {
      headline = '¡Empate!';
      subline = 'Nadie se queda atrás: todos comparten el primer lugar.';
    } else {
      headline = '¡Empate en el primer lugar!';
      subline = `Comparten la cima: ${names.join(', ')}.`;
    }
  } else if (viewer?.outcome === 'loss') {
    // Juegos en solitario (p. ej. Buscaminas): el único jugador puede quedar
    // en posición 1 del ranking y aun así haber perdido. Nunca es una victoria.
    badgeLabel = 'Fin de la partida';
    headline = '¡Ups! Esta vez perdiste';
    subline =
      game.slug === 'buscaminas' && viewer.details?.reason === 'mina'
        ? 'Pisaste una mina. ¡La revancha es tuya!'
        : 'No fue tu mejor partida, pero puedes intentarlo de nuevo.';
    trophyEmoji = '💥';
  }

  const isHost = snapshot.viewer.is_host;
  const canRematch = mode?.can_rematch ?? snapshot.players.length >= game.min_players;
  const rematchBlockReason =
    mode?.rematch_block_reason ??
    `Falta al menos un jugador para la revancha. Vuelve a la sala para invitar a alguien más.`;
  const rematchLabel = isTournament ? 'Jugar otro torneo' : isLeagueFinal ? 'Jugar nueva liga' : 'Jugar revancha';
  const busy = resultPending !== null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-ink/60 backdrop-blur-[3px] sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="results-title"
        className="animate-slide-up relative max-h-[95dvh] w-full max-w-2xl overflow-y-auto rounded-t-[34px] bg-paper p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_30px_80px_-20px_rgba(43,36,64,0.6)] sm:animate-pop-in sm:rounded-[34px] sm:p-8"
      >
        <div className="flex items-start justify-between gap-3">
          <span className={clsx('pill', theme.soft, theme.text)}>
            <span aria-hidden>{isLeague ? '📊' : isTournament ? '🏆' : '🏁'}</span>
            {badgeLabel}
          </span>
          <button
            type="button"
            onClick={onHide}
            className="btn btn-ghost btn-sm -mr-1 -mt-1 text-xs text-muted"
            aria-label="Ver el tablero sin cerrar los resultados"
          >
            <Eye className="size-4" aria-hidden />
            Ver tablero
          </button>
        </div>

        <div className="mt-2 text-center">
          <div className={clsx('animate-trophy mx-auto grid size-20 place-items-center rounded-full text-5xl shadow-inner', theme.soft)}>
            <span aria-hidden>{trophyEmoji}</span>
          </div>
          <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">{gameLine}</p>
          <h2 id="results-title" className="text-balance mt-1 text-[30px] font-bold leading-[1.08] text-ink sm:text-[38px]">
            {headline}
          </h2>
          <p className="text-balance mx-auto mt-2 max-w-md text-[15px] font-semibold leading-relaxed text-muted">
            {subline}
          </p>
        </div>

        <FinalBoardPreview snapshot={snapshot} />

        {isTeams && teams.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-2.5" aria-label="Puntaje final por equipos">
            {teams.map((team) => {
              const isWinner = winningTeamIds.includes(team.id);
              const isCoral = team.id === 1;
              return (
                <div
                  key={team.id}
                  className={clsx(
                    'rounded-[22px] border-2 p-3 text-center',
                    isCoral ? 'border-coral/30 bg-coral-soft/60' : 'border-sky/40 bg-sky-soft/60',
                    isWinner && 'ring-2 ring-sun/80',
                  )}
                >
                  <p className={clsx('font-display text-sm font-bold', isCoral ? 'text-coral-dark' : 'text-sky-dark')}>
                    {team.name} {isWinner && '👑'}
                  </p>
                  <p className={clsx('mt-0.5 font-display text-3xl font-bold', isCoral ? 'text-coral-dark' : 'text-sky-dark')}>
                    {team.score}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {isLeague ? (
          <div className="mt-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-extrabold text-ink">
              <ListOrdered className="size-4 text-muted" aria-hidden />
              {isLeagueFinal ? 'Clasificación final de la liga' : 'Tabla de la liga'}
            </div>
            <ol className="space-y-1.5" aria-label="Tabla de posiciones de la liga">
              {leagueStandings.map((row) => {
                const isLeader = row.position === 1 && (isLeagueFinal ? leagueChampionIds.includes(row.player_id) || leagueChampionIds.length === 0 : row.points > 0);
                return (
                  <li
                    key={row.player_id}
                    className={clsx(
                      'flex items-center gap-2.5 rounded-[18px] border-2 px-3 py-2',
                      isLeader ? theme.leaderRow : 'border-transparent bg-white/80',
                      !row.active && 'opacity-60',
                    )}
                  >
                    <span
                      className={clsx(
                        'grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold shadow-sm',
                        isLeader ? 'bg-white text-ink' : 'bg-cream text-muted',
                      )}
                    >
                      {medal(row.position)}
                    </span>
                    <Avatar avatar={row.avatar} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-sm font-extrabold text-ink">
                        <span className="truncate">{row.nickname}</span>
                        {row.player_id === viewerId && (
                          <span className="pill shrink-0 bg-ink/5 px-1.5 py-0 text-[9px] text-muted">Tú</span>
                        )}
                      </p>
                      <p className="text-[10px] font-bold text-muted">
                        {row.games_played} {row.games_played === 1 ? 'juego' : 'juegos'} · {row.points} {row.points === 1 ? 'punto' : 'puntos'}
                      </p>
                    </div>
                    <span className={clsx('font-display text-xl font-bold', isLeader ? theme.text : 'text-muted')}>
                      {row.points}
                    </span>
                  </li>
                );
              })}
              {leagueStandings.length === 0 && (
                <li className="rounded-2xl bg-white/80 px-4 py-5 text-center text-sm font-bold text-muted">
                  Todavía no hay puntos en la liga.
                </li>
              )}
            </ol>
          </div>
        ) : (
          <ol className="mt-5 space-y-2.5" aria-label="Clasificación final">
            {results.map((result, index) => {
              const firstButLost = result.position === 1 && result.outcome === 'loss';
              const isTop = result.position === 1 && !firstButLost;
              const points = scoreText(game.slug, result.score);
              const player = snapshot.players.find((item) => item.id === result.player_id);
              const teamBadge =
                isTeams && player?.team !== null && player?.team !== undefined
                  ? player.team === 1
                    ? 'Equipo Coral'
                    : 'Equipo Azul'
                  : null;
              const isBot = snapshot.players.find((item) => item.id === result.player_id)?.is_bot === true;
              return (
                <li
                  key={`${result.player_id}-${index}`}
                  className={clsx(
                    'flex items-center gap-3 rounded-[22px] border-2 px-3 py-2.5 sm:px-4',
                    isTop ? theme.leaderRow : 'border-transparent bg-white/80',
                  )}
                >
                  <span
                    className={clsx(
                      'grid size-9 shrink-0 place-items-center rounded-full font-display text-base font-bold shadow-sm',
                      isTop ? 'bg-white text-ink' : 'bg-cream text-muted',
                    )}
                    aria-label={firstButLost ? 'Derrota' : `Posición ${result.position}`}
                  >
                    {firstButLost ? '✕' : medal(result.position)}
                  </span>
                  <Avatar avatar={result.avatar} size="sm" className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate font-extrabold text-ink">
                      <span className="truncate">{result.nickname}</span>
                      {result.is_you && (
                        <span className="pill shrink-0 bg-ink/5 px-2 py-0.5 text-[10px] text-muted">Tú</span>
                      )}
                      {isBot && (
                        <span className="pill shrink-0 bg-mint-soft px-2 py-0.5 text-[9px] text-mint-dark">
                          <Sparkles className="size-3" aria-hidden />
                          IA{mode?.bot_difficulty ? ` · ${botDifficultyLabel(mode.bot_difficulty)}` : ''}
                        </span>
                      )}
                      {teamBadge && (
                        <span
                          className={clsx(
                            'pill shrink-0 px-2 py-0.5 text-[9px]',
                            player?.team === 1 ? 'bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
                          )}
                        >
                          {teamBadge}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-bold text-muted">{resultSubline(game.slug, result)}</p>
                  </div>
                  {points ? (
                    <span className={clsx('shrink-0 font-display text-lg font-bold sm:text-xl', isTop ? theme.text : 'text-muted')}>
                      {points}
                    </span>
                  ) : (
                    <span
                      className={clsx(
                        'pill shrink-0 px-2.5 py-1 text-[10px]',
                        result.outcome === 'win'
                          ? 'bg-sun-soft text-sun-dark'
                          : result.outcome === 'draw'
                            ? 'bg-sky-soft text-sky-dark'
                            : 'bg-white/[0.06] text-muted',
                      )}
                    >
                      {result.outcome === 'win' ? 'Ganó' : result.outcome === 'draw' ? 'Empate' : 'Perdió'}
                    </span>
                  )}
                </li>
              );
            })}
            {results.length === 0 && (
              <li className="rounded-2xl bg-white/80 px-4 py-5 text-center text-sm font-bold text-muted">
                No hay resultados disponibles para esta partida.
              </li>
            )}
          </ol>
        )}

        {isHost ? (
          <div className="mt-5 space-y-3">
            {isLeagueIntermediate ? (
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={onLeagueNext}
                  disabled={busy}
                  className="btn btn-primary btn-lg flex-1"
                >
                  {resultPending === 'league-next' ? <Spinner className="size-5" /> : <Trophy className="size-5" aria-hidden />}
                  Siguiente juego: {mode?.next_game?.name ?? '…'}
                </button>
                <button
                  type="button"
                  onClick={onBackToLobby}
                  disabled={busy}
                  className="btn btn-white btn-lg flex-1"
                >
                  {resultPending === 'lobby' ? <Spinner className="size-5" /> : <Users className="size-5" aria-hidden />}
                  Volver a la sala
                </button>
              </div>
            ) : (
              <>
                {!canRematch && (
                  <p className="rounded-2xl bg-sun-soft px-4 py-3 text-center text-sm font-bold leading-snug text-ink">
                    {rematchBlockReason}
                  </p>
                )}
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={onRematch}
                    disabled={!canRematch || busy}
                    className="btn btn-primary btn-lg flex-1"
                  >
                    {resultPending === 'rematch' ? <Spinner className="size-5" /> : <RotateCcw className="size-5" aria-hidden />}
                    {rematchLabel}
                  </button>
                  <button
                    type="button"
                    onClick={onBackToLobby}
                    disabled={busy}
                    className="btn btn-white btn-lg flex-1"
                  >
                    {resultPending === 'lobby' ? <Spinner className="size-5" /> : <Users className="size-5" aria-hidden />}
                    Volver a la sala
                  </button>
                </div>
              </>
            )}
            <button
              type="button"
              onClick={onChangeGame}
              disabled={busy}
              className="btn btn-white btn-lg w-full"
            >
              {resultPending === 'change-game' ? <Spinner className="size-5" /> : <Shuffle className="size-5" aria-hidden />}
              Cambiar de juego
            </button>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onHide}
                disabled={busy}
                className="btn btn-ghost btn-sm text-muted"
              >
                <Eye className="size-4" aria-hidden />
                Ver tablero
              </button>
              <span className="text-muted/30">·</span>
              <button
                type="button"
                onClick={onCloseRoom}
                disabled={busy}
                className="btn btn-ghost btn-sm text-coral-dark"
              >
                <X className="size-4" aria-hidden />
                Cerrar sala
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <p className="rounded-2xl bg-cream px-4 py-3 text-center text-sm font-bold leading-snug text-muted">
              {isLeagueIntermediate
                ? 'El anfitrión puede pasar al siguiente juego de la liga. Mientras tanto, puedes mirar el tablero o salir cuando quieras.'
                : 'El anfitrión puede iniciar la revancha o volver a la sala. Mientras tanto, puedes mirar el tablero o salir cuando quieras.'}
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button type="button" onClick={onHide} disabled={busy} className="btn btn-primary btn-lg flex-1">
                <Eye className="size-5" aria-hidden />
                Ver tablero
              </button>
              <button type="button" onClick={onLeave} disabled={busy} className="btn btn-white btn-lg flex-1">
                {resultPending === 'leave' ? <Spinner className="size-5" /> : <LogOut className="size-5" aria-hidden />}
                Salir de la sala
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
