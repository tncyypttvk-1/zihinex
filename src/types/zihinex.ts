export type PinType = 'gorev' | 'toplanti' | 'etkinlik' | 'mekan' | 'sinav';

export type PinStatus = 'gelen_kutusu' | 'aktif' | 'tamamlandi' | 'arsiv';

export type PriorityLevel = 'P1' | 'P2' | 'P3';

export type TypeSource = 'auto' | 'user';

export type PrioritySource = 'auto' | 'user' | 'tag';

export type PinColorKey =
  | 'gri'
  | 'kahverengi'
  | 'turuncu'
  | 'sari'
  | 'yesil'
  | 'mavi'
  | 'mor'
  | 'pembe'
  | 'kirmizi';

export type ColorSource = 'auto' | 'user';

export type LocationType = 'fiziksel' | 'cevrimici' | 'yok';

export type NoteBlockType = 'paragraf' | 'baslik' | 'yapilacak' | 'madde';

export interface NoteBlock {
  id: string;
  tip: NoteBlockType;
  icerik: string; // May contain [[pin:<id>]] references
  tamamlandi?: boolean;
}

export interface PinPhoto {
  id: string;
  veri_url: string; // Compressed JPEG (max 1600px, quality 0.8) stored in IndexedDB
  olusturma: string;
  genislik: number;
  yukseklik: number;
}

export interface PinTime {
  baslangic: string | null; // ISO 8601 with +03:00 offset (DTSTART of series if recurring)
  bitis: string | null;     // ISO 8601 with +03:00 offset (endExclusive 00:00+03:00 when tum_gun is true)
  tum_gun: boolean;
}

export interface PinLocation {
  tur: LocationType;
  metin: string;
  salon_amfi?: string; // Free-text hall/amphitheater shown next to location for exams
  koordinat?: {
    lat: number;
    lng: number;
  };
  place_id?: string;
  baglanti_url?: string;
  bulunamadi?: boolean;
}

export interface CountdownReminders {
  week: boolean;
  threeDays: boolean;
  oneDay: boolean;
  morning: boolean;
  oneHour: boolean;
  dailyLast7: boolean;
}

export interface CountdownConfig {
  enabled: boolean;
  startedAt: string | null; // ISO 8601 moment when the countdown was enabled (not record creation)
  reminders: CountdownReminders;
  morningTime: string; // Default "08:00"
  explicit?: boolean; // True when explicitly enabled by the user or created as Sınav
}

export interface PinCountdownConfig {
  goster: boolean;
  baslangic: string | null; // ISO 8601 when countdown tracking began (mirrored with countdown.startedAt)
}

/**
 * Single occurrence exception stored on a recurring PinItem:
 * { [tarih: "YYYY-MM-DD"]: { durum: "tamamlandı" | "atlandı", yeniSaat?: "HH:mm" | ISO, notlar?: string } }
 */
export type RecurrenceExceptionStatus = 'tamamlandı' | 'atlandı';

export interface RecurrenceException {
  durum?: RecurrenceExceptionStatus;
  yeniSaat?: string; // "HH:mm" or full ISO 8601 string (+03:00) for that specific date
  notlar?: string;
}

export type RecurrenceExceptionsMap = Record<string, RecurrenceException>;

export interface PinRecurrence {
  siklik?: 'gunluk' | 'haftalik' | 'aylik' | 'yillik' | 'ozel';
  bitis?: string;
  rrule?: string; // RFC 5545 RRULE string (e.g. "FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T205959Z")
  istisnalar?: RecurrenceExceptionsMap;
}

