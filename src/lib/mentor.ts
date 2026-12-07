import { PinItem } from '../types/zihinex';
import { AiScheduleItem, convertAiItemToPin } from './aiAssistant';
import { toIstanbulDateKey, extractTimeHHmmInIstanbul } from './recurrence';
import {
  UserProgram,
  acikMaddeler,
  aktifFazBul,
  programHaftasi,
  programiDogrula as dogrulaUserProgram,
} from './userProgram';
import { WorkoutProgram, workoutBusySlotsForDate } from './workoutProgram';

/**
 * Mentor (AI engineer koçu & Dinamik Gün-Gün Program Planlayıcı)
 * Bu dosyadaki fonksiyonlar saf (pure) tutuldu: hem istemci hem sunucu kullanır,
 * hem de `mentor.test.ts` ile test edilir.
 */

export type MentorCategory = 'teknik' | 'proje' | 'kariyer' | 'ingilizce';

export type MentorTaskStatus = 'bekliyor' | 'tamamlandi' | 'calisilamadi';

export interface MentorTask {
  id?: string;
  baslik: string;
  kategori: MentorCategory;
  dakika: number;
  aciklama: string;
  /** "HH:mm" (Europe/Istanbul). Sunucu ya da `scheduleMentorTasks` doldurur. */
  saat?: string | null;
  durum?: MentorTaskStatus;
  pinId?: string;
}

export interface MentorWord {
  kelime: string;
  anlam: string;
  ornek: string;
}

export interface MentorDailyPlan {
  tarih: string; // YYYY-MM-DD
  odak: string;
  mesaj: string;
  gorevler: MentorTask[];
  speaking_konusu: string;
  kelimeler: MentorWord[];
  kaynak: 'gemini' | 'yerel';
}

export interface MentorProgramDay {
  tarih: string; // YYYY-MM-DD
  gun_adi: string;
  odak: string;
  gorevler: MentorTask[];
}

export interface MentorProgram {
  id: string;
  baslik: string;
  hedef_metin: string;
  baslangic_tarihi: string; // YYYY-MM-DD
  gun_sayisi: number;
  gunluk_dakika: number;
  ozet: string;
  gunler: MentorProgramDay[];
  olusturma: string;
  guncelleme: string;
  kaynak: 'gemini' | 'yerel';
}

export type ProgramRevisionEvent =
  | {
      tip: 'calisilamadi';
      dayIndex: number;
      taskIndex: number;
      not?: string;
    }
  | {
      tip: 'erken_bitti';
      dayIndex: number;
      taskIndex: number;
      not?: string;
    }
  | {
      tip: 'ozel_degisiklik';
      not: string;
    };

export interface MentorLifeNote {
  tarih: string;
  metin: string;
  ozet?: string;
}

export interface MentorState {
  baslangic_tarihi: string; // YYYY-MM-DD, 1. haftanın pazartesisi
  gunluk_dakika: number;
  profil: string;
  hayat_notlari: MentorLifeNote[];
  son_plan: MentorDailyPlan | null;
  eklenen_gorevler: Record<string, string[]>; // tarih -> eklenen görev başlıkları
  aktif_program?: MentorProgram | null;
}

export interface BusySlot {
  baslik: string;
  bas: number; // dakika (gün içi)
  bit: number;
}

export const DEFAULT_MENTOR_STATE: MentorState = {
  baslangic_tarihi: '2026-11-30',
  gunluk_dakika: 180,
  profil:
    'İstanbul. İşletme lisans + Web Tasarımı ön lisans (devam). Python, R, SQL, React+TS. QLoRA fine-tune, RAG, agent, Gradio/Streamlit, Hugging Face. ' +
    'Projeler: Prometheus öğrenci asistanı (Qwen2.5-1.5B QLoRA + RAG + agent), Zihinex (bu uygulama), AI Performance Coach. ' +
    'Data Engineering Bootcamp (Pzt+Çar 16:00-20:00, 23 Aralık 2026 bitiyor). Hedef: AI engineer staj/junior, Turkcell Yarının Teknoloji Liderleri (son başvuru 15 Ocak 2027). ' +
    'İngilizce B1, speaking zayıf.',
  hayat_notlari: [],
  son_plan: null,
  eklenen_gorevler: {},
  aktif_program: null,
};

const GUN_ADLARI = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export function dayNameOf(dateKey: string): string {
  return GUN_ADLARI[new Date(`${dateKey}T12:00:00+03:00`).getUTCDay()] || '';
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const baseMs = Date.parse(`${dateKey}T12:00:00+03:00`);
  if (Number.isNaN(baseMs)) return dateKey;
  return toIstanbulDateKey(baseMs + deltaDays * 864e5);
}

export const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
export const minToHHmm = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Belirli bir günün saatli kayıtlarını (ve varsa aktif antrenman saatlerini) dolu zaman aralıklarına çevirir. */
export function computeBusySlots(
  pins: PinItem[],
  dateKey: string,
  workoutProgram?: WorkoutProgram | null
): BusySlot[] {
  const slots: BusySlot[] = [];
  for (const pin of pins) {
    if (pin.zaman.tum_gun || !pin.zaman.baslangic) continue;
    if (pin.durum === 'tamamlandi' || pin.durum === 'arsiv') continue;
    if (toIstanbulDateKey(pin.zaman.baslangic) !== dateKey) continue;
    const bas = toMin(extractTimeHHmmInIstanbul(pin.zaman.baslangic));
    let bit = bas + 60;
    if (pin.zaman.bitis && toIstanbulDateKey(pin.zaman.bitis) === dateKey) {
      bit = Math.max(bas + 15, toMin(extractTimeHHmmInIstanbul(pin.zaman.bitis)));
    }
    slots.push({ baslik: pin.baslik, bas, bit });
  }
  if (workoutProgram) {
    const wSlots = workoutBusySlotsForDate(workoutProgram, dateKey);
    for (const ws of wSlots) {
      slots.push(ws);
    }
  }
  return slots.sort((a, b) => a.bas - b.bas);
}

