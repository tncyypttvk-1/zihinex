import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  PinColorKey,
  PinItem,
  PinLocation,
  PriorityLevel,
} from '../types/zihinex';
import {
  calendarDisplayDescription,
  calendarDisplayTitle,
  isCalendarMaskedPin,
} from './formatters';
import { matchFallbackIstanbulPlace } from './parser';

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.readonly',
];

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

// Flag to indicate if we are in the middle of a sign-in flow.
let isSigningIn = false;
// Cache the access token in memory ONLY (never in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Calendar erişim belirteci alınamadı.');
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: unknown) {
    console.error('Google Sign-In hatası:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getCurrentGoogleUser = (): User | null => {
  return auth.currentUser;
};

export const logoutGoogle = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

export interface GoogleCalendarRawEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  colorId?: string;
  htmlLink?: string;
  hangoutLink?: string;
  conferenceData?: unknown;
  status?: string;
  start?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  attendees?: Array<{
    email?: string;
    displayName?: string;
    self?: boolean;
  }>;
  recurrence?: string[];
  recurringEventId?: string;
  originalStartTime?: {
    dateTime?: string;
    date?: string;
  };
}

/**
 * Maps a Google Calendar event colorId ("1" through "11") to the nearest Zihinex palette color.
 */
export function mapGoogleColorIdToPinColor(
  colorId?: string | null
): PinColorKey | null {
  if (!colorId) return null;
  switch (String(colorId).trim()) {
    case '1': // Lavender
    case '3': // Grape
      return 'mor';
    case '2': // Sage
    case '10': // Basil
      return 'yesil';
    case '4': // Flamingo
      return 'pembe';
    case '5': // Banana
      return 'sari';
    case '6': // Tangerine
      return 'turuncu';
    case '7': // Peacock
    case '9': // Blueberry
      return 'mavi';
    case '8': // Graphite
      return 'gri';
    case '11': // Tomato
      return 'kirmizi';
    default:
      return null;
  }
}

const MEETING_URL_REGEX =
  /https?:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us|teams\.microsoft\.com|teams\.live\.com)\/\S+/i;

/**
 * Checks if a raw Google Calendar event or PinItem has a meeting link or conference data.
 */
export function hasMeetingLinkOrConference(input: {
  hangoutLink?: string | null;
  conferenceData?: unknown;
  location?: string | null;
  description?: string | null;
  summary?: string | null;
  konumTur?: string | null;
  baglantiUrl?: string | null;
}): boolean {
  if (input.hangoutLink && input.hangoutLink.trim().length > 0) return true;
  if (input.conferenceData && typeof input.conferenceData === 'object') {
    return true;
  }
  if (input.konumTur === 'cevrimici') return true;
  if (input.baglantiUrl && input.baglantiUrl.trim().length > 0) return true;
  const combined = `${input.location || ''} ${input.description || ''} ${
    input.summary || ''
  }`;
  return MEETING_URL_REGEX.test(combined);
}

/**
 * Rule 3: Type determination order (only for typeSource: "auto"):
 * 1. Meeting link (hangoutLink, conferenceData, or Meet/Zoom/Teams URL) OR at least 1 attendee (excluding self) -> 'toplanti' (even if all-day)
 * 2. Otherwise -> 'etkinlik'
 */
export function determineGoogleAutoPinType(input: {
  hangoutLink?: string | null;
  conferenceData?: unknown;
  location?: string | null;
  description?: string | null;
  summary?: string | null;
  konumTur?: string | null;
  baglantiUrl?: string | null;
  nonSelfAttendeeCount: number;
}): 'toplanti' | 'etkinlik' {
  if (hasMeetingLinkOrConference(input) || input.nonSelfAttendeeCount >= 1) {
    return 'toplanti';
  }
  return 'etkinlik';
}

/**
 * Extracts an explicit !p1 / !p2 / !p3 priority tag from title/description if present.
 */
