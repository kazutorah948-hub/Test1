import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Settings,
  Check,
  Clock,
  X,
  ArrowRight,
  CalendarDays,
  Users,
  Clapperboard,
  Map,
  Shield,
  Activity as ActivityIcon,
} from 'lucide-react';
import {
  type ActivityType,
  type MatchItem,
  type RsvpStatus,
  type TeamDetail,
} from '../types';
import { formatRussianDate } from '../lib/storage';
import { TeamBanner } from './TeamBanner';
import { TeamLogo } from './TeamLogo';
import { AnimatedNumber, Button, PlayerAvatar, SurfaceCard } from './ui';

const HERO_ARENA_IMAGE = '/src/assets/images/hero_match_arena_1797697694626.jpg';

interface DashboardViewProps {
  team: TeamDetail;
  canManage: boolean;
  onSetRsvp: (matchId: string, playerId: string, status: RsvpStatus) => void;
  onOpenMatchDetails: (matchId: string) => void;
  onOpenAddMatch: () => void;
  onOpenSettings: () => void;
  onOpenMatches: () => void;
}

const RSVP_LABELS: Record<RsvpStatus, string> = {
  ready: 'Готов',
  late: 'Опоздаю',
  out: 'Не смогу',
  pending: 'Ожидается',
};

function parseMatchDateTime(match: MatchItem): number {
  const [y, m, d] = match.dateISO.split('-').map(Number);
  const [hh, mm] = (match.time || '20:00').split(':').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0).getTime();
}

function formatCountdown(targetMs: number, nowMs: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  started: boolean;
} {
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, started: false };
}

function formatRelativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'только что';
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} ч назад`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'вчера';
  if (days < 7) return `${days} дн назад`;
  return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function ActivityIconGlyph({ type }: { type: ActivityType }) {
  switch (type) {
    case 'match':
      return <CalendarDays className="w-3.5 h-3.5 brand-text" />;
    case 'roster':
      return <Users className="w-3.5 h-3.5 text-[#93C5FD]" />;
    case 'demo':
      return <Clapperboard className="w-3.5 h-3.5 text-[#FCD34D]" />;
    case 'map':
      return <Map className="w-3.5 h-3.5 text-[#6EE7B7]" />;
    case 'team':
      return <Shield className="w-3.5 h-3.5 brand-text" />;
    default:
      return <ActivityIcon className="w-3.5 h-3.5 text-[#A6B0BF]" />;
  }
}

export function DashboardView({
  team,
  canManage,
  onSetRsvp,
  onOpenMatchDetails,
  onOpenAddMatch,
  onOpenSettings,
  onOpenMatches,
}: DashboardViewProps) {
  const [heroFailed, setHeroFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const mainRoster = useMemo(
    () => team.members.filter((m) => m.squad === 'main'),
    [team.members]
  );

  const upcomingMatches = useMemo(() => {
    return team.matches
      .filter((m) => (m.status ?? 'upcoming') !== 'completed')
      .sort((a, b) => parseMatchDateTime(a) - parseMatchDateTime(b));
  }, [team.matches]);

  const completedMatches = useMemo(() => {
    return team.matches
      .filter((m) => m.status === 'completed')
      .sort((a, b) => parseMatchDateTime(b) - parseMatchDateTime(a));
  }, [team.matches]);

  const nextMatch = upcomingMatches[0] ?? null;

  useEffect(() => {
    if (!nextMatch) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [nextMatch]);

  // Real computed stats merged cleanly with manually set base stats
  const computedStats = useMemo(() => {
    const manualWins = team.stats.wins;
    const manualLosses = team.stats.losses;
    const matchWins = completedMatches.filter((m) => m.result === 'win').length;
    const matchLosses = completedMatches.filter((m) => m.result === 'loss').length;

    const useCompleted = completedMatches.length > 0;
    const wins = useCompleted ? matchWins : manualWins;
    const losses = useCompleted ? matchLosses : manualLosses;
    const total = wins + losses;
    const winrate = total > 0 ? Math.round((wins / total) * 100) : 0;

    let streak = team.stats.streak;
    if (useCompleted) {
      let count = 0;
      const first = completedMatches[0]?.result;
      if (first === 'win' || first === 'loss') {
        for (const m of completedMatches) {
          if (m.result === first) count++;
          else break;
        }
        streak = first === 'win' ? count : -count;
      } else {
        streak = 0;
      }
    }

    return { wins, losses, total, winrate, streak };
  }, [completedMatches, team.stats]);

  const getPlayerAttendance = (memberId: string): { pct: number; total: number } => {
    const recorded = team.matches.filter(
      (m) => m.responses[memberId] && m.responses[memberId] !== 'pending'
    );
    if (recorded.length === 0) return { pct: 0, total: 0 };
    const positive = recorded.filter(
      (m) => m.responses[memberId] === 'ready' || m.responses[memberId] === 'late'
    ).length;
    return { pct: Math.round((positive / recorded.length) * 100), total: recorded.length };
  };

  const nextCountdown = nextMatch
    ? formatCountdown(parseMatchDateTime(nextMatch), nowMs)
    : null;

  const readyCount = nextMatch
    ? mainRoster.filter((m) => (nextMatch.responses[m.id] ?? 'pending') === 'ready').length
    : 0;
  const myNextStatus: RsvpStatus = nextMatch
    ? (nextMatch.responses[team.myMemberId] ?? 'pending')
    : 'pending';

  return (
    <div className="space-y-5">
      {/* Branded team header banner */}
      <TeamBanner
        name={team.name}
        tag={team.tag}
        logoUrl={team.logoUrl}
        memberCount={team.members.length}
        mainCount={mainRoster.length}
        tournamentNote={team.stats.tournamentNote}
        rightSlot={
          <>
            {canManage && (
              <Button variant="primary" size="md" onClick={onOpenAddMatch}>
                <Plus className="w-4 h-4" />
                Новый матч
              </Button>
            )}
            <Button variant="secondary" size="md" onClick={onOpenSettings}>
              <Settings className="w-4 h-4 text-[#A6B0BF]" />
              Настройки
            </Button>
          </>
        }
      />

      {/* Asymmetric Balanced Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* HERO: Ближайший матч (lg:col-span-8) */}
        <article className="lg:col-span-8 relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111318] flex flex-col justify-between shadow-[0_14px_40px_rgba(0,0,0,0.42)] stagger-item">
          {nextMatch ? (
            <>
              {!heroFailed && (
                <img
                  src={HERO_ARENA_IMAGE}
                  alt="Арена ближайшего матча"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover object-center opacity-35 pointer-events-none"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(10,11,14,0.62) 0%, rgba(17,19,24,0.88) 60%, rgba(17,19,24,0.98) 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 55% 60% at 85% 15%, var(--brand-glow), transparent 65%)',
                }}
              />

              <div className="relative z-10 p-5 sm:p-6 flex flex-col justify-between gap-6 h-full">
                {/* Top meta + countdown */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#A6B0BF] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-[#F4F6F9]">
                      Ближайший матч
                    </span>
                    <span aria-hidden="true" className="text-[#6B7482]">
                      ·
                    </span>
                    <span className={nextMatch.type === 'official' ? 'brand-text font-medium' : ''}>
                      {nextMatch.type === 'official' ? 'Официалка' : 'Прак'}
                    </span>
                    <span aria-hidden="true" className="text-[#6B7482]">
                      ·
                    </span>
                    <span className="font-mono-tabular">{nextMatch.format}</span>
                    <span aria-hidden="true" className="text-[#6B7482]">
                      ·
                    </span>
                    <span>
                      {formatRussianDate(nextMatch.dateISO)}, {nextMatch.time}
                    </span>
                  </div>

                  {nextCountdown && (
                    <div className="font-mono-tabular text-xs font-semibold text-[#F4F6F9] bg-[#0A0B0E]/70 border border-white/10 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                      {nextCountdown.started ? (
                        <span className="text-[#F59E0B]">Матч идёт / пора заходить</span>
                      ) : (
                        <>
                          <span className="text-[#A6B0BF] font-normal">До старта:</span>
                          {nextCountdown.days > 0 && <span>{nextCountdown.days}д</span>}
                          <span>{String(nextCountdown.hours).padStart(2, '0')}ч</span>
                          <span>{String(nextCountdown.minutes).padStart(2, '0')}м</span>
                          <span className="brand-text">
                            {String(nextCountdown.seconds).padStart(2, '0')}с
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Broadcast Matchup Display */}
                <div className="flex items-center justify-between gap-4 sm:gap-6 py-1">
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                    <TeamLogo
                      name={team.name}
                      tag={team.tag}
                      logoUrl={team.logoUrl}
                      sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                      textClass="text-lg sm:text-xl"
                      roundedClass="rounded-2xl"
                    />
                    <div className="min-w-0">
                      <p className="font-display text-xl sm:text-2xl font-bold text-[#F4F6F9] truncate leading-tight">
                        {team.name}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-[#A6B0BF] mt-0.5">
                        {team.tag}
                      </p>
                    </div>
                  </div>

                  <div className="text-center shrink-0 px-1">
                    <span className="font-display text-sm sm:text-base font-semibold tracking-widest text-[#6B7482]">
                      VS
                    </span>
                    <p className="text-[11px] text-[#A6B0BF] mt-0.5 max-w-[120px] truncate hidden sm:block">
                      {nextMatch.mapLabel}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-3 sm:gap-4 min-w-0 flex-1 text-right">
                    <div className="min-w-0">
                      <p className="font-display text-xl sm:text-2xl font-bold text-[#F4F6F9] truncate leading-tight">
                        {nextMatch.opponent}
                      </p>
                      <p className="text-[11px] text-[#A6B0BF] mt-0.5 sm:hidden truncate">
                        {nextMatch.mapLabel}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-[#A6B0BF] mt-0.5 hidden sm:block">
                        Соперник
                      </p>
                    </div>
                    <div
                      aria-hidden="true"
                      className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#1E222B] border border-white/10 flex items-center justify-center font-display text-lg sm:text-xl font-bold text-[#A6B0BF] shrink-0"
                    >
                      {nextMatch.opponent.slice(0, 2).toUpperCase()}
                    </div>
                  </div>
                </div>

                {/* Readiness + quick RSVP + open details */}
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#A6B0BF]">
                      Готовность основы:{' '}
                      <strong className="font-mono-tabular text-[#F4F6F9]">
                        {readyCount}/{mainRoster.length}
                      </strong>
                    </span>
                    <span className="text-[#A6B0BF]">
                      Ваш ответ:{' '}
                      <strong
                        className={
                          myNextStatus === 'ready'
                            ? 'text-[#22C55E]'
                            : myNextStatus === 'late'
                              ? 'text-[#F59E0B]'
                              : myNextStatus === 'out'
                                ? 'text-[#EF4444]'
                                : 'text-[#F4F6F9]'
                        }
                      >
                        {RSVP_LABELS[myNextStatus]}
                      </strong>
                    </span>
                  </div>

                  {/* Segmented readiness bar */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {Array.from({ length: Math.max(5, mainRoster.length) }).map((_, idx) => {
                      const player = mainRoster[idx];
                      const status = player
                        ? (nextMatch.responses[player.id] ?? 'pending')
                        : null;
                      const barClass =
                        status === 'ready'
                          ? 'bg-[#22C55E]'
                          : status === 'late'
                            ? 'bg-[#F59E0B]'
                            : status === 'out'
                              ? 'bg-[#EF4444]'
                              : status === 'pending'
                                ? 'bg-white/15'
                                : 'bg-white/[0.06]';
                      return (
                        <div
                          key={player?.id ?? `empty-${idx}`}
                          title={player ? `${player.nick}: ${RSVP_LABELS[status!]}` : 'Свободный слот'}
                          className={`h-1.5 rounded-full transition-colors ${barClass}`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                    <div className="grid grid-cols-3 gap-2 flex-1 sm:max-w-[340px]">
                      <button
                        type="button"
                        onClick={() => onSetRsvp(nextMatch.id, team.myMemberId, 'ready')}
                        className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                          myNextStatus === 'ready'
                            ? 'bg-[#22C55E] border-[#22C55E] text-[#052E16]'
                            : 'bg-[#171A21]/90 border-white/10 text-[#F4F6F9] hover:border-[#22C55E]/50'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Готов
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetRsvp(nextMatch.id, team.myMemberId, 'late')}
                        className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                          myNextStatus === 'late'
                            ? 'bg-[#F59E0B] border-[#F59E0B] text-[#111318]'
                            : 'bg-[#171A21]/90 border-white/10 text-[#F4F6F9] hover:border-[#F59E0B]/50'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Позже
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetRsvp(nextMatch.id, team.myMemberId, 'out')}
                        className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                          myNextStatus === 'out'
                            ? 'bg-[#EF4444] border-[#EF4444] text-white'
                            : 'bg-[#171A21]/90 border-white/10 text-[#F4F6F9] hover:border-[#EF4444]/50'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        Нет
                      </button>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenMatchDetails(nextMatch.id)}
                      className="sm:self-auto"
                    >
                      Подробнее
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="p-6 sm:p-8 flex flex-col items-start justify-center gap-4 h-full min-h-[240px]">
              <div className="w-11 h-11 rounded-xl bg-[#171A21] border border-white/10 flex items-center justify-center">
                <CalendarDays className="w-5 h-5 brand-text" />
              </div>
              <div className="space-y-1 max-w-md">
                <h2 className="font-display text-2xl font-bold text-[#F4F6F9]">
                  Ближайших матчей пока нет
                </h2>
                <p className="text-sm text-[#A6B0BF]">
                  Запланируйте прак или официальную игру, чтобы собрать состав и отслеживать готовность игроков.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                {canManage && (
                  <Button variant="primary" size="md" onClick={onOpenAddMatch}>
                    <Plus className="w-4 h-4" />
                    Добавить матч
                  </Button>
                )}
                <Button variant="secondary" size="md" onClick={onOpenMatches}>
                  К расписанию
                </Button>
              </div>
            </div>
          )}
        </article>

        {/* Статистика команды (lg:col-span-4) */}
        <SurfaceCard delayMs={60} className="lg:col-span-4 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-[#F4F6F9] tracking-tight">
              Статистика команды
            </h2>
            <span className="text-xs font-mono-tabular text-[#A6B0BF]">
              {computedStats.total > 0 ? `${computedStats.total} матчей` : 'Нет данных'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
              <p className="text-[11px] font-medium text-[#A6B0BF]">Победы</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#22C55E] mt-1 leading-none">
                <AnimatedNumber value={computedStats.wins} />
              </p>
            </div>
            <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
              <p className="text-[11px] font-medium text-[#A6B0BF]">Поражения</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#EF4444] mt-1 leading-none">
                <AnimatedNumber value={computedStats.losses} />
              </p>
            </div>
            <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
              <p className="text-[11px] font-medium text-[#A6B0BF]">Винрейт</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#F4F6F9] mt-1 leading-none">
                {computedStats.total > 0 ? (
                  <AnimatedNumber value={computedStats.winrate} suffix="%" />
                ) : (
                  <span className="font-mono-tabular text-[#6B7482]">—</span>
                )}
              </p>
            </div>
            <div className="rounded-xl bg-[#171A21] border border-white/[0.06] p-3.5">
              <p className="text-[11px] font-medium text-[#A6B0BF]">Серия</p>
              <p
                className={`text-2xl sm:text-3xl font-bold mt-1 leading-none font-mono-tabular ${
                  computedStats.streak > 0
                    ? 'text-[#22C55E]'
                    : computedStats.streak < 0
                      ? 'text-[#EF4444]'
                      : 'text-[#6B7482]'
                }`}
              >
                {computedStats.streak > 0
                  ? `+${computedStats.streak}`
                  : computedStats.streak < 0
                    ? `${computedStats.streak}`
                    : '0'}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1 border-t border-white/[0.06]">
            <p className="text-[11px] font-medium text-[#A6B0BF]">
              Последние результаты
            </p>
            {completedMatches.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {completedMatches.slice(0, 6).map((m) => {
                  const tone =
                    m.result === 'win'
                      ? 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/30'
                      : m.result === 'loss'
                        ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/30'
                        : 'bg-white/[0.06] text-[#A6B0BF] border-white/10';
                  const letter =
                    m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D';
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenMatchDetails(m.id)}
                      title={`vs ${m.opponent}${m.ourScore != null ? ` (${m.ourScore}:${m.opponentScore})` : ''}`}
                      className={`h-8 min-w-[32px] px-2 rounded-lg border text-xs font-mono-tabular font-bold transition-transform hover:scale-105 cursor-pointer ${tone}`}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#6B7482]">
                Запишите результаты завершённых матчей, чтобы видеть форму команды.
              </p>
            )}
          </div>
        </SurfaceCard>

        {/* Основной состав (lg:col-span-7) */}
        <SurfaceCard delayMs={110} className="lg:col-span-7 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-[#F4F6F9] tracking-tight">
              Основной состав
            </h2>
            <span className="text-xs font-mono-tabular text-[#A6B0BF]">
              {mainRoster.length}/{team.mainRosterLimit}
            </span>
          </div>

          {mainRoster.length === 0 ? (
            <p className="text-sm text-[#A6B0BF] py-4">
              В основном составе пока нет игроков. Добавьте участников в разделе «Команда».
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {mainRoster.map((player) => {
                const status = nextMatch
                  ? (nextMatch.responses[player.id] ?? 'pending')
                  : null;
                const attendance = getPlayerAttendance(player.id);
                const isMe = player.id === team.myMemberId;
                return (
                  <li
                    key={player.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlayerAvatar nick={player.nick} sizeClass="w-9 h-9" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F4F6F9] truncate flex items-center gap-1.5">
                          <span className="truncate">{player.nick}</span>
                          {isMe && (
                            <span className="text-[11px] font-medium brand-text shrink-0">
                              вы
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#A6B0BF] truncate">
                          {player.gameRole}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right hidden sm:block">
                        <p className="text-xs font-mono-tabular text-[#F4F6F9]">
                          {attendance.total > 0 ? `${attendance.pct}%` : '—'}
                        </p>
                        <p className="text-[10px] text-[#6B7482]">явка</p>
                      </div>
                      {status && (
                        <span
                          className={`text-xs font-medium min-w-[74px] text-right ${
                            status === 'ready'
                              ? 'text-[#4ADE80]'
                              : status === 'late'
                                ? 'text-[#FCD34D]'
                                : status === 'out'
                                  ? 'text-[#FCA5A5]'
                                  : 'text-[#6B7482]'
                          }`}
                        >
                          {RSVP_LABELS[status]}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SurfaceCard>

        {/* Последняя активность (lg:col-span-5) */}
        <SurfaceCard delayMs={160} className="lg:col-span-5 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-[#F4F6F9] tracking-tight">
              Последняя активность
            </h2>
            <span className="text-xs font-mono-tabular text-[#A6B0BF]">
              {team.activity.length}
            </span>
          </div>

          {team.activity.length === 0 ? (
            <p className="text-sm text-[#A6B0BF] py-4">
              Здесь будут отображаться события команды: матчи, замены, демки и обновления маппула.
            </p>
          ) : (
            <ul className="space-y-3">
              {team.activity.slice(0, 6).map((entry) => (
                <li key={entry.id} className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-[#171A21] border border-white/[0.08] flex items-center justify-center shrink-0 mt-0.5">
                    <ActivityIconGlyph type={entry.type} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-[#F4F6F9] leading-snug">
                      {entry.text}
                    </p>
                    <p className="text-[11px] text-[#6B7482] mt-0.5">
                      {entry.actorNick} · {formatRelativeTime(entry.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
