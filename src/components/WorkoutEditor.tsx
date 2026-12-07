import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Dumbbell,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  VARSAYILAN_ANTRENMAN,
  WorkoutDay,
  WorkoutExercise,
  WorkoutProgram,
} from '../lib/workoutProgram';

interface WorkoutEditorProps {
  workoutProgram: WorkoutProgram;
  onUpdateWorkoutProgram: (next: WorkoutProgram) => Promise<void>;
}

const WEEKDAY_BUTTONS = [
  { num: 1, label: 'Pzt' },
  { num: 2, label: 'Sal' },
  { num: 3, label: 'Çar' },
  { num: 4, label: 'Per' },
  { num: 5, label: 'Cum' },
  { num: 6, label: 'Cmt' },
  { num: 7, label: 'Paz' },
];

export const WorkoutEditor: React.FC<WorkoutEditorProps> = ({
  workoutProgram,
  onUpdateWorkoutProgram,
}) => {
  const [undoStack, setUndoStack] = useState<WorkoutProgram[]>([]);
  const [selectedDayId, setSelectedDayId] = useState<string>(
    workoutProgram.gunler[0]?.id || ''
  );
  const [confirmReset, setConfirmReset] = useState(false);

  const activeDay =
    workoutProgram.gunler.find((g) => g.id === selectedDayId) ||
    workoutProgram.gunler[0] ||
    null;

  const commitChange = async (next: WorkoutProgram) => {
    setUndoStack((prev) => [...prev.slice(-9), workoutProgram]);
    await onUpdateWorkoutProgram(next);
  };

  const handleUndo = async () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    await onUpdateWorkoutProgram(prev);
  };

  const handleToggleActive = async () => {
    await commitChange({
      ...workoutProgram,
      aktif: !workoutProgram.aktif,
    });
  };

  const handleAddDay = async () => {
    const idx = workoutProgram.gunler.length + 1;
    const id = `day-${Date.now()}`;
    const newDay: WorkoutDay = {
      id,
      key: `custom-${idx}`,
      ad: `Yeni Gün ${idx}`,
      gunler: [3],
      saat: '19:00',
      sure_dk: 60,
      egzersizler: [
        {
          id: `${id}-ex-1`,
          ad: 'Yeni Egzersiz',
          set: 3,
          tekrar: '8-12',
          dinlenme_sn: 90,
        },
      ],
    };
    await commitChange({
      ...workoutProgram,
      gunler: [...workoutProgram.gunler, newDay],
    });
    setSelectedDayId(id);
  };

  const handleDeleteDay = async (dayId: string) => {
    const remaining = workoutProgram.gunler.filter((g) => g.id !== dayId);
    if (remaining.length === 0) return;
    await commitChange({
      ...workoutProgram,
      gunler: remaining,
    });
    setSelectedDayId(remaining[0].id);
  };

  const handleUpdateDay = async (
    dayId: string,
    patch: Partial<WorkoutDay>
  ) => {
    await commitChange({
      ...workoutProgram,
      gunler: workoutProgram.gunler.map((g) =>
        g.id === dayId ? { ...g, ...patch } : g
      ),
    });
  };

  const handleToggleWeekday = async (day: WorkoutDay, isoDay: number) => {
    const exists = day.gunler.includes(isoDay);
    const nextDays = exists
      ? day.gunler.filter((d) => d !== isoDay)
      : [...day.gunler, isoDay].sort((a, b) => a - b);
    await handleUpdateDay(day.id, { gunler: nextDays });
  };

  const handleAddExercise = async (day: WorkoutDay) => {
    const newEx: WorkoutExercise = {
      id: `${day.id}-ex-${Date.now()}`,
      ad: 'Yeni Egzersiz',
      set: 3,
      tekrar: '10-12',
      dinlenme_sn: 60,
    };
    await handleUpdateDay(day.id, {
      egzersizler: [...day.egzersizler, newEx],
    });
  };

  const handleUpdateExercise = async (
    day: WorkoutDay,
    exId: string,
    patch: Partial<WorkoutExercise>
  ) => {
    await handleUpdateDay(day.id, {
      egzersizler: day.egzersizler.map((e) =>
        e.id === exId ? { ...e, ...patch } : e
      ),
    });
  };

  const handleDeleteExercise = async (day: WorkoutDay, exId: string) => {
    await handleUpdateDay(day.id, {
      egzersizler: day.egzersizler.filter((e) => e.id !== exId),
    });
  };

  const handleMoveExercise = async (
    day: WorkoutDay,
    idx: number,
    delta: -1 | 1
  ) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= day.egzersizler.length) return;
    const copy = [...day.egzersizler];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    await handleUpdateDay(day.id, { egzersizler: copy });
  };

  const handleResetToDefault = async () => {
    const fresh = JSON.parse(JSON.stringify(VARSAYILAN_ANTRENMAN)) as WorkoutProgram;
    // Kullanıcının geçmiş antrenman loglarını koru, sadece program şablonunu sıfırla
    fresh.kayitlar = workoutProgram.kayitlar;
    await commitChange(fresh);
    setConfirmReset(false);
    setSelectedDayId(fresh.gunler[0]?.id || '');
  };

  return (
    <section
      id="asistan-antrenman-editor"
      className="rounded-[12px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] p-4 sm:p-5 space-y-4 shadow-2xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#FCEEEE] dark:bg-[#382222] text-[#D44C47] dark:text-[#EB6A65] flex items-center justify-center shrink-0">
            <Dumbbell className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#37352F] dark:text-[#EDEDEC]">
              Antrenman Programım
            </h2>
            <p className="text-xs text-[#787774]">
              Push / Pull / Legs / Upper günlerini, saatlerini ve egzersizlerini düzenle
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={workoutProgram.aktif}
              onChange={handleToggleActive}
              className="w-3.5 h-3.5 rounded text-[#D44C47]"
            />
            <span>{workoutProgram.aktif ? 'Program Açık' : 'Program Kapalı'}</span>
          </label>

          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#2383E2]"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Geri al</span>
            </button>
          )}

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-xs font-medium text-[#787774] hover:text-[#D44C47]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Varsayılana sıfırla</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={handleResetToDefault}
                className="px-2.5 py-1 rounded-[6px] bg-[#D44C47] text-white font-semibold"
              >
                Sıfırlamayı Onayla
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B]"
              >
                Vazgeç
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Day Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {workoutProgram.gunler.map((day) => {
          const isSelected = activeDay?.id === day.id;
          return (
            <button
              key={day.id}
              type="button"
              onClick={() => setSelectedDayId(day.id)}
              className={`shrink-0 px-3 py-1.5 rounded-[8px] border text-xs font-semibold transition-colors ${
                isSelected
                  ? 'bg-[#D93025] text-white border-[#D93025]'
                  : 'bg-white dark:bg-[#262625] border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]'
              }`}
            >
              <span>{day.ad}</span>
              <span className="ml-1.5 text-[10px] opacity-80 font-mono">
                {day.saat}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleAddDay}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-dashed border-[#D3D2CF] dark:border-[#3D3D3B] text-xs font-medium text-[#D44C47] hover:bg-white dark:hover:bg-[#262625]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Gün Ekle</span>
        </button>
      </div>

      {/* Active Day Editor */}
      {activeDay && (
        <div className="p-3.5 rounded-[10px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-4">
          {/* Day Settings Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#787774] block">Gün Adı</span>
              <input
                type="text"
                value={activeDay.ad}
                onChange={(e) =>
                  handleUpdateDay(activeDay.id, { ad: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] font-semibold"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#787774] block">Anahtar (Key)</span>
              <input
                type="text"
                value={activeDay.key}
                onChange={(e) =>
                  handleUpdateDay(activeDay.id, { key: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#787774] block">Saat (Europe/Istanbul)</span>
              <input
                type="time"
                value={activeDay.saat}
                onChange={(e) =>
                  handleUpdateDay(activeDay.id, { saat: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#787774] block">Süre (dk)</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={15}
                  max={240}
                  value={activeDay.sure_dk}
                  onChange={(e) =>
                    handleUpdateDay(activeDay.id, {
                      sure_dk: Number(e.target.value) || 60,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] tabular-nums"
                />
                {workoutProgram.gunler.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteDay(activeDay.id)}
                    className="p-1.5 rounded text-[#787774] hover:text-[#D44C47]"
                    title="Bu günü sil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </label>
          </div>

          {/* Weekday Multi-select */}
          <div className="space-y-1.5">
            <span className="text-xs text-[#787774] block">
              Haftanın Günleri (birden fazla seçilebilir)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_BUTTONS.map((wb) => {
                const selected = activeDay.gunler.includes(wb.num);
                return (
                  <button
                    key={wb.num}
                    type="button"
                    onClick={() => handleToggleWeekday(activeDay, wb.num)}
                    className={`min-w-[44px] min-h-[36px] px-2.5 py-1 rounded-[6px] text-xs font-semibold border transition-colors ${
                      selected
                        ? 'bg-[#D93025] text-white border-[#D93025]'
                        : 'bg-[#FBFBFA] dark:bg-[#1E1E1E] text-[#787774] border-[#E9E9E7] dark:border-[#333332]'
                    }`}
                  >
                    {wb.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exercises List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                Egzersizler ({activeDay.egzersizler.length})
              </span>
              <button
                type="button"
                onClick={() => handleAddExercise(activeDay)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#FCEEEE] dark:bg-[#382222] text-[#D44C47] dark:text-[#EB6A65] text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Egzersiz Ekle</span>
              </button>
            </div>

            <div className="space-y-2">
              {activeDay.egzersizler.map((ex, idx) => (
                <div
                  key={ex.id}
                  className="p-2.5 rounded-[8px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] space-y-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveExercise(activeDay, idx, -1)}
                        className="p-1 text-[#787774] hover:text-[#37352F] disabled:opacity-30"
                        title="Yukarı taşı"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeDay.egzersizler.length - 1}
                        onClick={() => handleMoveExercise(activeDay, idx, 1)}
                        className="p-1 text-[#787774] hover:text-[#37352F] disabled:opacity-30"
                        title="Aşağı taşı"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={ex.ad}
                      onChange={(e) =>
                        handleUpdateExercise(activeDay, ex.id, {
                          ad: e.target.value,
                        })
                      }
                      placeholder="Egzersiz adı"
                      className="flex-1 min-w-0 px-2.5 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] font-semibold text-[#37352F] dark:text-[#EDEDEC]"
                    />

                    <button
                      type="button"
                      onClick={() => handleDeleteExercise(activeDay, ex.id)}
                      className="p-1 text-[#787774] hover:text-[#D44C47]"
                      title="Egzersizi sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#787774]">Set</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={ex.set}
                        onChange={(e) =>
                          handleUpdateExercise(activeDay, ex.id, {
                            set: Number(e.target.value) || 3,
                          })
                        }
                        className="w-full px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#787774]">Tekrar</span>
                      <input
                        type="text"
                        value={ex.tekrar}
                        onChange={(e) =>
                          handleUpdateExercise(activeDay, ex.id, {
                            tekrar: e.target.value,
                          })
                        }
                        placeholder="8-10"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#787774]">Hedef Ağırlık</span>
                      <input
                        type="text"
                        value={ex.agirlik || ''}
                        onChange={(e) =>
                          handleUpdateExercise(activeDay, ex.id, {
                            agirlik: e.target.value || undefined,
                          })
                        }
                        placeholder="60 kg"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[#787774]">Dinlenme (sn)</span>
                      <input
                        type="number"
                        min={0}
                        max={600}
                        value={ex.dinlenme_sn ?? ''}
                        onChange={(e) =>
                          handleUpdateExercise(activeDay, ex.id, {
                            dinlenme_sn: e.target.value
                              ? Number(e.target.value)
                              : undefined,
                          })
                        }
                        placeholder="90"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                      />
                    </label>
                    <label className="space-y-0.5 col-span-2 sm:col-span-1">
                      <span className="text-[10px] text-[#787774]">Not</span>
                      <input
                        type="text"
                        value={ex.not || ''}
                        onChange={(e) =>
                          handleUpdateExercise(activeDay, ex.id, {
                            not: e.target.value || undefined,
                          })
                        }
                        placeholder="Not..."
                        className="w-full px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