/**
 * Görevleri boş aralıklara sırayla yerleştirir. Dolu aralıkların ±10 dk çevresini boş saymaz.
 * Sığmayan görev `saat: null` kalır (Gelen Kutusu'na gider).
 */
export function scheduleMentorTasks(
  tasks: MentorTask[],
  busy: BusySlot[],
  fromMin: number,
  dayEndMin = 23 * 60
): MentorTask[] {
  const blocked = busy.map((b) => ({ bas: b.bas - 10, bit: b.bit + 10 }));
  let cursor = Math.max(fromMin, 8 * 60);
  cursor = Math.ceil(cursor / 15) * 15;
  return tasks.map((task) => {
    const dur = Math.max(10, Math.min(240, Math.round(task.dakika) || 30));
    let start = cursor;
    // ilk çakışmasız başlangıcı bul
    for (let guard = 0; guard < 50; guard++) {
      const clash = blocked.find((b) => start < b.bit && start + dur > b.bas);
      if (!clash) break;
      start = Math.ceil(clash.bit / 15) * 15;
    }
    if (start + dur > dayEndMin) return { ...task, dakika: dur, saat: null };
    cursor = start + dur + 10;
    return { ...task, dakika: dur, saat: minToHHmm(start) };
  });
}

/** Gemini'ye ulaşılamadığında kullanılan haftalık ritim. */
const RITIM: Record<number, { baslik: string; aciklama: string }> = {
  1: { baslik: 'Derin öğrenme çalışması', aciklama: 'Fazdaki ilk maddeden devam et; kodu kendin yaz, notebook’u GitHub’a koy.' },
  2: { baslik: 'Matematik: lineer cebir / olasılık', aciklama: '3Blue1Brown bir bölüm + 10 alıştırma.' },
  3: { baslik: 'Backend ve production pratiği', aciklama: 'FastAPI ile küçük bir uç nokta yaz ve test et.' },
  4: { baslik: 'Derin öğrenme çalışması', aciklama: 'Dünkü konuyu tekrar et, bir adım ileri götür.' },
  5: { baslik: 'LLM ve eval', aciklama: 'Bir projende eval setini büyüt ya da yeni metrik ekle.' },
  6: { baslik: 'Mini proje', aciklama: 'Turkcell yarışmasına bağlanabilecek küçük bir prototip.' },
  0: { baslik: 'Haftalık tekrar', aciklama: 'Haftanın notlarını özetle, gelecek haftayı planla.' },
};

export function deterministicMentorPlan(
  _state: MentorState,
  userProgram: UserProgram,
  dateKey: string,
  busy: BusySlot[],
  fromMin: number
): MentorDailyPlan {
  const dow = new Date(`${dateKey}T12:00:00+03:00`).getUTCDay();
  const haftaNo = programHaftasi(userProgram, dateKey);
  const week = userProgram.haftalar.find((w) => w.hafta === haftaNo) || null;
  const phase = aktifFazBul(userProgram, haftaNo);
  const openItems = week ? acikMaddeler(week) : [];
  const busyMin = busy.reduce((s, b) => s + (b.bit - b.bas), 0);
  const deep = busyMin >= 180 || week?.hafif ? 45 : 90;
  const r = RITIM[dow];
  const primaryItem =
    dow === 6
      ? openItems.find((m) => m.tur === 'proje') || openItems[0]
      : openItems.find((m) => m.tur === 'calisma') || openItems[0];

  const tasks: MentorTask[] = [
    {
      baslik: primaryItem ? primaryItem.metin : r.baslik,
      kategori: primaryItem?.tur === 'proje' || dow === 6 ? 'proje' : 'teknik',
      dakika: deep,
      aciklama: primaryItem?.not || (week ? `Hafta ${week.hafta} (${week.baslik}): ${r.aciklama}` : r.aciklama),
    },
    { baslik: 'LeetCode easy: 1 soru', kategori: 'teknik', dakika: 20, aciklama: 'Çözümü İngilizce açıklayarak yaz.' },
    { baslik: 'İngilizce kelime tekrarı', kategori: 'ingilizce', dakika: 15, aciklama: 'Dünkü kelimeler + 8 yeni kelime.' },
    { baslik: 'Speaking: 2 dk kayıt', kategori: 'ingilizce', dakika: 15, aciklama: 'Konuyu sesli anlat, kaydı dinle, tekrar et.' },
  ];
  if (busy.some((b) => /bootcamp|data engineering|ders/i.test(b.baslik))) {
    tasks.push({ baslik: 'Bootcamp dersi sonrası 20 dk tekrar', kategori: 'teknik', dakika: 20, aciklama: 'Dersin 3 ana fikrini kendi cümlelerinle not et.' });
  }
  return {
    tarih: dateKey,
    odak: week ? `${phase ? `${phase.baslik} · ` : ''}${week.baslik}` : r.baslik,
    mesaj: 'Gemini’ye ulaşılamadı; bu haftanın program maddelerine göre yerel bir plan hazırladım.',
    gorevler: scheduleMentorTasks(tasks, busy, fromMin),
    speaking_konusu: 'Describe a technical problem you solved recently and what you learned.',
    kelimeler: [],
    kaynak: 'yerel',
  };
}

