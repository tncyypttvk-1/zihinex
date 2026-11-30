import { PinItem, PinType, PriorityLevel } from '../types/zihinex';
import {
  deterministicParseTurkishCommand,
  matchFallbackIstanbulPlace,
} from './parser';
import { extractTurkishRecurrenceFromText, formatRRuleTurkishSummary, toIstanbulDateKey } from './recurrence';
import { getPinTypeMeta } from './formatters';
import { createDefaultCountdownConfig } from './countdown';

export interface AiScheduleItem {
  baslik: string;
  tip: PinType;
  baslangic: string;
  bitis: string | null;
  tum_gun: boolean;
  rrule: string | null;
  konum_metni: string;
  konum_turu: 'fiziksel' | 'cevrimici' | 'yok';
  etiketler: string[];
  oncelik: PriorityLevel;
  geri_sayim: boolean;
  ozet: string;
}

export interface AiScheduleAssistantResponse {
  mesaj: string;
  items: AiScheduleItem[];
}

/**
 * Local deterministic fallback if Gemini API is unavailable or offline.
 * Reliably handles duration phrases, recurring days, times, and exam flags.
 */
export function deterministicScheduleFallback(
  prompt: string,
  simdiIso: string = new Date().toISOString()
): AiScheduleAssistantResponse {
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();

  // Check if multiple items separated by comma or semicolon
  const parts = trimmed.split(/[,;\n]+/).map((p) => p.trim()).filter((p) => p.length > 3);
  const itemsToParse = parts.length > 1 && (lower.includes('pazartesi') || lower.includes('salı') || lower.includes('ders'))
    ? parts
    : [trimmed];

  const parsedItems: AiScheduleItem[] = [];

  for (const part of itemsToParse) {
    const parsed = deterministicParseTurkishCommand(part, simdiIso);
    const rec = extractTurkishRecurrenceFromText(part, simdiIso);

    const isExam =
      part.toLowerCase().includes('sınav') ||
      part.toLowerCase().includes('vize') ||
      part.toLowerCase().includes('final');

    const tip: PinType = isExam
      ? 'sinav'
      : part.toLowerCase().includes('ders') ||
        part.toLowerCase().includes('toplantı') ||
        part.toLowerCase().includes('buluşma')
      ? 'toplanti'
      : parsed.tip;

    let baslangic = parsed.baslangic;
    let bitis = parsed.bitis;

    // If start time was not specified, assign a sensible default (e.g., 10:00)
    if (!baslangic) {
      const todayKey = toIstanbulDateKey(Date.now());
      baslangic = `${todayKey}T10:00:00+03:00`;
      bitis = `${todayKey}T11:30:00+03:00`;
    } else if (!bitis) {
      // 1 hour or 1.5 hour default duration
      try {
        const d = new Date(baslangic);
        d.setMinutes(d.getMinutes() + (tip === 'toplanti' ? 90 : 60));
        bitis = d.toISOString().replace('Z', '+03:00');
      } catch {
        bitis = null;
      }
    }

    const rrule = rec.rrule || parsed.rrule || null;

    let ozet = '';
    if (rrule) {
      ozet = `${formatRRuleTurkishSummary(rrule)} · Takvimde Gri Çip`;
    } else {
      ozet = `${baslangic.slice(0, 10)} ${baslangic.slice(11, 16)}${bitis ? ' - ' + bitis.slice(11, 16) : ''}`;
    }

    const rawTitle = parsed.baslik && parsed.baslik !== part
      ? parsed.baslik
      : (rec.cleanedText ? rec.cleanedText.replace(/\b\d{1,2}:\d{2}(-\d{1,2}:\d{2})?\b/g, '').trim() : parsed.baslik);
    const cleanedVerb = (rawTitle || 'Yeni Program').replace(/\s+(ekle|koy|ayarla|planla|oluştur|yaz)$/i, '').trim();
    const finalTitle = cleanedVerb || 'Yeni Program';

    parsedItems.push({
      baslik: finalTitle,
      tip,
      baslangic,
      bitis,
      tum_gun: parsed.tum_gun,
      rrule,
      konum_metni: parsed.konum_metni || '',
      konum_turu: parsed.konum_turu,
      etiketler: parsed.etiketler.length > 0 ? parsed.etiketler : ['takvim', 'program'],
      oncelik: isExam ? 'P1' : parsed.oncelik,
      geri_sayim: isExam,
      ozet,
    });
  }

  const hasRecurrence = parsedItems.some((it) => it.rrule);
  let mesaj = '';
  if (parsedItems.length === 1) {
    const single = parsedItems[0];
    if (single.rrule) {
      mesaj = `Harika! "${single.baslik}" için periyodik programınızı hazırladım (${single.ozet}). Takviminizde nötr gri çip olarak gösterilecektir.`;
    } else {
      mesaj = `"${single.baslik}" etkinliğiniz ${single.ozet} için hazırlandı.`;
    }
  } else {
    mesaj = `${parsedItems.length} maddelik programınızı hazırladım. ${hasRecurrence ? 'Periyodik olanlar takvimde gri çip olarak işaretlendi.' : ''}`;
  }

  return {
    mesaj,
    items: parsedItems,
  };
}

