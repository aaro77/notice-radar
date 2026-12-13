import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCheck,
  Clock,
  Eye,
  Filter,
  Flame,
  MapPin,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  formatDisplayDateTime,
  getUrgencyMeta,
  sortNoticesByUrgency,
} from '../utils/urgency';

const AVATAR_TONES = [
  'bg-indigo-600 text-white',
  'bg-sky-600 text-white',
  'bg-emerald-600 text-white',
  'bg-violet-600 text-white',
];

function getInitials(name = '') {
  const clean = name.replace(/\([^)]*\)/g, '').trim();
  if (!clean) return 'S';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function StudentFeedTab({
  notices,
  availableGroups,
  selectedGroups,
  onToggleGroup,
  onClearGroupFilter,
  viewerName,
  onMarkSeen,
  pendingSeenIds,
  isLoading,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyUnseen, setOnlyUnseen] = useState(false);
  const [quickFocus, setQuickFocus] = useState(null); // 'red' | 'yellow' | 'green' | 'changes' | null
  const [expandedSeenIds, setExpandedSeenIds] = useState(() => new Set());

  const groupCounts = useMemo(() => {
    const counts = new Map();
    for (const notice of notices) {
      counts.set(notice.targetGroup, (counts.get(notice.targetGroup) || 0) + 1);
    }
    return counts;
  }, [notices]);

  const groupFilteredNotices = useMemo(() => {
    if (!selectedGroups || selectedGroups.length === 0) return notices;
    const allowed = new Set(selectedGroups);
    return notices.filter((n) => allowed.has(n.targetGroup));
  }, [notices, selectedGroups]);

  const sortedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = groupFilteredNotices.filter((notice) => {
      if (onlyUnseen && notice.seenBy?.includes(viewerName)) {
        return false;
      }
      if (quickFocus === 'changes' && !notice.isChangeAlert) {
        return false;
      }
      if (
        (quickFocus === 'red' || quickFocus === 'yellow' || quickFocus === 'green') &&
        getUrgencyMeta(notice.deadline).colorKey !== quickFocus
      ) {
        return false;
      }
      if (!q) return true;
      return (
        notice.title.toLowerCase().includes(q) ||
        notice.targetGroup.toLowerCase().includes(q) ||
        notice.roomVenue.toLowerCase().includes(q) ||
        notice.summary.toLowerCase().includes(q)
      );
    });
    return sortNoticesByUrgency(filtered);
  }, [groupFilteredNotices, onlyUnseen, quickFocus, searchQuery, viewerName]);

  const urgencySummary = useMemo(() => {
    const summary = { red: 0, yellow: 0, green: 0, changes: 0 };
    for (const notice of groupFilteredNotices) {
      const meta = getUrgencyMeta(notice.deadline);
      summary[meta.colorKey] += 1;
      if (notice.isChangeAlert) summary.changes += 1;
    }
    return summary;
  }, [groupFilteredNotices]);

  function toggleSeenList(id) {
    setExpandedSeenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleQuickFocus(key) {
    setQuickFocus((prev) => (prev === key ? null : key));
  }

  const kpiCards = [
    {
      key: 'red',
      label: 'Critical (≤ 24h)',
      value: urgencySummary.red,
      icon: Flame,
      accent: 'from-rose-500 to-red-500',
      iconWrap: 'bg-rose-100 text-rose-600',
      valueColor: 'text-rose-700',
      ringActive: 'ring-2 ring-rose-500 border-rose-300 bg-rose-50/40',
      border: 'border-rose-200/80',
    },
    {
      key: 'yellow',
      label: 'Due Soon (24–72h)',
      value: urgencySummary.yellow,
      icon: Clock,
      accent: 'from-amber-400 to-orange-500',
      iconWrap: 'bg-amber-100 text-amber-700',
      valueColor: 'text-amber-700',
      ringActive: 'ring-2 ring-amber-500 border-amber-300 bg-amber-50/40',
      border: 'border-amber-200/80',
    },
    {
      key: 'green',
      label: 'Upcoming (> 72h)',
      value: urgencySummary.green,
      icon: CalendarCheck2,
      accent: 'from-emerald-500 to-teal-500',
      iconWrap: 'bg-emerald-100 text-emerald-700',
      valueColor: 'text-emerald-700',
      ringActive: 'ring-2 ring-emerald-500 border-emerald-300 bg-emerald-50/40',
      border: 'border-emerald-200/80',
    },
    {
      key: 'changes',
      label: 'Change Alerts',
      value: urgencySummary.changes,
      icon: AlertTriangle,
      accent: 'from-indigo-500 to-violet-500',
      iconWrap: 'bg-indigo-100 text-indigo-700',
      valueColor: 'text-slate-900',
      ringActive: 'ring-2 ring-indigo-500 border-indigo-300 bg-indigo-50/40',
      border: 'border-indigo-200/80',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Interactive Urgency Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isActive = quickFocus === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => toggleQuickFocus(card.key)}
              aria-pressed={isActive}
              className={`group relative overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-elevated ${
                isActive ? card.ringActive : card.border
              }`}
            >
              <div
                className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${card.accent}`}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  {card.label}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${card.iconWrap}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <p className={`text-2xl font-extrabold tracking-tight ${card.valueColor}`}>
                  {card.value}
                </p>
                <span className="text-[10px] font-semibold text-slate-400 opacity-0 transition group-hover:opacity-100">
                  {isActive ? 'Clear filter' : 'Filter'}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Group Filter Chips + Search Bar */}
      <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-card backdrop-blur-sm sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Filter className="h-3.5 w-3.5" />
              </div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Followed Classes &amp; Clubs
              </h2>
              {quickFocus && (
                <button
                  type="button"
                  onClick={() => setQuickFocus(null)}
                  className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100"
                >
                  Urgency filter active &times;
                </button>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Tap chips to filter your radar feed by class, lab batch, or campus club.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, room, or club..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyUnseen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                onlyUnseen
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Unseen Only
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onClearGroupFilter}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedGroups.length === 0
                ? 'bg-slate-950 text-white shadow-sm'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Groups
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                selectedGroups.length === 0
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 text-slate-600'
              }`}
            >
              {notices.length}
            </span>
          </button>

          {availableGroups.map((group) => {
            const isActive = selectedGroups.includes(group);
            const count = groupCounts.get(group) || 0;
            return (
              <button
                key={group}
                type="button"
                onClick={() => onToggleGroup(group)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50'
                }`}
              >
                {isActive && <Check className="h-3 w-3" />}
                <span>{group}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Urgency-Sorted Notice Feed */}
      <section className="space-y-4">
        {isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-card">
            Loading notices from Radar...
          </div>
        ) : sortedAndFiltered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/90 p-10 text-center shadow-card">
            <Sparkles className="mx-auto h-8 w-8 text-indigo-300" />
            <h3 className="mt-3 text-sm font-bold text-slate-800">
              No notices match your current filter
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Try selecting more group chips, clearing your search, or posting a new notice in Tab 1.
            </p>
            {(selectedGroups.length > 0 || quickFocus || searchQuery || onlyUnseen) && (
              <button
                type="button"
                onClick={() => {
                  onClearGroupFilter();
                  setQuickFocus(null);
                  setSearchQuery('');
                  setOnlyUnseen(false);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          sortedAndFiltered.map((notice) => {
            const urgency = getUrgencyMeta(notice.deadline);
            const hasSeen = Boolean(notice.seenBy?.includes(viewerName));
            const isMarking = Boolean(pendingSeenIds?.has(notice.id));
            const isSeenListOpen = expandedSeenIds.has(notice.id);
            const oldRoom = notice.oldDetails?.roomVenue;
            const oldDeadline = notice.oldDetails?.deadline;
            const newRoom = notice.newDetails?.roomVenue || notice.roomVenue;
            const newDeadline = notice.newDetails?.deadline || notice.deadline;
            const visibleAvatars = (notice.seenBy || []).slice(0, 3);

            return (
              <article
                key={notice.id}
                className={`rounded-2xl border border-l-4 bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated ${urgency.cardRingClasses} ${urgency.accentBorderClasses}`}
              >
                {/* Top Metadata Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide ${urgency.badgeClasses}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${urgency.dotClasses}`} />
                      {urgency.badgeLabel}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-200/70">
                      <Users className="h-3 w-3 text-indigo-500" />
                      {notice.targetGroup}
                    </span>

                    {notice.isChangeAlert && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-100 to-orange-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-900 ring-1 ring-amber-400/60">
                        <AlertTriangle className="h-3 w-3 text-amber-700" />
                        CHANGE ALERT
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-white shadow-sm">
                      {urgency.countdown}
                    </span>
                    {notice.reminderScheduled && (
                      <span
                        title="Automated reminder scheduled"
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/70"
                      >
                        <BellRing className="h-3 w-3" />
                        Reminder Set
                      </span>
                    )}
                  </div>
                </div>

                {/* Title & Summary */}
                <div className="mt-3.5">
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                    {notice.title}
                  </h3>
                  {notice.summary && (
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {notice.summary}
                    </p>
                  )}
                </div>

                {/* Primary Deadline & Room Details */}
                <div className="mt-4 flex flex-wrap gap-2.5 text-xs font-medium text-slate-700">
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 ring-1 ring-slate-200/80">
                    <CalendarClock className="h-3.5 w-3.5 text-indigo-600" />
                    <span className="text-slate-500">Deadline:</span>
                    <span className="font-bold text-slate-900">
                      {formatDisplayDateTime(notice.deadline)}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 ring-1 ring-slate-200/80">
                    <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                    <span className="text-slate-500">Room/Venue:</span>
                    <span className="font-bold text-slate-900">
                      {notice.roomVenue || 'TBA'}
                    </span>
                  </div>
                </div>

                {/* Change Alert Comparison Panel (Old vs. New Room & Date) */}
                {notice.isChangeAlert && (
                  <div className="mt-4 overflow-hidden rounded-2xl border border-amber-300/80 bg-gradient-to-br from-amber-50/90 via-orange-50/40 to-white p-3.5 shadow-sm">
                    <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-950">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Schedule / Venue Change Details (Old vs. New)
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                      <div className="rounded-xl border border-rose-200/90 bg-white/95 p-3">
                        <span className="inline-block rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                          Old
                        </span>
                        <div className="mt-2 space-y-1.5 text-xs text-slate-600">
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                            <span className={oldRoom ? 'line-through decoration-rose-400' : 'italic text-slate-400'}>
                              {oldRoom || 'Unchanged / Not specified'}
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                            <span className={oldDeadline ? 'line-through decoration-rose-400' : 'italic text-slate-400'}>
                              {oldDeadline ? formatDisplayDateTime(oldDeadline) : 'Unchanged / Not specified'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="hidden items-center justify-center sm:flex">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-200/80 text-amber-900">
                          <ArrowRight className="h-3.5 w-3.5" />
                        </div>
                      </div>

                      <div className="rounded-xl border border-emerald-200/90 bg-white p-3 shadow-sm">
                        <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          New
                        </span>
                        <div className="mt-2 space-y-1.5 text-xs font-bold text-slate-900">
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{newRoom || 'TBA'}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{formatDisplayDateTime(newDeadline)}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer: Avatar Stack + Seen Count/List & Mark as Seen Action */}
                <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSeenList(notice.id)}
                      className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 transition hover:text-indigo-700"
                    >
                      {visibleAvatars.length > 0 ? (
                        <span className="flex -space-x-1.5">
                          {visibleAvatars.map((student, idx) => (
                            <span
                              key={student}
                              title={student}
                              className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold ring-2 ring-white ${
                                AVATAR_TONES[idx % AVATAR_TONES.length]
                              }`}
                            >
                              {getInitials(student)}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <Eye className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span>
                        Seen by <strong className="text-slate-900">{notice.seenCount}</strong>{' '}
                        {notice.seenCount === 1 ? 'student' : 'students'}
                      </span>
                      {notice.seenBy?.length > 0 && (
                        <span className="text-[11px] font-semibold text-indigo-600 underline decoration-indigo-300">
                          {isSeenListOpen ? 'Hide list' : 'View list'}
                        </span>
                      )}
                    </button>

                    {isSeenListOpen && notice.seenBy?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {notice.seenBy.map((student) => (
                          <span
                            key={student}
                            className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/70"
                          >
                            {student}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onMarkSeen(notice.id)}
                    disabled={hasSeen || isMarking}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                      hasSeen
                        ? 'cursor-default border border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm hover:brightness-105 disabled:from-indigo-300 disabled:to-indigo-300'
                    }`}
                  >
                    {hasSeen ? (
                      <>
                        <CheckCheck className="h-4 w-4" />
                        Seen
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        {isMarking ? 'Marking...' : 'Mark as Seen'}
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
