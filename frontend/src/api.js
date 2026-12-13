import { toDateTimeLocalValue, toIsoDateTime } from './utils/urgency';

/**
 * Notice Radar API Client
 * ---------------------------------------------------------------------------
 * Single integration module for all backend communication.
 *
 * Switching to your live AWS API Gateway takes 1 line / 1 env var:
 *   - Recommended: Set VITE_API_BASE_URL in `.env` or AWS Amplify Env Vars
 *     (e.g. VITE_API_BASE_URL=https://xyz.execute-api.ap-south-1.amazonaws.com/prod)
 *   - Or hardcode API_BASE_URL below and set USE_MOCK_DATA = false.
 */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

// Default true when VITE_API_BASE_URL is empty so mock mode works out-of-the-box.
export const USE_MOCK_DATA = !API_BASE_URL;

export const API_CONFIG = {
  baseUrl: API_BASE_URL,
  useMockData: USE_MOCK_DATA,
};

export const DEFAULT_GROUPS = [
  'CSE-3A',
  'CSE-3B',
  'Robotics Club',
  'AI/ML Society',
  'Placement Cell',
  'Exam Cell',
];

export const SAMPLE_RAW_NOTICES = [
  {
    id: 'sample-change-alert',
    label: 'Venue & Time Change Alert (CSE-3A)',
    rawText:
      'URGENT UPDATE for CSE-3A: Today’s Operating Systems Lab Evaluation has been shifted from Lab-204 at 2:00 PM to Seminar Hall B at 4:30 PM due to server maintenance. Bring your signed lab records.',
  },
  {
    id: 'sample-urgent-deadline',
    label: 'Urgent Submission Deadline (Robotics Club)',
    rawText:
      'Robotics Club: Final prototype BOM & CAD submission deadline is tomorrow at 11:30 AM. Submit at Innovation Bay (Block C-102) before jury inspection.',
  },
  {
    id: 'sample-upcoming-placement',
    label: 'Upcoming Info Session (Placement Cell)',
    rawText:
      'Placement Cell Notice: Cloud Architecture Pre-Placement Talk for 3rd year students is scheduled 4 days from now at 10:00 AM in Auditorium Hall 1. Carry your college ID card.',
  },
];

const MOCK_STORAGE_KEY = 'notice_radar_mock_notices_v1';

const hoursFromNowIso = (hours) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

function createInitialMockNotices() {
  return [
    {
      id: 'nr-101',
      title: 'OS Lab Evaluation — Room & Time Changed',
      deadline: hoursFromNowIso(4.5),
      roomVenue: 'Seminar Hall B',
      targetGroup: 'CSE-3A',
      summary: 'Venue shifted due to scheduled lab server maintenance. Bring signed lab records.',
      isChangeAlert: true,
      oldDetails: {
        roomVenue: 'Lab-204',
        deadline: hoursFromNowIso(2),
      },
      newDetails: {
        roomVenue: 'Seminar Hall B',
        deadline: hoursFromNowIso(4.5),
      },
      reminderScheduled: true,
      seenCount: 18,
      seenBy: ['Riya (2205104)', 'Kabir (2205119)', 'Ananya (2205132)'],
      createdAt: hoursFromNowIso(-3),
    },
    {
      id: 'nr-102',
      title: 'Autonomous Rover Prototype Check-In',
      deadline: hoursFromNowIso(16),
      roomVenue: 'Robotics Bay, Block C-102',
      targetGroup: 'Robotics Club',
      summary: 'Final chassis & battery safety verification before regional qualifiers.',
      isChangeAlert: false,
      oldDetails: { roomVenue: '', deadline: '' },
      newDetails: { roomVenue: '', deadline: '' },
      reminderScheduled: true,
      seenCount: 11,
      seenBy: ['Dev (2205088)', 'Meera (2205147)'],
      createdAt: hoursFromNowIso(-5),
    },
    {
      id: 'nr-103',
      title: 'DBMS Mid-Sem Seating Plan — Updated Room',
      deadline: hoursFromNowIso(38),
      roomVenue: 'Lecture Theatre LT-302',
      targetGroup: 'Exam Cell',
      summary: 'Roll numbers 2205101–2205170 moved from LT-101 to LT-302.',
      isChangeAlert: true,
      oldDetails: {
        roomVenue: 'Lecture Theatre LT-101',
        deadline: hoursFromNowIso(36),
      },
      newDetails: {
        roomVenue: 'Lecture Theatre LT-302',
        deadline: hoursFromNowIso(38),
      },
      reminderScheduled: true,
      seenCount: 29,
      seenBy: ['Sahil (2205102)', 'Priya (2205121)'],
      createdAt: hoursFromNowIso(-8),
    },
    {
      id: 'nr-104',
      title: 'AWS Serverless & Bedrock Hands-On Jam',
      deadline: hoursFromNowIso(56),
      roomVenue: 'Auditorium Annex 2',
      targetGroup: 'AI/ML Society',
      summary: 'Bring laptops with AWS Academy sandbox access ready.',
      isChangeAlert: false,
      oldDetails: { roomVenue: '', deadline: '' },
      newDetails: { roomVenue: '', deadline: '' },
      reminderScheduled: true,
      seenCount: 9,
      seenBy: ['Ishaan (2205155)'],
      createdAt: hoursFromNowIso(-12),
    },
    {
      id: 'nr-105',
      title: 'Summer Internship Resume Verification Drive',
      deadline: hoursFromNowIso(118),
      roomVenue: 'Placement Seminar Room 1',
      targetGroup: 'Placement Cell',
      summary: 'Mandatory 1-page PDF verification for CSE-3A and CSE-3B pre-final batch.',
      isChangeAlert: false,
      oldDetails: { roomVenue: '', deadline: '' },
      newDetails: { roomVenue: '', deadline: '' },
      reminderScheduled: true,
      seenCount: 24,
      seenBy: ['Neha (2205109)', 'Arjun (2205115)'],
      createdAt: hoursFromNowIso(-20),
    },
  ];
}

