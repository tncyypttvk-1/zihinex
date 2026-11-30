import {
  LocationType,
  ParseCommandResponse,
  ParsedCommandRaw,
  PinType,
  PlaceMatchResult,
  PriorityLevel,
} from '../types/zihinex';
import {
  extractTurkishRecurrenceFromText,
  trBoundaryEnd,
  trBoundaryStart,
  trRegex,
} from './recurrence';

export { trBoundaryEnd, trBoundaryStart, trRegex };

/**
 * Known Istanbul landmarks and neighborhoods used as a deterministic fallback
 * when offline or when Places API returns no match in test/eval environments.
 */
export const ISTANBUL_FALLBACK_PLACES: Record<
  string,
  { displayName: string; lat: number; lng: number; placeId: string }
> = {
  besiktas: {
    displayName: 'Beşiktaş Meydanı, İstanbul',
    lat: 41.0422,
    lng: 29.0067,
    placeId: 'fallback_besiktas_meydani',
  },
  kadikoy: {
    displayName: 'Kadıköy İskelesi, İstanbul',
    lat: 40.9911,
    lng: 29.023,
    placeId: 'fallback_kadikoy_iskelesi',
  },
  moda: {
    displayName: 'Moda Sahili, Kadıköy',
    lat: 40.9798,
    lng: 29.0256,
    placeId: 'fallback_moda_sahili',
  },
  taksim: {
    displayName: 'Taksim Meydanı, Beyoğlu',
    lat: 41.0369,
    lng: 28.985,
    placeId: 'fallback_taksim_meydani',
  },
  karakoy: {
    displayName: 'Karaköy, Beyoğlu',
    lat: 41.0225,
    lng: 28.9772,
    placeId: 'fallback_karakoy',
  },
  galata: {
    displayName: 'Galata Kulesi, Beyoğlu',
    lat: 41.0256,
    lng: 28.9741,
    placeId: 'fallback_galata_kulesi',
  },
  levent: {
    displayName: 'Levent Kanyon AVM, Şişli',
    lat: 41.0785,
    lng: 29.0108,
    placeId: 'fallback_levent_kanyon',
  },
  maslak: {
    displayName: 'İTÜ Ayazağa Kampüsü, Maslak',
    lat: 41.1055,
    lng: 29.0235,
    placeId: 'fallback_maslak_itu',
  },
  bogazici: {
    displayName: 'Boğaziçi Üniversitesi Güney Kampüs, Bebek',
    lat: 41.0846,
    lng: 29.051,
    placeId: 'fallback_bogazici_uni',
  },
  bebek: {
    displayName: 'Bebek Sahili, Beşiktaş',
    lat: 41.0766,
    lng: 29.0436,
    placeId: 'fallback_bebek_sahili',
  },
  uskudar: {
    displayName: 'Üsküdar Meydanı, İstanbul',
    lat: 41.0266,
    lng: 29.0151,
    placeId: 'fallback_uskudar_meydani',
  },
  nisantasi: {
    displayName: 'Nişantaşı, Şişli',
    lat: 41.0516,
    lng: 28.9932,
    placeId: 'fallback_nisantasi',
  },
  sisli: {
    displayName: 'Şişli Merkez, İstanbul',
    lat: 41.0605,
    lng: 28.9872,
    placeId: 'fallback_sisli',
  },
  atasehir: {
    displayName: 'Ataşehir Finans Merkezi, İstanbul',
    lat: 40.9923,
    lng: 29.1244,
    placeId: 'fallback_atasehir',
  },
  bakirkoy: {
    displayName: 'Bakırköy Özgürlük Meydanı, İstanbul',
    lat: 40.9792,
    lng: 28.8722,
    placeId: 'fallback_bakirkoy',
  },
  sariyer: {
    displayName: 'Sarıyer Merkez, İstanbul',
    lat: 41.1668,
    lng: 29.057,
    placeId: 'fallback_sariyer',
  },
  ortakoy: {
    displayName: 'Ortaköy Meydanı, Beşiktaş',
    lat: 41.0476,
    lng: 29.0268,
    placeId: 'fallback_ortakoy',
  },
  cihangir: {
    displayName: 'Cihangir, Beyoğlu',
    lat: 41.0317,
    lng: 28.9833,
    placeId: 'fallback_cihangir',
  },
  eminonu: {
    displayName: 'Eminönü Meydanı, Fatih',
    lat: 41.0169,
    lng: 28.9709,
    placeId: 'fallback_eminonu',
  },
  sultanahmet: {
    displayName: 'Sultanahmet Meydanı, Fatih',
    lat: 41.0054,
    lng: 28.9768,
    placeId: 'fallback_sultanahmet',
  },
  mecidiyekoy: {
    displayName: 'Mecidiyeköy Meydanı, Şişli',
    lat: 41.0672,
    lng: 28.9958,
    placeId: 'fallback_mecidiyekoy',
  },
  bostanci: {
    displayName: 'Bostancı İskelesi, Kadıköy',
    lat: 40.9522,
    lng: 29.0942,
    placeId: 'fallback_bostanci',
  },
  bagdat: {
    displayName: 'Bağdat Caddesi, Suadiye',
    lat: 40.9612,
    lng: 29.0764,
    placeId: 'fallback_bagdat_caddesi',
  },
  suadiye: {
    displayName: 'Suadiye Sahili, Kadıköy',
    lat: 40.9574,
    lng: 29.0751,
    placeId: 'fallback_suadiye',
  },
  etiler: {
    displayName: 'Etiler Akmerkez, Beşiktaş',
    lat: 41.0769,
    lng: 29.0269,
    placeId: 'fallback_etiler',
  },
  zeytinburnu: {
    displayName: 'Zeytinburnu Fişekhane, İstanbul',
    lat: 40.9852,
    lng: 28.9022,
    placeId: 'fallback_zeytinburnu',
  },
  fatih: {
    displayName: 'Fatih Merkez, İstanbul',
    lat: 41.0186,
    lng: 28.9497,
    placeId: 'fallback_fatih',
  },
  beyoglu: {
    displayName: 'İstiklal Caddesi, Beyoğlu',
    lat: 41.0335,
    lng: 28.9778,
    placeId: 'fallback_beyoglu',
  },
  balat: {
    displayName: 'Balat Sahili, Fatih',
    lat: 41.0319,
    lng: 28.9489,
    placeId: 'fallback_balat',
  },
  kuzguncuk: {
    displayName: 'Kuzguncuk Çarşısı, Üsküdar',
    lat: 41.0352,
    lng: 29.0297,
    placeId: 'fallback_kuzguncuk',
  },
};

