import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import clsx from 'clsx';
import { Clock, Pencil, RotateCcw, Send, Timer } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer, num } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useSound } from '../../contexts/SoundContext';

interface DrawStroke {
  color: string;
  size: number;
  points: number[][];
}

interface DrawGuessState {
  phase: 'choosing' | 'drawing' | 'reveal' | 'finished';
  player_ids: number[];
  scores: Record<string, number>;
  round: number;
  total_rounds: number;
  drawer_player_id: number;
  is_drawer: boolean;
  deadline_at: number | null;
  choose_ms: number;
  draw_ms: number;
  reveal_ms: number;
  strokes: DrawStroke[];
  guessed_player_id: number | null;
  round_reason: string | null;
  forfeited_by: number | null;
  revealed: boolean;
  word: string | null;
  word_options: string[];
  word_pattern: string | null;
  word_length: number | null;
  palette: string[];
  brush_sizes: number[];
}

export function DrawGuessGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as DrawGuessState | undefined;
  if (!state) return null;
  return (
    <DrawGuessBoard
      snapshot={props.snapshot}
      state={state}
      clockOffset={props.clockOffset}
      onAction={props.onAction}
    />
  );
}

function paintStroke(ctx: CanvasRenderingContext2D, stroke: DrawStroke): void {
  const points = stroke.points;
  if (!points || points.length === 0) return;
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0][0], points[0][1], stroke.size / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.stroke();
}

