import {
  AppSettings,
  ColorSource,
  NoteBlock,
  PinColorKey,
  PinItem,
  PinType,
  PriorityLevel,
  PrioritySource,
  TypeSource,
} from '../types/zihinex';
import { normalizeAllDayBounds } from './countdown';
import {
  calendarDisplayDescription,
  calendarDisplayTitle,
  isCalendarMaskedPin,
  isValidPinColorKey,
} from './formatters';
import {
  determineGoogleAutoPinType,
  extractExplicitPriorityTag,
  mapGoogleColorIdToPinColor,
} from './googleCalendar';
import {
  UserProgram,
  programiDogrula as dogrulaUserProgram,
  varsayilanProgram,
} from './userProgram';
import {
  WorkoutProgram,
  VARSAYILAN_ANTRENMAN,
  programiDogrula as dogrulaWorkoutProgram,
  workoutProgramToIcsPins,
} from './workoutProgram';
import {
  YetkinlikDurumuState,
  varsayilanYetkinlikDurumu,
  yetkinlikDurumuDogrula,
} from './yetkinlikler';
import { toIstanbulDateKey } from './recurrence';

const DB_NAME = 'zihinex_db';
const DB_VERSION = 3; // Schema version 3 supports Faz 1, Faz 2, and Faz 3 seamlessly
const PINS_STORE = 'kayitlar';
const META_STORE = 'ayarlar';

export const CURRENT_SCHEMA_VERSION = 3;
export const CURRENT_DATA_VERSION = 4;

const DEFAULT_SETTINGS: AppSettings = {
  tema: 'otomatik',
  tema_id: 'klasik',
  son_yedek_tarihi: new Date().toISOString(),
  geri_sayim_penceresi_acik: false,
  kenar_cubugu_dar: false,
};

/**
 * Helper to create an ISO 8601 string in Europe/Istanbul (+03:00) offset from now
 */
