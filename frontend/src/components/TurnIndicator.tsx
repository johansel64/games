import clsx from 'clsx';
import type { ReactNode } from 'react';

type Tone = 'coral' | 'mint' | 'sky' | 'grape' | 'sun';

const TONES: Record<Tone, string> = {
  coral: 'border-coral/25 bg-coral-soft text-[#A93027]',
  mint: 'border-mint/30 bg-mint-soft text-[#0E7562]',
  sky: 'border-sky/35 bg-sky-soft text-[#0F6E8E]',
  grape: 'border-grape/25 bg-grape-soft text-[#5730B5]',
  sun: 'border-sun/50 bg-sun-soft text-[#8A5C00]',
};

interface TurnIndicatorProps {
  active: boolean;
  text: string;
  tone?: Tone;
  icon?: ReactNode;
  className?: string;
}

export function TurnIndicator({ active, text, tone = 'coral', icon, className }: TurnIndicatorProps) {
  return (
    <div
      className={clsx(
        'flex min-h-[52px] items-center justify-center gap-2 rounded-[20px] border-2 px-4 py-3 text-center text-[15px] font-extrabold leading-snug transition-colors sm:text-base',
        active ? TONES[tone] : 'border-ink/[0.06] bg-white/75 text-muted',
        className,
      )}
      role="status"
      aria-live="polite"
    >
      {icon}
      <span>{text}</span>
    </div>
  );
}