/** Sunucudan gelen ham JSON'u doğrular, bozuk alanları atar. */
export function sanitizeMentorPlan(raw: any, dateKey: string): Omit<MentorDailyPlan, 'kaynak'> | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.gorevler)) return null;
  const kats: MentorCategory[] = ['teknik', 'proje', 'kariyer', 'ingilizce'];
  const gorevler: MentorTask[] = raw.gorevler
    .filter((g: any) => g && typeof g.baslik === 'string' && g.baslik.trim())
    .slice(0, 8)
    .map((g: any) => ({
      baslik: String(g.baslik).trim().slice(0, 120),
      kategori: kats.includes(g.kategori) ? g.kategori : 'teknik',
      dakika: Number(g.dakika) || 30,
      aciklama: String(g.aciklama || '').slice(0, 400),
      saat: typeof g.saat === 'string' && /^\d{2}:\d{2}$/.test(g.saat) ? g.saat : null,
    }));
  if (gorevler.length === 0) return null;
  return {
    tarih: dateKey,
    odak: String(raw.odak || '').slice(0, 200),
    mesaj: String(raw.mesaj || '').slice(0, 600),
    gorevler,
    speaking_konusu: String(raw.speaking_konusu || ''),
    kelimeler: Array.isArray(raw.kelimeler)
      ? raw.kelimeler
          .filter((k: any) => k && typeof k.kelime === 'string')
          .slice(0, 10)
          .map((k: any) => ({ kelime: String(k.kelime), anlam: String(k.anlam || ''), ornek: String(k.ornek || '') }))
      : [],
  };
}

/** Mentor görevini Zihinex kaydına (PinItem) çevirir. */
export function mentorTaskToPin(task: MentorTask, dateKey: string): PinItem {
  const item: AiScheduleItem = {
    baslik: task.baslik,
    tip: 'gorev',
    baslangic: task.saat ? `${dateKey}T${task.saat}:00+03:00` : `${dateKey}T00:00:00+03:00`,
    bitis: task.saat
      ? `${dateKey}T${minToHHmm(Math.min(toMin(task.saat) + task.dakika, 23 * 60 + 59))}:00+03:00`
      : `${toIstanbulDateKey(Date.parse(`${dateKey}T12:00:00+03:00`) + 864e5)}T00:00:00+03:00`,
    tum_gun: !task.saat,
    rrule: null,
    konum_metni: '',
    konum_turu: 'yok',
    etiketler: [`mentor/${task.kategori}`],
    oncelik: task.kategori === 'teknik' ? 'P2' : 'P3',
    geri_sayim: false,
    ozet: task.aciklama,
  };
  const pin = convertAiItemToPin(item);
  return {
    ...pin,
    id: task.pinId || pin.id,
    durum: task.durum === 'tamamlandi' ? 'tamamlandi' : 'aktif',
    not: task.aciklama ? `Mentor: ${task.aciklama}` : 'Mentor görevi',
    not_bloklari: task.aciklama
      ? [{ id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, tip: 'paragraf', icerik: task.aciklama }]
      : [],
  };
}

/* ━━━ GÜN GÜN PROGRAM OLUŞTURMA VE ANLIK REVİZYON MOTORU ━━━ */