export interface PinItem {
  id: string;
  tip: PinType;
  typeSource?: TypeSource;
  color?: PinColorKey | null;
  colorSource?: ColorSource;
  emoji: string;
  baslik: string;
  salon_amfi?: string | null; // Optional free-text hall/room for exam records
  durum: PinStatus;
  olusturma: string;
  guncelleme: string;
  tamamlanma: string | null;
  zaman: PinTime;
  konum: PinLocation;
  kisiler: string[];
  etiketler: string[];
  oncelik: PriorityLevel | null;
  prioritySource?: PrioritySource;
  dataVersion?: number;
  not: string; // Synchronized plain text representation
  not_bloklari: NoteBlock[]; // Rich block representation supporting / menu and [[pin:<id>]]
  countdown?: CountdownConfig; // Canonical Aşama A countdown structure (guaranteed by migratePinItem)
  geri_sayim: PinCountdownConfig; // Legacy mirror kept in sync
  hatirlatma_dk: number | null; // Timed: 0, 10, 30, 60; All-day: -480 (08:00), 240 (1d before 20:00), 3120 (3d before 20:00)
  tekrar: PinRecurrence | null;
  rrule?: string | null; // RFC 5545 RRULE string stored directly on the single record
  tekrar_istisnalari?: RecurrenceExceptionsMap; // { [tarih]: { durum: "tamamlandı" | "atlandı", yeniSaat?, notlar? } }
  ham_metin: string | null;
  kaynak: 'palet' | 'takvim' | 'harita' | 'google_calendar' | 'defter' | 'gmail';
  belirsizlikler?: string[];
  uyarilar?: string[];
  google_calendar_event_id?: string | null;
  google_calendar_html_link?: string | null;
  google_calendar_senkron_zamani?: string | null;
  fotograflar?: PinPhoto[];
  taranan_metin?: string | null; // OCR transcript included in search
  islenmemis_sayfa?: boolean; // True when added to Inbox as an unprocessed notebook page
  ai_eng_item_id?: string; // Optional link to UserProgram ProgramItem.id for two-way completion sync

  // Transient runtime fields populated when expanding a recurring PinItem for a specific date:
  _tekrar_tarihi?: string; // "YYYY-MM-DD" of this virtual occurrence
  _orijinal_pin_id?: string; // ID of the master PinItem
  _sonraki_tekrar_metni?: string | null; // e.g. "Sonraki: 1 Kasım Salı"
  _bugun_sirasi?: boolean; // True if a recurring item has an occurrence today (used on Map tab)
  _workout_day_id?: string; // Virtual workout day identifier for CalendarView
  _workout_date_key?: string; // Virtual workout date key (YYYY-MM-DD)
}

export type RecurrenceEditScope = 'sadece_bu' | 'bu_ve_sonrakiler' | 'tumu';

export interface ParsedCommandRaw {
  tip: PinType;
  baslik: string;
  baslangic: string | null;
  bitis: string | null;
  tum_gun: boolean;
  konum_metni: string;
  salon_amfi?: string;
  konum_turu: LocationType;
  baglanti_url: string;
  kisiler: string[];
  etiketler: string[];
  oncelik: PriorityLevel;
  belirsizlikler: string[];
  rrule?: string | null; // Extracted RFC 5545 RRULE if recurring phrase detected
}

export interface PlaceMatchResult {
  matched: boolean;
  displayName?: string;
  formattedAddress?: string;
  placeId?: string;
  location?: {
    lat: number;
    lng: number;
  };
  quotaExceeded?: boolean;
}

export interface ParseCommandResponse {
  parsed: ParsedCommandRaw;
  place: PlaceMatchResult | null;
  validationWarnings: string[];
  hasPastDate: boolean;
  hasInvalidRange: boolean;
  locationNotFound: boolean;
}

export interface NotebookScannedItem {
  title: string;
  date: string; // YYYY-MM-DD or empty
  time: string; // HH:mm or empty
  location: string;
  tags: string[];
  priority: PriorityLevel;
}

export interface NotebookScanResult {
  transcript: string;
  items: NotebookScannedItem[];
}

export type ActiveView =
  | 'asistan'
  | 'bugun'
  | 'yaklasanlar'
  | 'harita'
  | 'takvim'
  | 'gelen_kutusu';

export interface UndoAction {
  id: string;
  label: string;
  timestamp: number;
  restore: () => Promise<void>;
}

export type ThemeMode = 'acik' | 'koyu' | 'otomatik';

export interface AppSettings {
  tema: ThemeMode;
  /** Katalog teması (30 tema). 'klasik' = yalnızca açık/koyu/otomatik mod. Bkz. src/lib/themes.ts */
  tema_id?: string;
  son_yedek_tarihi: string | null;
  geri_sayim_penceresi_acik: boolean;
  kenar_cubugu_dar: boolean;
  favori_etiketler?: string[];
}

export interface TagTreeNode {
  name: string;
  fullPath: string;
  asciiKey: string;
  count: number;
  children: TagTreeNode[];
}
