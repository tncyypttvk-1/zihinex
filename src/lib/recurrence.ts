import * as rrulePkg from 'rrule';
import type { RRule as RRuleType } from 'rrule';
import {
  PinItem,
  RecurrenceException,
  RecurrenceExceptionsMap,
} from '../types/zihinex';

export const RRule: typeof RRuleType =
  rrulePkg.RRule ||
  (rrulePkg as unknown as { default: { RRule: typeof RRuleType } }).default
    ?.RRule;

const ISTANBUL_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const ISTANBUL_TIME_FMT = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const TURKISH_MONTH_NAMES = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_WEEKDAY_FULL: Record<string, string> = {
  MO: 'Pazartesi',
  TU: 'Salı',
  WE: 'Çarşamba',
  TH: 'Perşembe',
  FR: 'Cuma',
  SA: 'Cumartesi',
  SU: 'Pazar',
};

const JS_DAY_TO_RRULE_DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function toIstanbulDateKey(dateOrIso: Date | string | number): string {
  const d = typeof dateOrIso === 'object' ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return '';
  return ISTANBUL_DATE_FMT.format(d);
}

export function extractTimeHHmmInIstanbul(iso: string | null): string {
  if (!iso) return '09:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '09:00';
  return ISTANBUL_TIME_FMT.format(d);
}

/**
 * Normalizes and returns the RFC 5545 RRULE string (without "RRULE:" prefix) if the pin is recurring.
 */
export function getPinRRule(pin: PinItem): string | null {
  const raw = pin.rrule || pin.tekrar?.rrule || null;
  if (raw && typeof raw === 'string' && raw.trim()) {
    return raw.trim().replace(/^RRULE:/i, '');
  }
  if (pin.tekrar?.siklik) {
    switch (pin.tekrar.siklik) {
      case 'gunluk':
        return 'FREQ=DAILY';
      case 'haftalik':
        return 'FREQ=WEEKLY';
      case 'aylik':
        return 'FREQ=MONTHLY';
      case 'yillik':
        return 'FREQ=YEARLY';
      default:
        break;
    }
  }
  return null;
}

export function isRecurringPin(pin: PinItem): boolean {
  return Boolean(getPinRRule(pin));
}

export function getPinExceptions(pin: PinItem): RecurrenceExceptionsMap {
  return {
    ...(pin.tekrar?.istisnalar || {}),
    ...(pin.tekrar_istisnalari || {}),
  };
}

/**
 * Formats a YYYY-MM-DD date string in Turkish, e.g. "1 Kasım Salı" or "31 Aralık 2026".
 */
export function formatDateKeyTurkish(
  dateKey: string,
  includeWeekday = true,
  includeYear = false
): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dateObj = new Date(`${dateKey}T12:00:00+03:00`);
  const monthName = TURKISH_MONTH_NAMES[m - 1] || '';
  const weekday = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    weekday: 'long',
  }).format(dateObj);

  const parts = [`${d} ${monthName}`];
  if (includeYear) parts.push(String(y));
  if (includeWeekday) parts.push(weekday);
  return parts.join(' ');
}

/**
 * Parses key=value pairs from an RFC 5545 RRULE string.
 */
export function parseRRuleParts(rruleStr: string): Record<string, string> {
  const cleaned = rruleStr.trim().replace(/^RRULE:/i, '');
  const map: Record<string, string> = {};
  for (const part of cleaned.split(';')) {
    const [k, v] = part.split('=');
    if (k && v) {
      map[k.toUpperCase().trim()] = v.toUpperCase().trim();
    }
  }
  return map;
}

/**
 * Formats an RFC 5545 RRULE string + optional start ISO into a readable Turkish summary:
 * e.g. "Her Salı ve Perşembe 18:00, 31 Aralık 2026 tarihine kadar"
 */
