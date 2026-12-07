import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarPlus,
  Check,
  Clock,
  FastForward,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wand2,
  XCircle,
} from 'lucide-react';
import { PinItem } from '../types/zihinex';
import { loadMentorState, saveMentorState } from '../lib/db';
import {
  DEFAULT_MENTOR_STATE,
  MentorCategory,
  MentorProgram,
  MentorState,
  MentorTask,
  ProgramRevisionEvent,
  computeBusySlots,
  mentorTaskToPin,
  minToHHmm,
  requestGenerateProgram,
  requestReviseProgram,
  toMin,
} from '../lib/mentor';
import { formatDateKeyTurkish, toIstanbulDateKey } from '../lib/recurrence';
import { UserProgram } from '../lib/userProgram';
import { WorkoutProgram } from '../lib/workoutProgram';

interface ProgramPlannerPanelProps {
  allPins: PinItem[];
  nowMs: number;
  userProgram?: UserProgram | null;
  workoutProgram?: WorkoutProgram | null;
  onAddPins: (pins: PinItem[]) => Promise<void>;
  onUpdatePin?: (pin: PinItem) => Promise<void>;
}

const KATEGORI_STIL: Record<MentorCategory, string> = {
  teknik: 'bg-[#E7F3F8] text-[#1F6C9F] dark:bg-[#1E3A4C] dark:text-[#8CC6EC]',
  proje: 'bg-[#F4EEEE] text-[#9F6B53] dark:bg-[#3A2C26] dark:text-[#D7A88E]',
  kariyer: 'bg-[#EDF3EC] text-[#448361] dark:bg-[#233A2B] dark:text-[#8FCBA5]',
  ingilizce: 'bg-[#FBF3DB] text-[#9F7A00] dark:bg-[#3D3417] dark:text-[#E8C766]',
};

const SAMPLE_PLANS = [
  '5 günde Python, SQL ve FastAPI tekrar edip küçük bir API projesi çıkaracağım',
  '7 günde Lineer Cebir, Olasılık, PyTorch temelleri ve her gün 20 dk İngilizce',
  '3 günde vizeye hazırlık: 1. Ünite, 2. Ünite, Çıkmış Sorular ve Genel Tekrar',
];

const INSTANT_CHANGE_CHIPS = [
  "Bugün 18:00'den sonra çalışamayacağım",
  'Bugün çok yorgunum, süreyi azalt',
  'Yarın müsait değilim, ertesi güne kaydır',
];

