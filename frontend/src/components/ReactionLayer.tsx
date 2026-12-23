import type { Reaction } from '../types';
import { Avatar } from './Avatar';

export interface FloatingReaction {
  key: string;
  reaction: Reaction;
  left: number;
}

export function ReactionLayer({ items }: { items: FloatingReaction[] }) {
  const emojis = items.filter((item) => item.reaction.kind === 'emoji');
  const quick = items.filter((item) => item.reaction.kind === 'quick');

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-[55] overflow-hidden" aria-hidden>
        {emojis.map((item) => (
          <span
            key={item.key}
            className="animate-reaction-emoji absolute bottom-[16%] text-5xl drop-shadow-[0_8px_12px_rgba(43,36,64,0.25)] sm:text-6xl"
            style={{ left: `${item.left}%` }}
          >
            {item.reaction.content}
          </span>
        ))}
      </div>
      <div
        className="pointer-events-none fixed inset-x-0 top-[78px] z-[60] flex flex-col items-center gap-1.5 px-4 sm:top-[86px]"
        aria-hidden
      >
        {quick.map((item) => (
          <div
            key={item.key}
            className="animate-quick-bubble flex max-w-[92vw] items-center gap-2 rounded-2xl border-2 border-ink/[0.06] bg-white px-3 py-2 shadow-[0_14px_30px_-14px_rgba(43,36,64,0.4)]"
          >
            <Avatar avatar={item.reaction.avatar} size="xs" />
            <span className="whitespace-nowrap text-xs font-extrabold text-muted sm:text-sm">
              {item.reaction.nickname}
            </span>
            <span className="whitespace-nowrap font-display text-base font-bold text-ink sm:text-lg">
              {item.reaction.content}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
