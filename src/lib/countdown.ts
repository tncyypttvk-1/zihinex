import { useEffect, useState } from 'react';
import {
  CountdownConfig,
  CountdownReminders,
  PinItem,
} from '../types/zihinex';
import {
  isRecurringPin,
  resolveRecurringCountdownOccurrence,
} from './recurrence';

export const ISTANBUL_TIMEZONE = 'Europe/Istanbul';

export type CountdownTone = 'neutral' | 'warning' | 'critical' | 'past';

export type CountdownPureState = 'upcoming' | 'ongoing' | 'past';

export interface CountdownResult {
  label: string;
  tone: CountdownTone;
  state: CountdownPureState;
}

export type CountdownStateType =
  | 'normal'
  | 'uyari_24s'
  | 'kritik_1s'
  | 'devam_ediyor'
  | 'gecikti'
  | 'gecti';

export type CountdownReminderType =
  | 'week'
  | 'threeDays'
  | 'oneDay'
  | 'morning'
  | 'oneHour'
  | 'dailyLast7'
  | string;

export interface ComputedCountdown {
  pin: PinItem;
  label: string;
  tone: CountdownTone;
  pureState: CountdownPureState;
  state: CountdownStateType;
  diffMs: number; // Positive = remaining to startAt, Negative = elapsed
  formattedTimer: string; // Same as label
  shortBadge: string; // Same as label
  progress: number; // 0 to 1
  progressPercent: number; // 0 to 100
  sortWeight: number;
  targetStartIso: string;
  targetEndIso: string;
}

export type CountdownReminderPreset = 'varsayilan' | 'sinav' | 'yok';

export const DEFAULT_COUNTDOWN_REMINDERS: CountdownReminders = {
  week: true,
  threeDays: true,
  oneDay: true,
  morning: true,
  oneHour: true,
  dailyLast7: false,
};

export function getRemindersForPreset(
  preset: CountdownReminderPreset
): CountdownReminders {
  if (preset === 'sinav') {
    return {
      week: true,
      threeDays: true,
      oneDay: true,
      morning: true,
      oneHour: true,
      dailyLast7: false,
    };
  }
  if (preset === 'yok') {
    return {
      week: false,
      threeDays: false,
      oneDay: false,
      morning: false,
      oneHour: false,
      dailyLast7: false,
    };
  }
  // 'varsayilan': 1 gün önce + 1 saat önce
  return {
    week: false,
    threeDays: false,
    oneDay: true,
    morning: false,
    oneHour: true,
    dailyLast7: false,
  };
}

export function createDefaultCountdownConfig(
  enabled: boolean = false,
  startedAt: string | null = null,
  overrides?: Partial<CountdownReminders>,
  morningTime: string = '08:00'
): CountdownConfig {
  return {
    enabled,
    startedAt: enabled ? startedAt || new Date().toISOString() : startedAt,
    reminders: {
      ...DEFAULT_COUNTDOWN_REMINDERS,
      ...(overrides || {}),
    },
    morningTime: morningTime || '08:00',
    explicit: enabled,
  };
}

/**
 * Helper to toggle or update a countdown config while strictly preserving startedAt
 * when already enabled (Aşama A Madde 1 & 2: "startedAt = sayacın AÇILDIĞI an;
 * hedef tarih değişirse startedAt değişmez, oran yeniden hesaplanır").
 */
export function updateCountdownState(
  prev: CountdownConfig | undefined | null,
  nextEnabled: boolean,
  nowIso: string = new Date().toISOString(),
  reminderOverrides?: Partial<CountdownReminders>,
  morningTimeOverride?: string
): CountdownConfig {
  const wasEnabled = Boolean(prev?.enabled);
  const preservedStartedAt =
    nextEnabled && wasEnabled && prev?.startedAt
      ? prev.startedAt
      : nextEnabled
      ? prev?.startedAt || nowIso
      : prev?.startedAt || null;

  return {
    enabled: nextEnabled,
    startedAt: preservedStartedAt,
    reminders: {
      ...(prev?.reminders || DEFAULT_COUNTDOWN_REMINDERS),
      ...(reminderOverrides || {}),
    },
    morningTime: morningTimeOverride || prev?.morningTime || '08:00',
    explicit: nextEnabled,
  };
}

