import clsx from 'clsx';
import { Bomb, Check, Crown, Eye, EyeOff, ListOrdered, Shuffle, Sparkles, Swords, UserRound, Users } from 'lucide-react';
import type { GameModeType, Snapshot } from '../../types';
import { BINGO_MODALITIES, normalizeBingoModalities, type BingoModalityId } from '../../lib/bingo';
import { MINESWEEPER_DIFFICULTIES, type MinesweeperDifficulty } from '../../lib/minesweeper';
import { Avatar } from '../Avatar';
import { Spinner } from '../Spinner';

interface ModePanelProps {
  snapshot: Snapshot;
  actionPending: string | null;
  onSetMode: (mode: GameModeType, playlist?: string[]) => void;
  onSetTeam: (playerId: number, team: number) => void;
  onUpdateCategory: (category: string) => void;
  onUpdateBingoModalities: (modalities: BingoModalityId[]) => void;
  onUpdateBingoHelp: (enabled: boolean) => void;
  onUpdateMinesweeperDifficulty: (difficulty: MinesweeperDifficulty) => void;
}

const MODE_META: Record<GameModeType, { label: string; short: string; description: string; icon: typeof UserRound }> = {
  individual: {
    label: 'Individual',
    short: 'Cada quien por su cuenta',
    description: 'Cada persona suma sus propios puntos en la partida.',
    icon: UserRound,
  },
  teams: {
    label: 'Por equipos',
    short: 'Dos equipos',
    description: 'Equipo Coral contra Equipo Azul: los puntos de cada integrante suman para su equipo.',
    icon: Users,
  },
  tournament: {
    label: 'Torneo',
    short: 'Llaves 1 contra 1',
    description: 'Se juega en llaves de 4 u 8 jugadores. Cada partido enfrenta a 2 y el resto mira.',
    icon: Swords,
  },
  league: {
    label: 'Todos contra todos',
    short: 'Liga de varios juegos',
    description: 'Liga de 2 a 4 juegos. En cada juego se reparten puntos según la posición y gana quien más sume.',
    icon: ListOrdered,
  },
};