export function normalizeTurkishAscii(input: string): string {
  return input
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u');
}

export function matchFallbackIstanbulPlace(query: string): PlaceMatchResult | null {
  if (!query || !query.trim()) return null;
  const norm = normalizeTurkishAscii(query);
  for (const [key, place] of Object.entries(ISTANBUL_FALLBACK_PLACES)) {
    if (norm.includes(key)) {
      return {
        matched: true,
        displayName: place.displayName,
        formattedAddress: place.displayName,
        placeId: place.placeId,
        location: { lat: place.lat, lng: place.lng },
      };
    }
  }
  return null;
}

/**
 * Formats a Date object as an ISO 8601 string in Europe/Istanbul (+03:00).
 */
export function toIstanbulIso(
  year: number,
  monthZeroIndexed: number,
  day: number,
  hour: number = 9,
  minute: number = 0
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const d = new Date(Date.UTC(year, monthZeroIndexed, day, hour, minute, 0));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
    d.getUTCDate()
  )}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00+03:00`;
}

/**
 * Deterministic rule-based Turkish NLP parser.
 * Used as a fast local pre-parser / offline fallback and for deterministic evaluation.
 */
export function deterministicParseTurkishCommand(
  rawInput: string,
  simdiIso: string
): ParsedCommandRaw {
  let working = rawInput.trim();
  const belirsizlikler: string[] = [];

  // 1. Extract #etiketler
  const etiketler: string[] = [];
  working = working.replace(/#([a-zA-Z0-9_ğüşıöçĞÜŞİÖÇ\/\-]+)/gu, (_, tag) => {
    etiketler.push(tag);
    return '';
  });

  // 2. Extract recurrence (BEFORE date parsing)
  let rrule: string | null = null;
  const recurrenceRes = extractTurkishRecurrenceFromText(working, simdiIso);
  if (recurrenceRes.rrule) {
    rrule = recurrenceRes.rrule;
    working = recurrenceRes.cleanedText;
  }

  // 3. Extract priority (!acil, !p1, !önemli, !p2, !p3)
  let oncelik: PriorityLevel = 'P3';
  if (
    trRegex('!(?:acil|p1|kritik)').test(working) ||
    trRegex('çok acil|kritik').test(working)
  ) {
    oncelik = 'P1';
    working = working
      .replace(trRegex('!(?:acil|p1|kritik)', 'giu'), '')
      .replace(trRegex('çok acil|kritik', 'giu'), '');
  } else if (trRegex('!(?:önemli|onemli|p2|orta)').test(working)) {
    oncelik = 'P2';
    working = working.replace(trRegex('!(?:önemli|onemli|p2|orta)', 'giu'), '');
  } else if (trRegex('!p3').test(working)) {
    oncelik = 'P3';
    working = working.replace(trRegex('!p3', 'giu'), '');
  }

  // 4. Extract URL and online status
  let baglanti_url = '';
  const urlMatch = working.match(/https?:\/\/[^\s]+/iu);
  if (urlMatch) {
    baglanti_url = urlMatch[0];
    working = working.replace(urlMatch[0], '');
  }

  let konum_turu: LocationType = 'yok';
  if (
    baglanti_url ||
    trRegex(
      'zoom|google meet|meet|teams|online|çevrim içi|çevrimiçi|uzaktan'
    ).test(working)
  ) {
    konum_turu = 'cevrimici';
  }

  // 5. Parse reference date (`simdiIso`)
  const refDate = new Date(simdiIso);
  // Adjust to Istanbul UTC+3 components
  const istanbulMs = refDate.getTime() + 3 * 3600 * 1000;
  const istDate = new Date(istanbulMs);
  let targetYear = istDate.getUTCFullYear();
  let targetMonth = istDate.getUTCMonth();
  let targetDay = istDate.getUTCDate();
  const currentDayOfWeek = istDate.getUTCDay(); // 0 = Sun, 1 = Mon...

  let hasDate = false;
  let hasTime = false;
  let startHour = 9;
  let startMinute = 0;
  let endHour: number | null = null;
  let endMinute: number | null = null;

  const lower = working.toLocaleLowerCase('tr-TR');

  // Relative day keywords
  if (trRegex('öbür gün|obur gun|iki gün sonra|2 gün sonra').test(lower)) {
    targetDay += 2;
    hasDate = true;
    working = working.replace(
      trRegex('öbür gün|obur gun|iki gün sonra|2 gün sonra', 'giu'),
      ''
    );
  } else if (trRegex('yarın|yarin').test(lower)) {
    targetDay += 1;
    hasDate = true;
    working = working.replace(trRegex('yarın|yarin', 'giu'), '');
  } else if (trRegex('dün|dun').test(lower)) {
    targetDay -= 1;
    hasDate = true;
    working = working.replace(trRegex('dün|dun', 'giu'), '');
  } else if (
    trRegex('bugün|bugun|bu akşam|bu aksam|bu sabah|bu öğlen').test(lower)
  ) {
    hasDate = true;
    if (trRegex('bu akşam|bu aksam').test(lower)) {
      startHour = 19;
      hasTime = true;
    } else if (trRegex('bu sabah').test(lower)) {
      startHour = 9;
      hasTime = true;
    }
    working = working.replace(
      trRegex('bugün|bugun|bu akşam|bu aksam|bu sabah|bu öğlen', 'giu'),
      ''
    );
  } else {
    const nDaysMatch = lower.match(trRegex('(\\d+)\\s*gün\\s*sonra'));
    if (nDaysMatch) {
      targetDay += parseInt(nDaysMatch[1], 10);
      hasDate = true;
      working = working.replace(trRegex('\\d+\\s*gün\\s*sonra', 'giu'), '');
    }
  }

  // Weekdays ("haftaya salı", "cuma", "pazartesi günü")
  const weekdays: { pattern: RegExp; dow: number }[] = [
    { pattern: trRegex('(?:haftaya\\s+)?pazartesi(?:\\s+günü)?'), dow: 1 },
    { pattern: trRegex('(?:haftaya\\s+)?(?:salı|sali)(?:\\s+günü)?'), dow: 2 },
    {
      pattern: trRegex('(?:haftaya\\s+)?(?:çarşamba|carsamba)(?:\\s+günü)?'),
      dow: 3,
    },
    {
      pattern: trRegex('(?:haftaya\\s+)?(?:perşembe|persembe)(?:\\s+günü)?'),
      dow: 4,
    },
    { pattern: trRegex('(?:haftaya\\s+)?cuma(?:\\s+günü)?'), dow: 5 },
    { pattern: trRegex('(?:haftaya\\s+)?cumartesi(?:\\s+günü)?'), dow: 6 },
    { pattern: trRegex('(?:haftaya\\s+)?pazar(?:\\s+günü)?'), dow: 0 },
  ];

  if (!hasDate) {
    for (const wd of weekdays) {
      const m = working.match(wd.pattern);
      if (m) {
        const isNextWeek = Boolean(m[1]);
        let diff = (wd.dow - currentDayOfWeek + 7) % 7;
        if (diff === 0) diff = 7;
        if (isNextWeek && diff < 7) diff += 7;
        targetDay += diff;
        hasDate = true;
        working = working.replace(wd.pattern, '');
        break;
      }
    }
  }

  // Explicit Turkish months ("28 Ekim", "15 Kasım")
  const months: Record<string, number> = {
    ocak: 0,
    şubat: 1,
    subat: 1,
    mart: 2,
    nisan: 3,
    mayıs: 4,
    mayis: 4,
    haziran: 5,
    temmuz: 6,
    ağustos: 7,
    agustos: 7,
    eylül: 8,
    eylul: 8,
    ekim: 9,
    kasım: 10,
    kasim: 10,
    aralık: 11,
    aralik: 11,
  };
  const explicitDateMatch = working.match(
    trRegex(
      '(\\d{1,2})\\s+(ocak|şubat|subat|mart|nisan|mayıs|mayis|haziran|temmuz|ağustos|agustos|eylül|eylul|ekim|kasım|kasim|aralık|aralik)(?:\\s+(\\d{4}))?(?:[\'’]?[dt][ae])?'
    )
  );
  if (explicitDateMatch) {
    targetDay = parseInt(explicitDateMatch[1], 10);
    targetMonth = months[explicitDateMatch[2].toLocaleLowerCase('tr-TR')];
    if (explicitDateMatch[3]) {
      targetYear = parseInt(explicitDateMatch[3], 10);
    }
    hasDate = true;
    working = working.replace(explicitDateMatch[0], '');
  }

  // If no explicit date was found, but recurrence had firstOccurrenceDate, use it
  if (!hasDate && recurrenceRes.firstOccurrenceDate) {
    targetYear = recurrenceRes.firstOccurrenceDate.year;
    targetMonth = recurrenceRes.firstOccurrenceDate.monthZero;
    targetDay = recurrenceRes.firstOccurrenceDate.day;
    hasDate = true;
  }

  // Normalize day overflow using Date.UTC
  const normDate = new Date(Date.UTC(targetYear, targetMonth, targetDay));
  targetYear = normDate.getUTCFullYear();
  targetMonth = normDate.getUTCMonth();
  targetDay = normDate.getUTCDate();

  // Time range e.g. "14:00-15:30" or "14.00 - 16.00"
  const rangeMatch = working.match(
    trRegex(
      '([01]?\\d|2[0-3])[:.]([0-5]\\d)\\s*[-–]\\s*([01]?\\d|2[0-3])[:.]([0-5]\\d)(?:[\'’]?[dt][ae]|\\s*arası)?'
    )
  );
  if (rangeMatch) {
    startHour = parseInt(rangeMatch[1], 10);
    startMinute = parseInt(rangeMatch[2], 10);
    endHour = parseInt(rangeMatch[3], 10);
    endMinute = parseInt(rangeMatch[4], 10);
    hasTime = true;
    if (!hasDate) hasDate = true;
    working = working.replace(rangeMatch[0], '');
  } else {
    // Explicit HH:MM time e.g. "14:30", "09.15'te"
    const timeMatch = working.match(
      trRegex(
        '(?:saat\\s+)?([01]?\\d|2[0-3])[:.]([0-5]\\d)(?:[\'’]?[dt][ae])?'
      )
    );
    if (timeMatch) {
      startHour = parseInt(timeMatch[1], 10);
      startMinute = parseInt(timeMatch[2], 10);
      hasTime = true;
      if (!hasDate) hasDate = true;
      working = working.replace(timeMatch[0], '');
    } else {
      // Colloquial Turkish hours: "akşam 7'de", "sabah 9'da", "öğlen 2'de", "saat 8'de"
      const periodTimeMatch = working.match(
        trRegex(
          '(sabah|öğlen|oglen|öğleden sonra|akşam|aksam|gece|saat)\\s+(\\d{1,2})(?:[\'’]?[dt][ae])?'
        )
      );
      if (periodTimeMatch) {
        const period = periodTimeMatch[1].toLocaleLowerCase('tr-TR');
        let h = parseInt(periodTimeMatch[2], 10);
        if (
          period.includes('akşam') ||
          period.includes('aksam') ||
          period.includes('gece')
        ) {
          if (h < 12) h += 12;
        } else if (period.includes('öğle') || period.includes('ogle')) {
          if (h < 12) h += 12;
        } else if (period === 'saat') {
          if (h >= 1 && h <= 7) {
            const origH = h;
            h += 12;
            belirsizlikler.push(
              `Saat ${origH}:00 / ${h}:00 belirsizliği (akşam varsayıldı)`
            );
          }
        }
        startHour = h;
        startMinute = 0;
        hasTime = true;
        if (!hasDate) hasDate = true;
        working = working.replace(periodTimeMatch[0], '');
      } else {
        // Standalone suffixed hours: "18'de", "9'da", "5'te", "18’de"
        const suffixedHourMatch = working.match(
          trRegex('([01]?\\d|2[0-3])[\'’](?:d[ae]|t[ae])')
        );
        if (suffixedHourMatch) {
          let h = parseInt(suffixedHourMatch[1], 10);
          if (h >= 1 && h <= 7) {
            const origH = h;
            h += 12;
            belirsizlikler.push(
              `Saat ${origH}:00 / ${h}:00 belirsizliği (akşam varsayıldı)`
            );
          }
          startHour = h;
          startMinute = 0;
          hasTime = true;
          if (!hasDate) hasDate = true;
          working = working.replace(suffixedHourMatch[0], '');
        }
      }
    }
  }

  // 6. Extract people ("Pelin ile", "Ahmet ve Selin ile", "Mert'le")
  const kisiler: string[] = [];
  const ileMatch = working.match(
    trRegex(
      '([A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\\s+ve\\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+)?)\\s+ile',
      'u'
    )
  );
  if (ileMatch) {
    const names = ileMatch[1].split(/\s+ve\s+/iu).map((s) => s.trim());
    for (const n of names) {
      if (
        ![
          'Yarın',
          'Bugün',
          'Haftaya',
          'Sabah',
          'Akşam',
          'Beşiktaş',
          'Kadıköy',
          'Taksim',
          'Moda',
          'Levent',
          'Üsküdar',
          'Maslak',
          'Zoom',
          'Meet',
        ].includes(n)
      ) {
        kisiler.push(n);
      }
    }
  }
  const suffixPersonMatch = working.match(
    trRegex('([A-ZÇĞİÖŞÜ][a-zçğıöşü]+)[\'’]l[ae]', 'u')
  );
  if (suffixPersonMatch && !kisiler.includes(suffixPersonMatch[1])) {
    kisiler.push(suffixPersonMatch[1]);
  }

  // 7. Extract location ("Beşiktaş Meydanı'nda", "Kadıköy'de", "Moda'da", etc.)
  let konum_metni = '';
  if (konum_turu !== 'cevrimici') {
    const locSuffixMatch = working.match(
      trRegex(
        '([A-ZÇĞİÖŞÜ][a-zçğıöşüA-ZÇĞİÖŞÜ0-9]*(?:\\s+[A-ZÇĞİÖŞÜ][a-zçğıöşüA-ZÇĞİÖŞÜ0-9]*){0,3})[\'’]?(?:n?[dt][ae]|n?[ye][ae])',
        'u'
      )
    );
    if (locSuffixMatch) {
      const candidate = locSuffixMatch[1].trim();
      const ignoreWords = [
        'Yarın',
        'Bugün',
        'Pazartesi',
        'Salı',
        'Çarşamba',
        'Perşembe',
        'Cuma',
        'Cumartesi',
        'Pazar',
        'Saat',
        'Akşam',
        'Sabah',
      ];
      if (!ignoreWords.includes(candidate)) {
        konum_metni = candidate;
        konum_turu = 'fiziksel';
        working = working.replace(locSuffixMatch[0], '');
      }
    }
    if (!konum_metni) {
      const fb = matchFallbackIstanbulPlace(working);
      if (fb && fb.displayName) {
        konum_metni = fb.displayName.split(',')[0];
        konum_turu = 'fiziksel';
        const normWorking = normalizeTurkishAscii(working);
        for (const key of Object.keys(ISTANBUL_FALLBACK_PLACES)) {
          if (normWorking.includes(key)) {
            working = working.replace(
              trRegex(`${key}['’]?[a-zçğıöşü]*`, 'giu'),
              ''
            );
            break;
          }
        }
      }
    } else {
      // Also clean up any leading/trailing fallback district from title if present (e.g. Kadıköy)
      const normWorking = normalizeTurkishAscii(working);
      for (const key of Object.keys(ISTANBUL_FALLBACK_PLACES)) {
        if (normWorking.includes(key)) {
          working = working.replace(
            trRegex(`${key}['’]?[a-zçğıöşü]*`, 'giu'),
            ''
          );
        }
      }
    }
  }

  // 8. Determine 'tip'
  let tip: PinType = 'gorev';
  if (
    trRegex(
      'sınav|sinav|sınavı|sinavi|vize|vizesi|final|finali|büt|bütünleme|butunleme|quiz'
    ).test(rawInput)
  ) {
    tip = 'sinav';
    if (etiketler.length === 0) {
      etiketler.push('okul/vize');
    }
  } else if (
    trRegex(
      'toplantı|toplanti|buluşma|bulusma|görüşme|gorusme|sunum|mülakat|mulakat|seminer|etkinlik|kahve|yemek|randevu|ders'
    ).test(rawInput) ||
    kisiler.length > 0 ||
    konum_turu === 'cevrimici'
  ) {
    tip = 'toplanti';
  } else if (
    !hasDate &&
    konum_turu === 'fiziksel' &&
    !trRegex('teslim|ödev|odev|al|gönder|yap|hazırla|bitir|tamamla|rapor').test(
      rawInput
    )
  ) {
    tip = 'mekan';
  }

  // 9. Build clean title
  let baslik = working
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.\-–:]+|[\s,.\-–:]+$/g, '')
    .trim();

  if (!baslik) {
    baslik =
      rawInput.replace(/#\S+/g, '').replace(/!\S+/g, '').trim() ||
      'Yeni Kayıt';
  } else {
    baslik = baslik.charAt(0).toLocaleUpperCase('tr-TR') + baslik.slice(1);
  }

  const baslangic = hasDate
    ? toIstanbulIso(targetYear, targetMonth, targetDay, startHour, startMinute)
    : null;
  const bitis =
    hasDate && endHour !== null && endMinute !== null
      ? toIstanbulIso(targetYear, targetMonth, targetDay, endHour, endMinute)
      : null;
  const tum_gun = hasDate && !hasTime;

  return {
    tip,
    baslik,
    baslangic,
    bitis,
    tum_gun,
    konum_metni,
    konum_turu,
    baglanti_url,
    kisiler,
    etiketler,
    oncelik,
    belirsizlikler,
    rrule: rrule || null,
  };
}