function makeTaskId(prefix = 'pt'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Programdaki tüm günlerin 'bekliyor' görevlerini, takvimdeki mevcut dolu slotların
 * ve bugünün şu anki saatinin etrafındaki boşluklara yerleştirir.
 */
export function scheduleProgramDays(
  gunler: MentorProgramDay[],
  allPins: PinItem[],
  nowMs: number,
  options?: {
    dayEndMinOverrideByDate?: Record<string, number>;
    workoutProgram?: WorkoutProgram | null;
  }
): MentorProgramDay[] {
  const todayKey = toIstanbulDateKey(nowMs);
  const nowHHmm = extractTimeHHmmInIstanbul(new Date(nowMs).toISOString());
  const nowMin = toMin(nowHHmm);

  return gunler.map((day) => {
    // Program dışı takvim kayıtları + o gün programda zaten tamamlanmış görevler dolu slot sayılır
    const nonProgramPins = allPins.filter(
      (p) => !day.gorevler.some((gt) => gt.pinId && gt.pinId === p.id)
    );
    const calendarBusy = computeBusySlots(
      nonProgramPins,
      day.tarih,
      options?.workoutProgram
    );

    const completedTasks = day.gorevler.filter((g) => g.durum === 'tamamlandi');
    const skippedTasks = day.gorevler.filter((g) => g.durum === 'calisilamadi');
    const pendingTasks = day.gorevler.filter(
      (g) => !g.durum || g.durum === 'bekliyor'
    );

    const completedBusy: BusySlot[] = completedTasks
      .filter((t) => t.saat)
      .map((t) => ({
        baslik: t.baslik,
        bas: toMin(t.saat!),
        bit: toMin(t.saat!) + t.dakika,
      }));

    const combinedBusy = [...calendarBusy, ...completedBusy].sort((a, b) => a.bas - b.bas);

    const fromMin =
      day.tarih < todayKey
        ? 23 * 60
        : day.tarih === todayKey
        ? Math.max(9 * 60, nowMin + 5)
        : 9 * 60;

    const dayEndMin = options?.dayEndMinOverrideByDate?.[day.tarih] ?? 22 * 60 + 30;

    const scheduledPending = scheduleMentorTasks(
      pendingTasks.map((t) => ({ ...t, id: t.id || makeTaskId(), durum: 'bekliyor' })),
      combinedBusy,
      fromMin,
      dayEndMin
    );

    return {
      ...day,
      gun_adi: day.gun_adi || dayNameOf(day.tarih),
      gorevler: [...completedTasks, ...scheduledPending, ...skippedTasks],
    };
  });
}

function detectCategoryFromText(text: string): MentorCategory {
  const lower = text.toLocaleLowerCase('tr-TR');
  if (/(ingilizce|english|speaking|kelime|reading|listening|ielts|toefl)/i.test(lower)) {
    return 'ingilizce';
  }
  if (/(proje|portfolio|portföy|uygulama|github|deploy|prototype|prototip)/i.test(lower)) {
    return 'proje';
  }
  if (/(cv|mülakat|başvuru|staj|kariyer|linkedin|turkcell)/i.test(lower)) {
    return 'kariyer';
  }
  return 'teknik';
}

/**
 * Kullanıcının verdiği serbest plan metnini günlere bölerek takvim boşluklarına yerleştirir.
 */
export function deterministicProgramFromText(
  planMetni: string,
  gunSayisi: number,
  gunlukDakika: number,
  allPins: PinItem[],
  nowMs: number,
  workoutProgram?: WorkoutProgram | null
): MentorProgram {
  const todayKey = toIstanbulDateKey(nowMs);
  const clampedDays = Math.max(1, Math.min(21, Math.round(gunSayisi) || 5));
  const dailyBudget = Math.max(30, Math.min(480, Math.round(gunlukDakika) || 180));

  // Metindeki maddeleri çıkar (satır, virgül, noktalı virgül, "ve" ayraçları)
  const rawChunks = planMetni
    .split(/[\n;]+/)
    .flatMap((line) => line.split(','))
    .map((s) => s.replace(/^[\s\-•*\d.)]+/, '').trim())
    .filter((s) => s.length >= 2);

  const topics =
    rawChunks.length > 0 ? rawChunks : [planMetni.trim() || 'Odaklı çalışma bloğu'];

  const gunler: MentorProgramDay[] = [];

  for (let d = 0; d < clampedDays; d++) {
    const dateKey = addDaysToDateKey(todayKey, d);
    const gunAdi = dayNameOf(dateKey);
    const busy = computeBusySlots(allPins, dateKey, workoutProgram);
    const busyMin = busy.reduce((s, b) => s + (b.bit - b.bas), 0);

    // Eğer o gün çok ders/toplantı varsa çalışma bütçesini hafif azalt
    const effectiveBudget =
      busyMin >= 240
        ? Math.max(45, Math.round(dailyBudget * 0.55))
        : busyMin >= 120
        ? Math.max(60, Math.round(dailyBudget * 0.8))
        : dailyBudget;

    const tasks: MentorTask[] = [];

    if (topics.length >= clampedDays) {
      // Konuları günlere eşit dağıt
      const startIdx = Math.floor((d * topics.length) / clampedDays);
      const endIdx = Math.floor(((d + 1) * topics.length) / clampedDays);
      const dayTopics = topics.slice(startIdx, Math.max(startIdx + 1, endIdx));
      const perTaskMin = Math.max(30, Math.round(effectiveBudget / dayTopics.length / 15) * 15);
      for (const topic of dayTopics) {
        tasks.push({
          id: makeTaskId(),
          baslik: topic.slice(0, 100),
          kategori: detectCategoryFromText(topic),
          dakika: perTaskMin,
          aciklama: `${d + 1}. gün odak çalışması: ${topic}`,
          durum: 'bekliyor',
        });
      }
    } else {
      // Az konu varsa döngüsel olarak ilerleyen aşamalara böl (Temel -> Uygulama -> Pekiştirme)
      const topic = topics[d % topics.length];
      const mainDur = Math.max(45, Math.round((effectiveBudget * 0.65) / 15) * 15);
      const practiceDur = Math.max(20, effectiveBudget - mainDur);

      const phaseLabels = ['Konu çalışma & notlar', 'Uygulama & kodlama', 'Alıştırma & tekrar'];
      const phaseHint = phaseLabels[Math.floor(d / topics.length) % phaseLabels.length];

      tasks.push({
        id: makeTaskId(),
        baslik: `${topic.slice(0, 75)} (${phaseHint})`,
        kategori: detectCategoryFromText(topic),
        dakika: mainDur,
        aciklama: `${topic} üzerine ${phaseHint.toLowerCase()} bloğu.`,
        durum: 'bekliyor',
      });

      if (practiceDur >= 20) {
        tasks.push({
          id: makeTaskId(),
          baslik: `${topic.slice(0, 70)} — Mini soru / özet`,
          kategori: detectCategoryFromText(topic),
          dakika: practiceDur,
          aciklama: 'Öğrendiklerini kısa bir soru veya özetle pekiştir.',
          durum: 'bekliyor',
        });
      }
    }

    gunler.push({
      tarih: dateKey,
      gun_adi: gunAdi,
      odak: tasks[0]?.baslik || `${gunAdi} Çalışması`,
      gorevler: tasks,
    });
  }

  const scheduledDays = scheduleProgramDays(gunler, allPins, nowMs, {
    workoutProgram,
  });
  const nowIso = new Date(nowMs).toISOString();
  const shortTitle =
    planMetni.trim().length > 48
      ? `${planMetni.trim().slice(0, 48)}...`
      : planMetni.trim() || 'Çalışma Programı';

  return {
    id: `prog-${Date.now()}`,
    baslik: shortTitle,
    hedef_metin: planMetni.trim(),
    baslangic_tarihi: todayKey,
    gun_sayisi: clampedDays,
    gunluk_dakika: dailyBudget,
    ozet: `${clampedDays} günlük çalışma programı hazırlandı ve takvimindeki boş saatlere yerleştirildi.`,
    gunler: scheduledDays,
    olusturma: nowIso,
    guncelleme: nowIso,
    kaynak: 'yerel',
  };
}

