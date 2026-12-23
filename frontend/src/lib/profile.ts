import type { AvatarKey } from '../types';
import { AVATAR_KEYS, isAvatarKey } from './avatars';

const PROFILE_KEY = 'gamehub.profile';

export interface LocalProfile {
  nickname: string;
  avatar: AvatarKey;
}

function randomAvatar(): AvatarKey {
  return AVATAR_KEYS[Math.floor(Math.random() * AVATAR_KEYS.length)] ?? 'zorro';
}

export function defaultProfile(): LocalProfile {
  return { nickname: '', avatar: randomAvatar() };
}

export function loadProfile(): LocalProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return defaultProfile();
    const data = JSON.parse(raw) as Partial<LocalProfile>;
    return {
      nickname: typeof data.nickname === 'string' ? data.nickname.slice(0, 16) : '',
      avatar: isAvatarKey(data.avatar) ? data.avatar : randomAvatar(),
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile: LocalProfile): void {
  try {
    window.localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ nickname: profile.nickname.trim().slice(0, 16), avatar: profile.avatar }),
    );
  } catch {
    // Sin persistencia si el navegador la bloquea.
  }
}