function loadMockNotices() {
  try {
    const raw = localStorage.getItem(MOCK_STORAGE_KEY);
    if (!raw) {
      const seed = createInitialMockNotices();
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(normalizeNotice);
    }
  } catch {
    // Fallback cleanly if storage is blocked or corrupted
  }
  return createInitialMockNotices();
}

function saveMockNotices(notices) {
  try {
    localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(notices));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

export function resetMockNotices() {
  const seed = createInitialMockNotices();
  saveMockNotices(seed);
  return seed;
}

/**
 * Defensive normalizer so frontend works smoothly regardless of whether
 * the AWS Lambda returns nested `oldDetails`/`newDetails` or flat keys.
 */
export function normalizeNotice(item = {}) {
  const oldRoom =
    item.oldDetails?.roomVenue ??
    item.oldDetails?.room ??
    item.oldRoom ??
    item.previousRoom ??
    '';
  const oldDeadline =
    item.oldDetails?.deadline ??
    item.oldDetails?.dateTime ??
    item.oldDeadline ??
    item.previousDeadline ??
    '';

  const roomVenue = item.roomVenue ?? item.room ?? item.venue ?? item.location ?? 'TBA';
  const deadline = item.deadline ?? item.dueAt ?? item.deadlineAt ?? '';

  const newRoom =
    item.newDetails?.roomVenue ??
    item.newDetails?.room ??
    item.newRoom ??
    roomVenue;
  const newDeadline =
    item.newDetails?.deadline ??
    item.newDetails?.dateTime ??
    item.newDeadline ??
    deadline;

  const isChangeAlert = Boolean(
    item.isChangeAlert ??
      item.changeAlert ??
      (Boolean(oldRoom) || Boolean(oldDeadline)),
  );

  const seenBy = Array.isArray(item.seenBy) ? item.seenBy : [];
  const seenCount = Number.isFinite(Number(item.seenCount))
    ? Number(item.seenCount)
    : seenBy.length;

  return {
    id: String(item.id ?? item.noticeId ?? item._id ?? `nr-${Date.now()}`),
    title: String(item.title ?? 'Untitled Notice'),
    deadline,
    roomVenue: String(roomVenue),
    targetGroup: String(item.targetGroup ?? item.group ?? item.audience ?? 'CSE-3A'),
    summary: String(item.summary ?? item.description ?? item.details ?? ''),
    isChangeAlert,
    oldDetails: {
      roomVenue: String(oldRoom || ''),
      deadline: String(oldDeadline || ''),
    },
    newDetails: {
      roomVenue: String(newRoom || roomVenue || ''),
      deadline: String(newDeadline || deadline || ''),
    },
    reminderScheduled: Boolean(item.reminderScheduled ?? false),
    seenCount,
    seenBy,
    createdAt: item.createdAt ?? new Date().toISOString(),
  };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseTimeParts(text, fallbackHour = 17, fallbackMinute = 0) {
  const match12 = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (match12) {
    let hour = Number(match12[1]);
    const minute = Number(match12[2] || 0);
    const meridiem = match12[3].toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    return { hour, minute, matched: true };
  }

  const match24 = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (match24) {
    return { hour: Number(match24[1]), minute: Number(match24[2]), matched: true };
  }

  return { hour: fallbackHour, minute: fallbackMinute, matched: false };
}

function inferMockDeadline(text, preferLatestTime = false, preservePastTime = false) {
  const base = new Date();
  let daysOffset = 1;

  const daysAheadMatch = text.match(/\b(\d+)\s+days?\s+(?:from\s+now|later)\b/i);
  if (daysAheadMatch) {
    daysOffset = Math.max(1, Number(daysAheadMatch[1]));
  } else if (/\btoday\b|\btonight\b/i.test(text)) {
    daysOffset = 0;
  } else if (/\bday\s+after\s+tomorrow\b/i.test(text)) {
    daysOffset = 2;
  } else if (/\btomorrow\b/i.test(text)) {
    daysOffset = 1;
  }

  const timeMatches = [...text.matchAll(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi)];
  let timeText = text;
  if (timeMatches.length >= 2) {
    timeText = preferLatestTime ? timeMatches[timeMatches.length - 1][0] : timeMatches[0][0];
  }

  const { hour, minute, matched } = parseTimeParts(timeText, 17, 0);
  const target = new Date(base);
  target.setDate(target.getDate() + daysOffset);
  if (matched) {
    target.setHours(hour, minute, 0, 0);
    if (!preservePastTime && daysOffset === 0 && target.getTime() <= base.getTime()) {
      // Keep same-day current deadlines ahead when time already passed
      target.setTime(base.getTime() + 3 * 60 * 60 * 1000);
    }
  } else {
    target.setTime(base.getTime() + daysOffset * 24 * 60 * 60 * 1000);
    target.setHours(17, 0, 0, 0);
  }

  // Handle explicit YYYY-MM-DD
  const isoDate = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoDate) {
    target.setFullYear(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
  } else {
    // Handle DD/MM/YYYY or DD-MM-YYYY
    const dmy = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
    if (dmy) {
      target.setFullYear(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    }
  }

  return toDateTimeLocalValue(target);
}

function cleanVenue(raw = '') {
  return raw
    .replace(/\b(?:at|on|due\s+to|for|before)\b.*$/i, '')
    .replace(/[.,;]+$/, '')
    .trim();
}

function mockExtractNotice(rawText) {
  const text = rawText.trim();
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^forwarded/i.test(line));

  // 1. Target group extraction
  let targetGroup = 'CSE-3A';
  const branchMatch = text.match(
    /\b(CSE|IT|ECE|EEE|MECH|CIVIL|CSBS|AI&DS|AIDS)[-\s]?([1-8][A-Z]?)\b/i,
  );
  const knownClubMatch = text.match(
    /\b(Robotics Club|AI\/ML Society|Placement Cell|Exam Cell|Coding Club|IEEE|GDSC)\b/i,
  );
  const genericClubMatch = text.match(/\b([A-Z][A-Za-z0-9/& ]{2,24}\s+(?:Club|Society|Cell|Lab))\b/);

  if (branchMatch) {
    targetGroup = `${branchMatch[1].toUpperCase()}-${branchMatch[2].toUpperCase()}`;
  } else if (knownClubMatch) {
    targetGroup = knownClubMatch[1];
  } else if (genericClubMatch) {
    targetGroup = genericClubMatch[1].trim();
  }

  // 2. Change alert detection
  const isChangeAlert =
    /\b(rescheduled|postponed|preponed|shifted|moved|relocated|changed|updated|revised|venue change|room change|instead of|old\s*:|new\s*:)\b/i.test(
      text,
    );

  // 3. Old vs New room extraction
  const venuePattern =
    '(?:Room\\s*[A-Z0-9-]+|Lab[-\\s]?[A-Z0-9]+|LT[-\\s]?\\d+|Lecture\\s+Theatre\\s+[A-Z0-9-]+|Seminar\\s+Hall(?:\\s+[A-Z0-9-]+)?|Auditorium(?:\\s+[A-Za-z0-9-]+)?|Innovation\\s+Bay(?:\\s*\\([^)]+\\))?|Block\\s+[A-Z]-?\\d+|Online|Zoom|Google\\s+Meet)';
  const shiftVenueRegex = new RegExp(
    `(?:from|earlier\\s+(?:at|in))\\s+(${venuePattern})(?:\\s+at\\s+\\d{1,2}(?::\\d{2})?\\s*(?:am|pm))?\\s+to\\s+(${venuePattern})`,
    'i',
  );
  const shiftMatch = text.match(shiftVenueRegex);

  const explicitOldRoom = text.match(/old\s*(?:room|venue|location)\s*[:\-]\s*([^\n,;]+)/i);
  const explicitNewRoom = text.match(/new\s*(?:room|venue|location)\s*[:\-]\s*([^\n,;]+)/i);

  let oldRoom = '';
  let newRoom = '';

  if (shiftMatch) {
    oldRoom = cleanVenue(shiftMatch[1]);
    newRoom = cleanVenue(shiftMatch[2]);
  } else if (explicitOldRoom || explicitNewRoom) {
    oldRoom = cleanVenue(explicitOldRoom?.[1] || '');
    newRoom = cleanVenue(explicitNewRoom?.[1] || '');
  }

  const singleVenueMatch = text.match(new RegExp(`(${venuePattern})`, 'i'));
  const roomVenue = newRoom || cleanVenue(singleVenueMatch?.[1] || '') || 'To Be Announced';

  // 4. Old vs New time extraction
  const deadline = inferMockDeadline(text, isChangeAlert, false);
  let oldDeadline = '';
  if (isChangeAlert) {
    const timeMatches = [...text.matchAll(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi)];
    if (timeMatches.length >= 2) {
      oldDeadline = inferMockDeadline(text, false, true);
    } else {
      const explicitOldTime = text.match(/old\s*(?:date|time|deadline|schedule)\s*[:\-]\s*([^\n]+)/i);
      if (explicitOldTime) {
        oldDeadline = inferMockDeadline(explicitOldTime[1], false, true);
      }
    }
  }

  // 5. Crisp title extraction
  const firstLine = (lines[0] || 'Campus Notice Update')
    .replace(/^(?:urgent\s+update(?:\s+for[^:]+)?|notice|alert|update|subject|title)\s*[:\-]\s*/i, '')
    .trim();
  const title =
    firstLine.length > 76
      ? `${firstLine.slice(0, 73).replace(/\s+\S*$/, '')}...`
      : firstLine;

  return {
    title: title || `${targetGroup} Notice`,
    deadline,
    roomVenue,
    targetGroup,
    summary: text.length > 180 ? `${text.slice(0, 177)}...` : text,
    isChangeAlert,
    oldDetails: {
      roomVenue: isChangeAlert ? oldRoom : '',
      deadline: isChangeAlert ? oldDeadline : '',
    },
    newDetails: {
      roomVenue: isChangeAlert ? roomVenue : '',
      deadline: isChangeAlert ? deadline : '',
    },
  };
}

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    let message = errorText;
    try {
      message = JSON.parse(errorText).error || errorText;
    } catch {
      // not JSON, keep the plain text
    }
    throw new Error(message || `API request failed (${response.status})`);
  }

  return response.json();
}