export function extractExplicitPriorityTag(text: string): PriorityLevel | null {
  if (!text) return null;
  if (/(?:^|\s|\b)(?:!p1|\[p1\]|!acil)(?:\b|\s|$)/i.test(text)) {
    return 'P1';
  }
  if (/(?:^|\s|\b)(?:!p2|\[p2\]|!önemli|!onemli)(?:\b|\s|$)/i.test(text)) {
    return 'P2';
  }
  if (/(?:^|\s|\b)(?:!p3|\[p3\]|!düşük|!dusuk)(?:\b|\s|$)/i.test(text)) {
    return 'P3';
  }
  return null;
}

/**
 * Merges a freshly fetched Google Calendar PinItem with an existing local PinItem,
 * strictly preserving any user or tag preferences (typeSource: 'user', prioritySource: 'user' | 'tag', colorSource: 'user')
 * as well as local Zihinex countdown settings.
 */
export function mergeGoogleSyncedPin(
  existing: PinItem | undefined,
  incoming: PinItem
): PinItem {
  if (!existing) {
    return incoming;
  }

  const preserveType = existing.typeSource === 'user';
  const preservePriority =
    existing.prioritySource === 'user' || existing.prioritySource === 'tag';
  const preserveColor = existing.colorSource === 'user';

  const mergedTip = preserveType ? existing.tip : incoming.tip;
  const mergedTypeSource = preserveType ? 'user' : incoming.typeSource || 'auto';
  const mergedEmoji = preserveType ? existing.emoji : incoming.emoji;

  const mergedOncelik = preservePriority ? existing.oncelik : incoming.oncelik;
  const mergedPrioritySource = preservePriority
    ? existing.prioritySource
    : incoming.prioritySource || 'auto';

  const mergedColor = preserveColor
    ? existing.color ?? null
    : incoming.color ?? null;
  const mergedColorSource = preserveColor
    ? 'user'
    : incoming.colorSource || 'auto';

  return {
    ...incoming,
    tip: mergedTip,
    typeSource: mergedTypeSource,
    color: mergedColor,
    colorSource: mergedColorSource,
    emoji: mergedEmoji,
    oncelik: mergedOncelik,
    prioritySource: mergedPrioritySource,
    durum: existing.durum,
    olusturma: existing.olusturma || incoming.olusturma,
    countdown: existing.countdown || incoming.countdown,
    geri_sayim: existing.geri_sayim || incoming.geri_sayim,
    hatirlatma_dk:
      existing.hatirlatma_dk !== undefined
        ? existing.hatirlatma_dk
        : incoming.hatirlatma_dk,
    tekrar_istisnalari: {
      ...(incoming.tekrar_istisnalari || {}),
      ...(existing.tekrar_istisnalari || {}),
    },
    tekrar: incoming.tekrar
      ? {
          ...incoming.tekrar,
          istisnalar: {
            ...(incoming.tekrar.istisnalar || {}),
            ...(existing.tekrar?.istisnalar || {}),
          },
        }
      : existing.tekrar,
    dataVersion: 4,
  };
}

/**
 * Helper to resolve location from a Google Calendar event into Zihinex's PinLocation,
 * including automatic Istanbul place matching so physical events appear on the map.
 */
