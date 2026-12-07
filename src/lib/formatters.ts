import {
  PinColorKey,
  PinItem,
  PinType,
  PriorityLevel,
  TagTreeNode,
} from '../types/zihinex';

/**
 * Converts a Turkish tag string into a normalized lowercase ASCII key for internal matching
 * while preserving Turkish characters in the visible label (Aşama 3 Madde 9).
 */
export function toAsciiTagKey(tag: string): string {
  return tag
    .replace(/^#/, '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

/**
 * Checks if a tag is the internal Google Calendar marker that should be treated as a source, not a tag (Aşama 2 Madde 8).
 */
export function isHiddenSystemTag(tag: string): boolean {
  const key = toAsciiTagKey(tag);
  return key === 'google-takvim' || key === 'google_takvim';
}

export function getVisiblePinTags(pin: PinItem): string[] {
  return (pin.etiketler || []).filter((t) => !isHiddenSystemTag(t));
}

export function isGoogleSourcePin(pin: PinItem): boolean {
  return (
    pin.kaynak === 'google_calendar' ||
    Boolean(pin.google_calendar_event_id) ||
    (pin.etiketler || []).some((t) => isHiddenSystemTag(t))
  );
}

/**
 * Formats an ISO 8601 date string into a friendly Turkish label
 * e.g. "Bugün 14:30", "Yarın 10:00", "28 Eki Çar 14:30"
 */
export function formatTurkishDateTime(
  iso: string | null | undefined,
  tumGun: boolean = false,
  bitisIso?: string | null
): string {
  if (!iso) return 'Tarihsiz';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Geçersiz tarih';

  const now = new Date();
  const toIstDayKey = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Istanbul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);

  const todayKey = toIstDayKey(now);
  const tomorrow = new Date(now.getTime() + 86400 * 1000);
  const tomorrowKey = toIstDayKey(tomorrow);
  const yesterday = new Date(now.getTime() - 86400 * 1000);
  const yesterdayKey = toIstDayKey(yesterday);
  const targetKey = toIstDayKey(date);

  let dayPart = '';
  if (targetKey === todayKey) {
    dayPart = 'Bugün';
  } else if (targetKey === tomorrowKey) {
    dayPart = 'Yarın';
  } else if (targetKey === yesterdayKey) {
    dayPart = 'Dün';
  } else {
    dayPart = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      day: 'numeric',
      month: 'short',
      weekday: 'short',
    }).format(date);
  }

  if (tumGun) {
    return `${dayPart} (Tüm gün)`;
  }

  const timeFormatter = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const startStr = timeFormatter.format(date);
  if (bitisIso) {
    const endDate = new Date(bitisIso);
    if (!Number.isNaN(endDate.getTime())) {
      return `${dayPart} ${startStr}–${timeFormatter.format(endDate)}`;
    }
  }

  return `${dayPart} ${startStr}`;
}

export function isTodayInIstanbul(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(d) === fmt.format(new Date());
}

export function isOverdueTask(pin: PinItem, nowMs: number = Date.now()): boolean {
  if (pin.durum === 'tamamlandi' || pin.durum === 'arsiv') return false;
  if (!pin.zaman.baslangic) return false;
  const targetMs = new Date(pin.zaman.baslangic).getTime();
  return !Number.isNaN(targetMs) && targetMs < nowMs;
}

/**
 * Aşama C Madde 12:
 * Kartta konum "İTÜ Ayazağa · B-204 Amfisi" gibi birleşik gösterilsin.
 */
export function formatPinLocationDisplay(pin: PinItem): string {
  const baseLoc = (pin.konum?.metin || '').trim();
  const hall = (pin.salon_amfi || pin.konum?.salon_amfi || '').trim();
  if (baseLoc && hall) {
    if (baseLoc.toLocaleLowerCase('tr-TR').includes(hall.toLocaleLowerCase('tr-TR'))) {
      return baseLoc;
    }
    return `${baseLoc} · ${hall}`;
  }
  return baseLoc || hall;
}