/**
 * Aşama B Madde 8:
 * Hatırlatma geçmişi anahtarı: `${kayıtId} | ${tekrarBaşlangıçISO} | ${hatırlatmaTürü}`.
 */
export function buildReminderHistoryKey(
  recordId: string,
  occurrenceStartAtIso: string,
  reminderType: CountdownReminderType
): string {
  return `${recordId} | ${occurrenceStartAtIso} | ${reminderType}`;
}

export function parseReminderHistoryKey(key: string): {
  recordId: string;
  occurrenceStartAtIso: string;
  reminderType: string;
} | null {
  const parts = key.split(' | ');
  if (parts.length < 3) return null;
  return {
    recordId: parts[0],
    occurrenceStartAtIso: parts[1],
    reminderType: parts.slice(2).join(' | '),
  };
}

function toTimestampMs(val: Date | string | number | null | undefined): number {
  if (val === null || val === undefined) return Number.NaN;
  if (typeof val === 'number') return val;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return new Date(`${val.trim()}T00:00:00+03:00`).getTime();
  }
  return new Date(val).getTime();
}

const istanbulDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ISTANBUL_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Returns the YYYY-MM-DD calendar date string in Europe/Istanbul timeZone.
 */
export function getIstanbulDateString(
  val: Date | string | number
): string {
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  const ms = toTimestampMs(val);
  if (Number.isNaN(ms)) return '';
  return istanbulDateFormatter.format(new Date(ms));
}