function offsetIstanbulIso(
  daysOffset: number,
  hour: number,
  minute: number = 0
): string {
  const now = new Date();
  const istanbulMs = now.getTime() + 3 * 3600 * 1000;
  const d = new Date(istanbulMs);
  d.setUTCDate(d.getUTCDate() + daysOffset);
  d.setUTCHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
    d.getUTCDate()
  )}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00+03:00`;
}

/**
 * Generates 6 meaningful initial Istanbul records covering:
 * 1. Today's physical meeting in Beşiktaş (P1, countdown active, linked to pin-2)
 * 2. Today's task in Kadıköy Moda (P2, linked to pin-1)
 * 3. Online meeting with Google Meet link (locationless physical, online type)
 * 4. Timeless venue note in Karaköy (active status, no date)
 * 5. Upcoming university midterm exam in Boğaziçi (P1, #okul/vize, countdown active)
 * 6. Unreviewed Gelen Kutusu item (`durum: 'gelen_kutusu'`, shown at 50% opacity on map)
 */
export function getInitialSeedPins(): PinItem[] {
  const nowIso = offsetIstanbulIso(0, 9, 0);
  const twoDaysAgoIso = offsetIstanbulIso(-2, 10, 0);

  return [
    {
      id: 'pin-besiktas-toplanti',
      tip: 'toplanti',
      emoji: '☕',
      baslik: "Beşiktaş Meydanı'nda Pelin ile ürün yol haritası toplantısı",
      durum: 'aktif',
      olusturma: twoDaysAgoIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: offsetIstanbulIso(0, 14, 30),
        bitis: offsetIstanbulIso(0, 16, 0),
        tum_gun: false,
      },
      konum: {
        tur: 'fiziksel',
        metin: 'Beşiktaş Meydanı, İstanbul',
        koordinat: { lat: 41.0422, lng: 29.0067 },
        place_id: 'seed_besiktas_meydani',
      },
      kisiler: ['Pelin', 'Mert'],
      etiketler: ['proje/yol-haritası', 'iş'],
      oncelik: 'P1',
      not: 'Zihinex Faz 1 tasarım kararları ve [[pin:pin-kadikoy-gorev]] çıktıları üzerinden geçilecek.',
      not_bloklari: [
        {
          id: 'blk-1',
          tip: 'baslik',
          icerik: 'Toplantı Gündemi',
        },
        {
          id: 'blk-2',
          tip: 'yapilacak',
          icerik: 'Komut paleti kısayollarını ve rozet akışını doğrula',
          tamamlandi: true,
        },
        {
          id: 'blk-3',
          tip: 'paragraf',
          icerik:
            'Saha araştırma notları için [[pin:pin-kadikoy-gorev]] kaydına göz at.',
        },
      ],
      geri_sayim: {
        goster: false,
        baslangic: null,
      },
      hatirlatma_dk: 15,
      tekrar: null,
      ham_metin:
        "Bugün 14:30 Beşiktaş Meydanı'nda Pelin ve Mert ile ürün yol haritası toplantısı #proje/yol-haritasi !acil",
      kaynak: 'palet',
    },
    {
      id: 'pin-kadikoy-gorev',
      tip: 'gorev',
      emoji: '📋',
      baslik: 'Moda İskelesi kullanıcı görüşmesi notlarını derle',
      durum: 'aktif',
      olusturma: twoDaysAgoIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: offsetIstanbulIso(0, 17, 30),
        bitis: null,
        tum_gun: false,
      },
      konum: {
        tur: 'fiziksel',
        metin: 'Moda Sahili, Kadıköy',
        koordinat: { lat: 40.9798, lng: 29.0256 },
        place_id: 'seed_moda_sahili',
      },
      kisiler: ['Zeynep'],
      etiketler: ['proje/arastirma', 'saha'],
      oncelik: 'P2',
      not: 'Görüşme özetlerini [[pin:pin-besiktas-toplanti]] öncesi paylaş.',
      not_bloklari: [
        {
          id: 'blk-k1',
          tip: 'yapilacak',
          icerik: 'Ses kayıtlarından önemli alıntıları çıkar',
          tamamlandi: false,
        },
        {
          id: 'blk-k2',
          tip: 'paragraf',
          icerik:
            'Hazırlanan özeti [[pin:pin-besiktas-toplanti]] gündemine ekle.',
        },
      ],
      geri_sayim: {
        goster: false,
        baslangic: null,
      },
      hatirlatma_dk: 30,
      tekrar: null,
      ham_metin:
        'Bugün 17:30 Moda Sahili kullanıcı görüşmesi notlarını derle #proje/arastirma !önemli',
      kaynak: 'palet',
    },
    {
      id: 'pin-cevrimici-toplanti',
      tip: 'toplanti',
      emoji: '💻',
      baslik: 'Tasarım sistemi haftalık senkronizasyon (Çevrim İçi)',
      durum: 'aktif',
      olusturma: twoDaysAgoIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: offsetIstanbulIso(0, 19, 0),
        bitis: offsetIstanbulIso(0, 19, 45),
        tum_gun: false,
      },
      konum: {
        tur: 'cevrimici',
        metin: 'Google Meet',
        baglanti_url: 'https://meet.google.com/zih-inex-sync',
      },
      kisiler: ['Deniz', 'Kaan'],
      etiketler: ['tasarim', 'is'],
      oncelik: 'P2',
      not: 'Açık ve koyu tema kontrast değerleri incelenecek.',
      not_bloklari: [
        {
          id: 'blk-c1',
          tip: 'madde',
          icerik: 'Notion renk paleti ve rozet kontrast kontrolü',
        },
        {
          id: 'blk-c2',
          tip: 'madde',
          icerik: 'Mobil alt sekme çubuğu ergonomisi',
        },
      ],
      geri_sayim: {
        goster: false,
        baslangic: null,
      },
      hatirlatma_dk: 10,
      tekrar: { siklik: 'haftalik', rrule: 'FREQ=WEEKLY' },
      rrule: 'FREQ=WEEKLY',
      tekrar_istisnalari: {},
      ham_metin:
        'Bugün 19:00-19:45 Deniz ile Google Meet tasarım senkronizasyonu https://meet.google.com/zih-inex-sync #tasarim',
      kaynak: 'palet',
    },
    {
      id: 'pin-karakoy-mekan',
      tip: 'mekan',
      emoji: '🌿',
      baslik: 'Karaköy Karabatak — Sakin çalışma ve kahve köşesi',
      durum: 'aktif',
      olusturma: twoDaysAgoIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: null,
        bitis: null,
        tum_gun: false,
      },
      konum: {
        tur: 'fiziksel',
        metin: 'Karaköy, Beyoğlu',
        koordinat: { lat: 41.0225, lng: 28.9772 },
        place_id: 'seed_karakoy',
      },
      kisiler: [],
      etiketler: ['mekan/kahve', 'calisma'],
      oncelik: 'P3',
      not: 'Üst kattaki masa prizli ve sabah saatlerinde oldukça sessiz. [[pin:pin-galata-mekan]] yürüyüş rotasında.',
      not_bloklari: [
        {
          id: 'blk-m1',
          tip: 'paragraf',
          icerik:
            'Üst kattaki masa prizli ve sabah saatlerinde oldukça sessiz. [[pin:pin-galata-mekan]] yürüyüş rotasında.',
        },
      ],
      geri_sayim: {
        goster: false,
        baslangic: null,
      },
      hatirlatma_dk: null,
      tekrar: null,
      ham_metin: 'Karaköy Karabatak sakin çalışma ve kahve köşesi #mekan/kahve',
      kaynak: 'harita',
    },
    {
      id: 'pin-bogazici-vize',
      tip: 'sinav',
      emoji: '🎓',
      baslik: 'Algoritma Analizi Vize Sınavı',
      salon_amfi: 'Güney Kampüs Amfi B2',
      durum: 'aktif',
      olusturma: twoDaysAgoIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: offsetIstanbulIso(2, 10, 0),
        bitis: offsetIstanbulIso(2, 12, 0),
        tum_gun: false,
      },
      konum: {
        tur: 'fiziksel',
        metin: 'Boğaziçi Üniversitesi Güney Kampüs, Bebek',
        salon_amfi: 'Güney Kampüs Amfi B2',
        koordinat: { lat: 41.0846, lng: 29.051 },
        place_id: 'seed_bogazici_uni',
      },
      kisiler: ['Prof. Kerem'],
      etiketler: ['okul/vize', 'okul/odev'],
      oncelik: 'P1',
      not: 'Graf algoritmaları ve dinamik programlama soruları dahil.',
      not_bloklari: [
        {
          id: 'blk-v1',
          tip: 'yapilacak',
          icerik: 'Dijkstra ve A* karmaşıklık analizlerini tekrar et',
          tamamlandi: true,
        },
        {
          id: 'blk-v2',
          tip: 'yapilacak',
          icerik: 'Geçmiş yıl vize sorularını çöz',
          tamamlandi: false,
        },
      ],
      countdown: {
        enabled: true,
        startedAt: offsetIstanbulIso(-5, 9, 0),
        reminders: {
          week: true,
          threeDays: true,
          oneDay: true,
          morning: true,
          oneHour: true,
          dailyLast7: false,
        },
        morningTime: '08:00',
        explicit: true,
      },
      geri_sayim: {
        goster: true,
        baslangic: offsetIstanbulIso(-5, 9, 0),
      },
      hatirlatma_dk: 60,
      tekrar: null,
      ham_metin:
        "Öbür gün 10:00 Boğaziçi Üniversitesi Güney Kampüs'te Algoritma Analizi Vize Sınavı #okul/vize !acil",
      kaynak: 'palet',
    },
    {
      id: 'pin-galata-mekan',
      tip: 'gorev',
      emoji: '📥',
      baslik: "Galata Kulesi çevresinde fotoğraf çekimi ve eskiz turu",
      durum: 'gelen_kutusu',
      olusturma: nowIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: offsetIstanbulIso(1, 16, 0),
        bitis: null,
        tum_gun: false,
      },
      konum: {
        tur: 'fiziksel',
        metin: 'Galata Kulesi, Beyoğlu',
        koordinat: { lat: 41.0256, lng: 28.9741 },
        place_id: 'seed_galata_kulesi',
      },
      kisiler: ['Ece'],
      etiketler: ['hobi/fotoğraf', 'çalışma'],
      oncelik: 'P3',
      not: 'Shift+Enter ile Gelen Kutusu olarak kaydedildi; saat ve ekipman listesi gözden geçirilecek.',
      not_bloklari: [
        {
          id: 'blk-g1',
          tip: 'paragraf',
          icerik:
            'Shift+Enter ile Gelen Kutusu olarak kaydedildi; [[pin:pin-karakoy-mekan]] sonrası uğranabilir.',
        },
      ],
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
      },
      geri_sayim: {
        goster: false,
        baslangic: null,
      },
      hatirlatma_dk: null,
      tekrar: null,
      ham_metin:
        "Yarın 16:00 Galata Kulesi'nde Ece ile fotoğraf çekimi ve eskiz turu #hobi/fotograf",
      kaynak: 'palet',
    },
  ].map((item) => migratePinItem(item));
}

/**
 * Migrates any legacy or imported PinItem record to Schema Version 3 without data loss.
 */
export function migratePinItem(raw: any): PinItem {
  const nowIso = new Date().toISOString();
  const notStr =
    typeof raw.not === 'string'
      ? raw.not
      : Array.isArray(raw.not_bloklari)
      ? raw.not_bloklari.map((b: NoteBlock) => b.icerik).join('\n')
      : '';

  const notBloklari: NoteBlock[] =
    Array.isArray(raw.not_bloklari) && raw.not_bloklari.length > 0
      ? raw.not_bloklari
      : notStr
      ? notStr.split('\n').map((line: string, idx: number) => ({
          id: `blk-${raw.id || 'm'}-${idx}`,
          tip: 'paragraf',
          icerik: line,
        }))
      : [
          {
            id: `blk-${raw.id || 'm'}-0`,
            tip: 'paragraf',
            icerik: '',
          },
        ];

  const resolvedKaynak: PinItem['kaynak'] =
    Array.isArray(raw.etiketler) &&
    raw.etiketler.some(
      (t: string) => t === 'google-takvim' || t === 'google_takvim'
    )
      ? 'google_calendar'
      : ['palet', 'takvim', 'harita', 'google_calendar', 'defter'].includes(
          raw.kaynak
        )
      ? raw.kaynak
      : 'palet';

  const validTypes: PinType[] = [
    'gorev',
    'toplanti',
    'etkinlik',
    'mekan',
    'sinav',
  ];
  let tip: PinType = validTypes.includes(raw.tip) ? raw.tip : 'gorev';

  const combinedTextForTag = `${raw.baslik || ''} ${notStr} ${
    raw.ham_metin || ''
  }`;
  const explicitTagPriority = extractExplicitPriorityTag(combinedTextForTag);

  const isAlreadyV4 =
    typeof raw.dataVersion === 'number' &&
    raw.dataVersion >= CURRENT_DATA_VERSION;

  let typeSource: TypeSource =
    raw.typeSource === 'auto' || raw.typeSource === 'user'
      ? raw.typeSource
      : 'user';

  let prioritySource: PrioritySource =
    raw.prioritySource === 'auto' ||
    raw.prioritySource === 'user' ||
    raw.prioritySource === 'tag'
      ? raw.prioritySource
      : explicitTagPriority
      ? 'tag'
      : 'user';

  let oncelik: PriorityLevel | null =
    raw.oncelik === null
      ? null
      : ['P1', 'P2', 'P3'].includes(raw.oncelik)
      ? raw.oncelik
      : explicitTagPriority || 'P3';

  let emojiOverride: string | undefined = raw.emoji;

  if (!isAlreadyV4) {
    // One-time migration for dataVersion < 4:
    // Condition: kaynak === 'google_calendar' + tip === 'toplanti' + oncelik === 'P2' + no !p tag in title/description
    const isLegacyGoogleAutoDefault =
      resolvedKaynak === 'google_calendar' &&
      tip === 'toplanti' &&
      raw.oncelik === 'P2' &&
      !explicitTagPriority &&
      raw.typeSource !== 'user' &&
      raw.prioritySource !== 'user';

    if (isLegacyGoogleAutoDefault) {
      typeSource = 'auto';
      prioritySource = 'auto';
      oncelik = null;

      // Check if participant/link info is recorded on this record
      const hasRecordedParticipantOrLinkInfo =
        Array.isArray(raw.kisiler) ||
        raw.konum !== undefined ||
        Array.isArray(raw.attendees) ||
        raw.hangoutLink !== undefined ||
        raw.conferenceData !== undefined;

      if (hasRecordedParticipantOrLinkInfo) {
        const nonSelfAttendeeCount = Array.isArray(raw.attendees)
          ? raw.attendees.filter(
              (a: { self?: boolean; email?: string; displayName?: string }) =>
                !a.self && Boolean(a.email || a.displayName)
            ).length
          : Array.isArray(raw.kisiler)
          ? raw.kisiler.filter(Boolean).length
          : 0;

        tip = determineGoogleAutoPinType({
          hangoutLink: raw.hangoutLink,
          conferenceData: raw.conferenceData,
          location: raw.konum?.metin ?? raw.konum_metni,
          description: notStr,
          summary: raw.baslik,
          konumTur: raw.konum?.tur,
          baglantiUrl: raw.konum?.baglanti_url,
          nonSelfAttendeeCount,
        });

        if (tip === 'etkinlik' && (!emojiOverride || emojiOverride === '📅')) {
          emojiOverride = '🗓️';
        }
      }
    } else {
      // Non-matching records: do NOT touch tip or oncelik; mark as "user" / "tag" (unless already explicitly set)
      typeSource =
        raw.typeSource === 'auto' || raw.typeSource === 'user'
          ? raw.typeSource
          : 'user';
      prioritySource =
        raw.prioritySource === 'auto' ||
        raw.prioritySource === 'user' ||
        raw.prioritySource === 'tag'
          ? raw.prioritySource
          : explicitTagPriority
          ? 'tag'
          : 'user';
      if (explicitTagPriority && raw.prioritySource !== 'user') {
        oncelik = explicitTagPriority;
      }
    }
  } else {
    if (prioritySource !== 'user' && explicitTagPriority) {
      prioritySource = 'tag';
      oncelik = explicitTagPriority;
    }
  }

  const durum = ['gelen_kutusu', 'aktif', 'tamamlandi', 'arsiv'].includes(
    raw.durum
  )
    ? raw.durum
    : raw.tamamlandi
    ? 'tamamlandi'
    : 'aktif';

  const rawBaslangic = raw.zaman?.baslangic ?? raw.tarih_saat ?? null;
  const rawBitis = raw.zaman?.bitis ?? null;
  const tum_gun = Boolean(raw.zaman?.tum_gun);

  let baslangic = rawBaslangic;
  let bitis = rawBitis;
  if (tum_gun && rawBaslangic) {
    const normalizedBounds = normalizeAllDayBounds(rawBaslangic, rawBitis);
    if (normalizedBounds) {
      baslangic = normalizedBounds.startIso;
      bitis = normalizedBounds.endExclusiveIso;
    }
  }

  // Only enable countdown when explicitly enabled by the user or when record type is 'sinav'
  const countdownEnabled =
    Boolean(baslangic) &&
    (raw.countdown?.explicit === true
      ? Boolean(raw.countdown?.enabled)
      : tip === 'sinav' && raw.countdown?.enabled !== false);

  const countdownStartedAt = countdownEnabled
    ? raw.countdown?.startedAt || raw.geri_sayim?.baslangic || nowIso
    : null;

  const rawReminders = raw.countdown?.reminders || {};
  const normalizedReminders = {
    week: typeof rawReminders.week === 'boolean' ? rawReminders.week : true,
    threeDays:
      typeof rawReminders.threeDays === 'boolean'
        ? rawReminders.threeDays
        : true,
    oneDay:
      typeof rawReminders.oneDay === 'boolean' ? rawReminders.oneDay : true,
    morning:
      typeof rawReminders.morning === 'boolean' ? rawReminders.morning : true,
    oneHour:
      typeof rawReminders.oneHour === 'boolean' ? rawReminders.oneHour : true,
    dailyLast7:
      typeof rawReminders.dailyLast7 === 'boolean'
        ? rawReminders.dailyLast7
        : false,
  };

  const morningTime =
    typeof raw.countdown?.morningTime === 'string' &&
    /^\d{2}:\d{2}$/.test(raw.countdown.morningTime)
      ? raw.countdown.morningTime
      : '08:00';

  const salonAmfi =
    raw.salon_amfi ?? raw.konum?.salon_amfi ?? undefined;

  let color: PinColorKey | null = null;
  let colorSource: ColorSource = 'auto';

  if (raw.colorSource === 'user') {
    colorSource = 'user';
    color = isValidPinColorKey(raw.color) ? raw.color : null;
  } else if (isValidPinColorKey(raw.color)) {
    color = raw.color;
    colorSource = 'auto';
  } else if (raw.colorId) {
    color = mapGoogleColorIdToPinColor(String(raw.colorId));
    colorSource = 'auto';
  }

  let normalizedHatirlatmaDk: number | null =
    typeof raw.hatirlatma_dk === 'number' ? raw.hatirlatma_dk : null;
  if (
    tum_gun &&
    normalizedHatirlatmaDk !== null &&
    ![-480, 240, 3120].includes(normalizedHatirlatmaDk)
  ) {
    normalizedHatirlatmaDk = null;
  }

  return {
    id: String(raw.id || `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    tip,
    typeSource,
    color,
    colorSource,
    emoji:
      emojiOverride ||
      (tip === 'sinav'
        ? '🎓'
        : tip === 'toplanti'
        ? '📅'
        : tip === 'etkinlik'
        ? '🗓️'
        : tip === 'mekan'
        ? '📍'
        : '☑️'),
    baslik: String(raw.baslik || 'İsimsiz Kayıt'),
    salon_amfi: salonAmfi || null,
    durum,
    olusturma: raw.olusturma || nowIso,
    guncelleme: raw.guncelleme || nowIso,
    tamamlanma: raw.tamamlanma || null,
    zaman: {
      baslangic,
      bitis,
      tum_gun,
    },
    konum: {
      tur: raw.konum?.tur || (raw.konum?.koordinat ? 'fiziksel' : 'yok'),
      metin: raw.konum?.metin ?? raw.konum_metni ?? '',
      salon_amfi: salonAmfi,
      koordinat: raw.konum?.koordinat ?? raw.koordinat ?? undefined,
      place_id: raw.konum?.place_id,
      baglanti_url: raw.konum?.baglanti_url,
      bulunamadi: raw.konum?.bulunamadi,
    },
    kisiler: Array.isArray(raw.kisiler) ? raw.kisiler : [],
    etiketler: Array.isArray(raw.etiketler)
      ? raw.etiketler
          .map((t: string) => String(t).replace(/^#/, '').trim())
          .filter(
            (t: string) =>
              t && t !== 'google-takvim' && t !== 'google_takvim'
          )
      : [],
    oncelik,
    prioritySource,
    not: notStr,
    not_bloklari: notBloklari,
    countdown: {
      enabled: countdownEnabled,
      startedAt: countdownStartedAt,
      reminders: normalizedReminders,
      morningTime,
      explicit: countdownEnabled,
    },
    geri_sayim: {
      goster: countdownEnabled,
      baslangic: countdownStartedAt,
    },
    hatirlatma_dk: normalizedHatirlatmaDk,
    tekrar: raw.tekrar || (raw.rrule ? { rrule: String(raw.rrule).replace(/^RRULE:/i, '') } : null),
    rrule:
      typeof raw.rrule === 'string' && raw.rrule.trim()
        ? raw.rrule.trim().replace(/^RRULE:/i, '')
        : typeof raw.tekrar?.rrule === 'string' && raw.tekrar.rrule.trim()
        ? raw.tekrar.rrule.trim().replace(/^RRULE:/i, '')
        : raw.tekrar?.siklik === 'gunluk'
        ? 'FREQ=DAILY'
        : raw.tekrar?.siklik === 'haftalik'
        ? 'FREQ=WEEKLY'
        : raw.tekrar?.siklik === 'aylik'
        ? 'FREQ=MONTHLY'
        : raw.tekrar?.siklik === 'yillik'
        ? 'FREQ=YEARLY'
        : null,
    tekrar_istisnalari:
      raw.tekrar_istisnalari && typeof raw.tekrar_istisnalari === 'object'
        ? { ...(raw.tekrar?.istisnalar || {}), ...raw.tekrar_istisnalari }
        : raw.tekrar?.istisnalar && typeof raw.tekrar.istisnalar === 'object'
        ? { ...raw.tekrar.istisnalar }
        : {},
    ham_metin: raw.ham_metin ?? null,
    kaynak: resolvedKaynak,
    belirsizlikler: Array.isArray(raw.belirsizlikler) ? raw.belirsizlikler : [],
    uyarilar: Array.isArray(raw.uyarilar) ? raw.uyarilar : [],
    google_calendar_event_id: raw.google_calendar_event_id ?? null,
    google_calendar_html_link: raw.google_calendar_html_link ?? null,
    google_calendar_senkron_zamani: raw.google_calendar_senkron_zamani ?? null,
    fotograflar: Array.isArray(raw.fotograflar) ? raw.fotograflar : [],
    taranan_metin:
      typeof raw.taranan_metin === 'string' ? raw.taranan_metin : null,
    islenmemis_sayfa: Boolean(raw.islenmemis_sayfa),
    ai_eng_item_id:
      typeof raw.ai_eng_item_id === 'string' && raw.ai_eng_item_id.trim()
        ? raw.ai_eng_item_id.trim()
        : undefined,
    dataVersion: CURRENT_DATA_VERSION,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PINS_STORE)) {
        db.createObjectStore(PINS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAllPins(): Promise<PinItem[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([PINS_STORE, META_STORE], 'readwrite');
    const store = tx.objectStore(PINS_STORE);
    const metaStore = tx.objectStore(META_STORE);

    const getAllReq = store.getAll();
    getAllReq.onsuccess = () => {
      const existing = getAllReq.result || [];
      if (existing.length === 0) {
        const seeds = getInitialSeedPins();
        for (const item of seeds) {
          store.put(item);
        }
        metaStore.put({ key: 'sema_surumu', value: CURRENT_SCHEMA_VERSION });
        resolve(seeds);
      } else {
        const migrated = existing.map((item) => migratePinItem(item));
        for (const item of migrated) {
          store.put(item);
        }
        metaStore.put({ key: 'sema_surumu', value: CURRENT_SCHEMA_VERSION });
        resolve(migrated);
      }
    };
    getAllReq.onerror = () => reject(getAllReq.error);
  });
}