/**
 * Gemini'den gelen çok günlük programı doğrular ve takvim boşluklarına yerleştirir.
 */
export function sanitizeGeneratedProgram(
  raw: any,
  hedefMetin: string,
  baslangicTarihi: string,
  gunSayisi: number,
  gunlukDakika: number,
  allPins: PinItem[],
  nowMs: number,
  workoutProgram?: WorkoutProgram | null
): MentorProgram | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.gunler) || raw.gunler.length === 0) {
    return null;
  }

  const kats: MentorCategory[] = ['teknik', 'proje', 'kariyer', 'ingilizce'];
  const gunler: MentorProgramDay[] = raw.gunler.map((g: any, idx: number) => {
    const dateKey =
      typeof g?.tarih === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.tarih)
        ? g.tarih
        : addDaysToDateKey(baslangicTarihi, idx);

    const rawTasks = Array.isArray(g?.gorevler) ? g.gorevler : [];
    const gorevler: MentorTask[] = rawTasks
      .filter((t: any) => t && typeof t.baslik === 'string' && t.baslik.trim())
      .map((t: any) => ({
        id: typeof t.id === 'string' && t.id ? t.id : makeTaskId(),
        baslik: String(t.baslik).trim().slice(0, 120),
        kategori: kats.includes(t.kategori) ? t.kategori : 'teknik',
        dakika: Math.max(10, Math.min(240, Number(t.dakika) || 45)),
        aciklama: String(t.aciklama || '').slice(0, 400),
        durum: ['bekliyor', 'tamamlandi', 'calisilamadi'].includes(t.durum)
          ? (t.durum as MentorTaskStatus)
          : 'bekliyor',
        pinId: typeof t.pinId === 'string' ? t.pinId : undefined,
      }));

    return {
      tarih: dateKey,
      gun_adi: dayNameOf(dateKey),
      odak: String(g?.odak || `${idx + 1}. Gün Çalışması`).slice(0, 200),
      gorevler,
    };
  });

  const scheduled = scheduleProgramDays(gunler, allPins, nowMs, {
    workoutProgram,
  });
  const nowIso = new Date(nowMs).toISOString();

  return {
    id: `prog-${Date.now()}`,
    baslik: String(raw.baslik || hedefMetin.slice(0, 50) || 'Çalışma Programı').slice(0, 120),
    hedef_metin: hedefMetin,
    baslangic_tarihi: baslangicTarihi,
    gun_sayisi: scheduled.length || gunSayisi,
    gunluk_dakika: gunlukDakika,
    ozet: String(raw.ozet || `${scheduled.length} günlük program takvim boşluklarına göre oluşturuldu.`),
    gunler: scheduled,
    olusturma: nowIso,
    guncelleme: nowIso,
    kaynak: 'gemini',
  };
}

/**
 * Anlık değişimlere göre (çalışılamadı, erken bitti veya özel kısıt notu) programı yerel olarak
 * yeniden dengeler ve takvimdeki boşluklara yerleştirir.
 */