async function resolveEventLocation(
  rawEvent: GoogleCalendarRawEvent
): Promise<PinLocation> {
  const locText = (rawEvent.location || '').trim();
  const hangoutUrl = (rawEvent.hangoutLink || '').trim();

  if (
    hangoutUrl ||
    Boolean(rawEvent.conferenceData) ||
    MEETING_URL_REGEX.test(locText)
  ) {
    const urlMatch = locText.match(/https?:\/\/\S+/i);
    return {
      tur: 'cevrimici',
      metin: locText || 'Google Meet Toplantısı',
      baglanti_url: hangoutUrl || (urlMatch ? urlMatch[0] : undefined),
    };
  }

  if (!locText) {
    return {
      tur: 'yok',
      metin: '',
    };
  }

  // First check fast deterministic Istanbul landmarks
  const localMatch = matchFallbackIstanbulPlace(locText);
  if (localMatch && localMatch.matched && localMatch.location) {
    return {
      tur: 'fiziksel',
      metin: localMatch.displayName || locText,
      koordinat: localMatch.location,
      place_id: localMatch.placeId,
    };
  }

  // Try server-side Google Maps Places API (New) lookup
  try {
    const res = await fetch('/api/places-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: locText }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (data.place?.matched && data.place?.location) {
        return {
          tur: 'fiziksel',
          metin: data.place.displayName || locText,
          koordinat: data.place.location,
          place_id: data.place.placeId,
        };
      }
    }
  } catch {
    // Fallback if offline
  }

  return {
    tur: 'fiziksel',
    metin: locText,
    bulunamadi: true,
  };
}

/**
 * Fetches events from the user's primary Google Calendar and converts them into Zihinex PinItems.
 */