export async function savePin(pin: PinItem): Promise<PinItem> {
  const db = await openDatabase();
  const normalized = migratePinItem({
    ...pin,
    guncelleme: new Date().toISOString(),
  });
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PINS_STORE, 'readwrite');
    const store = tx.objectStore(PINS_STORE);
    const req = store.put(normalized);
    req.onsuccess = () => resolve(normalized);
    req.onerror = () => reject(req.error);
  });
}

export async function deletePinFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PINS_STORE, 'readwrite');
    const store = tx.objectStore(PINS_STORE);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function replaceAllPinsInDb(pins: PinItem[]): Promise<PinItem[]> {
  const db = await openDatabase();
  const migrated = pins.map((p) => migratePinItem(p));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PINS_STORE, 'readwrite');
    const store = tx.objectStore(PINS_STORE);
    store.clear();
    for (const item of migrated) {
      store.put(item);
    }
    tx.oncomplete = () => resolve(migrated);
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSettings(): Promise<AppSettings> {
  const db = await openDatabase();
  return new Promise((resolve) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const store = tx.objectStore(META_STORE);
    const req = store.get('app_settings');
    req.onsuccess = () => {
      if (req.result?.value) {
        resolve({ ...DEFAULT_SETTINGS, ...req.result.value });
      } else {
        resolve(DEFAULT_SETTINGS);
      }
    };
    req.onerror = () => resolve(DEFAULT_SETTINGS);
  });
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const store = tx.objectStore(META_STORE);
    const req = store.put({ key: 'app_settings', value: settings });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// Mentor (AI engineer koçu) durumu: hayat notları, son günlük plan, eklenen görevler.
