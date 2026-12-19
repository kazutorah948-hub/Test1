import { useState, type FormEvent } from 'react';
import { PLAYER_ROLES } from '../types';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';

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
            className="text-xs font-medium text-[#9AA0AA] block"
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
            className="w-full min-h-[46px] px-3.5 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] placeholder:text-[#6C727D] outline-none"
          />
          {error && <p className="text-xs text-[#FF4D4F]">{error}</p>}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-role"
            className="text-xs font-medium text-[#9AA0AA] block"
          >
            Роль в команде
          </label>
          <select
            id="profile-role"
            value={role}
            onFocus={scrollFieldIntoView}
            onChange={(e) => setRole(e.target.value)}
            className="w-full min-h-[46px] px-3 bg-[#181A1E] sm:bg-[#111214] border border-[#292D34] focus:border-[#B4FF39] rounded-[4px] text-sm text-[#F5F6F7] outline-none"
          >
            {PLAYER_ROLES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-[#6C727D]">
          Ник и роль сохраняются локально и сразу подставляются в состав и ответы на матчи.
        </p>

        <div className="pt-3 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-[4px] border border-[#343942] bg-[#1F2228] text-sm font-semibold text-[#F5F6F7] hover:bg-[#292D34] transition-colors cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[48px] rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-sm font-semibold text-[#111214] transition-colors cursor-pointer"
          >
            Сохранить
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
