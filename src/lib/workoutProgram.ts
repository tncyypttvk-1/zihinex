import { PinItem } from '../types/zihinex';
import { toIstanbulDateKey } from './recurrence';

export type WorkoutDayKey = 'push' | 'pull' | 'legs' | 'upper';

export interface WorkoutExercise {
  id: string;
  ad: string;
  set: number;
  tekrar: string; // "8-10", "12", "AMRAP"
  agirlik?: string; // "60 kg", serbest metin
  dinlenme_sn?: number;
  not?: string;
}

export interface WorkoutDay {
  id: string;
  key: WorkoutDayKey | string; // kullanıcı yeni gün tipi ekleyebilir (ör. "arms")
  ad: string; // "Push", "Pull", "Legs", "Upper"
  gunler: number[]; // haftanın günleri: 1=Pzt ... 7=Paz
  saat: string; // "HH:mm" Europe/Istanbul
  sure_dk: number;
  egzersizler: WorkoutExercise[];
}

export interface WorkoutLogSet {
  tekrar?: number;
  agirlik?: number;
  tamamlandi: boolean;
}

export interface WorkoutLog {
  tarih: string; // YYYY-MM-DD
  gun_id: string;
  setler: Record<string, WorkoutLogSet[]>; // egzersiz id -> setler
  not?: string;
  bitti: boolean;
}

export interface WorkoutProgram {
  surum: number;
  aktif: boolean;
  gunler: WorkoutDay[];
  kayitlar: WorkoutLog[]; // son 120 gün tutulsun
}

export const VARSAYILAN_ANTRENMAN: WorkoutProgram = {
  surum: 1,
  aktif: true,
  gunler: [
    {
      id: 'push',
      key: 'push',
      ad: 'Push',
      gunler: [5],
      saat: '19:00',
      sure_dk: 75,
      egzersizler: [
        { id: 'push-1', ad: 'Bench Press', set: 4, tekrar: '6-8', dinlenme_sn: 150 },
        { id: 'push-2', ad: 'Incline Dumbbell Press', set: 3, tekrar: '8-10', dinlenme_sn: 120 },
        { id: 'push-3', ad: 'Overhead Press', set: 3, tekrar: '8-10', dinlenme_sn: 120 },
        { id: 'push-4', ad: 'Lateral Raise', set: 4, tekrar: '12-15', dinlenme_sn: 60 },
        { id: 'push-5', ad: 'Cable Fly', set: 3, tekrar: '12-15', dinlenme_sn: 60 },
        { id: 'push-6', ad: 'Triceps Pushdown', set: 3, tekrar: '10-12', dinlenme_sn: 60 },
      ],
    },
    {
      id: 'pull',
      key: 'pull',
      ad: 'Pull',
      gunler: [2],
      saat: '19:00',
      sure_dk: 75,
      egzersizler: [
        { id: 'pull-1', ad: 'Pull-up / Lat Pulldown', set: 4, tekrar: '6-10', dinlenme_sn: 150 },
        { id: 'pull-2', ad: 'Barbell Row', set: 4, tekrar: '8', dinlenme_sn: 120 },
        { id: 'pull-3', ad: 'Seated Cable Row', set: 3, tekrar: '10-12', dinlenme_sn: 90 },
        { id: 'pull-4', ad: 'Face Pull', set: 3, tekrar: '15', dinlenme_sn: 60 },
        { id: 'pull-5', ad: 'Barbell Curl', set: 3, tekrar: '8-10', dinlenme_sn: 60 },
        { id: 'pull-6', ad: 'Hammer Curl', set: 3, tekrar: '10-12', dinlenme_sn: 60 },
      ],
    },
    {
      id: 'legs',
      key: 'legs',
      ad: 'Legs',
      gunler: [4],
      saat: '19:00',
      sure_dk: 80,
      egzersizler: [
        { id: 'legs-1', ad: 'Squat', set: 4, tekrar: '5-8', dinlenme_sn: 180 },
        { id: 'legs-2', ad: 'Romanian Deadlift', set: 3, tekrar: '8-10', dinlenme_sn: 150 },
        { id: 'legs-3', ad: 'Leg Press', set: 3, tekrar: '10-12', dinlenme_sn: 120 },
        { id: 'legs-4', ad: 'Leg Curl', set: 3, tekrar: '10-12', dinlenme_sn: 60 },
        { id: 'legs-5', ad: 'Walking Lunge', set: 2, tekrar: '12/bacak', dinlenme_sn: 90 },
        { id: 'legs-6', ad: 'Standing Calf Raise', set: 4, tekrar: '12-15', dinlenme_sn: 60 },
      ],
    },
    {
      id: 'upper',
      key: 'upper',
      ad: 'Upper',
      gunler: [6],
      saat: '12:00',
      sure_dk: 75,
      egzersizler: [
        { id: 'upper-1', ad: 'Incline Bench Press', set: 3, tekrar: '6-8', dinlenme_sn: 150 },
        { id: 'upper-2', ad: 'Weighted Pull-up / Lat Pulldown', set: 3, tekrar: '6-8', dinlenme_sn: 150 },
        { id: 'upper-3', ad: 'Dumbbell Shoulder Press', set: 3, tekrar: '8-10', dinlenme_sn: 120 },
        { id: 'upper-4', ad: 'Chest-Supported Row', set: 3, tekrar: '8-10', dinlenme_sn: 120 },
        { id: 'upper-5', ad: 'Lateral Raise', set: 3, tekrar: '12-15', dinlenme_sn: 60 },
        { id: 'upper-6', ad: 'Biceps + Triceps süperset', set: 3, tekrar: '10-12', dinlenme_sn: 60 },
      ],
    },
  ],
  kayitlar: [],
};