// META_STORE'da tutulur; eski fazlar alanı kullanılmaz.
export async function loadMentorState<T>(fallback: T): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).get('mentor_state');
    req.onsuccess = () => {
      if (req.result?.value) {
        const merged = { ...fallback, ...req.result.value } as Record<string, unknown>;
        delete merged.fazlar;
        resolve(merged as T);
      } else {
        resolve(fallback);
      }
    };
    req.onerror = () => resolve(fallback);
  });
}

export async function saveMentorState<T>(state: T): Promise<void> {
  const db = await openDatabase();
  const clean = { ...(state as Record<string, unknown>) };
  delete clean.fazlar;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const req = tx.objectStore(META_STORE).put({ key: 'mentor_state', value: clean });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function loadUserProgram(): Promise<UserProgram> {
  const db = await openDatabase();
  return new Promise((resolve) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const store = tx.objectStore(META_STORE);
    const req = store.get('user_program');
    req.onsuccess = () => {
      const val = req.result?.value;
      if (val) {
        // Eski 6 haftalık/fazsız geçici şablon ("w1-1") mevcutsa yeni 22 haftalık programa yükselt
        const isLegacyTempSeed =
          !Array.isArray(val.fazlar) &&
          Array.isArray(val.haftalar) &&
          val.haftalar[0]?.maddeler?.[0]?.id?.startsWith?.('w1-');
        if (isLegacyTempSeed) {
          const fresh = varsayilanProgram();
          store.put({ key: 'user_program', value: fresh });
          resolve(fresh);
          return;
        }
        resolve(dogrulaUserProgram(val));
      } else {
        const initial = varsayilanProgram();
        store.put({ key: 'user_program', value: initial });
        resolve(initial);
      }
    };
    req.onerror = () => resolve(varsayilanProgram());
  });
}

