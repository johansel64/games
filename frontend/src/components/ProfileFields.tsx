import { useId } from 'react';
import { AvatarPicker } from './AvatarPicker';
import type { AvatarKey } from '../types';

interface ProfileFieldsProps {
  nickname: string;
  onNicknameChange: (value: string) => void;
  avatar: AvatarKey;
  onAvatarChange: (avatar: AvatarKey) => void;
  disabled?: boolean;
}

export function ProfileFields({
  nickname,
  onNicknameChange,
  avatar,
  onAvatarChange,
  disabled = false,
}: ProfileFieldsProps) {
  const inputId = useId();
  return (
    <div className="space-y-5">
      <div>
        <label htmlFor={inputId} className="label">
          Tu apodo
        </label>
        <input
          id={inputId}
          data-autofocus
          type="text"
          value={nickname}
          onChange={(event) => onNicknameChange(event.target.value.slice(0, 16))}
          maxLength={16}
          placeholder="Ej. Mamá, Luis, Abuela…"
          autoComplete="nickname"
          autoCapitalize="words"
          spellCheck={false}
          disabled={disabled}
          className="input-field"
          aria-describedby={`${inputId}-help`}
        />
        <p id={`${inputId}-help`} className="mt-1.5 text-xs font-semibold text-muted">
          Así te verán en la sala. De 2 a 16 caracteres, sin registro.
        </p>
      </div>
      <div>
        <span className="label">Elige tu avatar</span>
        <AvatarPicker value={avatar} onChange={onAvatarChange} disabled={disabled} />
      </div>
    </div>
  );
}