export function formatTodaySummaryParts(
  todayPins: PinItem[],
  nowMs: number,
  nearestCountdown?: { title: string; label: string } | null
): {
  baseSummary: string;
  countdownText: string | null;
  fullText: string;
} {
  const nowDate = new Date(nowMs);
  const dateLabel = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  }).format(nowDate);

  const activeToday = todayPins.filter((p) => p.durum !== 'tamamlandi');
  const totalCount = todayPins.length;

  const upcomingSorted = activeToday
    .filter((p) => {
      if (!p.zaman.baslangic || p.zaman.tum_gun) return false;
      const ms = new Date(p.zaman.baslangic).getTime();
      return !Number.isNaN(ms) && ms >= nowMs;
    })
    .sort(
      (a, b) =>
        new Date(a.zaman.baslangic!).getTime() -
        new Date(b.zaman.baslangic!).getTime()
    );

  const overdueCount = activeToday.filter((p) =>
    isOverdueTask(p, nowMs)
  ).length;

  const baseParts: string[] = [dateLabel, `${totalCount} kayıt`];

  if (upcomingSorted.length > 0 && upcomingSorted[0].zaman.baslangic) {
    const firstTime = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(upcomingSorted[0].zaman.baslangic));
    baseParts.push(`ilki ${firstTime}'da`);
  }

  if (overdueCount > 0) {
    baseParts.push(`${overdueCount} gecikmiş`);
  }

  const baseSummary = baseParts.join(' · ');
  const countdownText =
    nearestCountdown && nearestCountdown.title && nearestCountdown.label
      ? `${nearestCountdown.title.trim()}: ${nearestCountdown.label}`
      : null;

  return {
    baseSummary,
    countdownText,
    fullText: countdownText ? `${baseSummary} · ${countdownText}` : baseSummary,
  };
}

/**
 * Aşama 3 Madde 10:
 * Bugün başlığının altında tarih ve günlük özet:
 * örn: "25 Ekim Pazar · 2 kayıt · ilki 17:30'da · 1 gecikmiş"
 */
export function formatTodaySummaryHeader(
  todayPins: PinItem[],
  nowMs: number,
  nearestCountdown?: { title: string; label: string } | null
): string {
  return formatTodaySummaryParts(todayPins, nowMs, nearestCountdown).fullText;
}

/**
 * Extracts all [[pin:<id>]] references from a PinItem's note blocks & plain note text (Karar 5: single source of truth).
 */
export function extractLinkedPinIds(pin: PinItem): string[] {
  const combinedText = [
    pin.not || '',
    ...(pin.not_bloklari || []).map((b) => b.icerik),
  ].join('\n');

  const ids = new Set<string>();
  const idRegex = /\[\[pin:([^\]]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = idRegex.exec(combinedText)) !== null) {
    if (match[1] && match[1] !== pin.id) {
      ids.add(match[1].trim());
    }
  }
  return Array.from(ids);
}

/**
 * Builds a hierarchical collapsible tag tree from slash-separated tags e.g. "okul/vize" or "çalışma/ödev".
 * Preserves Turkish characters in display name & fullPath while keeping an ASCII key for internal matching.
 * Excludes 'google-takvim' (Aşama 2 Madde 8).
 */