export async function saveUserProgram(program: UserProgram): Promise<void> {
  const db = await openDatabase();
  const clean = dogrulaUserProgram(program);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const req = tx.objectStore(META_STORE).put({ key: 'user_program', value: clean });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function loadYetkinlikDurumu(): Promise<YetkinlikDurumuState> {
  const db = await openDatabase();
  return new Promise((resolve) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).get('yetkinlik_durumu');
    req.onsuccess = () => {
      if (req.result?.value) {
        resolve(yetkinlikDurumuDogrula(req.result.value));
      } else {
        resolve(varsayilanYetkinlikDurumu());
      }
    };
    req.onerror = () => resolve(varsayilanYetkinlikDurumu());
  });
}

export async function saveYetkinlikDurumu(
  state: YetkinlikDurumuState
): Promise<void> {
  const db = await openDatabase();
  const clean = yetkinlikDurumuDogrula(state);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const req = tx.objectStore(META_STORE).put({ key: 'yetkinlik_durumu', value: clean });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function loadWorkoutProgram(): Promise<WorkoutProgram> {
  const db = await openDatabase();
  return new Promise((resolve) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const store = tx.objectStore(META_STORE);
    const req = store.get('workout_program');
    req.onsuccess = () => {
      if (req.result?.value) {
        resolve(dogrulaWorkoutProgram(req.result.value));
      } else {
        const initial = dogrulaWorkoutProgram(VARSAYILAN_ANTRENMAN);
        store.put({ key: 'workout_program', value: initial });
        resolve(initial);
      }
    };
    req.onerror = () => resolve(dogrulaWorkoutProgram(VARSAYILAN_ANTRENMAN));
  });
}

