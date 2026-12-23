import type { AvatarKey } from '../types';

export interface AvatarStyle {
  emoji: string;
  label: string;
  bg: string;
  ring: string;
}

export const AVATARS: Record<AvatarKey, AvatarStyle> = {
  zorro: { emoji: '🦊', label: 'Zorro', bg: 'bg-[#FFE3D3]', ring: 'ring-[#FF9B7A]' },
  panda: { emoji: '🐼', label: 'Panda', bg: 'bg-[#ECEAF2]', ring: 'ring-[#A9A1C2]' },
  rana: { emoji: '🐸', label: 'Rana', bg: 'bg-[#DDF5E4]', ring: 'ring-[#6CCB8B]' },
  pulpo: { emoji: '🐙', label: 'Pulpo', bg: 'bg-[#F3E4FF]', ring: 'ring-[#B58AF0]' },
  leon: { emoji: '🦁', label: 'León', bg: 'bg-[#FFEFC2]', ring: 'ring-[#F2B93B]' },
  tigre: { emoji: '🐯', label: 'Tigre', bg: 'bg-[#FFE8CC]', ring: 'ring-[#F5A64A]' },
  koala: { emoji: '🐨', label: 'Koala', bg: 'bg-[#E5EDF7]', ring: 'ring-[#86A7D4]' },
  pinguino: { emoji: '🐧', label: 'Pingüino', bg: 'bg-[#DFF4FA]', ring: 'ring-[#67BCE0]' },
  unicornio: { emoji: '🦄', label: 'Unicornio', bg: 'bg-[#FFE4F2]', ring: 'ring-[#F58FC4]' },
  mono: { emoji: '🐵', label: 'Mono', bg: 'bg-[#F7E7D4]', ring: 'ring-[#D9A06C]' },
  perro: { emoji: '🐶', label: 'Perro', bg: 'bg-[#F1E8D9]', ring: 'ring-[#CDA979]' },
  gato: { emoji: '🐱', label: 'Gato', bg: 'bg-[#FFE9E2]', ring: 'ring-[#F4A58F]' },
};

export const AVATAR_KEYS = Object.keys(AVATARS) as AvatarKey[];

export function isAvatarKey(value: unknown): value is AvatarKey {
  return typeof value === 'string' && value in AVATARS;
}

export function avatarInfo(key: string): AvatarStyle {
  if (isAvatarKey(key)) return AVATARS[key];
  return AVATARS.zorro;
}
