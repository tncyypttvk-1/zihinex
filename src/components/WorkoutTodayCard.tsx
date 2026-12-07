import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  Edit3,
  Play,
  RotateCcw,
  Square,
  Timer,
} from 'lucide-react';
import {
  WorkoutDay,
  WorkoutLog,
  WorkoutLogSet,
  WorkoutProgram,
  bugunkuAntrenman,
  pruneWorkoutLogs,
  siradakiAntrenman,
  sonKayit,
} from '../lib/workoutProgram';

interface WorkoutTodayCardProps {
  workoutProgram: WorkoutProgram;
  todayKey: string;
  forceExpandTick?: number;
  onUpdateWorkoutProgram: (next: WorkoutProgram) => Promise<void>;
  onEditWorkout: () => void;
}

const COLLAPSE_KEY = 'zihinex_workout_bugun_kapali';

export const WorkoutTodayCard: React.FC<WorkoutTodayCardProps> = ({
  workoutProgram,
  todayKey,
  forceExpandTick,
  onUpdateWorkoutProgram,
  onEditWorkout,
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [autoRestTimer, setAutoRestTimer] = useState<boolean>(true);
  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(0);
  const [restExerciseName, setRestExerciseName] = useState<string>('');
  const [isEditingCompleted, setIsEditingCompleted] = useState(false);

  useEffect(() => {
    if (forceExpandTick && forceExpandTick > 0) {
      setIsCollapsed(false);
    }
  }, [forceExpandTick]);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, isCollapsed ? '1' : '0');
    } catch {
      // ignore storage error
    }
  }, [isCollapsed]);

  useEffect(() => {
    if (restSecondsLeft <= 0) return;
    const id = setInterval(() => {
      setRestSecondsLeft((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [restSecondsLeft > 0]);

  const todayDay: WorkoutDay | null = useMemo(
    () => bugunkuAntrenman(workoutProgram, todayKey),
    [workoutProgram, todayKey]
  );

  const nextWorkout = useMemo(
    () => siradakiAntrenman(workoutProgram, todayKey),
    [workoutProgram, todayKey]
  );

  const existingLog: WorkoutLog | undefined = useMemo(() => {
    if (!todayDay) return undefined;
    return workoutProgram.kayitlar.find(
      (k) => k.tarih === todayKey && k.gun_id === todayDay.id
    );
  }, [workoutProgram.kayitlar, todayKey, todayDay]);

  const isCompleted = Boolean(existingLog?.bitti) && !isEditingCompleted;

  const getSetsForExercise = (exId: string, setCount: number): WorkoutLogSet[] => {
    const saved = existingLog?.setler?.[exId];
    const rows: WorkoutLogSet[] = [];
    for (let i = 0; i < setCount; i++) {
      rows.push(
        saved?.[i]
          ? { ...saved[i] }
          : { tekrar: undefined, agirlik: undefined, tamamlandi: false }
      );
    }
    return rows;
  };

  const upsertTodayLog = async (
    updater: (current: WorkoutLog) => WorkoutLog
  ) => {
    if (!todayDay) return;
    const baseLog: WorkoutLog = existingLog || {
      tarih: todayKey,
      gun_id: todayDay.id,
      setler: {},
      not: '',
      bitti: false,
    };
    const nextLog = updater(baseLog);
    const others = workoutProgram.kayitlar.filter(
      (k) => !(k.tarih === todayKey && k.gun_id === todayDay.id)
    );
    const nextLogs = pruneWorkoutLogs([...others, nextLog], todayKey);
    await onUpdateWorkoutProgram({
      ...workoutProgram,
      kayitlar: nextLogs,
    });
  };

  const handleSetChange = async (
    exId: string,
    exName: string,
    setCount: number,
    setIdx: number,
    patch: Partial<WorkoutLogSet>,
    dinlenmeSn?: number
  ) => {
    const wasChecked = getSetsForExercise(exId, setCount)[setIdx]?.tamamlandi;
    await upsertTodayLog((log) => {
      const currSets = getSetsForExercise(exId, setCount);
      currSets[setIdx] = { ...currSets[setIdx], ...patch };
      return {
        ...log,
        setler: {
          ...log.setler,
          [exId]: currSets,
        },
      };
    });

    if (
      patch.tamamlandi === true &&
      !wasChecked &&
      autoRestTimer &&
      dinlenmeSn &&
      dinlenmeSn > 0
    ) {
      setRestSecondsLeft(dinlenmeSn);
      setRestExerciseName(exName);
    }
  };

  const handleNoteChange = async (notText: string) => {
    await upsertTodayLog((log) => ({
      ...log,
      not: notText,
    }));
  };

  const handleFinishWorkout = async () => {
    await upsertTodayLog((log) => ({
      ...log,
      bitti: true,
    }));
    setRestSecondsLeft(0);
    setIsEditingCompleted(false);
  };

  // Off day view
  if (!todayDay) {
    return (
      <section className="rounded-[8px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[#787774] min-w-0">
          <Dumbbell className="w-4 h-4 text-[#D44C47] shrink-0" />
          <span className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
            {workoutProgram.aktif ? 'Bugün off günü' : 'Antrenman programı kapalı'}
          </span>
          {workoutProgram.aktif && nextWorkout && (
            <>
              <span>·</span>
              <span className="truncate">Sıradaki: {nextWorkout.etiket}</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onEditWorkout}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-[11px] font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] shrink-0"
        >
          <Edit3 className="w-3 h-3 text-[#D44C47]" />
          <span>Düzenle</span>
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-[8px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] overflow-hidden">
      {/* Header */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsCollapsed((v) => !v)}
          aria-expanded={!isCollapsed}
          className="flex items-center gap-2 min-w-0 text-left flex-1"
        >
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4 text-[#787774] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#787774] shrink-0" />
          )}
          <Dumbbell className="w-4 h-4 text-[#D44C47] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC] truncate">
            Antrenman · {todayDay.ad} · {todayDay.saat} · {todayDay.sure_dk} dk
          </span>
          {Boolean(existingLog?.bitti) && (
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#EDF3EC] dark:bg-[#233A2B] text-[#448361] dark:text-[#8FCBA5] text-[11px] font-semibold shrink-0">
              Tamamlandı ✓
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onEditWorkout}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-[11px] font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] shrink-0"
        >
          <Edit3 className="w-3 h-3 text-[#D44C47]" />
          <span>Düzenle</span>
        </button>
      </div>

      {/* Collapsible Content */}
      {!isCollapsed && (
        <div className="px-3.5 pb-3.5 pt-2 space-y-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
          {/* Auto rest timer toggle & live countdown */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-[#787774] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoRestTimer}
                onChange={(e) => setAutoRestTimer(e.target.checked)}
                className="w-4 h-4 rounded border-[#D3D2CF] text-[#D44C47]"
              />
              <span>Set işaretlenince dinlenme sayacını başlat</span>
            </label>

            {restSecondsLeft > 0 && (
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-[6px] bg-[#FCEEEE] dark:bg-[#382222] border border-[#F5C6C4] dark:border-[#5C3133] text-xs">
                <Timer className="w-3.5 h-3.5 text-[#D44C47] animate-pulse shrink-0" />
                <span className="font-mono font-bold tabular-nums text-[#D44C47] dark:text-[#EB6A65]">
                  {Math.floor(restSecondsLeft / 60)}:
                  {String(restSecondsLeft % 60).padStart(2, '0')}
                </span>
                {restExerciseName && (
                  <span className="text-[11px] text-[#787774] hidden sm:inline truncate max-w-[140px]">
                    ({restExerciseName})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setRestSecondsLeft((s) => s + 15)}
                  className="px-1.5 py-0.5 rounded bg-white dark:bg-[#262625] text-[10px] font-semibold text-[#37352F] dark:text-[#EDEDEC]"
                >
                  +15s
                </button>
                <button
                  type="button"
                  onClick={() => setRestSecondsLeft(0)}
                  className="p-0.5 text-[#787774] hover:text-[#D44C47]"
                  title="Sayacı durdur"
                >
                  <Square className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {isCompleted ? (
            <div className="p-3 rounded-[8px] bg-[#EDF3EC]/60 dark:bg-[#1E2E24]/50 border border-[#CBE3D4] dark:border-[#2F4F3A] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <p className="font-semibold text-[#448361] dark:text-[#8FCBA5]">
                  Bugünkü {todayDay.ad} antrenmanı tamamlandı ✓
                </p>
                {existingLog?.not && (
                  <p className="text-[#787774]">Not: {existingLog.not}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsEditingCompleted(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC]"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Setleri düzenle</span>
              </button>
            </div>
          ) : (
            <>
              {/* Exercises List */}
              <div className="space-y-2.5">
                {todayDay.egzersizler.map((ex, exIdx) => {
                  const sets = getSetsForExercise(ex.id, ex.set);
                  const lastRec = sonKayit(
                    workoutProgram,
                    todayDay.id,
                    ex.id,
                    todayKey
                  );

                  return (
                    <div
                      key={ex.id}
                      className="p-3 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-mono text-[#787774]">
                              {exIdx + 1}.
                            </span>
                            <span className="text-xs sm:text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                              {ex.ad}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[#FCEEEE] dark:bg-[#382222] text-[#D44C47] dark:text-[#EB6A65] text-[10px] font-semibold">
                              {ex.set} × {ex.tekrar}
                            </span>
                            {ex.agirlik && (
                              <span className="px-1.5 py-0.5 rounded bg-[#F1F1EF] dark:bg-[#333332] text-[#37352F] dark:text-[#EDEDEC] text-[10px] font-medium">
                                Hedef: {ex.agirlik}
                              </span>
                            )}
                            {ex.dinlenme_sn && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRestSecondsLeft(ex.dinlenme_sn!);
                                  setRestExerciseName(ex.ad);
                                }}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-[10px] text-[#787774] hover:text-[#D44C47]"
                                title="Dinlenme sayacını başlat"
                              >
                                <Play className="w-2.5 h-2.5" />
                                <span>{ex.dinlenme_sn} sn</span>
                              </button>
                            )}
                          </div>

                          {ex.not && (
                            <p className="text-[11px] text-[#787774]">{ex.not}</p>
                          )}
                        </div>

                        {lastRec && (
                          <span className="text-[11px] font-medium text-[#2383E2] dark:text-[#6EB5FF] bg-[#E7F3F8] dark:bg-[#1E3240] px-2 py-0.5 rounded shrink-0">
                            Geçen sefer:{' '}
                            {lastRec.agirlik !== undefined
                              ? `${lastRec.agirlik} kg`
                              : '—'}{' '}
                            × {lastRec.tekrar !== undefined ? lastRec.tekrar : '—'}
                          </span>
                        )}
                      </div>

                      {/* Set Checkboxes + Weight & Reps Inputs (44px touch targets) */}
                      <div className="space-y-1.5">
                        {sets.map((setRow, sIdx) => (
                          <div
                            key={sIdx}
                            className="flex items-center gap-2 min-h-[44px] px-2 rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F]"
                          >
                            <label className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer -ml-2">
                              <input
                                type="checkbox"
                                checked={setRow.tamamlandi}
                                onChange={(e) =>
                                  handleSetChange(
                                    ex.id,
                                    ex.ad,
                                    ex.set,
                                    sIdx,
                                    { tamamlandi: e.target.checked },
                                    ex.dinlenme_sn
                                  )
                                }
                                aria-label={`${ex.ad} ${sIdx + 1}. set`}
                                className="w-5 h-5 rounded border-[#D3D2CF] text-[#448361] cursor-pointer"
                              />
                            </label>

                            <span className="text-[11px] font-mono text-[#787774] w-10 shrink-0">
                              Set {sIdx + 1}
                            </span>

                            <div className="flex items-center gap-1.5 flex-1 min-w-0">
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                inputMode="decimal"
                                value={setRow.agirlik ?? ''}
                                placeholder={
                                  lastRec?.agirlik !== undefined
                                    ? String(lastRec.agirlik)
                                    : 'kg'
                                }
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  handleSetChange(ex.id, ex.ad, ex.set, sIdx, {
                                    agirlik: raw === '' ? undefined : Number(raw),
                                  });
                                }}
                                aria-label={`${ex.ad} set ${sIdx + 1} ağırlık`}
                                className="w-20 min-h-[36px] px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs font-mono text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
                              />
                              <span className="text-[11px] text-[#787774]">kg</span>
                              <span className="text-[11px] text-[#787774]">×</span>
                              <input
                                type="number"
                                min="0"
                                inputMode="numeric"
                                value={setRow.tekrar ?? ''}
                                placeholder={
                                  lastRec?.tekrar !== undefined
                                    ? String(lastRec.tekrar)
                                    : ex.tekrar
                                }
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  handleSetChange(ex.id, ex.ad, ex.set, sIdx, {
                                    tekrar: raw === '' ? undefined : Number(raw),
                                  });
                                }}
                                aria-label={`${ex.ad} set ${sIdx + 1} tekrar`}
                                className="w-20 min-h-[36px] px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs font-mono text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
                              />
                              <span className="text-[11px] text-[#787774]">tekrar</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Workout Note + Finish Button */}
              <div className="space-y-2 pt-1">
                <textarea
                  rows={2}
                  value={existingLog?.not || ''}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  placeholder="Antrenman notu (ör. Bench Press'te son set çok rahattı, haftaya +2.5 kg)"
                  className="w-full px-3 py-2 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#37352F] dark:text-[#EDEDEC] placeholder-[#9B9A97] focus:outline-none focus:border-[#2383E2] resize-none"
                />

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleFinishWorkout}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-[6px] bg-[#448361] hover:opacity-90 text-white text-xs font-semibold transition-opacity"
                  >
                    <Check className="w-4 h-4" />
                    <span>Antrenmanı bitir</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