function DrawGuessBoard({
  snapshot,
  state,
  clockOffset,
  onAction,
}: {
  snapshot: GameSnapshot;
  state: DrawGuessState;
  clockOffset: number;
  onAction: GameComponentProps['onAction'];
}) {
  const { play } = useSound();
  const drawer = displayPlayer(snapshot, state.drawer_player_id);
  const isDrawer = state.is_drawer;
  const finished = state.phase === 'finished';
  const canDraw = isDrawer && state.phase === 'drawing' && !finished;
  const { remainingMs, seconds } = useCountdown(state.deadline_at, clockOffset);

  const [color, setColor] = useState('#2B2440');
  const [brushSize, setBrushSize] = useState(16);
  const [choosePending, setChoosePending] = useState(false);
  const [undoPending, setUndoPending] = useState(false);
  const [pendingLen, setPendingLen] = useState(0);
  const [guessText, setGuessText] = useState('');
  const [guessPending, setGuessPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const feedbackTimer = useRef<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const draftRef = useRef<number[][]>([]);
  const pendingRef = useRef<DrawStroke[]>([]);
  const sendingRef = useRef(false);
  const strokesRef = useRef<DrawStroke[]>(state.strokes);
  const colorRef = useRef(color);
  const sizeRef = useRef(brushSize);
  const onActionRef = useRef(onAction);
  strokesRef.current = state.strokes;
  colorRef.current = color;
  sizeRef.current = brushSize;
  onActionRef.current = onAction;

  // Valores iniciales de paleta según lo que ofrece el servidor.
  useEffect(() => {
    if (!state.palette.includes(colorRef.current) && state.palette.length > 0) {
      setColor(state.palette[0]);
    }
    if (!state.brush_sizes.includes(sizeRef.current) && state.brush_sizes.length > 0) {
      setBrushSize(state.brush_sizes[1] ?? state.brush_sizes[0]);
    }
  }, [state.palette, state.brush_sizes]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1000, 1000);
    for (const stroke of strokesRef.current) paintStroke(ctx, stroke);
    for (const stroke of pendingRef.current) paintStroke(ctx, stroke);
    if (drawingRef.current && draftRef.current.length > 0) {
      paintStroke(ctx, { color: colorRef.current, size: sizeRef.current, points: draftRef.current });
    }
    ctx.restore();
  }, []);

  useEffect(() => {
    redraw();
  }, [state.strokes, state.phase, pendingLen, redraw]);

  // Limpiar trazos locales y respuestas al cambiar de fase/ronda.
  useEffect(() => {
    if (!canDraw) {
      drawingRef.current = false;
      draftRef.current = [];
      pendingRef.current = [];
      setPendingLen(0);
      redraw();
    }
  }, [canDraw, redraw]);

  useEffect(() => {
    setGuessText('');
    setFeedback(null);
    setGuessPending(false);
  }, [state.round, state.phase]);

  useEffect(
    () => () => {
      if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    },
    [],
  );

  const flushQueue = useCallback(async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    while (pendingRef.current.length > 0) {
      const stroke = pendingRef.current[0];
      const result = await onActionRef.current('stroke', { ...stroke });
      pendingRef.current.shift();
      setPendingLen(pendingRef.current.length);
      if (!result) {
        // Si el servidor rechazó el trazo (por ejemplo, lienzo lleno), descartar la cola pendiente.
        pendingRef.current = [];
        setPendingLen(0);
        break;
      }
    }
    sendingRef.current = false;
    redraw();
  }, [redraw]);

  const chooseWord = async (index: number) => {
    if (choosePending || state.phase !== 'choosing') return;
    setChoosePending(true);
    const result = await onAction('choose_word', { word_index: index });
    if (result) play('click');
    setChoosePending(false);
  };

  const undo = async () => {
    if (!canDraw || undoPending || pendingLen > 0) return;
    setUndoPending(true);
    const result = await onAction('undo', {});
    if (result) play('click');
    setUndoPending(false);
  };

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1000, Math.round(((event.clientX - rect.left) / rect.width) * 1000)));
    const y = Math.max(0, Math.min(1000, Math.round(((event.clientY - rect.top) / rect.height) * 1000)));
    return [x, y];
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    event.preventDefault();
    const canvas = event.currentTarget;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // algunos navegadores no permiten capturar; seguimos con los eventos normales
    }
    drawingRef.current = true;
    draftRef.current = [pointFromEvent(event)];
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.fillStyle = colorRef.current;
      ctx.beginPath();
      ctx.arc(draftRef.current[0][0], draftRef.current[0][1], sizeRef.current / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canDraw) return;
    event.preventDefault();
    let points = draftRef.current;
    if (points.length >= 250) {
      // El servidor admite hasta 250 puntos por trazo: al alcanzarlos, cerramos
      // ese trazo y continuamos el gesto en uno nuevo sin congelar la línea.
      const lastPoint = points[points.length - 1];
      pendingRef.current.push({ color: colorRef.current, size: sizeRef.current, points });
      setPendingLen(pendingRef.current.length);
      void flushQueue();
      draftRef.current = [lastPoint];
      points = draftRef.current;
    }
    const [x, y] = pointFromEvent(event);
    const last = points[points.length - 1];
    if (last && Math.abs(last[0] - x) + Math.abs(last[1] - y) < 4) return;
    points.push([x, y]);
    const ctx = event.currentTarget.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.strokeStyle = colorRef.current;
      ctx.lineWidth = sizeRef.current;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(last[0], last[1]);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
    }
  };

  const finishDrawing = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignorar
    }
    const points = draftRef.current;
    draftRef.current = [];
    if (!canDraw || points.length === 0) {
      redraw();
      return;
    }
    pendingRef.current.push({ color: colorRef.current, size: sizeRef.current, points });
    setPendingLen(pendingRef.current.length);
    redraw();
    void flushQueue();
  };

  const submitGuess = async (event: FormEvent) => {
    event.preventDefault();
    if (isDrawer || state.phase !== 'drawing' || guessPending) return;
    const text = guessText.trim();
    if (text.length === 0) {
      setFeedback('Escribe lo que crees que está dibujando.');
      return;
    }
    setGuessPending(true);
    setFeedback(null);
    const result = await onAction('guess', { text });
    setGuessPending(false);
    if (!result) return;
    const next = result.session?.state as Partial<DrawGuessState> | undefined;
    if (next && next.phase !== 'drawing') {
      setGuessText('');
      setFeedback(null);
      play('win');
    } else {
      setFeedback('No es esa palabra. ¡Sigue intentando!');
      setShakeKey((key) => key + 1);
      play('lose');
      if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = window.setTimeout(() => setFeedback(null), 3500);
    }
  };

  const totalMs = Math.max(1, state.phase === 'choosing' ? state.choose_ms : state.phase === 'drawing' ? state.draw_ms : state.reveal_ms);
  const progress = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
  const drawerPattern = state.word
    ? Array.from(state.word)
        .map((char) => (char === ' ' ? '·' : '_'))
        .join(' ')
    : '';
  const urgent = state.phase === 'drawing' && seconds <= 10;
  const guessedPlayer = state.guessed_player_id !== null ? displayPlayer(snapshot, state.guessed_player_id) : null;
  const roundTone = state.phase === 'drawing' ? 'bg-mint' : state.phase === 'reveal' ? 'bg-sun' : 'bg-rose';

  return (
    <div className="mx-auto w-full max-w-3xl">
      {/* Puntuaciones y dibujante */}
      <div className="mb-3.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {state.player_ids.map((playerId) => {
          const player = displayPlayer(snapshot, playerId);
          const score = num(state.scores, playerId);
          const isDrawing = playerId === state.drawer_player_id;
          return (
            <div
              key={playerId}
              className={clsx(
                'flex min-w-[132px] shrink-0 items-center gap-2 rounded-2xl border-2 bg-white px-2.5 py-2 transition-colors',
                isDrawing ? 'border-rose/55 bg-rose-soft/35' : 'border-ink/[0.06]',
                player.is_you && 'ring-2 ring-ink/5',
              )}
            >
              <Avatar avatar={player.avatar} size="xs" online={player.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-ink">{player.nickname}</p>
                <p className="text-[10px] font-bold text-muted">
                  {isDrawing ? '✏️ Dibujando' : player.is_you ? 'Tú adivinas' : 'Adivina'}
                </p>
              </div>
              <span key={score} className="animate-pop-in font-display text-lg font-bold leading-none text-rose-dark">
                {score}
              </span>
            </div>
          );
        })}
      </div>

      {/* Estado de la ronda */}
      <div className="rounded-[28px] border border-ink/[0.06] bg-white/90 p-3.5 shadow-card sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-rose-soft text-rose-dark">
            Ronda {state.round} de {state.total_rounds}
          </span>
          {!finished && state.deadline_at !== null && (
            <span
              className={clsx(
                'pill gap-1.5 tabular-nums',
                urgent ? 'animate-pulse bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
              )}
            >
              {state.phase === 'reveal' ? <Clock className="size-3.5" aria-hidden /> : <Timer className="size-3.5" aria-hidden />}
              {state.phase === 'reveal'
                ? `${state.round >= state.total_rounds ? 'Resultados' : 'Siguiente ronda'} en ${seconds} s`
                : `${seconds} s`}
            </span>
          )}
        </div>

        {!finished && (
          <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
            <div
              className={clsx('h-full rounded-full transition-[width] duration-200 ease-linear', urgent ? 'bg-coral' : roundTone)}
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {state.phase === 'choosing' && (
          <div className="mt-4">
            {isDrawer ? (
              <>
                <h2 className="text-center font-display text-2xl font-bold leading-tight text-ink sm:text-[28px]">
                  Elige una palabra para dibujar
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-center text-sm font-semibold leading-relaxed text-muted">
                  Los demás solo verán el número de letras. ¡No escribas letras ni números en el dibujo!
                </p>
                <div className="mx-auto mt-4 grid max-w-xl gap-2.5 sm:grid-cols-3">
                  {state.word_options.map((word, index) => (
                    <button
                      key={word}
                      type="button"
                      disabled={choosePending}
                      onClick={() => void chooseWord(index)}
                      className="group flex flex-col items-center gap-1.5 rounded-[24px] border-2 border-ink/[0.07] bg-white px-4 py-4 shadow-[0_5px_0_0_rgba(43,36,64,0.08)] transition-all hover:-translate-y-1 hover:border-rose/60 hover:bg-rose-soft/30 active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-rose-soft text-rose-dark transition-transform group-hover:scale-110">
                        <Pencil className="size-5" aria-hidden />
                      </span>
                      <span className="font-display text-xl font-bold capitalize text-ink">{word}</span>
                      <span className="text-[11px] font-bold text-muted">{word.length} letras</span>
                    </button>
                  ))}
                </div>
                {choosePending && (
                  <p className="mt-3 flex items-center justify-center gap-2 text-xs font-bold text-muted">
                    <Spinner className="size-4" /> Preparando el lienzo…
                  </p>
                )}
              </>
            ) : (
              <div className="mt-2 py-4 text-center">
                <span className="animate-soft-bounce mx-auto grid size-14 place-items-center rounded-full bg-rose-soft text-rose-dark">
                  <Pencil className="size-6" aria-hidden />
                </span>
                <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-ink">
                  {drawer.nickname} está eligiendo una palabra…
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm font-semibold leading-relaxed text-muted">
                  En cuanto la elija aparecerá el lienzo y podrás empezar a adivinar.
                </p>
                <div className="mt-3 flex justify-center gap-1.5" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="grid size-9 place-items-center rounded-xl bg-white font-display text-lg font-bold text-rose-dark shadow-sm ring-1 ring-ink/5"
                      style={{ animation: `soft-bounce 1.4s ease-in-out ${i * 0.15}s infinite` }}
                    >
                      ?
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {state.phase === 'drawing' && (
          <div className="mt-2.5 text-center">
            {isDrawer ? (
              <>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Tu palabra secreta es</p>
                <h2 className="mt-0.5 font-display text-[28px] font-bold leading-none text-ink sm:text-[34px]">
                  {state.word}
                </h2>
                <p className="mt-1 text-xs font-semibold text-muted sm:text-sm">
                  Dibújala abajo. Los demás solo ven las letras:{' '}
                  <span className="font-display tracking-widest text-ink">{drawerPattern}</span>
                </p>
              </>
            ) : (
              <>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">
                  ¿Qué está dibujando {drawer.nickname}?
                </p>
                <h2 className="mt-1 font-display text-[22px] font-bold leading-tight text-ink sm:text-[26px]">
                  {state.word_pattern ?? '_ _ _'}
                </h2>
                <p className="mt-1 text-xs font-semibold text-muted sm:text-sm">
                  Escribe abajo lo que creas que es. ¡El primero en acertar suma 100 puntos!
                </p>
              </>
            )}
          </div>
        )}

        {state.phase === 'reveal' && (
          <div className="animate-pop-in mt-2.5 text-center">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Palabra revelada</p>
            <h2 className="mt-0.5 font-display text-[22px] font-bold leading-tight text-ink sm:text-[28px]">
              {state.round_reason === 'acierto' && guessedPlayer
                ? `¡${guessedPlayer.nickname} lo adivinó!`
                : state.round_reason === 'abandono'
                  ? 'El dibujante salió de la ronda'
                  : '¡Se acabó el tiempo!'}
            </h2>
            <p className="mt-0.5 text-base font-extrabold text-ink sm:text-lg">
              La palabra era <span className="font-display text-xl text-rose-dark sm:text-2xl">«{state.word}»</span>
            </p>
            <p className="mt-0.5 text-xs font-semibold text-muted sm:text-sm">
              {state.round_reason === 'acierto' && guessedPlayer
                ? `+100 para ${guessedPlayer.nickname} · +50 para ${drawer.nickname}`
                : 'Nadie suma puntos en esta ronda. ¡La próxima es tuya!'}
            </p>
          </div>
        )}
      </div>

      {/* Lienzo */}
      <div className="card relative mt-3 p-2.5 sm:p-3">
        <div className="relative mx-auto w-full max-w-[min(336px,42vh)] overflow-hidden rounded-[22px] border-2 border-ink/[0.07] bg-white shadow-[inset_0_2px_8px_rgba(43,36,64,0.08)]">
          <canvas
            ref={canvasRef}
            width={1000}
            height={1000}
            className={clsx('block aspect-square w-full touch-none select-none bg-white', canDraw ? 'cursor-crosshair' : 'pointer-events-none')}
            aria-label={canDraw ? 'Lienzo de dibujo. Mantén pulsado y arrastra para dibujar.' : 'Lienzo de dibujo'}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrawing}
            onPointerCancel={finishDrawing}
          />
          {state.phase === 'choosing' && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-white/70 p-6 text-center">
              <div>
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-soft text-rose-dark">
                  <Pencil className="size-6" aria-hidden />
                </span>
                <p className="mt-2 font-display text-lg font-bold text-ink">
                  {isDrawer ? 'Elige una palabra arriba para empezar' : 'El lienzo está esperando al dibujante'}
                </p>
              </div>
            </div>
          )}
          {!isDrawer && state.phase === 'drawing' && state.strokes.length === 0 && pendingLen === 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <span className="pill bg-white/90 text-[10px] text-muted shadow-sm">Esperando el primer trazo…</span>
            </div>
          )}
          {state.phase === 'reveal' && state.word && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
              <span className="animate-pop-in rounded-full bg-ink/90 px-4 py-2 font-display text-lg font-bold text-white shadow-lg">
                {state.word}
              </span>
            </div>
          )}
        </div>

        {/* Herramientas del dibujante */}
        {isDrawer && state.phase === 'drawing' && (
          <div className="mx-auto mt-2.5 flex max-w-[420px] flex-wrap items-center justify-center gap-x-2.5 gap-y-2">
            <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5" role="group" aria-label="Colores">
              {state.palette.map((swatch) => {
                const isEraser = swatch.toUpperCase() === '#FFFFFF';
                const active = color === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={isEraser ? 'Borrador' : `Color ${swatch}`}
                    aria-pressed={active}
                    title={isEraser ? 'Borrador' : swatch}
                    className={clsx(
                      'grid size-7 place-items-center rounded-full border-2 text-[9px] font-extrabold transition-all sm:size-8',
                      active ? 'scale-110 border-ink shadow-[0_0_0_3px_rgba(255,201,60,0.8)]' : 'border-ink/10 hover:scale-105',
                      isEraser ? 'bg-white text-ink/60' : 'text-transparent',
                    )}
                    style={isEraser ? undefined : { backgroundColor: swatch }}
                  >
                    {isEraser ? '⌫' : '•'}
                  </button>
                );
              })}
            </div>
            <span className="hidden h-6 w-px bg-ink/10 sm:block" aria-hidden />
            <div className="flex items-center gap-1.5" role="group" aria-label="Grosor del pincel">
              {state.brush_sizes.map((size, index) => {
                const labels = ['Fino', 'Medio', 'Grueso'];
                const active = brushSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setBrushSize(size)}
                    aria-label={`Pincel ${labels[index] ?? size}`}
                    aria-pressed={active}
                    title={`Pincel ${labels[index] ?? size}`}
                    className={clsx(
                      'grid size-7 place-items-center rounded-full border-2 transition-all sm:size-8',
                      active ? 'border-ink bg-sun-soft' : 'border-ink/10 bg-white hover:border-ink/25',
                    )}
                  >
                    <span className="rounded-full bg-ink" style={{ width: 5 + index * 4, height: 5 + index * 4 }} aria-hidden />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void undo()}
              disabled={undoPending || pendingLen > 0 || state.strokes.length === 0}
              className="btn btn-white btn-sm"
            >
              {undoPending ? <Spinner className="size-4" /> : <RotateCcw className="size-4" aria-hidden />}
              Deshacer
            </button>
          </div>
        )}

        {/* Formulario para adivinar */}
        {!isDrawer && state.phase === 'drawing' && (
          <form onSubmit={submitGuess} className="mx-auto mt-2.5 max-w-[420px]" noValidate>
            <label htmlFor="draw-guess" className="sr-only">
              Tu respuesta
            </label>
            <div className="flex gap-2">
              <input
                id="draw-guess"
                type="text"
                value={guessText}
                onChange={(event) => setGuessText(event.target.value.slice(0, 40))}
                maxLength={40}
                disabled={guessPending}
                placeholder="Escribe la palabra…"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="input-field min-w-0 flex-1 py-2.5 text-base"
              />
              <button type="submit" disabled={guessPending || guessText.trim() === ''} className="btn btn-primary btn-md shrink-0">
                {guessPending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
                Adivinar
              </button>
            </div>
            {feedback && (
              <p
                key={shakeKey}
                role="status"
                className={clsx(
                  'mt-2 flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold',
                  feedback.startsWith('No es') || feedback.startsWith('Escribe')
                    ? 'animate-shake bg-coral-soft text-coral-dark'
                    : 'bg-mint-soft text-mint-dark',
                )}
              >
                {feedback}
              </p>
            )}
          </form>
        )}
      </div>

      <p className="mt-3 text-center text-xs font-semibold leading-relaxed text-muted sm:text-sm">
        El dibujante elige una palabra y la dibuja con el dedo o el ratón. Los demás escriben sus respuestas: el primer
        acierto suma 100 puntos y el dibujante recibe 50.
      </p>
    </div>
  );
}

// Alias local para no importar todo el archivo de tipos en cada función interna.
type GameSnapshot = GameComponentProps['snapshot'];