const TURKISH_WEEKDAY_NAMES = [
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
  'Pazar',
];

const ISO_WEEKDAY_TO_RRULE: Record<number, string> = {
  1: 'MO',
  2: 'TU',
  3: 'WE',
  4: 'TH',
  5: 'FR',
  6: 'SA',
  7: 'SU',
};

function cloneDefaultWorkout(): WorkoutProgram {
  return JSON.parse(JSON.stringify(VARSAYILAN_ANTRENMAN)) as WorkoutProgram;
}

/**
 * YYYY-MM-DD tarihinin Europe/Istanbul'daki ISO haftanın günü değerini döner (1=Pzt ... 7=Paz).
 */
export function getIstanbulIsoWeekday(tarihKey: string): number {
  const dt = new Date(`${tarihKey}T12:00:00+03:00`);
  if (Number.isNaN(dt.getTime())) return 1;
  const jsDay = dt.getUTCDay(); // 0=Paz, 1=Pzt ... 6=Cmt
  return jsDay === 0 ? 7 : jsDay;
}

function addDaysKey(tarihKey: string, delta: number): string {
  const ms = Date.parse(`${tarihKey}T12:00:00+03:00`);
  if (Number.isNaN(ms)) return tarihKey;
  return toIstanbulDateKey(ms + delta * 86_400_000);
}

function parseTimeToMinutes(hhmm: string): number {
  const match = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 19 * 60;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return h * 60 + m;
}

function minutesToHHmm(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMin));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Verilen tarihte (YYYY-MM-DD) planlanmış antrenman gününü döner; yoksa null (off günü).
 */
export function bugunkuAntrenman(
  program: WorkoutProgram | null | undefined,
  tarihKey: string
): WorkoutDay | null {
  if (!program || !program.aktif || !Array.isArray(program.gunler)) {
    return null;
  }
  const isoDay = getIstanbulIsoWeekday(tarihKey);
  return (
    program.gunler.find(
      (g) => Array.isArray(g.gunler) && g.gunler.includes(isoDay)
    ) || null
  );
}

/**
 * Off gününde veya antrenman sonrasında sıradaki antrenman gününü bulur (1..7 gün içinde).
 */
export function siradakiAntrenman(
  program: WorkoutProgram | null | undefined,
  tarihKey: string
): { gun: WorkoutDay; tarihKey: string; gunFarki: number; etiket: string } | null {
  if (!program || !program.aktif || !Array.isArray(program.gunler)) {
    return null;
  }
  for (let delta = 1; delta <= 7; delta++) {
    const targetKey = addDaysKey(tarihKey, delta);
    const match = bugunkuAntrenman(program, targetKey);
    if (match) {
      const isoDay = getIstanbulIsoWeekday(targetKey);
      const dayLabel =
        delta === 1
          ? 'yarın'
          : TURKISH_WEEKDAY_NAMES[isoDay - 1] || targetKey;
      return {
        gun: match,
        tarihKey: targetKey,
        gunFarki: delta,
        etiket: `${match.ad} · ${dayLabel} ${match.saat}`,
      };
    }
  }
  return null;
}

