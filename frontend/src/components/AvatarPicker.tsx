import { Check } from 'lucide-react';
import { AVATARS, AVATAR_KEYS } from '../lib/avatars';
import type { AvatarKey } from '../types';

interface AvatarPickerProps {
  value: AvatarKey;
  onChange: (avatar: AvatarKey) => void;
  disabled?: boolean;
}

export function AvatarPicker({ value, onChange, disabled }: AvatarPickerProps) {
  return (
    <div role="radiogroup" aria-label="Elige tu avatar" className="grid grid-cols-6 gap-2 sm:gap-2.5">
      {AVATAR_KEYS.map((key) => {
        const info = AVATARS[key];
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={info.label}
            title={info.label}
            disabled={disabled}
            onClick={() => onChange(key)}
            className={`relative grid aspect-square place-items-center rounded-2xl text-2xl transition-all duration-200 disabled:cursor-not-allowed sm:text-[28px] ${info.bg} ${
              selected
                ? `scale-105 opacity-100 ring-[3px] ring-offset-2 ring-offset-surface ${info.ring}`
                : 'opacity-75 hover:-translate-y-0.5 hover:opacity-100'
            }`}
          >
            <span aria-hidden>{info.emoji}</span>
            {selected && (
              <span className="animate-pop-in absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border-2 border-white bg-ink text-white">
                <Check className="size-2.5" strokeWidth={3.5} aria-hidden />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