export function applyLocalProgramRevision(
  program: MentorProgram,
  event: ProgramRevisionEvent,
  allPins: PinItem[],
  nowMs: number,
  workoutProgram?: WorkoutProgram | null
): MentorProgram {
  const gunler: MentorProgramDay[] = program.gunler.map((d) => ({
    ...d,
    gorevler: d.gorevler.map((g) => ({ ...g })),
  }));

  let ozet = program.ozet;
  const dayEndOverrides: Record<string, number> = {};
  const todayKey = toIstanbulDateKey(nowMs);

  if (event.tip === 'calisilamadi') {
    const day = gunler[event.dayIndex];
    const target = day?.gorevler[event.taskIndex];
    if (day && target) {
      // Görevi asıl yerinde "çalışılamadı" olarak işaretle, yeni bir "bekliyor" kopyasını sonraki güne taşı
      target.durum = 'calisilamadi';
      target.saat = null;

      const carriedTask: MentorTask = {
        id: makeTaskId('rev'),
        baslik: target.baslik.includes('(Telafi)')
          ? target.baslik
          : `${target.baslik} (Telafi)`,
        kategori: target.kategori,
        dakika: target.dakika,
        aciklama: `${day.tarih} gününden devredildi. ${target.aciklama}`.trim(),
        durum: 'bekliyor',
      };

      const nextDay = gunler[event.dayIndex + 1];
      if (nextDay) {
        // Ertesi günün bekleyen görevlerinin başına koy
        const firstPendingIdx = nextDay.gorevler.findIndex(
          (g) => !g.durum || g.durum === 'bekliyor'
        );
        if (firstPendingIdx >= 0) {
          nextDay.gorevler.splice(firstPendingIdx, 0, carriedTask);
        } else {
          nextDay.gorevler.push(carriedTask);
        }
        ozet = `"${target.baslik}" yapılamadığı için ${nextDay.tarih} (${nextDay.gun_adi}) gününe telafi olarak taşındı ve saatler güncellendi.`;
      } else {
        // Son günse programa yeni bir telafi günü ekle
        const extraDate = addDaysToDateKey(day.tarih, 1);
        gunler.push({
          tarih: extraDate,
          gun_adi: dayNameOf(extraDate),
          odak: `${target.baslik} Telafisi`,
          gorevler: [carriedTask],
        });
        ozet = `"${target.baslik}" için ${extraDate} (${dayNameOf(extraDate)}) tarihine ek telafi günü açıldı.`;
      }
    }
  } else if (event.tip === 'erken_bitti') {
    const day = gunler[event.dayIndex];
    const target = day?.gorevler[event.taskIndex];
    if (day && target) {
      target.durum = 'tamamlandi';

      // Eğer sonraki günde bekleyen görev varsa ve bugünde kalan süre uygunsa bugüne 1 görev çek
      const nextDay = gunler[event.dayIndex + 1];
      const todayPendingMin = day.gorevler
        .filter((g) => !g.durum || g.durum === 'bekliyor')
        .reduce((s, g) => s + g.dakika, 0);

      let pulledTitle: string | null = null;
      if (nextDay) {
        const nextPendingIdx = nextDay.gorevler.findIndex(
          (g) => !g.durum || g.durum === 'bekliyor'
        );
        if (nextPendingIdx >= 0) {
          const candidate = nextDay.gorevler[nextPendingIdx];
          if (todayPendingMin + candidate.dakika <= program.gunluk_dakika + 45) {
            nextDay.gorevler.splice(nextPendingIdx, 1);
            day.gorevler.push({ ...candidate, saat: null });
            pulledTitle = candidate.baslik;
          }
        }
      }

      ozet = pulledTitle
        ? `"${target.baslik}" erken bitirildi! Kalan görevler öne çekildi ve yarından "${pulledTitle}" bugüne eklendi.`
        : `"${target.baslik}" erken bitirildi! Bugünkü kalan görevler yeni boş zamana göre öne çekildi.`;
    }
  } else if (event.tip === 'ozel_degisiklik') {
    const lower = event.not.toLocaleLowerCase('tr-TR');

    // Örn: "18:00'den sonra çalışamayacağım" veya "akşam 6'dan sonra"
    const timeLimitMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(?:'?[dt][ae]n\s*sonra)/i);
    if (timeLimitMatch) {
      const limitHour = Math.min(23, Math.max(8, parseInt(timeLimitMatch[1], 10)));
      const limitMin = parseInt(timeLimitMatch[2] || '0', 10);
      const targetKey = lower.includes('yarın')
        ? addDaysToDateKey(todayKey, 1)
        : todayKey;
      dayEndOverrides[targetKey] = limitHour * 60 + limitMin;
    }

    // "bugün çalışamayacağım" / "yarın yokum" -> o günün bekleyenlerini ertesi güne taşı
    if (/(çalışamayacağ|yapamayacağ|hastayım|müsait değil|iptal|yokum)/i.test(lower) && !timeLimitMatch) {
      const targetKey = lower.includes('yarın') ? addDaysToDateKey(todayKey, 1) : todayKey;
      const idx = gunler.findIndex((d) => d.tarih === targetKey);
      if (idx >= 0) {
        const pending = gunler[idx].gorevler.filter((g) => !g.durum || g.durum === 'bekliyor');
        if (pending.length > 0) {
          gunler[idx].gorevler = gunler[idx].gorevler.map((g) =>
            !g.durum || g.durum === 'bekliyor'
              ? { ...g, durum: 'calisilamadi', saat: null }
              : g
          );
          const nextDay = gunler[idx + 1];
          const moved = pending.map((p) => ({ ...p, id: makeTaskId('rev'), saat: null, durum: 'bekliyor' as const }));
          if (nextDay) {
            nextDay.gorevler.unshift(...moved);
          } else {
            const extraDate = addDaysToDateKey(targetKey, 1);
            gunler.push({
              tarih: extraDate,
              gun_adi: dayNameOf(extraDate),
              odak: 'Devredilen Çalışmalar',
              gorevler: moved,
            });
          }
        }
      }
    }

    // "yarıya düşür" / "hafiflet" -> bekleyen görevlerin süresini azalt
    if (/(yarıya|hafiflet|yorgunum|azalt)/i.test(lower)) {
      const targetIdx = gunler.findIndex((d) => d.tarih >= todayKey);
      if (targetIdx >= 0) {
        gunler[targetIdx].gorevler = gunler[targetIdx].gorevler.map((g) =>
          !g.durum || g.durum === 'bekliyor'
            ? { ...g, dakika: Math.max(20, Math.round((g.dakika * 0.6) / 5) * 5) }
            : g
        );
      }
    }

    ozet = `Anlık güncelleme uygulandı: "${event.not.trim()}". Program saatleri takvimine göre yeniden düzenlendi.`;
  }

  // Bugünün saat sınırından taşan görevleri otomatik bir sonraki güne aktar
  let reschedDays = scheduleProgramDays(gunler, allPins, nowMs, {
    dayEndMinOverrideByDate: dayEndOverrides,
    workoutProgram,
  });

  for (let i = 0; i < reschedDays.length; i++) {
    const overflow = reschedDays[i].gorevler.filter(
      (g) => (!g.durum || g.durum === 'bekliyor') && g.saat === null
    );
    if (overflow.length > 0 && reschedDays[i].tarih >= todayKey) {
      reschedDays[i].gorevler = reschedDays[i].gorevler.filter(
        (g) => !((!g.durum || g.durum === 'bekliyor') && g.saat === null)
      );
      if (reschedDays[i + 1]) {
        reschedDays[i + 1].gorevler.unshift(
          ...overflow.map((o) => ({ ...o, saat: undefined }))
        );
      } else {
        const nextDate = addDaysToDateKey(reschedDays[i].tarih, 1);
        reschedDays.push({
          tarih: nextDate,
          gun_adi: dayNameOf(nextDate),
          odak: overflow[0].baslik,
          gorevler: overflow.map((o) => ({ ...o, saat: undefined })),
        });
      }
    }
  }

  reschedDays = scheduleProgramDays(reschedDays, allPins, nowMs, {
    dayEndMinOverrideByDate: dayEndOverrides,
    workoutProgram,
  });

  return {
    ...program,
    gun_sayisi: reschedDays.length,
    ozet,
    gunler: reschedDays,
    guncelleme: new Date(nowMs).toISOString(),
    kaynak: 'yerel',
  };
}

export async function requestGenerateProgram(
  planMetni: string,
  gunSayisi: number,
  gunlukDakika: number,
  allPins: PinItem[],
  nowMs: number,
  mentorState: MentorState,
  workoutProgram?: WorkoutProgram | null,
  userProgram?: UserProgram | null
): Promise<MentorProgram> {
  const todayKey = toIstanbulDateKey(nowMs);
  const busyByDay: Record<string, BusySlot[]> = {};
  for (let i = 0; i < gunSayisi; i++) {
    const dk = addDaysToDateKey(todayKey, i);
    busyByDay[dk] = computeBusySlots(allPins, dk, workoutProgram);
  }

  let haftaBilgisi = '';
  let openWeekItems: Array<{ metin: string; tur: string; not?: string }> = [];
  if (userProgram) {
    const haftaNo = programHaftasi(userProgram, todayKey);
    const week = userProgram.haftalar.find((w) => w.hafta === haftaNo);
    const faz = aktifFazBul(userProgram, haftaNo);
    if (week) {
      haftaBilgisi = `Hafta ${week.hafta} (${week.baslik})${faz ? ` · Faz: ${faz.baslik}` : ''}`;
      openWeekItems = acikMaddeler(week).map((m) => ({
        metin: m.metin,
        tur: m.tur,
        ...(m.not ? { not: m.not } : {}),
      }));
    }
  }

  try {
    const res = await fetch('/api/mentor/generate-program', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planMetni,
        gunSayisi,
        gunlukDakika,
        baslangicTarihi: todayKey,
        simdiSaat: extractTimeHHmmInIstanbul(new Date(nowMs).toISOString()),
        busyByDay,
        profil: mentorState.profil,
        haftaBilgisi,
        acikMaddeler: openWeekItems,
      }),
    });

    if (res.ok && res.status !== 204) {
      const data = await res.json();
      const sanitized = sanitizeGeneratedProgram(
        data,
        planMetni,
        todayKey,
        gunSayisi,
        gunlukDakika,
        allPins,
        nowMs,
        workoutProgram
      );
      if (sanitized) return sanitized;
    }
  } catch (err) {
    console.error('Gün gün program Gemini çağrısı başarısız, yerel planlayıcı kullanılıyor:', err);
  }

  return deterministicProgramFromText(
    planMetni,
    gunSayisi,
    gunlukDakika,
    allPins,
    nowMs,
    workoutProgram
  );
}