/**
 * Belirli bir gün ve egzersiz için en son kaydedilen ağırlık ve tekrar bilgisini döner.
 */
export function sonKayit(
  program: WorkoutProgram | null | undefined,
  gunId: string,
  egzersizId: string,
  beforeTarihKey?: string
): { tarih: string; agirlik?: number; tekrar?: number } | null {
  if (!program || !Array.isArray(program.kayitlar)) return null;

  const sorted = [...program.kayitlar]
    .filter((k) => {
      if (k.gun_id !== gunId) return false;
      if (beforeTarihKey && k.tarih >= beforeTarihKey) return false;
      return true;
    })
    .sort((a, b) => b.tarih.localeCompare(a.tarih));

  for (const log of sorted) {
    const sets = log.setler?.[egzersizId];
    if (!Array.isArray(sets) || sets.length === 0) continue;

    // Tamamlanmış setlerden en son/en dolu olanı tercih et
    const completedWithData = [...sets]
      .reverse()
      .find(
        (s) =>
          s &&
          s.tamamlandi &&
          (typeof s.agirlik === 'number' || typeof s.tekrar === 'number')
      );
    if (completedWithData) {
      return {
        tarih: log.tarih,
        agirlik: completedWithData.agirlik,
        tekrar: completedWithData.tekrar,
      };
    }

    const anyWithData = [...sets]
      .reverse()
      .find(
        (s) =>
          s &&
          (typeof s.agirlik === 'number' || typeof s.tekrar === 'number')
      );
    if (anyWithData) {
      return {
        tarih: log.tarih,
        agirlik: anyWithData.agirlik,
        tekrar: anyWithData.tekrar,
      };
    }
  }

  return null;
}

/**
 * Son 120 günlük antrenman kayıtlarını tutar, eskisini temizler.
 */
export function pruneWorkoutLogs(
  kayitlar: WorkoutLog[],
  referenceDateKey: string
): WorkoutLog[] {
  const cutoffKey = addDaysKey(referenceDateKey, -120);
  return kayitlar
    .filter((k) => k && typeof k.tarih === 'string' && k.tarih >= cutoffKey)
    .sort((a, b) => a.tarih.localeCompare(b.tarih));
}

/**
 * Bozuk veya eksik WorkoutProgram verisini doğrular; kurtarılamazsa VARSAYILAN_ANTRENMAN döner.
 */
