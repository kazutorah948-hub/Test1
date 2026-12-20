import { useState, type FormEvent } from 'react';
import { PLAYER_ROLES } from '../types';
import { usePreferences } from '../contexts/PreferencesContext';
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
  const { t } = usePreferences();
  const [nick, setNick] = useState(currentNick);
  const [role, setRole] = useState(currentRole);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nick.trim();
    if (!cleaned) {
      setError(t('profile.nicknamePlaceholder'));
      return;
    }
    if (cleaned.length > 24) {
      setError('Max 24');
      return;
    }
    onSave(cleaned, role);
    setError('');
    onClose();
  };

  return (
    <ModalSheet
      title={t('profile.title')}
      titleId="profile-modal-title"
      maxWidthClass="sm:max-w-sm"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="profile-nick"
            className="text-xs font-medium text-ink-muted block"
          >
            {t('profile.nickname')}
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
            placeholder={t('profile.nicknamePlaceholder')}
            maxLength={24}
            className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink placeholder:text-ink-subtle outline-none transition-colors"
          />
          {error && <p className="text-xs text-red-600 dark:text-[#FCA5A5]">{error}</p>}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-role"
            className="text-xs font-medium text-ink-muted block"
          >
            {t('profile.gameRole')}
          </label>
          <select
            id="profile-role"
            value={role}
            onFocus={scrollFieldIntoView}
            onChange={(e) => setRole(e.target.value)}
            className="w-full min-h-[46px] px-3 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm text-ink outline-none transition-colors"
          >
            {PLAYER_ROLES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-ink-subtle leading-relaxed">
          {t('profile.subtitle')}
        </p>

        <div className="pt-2 flex gap-2.5">
          <Button variant="secondary" size="lg" onClick={onClose} className="flex-1">
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="lg" className="flex-1">
            {t('common.save')}
          </Button>
        </div>
      </form>
    </ModalSheet>
  );
}