export function ModePanel({
  snapshot,
  actionPending,
  onSetMode,
  onSetTeam,
  onUpdateCategory,
  onUpdateBingoModalities,
  onUpdateBingoHelp,
  onUpdateMinesweeperDifficulty,
}: ModePanelProps) {
  const mode = snapshot.mode;
  const game = snapshot.room.game;
  const isHost = snapshot.viewer.is_host;
  const busy = actionPending !== null;
  const current = mode.type;
  const supported = mode.supported_modes.length > 0 ? mode.supported_modes : ['individual' as GameModeType];
  const hasBot = snapshot.players.some((player) => player.is_bot);

  const pickMode = (next: GameModeType) => {
    if (!isHost || busy || next === current) return;
    if (next === 'league') {
      const base = game.slug;
      const existing = mode.playlist_games.map((item) => item.slug);
      if (existing.length >= 2 && existing.length <= 4 && existing[0] === base) {
        onSetMode('league', existing);
        return;
      }
      const other = mode.league_games.find((item) => item.slug !== base);
      onSetMode('league', other ? [base, other.slug] : [base]);
      return;
    }
    onSetMode(next);
  };

  const playlistSlugs = mode.playlist_games.map((item) => item.slug);
  const otherLeagueGames = mode.league_games.filter((item) => item.slug !== game.slug);
  const selectedOthers = playlistSlugs.filter((slug) => slug !== game.slug);

  const toggleLeagueGame = (slug: string, checked: boolean) => {
    if (!isHost || busy) return;
    let next = selectedOthers.filter((item) => item !== slug);
    if (checked) {
      if (next.includes(slug)) return;
      next.push(slug);
    }
    if (next.length < 1 || next.length > 3) return;
    const order = mode.league_games.map((item) => item.slug);
    next = [...next].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    onSetMode('league', [game.slug, ...next]);
  };

  const selectedCategory = mode.selected_category ?? snapshot.settings?.category ?? 'animales';
  const teamPlayer = (teamId: number) => snapshot.players.filter((player) => player.team === teamId);
  const isBingo = game.slug === 'bingo-familiar';
  const isMinesweeper = game.slug === 'buscaminas';
  const minesweeperDifficulty = (snapshot.settings?.minesweeper_difficulty ?? 'easy') as MinesweeperDifficulty;
  const bingoHighlightCalled = snapshot.settings?.bingo_highlight_called === true;
  const bingoModalities = normalizeBingoModalities(snapshot.settings?.bingo_modalities);
  const toggleBingoModality = (id: BingoModalityId) => {
    if (!isHost || busy) return;
    if (bingoModalities.includes(id)) {
      if (bingoModalities.length <= 1) return;
      onUpdateBingoModalities(bingoModalities.filter((item) => item !== id));
    } else {
      onUpdateBingoModalities([...bingoModalities, id]);
    }
  };

  return (
    <div className="mt-5 space-y-5">
      <section className="card p-5 sm:p-7" aria-labelledby="mode-title">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sun-soft text-sun-dark">
              <Shuffle className="size-5.5" aria-hidden />
            </span>
            <div>
              <h2 id="mode-title" className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
                Modo de juego
              </h2>
              <p className="mt-1 max-w-2xl text-sm font-semibold leading-relaxed text-muted">
                {isHost
                  ? 'Elige cómo quieren jugar. Solo se muestran los modos compatibles con este juego.'
                  : 'El anfitrión elige el modo. Así se jugará esta partida.'}
              </p>
            </div>
          </div>
          <span className="pill shrink-0 bg-cream text-ink">
            <Crown className="size-3.5 text-sun-dark" aria-hidden />
            {MODE_META[current].label}
          </span>
        </div>

        <div className={clsx('mt-4 grid gap-2.5', supported.length > 1 && 'sm:grid-cols-2')}>
          {supported.map((modeKey) => {
            const meta = MODE_META[modeKey];
            const Icon = meta.icon;
            const active = modeKey === current;
            const blockedByBot = hasBot && modeKey !== 'individual';
            return (
              <button
                key={modeKey}
                type="button"
                disabled={!isHost || busy || active || blockedByBot}
                onClick={() => pickMode(modeKey)}
                aria-pressed={active}
                title={blockedByBot ? 'Quita la IA para usar otros modos' : undefined}
                className={clsx(
                  'flex items-start gap-3 rounded-[22px] border-2 p-3.5 text-left transition-all',
                  active
                    ? 'border-ink/20 bg-cream/80 shadow-sm'
                    : isHost && !blockedByBot
                      ? 'border-ink/[0.06] bg-white hover:-translate-y-0.5 hover:border-sun/60 hover:bg-sun-soft/25 disabled:cursor-default disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:border-ink/[0.06] disabled:hover:bg-white'
                      : 'border-ink/[0.05] bg-white/55 opacity-55',
                )}
              >
                <span
                  className={clsx(
                    'grid size-9 shrink-0 place-items-center rounded-2xl',
                    active ? 'bg-ink text-white' : 'bg-sun-soft text-sun-dark',
                  )}
                >
                  {actionPending === 'mode' && active ? <Spinner className="size-4" /> : <Icon className="size-4.5" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-display text-base font-bold leading-tight text-ink">{meta.label}</span>
                    {active && (
                      <span className="pill bg-mint-soft px-2 py-0.5 text-[9px] text-mint-dark">
                        <Check className="size-3" strokeWidth={3} aria-hidden />
                        Activo
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-xs font-semibold leading-relaxed text-muted">{meta.description}</span>
                </span>
              </button>
            );
          })}
        </div>

        {supported.length === 1 && (
          <p className="mt-3 rounded-2xl bg-cream/70 px-3.5 py-2.5 text-xs font-bold text-muted">
            Este juego está pensado para jugar en modo individual. ¡Elige otro juego si quieren equipos, torneo o liga!
          </p>
        )}

        {hasBot && (
          <p className="mt-3 rounded-2xl bg-mint-soft/50 px-3.5 py-2.5 text-xs font-bold leading-snug text-mint-dark">
            La IA está en la sala: solo se puede jugar en modo individual. Quítala desde la lista de jugadores si
            quieren equipos, torneo o liga.
          </p>
        )}

        {/* Equipos */}
        {current === 'teams' && (
          <div className="mt-4 rounded-[22px] bg-cream/55 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-ink">Equipos</p>
              <p className="text-[11px] font-bold text-muted">
                {isHost ? 'Puedes pasar jugadores de un equipo a otro.' : 'El anfitrión puede equilibrar los equipos.'}
              </p>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {[1, 2].map((teamId) => {
                const members = teamPlayer(teamId);
                const isCoral = teamId === 1;
                return (
                  <div
                    key={teamId}
                    className={clsx(
                      'rounded-[20px] border-2 p-3',
                      isCoral ? 'border-coral/25 bg-coral-soft/45' : 'border-sky/35 bg-sky-soft/45',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className={clsx('font-display text-base font-bold', isCoral ? 'text-coral-dark' : 'text-sky-dark')}>
                        {isCoral ? 'Equipo Coral' : 'Equipo Azul'}
                      </p>
                      <span className="pill bg-white/80 px-2 py-0.5 text-[10px] text-muted">{members.length} jugadores</span>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {members.length === 0 ? (
                        <p className="rounded-xl bg-white/60 px-3 py-2 text-xs font-bold text-muted">Sin jugadores todavía</p>
                      ) : (
                        members.map((player) => (
                          <div key={player.id} className="flex items-center gap-2 rounded-xl bg-white/75 px-2 py-1.5">
                            <Avatar avatar={player.avatar} size="xs" className="!size-7 !text-base" />
                            <span className="min-w-0 flex-1 truncate text-xs font-extrabold text-ink">
                              {player.nickname}
                              {player.is_you && <span className="ml-1 text-[10px] font-bold text-muted">(Tú)</span>}
                            </span>
                            {isHost && (
                              <button
                                type="button"
                                onClick={() => onSetTeam(player.id, teamId === 1 ? 2 : 1)}
                                disabled={busy}
                                className="btn btn-white btn-sm shrink-0 px-2.5 py-1 text-[10px]"
                              >
                                {actionPending === `team-${player.id}` ? (
                                  <Spinner className="size-3.5" />
                                ) : (
                                  isCoral ? 'Pasar a Azul' : 'Pasar a Coral'
                                )}
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Torneo */}
        {current === 'tournament' && (
          <div className="mt-4 rounded-[22px] bg-cream/55 px-3.5 py-3 text-xs font-semibold leading-relaxed text-muted">
            <span className="font-extrabold text-ink">Torneo eliminatorio:</span> con 4 jugadores hay semifinales y final;
            con 8 jugadores se agregan los cuartos de final. Solo juegan los dos de cada llave; si hay empate se repite el
            partido. El ganador avanza automáticamente.
            {!mode.can_start && snapshot.players.length > 0 && (
              <p className="mt-2 rounded-xl bg-sun-soft px-3 py-2 font-extrabold text-sun-dark">
                {mode.block_reason ?? 'Aún no se cumplen los requisitos para el torneo.'}
              </p>
            )}
          </div>
        )}

        {/* Liga / playlist */}
        {current === 'league' && (
          <div className="mt-4 rounded-[22px] bg-cream/55 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-ink">Playlist de la liga</p>
              <span className="pill bg-white px-2.5 py-1 text-[10px] text-muted">
                {mode.playlist_games.length} de 4 juegos
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">
              El juego base de la sala siempre abre la liga. {isHost ? 'Elige de 1 a 3 juegos más.' : 'El anfitrión puede ajustar la lista.'}
            </p>

            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2">
              <span className="grid size-6 place-items-center rounded-full bg-ink text-[10px] font-bold text-white">1</span>
              <span className="text-xs font-extrabold text-ink">{game.name}</span>
              <span className="pill ml-auto bg-sun-soft px-2 py-0.5 text-[9px] text-sun-dark">Juego base</span>
            </div>

            {isHost ? (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {otherLeagueGames.map((option) => {
                  const checked = selectedOthers.includes(option.slug);
                  const atLimit = selectedOthers.length >= 3 && !checked;
                  const atMin = selectedOthers.length <= 1 && checked;
                  const disabled = busy || atLimit || atMin;
                  return (
                    <button
                      key={option.slug}
                      type="button"
                      disabled={disabled}
                      aria-pressed={checked}
                      onClick={() => toggleLeagueGame(option.slug, !checked)}
                      className={clsx(
                        'flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2.5 text-left transition',
                        checked
                          ? 'border-mint/60 bg-mint-soft/45'
                          : 'border-ink/[0.06] bg-white hover:border-mint/50 hover:bg-mint-soft/20 disabled:cursor-not-allowed disabled:opacity-45',
                      )}
                    >
                      <span
                        className={clsx(
                          'grid size-6 shrink-0 place-items-center rounded-lg border-2',
                          checked ? 'border-mint bg-mint text-white' : 'border-ink/15 bg-white text-transparent',
                        )}
                      >
                        <Check className="size-3.5" strokeWidth={3} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-extrabold text-ink">{option.name}</span>
                        <span className="block text-[10px] font-bold text-muted">
                          {option.min_players}–{option.max_players} jugadores
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-2 space-y-1.5">
                {mode.playlist_games.slice(1).map((option, index) => (
                  <div key={option.slug} className="flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2">
                    <span className="grid size-6 place-items-center rounded-full bg-cream text-[10px] font-bold text-muted">
                      {index + 2}
                    </span>
                    <span className="text-xs font-extrabold text-ink">{option.name}</span>
                  </div>
                ))}
              </div>
            )}

            {!mode.can_start && snapshot.players.length > 0 && (
              <p className="mt-3 rounded-xl bg-sun-soft px-3 py-2 text-xs font-extrabold leading-snug text-sun-dark">
                {mode.block_reason ?? 'Aún no se cumplen los requisitos para la liga.'}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Modalidades de Bingo */}
      {isBingo && (
        <section className="card p-5 sm:p-7" aria-labelledby="bingo-modalities-title">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-grape-soft text-grape-dark">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <div>
                <h2 id="bingo-modalities-title" className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
                  Modalidades de Bingo
                </h2>
                <p className="mt-1 max-w-xl text-sm font-semibold leading-relaxed text-muted">
                  {isHost
                    ? 'Elige uno o varios patrones. «Línea» incluye cualquier fila, columna o diagonal; se jugará una ronda por patrón.'
                    : 'El anfitrión elige los patrones. «Línea» cuenta con cualquier orientación y cada patrón ocupa una ronda.'}
                </p>
              </div>
            </div>
            <span className="pill shrink-0 bg-grape-soft text-grape-dark">
              {bingoModalities.length} {bingoModalities.length === 1 ? 'ronda' : 'rondas'}
            </span>
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {BINGO_MODALITIES.map((modality) => {
              const selected = bingoModalities.includes(modality.id);
              const order = bingoModalities.indexOf(modality.id);
              const locked = selected && bingoModalities.length <= 1;
              return (
                <button
                  key={modality.id}
                  type="button"
                  aria-pressed={selected}
                  disabled={!isHost || busy || locked}
                  onClick={() => toggleBingoModality(modality.id)}
                  title={locked ? 'Debe quedar al menos una modalidad seleccionada' : undefined}
                  className={clsx(
                    'flex items-start gap-3 rounded-[22px] border-2 p-3.5 text-left transition-all',
                    selected
                      ? 'border-grape/60 bg-grape-soft/50 shadow-sm'
                      : isHost
                        ? 'border-white/[0.07] bg-white/[0.03] hover:-translate-y-0.5 hover:border-grape/40 hover:bg-grape-soft/25 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0'
                        : 'border-white/[0.05] bg-white/[0.02] opacity-70',
                  )}
                >
                  <span
                    className={clsx(
                      'grid size-7 shrink-0 place-items-center rounded-lg border-2 font-display text-xs font-bold',
                      selected
                        ? 'border-grape bg-grape text-white'
                        : 'border-white/15 bg-white/[0.04] text-transparent',
                    )}
                    aria-hidden
                  >
                    {selected ? order + 1 : <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold leading-tight text-ink">{modality.label}</span>
                      {selected && (
                        <span className="pill bg-white/10 px-2 py-0.5 text-[9px] text-grape-dark">
                          Ronda {order + 1}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs font-semibold leading-relaxed text-muted">
                      {modality.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 rounded-[22px] border-2 border-white/[0.07] bg-white/[0.03] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  className={clsx(
                    'grid size-10 shrink-0 place-items-center rounded-2xl',
                    bingoHighlightCalled ? 'bg-mint-soft text-mint-dark' : 'bg-white/[0.05] text-muted',
                  )}
                >
                  {bingoHighlightCalled ? <Eye className="size-5" aria-hidden /> : <EyeOff className="size-5" aria-hidden />}
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-display text-base font-bold leading-tight text-ink">
                    Resaltar números cantados
                    <span className="pill bg-white/10 px-2 py-0.5 text-[9px] text-muted">Ayuda opcional</span>
                  </p>
                  <p className="mt-1 max-w-2xl text-xs font-semibold leading-relaxed text-muted">
                    Si la activas, el tablero del 1 al 75 ilumina los números que ya salieron y tu cartón señala cuáles
                    puedes marcar. Por defecto está desactivada para que cada persona siga el sorteo con atención.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={bingoHighlightCalled}
                aria-label="Resaltar números cantados (ayuda opcional)"
                disabled={!isHost || busy}
                onClick={() => onUpdateBingoHelp(!bingoHighlightCalled)}
                className={clsx(
                  'relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors',
                  bingoHighlightCalled ? 'border-grape bg-grape' : 'border-white/15 bg-white/[0.06]',
                  (!isHost || busy) && 'cursor-not-allowed opacity-60',
                )}
              >
                {actionPending === 'bingo-help' ? (
                  <Spinner className="mx-auto size-4 text-white" />
                ) : (
                  <span
                    className={clsx(
                      'inline-block size-5 rounded-full bg-white shadow transition-transform',
                      bingoHighlightCalled ? 'translate-x-6' : 'translate-x-1',
                    )}
                    aria-hidden
                  />
                )}
              </button>
            </div>
            <p className="mt-2.5 text-[11px] font-bold text-muted">
              {isHost
                ? bingoHighlightCalled
                  ? 'Ayuda activada: se iluminan los números cantados en el tablero y en tu cartón.'
                  : 'Ayuda desactivada (recomendado para el reto). Puedes activarla aquí o durante la partida.'
                : `Solo el anfitrión puede cambiarla. Ahora está ${bingoHighlightCalled ? 'activada' : 'desactivada'}.`}
            </p>
          </div>
          <p className="mt-3 rounded-2xl bg-cream/60 px-3.5 py-2.5 text-xs font-bold text-muted">
            Bingo familiar es solo por diversión: sin apuestas, dinero ni premios.
          </p>
          {(actionPending === 'settings' || actionPending === 'bingo-help') && (
            <p className="mt-3 flex items-center gap-2 text-xs font-bold text-muted">
              <Spinner className="size-4" />
              Guardando ajustes de Bingo…
            </p>
          )}
        </section>
      )}

      {/* Dificultad de Buscaminas */}
      {isMinesweeper && (
        <section className="card p-5 sm:p-7" aria-labelledby="minesweeper-difficulty-title">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mint-soft text-mint-dark">
              <Bomb className="size-5" aria-hidden />
            </span>
            <div>
              <h2 id="minesweeper-difficulty-title" className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
                Dificultad de Buscaminas
              </h2>
              <p className="mt-1 max-w-xl text-sm font-semibold leading-relaxed text-muted">
                {isHost
                  ? 'Elige el tamaño del campo antes de empezar. También puedes jugar en solitario.'
                  : 'El anfitrión elige el tamaño del campo para toda la partida.'}
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {MINESWEEPER_DIFFICULTIES.map((difficulty) => {
              const active = difficulty.id === minesweeperDifficulty;
              return (
                <button
                  key={difficulty.id}
                  type="button"
                  disabled={!isHost || busy || active}
                  onClick={() => onUpdateMinesweeperDifficulty(difficulty.id)}
                  aria-pressed={active}
                  className={clsx(
                    'rounded-[22px] border-2 p-3.5 text-left transition-all',
                    active
                      ? 'border-mint/60 bg-mint-soft/55 shadow-sm'
                      : isHost
                        ? 'border-ink/[0.06] bg-white hover:-translate-y-0.5 hover:border-mint/50 hover:bg-mint-soft/25 disabled:cursor-default'
                        : 'border-ink/[0.05] bg-white/55 opacity-65',
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold text-ink">{difficulty.label}</span>
                    <span className="pill bg-white px-2 py-0.5 text-[10px] text-mint-dark">
                      {difficulty.board}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs font-semibold text-muted">
                    {difficulty.mines} minas · {difficulty.description}
                  </span>
                  {active && (
                    <span className="mt-2 inline-flex pill bg-white px-2 py-0.5 text-[9px] text-mint-dark">
                      {actionPending === 'settings' ? <Spinner className="size-3" /> : 'Elegida'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-3 rounded-2xl bg-cream/60 px-3.5 py-2.5 text-xs font-bold text-muted">
            En partidas competitivas, cada persona conserva su propio progreso aunque el campo sea compartido.
          </p>
        </section>
      )}

      {/* Categoría de ¿Quién soy? */}
      {mode.categories.length > 0 && (
        <section className="card p-5 sm:p-7" aria-labelledby="category-title">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 id="category-title" className="font-display text-xl font-bold leading-tight text-ink sm:text-2xl">
                Categoría de ¿Quién soy?
              </h2>
              <p className="mt-1 max-w-xl text-sm font-semibold leading-relaxed text-muted">
                {isHost
                  ? 'Elige el tipo de personajes secretos que repartirá el juego. Puedes cambiarla antes de empezar.'
                  : 'El anfitrión elige la categoría de personajes secretos.'}
              </p>
            </div>
            <span className="pill shrink-0 bg-grape-soft text-grape-dark">
              {mode.categories.find((item) => item.id === selectedCategory)?.emoji ?? '✨'}{' '}
              {mode.categories.find((item) => item.id === selectedCategory)?.label ?? 'Animales'}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {mode.categories.map((category) => {
              const active = category.id === selectedCategory;
              return (
                <button
                  key={category.id}
                  type="button"
                  disabled={!isHost || busy || active}
                  onClick={() => onUpdateCategory(category.id)}
                  aria-pressed={active}
                  className={clsx(
                    'flex flex-col items-center gap-1.5 rounded-[22px] border-2 px-3 py-3.5 transition-all',
                    active
                      ? 'border-grape/60 bg-grape-soft/55 shadow-sm'
                      : isHost
                        ? 'border-ink/[0.06] bg-white hover:-translate-y-0.5 hover:border-grape/50 hover:bg-grape-soft/25 disabled:cursor-default'
                        : 'border-ink/[0.05] bg-white/55 opacity-65',
                  )}
                >
                  <span className="text-2xl" aria-hidden>
                    {category.emoji}
                  </span>
                  <span className="font-display text-base font-bold leading-tight text-ink">{category.label}</span>
                  {active && (
                    <span className="pill bg-white px-2 py-0.5 text-[9px] text-grape-dark">
                      {actionPending === 'settings' ? <Spinner className="size-3" /> : 'Elegida'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