/**
 * Calls the server-side AI schedule assistant endpoint with Gemini 3.8 Flash,
 * and falls back safely to the deterministic NLP parser if offline or error.
 */
export async function callAiScheduleAssistant(
  prompt: string,
  seciliTarih?: string
): Promise<AiScheduleAssistantResponse> {
  const simdiIso = new Date().toISOString();

  try {
    const response = await fetch('/api/ai-schedule-assistant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt,
        simdi: simdiIso,
        secili_tarih: seciliTarih,
      }),
    });

    if (!response.ok) {
      console.warn('AI schedule assistant server responded with non-200, using local fallback.');
      return deterministicScheduleFallback(prompt, simdiIso);
    }

    const data = await response.json();
    if (data && typeof data.mesaj === 'string' && Array.isArray(data.items) && data.items.length > 0) {
      return data as AiScheduleAssistantResponse;
    }

    return deterministicScheduleFallback(prompt, simdiIso);
  } catch (err) {
    console.error('Error calling /api/ai-schedule-assistant, using local fallback:', err);
    return deterministicScheduleFallback(prompt, simdiIso);
  }
}

/**
 * Converts an AiScheduleItem into a fully compliant PinItem ready to be saved in Zihinex.
 */
export function convertAiItemToPin(item: AiScheduleItem): PinItem {
  const nowIso = new Date().toISOString();
  const typeMeta = getPinTypeMeta(item.tip);
  const fbPlace = item.konum_metni.trim()
    ? matchFallbackIstanbulPlace(item.konum_metni.trim())
    : null;

  const isRec = Boolean(item.rrule);

  return {
    id: `pin-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tip: item.tip,
    typeSource: 'user',
    color: isRec ? 'gri' : null,
    colorSource: isRec ? 'user' : 'auto',
    emoji: typeMeta.defaultEmoji,
    baslik: item.baslik.trim(),
    durum: 'aktif',
    olusturma: nowIso,
    guncelleme: nowIso,
    tamamlanma: null,
    zaman: {
      baslangic: item.baslangic,
      bitis: item.bitis || null,
      tum_gun: item.tum_gun,
    },
    konum: item.konum_metni.trim()
      ? {
          tur: item.konum_turu || 'fiziksel',
          metin: fbPlace?.displayName || item.konum_metni.trim(),
          koordinat: fbPlace?.location,
          place_id: fbPlace?.placeId,
        }
      : {
          tur: 'yok',
          metin: '',
        },
    kisiler: [],
    etiketler: item.etiketler && item.etiketler.length > 0 ? item.etiketler : ['takvim', 'program'],
    oncelik: item.oncelik || 'P3',
    prioritySource: 'auto',
    not: item.ozet ? `Yapay Zeka Program Asistanı ile oluşturuldu: ${item.ozet}` : '',
    not_bloklari: [
      {
        id: `blk-${Date.now()}`,
        tip: 'paragraf',
        icerik: item.ozet ? `Plan: ${item.ozet}` : '',
      },
    ],
    geri_sayim: {
      goster: item.geri_sayim,
      baslangic: item.geri_sayim ? nowIso : null,
    },
    countdown: createDefaultCountdownConfig(
      item.geri_sayim,
      item.geri_sayim ? nowIso : null
    ),
    hatirlatma_dk: item.tum_gun ? -480 : 30,
    tekrar: isRec
      ? {
          rrule: item.rrule!,
        }
      : null,
    rrule: item.rrule || null,
    ham_metin: null,
    kaynak: 'takvim',
  };
}
