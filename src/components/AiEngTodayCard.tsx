import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  GraduationCap,
  Sparkles,
} from 'lucide-react';
import { PinItem } from '../types/zihinex';
import {
  ProgramItem,
  UserProgram,
  aktifHaftaBul,
  findFirstFreeSlotForProgramItem,
  haftaIlerlemesi,
  isPinForProgramItemToday,
  maddeSuresiDk,
  programItemToPin,
} from '../lib/userProgram';
import { WorkoutProgram } from '../lib/workoutProgram';

interface AiEngTodayCardProps {
  userProgram: UserProgram;
  workoutProgram: WorkoutProgram | null;
  allPins: PinItem[];
  nowMs: number;
  todayKey: string;
  onUpdateUserProgram: (next: UserProgram, undoLabel?: string) => Promise<void>;
  onToggleProgramItem?: (
    weekNo: number,
    itemId: string,
    nextDone: boolean
  ) => Promise<void>;
  onAddPins: (pins: PinItem[]) => Promise<void>;
  onEditProgram: () => void;
}

const COLLAPSE_KEY = 'zihinex_ai_eng_bugun_kapali';

export const AiEngTodayCard: React.FC<AiEngTodayCardProps> = ({
  userProgram,
  workoutProgram,
  allPins,
  nowMs,
  todayKey,
  onUpdateUserProgram,
  onToggleProgramItem,
  onAddPins,
  onEditProgram,
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [scheduledItemFeedback, setScheduledItemFeedback] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, isCollapsed ? '1' : '0');
    } catch {
      // ignore storage failure
    }
  }, [isCollapsed]);

  const activeWeek = aktifHaftaBul(userProgram, todayKey);
  const progress = activeWeek
    ? haftaIlerlemesi(activeWeek)
    : { bitti: 0, toplam: 0 };

  const handleToggleItem = async (item: ProgramItem) => {
    if (!activeWeek) return;
    const nextDone = !item.tamamlandi;
    if (onToggleProgramItem) {
      await onToggleProgramItem(activeWeek.hafta, item.id, nextDone);
      return;
    }
    const nextProgram: UserProgram = {
      ...userProgram,
      haftalar: userProgram.haftalar.map((h) =>
        h.hafta !== activeWeek.hafta
          ? h
          : {
              ...h,
              maddeler: h.maddeler.map((m) =>
                m.id === item.id ? { ...m, tamamlandi: nextDone } : m
              ),
            }
      ),
    };
    await onUpdateUserProgram(nextProgram, 'Program maddesi güncellendi');
  };

  const handleGiveTime = async (item: ProgramItem) => {
    if (!activeWeek || item.tamamlandi) return;
    const alreadyInToday = allPins.some((p) =>
      isPinForProgramItemToday(p, item, todayKey)
    );
    if (alreadyInToday) return;

    const slot = findFirstFreeSlotForProgramItem(
      allPins,
      workoutProgram,
      todayKey,
      maddeSuresiDk(item),
      nowMs
    );
    const newPin = programItemToPin(item, activeWeek, todayKey, slot);
    await onAddPins([newPin]);
    setScheduledItemFeedback((prev) => ({
      ...prev,
      [item.id]: slot ? `${slot} eklendi` : 'Eklendi',
    }));
  };

  if (!activeWeek) {
    return (
      <section className="rounded-[8px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[#787774]">
          <GraduationCap className="w-4 h-4 text-[#2383E2] shrink-0" />
          <span>Bu hafta için program yok</span>
        </div>
        <button
          type="button"
          onClick={onEditProgram}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2383E2] dark:text-[#6EB5FF] hover:underline shrink-0"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Düzenle</span>
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-[8px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] overflow-hidden">
      {/* Header Row */}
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
          <GraduationCap className="w-4 h-4 text-[#2383E2] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC] truncate">
            AI Eng. · Hafta {activeWeek.hafta} · {activeWeek.baslik} ·{' '}
            {progress.bitti}/{progress.toplam}
          </span>
          {activeWeek.hafif && (
            <span className="px-1.5 py-0.2 rounded bg-[#FBF3DB] dark:bg-[#3D3417] text-[#9F7A00] dark:text-[#F6AD55] text-[10px] font-semibold shrink-0">
              hafif
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onEditProgram}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-[11px] font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] shrink-0"
        >
          <Edit3 className="w-3 h-3 text-[#2383E2]" />
          <span>Düzenle</span>
        </button>
      </div>

      {/* Collapsible Detailed Body */}
      {!isCollapsed && (
        <div className="px-3.5 pb-3 pt-1 space-y-2 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
          {activeWeek.maddeler.length === 0 ? (
            <p className="text-xs text-[#787774] py-1">
              Bu hafta için henüz madde eklenmemiş.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {activeWeek.maddeler.map((item) => {
                const isProject = item.tur === 'proje';
                const givenFeedback = scheduledItemFeedback[item.id];
                const alreadyAdded =
                  !!givenFeedback ||
                  allPins.some((p) =>
                    isPinForProgramItemToday(p, item, todayKey)
                  );
                const duration = maddeSuresiDk(item);

                return (
                  <li
                    key={item.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-[6px] border transition-colors ${
                      item.tamamlandi
                        ? 'bg-[#EDF3EC]/45 dark:bg-[#1E2E24]/35 border-[#D2E4D6] dark:border-[#2C4735]'
                        : 'bg-white dark:bg-[#262625] border-[#E9E9E7] dark:border-[#333332]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!!item.tamamlandi}
                      onChange={() => handleToggleItem(item)}
                      aria-label={item.metin}
                      className="mt-0.5 w-4 h-4 rounded border-[#D3D2CF] text-[#2383E2] cursor-pointer shrink-0"
                    />

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isProject && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-[10px] font-semibold border border-[#F3D5B5] dark:border-[#5C4326]">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Proje geliştirme</span>
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-[#787774]">
                          {duration} dk
                        </span>
                      </div>

                      <p
                        className={`text-xs sm:text-[13px] font-medium leading-snug ${
                          item.tamamlandi
                            ? 'line-through text-[#787774]'
                            : 'text-[#37352F] dark:text-[#EDEDEC]'
                        }`}
                      >
                        {item.metin}
                      </p>

                      {item.not && (
                        <p className="text-[11px] text-[#787774] leading-relaxed">
                          {item.not}
                        </p>
                      )}
                    </div>

                    {!item.tamamlandi && (
                      <div className="shrink-0">
                        {alreadyAdded ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#EDF3EC] dark:bg-[#233A2B] text-[#448361] dark:text-[#8FCBA5] text-[11px] font-semibold">
                            <Check className="w-3 h-3" />
                            <span>{givenFeedback || 'Eklendi'}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleGiveTime(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-semibold hover:opacity-85"
                            title="Takvimdeki ilk boş saate görev olarak ekle"
                          >
                            <Clock className="w-3 h-3" />
                            <span>Saat ver</span>
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