/**
 * POST /notices/parse
 * Parses raw notice text into structured editable fields.
 */
export async function parseNotice(rawText) {
  if (!rawText || !rawText.trim()) {
    throw new Error('Please paste a notice before extracting.');
  }

  if (USE_MOCK_DATA) {
    await delay(480);
    return mockExtractNotice(rawText);
  }

  const data = await requestJson('/notices/parse', {
    method: 'POST',
    body: JSON.stringify({ rawText }),
  });

  const normalized = normalizeNotice(data.parsed || data.notice || data);
  return {
    title: normalized.title,
    deadline: toDateTimeLocalValue(normalized.deadline) || normalized.deadline,
    roomVenue: normalized.roomVenue,
    targetGroup: normalized.targetGroup,
    summary: normalized.summary,
    isChangeAlert: normalized.isChangeAlert,
    oldDetails: {
      roomVenue: normalized.oldDetails.roomVenue,
      deadline:
        toDateTimeLocalValue(normalized.oldDetails.deadline) ||
        normalized.oldDetails.deadline,
    },
    newDetails: {
      roomVenue: normalized.newDetails.roomVenue || normalized.roomVenue,
      deadline:
        toDateTimeLocalValue(normalized.newDetails.deadline) ||
        toDateTimeLocalValue(normalized.deadline) ||
        normalized.deadline,
    },
  };
}

