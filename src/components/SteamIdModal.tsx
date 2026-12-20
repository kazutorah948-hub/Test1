import { useState, type FormEvent } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import type { TeamMember } from '../types';
import {
  extractSteamId64Input,
  getLeetifyProfileUrl,
  isValidSteamId64Client,
} from '../lib/leetifyFormat';
import { usePreferences } from '../contexts/PreferencesContext';
import { ModalSheet, scrollFieldIntoView } from './ModalSheet';
import { Button } from './ui';

interface SteamIdModalProps {
  member: TeamMember;
  onSave: (memberId: string, steamId64: string | null) => Promise<void>;
  onClose: () => void;
}

export function SteamIdModal({ member, onSave, onClose }: SteamIdModalProps) {
  const { t } = usePreferences();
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
        setError(err instanceof Error ? err.message : t('app.toast.saveError'));
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!isValidSteamId64Client(extracted)) {
      setError(t('steam.invalid'));
      return;
    }

    setSaving(true);
    try {
      await onSave(member.id, extracted);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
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
      setError(err instanceof Error ? err.message : t('app.toast.saveError'));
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
        <p className="text-xs text-ink-muted leading-relaxed">
          {t('steam.hint')}
        </p>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl border border-red-500/35 bg-red-500/10 text-xs text-red-600 dark:text-[#FCA5A5]">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="steamid-input" className="text-xs font-medium text-ink-muted block">
            {t('steam.label')}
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
            placeholder={t('steam.placeholder')}
            className="w-full min-h-[46px] px-3.5 bg-surface-elevated border border-line focus:border-[var(--brand-accent)] rounded-xl text-sm font-mono-tabular text-ink placeholder:text-ink-subtle outline-none"
          />
          {previewValid && (
            <a
              href={getLeetifyProfileUrl(extractSteamId64Input(value))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] brand-text hover:underline pt-1"
            >
              <ExternalLink className="w-3 h-3" />
              {t('leetify.openProfile')}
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
              title={t('steam.unlink')}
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
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={saving} className="flex-1">
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        </div>
      </form>
    </ModalSheet>
  );
}
