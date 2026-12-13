const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Format a Date, timestamp, or ISO string as local "YYYY-MM-DDTHH:mm"
 * for HTML <input type="datetime-local"> controls.
 */
export function toDateTimeLocalValue(input) {
  if (!input) return '';
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';

  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}`;
}

/**
 * Convert a local datetime string or Date into an ISO-8601 timestamp string.
 */
export function toIsoDateTime(input) {
  if (!input) return '';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  return date.toISOString();
}

/**
 * Format a date/time string cleanly for UI cards.
 * Gracefully displays non-ISO legacy/custom strings (e.g. "Mon 10:00 AM") verbatim.
 */
export function formatDisplayDateTime(value) {
  if (!value) return 'Not specified';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/**
 * Compute deadline urgency level (red / yellow / green), countdown label, and styling tokens.
 */
export function getUrgencyMeta(deadlineValue, nowMs = Date.now()) {
  if (!deadlineValue) {
    return {
      level: 'upcoming',
      rank: 3,
      colorKey: 'green',
      badgeLabel: 'SCHEDULED',
      countdown: 'No deadline set',
      badgeClasses: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
      dotClasses: 'bg-emerald-500',
      accentBorderClasses: 'border-l-emerald-500',
      cardRingClasses: 'border-slate-200/90',
    };
  }

  const targetMs = new Date(deadlineValue).getTime();
  if (Number.isNaN(targetMs)) {
    return {
      level: 'upcoming',
      rank: 3,
      colorKey: 'green',
      badgeLabel: 'NOTICE',
      countdown: String(deadlineValue),
      badgeClasses: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
      dotClasses: 'bg-emerald-500',
      accentBorderClasses: 'border-l-emerald-500',
      cardRingClasses: 'border-slate-200/90',
    };
  }

  const diffMs = targetMs - nowMs;
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);
  const absHours = Math.floor(absMinutes / 60);
  const remMinutes = absMinutes % 60;
  const absDays = Math.floor(absHours / 24);
  const remHours = absHours % 24;

  let countdown;
  if (diffMs <= 0) {
    if (absHours < 1) {
      countdown = absMinutes <= 1 ? 'Due just now' : `Overdue by ${absMinutes}m`;
    } else if (absHours < 24) {
      countdown = `Overdue by ${absHours}h ${remMinutes}m`;
    } else {
      countdown = `Overdue by ${absDays}d`;
    }
    return {
      level: 'critical',
      rank: 0,
      colorKey: 'red',
      badgeLabel: 'OVERDUE • URGENT',
      countdown,
      badgeClasses: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/25',
      dotClasses: 'bg-rose-600 animate-pulse',
      accentBorderClasses: 'border-l-rose-600',
      cardRingClasses: 'border-rose-200/80',
    };
  }

  if (absHours < 1) {
    countdown = `In ${Math.max(1, absMinutes)}m`;
  } else if (absHours < 24) {
    countdown = remMinutes > 0 ? `In ${absHours}h ${remMinutes}m` : `In ${absHours}h`;
  } else if (absDays < 4) {
    countdown = remHours > 0 ? `In ${absDays}d ${remHours}h` : `In ${absDays}d`;
  } else {
    countdown = `In ${absDays} days`;
  }

  // Red: due within 24 hours
  if (diffMs <= 24 * 60 * 60 * 1000) {
    return {
      level: 'critical',
      rank: 1,
      colorKey: 'red',
      badgeLabel: 'URGENT • < 24H',
      countdown,
      badgeClasses: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/25',
      dotClasses: 'bg-rose-500 animate-pulse',
      accentBorderClasses: 'border-l-rose-500',
      cardRingClasses: 'border-rose-200/70',
    };
  }

  // Yellow: due within 24–72 hours
  if (diffMs <= 72 * 60 * 60 * 1000) {
    return {
      level: 'soon',
      rank: 2,
      colorKey: 'yellow',
      badgeLabel: 'DUE SOON',
      countdown,
      badgeClasses: 'bg-amber-50 text-amber-800 ring-1 ring-amber-600/25',
      dotClasses: 'bg-amber-500',
      accentBorderClasses: 'border-l-amber-500',
      cardRingClasses: 'border-amber-200/70',
    };
  }

  // Green: upcoming (> 72 hours)
  return {
    level: 'upcoming',
    rank: 3,
    colorKey: 'green',
    badgeLabel: 'UPCOMING',
    countdown,
    badgeClasses: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
    dotClasses: 'bg-emerald-500',
    accentBorderClasses: 'border-l-emerald-500',
    cardRingClasses: 'border-slate-200/90',
  };
}

/**
 * Sort notices by deadline urgency (soonest / most critical first).
 */
export function sortNoticesByUrgency(notices, nowMs = Date.now()) {
  return [...notices].sort((a, b) => {
    const aTime = a.deadline ? new Date(a.deadline).getTime() : Number.POSITIVE_INFINITY;
    const bTime = b.deadline ? new Date(b.deadline).getTime() : Number.POSITIVE_INFINITY;

    const aValid = !Number.isNaN(aTime);
    const bValid = !Number.isNaN(bTime);

    if (aValid && bValid) {
      if (aTime !== bTime) return aTime - bTime;
    } else if (aValid !== bValid) {
      return aValid ? -1 : 1;
    }

    const aUrgency = getUrgencyMeta(a.deadline, nowMs).rank;
    const bUrgency = getUrgencyMeta(b.deadline, nowMs).rank;
    if (aUrgency !== bUrgency) return aUrgency - bUrgency;

    if (Boolean(a.isChangeAlert) !== Boolean(b.isChangeAlert)) {
      return a.isChangeAlert ? -1 : 1;
    }

    const aCreated = new Date(a.createdAt || 0).getTime();
    const bCreated = new Date(b.createdAt || 0).getTime();
    return bCreated - aCreated;
  });
}
