import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import clsx from 'clsx';
import { Eraser, MessageCircle, Pencil, Phone, RotateCcw, Send, Timer } from 'lucide-react';
import type { GameComponentProps } from '../utils';
import { displayPlayer } from '../utils';
import { Avatar } from '../../components/Avatar';
import { Spinner } from '../../components/Spinner';
import { useCountdown } from '../../hooks/useCountdown';
import { useSound } from '../../contexts/SoundContext';

interface TelephoneStroke {
  color: string;
  size: number;
  points: number[][];
}

interface TelephoneEntry {
  step: number;
  player_id: number;
  type: 'phrase' | 'drawing';
  text?: string;
  strokes?: TelephoneStroke[];
  auto?: boolean;
}

interface TelephoneState {
  phase: 'collecting' | 'finished';
  player_ids: number[];
  total_steps: number;
  step_index: number;
  current_player_id: number | null;
  current_type: 'phrase' | 'drawing';
  deadline_at: number | null;
  text_ms: number;
  draw_ms: number;
  finished: boolean;
  forfeited_by: number | null;
  is_current_actor: boolean;
  previous_entry: TelephoneEntry | null;
  entries: TelephoneEntry[];
  palette: string[];
  brush_sizes: number[];
  max_strokes: number;
  max_text_length: number;
}

function paintStroke(ctx: CanvasRenderingContext2D, stroke: TelephoneStroke): void {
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
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
}

function StrokesView({ strokes, label }: { strokes: TelephoneStroke[]; label: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1000, 1000);
    for (const stroke of strokes) paintStroke(ctx, stroke);
    ctx.restore();
  }, [strokes]);
  return (
    <canvas
      ref={ref}
      width={1000}
      height={1000}
      role="img"
      aria-label={label}
      className="block aspect-square w-full rounded-[20px] border-2 border-ink/[0.07] bg-white"
    />
  );
}

export function TelephoneGame(props: GameComponentProps) {
  const state = props.snapshot.session?.state as TelephoneState | undefined;
  if (!state) return null;
  return (
    <TelephoneBoard
      snapshot={props.snapshot}
      state={state}
      clockOffset={props.clockOffset}
      onAction={props.onAction}
    />
  );
}

function TelephoneBoard({
  snapshot,
  state,
  clockOffset,
  onAction,
}: {
  snapshot: GameComponentProps['snapshot'];
  state: TelephoneState;
  clockOffset: number;
  onAction: GameComponentProps['onAction'];
}) {
  const finished = state.finished || state.phase === 'finished';
  if (finished) {
    return <TelephoneReveal snapshot={snapshot} state={state} />;
  }
  return <TelephoneStep key={`${state.step_index}-${state.current_type}`} snapshot={snapshot} state={state} clockOffset={clockOffset} onAction={onAction} />;
}

function StepProgress({ state }: { state: TelephoneState }) {
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`Paso ${state.step_index + 1} de ${state.total_steps}`}>
      {Array.from({ length: state.total_steps }, (_, index) => {
        const isDone = index < state.step_index;
        const isCurrent = index === state.step_index;
        const type = index % 2 === 0 ? 'phrase' : 'drawing';
        return (
          <span
            key={index}
            className={clsx(
              'grid size-7 place-items-center rounded-full text-xs font-bold transition-colors',
              isDone
                ? 'bg-mint-soft text-mint-dark'
                : isCurrent
                  ? 'scale-110 bg-rose text-white shadow-sm'
                  : 'bg-ink/[0.06] text-muted/60',
            )}
            title={`Paso ${index + 1}: ${type === 'phrase' ? 'frase' : 'dibujo'}`}
          >
            {isDone ? '✓' : type === 'phrase' ? '✍️' : '🎨'}
          </span>
        );
      })}
    </div>
  );
}

