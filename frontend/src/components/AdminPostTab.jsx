import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardPaste,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_GROUPS,
  SAMPLE_RAW_NOTICES,
  approveNotice,
  parseNotice,
} from '../api';
import { getUrgencyMeta, toDateTimeLocalValue } from '../utils/urgency';

function createEmptyForm() {
  const defaultDeadline = toDateTimeLocalValue(new Date(Date.now() + 20 * 60 * 60 * 1000));
  return {
    title: '',
    deadline: defaultDeadline,
    roomVenue: '',
    targetGroup: DEFAULT_GROUPS[0],
    summary: '',
    isChangeAlert: false,
    oldDetails: {
      roomVenue: '',
      deadline: '',
    },
    newDetails: {
      roomVenue: '',
      deadline: defaultDeadline,
    },
  };
}

export default function AdminPostTab({ availableGroups, onNoticePublished, onViewFeed }) {
  const [rawText, setRawText] = useState('');
  const [form, setForm] = useState(createEmptyForm);
  const [customGroupMode, setCustomGroupMode] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [aiPopulated, setAiPopulated] = useState(false);
  const [error, setError] = useState('');
  const [crCode, setCrCode] = useState('');
  const [publishedNotice, setPublishedNotice] = useState(null);

  const groupOptions = useMemo(() => {
    const merged = new Set([...DEFAULT_GROUPS, ...(availableGroups || [])]);
    if (form.targetGroup && form.targetGroup.trim()) {
      merged.add(form.targetGroup.trim());
    }
    return [...merged];
  }, [availableGroups, form.targetGroup]);

  const urgencyPreview = useMemo(() => getUrgencyMeta(form.deadline), [form.deadline]);

  const workflowStep = publishedNotice
    ? 3
    : aiPopulated || form.title.trim()
      ? 2
      : rawText.trim()
        ? 1
        : 0;

  function handleLoadSample(sampleText) {
    setRawText(sampleText);
    setError('');
    setPublishedNotice(null);
  }

  async function handleExtractWithAi() {
    if (!rawText.trim()) {
      setError('Paste a notice message first so the app can extract the structured fields.');
      return;
    }

    setIsExtracting(true);
    setError('');
    setPublishedNotice(null);

    try {
      const extracted = await parseNotice(rawText);
      const nextDeadline =
        extracted.deadline || toDateTimeLocalValue(new Date(Date.now() + 20 * 3600 * 1000));
      const nextRoom = extracted.roomVenue || '';

      setForm({
        title: extracted.title || '',
        deadline: nextDeadline,
        roomVenue: nextRoom,
        targetGroup: extracted.targetGroup || DEFAULT_GROUPS[0],
        summary: extracted.summary || '',
        isChangeAlert: Boolean(extracted.isChangeAlert),
        oldDetails: {
          roomVenue: extracted.oldDetails?.roomVenue || '',
          deadline: extracted.oldDetails?.deadline || '',
        },
        newDetails: {
          roomVenue: extracted.newDetails?.roomVenue || nextRoom,
          deadline: extracted.newDetails?.deadline || nextDeadline,
        },
      });
      setCustomGroupMode(false);
      setAiPopulated(true);
    } catch (err) {
      setError(err?.message || 'Failed to extract notice details. Check backend connection.');
    } finally {
      setIsExtracting(false);
    }
  }

  function updatePrimaryDeadline(value) {
    setForm((prev) => ({
      ...prev,
      deadline: value,
      newDetails: prev.isChangeAlert
        ? { ...prev.newDetails, deadline: value }
        : prev.newDetails,
    }));
  }

  function updatePrimaryRoom(value) {
    setForm((prev) => ({
      ...prev,
      roomVenue: value,
      newDetails: prev.isChangeAlert
        ? { ...prev.newDetails, roomVenue: value }
        : prev.newDetails,
    }));
  }

  function toggleChangeAlert() {
    setForm((prev) => {
      const nextEnabled = !prev.isChangeAlert;
      return {
        ...prev,
        isChangeAlert: nextEnabled,
        newDetails: nextEnabled
          ? {
              roomVenue: prev.newDetails.roomVenue || prev.roomVenue,
              deadline: prev.newDetails.deadline || prev.deadline,
            }
          : prev.newDetails,
      };
    });
  }

  async function handleApproveAndPublish(e) {
    e.preventDefault();
    setError('');
    setPublishedNotice(null);

    if (!form.title.trim()) {
      setError('Title is required before approving and publishing.');
      return;
    }
    if (!form.targetGroup.trim()) {
      setError('Target group (e.g., CSE-3A or Robotics Club) is required.');
      return;
    }
    if (!form.deadline) {
      setError('Deadline Date & Time is required so students get urgency ranking.');
      return;
    }
    if (
      form.isChangeAlert &&
      !form.oldDetails.roomVenue.trim() &&
      !form.oldDetails.deadline
    ) {
      setError('Change Alert is enabled — provide at least the Old Room/Venue or Old Date/Time.');
      return;
    }

    if (!crCode.trim()) {
      setError('Enter the CR code. Only the CR can publish.');
      return;
    }

    setIsPublishing(true);
    try {
      const created = await approveNotice({
        ...form,
        rawText,
        crCode,
      });
      setPublishedNotice(created);
      onNoticePublished?.(created);
      setAiPopulated(false);
    } catch (err) {
      setError(err?.message || 'Failed to approve & publish notice.');
    } finally {
      setIsPublishing(false);
    }
  }

  function handleResetForm() {
    setRawText('');
    setForm(createEmptyForm());
    setAiPopulated(false);
    setCustomGroupMode(false);
    setError('');
    setPublishedNotice(null);
  }

  const pipelineSteps = [
    { id: 1, title: 'Paste Raw Notice', done: workflowStep >= 1 },
    { id: 2, title: 'Field Extraction', done: workflowStep >= 2 },
    { id: 3, title: 'Approve & Publish', done: workflowStep >= 3 },
  ];

  return (
    <div className="space-y-5">
      {/* Compact 3-Step Pipeline Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-3 shadow-card backdrop-blur-sm sm:px-5">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {pipelineSteps.map((step, index) => (
            <div key={step.id} className="flex items-center gap-2">
              <div
                className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  step.done
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                    step.done ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {step.done ? <Check className="h-2.5 w-2.5" /> : step.id}
                </span>
                <span>{step.title}</span>
              </div>
              {index < pipelineSteps.length - 1 && (
                <ArrowRight className="hidden h-3.5 w-3.5 text-slate-300 sm:block" />
              )}
            </div>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Human-in-the-loop verification before publish
        </span>
      </div>

      {publishedNotice && (
        <div
          role="status"
          className="animate-fade-up flex flex-col gap-3 rounded-2xl border border-emerald-300/80 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white p-4 text-emerald-950 shadow-elevated sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold">
                Approved &amp; published to{' '}
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-emerald-900">
                  {publishedNotice.targetGroup}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                “{publishedNotice.title}” is now live on the Student Radar Feed.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleResetForm}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Notice
            </button>
            <button
              type="button"
              onClick={() => onViewFeed?.(publishedNotice.targetGroup)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              View in Student Radar Feed
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-card"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Raw notice intake */}
        <section className="lg:col-span-5">
          <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-card transition hover:shadow-elevated">
            <div className="border-b border-slate-100 bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/70 p-5 sm:px-6">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 shadow-sm ring-1 ring-indigo-200/70">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                Manual Paste Only • Zero Chat Scraping
              </div>
              <h2 className="mt-3 text-lg font-extrabold tracking-tight text-slate-900">
                1. Paste Raw Notice
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Drop any WhatsApp, Telegram, or email announcement below. Notice Radar extracts deadlines, venues, target groups, and schedule changes.
              </p>
            </div>

            <div className="flex flex-1 flex-col p-5 sm:p-6">
              <div>
                <div className="mb-2 flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Try One-Click Demo Notices
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_RAW_NOTICES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => handleLoadSample(sample.rawText)}
                      className="rounded-xl border border-slate-200 bg-slate-50/90 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex flex-1 flex-col">
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="raw-notice-textarea"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 text-indigo-500" />
                    Raw Notice Text
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">
                    {rawText.length} chars
                  </span>
                </div>
                <textarea
                  id="raw-notice-textarea"
                  rows={8}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Example: URGENT UPDATE for CSE-3A: Today's OS Lab Evaluation has been shifted from Lab-204 at 2:00 PM to Seminar Hall B at 4:30 PM..."
                  className="w-full flex-1 resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              <div className="mt-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleExtractWithAi}
                  disabled={isExtracting || !rawText.trim()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-glow transition hover:brightness-105 disabled:cursor-not-allowed disabled:from-indigo-300 disabled:via-indigo-300 disabled:to-indigo-300 disabled:shadow-none"
                >
                  <Sparkles className={`h-4 w-4 ${isExtracting ? 'animate-spin' : ''}`} />
                  {isExtracting ? 'Extracting...' : 'Extract Details'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right column: Editable Review & Approve Form */}
        <section className="lg:col-span-7">
          <form
            onSubmit={handleApproveAndPublish}
            className={`overflow-hidden rounded-2xl border border-l-4 border-slate-200/90 bg-white shadow-card transition hover:shadow-elevated ${
              form.isChangeAlert ? 'border-l-amber-500' : urgencyPreview.accentBorderClasses
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
                  2. Review &amp; Approve Notice
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Verify or edit extracted fields before publishing.
                </p>
              </div>
              {aiPopulated && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 ring-1 ring-indigo-600/20">
                  <Sparkles className="h-3.5 w-3.5" />
                  Auto-extracted — Ready to Review
                </span>
              )}
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              {/* Title */}
              <div>
                <label htmlFor="notice-title" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Notice Title <span className="text-rose-500">*</span>
                </label>
                <input
                  id="notice-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g., OS Lab Evaluation — Room & Time Changed"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              {/* Deadline + Room/Venue */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="notice-deadline"
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-indigo-500" />
                      Deadline Date &amp; Time <span className="text-rose-500">*</span>
                    </label>
                    {form.deadline && (
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${urgencyPreview.badgeClasses}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${urgencyPreview.dotClasses}`} />
                        {urgencyPreview.badgeLabel}
                      </span>
                    )}
                  </div>
                  <input
                    id="notice-deadline"
                    type="datetime-local"
                    required
                    value={form.deadline}
                    onChange={(e) => updatePrimaryDeadline(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                  {form.deadline && (
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      Radar timing: <span className="font-semibold text-slate-700">{urgencyPreview.countdown}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="notice-room"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                    Room / Venue
                  </label>
                  <input
                    id="notice-room"
                    type="text"
                    value={form.roomVenue}
                    onChange={(e) => updatePrimaryRoom(e.target.value)}
                    placeholder="e.g., Seminar Hall B"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                </div>
              </div>

              {/* Target Group */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="notice-group"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Users className="h-3.5 w-3.5 text-indigo-500" />
                    Target Group (Class / Club) <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomGroupMode((v) => !v)}
                    className="text-xs font-semibold text-indigo-600 transition hover:text-indigo-700"
                  >
                    {customGroupMode ? 'Choose existing group' : '+ Custom group'}
                  </button>
                </div>

                {customGroupMode ? (
                  <input
                    id="notice-group"
                    type="text"
                    required
                    value={form.targetGroup}
                    onChange={(e) => setForm((prev) => ({ ...prev, targetGroup: e.target.value }))}
                    placeholder="e.g., CyberSec Club or ECE-4A"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  />
                ) : (
                  <select
                    id="notice-group"
                    value={form.targetGroup}
                    onChange={(e) => setForm((prev) => ({ ...prev, targetGroup: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                  >
                    {groupOptions.map((grp) => (
                      <option key={grp} value={grp}>
                        {grp}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Summary */}
              <div>
                <label htmlFor="notice-summary" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Key Action / Summary (Optional)
                </label>
                <textarea
                  id="notice-summary"
                  rows={2}
                  value={form.summary}
                  onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
                  placeholder="Short instructions for students (e.g., Bring signed lab records)..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>

              {/* Change Alert Toggle + Old vs. New Details */}
              <div
                className={`rounded-2xl border p-4 transition ${
                  form.isChangeAlert
                    ? 'border-amber-300 bg-gradient-to-br from-amber-50/90 via-amber-50/50 to-white'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`h-4 w-4 ${
                          form.isChangeAlert ? 'text-amber-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="text-sm font-bold text-slate-900">
                        Change Alert (Venue / Schedule Update)
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Highlight both Old and New room/date details prominently in the student feed.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.isChangeAlert}
                    aria-label="Toggle Change Alert"
                    onClick={toggleChangeAlert}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
                      form.isChangeAlert ? 'bg-amber-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition ${
                        form.isChangeAlert ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {form.isChangeAlert && (
                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-amber-200/80 pt-4 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                    <div className="space-y-2.5 rounded-xl border border-rose-200/90 bg-white p-3 shadow-sm">
                      <span className="inline-block rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                        Old (Previous)
                      </span>
                      <div>
                        <label
                          htmlFor="old-room"
                          className="mb-1 block text-[11px] font-semibold text-slate-600"
                        >
                          Old Room / Venue
                        </label>
                        <input
                          id="old-room"
                          type="text"
                          value={form.oldDetails.roomVenue}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              oldDetails: { ...prev.oldDetails, roomVenue: e.target.value },
                            }))
                          }
                          placeholder="e.g., Lab-204"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="old-deadline"
                          className="mb-1 block text-[11px] font-semibold text-slate-600"
                        >
                          Old Date / Time
                        </label>
                        <input
                          id="old-deadline"
                          type="datetime-local"
                          value={form.oldDetails.deadline}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              oldDetails: { ...prev.oldDetails, deadline: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="hidden items-center justify-center sm:flex">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-200/70 text-amber-800">
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    </div>

                    <div className="space-y-2.5 rounded-xl border border-emerald-200/90 bg-white p-3 shadow-sm">
                      <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        New (Updated)
                      </span>
                      <div>
                        <label
                          htmlFor="new-room"
                          className="mb-1 block text-[11px] font-semibold text-slate-600"
                        >
                          New Room / Venue
                        </label>
                        <input
                          id="new-room"
                          type="text"
                          value={form.newDetails.roomVenue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((prev) => ({
                              ...prev,
                              roomVenue: val,
                              newDetails: { ...prev.newDetails, roomVenue: val },
                            }));
                          }}
                          placeholder="e.g., Seminar Hall B"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="new-deadline"
                          className="mb-1 block text-[11px] font-semibold text-slate-600"
                        >
                          New Date / Time
                        </label>
                        <input
                          id="new-deadline"
                          type="datetime-local"
                          value={form.newDetails.deadline}
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((prev) => ({
                              ...prev,
                              deadline: val,
                              newDetails: { ...prev.newDetails, deadline: val },
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <label
                  htmlFor="cr-code"
                  className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500"
                >
                  CR code (only the CR can publish)
                </label>
                <input
                  id="cr-code"
                  type="password"
                  value={crCode}
                  onChange={(e) => setCrCode(e.target.value)}
                  autoComplete="off"
                  placeholder="Enter CR code"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none sm:max-w-xs"
                />
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <BellRing className="h-4 w-4 text-indigo-500" />
                  <span>Publishes to the selected group.</span>
                </div>

                <button
                  type="submit"
                  disabled={isPublishing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-indigo-950 disabled:cursor-not-allowed disabled:bg-slate-400"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  {isPublishing ? 'Publishing...' : 'Approve & Publish'}
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