export async function requestReviseProgram(
  program: MentorProgram,
  event: ProgramRevisionEvent,
  allPins: PinItem[],
  nowMs: number,
  mentorState: MentorState,
  workoutProgram?: WorkoutProgram | null
): Promise<MentorProgram> {
  const todayKey = toIstanbulDateKey(nowMs);
  const busyByDay: Record<string, BusySlot[]> = {};
  for (const d of program.gunler) {
    busyByDay[d.tarih] = computeBusySlots(allPins, d.tarih, workoutProgram);
  }

  let eventDescription = '';
  if (event.tip === 'calisilamadi') {
    const day = program.gunler[event.dayIndex];
    const task = day?.gorevler[event.taskIndex];
    eventDescription = `Kullanıcı ${day?.tarih} günündeki "${task?.baslik}" (${task?.dakika} dk) çalışmasını YAPAMADI. ${event.not || ''}`;
  } else if (event.tip === 'erken_bitti') {
    const day = program.gunler[event.dayIndex];
    const task = day?.gorevler[event.taskIndex];
    eventDescription = `Kullanıcı ${day?.tarih} günündeki "${task?.baslik}" (${task?.dakika} dk) çalışmasını ERKEN BİTİRDİ. Kalan görevleri öne çek veya sonraki günden iş ekle. ${event.not || ''}`;
  } else {
    eventDescription = `Anlık değişiklik: ${event.not}`;
  }

  try {
    const res = await fetch('/api/mentor/revise-program', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        program,
        event,
        eventDescription,
        bugun: todayKey,
        simdiSaat: extractTimeHHmmInIstanbul(new Date(nowMs).toISOString()),
        busyByDay,
        profil: mentorState.profil,
      }),
    });

    if (res.ok && res.status !== 204) {
      const data = await res.json();
      const sanitized = sanitizeGeneratedProgram(
        data,
        program.hedef_metin,
        program.baslangic_tarihi,
        program.gun_sayisi,
        program.gunluk_dakika,
        allPins,
        nowMs,
        workoutProgram
      );
      if (sanitized) {
        return {
          ...sanitized,
          id: program.id,
          olusturma: program.olusturma,
          kaynak: 'gemini',
        };
      }
    }
  } catch (err) {
    console.error('Program anlık revizyonu Gemini hatası, yerel motor kullanılıyor:', err);
  }

  return applyLocalProgramRevision(program, event, allPins, nowMs, workoutProgram);
}