/**
 * POST /notices/approve
 * Schedules reminder & publishes approved notice to the target group.
 */
export async function approveNotice(noticePayload) {
  const deadlineIso = toIsoDateTime(noticePayload.deadline);
  const oldDeadlineIso = noticePayload.oldDetails?.deadline
    ? toIsoDateTime(noticePayload.oldDetails.deadline)
    : '';
  const newDeadlineIso = noticePayload.isChangeAlert
    ? toIsoDateTime(noticePayload.newDetails?.deadline || noticePayload.deadline)
    : '';

  const payload = {
    title: noticePayload.title.trim(),
    deadline: deadlineIso,
    roomVenue: noticePayload.roomVenue.trim() || 'TBA',
    targetGroup: noticePayload.targetGroup.trim() || 'CSE-3A',
    summary: (noticePayload.summary || '').trim(),
    isChangeAlert: Boolean(noticePayload.isChangeAlert),
    oldDetails: noticePayload.isChangeAlert
      ? {
          roomVenue: (noticePayload.oldDetails?.roomVenue || '').trim(),
          deadline: oldDeadlineIso,
        }
      : { roomVenue: '', deadline: '' },
    newDetails: noticePayload.isChangeAlert
      ? {
          roomVenue: (
            noticePayload.newDetails?.roomVenue ||
            noticePayload.roomVenue ||
            ''
          ).trim(),
          deadline: newDeadlineIso,
        }
      : { roomVenue: '', deadline: '' },
    rawText: (noticePayload.rawText || '').trim(),
    crCode: (noticePayload.crCode || '').trim(),
  };

  if (USE_MOCK_DATA) {
    await delay(350);
    const created = normalizeNotice({
      ...payload,
      id: `nr-${Date.now()}`,
      reminderScheduled: true,
      seenCount: 0,
      seenBy: [],
      createdAt: new Date().toISOString(),
    });
    const current = loadMockNotices();
    const updated = [created, ...current];
    saveMockNotices(updated);
    return created;
  }

  const data = await requestJson('/notices/approve', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return normalizeNotice(data.notice || data);
}

/**
 * GET /notices
 * Fetches published notices (optionally scoped by group filter).
 */
export async function fetchNotices(groups = []) {
  if (USE_MOCK_DATA) {
    await delay(180);
    const all = loadMockNotices();
    if (!groups || groups.length === 0) return all;
    const groupSet = new Set(groups);
    return all.filter((n) => groupSet.has(n.targetGroup));
  }

  const query =
    Array.isArray(groups) && groups.length > 0
      ? `?groups=${encodeURIComponent(groups.join(','))}`
      : '';
  const data = await requestJson(`/notices${query}`, { method: 'GET' });
  const list = Array.isArray(data) ? data : data.notices || data.items || [];
  return list.map(normalizeNotice);
}

/**
 * POST /notices/{id}/seen
 * Marks a notice as seen by the student viewer and returns updated seen counts/list.
 */
export async function markNoticeSeen(id, viewer = 'You (Student)') {
  if (!id) {
    throw new Error('Notice ID is required to mark as seen.');
  }

  if (USE_MOCK_DATA) {
    await delay(180);
    const current = loadMockNotices();
    let updatedNotice = null;

    const next = current.map((notice) => {
      if (notice.id !== id) return notice;
      const alreadySeen = notice.seenBy.includes(viewer);
      const nextSeenBy = alreadySeen ? notice.seenBy : [...notice.seenBy, viewer];
      const nextSeenCount = alreadySeen ? notice.seenCount : notice.seenCount + 1;
      updatedNotice = {
        ...notice,
        seenBy: nextSeenBy,
        seenCount: nextSeenCount,
      };
      return updatedNotice;
    });

    saveMockNotices(next);
    if (!updatedNotice) {
      throw new Error(`Notice ${id} not found.`);
    }
    return updatedNotice;
  }

  const data = await requestJson(`/notices/${encodeURIComponent(id)}/seen`, {
    method: 'POST',
    body: JSON.stringify({ viewer }),
  });

  const payload = data.notice || data;
  return {
    id: String(payload.id ?? id),
    seenCount: payload.seenCount,
    seenBy: Array.isArray(payload.seenBy) ? payload.seenBy : undefined,
  };
}