export const ProgramPlannerPanel: React.FC<ProgramPlannerPanelProps> = ({
  allPins,
  nowMs,
  userProgram,
  workoutProgram,
  onAddPins,
  onUpdatePin,
}) => {
  const [mentorState, setMentorState] = useState<MentorState | null>(null);
  const [planInput, setPlanInput] = useState('');
  const [gunSayisi, setGunSayisi] = useState<number>(5);
  const [gunlukDakika, setGunlukDakika] = useState<number>(180);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);
  const [instantChangeText, setInstantChangeText] = useState('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const todayKey = toIstanbulDateKey(nowMs);

  useEffect(() => {
    loadMentorState<MentorState>(DEFAULT_MENTOR_STATE)
      .then((loaded) => {
        setMentorState(loaded);
        if (loaded.aktif_program) {
          const todayIdx = loaded.aktif_program.gunler.findIndex(
            (g) => g.tarih >= todayKey
          );
          setSelectedDayIdx(todayIdx >= 0 ? todayIdx : 0);
        }
      })
      .catch(() => setMentorState(DEFAULT_MENTOR_STATE));
  }, []);

  const persistProgram = async (nextProgram: MentorProgram | null) => {
    const current = mentorState || DEFAULT_MENTOR_STATE;
    const nextState: MentorState = {
      ...current,
      aktif_program: nextProgram,
    };
    setMentorState(nextState);
    try {
      await saveMentorState(nextState);
    } catch (err) {
      console.error('Program kaydedilemedi:', err);
    }
  };

  const program = mentorState?.aktif_program || null;

  const activeDay = useMemo(() => {
    if (!program || program.gunler.length === 0) return null;
    const safeIdx = Math.min(Math.max(0, selectedDayIdx), program.gunler.length - 1);
    return { day: program.gunler[safeIdx], idx: safeIdx };
  }, [program, selectedDayIdx]);

  const activeDayCalendarBusy = useMemo(() => {
    if (!activeDay) return [];
    const nonProgramPins = allPins.filter(
      (p) => !activeDay.day.gorevler.some((gt) => gt.pinId && gt.pinId === p.id)
    );
    return computeBusySlots(nonProgramPins, activeDay.day.tarih, workoutProgram);
  }, [activeDay, allPins, workoutProgram]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleGenerateProgram = async () => {
    const text = planInput.trim();
    if (!text) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const created = await requestGenerateProgram(
        text,
        gunSayisi,
        gunlukDakika,
        allPins,
        nowMs,
        mentorState || DEFAULT_MENTOR_STATE,
        workoutProgram,
        userProgram
      );
      await persistProgram(created);
      setSelectedDayIdx(0);
      setIsCreatingNew(false);
      setPlanInput('');
      showToast(created.ozet);
    } finally {
      setIsBusy(false);
    }
  };

  const syncUpdatedPinsInCalendar = async (nextProgram: MentorProgram) => {
    if (!onUpdatePin) return;
    for (const day of nextProgram.gunler) {
      for (const task of day.gorevler) {
        if (!task.pinId) continue;
        const existing = allPins.find((p) => p.id === task.pinId);
        if (!existing) continue;
        const updatedPin = mentorTaskToPin(task, day.tarih);
        await onUpdatePin({
          ...existing,
          baslik: updatedPin.baslik,
          durum: task.durum === 'tamamlandi' ? 'tamamlandi' : task.durum === 'calisilamadi' ? 'arsiv' : 'aktif',
          zaman: updatedPin.zaman,
          guncelleme: new Date(nowMs).toISOString(),
        });
      }
    }
  };

  const handleCompleteTask = async (dayIdx: number, taskIdx: number) => {
    if (!program) return;
    const nextGunler = program.gunler.map((d, di) =>
      di !== dayIdx
        ? d
        : {
            ...d,
            gorevler: d.gorevler.map((g, gi) =>
              gi === taskIdx ? { ...g, durum: 'tamamlandi' as const } : g
            ),
          }
    );
    const updated: MentorProgram = {
      ...program,
      gunler: nextGunler,
      guncelleme: new Date(nowMs).toISOString(),
    };
    await persistProgram(updated);

    const task = nextGunler[dayIdx]?.gorevler[taskIdx];
    if (task?.pinId && onUpdatePin) {
      const existing = allPins.find((p) => p.id === task.pinId);
      if (existing) {
        await onUpdatePin({
          ...existing,
          durum: 'tamamlandi',
          tamamlanma: new Date(nowMs).toISOString(),
        });
      }
    }
    showToast(`"${task?.baslik}" tamamlandı!`);
  };

  const handleTriggerRevision = async (event: ProgramRevisionEvent) => {
    if (!program) return;
    setIsBusy(true);
    try {
      const revised = await requestReviseProgram(
        program,
        event,
        allPins,
        nowMs,
        mentorState || DEFAULT_MENTOR_STATE,
        workoutProgram
      );
      await persistProgram(revised);
      await syncUpdatedPinsInCalendar(revised);
      if (event.tip === 'ozel_degisiklik') {
        setInstantChangeText('');
      }
      showToast(revised.ozet);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncDayToCalendar = async (dayIndex: number) => {
    if (!program) return;
    const day = program.gunler[dayIndex];
    if (!day) return;

    const toAdd: { idx: number; pin: PinItem }[] = [];
    day.gorevler.forEach((task, idx) => {
      if (!task.pinId && (!task.durum || task.durum === 'bekliyor')) {
        toAdd.push({ idx, pin: mentorTaskToPin(task, day.tarih) });
      }
    });

    if (toAdd.length === 0) {
      showToast('Bu gündeki tüm bekleyen görevler zaten takvime eklenmiş.');
      return;
    }

    await onAddPins(toAdd.map((x) => x.pin));

    const nextGunler = program.gunler.map((d, di) => {
      if (di !== dayIndex) return d;
      return {
        ...d,
        gorevler: d.gorevler.map((g, gi) => {
          const hit = toAdd.find((x) => x.idx === gi);
          return hit ? { ...g, pinId: hit.pin.id } : g;
        }),
      };
    });

    await persistProgram({ ...program, gunler: nextGunler });
    showToast(`${day.tarih} gününün ${toAdd.length} görevi Takvim ve Bugün'e eklendi!`);
  };

  const handleSyncAllToCalendar = async () => {
    if (!program) return;
    const pinsToAdd: PinItem[] = [];
    const pinIdMap = new Map<string, string>();

    program.gunler.forEach((day, di) => {
      day.gorevler.forEach((task, ti) => {
        if (!task.pinId && (!task.durum || task.durum === 'bekliyor')) {
          const p = mentorTaskToPin(task, day.tarih);
          pinsToAdd.push(p);
          pinIdMap.set(`${di}-${ti}`, p.id);
        }
      });
    });

    if (pinsToAdd.length === 0) {
      showToast('Tüm günlerin bekleyen görevleri zaten takvimde!');
      return;
    }

    await onAddPins(pinsToAdd);

    const nextGunler = program.gunler.map((day, di) => ({
      ...day,
      gorevler: day.gorevler.map((task, ti) => {
        const pid = pinIdMap.get(`${di}-${ti}`);
        return pid ? { ...task, pinId: pid } : task;
      }),
    }));

    await persistProgram({ ...program, gunler: nextGunler });
    showToast(`Tüm program (${pinsToAdd.length} görev) Takvim'e aktarıldı!`);
  };

  if (!mentorState) return null;

  const showCreator = !program || isCreatingNew;

  return (
    <section className="rounded-[12px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] p-4 sm:p-5 space-y-4 shadow-2xs">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] flex items-center justify-center shrink-0">
            <Wand2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#37352F] dark:text-[#EDEDEC]">
              {program && !isCreatingNew
                ? program.baslik
                : 'Planını Ver → Gün Gün Program Oluştur'}
            </h2>
            <p className="text-xs text-[#787774]">
              {program && !isCreatingNew
                ? `${program.gunler.length} günlük dinamik program · Çalışamadığında veya erken bitirdiğinde anlık revize edilir`
                : 'Hedefini veya ders/konu listeni yaz; asistan takvimindeki boş saatlere göre gün gün program kursun.'}
            </p>
          </div>
        </div>

        {program && (
          <button
            type="button"
            onClick={() => setIsCreatingNew((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]"
          >
            {isCreatingNew ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Mevcut Programa Dön</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Yeni Plan Oluştur</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Mode 1: Plan Creator Form */}
      {showCreator && (
        <div className="space-y-3 pt-1">
          <textarea
            rows={3}
            value={planInput}
            onChange={(e) => setPlanInput(e.target.value)}
            placeholder='Örn: "7 günde PyTorch temelleri, FastAPI, Docker ve küçük bir RAG projesi bitirmek istiyorum. Her gün 20 dk İngilizce pratik olsun."'
            className="w-full px-3 py-2.5 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs sm:text-sm text-[#37352F] dark:text-[#EDEDEC] placeholder-[#9B9A97] focus:outline-none focus:border-[#2383E2] resize-none"
          />

          {/* Quick sample plans */}
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PLANS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setPlanInput(sample)}
                className="px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#787774] hover:text-[#2383E2] hover:border-[#2383E2]/40 transition-colors text-left"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-[#787774]">
                <span>Süre:</span>
                <select
                  value={gunSayisi}
                  onChange={(e) => setGunSayisi(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] font-medium"
                >
                  <option value={3}>3 gün</option>
                  <option value={5}>5 gün</option>
                  <option value={7}>7 gün (1 hafta)</option>
                  <option value={10}>10 gün</option>
                  <option value={14}>14 gün (2 hafta)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[#787774]">
                <span>Günlük hedef:</span>
                <select
                  value={gunlukDakika}
                  onChange={(e) => setGunlukDakika(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] font-medium"
                >
                  <option value={90}>1.5 saat / gün</option>
                  <option value={120}>2 saat / gün</option>
                  <option value={180}>3 saat / gün</option>
                  <option value={240}>4 saat / gün</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={isBusy || !planInput.trim()}
              onClick={handleGenerateProgram}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#2383E2] hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold transition-opacity shadow-xs"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Gün gün hazırlanıyor...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gün Gün Program Oluştur</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Mode 2: Active Day-by-Day Schedule & Real-Time Revision */}
      {!showCreator && program && activeDay && (
        <div className="space-y-4">
          {/* Asistan summary / last revision notice */}
          {program.ozet && (
            <div className="p-3 rounded-[8px] bg-[#E7F3F8]/60 dark:bg-[#1E3240]/50 border border-[#D3E7F2] dark:border-[#2C485C] text-xs text-[#37352F] dark:text-[#EDEDEC] flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <span className="font-semibold text-[#2383E2] dark:text-[#6EB5FF] block">
                  Asistan Durum Özeti
                </span>
                <p>{program.ozet}</p>
              </div>
              <button
                type="button"
                onClick={handleSyncAllToCalendar}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#2383E2] text-white text-[11px] font-semibold hover:opacity-90"
                title="Tüm günleri Takvim'e ekle"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tümünü Takvime Ekle</span>
                <span className="sm:hidden">Takvime Ekle</span>
              </button>
            </div>
          )}

          {/* Day Selector Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {program.gunler.map((day, idx) => {
              const isSelected = idx === activeDay.idx;
              const isToday = day.tarih === todayKey;
              const doneCount = day.gorevler.filter((g) => g.durum === 'tamamlandi').length;
              const activeCount = day.gorevler.filter((g) => g.durum !== 'calisilamadi').length;

              return (
                <button
                  key={day.tarih}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`shrink-0 px-3 py-1.5 rounded-[8px] border text-left transition-all ${
                    isSelected
                      ? 'bg-[#2383E2] text-white border-[#2383E2] shadow-xs'
                      : 'bg-white dark:bg-[#262625] text-[#37352F] dark:text-[#EDEDEC] border-[#E9E9E7] dark:border-[#333332] hover:border-[#2383E2]/50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <span>
                      {isToday ? 'Bugün' : `${idx + 1}. Gün`} · {day.gun_adi.slice(0, 3)}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-1 rounded ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-[#EFEFED] dark:bg-[#333332] text-[#787774]'
                      }`}
                    >
                      {doneCount}/{activeCount}
                    </span>
                  </div>
                  <div
                    className={`text-[10px] ${
                      isSelected ? 'text-white/80' : 'text-[#787774]'
                    }`}
                  >
                    {day.tarih.slice(5)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Day Details */}
          <div className="rounded-[10px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#37352F] dark:text-[#EDEDEC]">
                  {formatDateKeyTurkish(activeDay.day.tarih)}
                </h3>
                <p className="text-xs text-[#787774]">{activeDay.day.odak}</p>
              </div>
              <button
                type="button"
                onClick={() => handleSyncDayToCalendar(activeDay.idx)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]"
              >
                <CalendarCheck className="w-3.5 h-3.5 text-[#2383E2]" />
                <span>Bu Günü Takvime Ekle</span>
              </button>
            </div>

            {/* Existing Calendar Busy Slots Notice */}
            {activeDayCalendarBusy.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#787774]">
                <Lock className="w-3 h-3 shrink-0" />
                <span>Takvimdeki dolu saatler:</span>
                {activeDayCalendarBusy.map((b, bi) => (
                  <span
                    key={bi}
                    className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332]"
                  >
                    {minToHHmm(b.bas)}-{minToHHmm(b.bit)} {b.baslik}
                  </span>
                ))}
              </div>
            )}

            {/* Tasks List for Selected Day */}
            {activeDay.day.gorevler.length === 0 ? (
              <p className="text-xs text-[#787774] py-2">
                Bu gün için görev kalmadı.
              </p>
            ) : (
              <ul className="space-y-2">
                {activeDay.day.gorevler.map((task, tIdx) => {
                  const isDone = task.durum === 'tamamlandi';
                  const isSkipped = task.durum === 'calisilamadi';
                  const endTime =
                    task.saat
                      ? minToHHmm(Math.min(toMin(task.saat) + task.dakika, 23 * 60 + 59))
                      : null;

                  return (
                    <li
                      key={task.id || `${task.baslik}-${tIdx}`}
                      className={`p-2.5 rounded-[8px] border transition-colors ${
                        isDone
                          ? 'bg-[#EDF3EC]/50 dark:bg-[#1E2E24]/40 border-[#D2E4D6] dark:border-[#2C4735]'
                          : isSkipped
                          ? 'bg-[#F7F7F5]/60 dark:bg-[#1E1E1E]/60 border-[#E9E9E7] dark:border-[#2F2F2F] opacity-65'
                          : 'bg-[#FBFBFA] dark:bg-[#202020] border-[#E9E9E7] dark:border-[#333332]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-[#787774]">
                              <Clock className="w-3 h-3" />
                              {task.saat ? `${task.saat}-${endTime}` : 'Saatsiz'}
                            </span>
                            <span
                              className={`text-xs sm:text-sm font-semibold ${
                                isDone
                                  ? 'line-through text-[#448361] dark:text-[#8FCBA5]'
                                  : isSkipped
                                  ? 'line-through text-[#787774]'
                                  : 'text-[#37352F] dark:text-[#EDEDEC]'
                              }`}
                            >
                              {task.baslik}
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded ${
                                KATEGORI_STIL[task.kategori]
                              }`}
                            >
                              {task.kategori}
                            </span>
                            <span className="text-[10px] text-[#787774]">
                              {task.dakika} dk
                            </span>
                            {task.pinId && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF]">
                                Takvimde
                              </span>
                            )}
                          </div>
                          {task.aciklama && (
                            <p className="text-[11px] text-[#787774]">
                              {task.aciklama}
                            </p>
                          )}
                        </div>

                        {/* Instant Action Buttons */}
                        {!isDone && !isSkipped ? (
                          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleCompleteTask(activeDay.idx, tIdx)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#EDF3EC] dark:bg-[#233A2B] text-[#448361] dark:text-[#8FCBA5] text-[11px] font-semibold hover:opacity-85 disabled:opacity-50"
                              title="Görevi tamamlandı işaretle"
                            >
                              <Check className="w-3 h-3" />
                              <span>Tamamla</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleTriggerRevision({
                                  tip: 'erken_bitti',
                                  dayIndex: activeDay.idx,
                                  taskIndex: tIdx,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-semibold hover:opacity-85 disabled:opacity-50"
                              title="Erken bitirdim — kalanları öne çek / sonraki günden iş al"
                            >
                              <FastForward className="w-3 h-3" />
                              <span>Erken Bitirdim</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleTriggerRevision({
                                  tip: 'calisilamadi',
                                  dayIndex: activeDay.idx,
                                  taskIndex: tIdx,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#FBF3DB] dark:bg-[#3D3417] text-[#9F7A00] dark:text-[#E8C766] text-[11px] font-semibold hover:opacity-85 disabled:opacity-50"
                              title="Çalışamadım — sonraki güne telafi olarak yeniden planla"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Çalışamadım</span>
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`text-[11px] font-semibold shrink-0 ${
                              isDone
                                ? 'text-[#448361] dark:text-[#8FCBA5]'
                                : 'text-[#787774]'
                            }`}
                          >
                            {isDone ? '✓ Tamamlandı' : '↪ Sonraki güne devredildi'}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Instant Custom Revision Input ("Anlık Değişiklik Bildir") */}
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {INSTANT_CHANGE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    handleTriggerRevision({ tip: 'ozel_degisiklik', not: chip })
                  }
                  className="px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#787774] hover:text-[#2383E2] hover:border-[#2383E2]/40 transition-colors"
                >
                  ⚡ {chip}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={instantChangeText}
                onChange={(e) => setInstantChangeText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && instantChangeText.trim()) {
                    e.preventDefault();
                    handleTriggerRevision({
                      tip: 'ozel_degisiklik',
                      not: instantChangeText.trim(),
                    });
                  }
                }}
                placeholder='Anlık değişiklik yaz: "Bugün 18:00 sonrası iptal", "Erken bitirdim yenisini ekle"...'
                className="flex-1 min-w-0 px-3 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
              />
              <button
                type="button"
                disabled={isBusy || !instantChangeText.trim()}
                onClick={() =>
                  handleTriggerRevision({
                    tip: 'ozel_degisiklik',
                    not: instantChangeText.trim(),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] disabled:opacity-50 shrink-0"
              >
                {isBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-[#2383E2]" />
                )}
                <span>Anlık Revize Et</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <p className="text-xs font-medium text-[#448361] dark:text-[#8FCBA5] flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback}</span>
        </p>
      )}
    </section>
  );
};
