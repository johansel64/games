import type { ReactNode } from 'react';
import clsx from 'clsx';

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={clsx(
        'inline-grid min-w-5 place-items-center rounded-md border border-ink/10 bg-white px-1.5 py-0.5 font-sans text-[10px] font-extrabold leading-none text-muted shadow-[0_1px_0_0_rgba(43,36,64,0.08)]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