export function formatRRuleTurkishSummary(
  rruleStr: string | null | undefined,
  baslangicIso?: string | null,
  tumGun?: boolean
): string {
  if (!rruleStr) return '';
  const parts = parseRRuleParts(rruleStr);
  const freq = parts.FREQ || 'WEEKLY';
  const interval = parts.INTERVAL ? parseInt(parts.INTERVAL, 10) : 1;
  const byDayRaw = parts.BYDAY ? parts.BYDAY.split(',') : [];
  const byMonthDay = parts.BYMONTHDAY;
  const bySetPos = parts.BYSETPOS;

  let freqDesc = '';

  if (freq === 'DAILY') {
    freqDesc = interval > 1 ? `Her ${interval} günde bir` : 'Her gün';
  } else if (freq === 'WEEKLY') {
    const isWeekdays =
      byDayRaw.length === 5 &&
      ['MO', 'TU', 'WE', 'TH', 'FR'].every((d) => byDayRaw.includes(d));

    if (isWeekdays && interval === 1) {
      freqDesc = 'Hafta içi her gün';
    } else {
      const dayNames = byDayRaw
        .map((code) => TURKISH_WEEKDAY_FULL[code.replace(/^[+-]?\d+/, '')])
        .filter(Boolean);
      const dayText =
        dayNames.length > 1
          ? `${dayNames.slice(0, -1).join(', ')} ve ${
              dayNames[dayNames.length - 1]
            }`
          : dayNames[0] || '';

      if (interval === 2) {
        freqDesc = dayText ? `Her 2 haftada bir ${dayText}` : 'Her 2 haftada bir';
      } else if (interval > 2) {
        freqDesc = dayText
          ? `Her ${interval} haftada bir ${dayText}`
          : `Her ${interval} haftada bir`;
      } else {
        freqDesc = dayText ? `Her ${dayText}` : 'Her hafta';
      }
    }
  } else if (freq === 'MONTHLY') {
    const prefix = interval > 1 ? `Her ${interval} ayda bir` : 'Her ay';
    if (byDayRaw.length === 1) {
      const match = byDayRaw[0].match(/^([+-]?\d+)?([A-Z]{2})$/);
      const posNum = match?.[1]
        ? parseInt(match[1], 10)
        : bySetPos
        ? parseInt(bySetPos, 10)
        : 1;
      const dayCode = match?.[2] || byDayRaw[0];
      const dayLabel = TURKISH_WEEKDAY_FULL[dayCode] || dayCode;
      const posLabel =
        posNum === 1
          ? 'ilk'
          : posNum === 2
          ? '2.'
          : posNum === 3
          ? '3.'
          : posNum === 4
          ? '4.'
          : posNum === -1
          ? 'son'
          : `${posNum}.`;
      freqDesc = `${prefix} (ayın ${posLabel} ${dayLabel} günü)`;
    } else if (byMonthDay) {
      freqDesc = `${prefix} (ayın ${byMonthDay}. günü)`;
    } else {
      freqDesc = prefix;
    }
  } else if (freq === 'YEARLY') {
    freqDesc = interval > 1 ? `Her ${interval} yılda bir` : 'Her yıl';
  } else {
    freqDesc = 'Tekrarlayan';
  }

  // Time portion
  const timePart =
    baslangicIso && !tumGun ? ` ${extractTimeHHmmInIstanbul(baslangicIso)}` : '';

  // End condition (UNTIL or COUNT)
  let endPart = '';
  if (parts.UNTIL) {
    const m = parts.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/);
    if (m) {
      const y = parseInt(m[1], 10);
      const mo = parseInt(m[2], 10);
      const d = parseInt(m[3], 10);
      const monthName = TURKISH_MONTH_NAMES[mo - 1] || '';
      const lastDayOfMonth = new Date(y, mo, 0).getDate();
      if (d === lastDayOfMonth) {
        endPart = `, ${monthName} sonuna kadar`;
      } else {
        endPart = `, ${d} ${monthName} ${y} tarihine kadar`;
      }
    }
  } else if (parts.COUNT) {
    endPart = `, ${parts.COUNT} tekrar`;
  }

  return `${freqDesc}${timePart}${endPart}`;
}

/**
 * Builds an RRule instance anchored to the pin's start date in Istanbul local date components.
 */
function buildRRuleInstance(pin: PinItem): RRuleType | null {
  const rruleStr = getPinRRule(pin);
  if (!rruleStr) return null;

  const baseIso = pin.zaman.baslangic || pin.olusturma || new Date().toISOString();
  const dateKey = toIstanbulDateKey(baseIso);
  if (!dateKey) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const timeStr = extractTimeHHmmInIstanbul(baseIso);
  const [hh, mm] = timeStr.split(':').map(Number);

  try {
    const options = RRule.parseString(rruleStr);
    options.dtstart = new Date(Date.UTC(y, m - 1, d, hh || 9, mm || 0, 0));
    return new RRule(options);
  } catch {
    return null;
  }
}

/**
 * Computes all occurrence date keys ("YYYY-MM-DD") for a recurring pin between startDateKey and endDateKey (inclusive).
 */
export function getOccurrenceDateKeysInRange(
  pin: PinItem,
  startDateKey: string,
  endDateKey: string
): string[] {
  const rule = buildRRuleInstance(pin);
  if (!rule) return [];

  const [sy, sm, sd] = startDateKey.split('-').map(Number);
  const [ey, em, ed] = endDateKey.split('-').map(Number);
  if (!sy || !ey) return [];

  const afterUtc = new Date(Date.UTC(sy, sm - 1, sd, 0, 0, 0));
  const beforeUtc = new Date(Date.UTC(ey, em - 1, ed, 23, 59, 59));

  try {
    const dates = rule.between(afterUtc, beforeUtc, true);
    const pad = (n: number) => String(n).padStart(2, '0');
    return dates.map(
      (dt) =>
        `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(
          dt.getUTCDate()
        )}`
    );
  } catch {
    return [];
  }
}