function TelephoneStep({
  snapshot,
  state,
  clockOffset,
  onAction,
}: {
  snapshot: GameComponentProps['snapshot'];
  state: TelephoneState;
  clockOffset: number;
  onAction: GameComponentProps['onAction'];
}) {
  const { play } = useSound();
  const actor = displayPlayer(snapshot, state.current_player_id);
  const isActor = state.is_current_actor;
  const { remainingMs, seconds } = useCountdown(state.deadline_at, clockOffset);
  const totalMs = Math.max(1, state.current_type === 'phrase' ? state.text_ms : state.draw_ms);
  const progress = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
  const urgent = seconds <= 10;

  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [color, setColor] = useState(state.palette[0] ?? '#2B2440');
  const [brushSize, setBrushSize] = useState(state.brush_sizes[1] ?? state.brush_sizes[0] ?? 16);
  const [strokes, setStrokes] = useState<TelephoneStroke[]>([]);
  const strokesRef = useRef<TelephoneStroke[]>([]);
  const draftRef = useRef<number[][]>([]);
  const drawingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorRef = useRef(color);
  const sizeRef = useRef(brushSize);
  strokesRef.current = strokes;
  colorRef.current = color;
  sizeRef.current = brushSize;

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
    if (drawingRef.current && draftRef.current.length > 0) {
      paintStroke(ctx, { color: colorRef.current, size: sizeRef.current, points: draftRef.current });
    }
    ctx.restore();
  }, []);

  useEffect(() => {
    redraw();
  }, [strokes, redraw]);

  useEffect(() => {
    if (state.palette.includes(colorRef.current) || state.palette.length === 0) return;
    setColor(state.palette[0]);
  }, [state.palette]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1000, Math.round(((event.clientX - rect.left) / rect.width) * 1000))),
      Math.max(0, Math.min(1000, Math.round(((event.clientY - rect.top) / rect.height) * 1000))),
    ];
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isActor || state.current_type !== 'drawing' || pending) return;
    if (strokesRef.current.length >= state.max_strokes) return;
    event.preventDefault();
    const canvas = event.currentTarget;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // ignorar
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
    if (!drawingRef.current || !isActor || state.current_type !== 'drawing') return;
    event.preventDefault();
    const points = draftRef.current;
    if (points.length >= 120) return;
    const [x, y] = pointFromEvent(event);
    const last = points[points.length - 1];
    if (last && Math.abs(last[0] - x) + Math.abs(last[1] - y) < 5) return;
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
    if (!isActor || state.current_type !== 'drawing' || points.length === 0) {
      redraw();
      return;
    }
    if (strokesRef.current.length >= state.max_strokes) {
      redraw();
      return;
    }
    const next = [...strokesRef.current, { color: colorRef.current, size: sizeRef.current, points }];
    strokesRef.current = next;
    setStrokes(next);
    play('click');
  };

  const undo = () => {
    const next = strokesRef.current.slice(0, -1);
    strokesRef.current = next;
    setStrokes(next);
  };

  const clearCanvas = () => {
    strokesRef.current = [];
    setStrokes([]);
  };

  const submitPhrase = async (event: FormEvent) => {
    event.preventDefault();
    if (!isActor || state.current_type !== 'phrase' || pending) return;
    const clean = text.trim();
    if (clean.length < 3) return;
    setPending(true);
    const result = await onAction('submit_phrase', { text: clean });
    setPending(false);
    if (result) {
      setText('');
      play('click');
    }
  };

  const submitDrawing = async () => {
    if (!isActor || state.current_type !== 'drawing' || pending) return;
    if (strokes.length === 0) return;
    setPending(true);
    const result = await onAction('submit_drawing', { strokes });
    setPending(false);
    if (result) {
      play('click');
    }
  };

  const previous = state.previous_entry;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="rounded-[28px] border border-ink/[0.06] bg-white/90 p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pill bg-rose-soft text-rose-dark">
            <Phone className="size-3.5" aria-hidden />
            Paso {state.step_index + 1} de {state.total_steps} · {state.current_type === 'phrase' ? 'Frase' : 'Dibujo'}
          </span>
          <span
            className={clsx(
              'pill gap-1.5 tabular-nums',
              urgent ? 'animate-pulse bg-coral-soft text-coral-dark' : 'bg-sky-soft text-sky-dark',
            )}
          >
            <Timer className="size-3.5" aria-hidden />
            {seconds} s
          </span>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
          <div
            className={clsx('h-full rounded-full transition-[width] duration-200 ease-linear', urgent ? 'bg-coral' : 'bg-rose')}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-3">
          <StepProgress state={state} />
        </div>

        {!isActor ? (
          <div className="mt-5 py-5 text-center">
            <span className="animate-soft-bounce mx-auto grid size-16 place-items-center rounded-full bg-rose-soft text-rose-dark">
              {state.current_type === 'phrase' ? <MessageCircle className="size-7" aria-hidden /> : <Pencil className="size-7" aria-hidden />}
            </span>
            <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-ink">
              {actor.nickname} está {state.current_type === 'phrase' ? 'escribiendo una frase' : 'dibujando'}…
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm font-semibold leading-relaxed text-muted">
              La cadena es secreta: cada persona solo ve el paso anterior cuando le toca. ¡Al final se revela todo!
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-bold text-muted">
              <Avatar avatar={actor.avatar} size="xs" />
              {actor.nickname}
            </div>
          </div>
        ) : state.current_type === 'phrase' ? (
          <div className="mt-4">
            {previous?.type === 'drawing' ? (
              <div className="mx-auto max-w-[300px]">
                <p className="mb-2 text-center text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">
                  Dibujo anterior · ¿qué crees que es?
                </p>
                {(previous.strokes?.length ?? 0) > 0 ? (
                  <StrokesView strokes={previous.strokes ?? []} label="Dibujo del paso anterior" />
                ) : (
                  <div className="grid aspect-square place-items-center rounded-[20px] border-2 border-dashed border-ink/15 bg-cream/60 p-6 text-center">
                    <div>
                      <p className="text-3xl" aria-hidden>🫥</p>
                      <p className="mt-2 font-display text-lg font-bold text-ink">No se alcanzó a dibujar</p>
                      <p className="mt-1 text-xs font-semibold text-muted">Escribe una frase que describa lo que falta.</p>
                    </div>
                  </div>
                )}
              </div>
            ) : previous?.type === 'phrase' ? (
              <div className="rounded-[22px] bg-cream/70 p-4 text-center">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Frase anterior</p>
                <p className="mt-1 font-display text-xl font-bold text-ink">«{previous.text}»</p>
              </div>
            ) : (
              <div className="text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-soft text-rose-dark">
                  <MessageCircle className="size-6" aria-hidden />
                </span>
                <h2 className="mt-2 font-display text-2xl font-bold text-ink">Empieza la cadena</h2>
                <p className="mt-1 text-sm font-semibold text-muted">Escribe una frase divertida y fácil de dibujar.</p>
              </div>
            )}

            <form onSubmit={submitPhrase} className="mx-auto mt-4 max-w-[420px]" noValidate>
              <label htmlFor="telephone-phrase" className="mb-1.5 block text-center text-sm font-extrabold text-ink">
                {state.step_index === 0 ? 'Tu frase inicial' : 'Escribe lo que crees que se dibujó'}
              </label>
              <div className="flex gap-2">
                <input
                  id="telephone-phrase"
                  type="text"
                  value={text}
                  onChange={(event) => setText(event.target.value.slice(0, state.max_text_length))}
                  maxLength={state.max_text_length}
                  minLength={3}
                  disabled={pending}
                  placeholder="Escribe una frase de 3 a 100 caracteres…"
                  autoComplete="off"
                  className="input-field min-w-0 flex-1 py-2.5 text-base"
                />
                <button
                  type="submit"
                  disabled={pending || text.trim().length < 3}
                  className="btn btn-primary btn-md shrink-0"
                >
                  {pending ? <Spinner className="size-4" /> : <Send className="size-4" aria-hidden />}
                  Enviar
                </button>
              </div>
              <p className="mt-2 text-center text-[11px] font-semibold text-muted">
                {text.trim().length}/100 · La frase se pasará a la siguiente persona para que la dibuje.
              </p>
            </form>
          </div>
        ) : (
          <div className="mt-4">
            {previous?.type === 'phrase' && (
              <div className="mx-auto mb-3 max-w-[420px] rounded-[22px] bg-rose-soft/55 px-4 py-3 text-center">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-rose-dark">Frase que debes dibujar</p>
                <p className="mt-1 font-display text-xl font-bold leading-tight text-ink">«{previous.text}»</p>
                {previous.auto && <p className="mt-1 text-[11px] font-semibold text-muted">Se completó automáticamente por tiempo agotado.</p>}
              </div>
            )}
            <div className="mx-auto w-full max-w-[360px]">
              <div className="overflow-hidden rounded-[22px] border-2 border-ink/[0.07] bg-white shadow-[inset_0_2px_8px_rgba(43,36,64,0.08)]">
                <canvas
                  ref={canvasRef}
                  width={1000}
                  height={1000}
                  className="block aspect-square w-full touch-none select-none bg-white cursor-crosshair"
                  aria-label="Lienzo para dibujar el teléfono descompuesto"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishDrawing}
                  onPointerCancel={finishDrawing}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2">
                <div className="flex flex-wrap items-center justify-center gap-1" role="group" aria-label="Colores">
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
                        className={clsx(
                          'grid size-7 place-items-center rounded-full border-2 text-[9px] font-extrabold transition-all sm:size-8',
                          active ? 'scale-110 border-ink shadow-[0_0_0_3px_rgba(255,201,60,0.8)]' : 'border-ink/10 hover:scale-105',
                          isEraser ? 'bg-white text-ink/60' : 'text-transparent',
                        )}
                        style={isEraser ? undefined : { backgroundColor: swatch }}
                      >
                        {isEraser ? <Eraser className="size-3.5" aria-hidden /> : '•'}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5" role="group" aria-label="Grosor del pincel">
                  {state.brush_sizes.map((size, index) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setBrushSize(size)}
                      aria-label={`Pincel ${['Fino', 'Medio', 'Grueso'][index] ?? size}`}
                      aria-pressed={brushSize === size}
                      className={clsx(
                        'grid size-7 place-items-center rounded-full border-2 transition-all sm:size-8',
                        brushSize === size ? 'border-ink bg-sun-soft' : 'border-ink/10 bg-white hover:border-ink/25',
                      )}
                    >
                      <span className="rounded-full bg-ink" style={{ width: 5 + index * 4, height: 5 + index * 4 }} aria-hidden />
                    </button>
                  ))}
                </div>
                <button type="button" onClick={undo} disabled={strokes.length === 0 || pending} className="btn btn-white btn-sm">
                  <RotateCcw className="size-4" aria-hidden />
                  Deshacer
                </button>
                <button type="button" onClick={clearCanvas} disabled={strokes.length === 0 || pending} className="btn btn-white btn-sm">
                  Limpiar
                </button>
              </div>
              <button
                type="button"
                onClick={() => void submitDrawing()}
                disabled={pending || strokes.length === 0}
                className="btn btn-primary btn-lg mt-3 w-full"
              >
                {pending ? <Spinner className="size-5" /> : <Send className="size-5" aria-hidden />}
                Enviar dibujo
              </button>
              <p className="mt-2 text-center text-[11px] font-semibold text-muted">
                {strokes.length}/{state.max_strokes} trazos · Dibuja algo sencillo, sin letras ni números.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TelephoneReveal({ snapshot, state }: { snapshot: GameComponentProps['snapshot']; state: TelephoneState }) {
  const entries = state.entries ?? [];
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="rounded-[28px] border border-ink/[0.06] bg-white/90 p-4 shadow-card sm:p-6">
        <div className="text-center">
          <span className="pill bg-rose-soft text-rose-dark">
            <Phone className="size-3.5" aria-hidden />
            Cadena terminada
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold leading-tight text-ink sm:text-3xl">
            ¡Así se transformó el mensaje! 🎉
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-sm font-semibold leading-relaxed text-muted">
            Empezó como una frase, siguió como dibujos y terminó convertido en otra cosa. Cada paso cuenta.
          </p>
        </div>

        <ol className="mt-5 space-y-3">
          {entries.map((entry, index) => {
            const author = displayPlayer(snapshot, entry.player_id);
            const isLast = index === entries.length - 1;
            return (
              <li
                key={`${entry.step}-${index}`}
                className={clsx(
                  'rounded-[24px] border-2 p-3.5 sm:p-4',
                  isLast ? 'border-rose/50 bg-rose-soft/35' : 'border-ink/[0.06] bg-cream/45',
                )}
              >
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-display text-sm font-bold text-rose-dark shadow-sm">
                    {entry.step + 1}
                  </span>
                  <Avatar avatar={author.avatar} size="xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-ink">{author.nickname}</p>
                    <p className="text-[11px] font-bold text-muted">
                      {entry.type === 'phrase' ? 'Escribió una frase' : 'Hizo un dibujo'}
                      {entry.auto ? ' · por tiempo agotado' : ''}
                      {isLast ? ' · resultado final' : ''}
                    </p>
                  </div>
                  <span className="pill bg-white text-[10px] text-muted">
                    {entry.type === 'phrase' ? '✍️ Frase' : '🎨 Dibujo'}
                  </span>
                </div>
                <div className="mt-3">
                  {entry.type === 'phrase' ? (
                    <p className="rounded-[20px] bg-white px-4 py-3 text-center font-display text-xl font-bold leading-snug text-ink">
                      «{entry.text}»
                    </p>
                  ) : (entry.strokes?.length ?? 0) > 0 ? (
                    <div className="mx-auto max-w-[280px]">
                      <StrokesView strokes={entry.strokes ?? []} label={`Dibujo del paso ${entry.step + 1}`} />
                    </div>
                  ) : (
                    <div className="mx-auto grid aspect-[4/3] max-w-[280px] place-items-center rounded-[20px] border-2 border-dashed border-ink/15 bg-white/70 p-4 text-center">
                      <div>
                        <p className="text-2xl" aria-hidden>🫥</p>
                        <p className="mt-1 font-display text-lg font-bold text-ink">No se entendió el dibujo</p>
                        <p className="text-xs font-semibold text-muted">Se acabó el tiempo antes de dibujar.</p>
                      </div>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
