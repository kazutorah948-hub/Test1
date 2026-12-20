import { useState, type FormEvent } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import type { TeamMember } from '../types';
import {
  extractSteamId64Input,
  getLeetifyProfileUrl,
  isValidSteamId64Client,
} from '../lib/leetifyFormat';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { Button } from './ui';

interface SteamIdModalProps {
  member: TeamMember;
  onSave: (memberId: string, steamId64: string | null) => Promise<void>;
  onClose: () => void;
}

export function SteamIdModal({ member, onSave, onClose }: SteamIdModalProps) {
  const [value, setValue] = useState(member.steamId64 ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const extracted = extractSteamId64Input(value);
    if (!extracted) {
      setSaving(true);
      try {
        await onSave(member.id, null);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось отвязать SteamID64');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!isValidSteamId64Client(extracted)) {
      setError('Введите корректный SteamID64 (17 цифр, например 76561198000000000) или ссылку на Steam-профиль.');
      return;
    }

    setSaving(true);
    try {
      await onSave(member.id, extracted);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить SteamID64');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlink = async () => {
    setError('');
    setSaving(true);
    try {
      await onSave(member.id, null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отвязать SteamID64');
    } finally {
      setSaving(false);
    }
  };

  const previewValid = isValidSteamId64Client(extractSteamId64Input(value));

  return (
    <ModalSheet
      title={`SteamID64 — ${member.nick}`}
      titleId="steamid-modal-title"
      maxWidthClass="sm:max-w-md"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-[#A6B0BF] leading-relaxed">
          Укажите SteamID64 игрока (17 цифр) или вставьте ссылку вида{' '}
          <span className="font-mono-tabular text-[#F4F6F9]">
            steamcommunity.com/profiles/7656...
          </span>
          . Данные загружаются из Leetify Public CS API только для публичных профилей.
        </p>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 text-xs text-[#FCA5A5]">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="steamid-input" className="text-xs font-medium text-[#A6B0BF] block">
            SteamID64
          </label>
          <input
            id="steamid-input"
            type="text"
            inputMode="text"
            value={value}
            onFocus={scrollFieldIntoView}
            onChange={(e) => {
              setValue(e.target.value);
              setError('');
            }}
            placeholder="76561198000000000"
            className="w-full min-h-[46px] px-3.5 bg-[#171A21] border border-white/10 focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-[#F4F6F9] placeholder:text-[#6B7482] outline-none"
          />
          {previewValid && (
            <a
              href={getLeetifyProfileUrl(extractSteamId64Input(value))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] brand-text hover:underline pt-1"
            >
              <ExternalLink className="w-3 h-3" />
              Открыть профиль на Leetify
            </a>
          )}
        </div>

        <div className="pt-2 flex flex-wrap gap-2.5">
          {member.steamId64 && (
            <Button
              variant="danger"
              size="lg"
              disabled={saving}
              onClick={handleUnlink}
              className="px-3.5"
              title="Отвязать SteamID64"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          <Button
            variant="secondary"
            size="lg"
            disabled={saving}
            onClick={onClose}
            className="flex-1"
          >
            Отмена
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={saving} className="flex-1">
            {saving ? 'Сохранение...' : 'Сохранить'}
          </Button>
        </div>
      </form>
    </ModalSheet>
  );
}