export interface MentorRequestPayload {
  tarih: string;
  gun_adi: string;
  hafta: number;
  hafta_baslik: string;
  aktif_faz_baslik: string;
  acik_maddeler: Array<{ metin: string; tur: string; not?: string }>;
  simdi_saat: string;
  state: Pick<MentorState, 'profil' | 'hayat_notlari' | 'gunluk_dakika'>;
  dolu_saatler: BusySlot[];
  dunku_gorevler: { baslik: string; tamamlandi: boolean }[];
}

export function buildMentorPayload(
  state: MentorState,
  userProgram: UserProgram,
  todayPins: PinItem[],
  allPins: PinItem[],
  nowMs: number,
  workoutProgram?: WorkoutProgram | null
): MentorRequestPayload {
  const tarih = toIstanbulDateKey(nowMs);
  const dun = toIstanbulDateKey(nowMs - 864e5);
  const hafta = programHaftasi(userProgram, tarih);
  const week = userProgram.haftalar.find((w) => w.hafta === hafta);
  const phase = aktifFazBul(userProgram, hafta);
  const acik = week
    ? acikMaddeler(week).map((m) => ({
        metin: m.metin,
        tur: m.tur,
        ...(m.not ? { not: m.not } : {}),
      }))
    : [];
  return {
    tarih,
    gun_adi: dayNameOf(tarih),
    hafta,
    hafta_baslik: week?.baslik || '',
    aktif_faz_baslik: phase?.baslik || '',
    acik_maddeler: acik,
    simdi_saat: extractTimeHHmmInIstanbul(new Date(nowMs).toISOString()),
    state: {
      profil: state.profil,
      hayat_notlari: state.hayat_notlari.slice(-5),
      gunluk_dakika: state.gunluk_dakika,
    },
    dolu_saatler: computeBusySlots(todayPins, tarih, workoutProgram),
    dunku_gorevler: allPins
      .filter((p) => p.etiketler.some((e) => e.startsWith('mentor')) && p.zaman.baslangic && toIstanbulDateKey(p.zaman.baslangic) === dun)
      .map((p) => ({ baslik: p.baslik, tamamlandi: p.durum === 'tamamlandi' })),
  };
}

export async function requestMentorDailyPlan(
  state: MentorState,
  userProgram: UserProgram,
  payload: MentorRequestPayload
): Promise<MentorDailyPlan> {
  const fromMin = toMin(payload.simdi_saat) + 15;
  try {
    const res = await fetch('/api/mentor/daily-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok && res.status !== 204) {
      const data = await res.json();
      const clean = sanitizeMentorPlan(data, payload.tarih);
      if (clean) {
        // Saatleri Gemini'ye bırakmıyoruz: takvimdeki boşluklara biz yerleştiriyoruz.
        return {
          ...clean,
          gorevler: scheduleMentorTasks(clean.gorevler, payload.dolu_saatler, fromMin),
          kaynak: data.kaynak === 'yerel' ? 'yerel' : 'gemini',
        };
      }
    }
  } catch (err) {
    console.error('Mentor planı alınamadı, yerel plan kullanılıyor:', err);
  }
  return deterministicMentorPlan(state, userProgram, payload.tarih, payload.dolu_saatler, fromMin);
}

export async function requestUserProgramRevision(
  currentProgram: UserProgram,
  istek: string,
  state: MentorState,
  tarih: string
): Promise<{
  program: UserProgram | null;
  ozet: string;
  kullanilabilirDegil?: boolean;
}> {
  try {
    const res = await fetch('/api/mentor/revise-user-program', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        istek,
        tarih,
        hafta: programHaftasi(currentProgram, tarih),
        program: currentProgram,
        profil: state.profil,
        hayat_notlari: state.hayat_notlari.slice(-5),
      }),
    });
    if (res.ok && res.status !== 204) {
      const data = await res.json();
      if (data?.program && typeof data.program === 'object') {
        const prevItemsById = new Map(
          currentProgram.haftalar.flatMap((h) => h.maddeler.map((m) => [m.id, m] as const))
        );
        const validated = dogrulaUserProgram(data.program);
        const merged: UserProgram = {
          ...validated,
          haftalar: validated.haftalar.map((h) => ({
            ...h,
            maddeler: h.maddeler.map((m) => {
              const prev = prevItemsById.get(m.id);
              return prev
                ? {
                    ...m,
                    tamamlandi: m.tamamlandi ?? prev.tamamlandi,
                    yetkinlik_id: m.yetkinlik_id ?? prev.yetkinlik_id,
                  }
                : m;
            }),
          })),
        };
        return {
          program: merged,
          ozet: String(data.ozet || 'Program güncelleme taslağı hazırlandı.'),
        };
      }
      if (typeof data?.ozet === 'string') {
        return { program: null, ozet: data.ozet };
      }
    }
  } catch (err) {
    console.error('Program revizyonu alınamadı:', err);
  }
  return {
    program: null,
    ozet: 'Gemini ile otomatik program güncelleme şu an kullanılamıyor; elle düzenleme yapabilirsin.',
    kullanilabilirDegil: true,
  };
}