export function programiDogrula(raw: unknown): WorkoutProgram {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return cloneDefaultWorkout();
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.gunler)) {
    return cloneDefaultWorkout();
  }

  const gunler: WorkoutDay[] = [];
  for (let i = 0; i < obj.gunler.length; i++) {
    const g = obj.gunler[i] as Record<string, unknown> | null;
    if (!g || typeof g !== 'object') continue;
    const ad = typeof g.ad === 'string' && g.ad.trim() ? g.ad.trim() : '';
    if (!ad) continue;

    const id =
      typeof g.id === 'string' && g.id.trim()
        ? g.id.trim()
        : `day-${i + 1}`;
    const key =
      typeof g.key === 'string' && g.key.trim()
        ? g.key.trim()
        : id;

    const rawDays = Array.isArray(g.gunler)
      ? g.gunler
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
      : [];
    const uniqueDays = Array.from(new Set(rawDays)).sort((a, b) => a - b);

    const saat =
      typeof g.saat === 'string' && /^\d{2}:\d{2}$/.test(g.saat.trim())
        ? g.saat.trim()
        : '19:00';
    const sure_dk = Math.max(
      15,
      Math.min(300, Math.round(Number(g.sure_dk) || 60))
    );

    const rawExercises = Array.isArray(g.egzersizler) ? g.egzersizler : [];
    const egzersizler: WorkoutExercise[] = [];
    for (let ei = 0; ei < rawExercises.length; ei++) {
      const ex = rawExercises[ei] as Record<string, unknown> | null;
      if (!ex || typeof ex !== 'object') continue;
      const exAd = typeof ex.ad === 'string' && ex.ad.trim() ? ex.ad.trim() : '';
      if (!exAd) continue;
      egzersizler.push({
        id:
          typeof ex.id === 'string' && ex.id.trim()
            ? ex.id.trim()
            : `${id}-ex-${ei + 1}`,
        ad: exAd,
        set: Math.max(1, Math.min(20, Math.round(Number(ex.set) || 3))),
        tekrar:
          typeof ex.tekrar === 'string' && ex.tekrar.trim()
            ? ex.tekrar.trim()
            : '8-12',
        agirlik:
          typeof ex.agirlik === 'string' && ex.agirlik.trim()
            ? ex.agirlik.trim()
            : undefined,
        dinlenme_sn:
          typeof ex.dinlenme_sn === 'number' && ex.dinlenme_sn > 0
            ? Math.round(ex.dinlenme_sn)
            : typeof ex.dinlenme_sn === 'string' && Number(ex.dinlenme_sn) > 0
            ? Math.round(Number(ex.dinlenme_sn))
            : undefined,
        not:
          typeof ex.not === 'string' && ex.not.trim()
            ? ex.not.trim()
            : undefined,
      });
    }

    gunler.push({
      id,
      key,
      ad,
      gunler: uniqueDays,
      saat,
      sure_dk,
      egzersizler,
    });
  }

  if (gunler.length === 0) {
    return cloneDefaultWorkout();
  }

  const rawLogs = Array.isArray(obj.kayitlar) ? obj.kayitlar : [];
  const kayitlar: WorkoutLog[] = [];
  for (const rl of rawLogs) {
    if (!rl || typeof rl !== 'object') continue;
    const rec = rl as Record<string, unknown>;
    if (
      typeof rec.tarih !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(rec.tarih) ||
      typeof rec.gun_id !== 'string'
    ) {
      continue;
    }
    const cleanSetler: Record<string, WorkoutLogSet[]> = {};
    if (rec.setler && typeof rec.setler === 'object' && !Array.isArray(rec.setler)) {
      for (const [exId, arr] of Object.entries(rec.setler as Record<string, unknown>)) {
        if (!Array.isArray(arr)) continue;
        cleanSetler[exId] = arr.map((s) => {
          const sObj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
          return {
            agirlik:
              typeof sObj.agirlik === 'number' && !Number.isNaN(sObj.agirlik)
                ? sObj.agirlik
                : undefined,
            tekrar:
              typeof sObj.tekrar === 'number' && !Number.isNaN(sObj.tekrar)
                ? sObj.tekrar
                : undefined,
            tamamlandi: Boolean(sObj.tamamlandi),
          };
        });
      }
    }
    kayitlar.push({
      tarih: rec.tarih,
      gun_id: rec.gun_id,
      setler: cleanSetler,
      not: typeof rec.not === 'string' && rec.not.trim() ? rec.not.trim() : undefined,
      bitti: Boolean(rec.bitti),
    });
  }

  return {
    surum: typeof obj.surum === 'number' && obj.surum > 0 ? obj.surum : 1,
    aktif: typeof obj.aktif === 'boolean' ? obj.aktif : true,
    gunler,
    kayitlar,
  };
}

/**
 * Verilen tarih için aktif antrenman gününün saat aralığını (dakika cinsinden) döner.
 * Asistanın boş saat / gün-gün planlama motorunda DOLU slot olarak kullanılır.
 */
export function workoutBusySlotsForDate(
  program: WorkoutProgram | null | undefined,
  dateKey: string
): Array<{ baslik: string; bas: number; bit: number }> {
  if (!program || !program.aktif || !Array.isArray(program.gunler)) {
    return [];
  }
  const isoDay = getIstanbulIsoWeekday(dateKey);
  const slots: Array<{ baslik: string; bas: number; bit: number }> = [];
  for (const gun of program.gunler) {
    if (!Array.isArray(gun.gunler) || !gun.gunler.includes(isoDay)) continue;
    const bas = parseTimeToMinutes(gun.saat);
    const bit = Math.min(24 * 60, bas + Math.max(15, gun.sure_dk || 60));
    slots.push({ baslik: gun.ad, bas, bit });
  }
  return slots;
}

/**
 * Takvim (CalendarView) görünümü için antrenman programından tarih aralığındaki sanal PinItem bloklarını üretir.
 * Başlık sadece günün adıdır ("Push", "Pull", "Legs", "Upper"), not ve egzersiz detayı takvimde gösterilmez.
 */