/**
 * Validates the parsed output according to Karar 4:
 * - Checks if `baslangic` is in the past relative to `simdiIso`
 * - Checks if `bitis < baslangic`
 * - Checks if `konum_turu === 'fiziksel'` failed to resolve coordinates
 */
export function validateParsedCommand(
  parsed: ParsedCommandRaw,
  place: PlaceMatchResult | null,
  simdiIso: string
): {
  validationWarnings: string[];
  hasPastDate: boolean;
  hasInvalidRange: boolean;
  locationNotFound: boolean;
} {
  const validationWarnings: string[] = [];
  let hasPastDate = false;
  let hasInvalidRange = false;
  let locationNotFound = false;

  const nowMs = new Date(simdiIso).getTime();

  if (parsed.baslangic) {
    const startMs = new Date(parsed.baslangic).getTime();
    if (Number.isNaN(startMs)) {
      hasPastDate = true;
      validationWarnings.push('Geçersiz başlangıç tarihi biçimi.');
    } else if (!parsed.tum_gun && startMs < nowMs - 60 * 1000) {
      hasPastDate = true;
      validationWarnings.push('Başlangıç zamanı geçmişte görünüyor.');
    }

    if (parsed.bitis) {
      const endMs = new Date(parsed.bitis).getTime();
      if (Number.isNaN(endMs) || (!Number.isNaN(startMs) && endMs < startMs)) {
        hasInvalidRange = true;
        validationWarnings.push('Bitiş saati başlangıç saatinden önce olamaz.');
      }
    }
  }

  if (parsed.konum_turu === 'fiziksel') {
    if (!place || !place.matched || !place.location) {
      locationNotFound = true;
      validationWarnings.push(
        `Konum bulunamadı: "${parsed.konum_metni || 'Belirtilen yer'}"`
      );
    }
  }

  return {
    validationWarnings,
    hasPastDate,
    hasInvalidRange,
    locationNotFound,
  };
}

/**
 * Client-side helper to call the server's /api/parse-command endpoint.
 */
export async function parseNaturalLanguageCommand(
  metin: string
): Promise<ParseCommandResponse> {
  const now = new Date();
  const istanbulFormatter = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    weekday: 'long',
  });
  const gunAdi = istanbulFormatter.format(now);

  // Format current time in +03:00 ISO
  const istMs = now.getTime() + 3 * 3600 * 1000;
  const istDate = new Date(istMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const simdiIso = `${istDate.getUTCFullYear()}-${pad(
    istDate.getUTCMonth() + 1
  )}-${pad(istDate.getUTCDate())}T${pad(istDate.getUTCHours())}:${pad(
    istDate.getUTCMinutes()
  )}:${pad(istDate.getUTCSeconds())}+03:00`;

  const response = await fetch('/api/parse-command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      metin,
      simdi: simdiIso,
      gun_adi: gunAdi,
      saat_dilimi: 'Europe/Istanbul',
    }),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.error || `Sunucu hatası (${response.status})`);
  }

  const data: ParseCommandResponse = await response.json();
  if (data.place?.quotaExceeded) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  return data;
}
