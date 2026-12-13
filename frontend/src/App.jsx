import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  API_CONFIG,
  DEFAULT_GROUPS,
  USE_MOCK_DATA,
  fetchNotices,
  markNoticeSeen,
  resetMockNotices,
} from './api';
import AdminPostTab from './components/AdminPostTab';
import StudentFeedTab from './components/StudentFeedTab';
import { getUrgencyMeta } from './utils/urgency';

function RadarEmblem() {
  return (
    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-sky-400/35 shadow-[0_0_24px_-4px_rgba(56,189,248,0.45)]">
      {/* Rotating sweep cone */}
      <div className="radar-sweep-cone animate-radar-sweep absolute inset-0 rounded-2xl" />
      {/* Concentric rings */}
      <div className="absolute inset-1.5 rounded-full border border-sky-300/25" />
      <div className="absolute inset-3 rounded-full border border-indigo-300/35" />
      <Radio className="relative z-10 h-5 w-5 text-sky-300 drop-shadow" />
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('admin');
  const [notices, setNotices] = useState([]);
  const [selectedGroups, setSelectedGroups] = useState([]);
  const [viewerName, setViewerName] = useState('You (Student)');
  const [editingViewer, setEditingViewer] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [pendingSeenIds, setPendingSeenIds] = useState(() => new Set());

  useEffect(() => {
    let active = true;
    async function load() {
      setIsLoading(true);
      setFeedError('');
      try {
        const list = await fetchNotices();
        if (active) setNotices(list);
      } catch (err) {
        if (active) {
          setFeedError(err?.message || 'Unable to load notices from API.');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const availableGroups = useMemo(() => {
    const merged = new Set(DEFAULT_GROUPS);
    for (const notice of notices) {
      if (notice.targetGroup) merged.add(notice.targetGroup);
    }
    return [...merged];
  }, [notices]);

  const urgentCount = useMemo(
    () =>
      notices.filter((n) => getUrgencyMeta(n.deadline).colorKey === 'red').length,
    [notices],
  );

  function handleNoticePublished(createdNotice) {
    setNotices((prev) => {
      const exists = prev.some((item) => item.id === createdNotice.id);
      return exists ? prev : [createdNotice, ...prev];
    });
    setSelectedGroups((prev) => {
      if (prev.length === 0 || prev.includes(createdNotice.targetGroup)) {
        return prev;
      }
      return [...prev, createdNotice.targetGroup];
    });
  }

  function handleViewFeed(targetGroup) {
    if (targetGroup && selectedGroups.length > 0 && !selectedGroups.includes(targetGroup)) {
      setSelectedGroups((prev) => [...prev, targetGroup]);
    }
    setActiveTab('feed');
  }

  function handleToggleGroup(group) {
    setSelectedGroups((prev) => {
      if (prev.includes(group)) {
        return prev.filter((item) => item !== group);
      }
      return [...prev, group];
    });
  }

  async function handleMarkSeen(noticeId) {
    if (pendingSeenIds.has(noticeId)) return;

    setPendingSeenIds((prev) => {
      const next = new Set(prev);
      next.add(noticeId);
      return next;
    });
    setFeedError('');

    try {
      const result = await markNoticeSeen(noticeId, viewerName.trim() || 'You (Student)');
      setNotices((prev) =>
        prev.map((notice) => {
          if (notice.id !== noticeId) return notice;
          const label = viewerName.trim() || 'You (Student)';
          const fallbackSeenBy = notice.seenBy.includes(label)
            ? notice.seenBy
            : [...notice.seenBy, label];
          return {
            ...notice,
            seenCount:
              typeof result.seenCount === 'number'
                ? result.seenCount
                : notice.seenBy.includes(label)
                  ? notice.seenCount
                  : notice.seenCount + 1,
            seenBy: Array.isArray(result.seenBy) ? result.seenBy : fallbackSeenBy,
          };
        }),
      );
    } catch (err) {
      setFeedError(err?.message || 'Failed to mark notice as seen.');
    } finally {
      setPendingSeenIds((prev) => {
        const next = new Set(prev);
        next.delete(noticeId);
        return next;
      });
    }
  }

  function handleResetDemo() {
    const fresh = resetMockNotices();
    setNotices(fresh);
    setSelectedGroups([]);
    setFeedError('');
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Midnight Radar Command Header */}
      <header className="dark-radar-grid sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950 text-white shadow-[0_12px_32px_-12px_rgba(15,23,42,0.55)]">
        <div className="mx-auto max-w-6xl px-4 pt-4 pb-3.5 sm:px-6">
          <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Brand & Subtitle */}
            <div className="flex items-center gap-3.5">
              <RadarEmblem />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="bg-gradient-to-r from-white via-slate-100 to-sky-200 bg-clip-text text-xl font-extrabold tracking-tight text-transparent">
                    Notice Radar
                  </h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200 ring-1 ring-sky-400/30">
                    <Sparkles className="h-2.5 w-2.5 text-sky-300" />
                    AWS CodeQuest Track 2
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-300/90">
                  Structured deadlines, venue alerts &amp; group-filtered student radar
                </p>
              </div>
            </div>

            {/* Viewer Identity + API Mode + Reset Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 py-1.5 text-xs ring-1 ring-white/15 backdrop-blur-sm">
                <UserCheck className="h-3.5 w-3.5 text-sky-300" />
                {editingViewer ? (
                  <input
                    type="text"
                    value={viewerName}
                    onChange={(e) => setViewerName(e.target.value)}
                    onBlur={() => setEditingViewer(false)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingViewer(false)}
                    autoFocus
                    className="w-32 rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold text-white ring-1 ring-sky-400/60 focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingViewer(true)}
                    title="Click to customize student identity for Mark as Seen"
                    className="font-semibold text-slate-100 transition hover:text-sky-200"
                  >
                    {viewerName}
                  </button>
                )}
              </div>

              <div
                title={
                  USE_MOCK_DATA
                    ? 'Running in local mock mode (set VITE_API_BASE_URL to connect AWS API Gateway)'
                    : `Connected to ${API_CONFIG.baseUrl}`
                }
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold ring-1 ${
                  USE_MOCK_DATA
                    ? 'bg-amber-400/15 text-amber-200 ring-amber-400/30'
                    : 'bg-emerald-400/15 text-emerald-200 ring-emerald-400/30'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      USE_MOCK_DATA ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      USE_MOCK_DATA ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  />
                </span>
                {USE_MOCK_DATA ? 'Mock Mode' : 'Live AWS API'}
              </div>

              {USE_MOCK_DATA && (
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-slate-200 ring-1 ring-white/15 transition hover:bg-white/15"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo
                </button>
              )}
            </div>
          </div>

          {/* Two-Tab Segmented Switcher */}
          <nav
            aria-label="Primary sections"
            className="mt-4 inline-flex w-full rounded-2xl bg-white/[0.07] p-1 ring-1 ring-white/10 backdrop-blur-sm sm:w-auto"
          >
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:flex-initial sm:text-sm ${
                activeTab === 'admin'
                  ? 'bg-white text-slate-950 shadow-md'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <ClipboardCheck
                className={`h-4 w-4 ${activeTab === 'admin' ? 'text-indigo-600' : 'text-sky-300'}`}
              />
              <span>CR / Admin Post &amp; Approve</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('feed')}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all sm:flex-initial sm:text-sm ${
                activeTab === 'feed'
                  ? 'bg-white text-slate-950 shadow-md'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <ShieldAlert
                className={`h-4 w-4 ${activeTab === 'feed' ? 'text-indigo-600' : 'text-sky-300'}`}
              />
              <span>Student Radar Feed</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  activeTab === 'feed'
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-white/15 text-white'
                }`}
              >
                {notices.length}
              </span>
              {urgentCount > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    activeTab === 'feed'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/40'
                  }`}
                >
                  <AlertTriangle className="h-2.5 w-2.5" />
                  {urgentCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {feedError && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-card"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{feedError}</span>
          </div>
        )}

        <div key={activeTab} className="animate-fade-up">
          {activeTab === 'admin' ? (
            <AdminPostTab
              availableGroups={availableGroups}
              onNoticePublished={handleNoticePublished}
              onViewFeed={handleViewFeed}
            />
          ) : (
            <StudentFeedTab
              notices={notices}
              availableGroups={availableGroups}
              selectedGroups={selectedGroups}
              onToggleGroup={handleToggleGroup}
              onClearGroupFilter={() => setSelectedGroups([])}
              viewerName={viewerName.trim() || 'You (Student)'}
              onMarkSeen={handleMarkSeen}
              pendingSeenIds={pendingSeenIds}
              isLoading={isLoading}
            />
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/60 py-3.5 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-1 px-4 text-[11px] text-slate-500 sm:flex-row sm:px-6">
          <span className="font-semibold text-slate-600">
            Notice Radar • AWS CodeQuest Track 2
          </span>
          <span>
            Privacy-first manual paste &amp; CR approval workflow — no private chat scraping
          </span>
        </div>
      </footer>
    </div>
  );
}