/**
 * Finds the next non-skipped occurrence date after `afterDateKey` and formats it as "Sonraki: 1 Kasım Salı".
 */
export function getNextOccurrenceAfter(
  pin: PinItem,
  afterDateKey: string
): { dateKey: string; label: string } | null {
  const rule = buildRRuleInstance(pin);
  if (!rule) return null;

  const [y, m, d] = afterDateKey.split('-').map(Number);
  if (!y) return null;

  const exceptions = getPinExceptions(pin);
  let cursor = new Date(Date.UTC(y, m - 1, d, 23, 59, 59));
  const pad = (n: number) => String(n).padStart(2, '0');

  for (let i = 0; i < 15; i++) {
    const nextDt = rule.after(cursor, false);
    if (!nextDt) return null;
    const key = `${nextDt.getUTCFullYear()}-${pad(
      nextDt.getUTCMonth() + 1
    )}-${pad(nextDt.getUTCDate())}`;
    const exc = exceptions[key];
    if (exc?.durum !== 'atlandı') {
      return {
        dateKey: key,
        label: `Sonraki: ${formatDateKeyTurkish(key, true, false)}`,
      };
    }
    cursor = new Date(nextDt.getTime() + 1000);
  }

  return null;
}

function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(
    dt.getUTCDate()
  )}`;
}

/**
 * Constructs a virtual PinItem instance for a specific occurrence date ("YYYY-MM-DD"),
 * applying any exception stored in `tekrar_istisnalari[dateKey]`.
 */
export function buildVirtualOccurrencePin(
  pin: PinItem,
  dateKey: string
): PinItem | null {
  const exceptions = getPinExceptions(pin);
  const exc: RecurrenceException | undefined = exceptions[dateKey];

  // If this occurrence was skipped ("atlandı"), do not show in active lists
  if (exc?.durum === 'atlandı') {
    return null;
  }

  const baseStartIso = pin.zaman.baslangic;
  const isAllDay = Boolean(pin.zaman.tum_gun);

  let occStartIso: string;
  let occEndIso: string | null = null;

  if (isAllDay && !exc?.yeniSaat) {
    occStartIso = `${dateKey}T00:00:00+03:00`;
    let spanDays = 1;
    if (baseStartIso && pin.zaman.bitis) {
      const sKey = toIstanbulDateKey(baseStartIso);
      const eKey = toIstanbulDateKey(pin.zaman.bitis);
      if (sKey && eKey && eKey > sKey) {
        const [sy, sm, sd] = sKey.split('-').map(Number);
        const [ey, em, ed] = eKey.split('-').map(Number);
        const diffDays = Math.round(
          (Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000
        );
        if (diffDays >= 1) {
          spanDays = diffDays;
        }
      }
    }
    occEndIso = `${addDaysToDateKey(dateKey, spanDays)}T00:00:00+03:00`;
  } else {
    const defaultHHmm = extractTimeHHmmInIstanbul(baseStartIso);
    // Determine start ISO for this occurrence (respecting `yeniSaat` if snoozed/edited)
    if (exc?.yeniSaat) {
      if (exc.yeniSaat.includes('T')) {
        occStartIso = exc.yeniSaat;
      } else {
        occStartIso = `${dateKey}T${exc.yeniSaat.slice(0, 5)}:00+03:00`;
      }
    } else {
      occStartIso = `${dateKey}T${defaultHHmm}:00+03:00`;
    }

    // Preserve duration if `bitis` was set on the master pin
    if (pin.zaman.bitis && baseStartIso) {
      const durationMs =
        new Date(pin.zaman.bitis).getTime() - new Date(baseStartIso).getTime();
      if (durationMs > 0) {
        const endDt = new Date(new Date(occStartIso).getTime() + durationMs);
        const endDateKey = toIstanbulDateKey(endDt) || dateKey;
        const endHHmm = extractTimeHHmmInIstanbul(endDt.toISOString());
        occEndIso = `${endDateKey}T${endHHmm}:00+03:00`;
      }
    }
  }

  const isCompleted = exc?.durum === 'tamamlandı';
  const nextOcc = isCompleted ? getNextOccurrenceAfter(pin, dateKey) : null;

  return {
    ...pin,
    durum: isCompleted ? 'tamamlandi' : 'aktif',
    tamamlanma: isCompleted ? occStartIso : null,
    zaman: {
      ...pin.zaman,
      baslangic: occStartIso,
      bitis: occEndIso,
    },
    not: exc?.notlar ? `${pin.not ? pin.not + '\n' : ''}${exc.notlar}` : pin.not,
    _tekrar_tarihi: dateKey,
    _orijinal_pin_id: pin.id,
    _sonraki_tekrar_metni: nextOcc?.label || null,
  };
}

/**
 * Aşama B Madde 6 & 7:
 * Seri başına TEK sayaç: her zaman serinin bir sonraki (veya sürmekte olan) tekrarını gösterir.
 * Bir tekrar bitince sayaç hemen sonraki tekrara geçer; tekrarlayan kayıtlarda "Geçti"
 * durumu ve 48 saat kuralı UYGULANMAZ.
 * "Bu seferlik atla" ile atlanan (veya tamamlanan) tekrar sayaçta da atlanır.
 */
export function resolveRecurringCountdownOccurrence(
  pin: PinItem,
  now: Date | string | number
): {
  dateKey: string;
  startIso: string;
  endIso: string;
  virtualPin: PinItem;
} | null {
  if (pin.durum === 'arsiv' || pin.durum === 'tamamlandi') {
    return null;
  }

  const rule = buildRRuleInstance(pin);
  if (!rule) return null;

  const nowMs =
    typeof now === 'number'
      ? now
      : now instanceof Date
      ? now.getTime()
      : new Date(now).getTime();
  if (Number.isNaN(nowMs)) return null;

  const todayKey = toIstanbulDateKey(nowMs);
  if (!todayKey) return null;
  const [ty, tm, td] = todayKey.split('-').map(Number);

  // Start searching 2 days prior to catch any multi-hour/overnight ongoing occurrence
  let cursor = new Date(Date.UTC(ty, tm - 1, td - 2, 0, 0, 0));
  const pad = (n: number) => String(n).padStart(2, '0');
  const exceptions = getPinExceptions(pin);

  for (let i = 0; i < 100; i++) {
    const nextDt = rule.after(cursor, i === 0);
    if (!nextDt) return null;

    const dateKey = `${nextDt.getUTCFullYear()}-${pad(
      nextDt.getUTCMonth() + 1
    )}-${pad(nextDt.getUTCDate())}`;
    cursor = new Date(nextDt.getTime() + 1000);

    const exc = exceptions[dateKey];
    // Skip "atlandı" or already "tamamlandı" occurrences
    if (exc?.durum === 'atlandı' || exc?.durum === 'tamamlandı') {
      continue;
    }

    const virtualPin = buildVirtualOccurrencePin(pin, dateKey);
    if (!virtualPin || !virtualPin.zaman.baslangic) {
      continue;
    }

    const startIso = virtualPin.zaman.baslangic;
    const endIso = virtualPin.zaman.bitis || startIso;
    const startMs = new Date(startIso).getTime();
    const rawEndMs = new Date(endIso).getTime();
    const effectiveEndMs =
      !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? rawEndMs : startMs;

    // As soon as nowMs >= effectiveEndMs, this occurrence has ended -> immediately advance to the next one
    if (nowMs < effectiveEndMs) {
      return {
        dateKey,
        startIso,
        endIso:
          !Number.isNaN(rawEndMs) && rawEndMs >= startMs ? endIso : startIso,
        virtualPin,
      };
    }
  }

  return null;
}

/**
 * Expands a list of pins for the Today ("Bugün") view:
 * - Non-recurring pins are returned as-is if they belong to today or are overdue tasks.
 * - Recurring pins are evaluated ONLY for today's date in Istanbul: if today matches the RRULE
 *   (and is not "atlandı"), today's virtual occurrence is returned.
 */
export function expandPinsForTodayView(
  pins: PinItem[],
  nowMs: number
): PinItem[] {
  const todayKey = toIstanbulDateKey(nowMs);
  const result: PinItem[] = [];

  for (const pin of pins) {
    if (pin.durum === 'arsiv' || pin.durum === 'gelen_kutusu') continue;

    if (isRecurringPin(pin)) {
      const matchesToday = getOccurrenceDateKeysInRange(
        pin,
        todayKey,
        todayKey
      );
      if (matchesToday.includes(todayKey)) {
        const virtualPin = buildVirtualOccurrencePin(pin, todayKey);
        if (virtualPin) {
          result.push({
            ...virtualPin,
            _bugun_sirasi: true,
          });
        }
      }
      continue;
    }

    if (!pin.zaman.baslangic) continue;
    const pinDateKey = toIstanbulDateKey(pin.zaman.baslangic);
    const isToday = pinDateKey === todayKey;
    const isOverdue =
      pin.tip === 'gorev' &&
      pin.durum === 'aktif' &&
      new Date(pin.zaman.baslangic).getTime() < nowMs;

    if (isToday || isOverdue) {
      result.push(pin);
    }
  }

  return result.sort((a, b) => {
    const aDone = a.durum === 'tamamlandi' ? 1 : 0;
    const bDone = b.durum === 'tamamlandi' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return (
      new Date(a.zaman.baslangic!).getTime() -
      new Date(b.zaman.baslangic!).getTime()
    );
  });
}

/**
 * Expands pins across a calendar date range [startDateKey, endDateKey] ("YYYY-MM-DD"),
 * returning a Map of dateKey -> PinItem[] for instant rendering in CalendarView.
 */
export function expandPinsByDateRange(
  pins: PinItem[],
  startDateKey: string,
  endDateKey: string
): Map<string, PinItem[]> {
  const map = new Map<string, PinItem[]>();

  const pushToDate = (key: string, item: PinItem) => {
    const arr = map.get(key) || [];
    arr.push(item);
    map.set(key, arr);
  };

  for (const pin of pins) {
    if (pin.durum === 'arsiv') continue;

    if (isRecurringPin(pin)) {
      const occKeys = getOccurrenceDateKeysInRange(
        pin,
        startDateKey,
        endDateKey
      );
      for (const dateKey of occKeys) {
        const virtualPin = buildVirtualOccurrencePin(pin, dateKey);
        if (virtualPin && virtualPin.zaman.baslangic) {
          const actualDateKey = toIstanbulDateKey(virtualPin.zaman.baslangic);
          pushToDate(actualDateKey || dateKey, virtualPin);
        }
      }
      continue;
    }

    if (!pin.zaman.baslangic) continue;
    const key = toIstanbulDateKey(pin.zaman.baslangic);
    if (key >= startDateKey && key <= endDateKey) {
      pushToDate(key, pin);
    }
  }

  for (const [k, list] of map.entries()) {
    list.sort(
      (a, b) =>
        new Date(a.zaman.baslangic!).getTime() -
        new Date(b.zaman.baslangic!).getTime()
    );
    map.set(k, list);
  }

  return map;
}

/**
 * Annotates pins for the main Map ("Harita") tab (Madde 5):
 * Recurring pins always appear on the Map tab with a ↻ badge;
 * if today is one of their active occurrence days, `_bugun_sirasi = true` (vivid),
 * otherwise `_bugun_sirasi = false` (faded).
 */
export function preparePinsForMainMap(
  pins: PinItem[],
  nowMs: number,
  showRecurring: boolean = true
): PinItem[] {
  const todayKey = toIstanbulDateKey(nowMs);
  const result: PinItem[] = [];

  for (const pin of pins) {
    if (pin.durum === 'arsiv') continue;
    if (isRecurringPin(pin)) {
      if (!showRecurring) continue;
      const todayMatches = getOccurrenceDateKeysInRange(
        pin,
        todayKey,
        todayKey
      );
      const exc = getPinExceptions(pin)[todayKey];
      const isDueToday =
        todayMatches.includes(todayKey) && exc?.durum !== 'atlandı';
      result.push({
        ...pin,
        _tekrar_tarihi: isDueToday ? todayKey : undefined,
        _bugun_sirasi: isDueToday,
      });
    } else {
      result.push(pin);
    }
  }

  return result;
}

/**
 * Computes the last N (default 8) occurrences up to today (or upcoming if fewer than N exist in the past)
 * for displaying the compact history list in SidePeekPanel (Madde 11).
 */
export function getRecentOccurrencesHistory(
  pin: PinItem,
  nowMs: number,
  count: number = 8
): Array<{
  dateKey: string;
  label: string;
  durum: 'tamamlandı' | 'atlandı' | 'bekliyor';
  yeniSaat?: string;
}> {
  const rule = buildRRuleInstance(pin);
  if (!rule) return [];

  const todayKey = toIstanbulDateKey(nowMs);
  const [ty, tm, td] = todayKey.split('-').map(Number);

  // Look back up to 365 days and forward up to 60 days if the rule just started
  const pastStart = new Date(Date.UTC(ty - 1, tm - 1, td, 0, 0, 0));
  const todayEnd = new Date(Date.UTC(ty, tm - 1, td, 23, 59, 59));
  const futureEnd = new Date(Date.UTC(ty, tm - 1, td + 60, 23, 59, 59));

  const pad = (n: number) => String(n).padStart(2, '0');
  const toKey = (dt: Date) =>
    `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(
      dt.getUTCDate()
    )}`;

  let dates = rule.between(pastStart, todayEnd, true);
  if (dates.length < count) {
    const more = rule.between( pastStart, futureEnd, true );
    dates = more.slice(0, Math.max(count, dates.length));
  }

  const sliced = dates.slice(-count).reverse();
  const exceptions = getPinExceptions(pin);

  return sliced.map((dt) => {
    const key = toKey(dt);
    const exc = exceptions[key];
    return {
      dateKey: key,
      label: formatDateKeyTurkish(key, true, false),
      durum: exc?.durum || 'bekliyor',
      yeniSaat: exc?.yeniSaat,
    };
  });
}

/**
 * Adds or updates `UNTIL=` on an RRULE string to terminate the series on the day before `splitDateKey`
 * (used for "Bu ve sonrakiler" edit/delete scope — Madde 8).
 */
export function terminateRRuleBeforeDate(
  rruleStr: string,
  splitDateKey: string
): string {
  const [y, m, d] = splitDateKey.split('-').map(Number);
  const prevDay = new Date(Date.UTC(y, m - 1, d - 1, 23, 59, 59));
  const pad = (n: number) => String(n).padStart(2, '0');
  const untilToken = `${prevDay.getUTCFullYear()}${pad(
    prevDay.getUTCMonth() + 1
  )}${pad(prevDay.getUTCDate())}T235959Z`;

  const cleaned = rruleStr
    .replace(/^RRULE:/i, '')
    .split(';')
    .filter(
      (part) =>
        !part.toUpperCase().startsWith('UNTIL=') &&
        !part.toUpperCase().startsWith('COUNT=')
    );

  cleaned.push(`UNTIL=${untilToken}`);
  return cleaned.join(';');
}

/**
 * Deterministic Turkish natural language recurrence extractor (Madde 3):
 * Detects phrases like:
 * - "her gün", "her sabah", "her akşam" -> FREQ=DAILY
 * - "hafta içi her gün", "her hafta içi" -> FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR
 * - "her salı", "her salı ve perşembe" -> FREQ=WEEKLY;BYDAY=TU,TH
 * - "her 2 haftada bir", "iki haftada bir" -> FREQ=WEEKLY;INTERVAL=2
/**
 * Unicode-aware Turkish word boundaries.
 * Standard JS \b only considers ASCII [A-Za-z0-9_] as word chars, breaking on ı, ğ, ü, ş, ö, ç, İ, Ö, Ç.
 */
export const trBoundaryStart = '(?<![\\p{L}\\p{N}_])';
export const trBoundaryEnd = '(?![\\p{L}\\p{N}_])';

export function trRegex(pattern: string, flags = 'iu'): RegExp {
  return new RegExp(`${trBoundaryStart}(?:${pattern})${trBoundaryEnd}`, flags);
}

/**
 * Natural Language Turkish Recurrence Extractor.
 * Extracts RFC 5545 RRULE from phrases like:
 * - "her gün", "hafta içi her gün" -> FREQ=DAILY / FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR
 * - "her salı", "her salı ve perşembe" -> FREQ=WEEKLY;BYDAY=TU,TH
 * - "her ayın ilk pazartesisi" -> FREQ=MONTHLY;BYDAY=1MO
 * - "her ayın 15'i", "her ay" -> FREQ=MONTHLY
 * - "her yıl" -> FREQ=YEARLY
 * - "... sonuna kadar" / "... kez" -> UNTIL / COUNT
 */
export function extractTurkishRecurrenceFromText(
  rawText: string,
  simdiIso: string
): {
  rrule: string | null;
  cleanedText: string;
  firstOccurrenceDate?: { year: number; monthZero: number; day: number };
} {
  let working = rawText;
  const lower = working.toLocaleLowerCase('tr-TR');

  if (!trRegex('her|haftada\\s+bir|ayda\\s+bir|yılda\\s+bir|günde\\s+bir').test(lower)) {
    return { rrule: null, cleanedText: rawText };
  }

  const refDate = new Date(simdiIso);
  const istMs = refDate.getTime() + 3 * 3600 * 1000;
  const istDate = new Date(istMs);
  const currentYear = istDate.getUTCFullYear();
  const currentMonth = istDate.getUTCMonth();
  const currentDay = istDate.getUTCDate();
  const currentDow = istDate.getUTCDay(); // 0=Sun..6=Sat

  let freq: string | null = null;
  let interval = 1;
  const byDays: string[] = [];
  let byMonthDay: number | null = null;
  let firstDayOffset = 0;

  // Check "hafta içi her gün" / "her hafta içi"
  if (trRegex('hafta\\s*içi\\s*her\\s*gün|her\\s*hafta\\s*içi|hafta\\s*içi').test(lower)) {
    freq = 'WEEKLY';
    byDays.push('MO', 'TU', 'WE', 'TH', 'FR');
    const diffs = [1, 2, 3, 4, 5].map((d) => (d - currentDow + 7) % 7);
    firstDayOffset = Math.min(...diffs);
    working = working.replace(
      trRegex('hafta\\s*içi\\s*her\\s*gün|her\\s*hafta\\s*içi', 'giu'),
      ''
    );
  }

  // Check "her ayın ilk/son <gün>"
  const monthlyPosDayMatch = lower.match(
    trRegex(
      'her\\s+ayın\\s+(ilk|birinci|1\\.|ikinci|2\\.|üçüncü|3\\.|dördüncü|4\\.|son)\\s+(pazartesi|salı|sali|çarşamba|carsamba|perşembe|persembe|cuma|cumartesi|pazar)(?:si|sı|i|u|ü)?'
    )
  );
  if (monthlyPosDayMatch) {
    freq = 'MONTHLY';
    const posWord = monthlyPosDayMatch[1];
    const pos =
      posWord === 'ilk' || posWord === 'birinci' || posWord === '1.'
        ? 1
        : posWord === 'ikinci' || posWord === '2.'
        ? 2
        : posWord === 'üçüncü' || posWord === '3.'
        ? 3
        : posWord === 'dördüncü' || posWord === '4.'
        ? 4
        : -1;
    const dayMap: Record<string, string> = {
      pazartesi: 'MO',
      salı: 'TU',
      sali: 'TU',
      çarşamba: 'WE',
      carsamba: 'WE',
      perşembe: 'TH',
      persembe: 'TH',
      cuma: 'FR',
      cumartesi: 'SA',
      pazar: 'SU',
    };
    const code = dayMap[monthlyPosDayMatch[2]] || 'MO';
    byDays.push(`${pos}${code}`);
    working = working.replace(monthlyPosDayMatch[0], '');
  }

  // Check "her ayın X'i"
  if (!freq) {
    const monthlyDayMatch = lower.match(
      trRegex('her\\s+ayın\\s+(\\d{1,2})[\'’]?(?:i|ı|u|ü|si|sı|nde|nda)?')
    );
    if (monthlyDayMatch) {
      freq = 'MONTHLY';
      byMonthDay = parseInt(monthlyDayMatch[1], 10);
      working = working.replace(monthlyDayMatch[0], '');
    }
  }

  // Check "her <hafta günü> (ve <hafta günü>)"
  if (!freq) {
    const weekdayDefs: Array<{
      regex: RegExp;
      code: string;
      dow: number;
    }> = [
      { regex: trRegex('pazartesi(?:leri)?'), code: 'MO', dow: 1 },
      { regex: trRegex('(?:salı|sali)(?:ları)?'), code: 'TU', dow: 2 },
      { regex: trRegex('(?:çarşamba|carsamba)(?:ları)?'), code: 'WE', dow: 3 },
      { regex: trRegex('(?:perşembe|persembe)(?:leri)?'), code: 'TH', dow: 4 },
      { regex: trRegex('cuma(?:ları)?'), code: 'FR', dow: 5 },
      { regex: trRegex('cumartesi(?:leri)?'), code: 'SA', dow: 6 },
      { regex: trRegex('pazar(?:ları)?'), code: 'SU', dow: 0 },
    ];

    if (
      trRegex(
        'her\\s+(?:(?:\\d+|iki)\\s+haftada\\s+bir\\s+)?(?:pazartesi|salı|sali|çarşamba|carsamba|perşembe|persembe|cuma|cumartesi|pazar)'
      ).test(lower)
    ) {
      freq = 'WEEKLY';
      if (trRegex('her\\s+2\\s+hafta|iki\\s+haftada\\s+bir|2\\s+haftada\\s+bir').test(lower)) {
        interval = 2;
      }
      const matchedDows: number[] = [];
      for (const wd of weekdayDefs) {
        if (wd.regex.test(lower)) {
          byDays.push(wd.code);
          matchedDows.push(wd.dow);
        }
      }
      if (matchedDows.length > 0) {
        const diffs = matchedDows.map((d) => (d - currentDow + 7) % 7);
        firstDayOffset = Math.min(...diffs);
      }
      working = working.replace(
        trRegex(
          'her\\s+(?:(?:\\d+|iki)\\s+haftada\\s+bir\\s+)?(?:pazartesi|salı|sali|çarşamba|carsamba|perşembe|persembe|cuma|cumartesi|pazar)(?:leri|ları)?(?:\\s+ve\\s+(?:pazartesi|salı|sali|çarşamba|carsamba|perşembe|persembe|cuma|cumartesi|pazar)(?:leri|ları)?)?(?:\\s+günü|\\s+günleri)?',
          'giu'
        ),
        ''
      );
    }
  }

  // Generic frequencies: "her gün", "her hafta", "her 2 haftada bir", "her ay", "her yıl"
  if (!freq) {
    if (trRegex('her\\s+gün|her\\s+sabah|her\\s+akşam|günde\\s+bir').test(lower)) {
      freq = 'DAILY';
      working = working.replace(trRegex('her\\s+gün|günde\\s+bir', 'giu'), '');
    } else if (
      trRegex('her\\s+2\\s+hafta(?:da\\s+bir)?|iki\\s+haftada\\s+bir|2\\s+haftada\\s+bir').test(lower)
    ) {
      freq = 'WEEKLY';
      interval = 2;
      byDays.push(JS_DAY_TO_RRULE_DAY[currentDow]);
      working = working.replace(
        trRegex('her\\s+2\\s+hafta(?:da\\s+bir)?|iki\\s+haftada\\s+bir|2\\s+haftada\\s+bir', 'giu'),
        ''
      );
    } else if (trRegex('her\\s+hafta|haftada\\s+bir').test(lower)) {
      freq = 'WEEKLY';
      byDays.push(JS_DAY_TO_RRULE_DAY[currentDow]);
      working = working.replace(trRegex('her\\s+hafta|haftada\\s+bir', 'giu'), '');
    } else if (trRegex('her\\s+ay|ayda\\s+bir').test(lower)) {
      freq = 'MONTHLY';
      byMonthDay = currentDay;
      working = working.replace(trRegex('her\\s+ay|ayda\\s+bir', 'giu'), '');
    } else if (trRegex('her\\s+yıl|her\\s+sene|yılda\\s+bir').test(lower)) {
      freq = 'YEARLY';
      working = working.replace(trRegex('her\\s+yıl|her\\s+sene|yılda\\s+bir', 'giu'), '');
    }
  }

  if (!freq) {
    return { rrule: null, cleanedText: rawText };
  }

  const rruleParts: string[] = [`FREQ=${freq}`];
  if (interval > 1) {
    rruleParts.push(`INTERVAL=${interval}`);
  }
  if (byDays.length > 0) {
    rruleParts.push(`BYDAY=${byDays.join(',')}`);
  }
  if (byMonthDay !== null) {
    rruleParts.push(`BYMONTHDAY=${byMonthDay}`);
  }

  // Optional UNTIL ("3 ay boyunca", "aralık sonuna kadar", "kasım sonuna kadar")
  const durationMatch = lower.match(trRegex('(\\d+)\\s+(ay|hafta)\\s+boyunca'));
  if (durationMatch) {
    const num = parseInt(durationMatch[1], 10);
    const unit = durationMatch[2];
    const untilDate = new Date(currentYear, currentMonth, currentDay);
    if (unit === 'ay') {
      untilDate.setMonth(untilDate.getMonth() + num);
    } else {
      untilDate.setDate(untilDate.getDate() + num * 7);
    }
    const uY = untilDate.getFullYear();
    const uM = String(untilDate.getMonth() + 1).padStart(2, '0');
    const uD = String(untilDate.getDate()).padStart(2, '0');
    rruleParts.push(`UNTIL=${uY}${uM}${uD}T235959Z`);
    working = working.replace(durationMatch[0], '');
  } else {
    const monthEndMatch = lower.match(
      trRegex(
        '(ocak|şubat|subat|mart|nisan|mayıs|mayis|haziran|temmuz|ağustos|agustos|eylül|eylul|ekim|kasım|kasim|aralık|aralik)\\s+sonuna\\s+kadar'
      )
    );
    if (monthEndMatch) {
      const monthLookup: Record<string, number> = {
        ocak: 1,
        şubat: 2,
        subat: 2,
        mart: 3,
        nisan: 4,
        mayıs: 5,
        mayis: 5,
        haziran: 6,
        temmuz: 7,
        ağustos: 8,
        agustos: 8,
        eylül: 9,
        eylul: 9,
        ekim: 10,
        kasım: 11,
        kasim: 11,
        aralık: 12,
        aralik: 12,
      };
      const mNum =
        monthLookup[monthEndMatch[1].toLocaleLowerCase('tr-TR')] || 12;
      const untilYear = mNum < currentMonth + 1 ? currentYear + 1 : currentYear;
      const lastDay = new Date(untilYear, mNum, 0).getDate();
      const pad = (n: number) => String(n).padStart(2, '0');
      rruleParts.push(`UNTIL=${untilYear}${pad(mNum)}${pad(lastDay)}T235959Z`);
      working = working.replace(monthEndMatch[0], '');
    }
  }

  // Optional COUNT ("10 tekrar", "5 kez")
  const countMatch = lower.match(trRegex('(\\d+)\\s*(tekrar|kez|defa)'));
  if (countMatch) {
    rruleParts.push(`COUNT=${ parseInt(countMatch[1], 10) }`);
    working = working.replace(countMatch[0], '');
  }

  return {
    rrule: rruleParts.join(';'),
    cleanedText: working.replace(/\s+/g, ' ').trim(),
    firstOccurrenceDate: {
      year: currentYear,
      monthZero: currentMonth,
      day: currentDay + firstDayOffset,
    },
  };
}
