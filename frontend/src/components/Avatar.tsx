import clsx from 'clsx';
import { avatarInfo } from '../lib/avatars';

const SIZES = {
  xs: 'size-8 text-lg',
  sm: 'size-10 text-xl',
  md: 'size-12 text-2xl',
  lg: 'size-16 text-[34px]',
  xl: 'size-24 text-5xl',
} as const;

interface AvatarProps {
  avatar: string;
  size?: keyof typeof SIZES;
  online?: boolean;
  className?: string;
}

export function Avatar({ avatar, size = 'md', online, className }: AvatarProps) {
  const info = avatarInfo(avatar);
  return (
    <span
      role="img"
      aria-label={`Avatar de ${info.label}`}
      className={clsx(
        'relative inline-grid shrink-0 place-items-center rounded-full ring-2 ring-white/20',
        info.bg,
        SIZES[size],
        className,
      )}
    >
      <span aria-hidden>{info.emoji}</span>
      {online !== undefined && (
        <span
          className={clsx(
            'absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-surface',
            online ? 'bg-mint' : 'bg-[#64708c]',
          )}
          title={online ? 'En línea' : 'Desconectado'}
        />
      )}
    </span>
  );
}