export async function fetchGoogleCalendarEventsAsPins(
  timeMinIso: string,
  timeMaxIso: string
): Promise<PinItem[]> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('NEED_AUTH');
  }

  const params = new URLSearchParams({
    timeMin: new Date(timeMinIso).toISOString(),
    timeMax: new Date(timeMaxIso).toISOString(),
    singleEvents: 'false',
    showDeleted: 'true',
    maxResults: '150',
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new Error('NEED_AUTH');
  }

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message || `Google Calendar API hatası (${res.status})`
    );
  }

  const data = await res.json();
  const items: GoogleCalendarRawEvent[] = Array.isArray(data.items)
    ? data.items
    : [];

  const nowIso = new Date().toISOString();
  const mappedPinsById = new Map<string, PinItem>();
  const pendingExceptionsByMasterId = new Map<
    string,
    Record<string, { durum?: 'tamamlandı' | 'atlandı'; yeniSaat?: string }>
  >();

  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFmt = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  // First pass: collect any exception instances (cancelled or modified occurrences of a recurring event)
  for (const ev of items) {
    if (!ev.recurringEventId) continue;
    const origIso =
      ev.originalStartTime?.dateTime ||
      (ev.originalStartTime?.date
        ? `${ev.originalStartTime.date}T00:00:00+03:00`
        : null);
    if (!origIso) continue;
    const origDateKey = dateFmt.format(new Date(origIso));
    const excMap = pendingExceptionsByMasterId.get(ev.recurringEventId) || {};

    if (ev.status === 'cancelled') {
      excMap[origDateKey] = { durum: 'atlandı' };
    } else if (ev.start?.dateTime) {
      const newHHmm = timeFmt.format(new Date(ev.start.dateTime));
      excMap[origDateKey] = { yeniSaat: newHHmm };
    }
    pendingExceptionsByMasterId.set(ev.recurringEventId, excMap);
  }

  // Second pass: build single PinItems for master and standalone events
  for (const ev of items) {
    if (ev.recurringEventId) continue; // Handled as exception on master recurring event
    if (ev.status === 'cancelled') continue;
    const summary = (ev.summary || 'Adsız Google Takvim Etkinliği').trim();
    const desc = (ev.description || '').trim();

    // All-day events use endExclusive 00:00:00+03:00 (Google's end.date is already exclusive)
    const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
    const startIso = ev.start?.dateTime
      ? ev.start.dateTime
      : ev.start?.date
      ? `${ev.start.date}T00:00:00+03:00`
      : null;
    const endIso = ev.end?.dateTime
      ? ev.end.dateTime
      : ev.end?.date
      ? `${ev.end.date}T00:00:00+03:00`
      : isAllDay && ev.start?.date
      ? (() => {
          const [y, m, d] = ev.start.date.split('-').map(Number);
          const dt = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
          const pad = (n: number) => String(n).padStart(2, '0');
          return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(
            dt.getUTCDate()
          )}T00:00:00+03:00`;
        })()
      : null;

    if (!startIso) continue;

    // Extract RRULE from recurrence array if present (Madde 10)
    let rruleStr: string | null = null;
    if (Array.isArray(ev.recurrence)) {
      const rruleLine = ev.recurrence.find((line) =>
        line.toUpperCase().startsWith('RRULE:')
      );
      if (rruleLine) {
        rruleStr = rruleLine.replace(/^RRULE:/i, '').trim();
      }
    }

    const tagMatches = `${summary} ${desc}`.match(
      /#([a-zA-Z0-9ığüşöçİĞÜŞÖÇ/_-]+)/g
    );
    const extractedTags = tagMatches
      ? Array.from(
          new Set(
            tagMatches
              .map((t) => t.slice(1).toLocaleLowerCase('tr-TR'))
              .filter((t) => t !== 'google-takvim' && t !== 'google_takvim')
          )
        )
      : [];

    // Explicit !p1 / !p2 / !p3 tag -> prioritySource: 'tag', otherwise null ('auto')
    const explicitPriority = extractExplicitPriorityTag(`${summary} ${desc}`);
    const oncelik: PriorityLevel | null = explicitPriority;
    const prioritySource = explicitPriority ? 'tag' : 'auto';

    // Non-self attendees
    const nonSelfAttendees = (ev.attendees || []).filter(
      (a) => !a.self && Boolean(a.displayName || a.email)
    );
    const attendees = nonSelfAttendees
      .map((a) => a.displayName || a.email || '')
      .filter(Boolean)
      .slice(0, 6);

    const konum = await resolveEventLocation(ev);
    const autoTip = determineGoogleAutoPinType({
      hangoutLink: ev.hangoutLink,
      conferenceData: ev.conferenceData,
      location: ev.location,
      description: desc,
      summary,
      konumTur: konum.tur,
      baglantiUrl: konum.baglanti_url,
      nonSelfAttendeeCount: nonSelfAttendees.length,
    });

    const mappedColor = mapGoogleColorIdToPinColor(ev.colorId);
    const exceptionsForMaster = pendingExceptionsByMasterId.get(ev.id) || {};

    mappedPinsById.set(ev.id, {
      id: `gcal-${ev.id}`,
      tip: autoTip,
      typeSource: 'auto',
      color: mappedColor,
      colorSource: 'auto',
      emoji:
        konum.tur === 'cevrimici'
          ? '💻'
          : autoTip === 'toplanti'
          ? '📅'
          : '🗓️',
      baslik: summary,
      durum: 'aktif',
      olusturma: nowIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: startIso,
        bitis: endIso,
        tum_gun: isAllDay,
      },
      konum,
      kisiler: attendees,
      etiketler: extractedTags,
      oncelik,
      prioritySource,
      not: desc,
      not_bloklari: desc
        ? desc.split('\n').map((line, idx) => ({
            id: `blk-gcal-${ev.id}-${idx}`,
            tip: 'paragraf',
            icerik: line,
          }))
        : [{ id: `blk-gcal-${ev.id}-0`, tip: 'paragraf', icerik: '' }],
      countdown: {
        enabled: false,
        startedAt: null,
        reminders: {
          week: true,
          threeDays: true,
          oneDay: true,
          morning: true,
          oneHour: true,
          dailyLast7: false,
        },
        morningTime: '08:00',
        explicit: false,
      },
      geri_sayim: {
        goster: false,
        baslangic: null,
      },
      hatirlatma_dk: isAllDay ? null : 10,
      tekrar: rruleStr
        ? { rrule: rruleStr, istisnalar: exceptionsForMaster }
        : null,
      rrule: rruleStr,
      tekrar_istisnalari: exceptionsForMaster,
      ham_metin: null,
      kaynak: 'google_calendar',
      google_calendar_event_id: ev.id,
      google_calendar_html_link: ev.htmlLink || null,
      google_calendar_senkron_zamani: nowIso,
      dataVersion: 4,
    });
  }

  return Array.from(mappedPinsById.values());
}

function buildGoogleCalendarEventPayload(pin: PinItem) {
  const startIso = pin.zaman.baslangic || new Date().toISOString();
  const startMs = new Date(startIso).getTime();
  const endIso =
    pin.zaman.bitis && new Date(pin.zaman.bitis).getTime() > startMs
      ? pin.zaman.bitis
      : new Date(startMs + 60 * 60 * 1000).toISOString();

  const masked = isCalendarMaskedPin(pin);
  const displayTitle = calendarDisplayTitle(pin);

  const tagStr =
    !masked && pin.etiketler.length > 0
      ? `\n\nEtiketler: ${pin.etiketler.map((t) => `#${t}`).join(' ')}`
      : '';
  const peopleStr =
    !masked && pin.kisiler.length > 0
      ? `\nKatılımcılar: ${pin.kisiler.join(', ')}`
      : '';
  const priorityStr =
    !masked && pin.oncelik ? `\n[Zihinex Öncelik: ${pin.oncelik}]` : '';

  const baseDesc = calendarDisplayDescription(pin);
  const description = masked
    ? ''
    : `${baseDesc}${peopleStr}${tagStr}${priorityStr}`.trim();

  const rruleClean = (pin.rrule || pin.tekrar?.rrule || '')
    .trim()
    .replace(/^RRULE:/i, '');

  return {
    summary: masked ? displayTitle : `${pin.emoji} ${displayTitle}`.trim(),
    location:
      masked ? undefined : pin.konum.baglanti_url || pin.konum.metin || undefined,
    description,
    start: {
      dateTime: new Date(startIso).toISOString(),
      timeZone: 'Europe/Istanbul',
    },
    end: {
      dateTime: new Date(endIso).toISOString(),
      timeZone: 'Europe/Istanbul',
    },
    ...(rruleClean ? { recurrence: [`RRULE:${rruleClean}`] } : {}),
  };
}

/**
 * Creates a new event in the user's primary Google Calendar.
 */
export async function createEventInGoogleCalendar(pin: PinItem): Promise<{
  eventId: string;
  htmlLink: string | null;
}> {
  const token = await getAccessToken();
  if (!token) throw new Error('NEED_AUTH');

  const payload = buildGoogleCalendarEventPayload(pin);
  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new Error('NEED_AUTH');
  }

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message ||
        `Google Calendar etkinlik oluşturma hatası (${res.status})`
    );
  }

  const created = await res.json();
  return {
    eventId: created.id,
    htmlLink: created.htmlLink || null,
  };
}

/**
 * Updates an existing event in the user's primary Google Calendar.
 * Caller MUST show an explicit confirmation dialog before invoking this function.
 */
export async function updateEventInGoogleCalendar(
  eventId: string,
  pin: PinItem
): Promise<{
  eventId: string;
  htmlLink: string | null;
}> {
  const token = await getAccessToken();
  if (!token) throw new Error('NEED_AUTH');

  const payload = buildGoogleCalendarEventPayload(pin);
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(
      eventId
    )}`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new Error('NEED_AUTH');
  }

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message ||
        `Google Calendar etkinlik güncelleme hatası (${res.status})`
    );
  }

  const updated = await res.json();
  return {
    eventId: updated.id,
    htmlLink: updated.htmlLink || null,
  };
}

/**
 * Deletes an event from the user's primary Google Calendar.
 * Caller MUST show an explicit confirmation dialog before invoking this function.
 */
export async function deleteEventFromGoogleCalendar(
  eventId: string
): Promise<void> {
  const token = await getAccessToken();
  if (!token) throw new Error('NEED_AUTH');

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(
      eventId
    )}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new Error('NEED_AUTH');
  }

  if (!res.ok && res.status !== 404 && res.status !== 410) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message ||
        `Google Calendar etkinlik silme hatası (${res.status})`
    );
  }
}