export async function saveWorkoutProgram(program: WorkoutProgram): Promise<void> {
  const db = await openDatabase();
  const clean = dogrulaWorkoutProgram(program);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    const req = tx.objectStore(META_STORE).put({ key: 'workout_program', value: clean });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export interface BackupPayload {
  uygulama: 'Zihinex';
  sema_surumu: number;
  disa_aktarma_tarihi: string;
  kayitlar: PinItem[];
  ayarlar?: Partial<AppSettings>;
  user_program?: UserProgram;
  workout_program?: WorkoutProgram;
  yetkinlik_durumu?: YetkinlikDurumuState;
}

export function createBackupJson(
  pins: PinItem[],
  settings: AppSettings,
  userProgram?: UserProgram | null,
  workoutProgram?: WorkoutProgram | null,
  yetkinlikDurumu?: YetkinlikDurumuState | null
): string {
  const payload: BackupPayload = {
    uygulama: 'Zihinex',
    sema_surumu: CURRENT_SCHEMA_VERSION,
    disa_aktarma_tarihi: new Date().toISOString(),
    kayitlar: pins,
    ayarlar: settings,
    ...(userProgram ? { user_program: userProgram } : {}),
    ...(workoutProgram ? { workout_program: workoutProgram } : {}),
    ...(yetkinlikDurumu ? { yetkinlik_durumu: yetkinlikDurumu } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Generates an RFC 5545 .ics calendar export string for all dated records (plus active workout days).
 */
export function createIcsExport(
  pins: PinItem[],
  workoutProgram?: WorkoutProgram | null
): string {
  const toIcsDate = (iso: string) => {
    const d = new Date(iso);
    return d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
  };

  const todayKey = toIstanbulDateKey(Date.now());
  const workoutPins = workoutProgram
    ? workoutProgramToIcsPins(workoutProgram, todayKey)
    : [];
  const combinedPins = [...pins, ...workoutPins];

  const events = combinedPins
    .filter((p) => p.zaman.baslangic && p.durum !== 'arsiv')
    .map((p) => {
      const startIso = p.zaman.baslangic!;
      const endIso =
        p.zaman.bitis ||
        new Date(new Date(startIso).getTime() + 60 * 60 * 1000).toISOString();
      const masked = isCalendarMaskedPin(p);
      const locationStr = masked
        ? ''
        : p.konum.tur === 'cevrimici'
        ? p.konum.baglanti_url || 'Çevrim İçi'
        : p.konum.metin || '';
      const desc = calendarDisplayDescription(p).replace(/\n/g, '\\n');
      const displayTitle = calendarDisplayTitle(p);
      const summary = masked ? displayTitle : `${p.emoji} ${displayTitle}`.trim();

      const rruleClean = (p.rrule || p.tekrar?.rrule || '').replace(
        /^RRULE:/i,
        ''
      );

      return [
        'BEGIN:VEVENT',
        `UID:${p.id}@zihinex.app`,
        `DTSTAMP:${toIcsDate(new Date().toISOString())}`,
        `DTSTART:${toIcsDate(startIso)}`,
        `DTEND:${toIcsDate(endIso)}`,
        rruleClean ? `RRULE:${rruleClean}` : '',
        `SUMMARY:${summary}`,
        locationStr ? `LOCATION:${locationStr}` : '',
        desc ? `DESCRIPTION:${desc}` : '',
        'END:VEVENT',
      ]
        .filter(Boolean)
        .join('\r\n');
    });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zihinex//Konumsal Takvim ve Gorev//TR',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}
