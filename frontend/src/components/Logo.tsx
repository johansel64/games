import { Gamepad2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';

interface LogoProps {
  className?: string;
  /** Si es false se muestra solo la marca, sin enlace. */
  linked?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function Logo({ className, linked = true, size = 'md' }: LogoProps) {
  const iconSize =
    size === 'lg'
      ? 'size-12 rounded-[18px]'
      : size === 'sm'
        ? 'size-9 rounded-[13px]'
        : 'size-10 sm:size-11 rounded-2xl';
  const textSize = size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-xl' : 'text-2xl sm:text-[26px]';
  const content = (
    <>
      <span
        className={clsx(
          'relative grid shrink-0 -rotate-3 place-items-center bg-gradient-to-br from-grape via-[#7c3aed] to-[#4f46e5] text-white shadow-[0_4px_0_0_#3b1c8f] transition-transform duration-300 group-hover:rotate-3',
          iconSize,
        )}
      >
        <Gamepad2 className={clsx(size === 'lg' ? 'size-7' : 'size-6')} strokeWidth={2.4} aria-hidden />
        <span className="absolute -right-1 -top-1 size-3.5 rounded-full border-2 border-cream bg-sky" aria-hidden />
      </span>
      <span className={clsx('font-display font-bold leading-none tracking-tight text-ink', textSize)}>
        Game<span className="text-grape-dark">Hub</span>
      </span>
    </>
  );

  if (!linked) {
    return <span className={clsx('inline-flex items-center gap-2.5', className)}>{content}</span>;
  }
  return (
    <Link
      to="/"
      aria-label="Game Hub, volver al inicio"
      className={clsx('group inline-flex items-center gap-2.5 rounded-2xl', className)}
    >
      {content}
    </Link>
  );
}