export function workoutDaysToVirtualPins(
  program: WorkoutProgram | null | undefined,
  startDateKey: string,
  endDateKey: string
): PinItem[] {
  if (!program || !program.aktif || !Array.isArray(program.gunler)) {
    return [];
  }
  const result: PinItem[] = [];
  let cursor = startDateKey;
  let guard = 0;

  while (cursor <= endDateKey && guard < 90) {
    guard++;
    const isoDay = getIstanbulIsoWeekday(cursor);
    for (const gun of program.gunler) {
      if (!Array.isArray(gun.gunler) || !gun.gunler.includes(isoDay)) continue;
      const startMin = parseTimeToMinutes(gun.saat);
      const endMin = Math.min(23 * 60 + 59, startMin + Math.max(15, gun.sure_dk || 60));
      const log = program.kayitlar.find(
        (k) => k.tarih === cursor && k.gun_id === gun.id && k.bitti
      );
      const startIso = `${cursor}T${minutesToHHmm(startMin)}:00+03:00`;
      const endIso = `${cursor}T${minutesToHHmm(endMin)}:00+03:00`;

      result.push({
        id: `workout-${gun.id}-${cursor}`,
        tip: 'etkinlik',
        typeSource: 'user',
        color: 'kirmizi',
        colorSource: 'user',
        emoji: '🏋️',
        baslik: gun.ad,
        durum: log ? 'tamamlandi' : 'aktif',
        olusturma: startIso,
        guncelleme: startIso,
        tamamlanma: log ? startIso : null,
        zaman: {
          baslangic: startIso,
          bitis: endIso,
          tum_gun: false,
        },
        konum: { tur: 'yok', metin: '' },
        kisiler: [],
        etiketler: ['antrenman'],
        oncelik: 'P2',
        prioritySource: 'user',
        not: '',
        not_bloklari: [{ id: `blk-w-${gun.id}-${cursor}`, tip: 'paragraf', icerik: '' }],
        geri_sayim: { goster: false, baslangic: null },
        hatirlatma_dk: null,
        tekrar: null,
        rrule: null,
        tekrar_istisnalari: {},
        ham_metin: null,
        kaynak: 'takvim',
        _workout_day_id: gun.id,
        _workout_date_key: cursor,
      });
    }
    cursor = addDaysKey(cursor, 1);
  }

  return result;
}

/**
 * .ics dışa aktarımı için her antrenman gününü haftalık RRULE'lu tekil takvim kaydına dönüştürür.
 * Başlık yalnızca günün adıdır ("Push", "Pull" vb.) ve açıklama boş bırakılır.
 */
export function workoutProgramToIcsPins(
  program: WorkoutProgram | null | undefined,
  referenceDateKey: string
): PinItem[] {
  if (!program || !program.aktif || !Array.isArray(program.gunler)) {
    return [];
  }
  const refIsoDay = getIstanbulIsoWeekday(referenceDateKey);
  const pins: PinItem[] = [];

  for (const gun of program.gunler) {
    if (!Array.isArray(gun.gunler) || gun.gunler.length === 0) continue;
    const firstIso = gun.gunler[0];
    const delta = (firstIso - refIsoDay + 7) % 7;
    const anchorDateKey = addDaysKey(referenceDateKey, delta);
    const startMin = parseTimeToMinutes(gun.saat);
    const endMin = Math.min(23 * 60 + 59, startMin + Math.max(15, gun.sure_dk || 60));
    const byDay = gun.gunler
      .map((d) => ISO_WEEKDAY_TO_RRULE[d])
      .filter(Boolean)
      .join(',');
    const rrule = byDay ? `FREQ=WEEKLY;BYDAY=${byDay}` : 'FREQ=WEEKLY';

    const startIso = `${anchorDateKey}T${minutesToHHmm(startMin)}:00+03:00`;
    const endIso = `${anchorDateKey}T${minutesToHHmm(endMin)}:00+03:00`;

    pins.push({
      id: `workout-${gun.id}`,
      tip: 'etkinlik',
      typeSource: 'user',
      color: 'kirmizi',
      colorSource: 'user',
      emoji: '🏋️',
      baslik: gun.ad,
      durum: 'aktif',
      olusturma: startIso,
      guncelleme: startIso,
      tamamlanma: null,
      zaman: {
        baslangic: startIso,
        bitis: endIso,
        tum_gun: false,
      },
      konum: { tur: 'yok', metin: '' },
      kisiler: [],
      etiketler: ['antrenman'],
      oncelik: 'P2',
      not: '',
      not_bloklari: [],
      geri_sayim: { goster: false, baslangic: null },
      hatirlatma_dk: null,
      tekrar: { siklik: 'haftalik', rrule },
      rrule,
      tekrar_istisnalari: {},
      ham_metin: null,
      kaynak: 'takvim',
      _workout_day_id: gun.id,
    });
  }

  return pins;
}