export function buildTagTree(pins: PinItem[]): TagTreeNode[] {
  const pathCounts = new Map<string, { displayPath: string; count: number }>();

  for (const pin of pins) {
    if (pin.durum === 'arsiv') continue;
    for (const rawTag of getVisiblePinTags(pin)) {
      const clean = rawTag.replace(/^#/, '').trim();
      if (!clean) continue;
      const parts = clean.split('/').filter(Boolean);
      let currentDisplayPath = '';
      for (const part of parts) {
        currentDisplayPath = currentDisplayPath
          ? `${currentDisplayPath}/${part}`
          : part;
        const asciiKey = toAsciiTagKey(currentDisplayPath);
        const existing = pathCounts.get(asciiKey);
        if (existing) {
          existing.count += 1;
        } else {
          pathCounts.set(asciiKey, {
            displayPath: currentDisplayPath,
            count: 1,
          });
        }
      }
    }
  }

  const rootNodes: TagTreeNode[] = [];
  const nodeMap = new Map<string, TagTreeNode>();

  const sortedEntries = Array.from(pathCounts.entries()).sort((a, b) =>
    a[1].displayPath.localeCompare(b[1].displayPath, 'tr-TR')
  );

  for (const [asciiKey, info] of sortedEntries) {
    const parts = info.displayPath.split('/');
    const name = parts[parts.length - 1];
    const node: TagTreeNode = {
      name,
      fullPath: info.displayPath,
      asciiKey,
      count: info.count,
      children: [],
    };
    nodeMap.set(asciiKey, node);

    if (parts.length === 1) {
      rootNodes.push(node);
    } else {
      const parentAscii = toAsciiTagKey(parts.slice(0, -1).join('/'));
      const parent = nodeMap.get(parentAscii);
      if (parent) {
        parent.children.push(node);
      } else {
        rootNodes.push(node);
      }
    }
  }

  return rootNodes;
}

export function getFlatTagList(pins: PinItem[]): TagTreeNode[] {
  const tree = buildTagTree(pins);
  const flat: TagTreeNode[] = [];
  const walk = (nodes: TagTreeNode[]) => {
    for (const n of nodes) {
      flat.push(n);
      if (n.children.length > 0) walk(n.children);
    }
  };
  walk(tree);
  return flat;
}

export function getPinTypeMeta(tip: PinType): {
  label: string;
  defaultEmoji: string;
  bgLight: string;
  textLight: string;
  borderLight: string;
  pinHex: string;
  pinBorderHex: string;
} {
  switch (tip) {
    case 'sinav':
      return {
        label: 'Sınav',
        defaultEmoji: '🎓',
        bgLight: 'bg-[#FAEBDD] dark:bg-[#42301B]',
        textLight: 'text-[#D9730D] dark:text-[#F6AD55]',
        borderLight: 'border-[#F2D9C2] dark:border-[#5C4326]',
        pinHex: '#FAEBDD',
        pinBorderHex: '#D9730D',
      };
    case 'toplanti':
      return {
        label: 'Toplantı',
        defaultEmoji: '📅',
        bgLight: 'bg-[#F4F0F7] dark:bg-[#32263A]',
        textLight: 'text-[#9065B0] dark:text-[#C59CE6]',
        borderLight: 'border-[#E6DCF0] dark:border-[#4A3856]',
        pinHex: '#F4F0F7',
        pinBorderHex: '#9065B0',
      };
    case 'etkinlik':
      return {
        label: 'Etkinlik',
        defaultEmoji: '🗓️',
        bgLight: 'bg-[#F1F1EF] dark:bg-[#2C2C2B]',
        textLight: 'text-[#37352F] dark:text-[#EDEDEC]',
        borderLight: 'border-[#E3E2E0] dark:border-[#3D3D3B]',
        pinHex: '#F1F1EF',
        pinBorderHex: '#787774',
      };
    case 'mekan':
      return {
        label: 'Mekân',
        defaultEmoji: '📍',
        bgLight: 'bg-[#EDF3EC] dark:bg-[#223527]',
        textLight: 'text-[#448361] dark:text-[#7CC39B]',
        borderLight: 'border-[#D8E8D6] dark:border-[#324D3A]',
        pinHex: '#EDF3EC',
        pinBorderHex: '#448361',
      };
    case 'gorev':
    default:
      return {
        label: 'Görev',
        defaultEmoji: '☑️',
        bgLight: 'bg-[#E7F3F8] dark:bg-[#1E3240]',
        textLight: 'text-[#2383E2] dark:text-[#6EB5FF]',
        borderLight: 'border-[#D3E7F2] dark:border-[#2C485C]',
        pinHex: '#E7F3F8',
        pinBorderHex: '#2383E2',
      };
  }
}

export function getPriorityMeta(
  oncelik: PriorityLevel | null | undefined
): {
  label: string;
  short: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
} {
  switch (oncelik) {
    case 'P1':
      return {
        label: 'P1 · Acil',
        short: 'P1',
        bgClass: 'bg-[#FDEBEC] dark:bg-[#422325]',
        textClass: 'text-[#D44C47] dark:text-[#F28B82]',
        borderClass: 'border-[#F8D3D5] dark:border-[#5C3133]',
      };
    case 'P2':
      return {
        label: 'P2 · Önemli',
        short: 'P2',
        bgClass: 'bg-[#FAEBDD] dark:bg-[#42301B]',
        textClass: 'text-[#D9730D] dark:text-[#F6AD55]',
        borderClass: 'border-[#F2D9C2] dark:border-[#5C4326]',
      };
    case 'P3':
    default:
      return {
        label: 'P3 · Normal',
        short: 'P3',
        bgClass: 'bg-[#F1F1EF] dark:bg-[#2C2C2B]',
        textClass: 'text-[#787774] dark:text-[#A3A29E]',
        borderClass: 'border-[#E3E2E0] dark:border-[#3D3D3B]',
      };
  }
}

export interface PinColorMeta {
  key: PinColorKey;
  label: string;
  light: {
    accentHex: string; // Stripe / dot / map border
    bgHex: string;     // Subtle background tint
  };
  dark: {
    accentHex: string; // Stripe / dot / map border
    bgHex: string;     // Subtle background tint
  };
  stripeClass: string;
  dotClass: string;
  calendarBgClass: string;
}

export const PIN_COLOR_PALETTE: Record<PinColorKey, PinColorMeta> = {
  gri: {
    key: 'gri',
    label: 'Gri',
    light: { accentHex: '#787774', bgHex: '#F3F3F1' },
    dark: { accentHex: '#9B9A97', bgHex: '#2A2A28' },
    stripeClass: 'border-l-[#787774] dark:border-l-[#9B9A97]',
    dotClass: 'bg-[#787774] dark:bg-[#9B9A97]',
    calendarBgClass: 'bg-[#F3F3F1] dark:bg-[#2A2A28]',
  },
  kahverengi: {
    key: 'kahverengi',
    label: 'Kahverengi',
    light: { accentHex: '#9F6B53', bgHex: '#F6EEEA' },
    dark: { accentHex: '#BA856F', bgHex: '#332620' },
    stripeClass: 'border-l-[#9F6B53] dark:border-l-[#BA856F]',
    dotClass: 'bg-[#9F6B53] dark:bg-[#BA856F]',
    calendarBgClass: 'bg-[#F6EEEA] dark:bg-[#332620]',
  },
  turuncu: {
    key: 'turuncu',
    label: 'Turuncu',
    light: { accentHex: '#D9730D', bgHex: '#FBF0E4' },
    dark: { accentHex: '#FFA344', bgHex: '#382819' },
    stripeClass: 'border-l-[#D9730D] dark:border-l-[#FFA344]',
    dotClass: 'bg-[#D9730D] dark:bg-[#FFA344]',
    calendarBgClass: 'bg-[#FBF0E4] dark:bg-[#382819]',
  },
  sari: {
    key: 'sari',
    label: 'Sarı',
    light: { accentHex: '#CB912F', bgHex: '#FBF5E2' },
    dark: { accentHex: '#E9B949', bgHex: '#362E18' },
    stripeClass: 'border-l-[#CB912F] dark:border-l-[#E9B949]',
    dotClass: 'bg-[#CB912F] dark:bg-[#E9B949]',
    calendarBgClass: 'bg-[#FBF5E2] dark:bg-[#362E18]',
  },
  yesil: {
    key: 'yesil',
    label: 'Yeşil',
    light: { accentHex: '#448361', bgHex: '#EDF4EF' },
    dark: { accentHex: '#65B587', bgHex: '#1F3127' },
    stripeClass: 'border-l-[#448361] dark:border-l-[#65B587]',
    dotClass: 'bg-[#448361] dark:bg-[#65B587]',
    calendarBgClass: 'bg-[#EDF4EF] dark:bg-[#1F3127]',
  },
  mavi: {
    key: 'mavi',
    label: 'Mavi',
    light: { accentHex: '#2383E2', bgHex: '#EBF4FC' },
    dark: { accentHex: '#529CCA', bgHex: '#1D2D3C' },
    stripeClass: 'border-l-[#2383E2] dark:border-l-[#529CCA]',
    dotClass: 'bg-[#2383E2] dark:bg-[#529CCA]',
    calendarBgClass: 'bg-[#EBF4FC] dark:bg-[#1D2D3C]',
  },
  mor: {
    key: 'mor',
    label: 'Mor',
    light: { accentHex: '#9065B0', bgHex: '#F4EFF9' },
    dark: { accentHex: '#B685D9', bgHex: '#2E2338' },
    stripeClass: 'border-l-[#9065B0] dark:border-l-[#B685D9]',
    dotClass: 'bg-[#9065B0] dark:bg-[#B685D9]',
    calendarBgClass: 'bg-[#F4EFF9] dark:bg-[#2E2338]',
  },
  pembe: {
    key: 'pembe',
    label: 'Pembe',
    light: { accentHex: '#C14C8A', bgHex: '#FAF0F5' },
    dark: { accentHex: '#E272AC', bgHex: '#36212C' },
    stripeClass: 'border-l-[#C14C8A] dark:border-l-[#E272AC]',
    dotClass: 'bg-[#C14C8A] dark:bg-[#E272AC]',
    calendarBgClass: 'bg-[#FAF0F5] dark:bg-[#36212C]',
  },
  kirmizi: {
    key: 'kirmizi',
    label: 'Kırmızı',
    light: { accentHex: '#D44C47', bgHex: '#FCEEEE' },
    dark: { accentHex: '#EB6A65', bgHex: '#382222' },
    stripeClass: 'border-l-[#D44C47] dark:border-l-[#EB6A65]',
    dotClass: 'bg-[#D44C47] dark:bg-[#EB6A65]',
    calendarBgClass: 'bg-[#FCEEEE] dark:bg-[#382222]',
  },
};

export const PIN_COLOR_LIST: PinColorMeta[] = [
  PIN_COLOR_PALETTE.gri,
  PIN_COLOR_PALETTE.kahverengi,
  PIN_COLOR_PALETTE.turuncu,
  PIN_COLOR_PALETTE.sari,
  PIN_COLOR_PALETTE.yesil,
  PIN_COLOR_PALETTE.mavi,
  PIN_COLOR_PALETTE.mor,
  PIN_COLOR_PALETTE.pembe,
  PIN_COLOR_PALETTE.kirmizi,
];

export function isValidPinColorKey(val: unknown): val is PinColorKey {
  return typeof val === 'string' && val in PIN_COLOR_PALETTE;
}

/**
 * Default record color by PinType when user has not explicitly chosen a color:
 * Görev → Gri, Toplantı → Mor, Etkinlik → Mavi, Sınav → Yeşil, Mekân → Kahverengi.
 */
export function getDefaultPinColorForType(tip: PinType): PinColorKey {
  switch (tip) {
    case 'toplanti':
      return 'mor';
    case 'etkinlik':
      return 'mavi';
    case 'sinav':
      return 'yesil';
    case 'mekan':
      return 'kahverengi';
    case 'gorev':
    default:
      return 'gri';
  }
}

export function resolvePinColorKey(
  pin: Pick<PinItem, 'tip' | 'color' | 'colorSource'>
): PinColorKey {
  if (pin.color && isValidPinColorKey(pin.color)) {
    return pin.color;
  }
  return getDefaultPinColorForType(pin.tip);
}

export function getPinColorMeta(
  pinOrColor: Pick<PinItem, 'tip' | 'color' | 'colorSource'> | PinColorKey
): PinColorMeta {
  const key =
    typeof pinOrColor === 'string'
      ? pinOrColor
      : resolvePinColorKey(pinOrColor);
  return PIN_COLOR_PALETTE[key] || PIN_COLOR_PALETTE.gri;
}

export const TIMED_REMINDER_OPTIONS: Array<{
  val: number | null;
  label: string;
}> = [
  { val: null, label: 'Yok' },
  { val: 0, label: 'Zamanında' },
  { val: 10, label: '10 dk önce' },
  { val: 30, label: '30 dk önce' },
  { val: 60, label: '1 saat önce' },
];

/**
 * Day-based reminder options for all-day (tum_gun === true) records,
 * stored as minutes before 00:00 of the start day:
 * - -480: Günün sabahı (08:00) -> 00:00 + 8h
 * - 240: 1 gün önce (20:00) -> 00:00 - 4h
 * - 3120: 3 gün önce (20:00) -> 00:00 - 52h
 */
export const ALL_DAY_REMINDER_OPTIONS: Array<{
  val: number | null;
  label: string;
}> = [
  { val: null, label: 'Yok' },
  { val: -480, label: 'Günün sabahı (08:00)' },
  { val: 240, label: '1 gün önce (20:00)' },
  { val: 3120, label: '3 gün önce (20:00)' },
];

/**
 * Bir kaydın antrenman programına ait spor günü kaydı olup olmadığını tespit eder.
 */
export function isWorkoutPin(
  pin: Pick<PinItem, 'id' | 'etiketler' | '_workout_day_id'>
): boolean {
  if (pin._workout_day_id) return true;
  if (typeof pin.id === 'string' && pin.id.startsWith('workout-')) return true;
  return (pin.etiketler || []).some(
    (t) => toAsciiTagKey(t) === 'antrenman' || toAsciiTagKey(t) === 'spor'
  );
}

/**
 * Bir kaydın `ai-eng/proje` etiketine sahip olup olmadığını döner.
 */
export function isAiEngProjePin(
  pin: Pick<PinItem, 'etiketler'>
): boolean {
  return (pin.etiketler || []).some(
    (t) => toAsciiTagKey(t) === 'ai-eng/proje'
  );
}

/**
 * Bir kaydın `ai-eng` veya `mentor` ile başlayan bir etikete sahip olup olmadığını döner.
 */
export function isAiEngOrMentorPin(
  pin: Pick<PinItem, 'etiketler'>
): boolean {
  return (pin.etiketler || []).some((t) => {
    const k = toAsciiTagKey(t);
    return (
      k === 'ai-eng' ||
      k.startsWith('ai-eng/') ||
      k === 'mentor' ||
      k.startsWith('mentor/')
    );
  });
}

/**
 * Takvim ızgarasında, .ics'te ve Google Takvim'de detayı gizlenmesi gereken kayıt mı?
 */
export function isCalendarMaskedPin(
  pin: Pick<PinItem, 'id' | 'etiketler' | '_workout_day_id'>
): boolean {
  return isWorkoutPin(pin) || isAiEngOrMentorPin(pin);
}

/**
 * Takvim görünümü, .ics dışa aktarımı ve Google Takvim için gösterilecek başlığı döner.
 * - Antrenman günlerinde yalnızca günün adı ("Push", "Pull", "Legs", "Upper") döner.
 * - `ai-eng/proje` etiketli kayıtlarda yalnızca "Proje geliştirme" döner.
 * - Diğer `ai-eng*` veya `mentor*` etiketli kayıtlarda yalnızca "AI Eng." döner.
 */
export function calendarDisplayTitle(
  pin: Pick<PinItem, 'id' | 'baslik' | 'etiketler' | '_workout_day_id'>
): string {
  const raw = (pin.baslik || '').trim();
  if (isWorkoutPin(pin)) {
    // Emojileri (variation selector ve ZWJ dahil) ve olası "Antrenman · " / "Spor · " ön eklerini temizle
    const cleaned = raw
      .replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0E\uFE0F\u200D\s]+/gu, '')
      .replace(/^(?:Antrenman|Spor)\s*[·:\-–]\s*/i, '')
      .split(/[·\n]/)[0]
      .trim();
    return cleaned || raw;
  }
  if (isAiEngProjePin(pin)) {
    return 'Proje geliştirme';
  }
  if (isAiEngOrMentorPin(pin)) {
    return 'AI Eng.';
  }
  return raw;
}

/**
 * Takvim dışa aktarımı (.ics / Google Takvim) için açıklama metnini döner.
 * Maskelenen kayıtlarda (antrenman, ai-eng*, mentor*) açıklama daima boştur.
 */
export function calendarDisplayDescription(
  pin: Pick<PinItem, 'id' | 'not' | 'etiketler' | '_workout_day_id'>
): string {
  if (isCalendarMaskedPin(pin)) {
    return '';
  }
  return (pin.not || '').trim();
}