export function addIstanbulCalendarDays(
  dateKey: string,
  daysToAdd: number
): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(
    dt.getUTCDate()
  )}`;
}

/**
 * Normalizes all-day event bounds to the canonical endExclusive model (Revision #2):
 * - Start: startDate 00:00:00+03:00 (Europe/Istanbul)
 * - End (endExclusive): endDate 00:00:00+03:00 (Europe/Istanbul).
 *   If endAt is omitted or falls on the same calendar day as startDate, endExclusive defaults to startDate + 1 day at 00:00:00+03:00.
 */
export function normalizeAllDayBounds(
  startAt: Date | string | number,
  endAt?: Date | string | number | null
): {
  startDateKey: string;
  endExclusiveDateKey: string;
  startIso: string;
  endExclusiveIso: string;
  startMs: number;
  endExclusiveMs: number;
} {
  const startDateKey = getIstanbulDateString(startAt);
  if (!startDateKey) {
    return {
      startDateKey: '',
      endExclusiveDateKey: '',
      startIso: '',
      endExclusiveIso: '',
      startMs: Number.NaN,
      endExclusiveMs: Number.NaN,
    };
  }

  const rawEndDateKey =
    endAt !== null && endAt !== undefined ? getIstanbulDateString(endAt) : '';
  const endExclusiveDateKey =
    rawEndDateKey && rawEndDateKey > startDateKey
      ? rawEndDateKey
      : addIstanbulCalendarDays(startDateKey, 1);

  const startIso = `${startDateKey}T00:00:00+03:00`;
  const endExclusiveIso = `${endExclusiveDateKey}T00:00:00+03:00`;

  return {
    startDateKey,
    endExclusiveDateKey,
    startIso,
    endExclusiveIso,
    startMs: new Date(startIso).getTime(),
    endExclusiveMs: new Date(endExclusiveIso).getTime(),
  };
}

/**
 * Computes the calendar day difference (targetDate - nowDate) in Europe/Istanbul,
 * ignoring time of day (Aşama A Madde 3: "TAKVİM GÜNÜ farkı: hedef günün tarihi − bugünün tarihi, saat dikkate alınmaz").
 */
export function getIstanbulCalendarDayDiff(
  now: Date | string | number,
  target: Date | string | number
): number {
  const nowStr = getIstanbulDateString(now);
  const targetStr = getIstanbulDateString(target);
  if (!nowStr || !targetStr) return 0;

  const [nY, nM, nD] = nowStr.split('-').map(Number);
  const [tY, tM, tD] = targetStr.split('-').map(Number);

  const nowUtcMidnight = Date.UTC(nY, nM - 1, nD);
  const targetUtcMidnight = Date.UTC(tY, tM - 1, tD);

  return Math.round((targetUtcMidnight - nowUtcMidnight) / 86_400_000);
}

/**
 * Aşama A Madde 3 + Tüm Gün (endExclusive) Kuralı:
 * Tek bir saf fonksiyon: getCountdown(now, startAt, endAt, isAllDay) → { label, tone, state }
 * - Tüm gün (isAllDay = true) etkinlikleri:
 *   - Bitiş sınırı endExclusive = end.date günü 00:00 (Europe/Istanbul).
 *   - now >= endExclusive → "Geçti", tone: "past", state: "past"
 *   - startAt (00:00) <= now < endExclusive → "Bugün", tone: "critical", state: "ongoing"
 *   - 1 takvim günü önce → "Yarın", tone: "warning", state: "upcoming"
 *   - >= 2 takvim günü önce → "X gün" (X > 7 → "neutral", 1 <= X <= 7 → "warning")
 *   - Saat ve dakika formatı kullanılmaz.
 * - Saatli (isAllDay = false) etkinlikler:
 *   - now >= endAt ve startAt < endAt değilse/geçtiyse → "Geçti", tone: "past"
 *   - startAt <= now < endAt → "Şu an", tone: "critical"
 *   - kalan < 1 dk → "<1 dk", tone: "critical"
 *   - kalan < 60 dk → "X dk" (aşağı yuvarla), tone: "critical"
 *   - kalan < 24 saat → "X saat" (aşağı yuvarla), tone: "critical"
 *   - kalan >= 24 saat → "X gün", X = TAKVİM GÜNÜ farkı
 *       X > 7 → tone: "neutral"; 1 ≤ X ≤ 7 → tone: "warning"
 */
export function getCountdown(
  now: Date | string | number,
  startAt: Date | string | number,
  endAt?: Date | string | number | null,
  isAllDay: boolean = false
): CountdownResult {
  const nowMs = toTimestampMs(now);
  if (Number.isNaN(nowMs)) {
    return { label: 'Geçti', tone: 'past', state: 'past' };
  }

  if (isAllDay) {
    const bounds = normalizeAllDayBounds(startAt, endAt);
    if (Number.isNaN(bounds.startMs) || Number.isNaN(bounds.endExclusiveMs)) {
      return { label: 'Geçti', tone: 'past', state: 'past' };
    }

    if (nowMs >= bounds.endExclusiveMs) {
      return {
        label: 'Geçti',
        tone: 'past',
        state: 'past',
      };
    }

    if (nowMs >= bounds.startMs && nowMs < bounds.endExclusiveMs) {
      return {
        label: 'Bugün',
        tone: 'critical',
        state: 'ongoing',
      };
    }

    const dayDiff = getIstanbulCalendarDayDiff(nowMs, bounds.startMs);
    if (dayDiff <= 0) {
      return {
        label: 'Bugün',
        tone: 'critical',
        state: 'ongoing',
      };
    }
    if (dayDiff === 1) {
      return {
        label: 'Yarın',
        tone: 'warning',
        state: 'upcoming',
      };
    }

    const tone: CountdownTone = dayDiff > 7 ? 'neutral' : 'warning';
    return {
      label: `${dayDiff} gün`,
      tone,
      state: 'upcoming',
    };
  }

  const startMs = toTimestampMs(startAt);
  const rawEndMs = toTimestampMs(endAt);

  // Hedef zaman = kaydın başlangıcı (startAt), bitiş = endAt (yoksa startAt).
  const effectiveEndMs =
    !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? rawEndMs : startMs;

  if (Number.isNaN(startMs)) {
    return { label: 'Geçti', tone: 'past', state: 'past' };
  }

  // startAt <= now < endAt -> "Şu an", tone: "critical"
  if (startMs < effectiveEndMs && nowMs >= startMs && nowMs < effectiveEndMs) {
    return {
      label: 'Şu an',
      tone: 'critical',
      state: 'ongoing',
    };
  }

  // now >= endAt -> "Geçti", tone: "past"
  if (nowMs >= effectiveEndMs) {
    return {
      label: 'Geçti',
      tone: 'past',
      state: 'past',
    };
  }

  // Remaining time until startAt (now < startAt)
  const remainingMs = startMs - nowMs;

  // kalan < 1 dk -> "<1 dk", tone: "critical"
  if (remainingMs < 60_000) {
    return {
      label: '<1 dk',
      tone: 'critical',
      state: 'upcoming',
    };
  }

  // kalan < 60 dk -> "X dk" (aşağı yuvarla), tone: "critical"
  if (remainingMs < 3_600_000) {
    const mins = Math.floor(remainingMs / 60_000);
    return {
      label: `${mins} dk`,
      tone: 'critical',
      state: 'upcoming',
    };
  }

  // kalan < 24 saat -> "X saat" (aşağı yuvarla), tone: "critical"
  if (remainingMs < 86_400_000) {
    const hours = Math.floor(remainingMs / 3_600_000);
    return {
      label: `${hours} saat`,
      tone: 'critical',
      state: 'upcoming',
    };
  }

  // kalan >= 24 saat -> "X gün", X = TAKVİM GÜNÜ farkı (Europe/Istanbul)
  const calendarDays = Math.max(1, getIstanbulCalendarDayDiff(nowMs, startMs));
  const tone: CountdownTone = calendarDays > 7 ? 'neutral' : 'warning';

  return {
    label: `${calendarDays} gün`,
    tone,
    state: 'upcoming',
  };
}

/**
 * Aşama A Madde 2:
 * İlerleme çubuğu: (now - startedAt) / (startAt - startedAt), 0–100 arasında sınırlansın.
 * Hedef tarih değişirse startedAt değişmez, oran yeniden hesaplanır.
 */
export function getCountdownProgress(
  now: Date | string | number,
  startedAt: Date | string | number | null | undefined,
  startAt: Date | string | number
): number {
  const nowMs = toTimestampMs(now);
  const startMs = toTimestampMs(startAt);
  const startedMs = toTimestampMs(startedAt);

  if (Number.isNaN(nowMs) || Number.isNaN(startMs)) return 0;
  if (nowMs >= startMs) return 100;
  if (Number.isNaN(startedMs) || startMs <= startedMs) {
    return nowMs >= startMs ? 100 : 0;
  }
  if (nowMs <= startedMs) return 0;

  const ratio = ((nowMs - startedMs) / (startMs - startedMs)) * 100;
  return Math.min(100, Math.max(0, ratio));
}

/**
 * Aşama A Madde 5 & Revision #2:
 * Tekrarsız kayıt bittikten (endAt, yoksa startAt; tüm gün ise endExclusive 00:00) 48 saat sonra listeden kalkar.
 */
export function isCountdownVisibleInStrip(
  now: Date | string | number,
  startAt: Date | string | number,
  endAt?: Date | string | number | null,
  isRecurring: boolean = false,
  isAllDay: boolean = false
): boolean {
  const nowMs = toTimestampMs(now);
  if (Number.isNaN(nowMs)) return false;

  let startMs: number;
  let effectiveEndMs: number;

  if (isAllDay) {
    const bounds = normalizeAllDayBounds(startAt, endAt);
    startMs = bounds.startMs;
    effectiveEndMs = bounds.endExclusiveMs;
  } else {
    startMs = toTimestampMs(startAt);
    const rawEndMs = toTimestampMs(endAt);
    effectiveEndMs =
      !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? rawEndMs : startMs;
  }

  if (Number.isNaN(startMs) || Number.isNaN(effectiveEndMs)) return false;

  if (isRecurring) {
    // Recurring records do not use "Geçti" or 48h past window
    return nowMs < effectiveEndMs;
  }

  if (nowMs < effectiveEndMs) return true;

  const elapsedSinceEndMs = nowMs - effectiveEndMs;
  return elapsedSinceEndMs <= 48 * 3_600_000;
}

/**
 * Aşama A Madde 4:
 * Başlıkla birleşen Türkçe ek kullanma. Format her yerde: "İstatistik Vizesi: 12 gün".
 */
export function formatCountdownTitleWithLabel(
  title: string,
  label: string
): string {
  return `${title.trim()}: ${label}`;
}

/**
 * Global shared 1000ms clock hook that respects document.hidden
 * and immediately recalculates on visibilitychange.
 */
export function useGlobalTick(): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startTicker = () => {
      if (intervalId) clearInterval(intervalId);
      setNowMs(Date.now());
      intervalId = setInterval(() => {
        if (!document.hidden) {
          setNowMs(Date.now());
        }
      }, 1000);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        setNowMs(Date.now());
      }
    };

    startTicker();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (intervalId) clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return nowMs;
}

export function formatDurationParts(absMs: number): string {
  const totalSec = Math.max(0, Math.floor(absMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (days > 0) {
    return hours > 0
      ? `${days} gün ${hours} saat ${minutes} dk`
      : `${days} gün ${minutes} dk`;
  }
  if (hours > 0) {
    return minutes > 0
      ? `${hours} saat ${minutes} dk`
      : `${hours} saat`;
  }
  if (minutes > 0) {
    return `${minutes} dk ${seconds} sn`;
  }
  return `${seconds} sn`;
}

export function formatShortRemaining(absMs: number, isOverdue: boolean): string {
  if (!isOverdue && absMs < 60_000) {
    return '<1 dk';
  }

  const totalMin = Math.floor(absMs / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;

  if (isOverdue) {
    return 'Geçti';
  }

  if (days > 0) {
    return `${days} gün`;
  }
  if (hours > 0) {
    return `${hours} saat`;
  }
  return `${Math.max(1, mins)} dk`;
}

function mapPureToLegacyState(
  pure: CountdownResult
): CountdownStateType {
  if (pure.state === 'ongoing') return 'devam_ediyor';
  if (pure.state === 'past') return 'gecti';
  if (pure.tone === 'critical') return 'kritik_1s';
  if (pure.tone === 'warning') return 'uyari_24s';
  return 'normal';
}

export function isPinCountdownEnabled(pin: PinItem): boolean {
  if (pin.countdown && typeof pin.countdown.enabled === 'boolean') {
    return pin.countdown.enabled;
  }
  return Boolean(pin.geri_sayim?.goster);
}

export function getPinCountdownStartedAt(pin: PinItem): string | null {
  return (
    pin.countdown?.startedAt ||
    pin.geri_sayim?.baslangic ||
    pin.olusturma ||
    null
  );
}

/**
 * Evaluates a single PinItem against the canonical Aşama A & Aşama B rules (including endExclusive all-day rules).
 */
export function computeItemCountdown(
  pin: PinItem,
  nowMs: number
): ComputedCountdown | null {
  if (pin.durum === 'tamamlandi' || pin.durum === 'arsiv') {
    return null;
  }

  const enabled = isPinCountdownEnabled(pin);
  if (!pin.zaman.baslangic || !enabled) {
    return null;
  }

  const isRecurring = isRecurringPin(pin);
  const isAllDay = Boolean(pin.zaman.tum_gun);
  let targetPin = pin;
  let startIso = pin.zaman.baslangic;
  let endIso = pin.zaman.bitis || pin.zaman.baslangic;

  if (isRecurring) {
    const resolved = resolveRecurringCountdownOccurrence(pin, nowMs);
    if (!resolved) {
      return null;
    }
    targetPin = resolved.virtualPin;
    startIso = resolved.startIso;
    endIso = resolved.endIso;
  }

  let startMs: number;
  let effectiveEndMs: number;

  if (isAllDay) {
    const bounds = normalizeAllDayBounds(startIso, endIso);
    if (Number.isNaN(bounds.startMs) || Number.isNaN(bounds.endExclusiveMs)) {
      return null;
    }
    startIso = bounds.startIso;
    endIso = bounds.endExclusiveIso;
    startMs = bounds.startMs;
    effectiveEndMs = bounds.endExclusiveMs;
  } else {
    startMs = new Date(startIso).getTime();
    if (Number.isNaN(startMs)) return null;
    const rawEndMs = new Date(endIso).getTime();
    effectiveEndMs =
      !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? rawEndMs : startMs;
  }

  if (
    !isCountdownVisibleInStrip(
      nowMs,
      startIso,
      endIso,
      isRecurring,
      isAllDay
    )
  ) {
    return null;
  }

  const pure = getCountdown(nowMs, startIso, endIso, isAllDay);
  const startedAt = getPinCountdownStartedAt(pin);
  const progressPercent = getCountdownProgress(nowMs, startedAt, startMs);

  let sortWeight = startMs;
  if (pure.state === 'ongoing') {
    sortWeight = -5e14 + startMs;
  } else if (pure.state === 'past') {
    sortWeight = 9e15 + effectiveEndMs;
  }

  return {
    pin: targetPin,
    label: pure.label,
    tone: pure.tone,
    pureState: pure.state,
    state: mapPureToLegacyState(pure),
    diffMs: startMs - nowMs,
    formattedTimer: pure.label,
    shortBadge: pure.label,
    progress: progressPercent / 100,
    progressPercent,
    sortWeight,
    targetStartIso: startIso,
    targetEndIso: endIso,
  };
}

/**
 * Returns visible countdowns (including "Yeni geçenler" within 48h) sorted by urgency/target time,
 * strictly deduplicating recurring series so there is at most ONE countdown per series.
 */
export function getActiveCountdowns(
  pins: PinItem[],
  nowMs: number
): ComputedCountdown[] {
  const list: ComputedCountdown[] = [];
  const seenSeriesIds = new Set<string>();

  for (const pin of pins) {
    const masterId = pin._orijinal_pin_id || pin.id;
    if (seenSeriesIds.has(masterId)) {
      continue;
    }
    const c = computeItemCountdown(pin, nowMs);
    if (c) {
      seenSeriesIds.add(masterId);
      list.push(c);
    }
  }
  return list.sort((a, b) => a.sortWeight - b.sortWeight);
}

/**
 * Revision #4:
 * "Geçti" kayıtlar şunlara DAHİL EDİLMESİN: sol menü rozeti, "X aktif sayaç" özeti,
 * "en yakını" hesabı, Bugün başlık özeti.
 */
export function getStrictlyActiveCountdowns(
  countdowns: ComputedCountdown[]
): ComputedCountdown[] {
  return countdowns.filter((c) => c.pureState !== 'past');
}

export function formatYaklasanlarSummary(
  countdowns: ComputedCountdown[]
): string {
  const activeOnly = getStrictlyActiveCountdowns(countdowns);
  if (activeOnly.length === 0) {
    return '0 aktif sayaç';
  }
  const nearest = activeOnly[0];
  let nearestPhrase: string;
  if (nearest.label === 'Bugün') {
    nearestPhrase = 'en yakını bugün';
  } else if (nearest.label === 'Şu an') {
    nearestPhrase = 'en yakını şu an';
  } else if (nearest.label === 'Yarın') {
    nearestPhrase = 'en yakını yarın';
  } else {
    nearestPhrase = `en yakını ${nearest.label} sonra`;
  }
  return `${activeOnly.length} aktif sayaç · ${nearestPhrase}`;
}

export type CountdownGroupKey =
  | '7_gun_icinde'
  | '30_gun_icinde'
  | 'daha_sonra'
  | 'yeni_gecenler';

export interface CountdownGroupSection {
  id: CountdownGroupKey;
  title: string;
  items: ComputedCountdown[];
}

/**
 * Revision #4:
 * - Göreli gruplar, bu sırayla: "7 gün içinde", "30 gün içinde", "Daha sonra", en altta "Yeni geçenler".
 * - Boş gruplar gizlensin.
 * - Sürmekte olan kayıtlar ("Bugün" / "Şu an") aktif sayılsın ve "7 gün içinde" grubunun en üstünde dursun.
 */
export function groupCountdownsForYaklasanlar(
  countdowns: ComputedCountdown[],
  nowMs: number
): CountdownGroupSection[] {
  const within7: ComputedCountdown[] = [];
  const within30: ComputedCountdown[] = [];
  const later: ComputedCountdown[] = [];
  const recentlyPast: ComputedCountdown[] = [];

  const sorted = [...countdowns].sort((a, b) => a.sortWeight - b.sortWeight);

  for (const c of sorted) {
    if (c.pureState === 'past') {
      recentlyPast.push(c);
      continue;
    }

    if (c.pureState === 'ongoing') {
      within7.push(c);
      continue;
    }

    const dayDiff = getIstanbulCalendarDayDiff(nowMs, c.targetStartIso);
    if (dayDiff <= 7) {
      within7.push(c);
    } else if (dayDiff <= 30) {
      within30.push(c);
    } else {
      later.push(c);
    }
  }

  const sections: CountdownGroupSection[] = [
    { id: '7_gun_icinde', title: '7 gün içinde', items: within7 },
    { id: '30_gun_icinde', title: '30 gün içinde', items: within30 },
    { id: 'daha_sonra', title: 'Daha sonra', items: later },
    { id: 'yeni_gecenler', title: 'Yeni geçenler', items: recentlyPast },
  ];

  return sections.filter((s) => s.items.length > 0);
}

