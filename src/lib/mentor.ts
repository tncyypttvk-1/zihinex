import { PinItem } from '../types/zihinex';
import { AiScheduleItem, convertAiItemToPin } from './aiAssistant';
import { toIstanbulDateKey, extractTimeHHmmInIstanbul } from './recurrence';
import { MENTOR_HAFTALAR, MENTOR_PROGRAM_SURUMU, MentorWeekPlan, openItemsOfWeek } from './mentorProgram';

/**
 * Mentor (AI engineer koçu) — Bugün ekranına gömülü kişisel çalışma asistanı.
 * Bu dosyadaki fonksiyonlar saf (pure) tutuldu: hem istemci hem sunucu kullanır,
 * hem de `mentor.test.ts` ile test edilir.
 */

export type MentorCategory = 'teknik' | 'proje' | 'kariyer' | 'ingilizce';

export interface MentorTask {
  baslik: string;
  kategori: MentorCategory;
  dakika: number;
  aciklama: string;
  /** "HH:mm" (Europe/Istanbul). Sunucu ya da `scheduleMentorTasks` doldurur. */
  saat?: string | null;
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

export interface MentorPhase {
  baslangic_hafta: number;
  bitis_hafta: number;
  baslik: string;
  maddeler: string[];
}

export interface MentorLifeNote {
  tarih: string;
  metin: string;
  ozet?: string;
}

export interface MentorState {
  baslangic_tarihi: string; // YYYY-MM-DD, 1. haftanın pazartesisi
  gunluk_dakika: number;
  profil: string;
  fazlar: MentorPhase[];
  hayat_notlari: MentorLifeNote[];
  son_plan: MentorDailyPlan | null;
  eklenen_gorevler: Record<string, string[]>; // tarih -> eklenen görev başlıkları
  /** Haftalık program (proje adımlarıyla). */
  haftalar: MentorWeekPlan[];
  /** "<hafta>:<sıra>" → tamamlandı mı (sıra "p" = proje adımı). */
  tamamlanan: Record<string, boolean>;
  /** Varsayılan programın sürümü; eski kayıtları yeni programa taşımak için. */
  plan_surumu: number;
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
  fazlar: [
    {
      baslangic_hafta: 1,
      bitis_hafta: 4,
      baslik: 'Derin öğrenme ve matematik temeli',
      maddeler: ['Karpathy micrograd: kendi micrograd’ını yaz', 'PyTorch temelleri ve backprop', 'Lineer cebir, olasılık, türev', 'Proje 1: micrograd-tr (testli, README’li)'],
    },
    {
      baslangic_hafta: 5,
      bitis_hafta: 9,
      baslik: 'Transformer ve yazılım mühendisliği',
      maddeler: ['makemore → nanoGPT: Transformer’ı sıfırdan yaz', 'Python paketi, testler, type hints, git akışı', 'Turkcell başvurusu (15 Ocak)', 'Proje 2: minigpt-tr + Hugging Face demo'],
    },
    {
      baslangic_hafta: 10,
      bitis_hafta: 14,
      baslik: 'Production ve LLMOps',
      maddeler: ['FastAPI, Docker, vektör DB', 'Sistematik eval, maliyet/latency', 'AWS deploy + GitHub Actions', 'Proje 3: Prometheus v2 canlıda'],
    },
    {
      baslangic_hafta: 15,
      bitis_hafta: 18,
      baslik: 'Agent ve uçtan uca ürün',
      maddeler: ['Tool use, MCP, agent döngüsü', 'Agent eval ve güvenlik', 'Klasik ML tekrarı', 'Proje 4: Zihinex Mentor agent'],
    },
    {
      baslangic_hafta: 19,
      bitis_hafta: 22,
      baslik: 'Portföy, başvuru ve mülakat',
      maddeler: ['Portföy sitesi + İngilizce CV', 'Staj/junior başvuruları', 'DSA, SQL, ML sistem tasarımı, İngilizce mülakat', 'Proje 5: portföy v1.0 (Nisan sonu)'],
    },
  ],
  hayat_notlari: [],
  son_plan: null,
  eklenen_gorevler: {},
  haftalar: MENTOR_HAFTALAR,
  tamamlanan: {},
  plan_surumu: MENTOR_PROGRAM_SURUMU,
};

/**
 * IndexedDB'den gelen (eski olabilir) durumu tamamlar. Program sürümü eskiyse
 * yol haritası ve haftalık program yeni varsayılana taşınır; hayat notları,
 * son plan ve eklenen görevler korunur.
 */
export function normalizeMentorState(raw: Partial<MentorState> | null | undefined): MentorState {
  const base: MentorState = { ...DEFAULT_MENTOR_STATE, ...(raw || {}) };
  if (!raw || (raw.plan_surumu || 0) < MENTOR_PROGRAM_SURUMU) {
    return {
      ...base,
      fazlar: DEFAULT_MENTOR_STATE.fazlar,
      haftalar: MENTOR_HAFTALAR,
      tamamlanan: raw?.tamamlanan || {},
      plan_surumu: MENTOR_PROGRAM_SURUMU,
    };
  }
  return {
    ...base,
    haftalar: Array.isArray(base.haftalar) && base.haftalar.length ? base.haftalar : MENTOR_HAFTALAR,
    tamamlanan: base.tamamlanan || {},
  };
}

export function getWeekPlan(state: MentorState, dateKey: string): MentorWeekPlan | null {
  const w = getMentorWeek(state, dateKey);
  return (state.haftalar || []).find((h) => h.hafta === w) || null;
}

const GUN_ADLARI = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export function dayNameOf(dateKey: string): string {
  return GUN_ADLARI[new Date(`${dateKey}T12:00:00+03:00`).getUTCDay()] || '';
}

export function getMentorWeek(state: MentorState, dateKey: string): number {
  const start = Date.parse(`${state.baslangic_tarihi}T12:00:00+03:00`);
  const now = Date.parse(`${dateKey}T12:00:00+03:00`);
  if (Number.isNaN(start) || Number.isNaN(now)) return 1;
  return Math.max(1, Math.floor((now - start) / (7 * 864e5)) + 1);
}

export function getCurrentPhase(state: MentorState, dateKey: string): MentorPhase | null {
  const w = getMentorWeek(state, dateKey);
  return state.fazlar.find((f) => w >= f.baslangic_hafta && w <= f.bitis_hafta) || null;
}

const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
export const minToHHmm = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Bugünün saatli kayıtlarını dolu zaman aralıklarına çevirir. */
export function computeBusySlots(pins: PinItem[], dateKey: string): BusySlot[] {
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
  state: MentorState,
  dateKey: string,
  busy: BusySlot[],
  fromMin: number
): MentorDailyPlan {
  const dow = new Date(`${dateKey}T12:00:00+03:00`).getUTCDay();
  const phase = getCurrentPhase(state, dateKey);
  const busyMin = busy.reduce((s, b) => s + (b.bit - b.bas), 0);
  const deep = busyMin >= 180 ? 45 : 90;
  const r = RITIM[dow];
  const weekPlan = getWeekPlan(state, dateKey);
  const open = weekPlan ? openItemsOfWeek(weekPlan, state.tamamlanan || {}) : [];
  const firstItem = open[0] || phase?.maddeler[0];
  const tasks: MentorTask[] = [
    {
      baslik: firstItem && (open.length > 0 || dow === 1 || dow === 4) ? firstItem.slice(0, 120) : r.baslik,
      kategori: dow === 6 || firstItem?.startsWith('Proje:') ? 'proje' : 'teknik',
      dakika: weekPlan?.hafif ? Math.min(deep, 45) : deep,
      aciklama: r.aciklama,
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
    odak: phase ? `${phase.baslik} · ${r.baslik}` : r.baslik,
    mesaj: 'Gemini’ye ulaşılamadı; haftalık ritme göre yerel bir plan hazırladım.',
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
    not: task.aciklama ? `Mentor: ${task.aciklama}` : 'Mentor görevi',
    not_bloklari: task.aciklama
      ? [{ id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, tip: 'paragraf', icerik: task.aciklama }]
      : [],
  };
}

export interface MentorRequestPayload {
  tarih: string;
  gun_adi: string;
  hafta: number;
  simdi_saat: string;
  state: Pick<MentorState, 'profil' | 'fazlar' | 'hayat_notlari' | 'gunluk_dakika'>;
  dolu_saatler: BusySlot[];
  dunku_gorevler: { baslik: string; tamamlandi: boolean }[];
  /** Bu haftanın programı: başlık, proje adımı ve henüz yapılmamış maddeler. */
  bu_hafta?: { baslik: string; proje: string | null; acik_maddeler: string[]; hafif: boolean } | null;
}

export function buildMentorPayload(
  state: MentorState,
  todayPins: PinItem[],
  allPins: PinItem[],
  nowMs: number
): MentorRequestPayload {
  const tarih = toIstanbulDateKey(nowMs);
  const dun = toIstanbulDateKey(nowMs - 864e5);
  const weekPlan = getWeekPlan(state, tarih);
  return {
    tarih,
    gun_adi: dayNameOf(tarih),
    hafta: getMentorWeek(state, tarih),
    simdi_saat: extractTimeHHmmInIstanbul(new Date(nowMs).toISOString()),
    state: {
      profil: state.profil,
      fazlar: state.fazlar,
      hayat_notlari: state.hayat_notlari.slice(-5),
      gunluk_dakika: state.gunluk_dakika,
    },
    dolu_saatler: computeBusySlots(todayPins, tarih),
    dunku_gorevler: allPins
      .filter((p) => p.etiketler.some((e) => e.startsWith('mentor')) && p.zaman.baslangic && toIstanbulDateKey(p.zaman.baslangic) === dun)
      .map((p) => ({ baslik: p.baslik, tamamlandi: p.durum === 'tamamlandi' })),
    bu_hafta: weekPlan
      ? {
          baslik: weekPlan.baslik,
          proje: weekPlan.proje || null,
          acik_maddeler: openItemsOfWeek(weekPlan, state.tamamlanan || {}),
          hafif: !!weekPlan.hafif,
        }
      : null,
  };
}

export async function requestMentorDailyPlan(
  state: MentorState,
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
  return deterministicMentorPlan(state, payload.tarih, payload.dolu_saatler, fromMin);
}

export async function requestMentorRevision(
  state: MentorState,
  not: string,
  tarih: string
): Promise<{ fazlar: MentorPhase[] | null; ozet: string }> {
  try {
    const res = await fetch('/api/mentor/revise-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        not,
        tarih,
        hafta: getMentorWeek(state, tarih),
        state: { profil: state.profil, fazlar: state.fazlar, hayat_notlari: state.hayat_notlari.slice(-5) },
      }),
    });
    if (res.ok && res.status !== 204) {
      const data = await res.json();
      if (Array.isArray(data?.fazlar) && data.fazlar.length > 0) {
        const fazlar: MentorPhase[] = data.fazlar
          .map((f: any) => ({
            baslangic_hafta: Number(f.baslangic_hafta),
            bitis_hafta: Number(f.bitis_hafta),
            baslik: String(f.baslik || ''),
            maddeler: Array.isArray(f.maddeler) ? f.maddeler.map(String) : [],
          }))
          .filter((f: MentorPhase) => f.baslik && f.baslangic_hafta > 0 && f.bitis_hafta >= f.baslangic_hafta);
        if (fazlar.length > 0) return { fazlar, ozet: String(data.ozet || 'Plan güncellendi.') };
      }
      if (typeof data?.ozet === 'string') return { fazlar: null, ozet: data.ozet };
    }
  } catch (err) {
    console.error('Mentor revizyonu alınamadı:', err);
  }
  return { fazlar: null, ozet: 'Notunu kaydettim. Gemini’ye ulaşılamadığı için yol haritası değişmedi; günlük planlar bu notu dikkate alacak.' };
}
