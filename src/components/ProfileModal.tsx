import { useState, type FormEvent } from 'react';
import { PLAYER_ROLES } from '../types';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { Button } from './ui';

interface ProfileModalProps {
  isOpen: boolean;
  currentNick: string;
  currentRole: string;
  onSave: (nick: string, role: string) => void;
  onClose: () => void;
}

export function ProfileModal({
  isOpen,
  currentNick,
  currentRole,
  onSave,
  onClose,
}: ProfileModalProps) {
  const [nick, setNick] = useState(currentNick);
  const [role, setRole] = useState(currentRole);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nick.trim();
    if (!cleaned) {
      setError('Введите ваш никнейм');
      return;
    }
    if (cleaned.length > 24) {
      setError('Максимум 24 символа');
      return;
    }
    onSave(cleaned, role);
    setError('');
    onClose();
  };

  return (
    <ModalSheet
      title="Профиль игрока"
      titleId="profile-modal-title"
      maxWidthClass="sm:max-w-sm"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="profile-nick"
            className="text-xs font-medium text-[#A6B0BF] block"
          >
            Никнейм
          </label>
          <input
            id="profile-nick"
            type="text"
            value={nick}
            onFocus={scrollFieldIntoView}
            onChange={(e) => {
              setNick(e.target.value);
              if (error) setError('');
            }}
            placeholder="Ваш ник в CS2"
            maxLength={24}
            className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] placeholder:text-[#6B7482] outline-none transition-colors"
          />
          {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-role"
            className="text-xs font-medium text-[#A6B0BF] block"
          >
            Игровая роль
          </label>
          <select
            id="profile-role"
            value={role}
            onFocus={scrollFieldIntoView}
            onChange={(e) => setRole(e.target.value)}
            className="w-full min-h-[46px] px-3 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm text-[#F4F6F9] outline-none transition-colors"
          >
            {PLAYER_ROLES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-[#6B7482] leading-relaxed">
          Ник и роль синхронизируются с составом команды и вашими ответами на матчи.
        </p>

        <div className="pt-2 flex gap-2.5">
          <Button variant="secondary" size="lg" onClick={onClose} className="flex-1">
            Отмена
          </Button>
          <Button type="submit" variant="primary" size="lg" className="flex-1">
            Сохранить
          </Button>
        </div>
      </form>
    </ModalSheet>
  );
}
