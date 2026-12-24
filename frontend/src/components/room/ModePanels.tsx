import clsx from 'clsx';
import { Crown, ListOrdered, Medal, Swords, Target, Trophy } from 'lucide-react';
import type { Snapshot, TournamentMatch } from '../../types';
import { getGameTheme } from '../../lib/games';
import { Avatar } from '../Avatar';

export function TeamScoreBar({ snapshot }: { snapshot: Snapshot }) {
  const mode = snapshot.mode;
  if (!mode || mode.type !== 'teams') return null;
  const winning = new Set(mode.winning_team_ids);
  return (
    <div className="mb-4 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 sm:gap-3" aria-label="Marcador por equipos">
      {mode.teams.map((team, index) => {
        const isCoral = team.id === 1;
        const isWinner = winning.has(team.id);
        const members = team.player_ids
          .map((id) => snapshot.players.find((player) => player.id === id))
          .filter((player): player is NonNullable<typeof player> => Boolean(player));
        return (
          <div key={team.id} className="contents">
            {index === 1 && (
              <span className="grid place-items-center font-display text-xs font-bold text-muted">VS</span>
            )}
            <div
              className={clsx(
                'rounded-[24px] border-2 p-3 transition-all',
                isCoral ? 'border-coral/30 bg-coral-soft/60' : 'border-sky/40 bg-sky-soft/60',
                isWinner && 'shadow-card ring-2 ring-sun/80',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className={clsx('font-display text-sm font-bold leading-tight sm:text-base', isCoral ? 'text-coral-dark' : 'text-sky-dark')}>
                  {team.name}
                  {isWinner && <Crown className="ml-1 inline size-4 text-sun-dark" aria-hidden />}
                </p>
                <span className={clsx('font-display text-2xl font-bold leading-none sm:text-3xl', isCoral ? 'text-coral-dark' : 'text-sky-dark')}>
                  {team.score}
                </span>
              </div>
              <div className="mt-2 flex min-h-[28px] flex-wrap items-center gap-1.5">
                {members.length === 0 ? (
                  <span className="text-[11px] font-bold text-muted">Sin jugadores</span>
                ) : (
                  members.map((player) => (
                    <span
                      key={player.id}
                      className="inline-flex items-center gap-1 rounded-full bg-white/75 py-0.5 pl-0.5 pr-2 text-[10px] font-extrabold text-ink"
                      title={player.nickname}
                    >
                      <Avatar avatar={player.avatar} size="xs" className="!size-5 !text-[11px]" />
                      <span className="max-w-[76px] truncate">{player.nickname}</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MatchCard({ match, current }: { match: TournamentMatch; current: boolean }) {
  const rows = [
    { id: match.p1, name: match.p1_name, avatar: match.p1_avatar },
    { id: match.p2, name: match.p2_name, avatar: match.p2_avatar },
  ];
  const decided = match.winner !== null;
  return (
    <div
      className={clsx(
        'rounded-[18px] border-2 bg-white p-2.5',
        current ? 'border-sun bg-sun-soft/30 shadow-sm' : 'border-ink/[0.06]',
      )}
    >
      {rows.map((row, index) => {
        const isWinner = decided && row.id !== null && row.id === match.winner;
        const isLoser = decided && row.id !== null && row.id !== match.winner;
        return (
          <div
            key={index}
            className={clsx(
              'flex items-center gap-2 rounded-xl px-1.5 py-1',
              isWinner && 'bg-mint-soft/70',
              index === 0 && 'mb-0.5',
            )}
          >
            {row.id === null ? (
              <span className="grid size-6 place-items-center rounded-full bg-cream text-[10px] font-bold text-muted">?</span>
            ) : (
              <Avatar avatar={row.avatar ?? 'zorro'} size="xs" className="!size-6 !text-sm" />
            )}
            <span
              className={clsx(
                'min-w-0 flex-1 truncate text-[11px] font-extrabold',
                row.id === null ? 'text-muted/70' : isLoser ? 'text-muted line-through' : 'text-ink',
              )}
            >
              {row.name ?? 'Por definir'}
            </span>
            {isWinner && <Crown className="size-3.5 shrink-0 text-sun-dark" aria-hidden />}
          </div>
        );
      })}
      {match.walkover && <p className="mt-1 text-center text-[9px] font-bold uppercase tracking-wide text-muted">Avanzó por walkover</p>}
      {current && <p className="mt-1 text-center text-[9px] font-extrabold uppercase tracking-wide text-sun-dark">En juego</p>}
    </div>
  );
}

export function TournamentPanel({ snapshot }: { snapshot: Snapshot }) {
  const mode = snapshot.mode;
  if (!mode || mode.type !== 'tournament') return null;
  const matches = mode.matches ?? [];
  if (matches.length === 0) return null;
  const rounds = new Map<number, { name: string; matches: TournamentMatch[] }>();
  for (const match of matches) {
    if (!rounds.has(match.round)) rounds.set(match.round, { name: match.round_name, matches: [] });
    rounds.get(match.round)!.matches.push(match);
  }
  const last = mode.last_result;
  const currentMatch = mode.current_match_index !== null ? matches.find((m) => m.index === mode.current_match_index) : undefined;
  const championName =
    mode.champion_player_id !== null
      ? matches.flatMap((m) => [{ id: m.winner, name: m.winner_name }]).find((m) => m.id === mode.champion_player_id)?.name
      : null;

  return (
    <section className="card mb-4 p-4 sm:p-5" aria-labelledby="tournament-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-2xl bg-sun-soft text-sun-dark">
            <Swords className="size-4.5" aria-hidden />
          </span>
          <div>
            <h2 id="tournament-title" className="font-display text-xl font-bold leading-tight text-ink">
              Llave del torneo
            </h2>
            <p className="text-[11px] font-bold text-muted">
              {matches.length} partidos · gana quien se imponga en cada llave
            </p>
          </div>
        </div>
        {mode.champion_player_id !== null ? (
          <span className="pill bg-sun-soft text-sun-dark">
            <Trophy className="size-3.5" aria-hidden />
            Campeón: {championName ?? 'Jugador'}
          </span>
        ) : (
          <span className="pill bg-white text-[10px] text-muted">
            <Medal className="size-3.5" aria-hidden />
            Ronda actual: {currentMatch?.round_name ?? '—'}
          </span>
        )}
      </div>

      {last && (
        <p className="mt-3 rounded-2xl bg-cream/75 px-3.5 py-2 text-xs font-bold leading-snug text-muted">
          {last.replay || last.draw
            ? `Empate en ${last.round_name ?? 'la llave'}: el partido se repite.`
            : last.winner_player_id
              ? `Último resultado: ${matches.find((m) => m.index === last.match_index)?.winner_name ?? 'el ganador'} avanzó en ${last.round_name ?? 'la llave'}.`
              : 'La llave se actualizó.'}
        </p>
      )}

      <div className="mt-3 grid gap-3 overflow-x-auto md:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
        {[...rounds.entries()].map(([round, group]) => (
          <div key={round} className="min-w-[170px]">
            <p className="mb-1.5 text-center text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">
              {group.name}
            </p>
            <div className="space-y-2">
              {group.matches.map((match) => (
                <MatchCard
                  key={match.index}
                  match={match}
                  current={snapshot.session?.status === 'active' && mode.current_match_index === match.index}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function LeaguePanel({ snapshot }: { snapshot: Snapshot }) {
  const mode = snapshot.mode;
  const game = snapshot.room.game;
  const theme = getGameTheme(game.theme);
  if (!mode || mode.type !== 'league') return null;
  const standings = mode.league_standings ?? [];
  const playlist = mode.playlist_games ?? [];
  const currentIndex = mode.index;
  return (
    <section className="card mt-4 p-4 sm:p-5" aria-labelledby="league-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={clsx('grid size-9 place-items-center rounded-2xl', theme.soft, theme.text)}>
            <ListOrdered className="size-4.5" aria-hidden />
          </span>
          <div>
            <h2 id="league-title" className="font-display text-xl font-bold leading-tight text-ink">
              Liga · Todos contra todos
            </h2>
            <p className="text-[11px] font-bold text-muted">
              Juego {Math.min(currentIndex + 1, Math.max(mode.total, 1))} de {Math.max(mode.total, 1)} · puntos por posición
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {playlist.map((item, index) => (
            <span
              key={`${item.slug}-${index}`}
              className={clsx(
                'pill px-2.5 py-1 text-[10px]',
                index === currentIndex
                  ? 'bg-ink text-white'
                  : index < currentIndex
                    ? 'bg-mint-soft text-mint-dark'
                    : 'bg-cream text-muted',
              )}
            >
              {index + 1}. {item.name}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[320px] text-left text-xs">
          <thead>
            <tr className="text-[10px] font-extrabold uppercase tracking-wide text-muted">
              <th className="w-10 pb-1.5 pl-2">#</th>
              <th className="pb-1.5">Jugador</th>
              <th className="pb-1.5 text-center">Juegos</th>
              <th className="pb-1.5 pr-2 text-right">Puntos</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((row) => (
              <tr
                key={row.player_id}
                className={clsx(
                  'rounded-2xl',
                  row.position === 1 ? theme.leaderRow : undefined,
                  !row.active && 'opacity-55',
                )}
              >
                <td className="py-1.5 pl-2 align-middle">
                  <span className="grid size-6 place-items-center rounded-full bg-white font-display text-[11px] font-bold text-ink shadow-sm">
                    {row.position === 1 ? '🥇' : row.position === 2 ? '🥈' : row.position === 3 ? '🥉' : row.position}
                  </span>
                </td>
                <td className="py-1.5 align-middle">
                  <span className="flex items-center gap-2 font-extrabold text-ink">
                    <Avatar avatar={row.avatar} size="xs" className="!size-6 !text-sm" />
                    <span className="truncate">{row.nickname}</span>
                    {row.player_id === snapshot.viewer.player_id && (
                      <span className="pill bg-ink/5 px-1.5 py-0 text-[9px] text-muted">Tú</span>
                    )}
                  </span>
                </td>
                <td className="py-1.5 text-center font-bold text-muted">{row.games_played}</td>
                <td className="py-1.5 pr-2 text-right font-display text-base font-bold text-ink">{row.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[10px] font-bold text-muted">
        <Target className="size-3.5" aria-hidden />
        Puntos por posición: 10, 8, 6, 5, 4, 3, 2, 1.
      </p>
    </section>
  );
}
