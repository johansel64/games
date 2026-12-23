import { useEffect, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { AlertCircle, Check, Plus, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { Spinner } from './Spinner';

export interface QuestionPayload {
  prompt: string;
  options: string[];
  correct_index: number;
}

interface QuestionModalProps {
  open: boolean;
  onClose: () => void;
  /** Devuelve null si todo salió bien o un mensaje de error para mostrar. */
  onSubmit: (payload: QuestionPayload) => Promise<string | null>;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export function QuestionModal({ open, onClose, onSubmit }: QuestionModalProps) {
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState<string[]>(['', '', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPrompt('');
    setOptions(['', '', '']);
    setCorrectIndex(0);
    setError(null);
    setSubmitting(false);
  }, [open]);

  const close = () => {
    if (!submitting) onClose();
  };

  const updateOption = (index: number, value: string) => {
    setOptions((current) => current.map((option, i) => (i === index ? value.slice(0, 60) : option)));
    if (error) setError(null);
  };

  const addOption = () => {
    if (options.length >= 4) return;
    setOptions((current) => [...current, '']);
  };

  const removeOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions((current) => current.filter((_, i) => i !== index));
    setCorrectIndex((current) => {
      if (current === index) return 0;
      if (current > index) return current - 1;
      return current;
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const cleanPrompt = prompt.trim().replace(/\s+/g, ' ');
    const cleanOptions = options.map((option) => option.trim().replace(/\s+/g, ' '));
    if (cleanPrompt.length < 5) {
      setError('Escribe una pregunta de al menos 5 caracteres.');
      return;
    }
    if (cleanOptions.some((option) => option.length === 0)) {
      setError('Completa todas las opciones de respuesta.');
      return;
    }
    if (new Set(cleanOptions.map((option) => option.toLowerCase())).size !== cleanOptions.length) {
      setError('Las opciones de respuesta deben ser distintas.');
      return;
    }
    if (correctIndex < 0 || correctIndex >= cleanOptions.length) {
      setError('Marca cuál es la respuesta correcta.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const message = await onSubmit({ prompt: cleanPrompt, options: cleanOptions, correct_index: correctIndex });
    setSubmitting(false);
    if (message) {
      setError(message);
    } else {
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      locked={submitting}
      maxWidth="max-w-xl"
      title="Agregar una pregunta"
      subtitle="Se usará en esta partida y también en las revanchas de la sala. Toca una letra para marcar la respuesta correcta."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="question-prompt" className="label">
            Pregunta
          </label>
          <textarea
            id="question-prompt"
            data-autofocus
            value={prompt}
            onChange={(event) => {
              setPrompt(event.target.value.slice(0, 160));
              if (error) setError(null);
            }}
            rows={2}
            maxLength={160}
            disabled={submitting}
            placeholder="Ej. ¿Cuál es el nombre de nuestra mascota?"
            className="input-field resize-none leading-snug"
          />
          <p className="mt-1 text-right text-[11px] font-bold text-muted">{prompt.length}/160</p>
        </div>

        <div>
          <span className="label">Opciones de respuesta</span>
          <div className="space-y-2.5">
            {options.map((option, index) => {
              const isCorrect = correctIndex === index;
              return (
                <div key={index} className="flex items-center gap-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isCorrect}
                    aria-label={`Marcar opción ${LETTERS[index]} como correcta`}
                    title={isCorrect ? 'Respuesta correcta' : 'Marcar como correcta'}
                    onClick={() => {
                      setCorrectIndex(index);
                      if (error) setError(null);
                    }}
                    disabled={submitting}
                    className={clsx(
                      'grid size-11 shrink-0 place-items-center rounded-2xl border-2 font-display text-base font-bold transition-all',
                      isCorrect
                        ? 'border-mint bg-mint text-white shadow-[0_3px_0_0_var(--color-mint-dark)]'
                        : 'border-ink/10 bg-white text-muted hover:-translate-y-0.5 hover:border-mint/50 hover:text-mint-dark',
                    )}
                  >
                    {isCorrect ? <Check className="size-5" strokeWidth={3.2} aria-hidden /> : LETTERS[index]}
                  </button>
                  <input
                    type="text"
                    value={option}
                    onChange={(event) => updateOption(index, event.target.value)}
                    maxLength={60}
                    disabled={submitting}
                    placeholder={`Opción ${LETTERS[index]}`}
                    aria-label={`Opción ${LETTERS[index]}`}
                    className="input-field py-2.5"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeOption(index)}
                      disabled={submitting}
                      aria-label={`Quitar opción ${LETTERS[index]}`}
                      className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-coral-soft hover:text-coral-dark"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={addOption}
              disabled={options.length >= 4 || submitting}
              className="btn btn-ghost btn-sm text-mint-dark"
            >
              <Plus className="size-4" strokeWidth={3} aria-hidden />
              Agregar opción
            </button>
            <p className="text-[11px] font-bold text-muted">Entre 2 y 4 opciones. La marcada en verde es la correcta.</p>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="animate-shake flex items-start gap-2 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-bold leading-snug text-coral-dark"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row">
          <button type="button" onClick={close} disabled={submitting} className="btn btn-white btn-lg sm:flex-1">
            Cancelar
          </button>
          <button type="submit" disabled={submitting} className="btn btn-primary btn-lg sm:flex-[1.4]">
            {submitting ? <Spinner className="size-5" /> : <Plus className="size-5" strokeWidth={2.8} aria-hidden />}
            {submitting ? 'Agregando…' : 'Agregar pregunta'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
