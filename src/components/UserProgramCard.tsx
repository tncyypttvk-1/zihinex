import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  GraduationCap,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { PinItem } from '../types/zihinex';
import {
  DEFAULT_MENTOR_STATE,
  MentorState,
  requestUserProgramRevision,
} from '../lib/mentor';
import {
  ProgramDiffItem,
  ProgramItem,
  ProgramItemType,
  ProgramPhase,
  ProgramWeek,
  UserProgram,
  aktifFazBul,
  diffUserPrograms,
  findFirstFreeSlotForProgramItem,
  haftaAraligi,
  haftaIlerlemesi,
  isPinForProgramItemToday,
  maddeSuresiDk,
  pazartesiyeYuvarla,
  programHaftasi,
  programItemToPin,
  varsayilanProgram,
  yeniId,
  yenidenNumarala,
} from '../lib/userProgram';
import { WorkoutProgram } from '../lib/workoutProgram';
import {
  YetkinlikDurumuState,
  tumYetkinlikKonulari,
} from '../lib/yetkinlikler';
import { YetkinlikHaritasiTab } from './YetkinlikHaritasiTab';

interface UserProgramCardProps {
  userProgram: UserProgram;
  yetkinlikDurumu: YetkinlikDurumuState;
  allPins: PinItem[];
  workoutProgram?: WorkoutProgram | null;
  mentorState?: MentorState;
  nowMs: number;
  todayKey: string;
  forceEditSignal?: number;
  onUpdateUserProgram: (next: UserProgram, undoLabel?: string) => Promise<void>;
  onUpdateYetkinlikDurumu: (next: YetkinlikDurumuState) => Promise<void>;
  onAddPins: (pins: PinItem[]) => Promise<void>;
  onToggleProgramItem?: (
    weekNo: number,
    itemId: string,
    nextDone: boolean
  ) => Promise<void>;
}

export const UserProgramCard: React.FC<UserProgramCardProps> = ({
  userProgram,
  yetkinlikDurumu,
  allPins,
  workoutProgram,
  mentorState = DEFAULT_MENTOR_STATE,
  nowMs,
  todayKey,
  forceEditSignal,
  onUpdateUserProgram,
  onUpdateYetkinlikDurumu,
  onAddPins,
  onToggleProgramItem,
}) => {
  const [activeTab, setActiveTab] = useState<'program' | 'yetkinlik'>('program');
  const [isEditing, setIsEditing] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPhasesEditor, setShowPhasesEditor] = useState(false);

  const activeWeekNo = useMemo(
    () => programHaftasi(userProgram, todayKey),
    [userProgram, todayKey]
  );

  const [selectedWeekNo, setSelectedWeekNo] = useState<number>(() => {
    const found = userProgram.haftalar.find((h) => h.hafta === activeWeekNo);
    return found ? found.hafta : userProgram.haftalar[0]?.hafta || 1;
  });

  // NL Gemini program update state
  const [nlPrompt, setNlPrompt] = useState('');
  const [nlBusy, setNlBusy] = useState(false);
  const [nlFeedback, setNlFeedback] = useState<string | null>(null);
  const [pendingProposal, setPendingProposal] = useState<{
    ozet: string;
    program: UserProgram;
    diffs: ProgramDiffItem[];
  } | null>(null);

  const [justAddedIds, setJustAddedIds] = useState<Record<string, string>>({});

  useEffect(() => {
    if (forceEditSignal && forceEditSignal > 0) {
      setActiveTab('program');
      setIsExpanded(true);
      setIsEditing(true);
      const found = userProgram.haftalar.find((h) => h.hafta === activeWeekNo);
      if (found) setSelectedWeekNo(found.hafta);
    }
  }, [forceEditSignal]);

  const currentWeek =
    userProgram.haftalar.find((h) => h.hafta === selectedWeekNo) ||
    userProgram.haftalar[0] ||
    null;

  const currentPhase = currentWeek
    ? aktifFazBul(userProgram, currentWeek.hafta)
    : null;
  const activeWeekExists = userProgram.haftalar.some(
    (h) => h.hafta === activeWeekNo
  );

  const competencyOptions = useMemo(
    () => tumYetkinlikKonulari(yetkinlikDurumu),
    [yetkinlikDurumu]
  );
  const competencyById = useMemo(
    () => new Map(competencyOptions.map((c) => [c.konuId, c])),
    [competencyOptions]
  );

  const handleToggleItem = async (weekNo: number, item: ProgramItem) => {
    const nextDone = !item.tamamlandi;
    if (onToggleProgramItem) {
      await onToggleProgramItem(weekNo, item.id, nextDone);
      return;
    }
    const next: UserProgram = {
      ...userProgram,
      haftalar: userProgram.haftalar.map((h) =>
        h.hafta !== weekNo
          ? h
          : {
              ...h,
              maddeler: h.maddeler.map((m) =>
                m.id === item.id ? { ...m, tamamlandi: nextDone } : m
              ),
            }
      ),
    };
    await onUpdateUserProgram(next, 'Program maddesi güncellendi');
  };

  const handleAddToToday = async (week: ProgramWeek, item: ProgramItem) => {
    if (item.tamamlandi) return;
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
    const pin = programItemToPin(item, week, todayKey, slot);
    await onAddPins([pin]);
    setJustAddedIds((prev) => ({
      ...prev,
      [item.id]: slot ? `${slot} eklendi` : 'Eklendi',
    }));
  };

  const handleUpdateWeek = async (
    weekNo: number,
    patch: Partial<ProgramWeek>,
    undoLabel = 'Hafta güncellendi'
  ) => {
    await onUpdateUserProgram(
      {
        ...userProgram,
        haftalar: userProgram.haftalar.map((h) =>
          h.hafta === weekNo ? { ...h, ...patch } : h
        ),
      },
      undoLabel
    );
  };

  const handleMoveWeek = async (weekIdx: number, dir: -1 | 1) => {
    const targetIdx = weekIdx + dir;
    if (targetIdx < 0 || targetIdx >= userProgram.haftalar.length) return;
    const copy = [...userProgram.haftalar];
    const [moved] = copy.splice(weekIdx, 1);
    copy.splice(targetIdx, 0, moved);
    const renumbered = yenidenNumarala(copy);
    await onUpdateUserProgram(
      { ...userProgram, haftalar: renumbered },
      'Hafta sırası değiştirildi'
    );
    setSelectedWeekNo(targetIdx + 1);
  };

  const handleAddWeek = async (insertAfterIdx?: number) => {
    const newWeek: ProgramWeek = {
      id: yeniId('h'),
      hafta: userProgram.haftalar.length + 1,
      baslik: 'Yeni hafta çalışması',
      hafif: false,
      maddeler: [
        {
          id: yeniId('m'),
          metin: 'Yeni çalışma maddesi',
          tur: 'calisma',
        },
        {
          id: yeniId('p'),
          metin: 'Proje geliştirme',
          tur: 'proje',
        },
      ],
    };
    const copy = [...userProgram.haftalar];
    const insertAt =
      typeof insertAfterIdx === 'number' ? insertAfterIdx + 1 : copy.length;
    copy.splice(insertAt, 0, newWeek);
    const renumbered = yenidenNumarala(copy);
    await onUpdateUserProgram(
      { ...userProgram, haftalar: renumbered },
      'Yeni hafta eklendi'
    );
    setSelectedWeekNo(insertAt + 1);
  };

  const handleDeleteWeek = async (weekNo: number) => {
    if (userProgram.haftalar.length <= 1) return;
    const filtered = yenidenNumarala(
      userProgram.haftalar.filter((h) => h.hafta !== weekNo)
    );
    await onUpdateUserProgram(
      { ...userProgram, haftalar: filtered },
      `Hafta ${weekNo} silindi`
    );
    setSelectedWeekNo(Math.min(weekNo, filtered.length));
  };

  const handleUpdateItem = async (
    weekNo: number,
    itemId: string,
    patch: Partial<ProgramItem>
  ) => {
    await onUpdateUserProgram(
      {
        ...userProgram,
        haftalar: userProgram.haftalar.map((h) =>
          h.hafta !== weekNo
            ? h
            : {
                ...h,
                maddeler: h.maddeler.map((m) =>
                  m.id === itemId ? { ...m, ...patch } : m
                ),
              }
        ),
      },
      'Program maddesi düzenlendi'
    );
  };

  const handleMoveItem = async (
    weekNo: number,
    itemIdx: number,
    dir: -1 | 1
  ) => {
    const week = userProgram.haftalar.find((h) => h.hafta === weekNo);
    if (!week) return;
    const target = itemIdx + dir;
    if (target < 0 || target >= week.maddeler.length) return;
    const copy = [...week.maddeler];
    const [moved] = copy.splice(itemIdx, 1);
    copy.splice(target, 0, moved);
    await handleUpdateWeek(weekNo, { maddeler: copy }, 'Madde sırası değiştirildi');
  };

  const handleAddItem = async (weekNo: number) => {
    const newItem: ProgramItem = {
      id: yeniId('m'),
      metin: 'Yeni çalışma maddesi',
      tur: 'calisma',
      tamamlandi: false,
    };
    const week = userProgram.haftalar.find((h) => h.hafta === weekNo);
    if (!week) return;
    await handleUpdateWeek(
      weekNo,
      { maddeler: [...week.maddeler, newItem] },
      'Yeni madde eklendi'
    );
  };

  const handleDeleteItem = async (weekNo: number, itemId: string) => {
    const week = userProgram.haftalar.find((h) => h.hafta === weekNo);
    if (!week) return;
    await handleUpdateWeek(
      weekNo,
      { maddeler: week.maddeler.filter((m) => m.id !== itemId) },
      'Madde silindi'
    );
  };

  const handleUpdatePhase = async (
    idx: number,
    patch: Partial<ProgramPhase>
  ) => {
    const nextPhases = userProgram.fazlar.map((f, i) =>
      i === idx ? { ...f, ...patch } : f
    );
    await onUpdateUserProgram(
      { ...userProgram, fazlar: nextPhases },
      'Faz bilgisi güncellendi'
    );
  };

  const handleAddPhase = async () => {
    const last = userProgram.fazlar[userProgram.fazlar.length - 1];
    const start = last ? last.bitis_hafta + 1 : 1;
    await onUpdateUserProgram(
      {
        ...userProgram,
        fazlar: [
          ...userProgram.fazlar,
          { baslangic_hafta: start, bitis_hafta: start + 2, baslik: 'Yeni Faz' },
        ],
      },
      'Yeni faz eklendi'
    );
  };

  const handleDeletePhase = async (idx: number) => {
    if (userProgram.fazlar.length <= 1) return;
    await onUpdateUserProgram(
      {
        ...userProgram,
        fazlar: userProgram.fazlar.filter((_, i) => i !== idx),
      },
      'Faz silindi'
    );
  };

  const handleResetDefault = async () => {
    const fresh = varsayilanProgram();
    await onUpdateUserProgram(fresh, 'Program varsayılana sıfırlandı');
    setConfirmReset(false);
    const active = programHaftasi(fresh, todayKey);
    const exists = fresh.haftalar.some((h) => h.hafta === active);
    setSelectedWeekNo(exists ? active : 1);
  };

  const handleAskNlUpdate = async () => {
    const q = nlPrompt.trim();
    if (!q) return;
    setNlBusy(true);
    setNlFeedback(null);
    setPendingProposal(null);
    try {
      const res = await requestUserProgramRevision(
        userProgram,
        q,
        mentorState,
        todayKey
      );
      if (!res.program) {
        setNlFeedback(res.ozet);
        return;
      }
      const diffs = diffUserPrograms(userProgram, res.program);
      setPendingProposal({
        ozet: res.ozet,
        program: res.program,
        diffs,
      });
    } finally {
      setNlBusy(false);
    }
  };

  const handleApplyProposal = async () => {
    if (!pendingProposal) return;
    await onUpdateUserProgram(
      pendingProposal.program,
      'AI ile program güncellendi'
    );
    setNlFeedback(pendingProposal.ozet);
    setPendingProposal(null);
    setNlPrompt('');
  };

  const currentIdx = currentWeek
    ? userProgram.haftalar.findIndex((h) => h.hafta === currentWeek.hafta)
    : -1;
  const progress = currentWeek
    ? haftaIlerlemesi(currentWeek)
    : { bitti: 0, toplam: 0 };
  const progressPct =
    progress.toplam > 0
      ? Math.round((progress.bitti / progress.toplam) * 100)
      : 0;

  return (
    <section
      id="asistan-programim-karti"
      className="rounded-[12px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] p-4 sm:p-5 space-y-3 shadow-2xs"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="flex items-center gap-2 text-left min-w-0"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-[#787774] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#787774] shrink-0" />
          )}
          <GraduationCap className="w-4 h-4 text-[#2383E2] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#37352F] dark:text-[#EDEDEC] truncate">
              Programım · AI Engineer ({userProgram.haftalar.length} Hafta)
            </h2>
            <p className="text-xs text-[#787774] truncate">
              {activeWeekExists
                ? `Bugün: Hafta ${activeWeekNo} · ${
                    userProgram.haftalar.find((h) => h.hafta === activeWeekNo)
                      ?.baslik || ''
                  }`
                : 'Program tarih aralığı dışında'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex rounded-[6px] border border-[#E9E9E7] dark:border-[#333332] bg-white dark:bg-[#262625] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveTab('program');
                setIsExpanded(true);
              }}
              className={`px-2.5 py-1 rounded-[4px] font-medium transition-colors ${
                activeTab === 'program'
                  ? 'bg-[#2383E2] text-white'
                  : 'text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
              }`}
            >
              Program
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('yetkinlik');
                setIsExpanded(true);
              }}
              className={`px-2.5 py-1 rounded-[4px] font-medium transition-colors ${
                activeTab === 'yetkinlik'
                  ? 'bg-[#2383E2] text-white'
                  : 'text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
              }`}
            >
              Yetkinlik haritası
            </button>
          </div>

          {activeTab === 'program' && (
            <button
              type="button"
              onClick={() => {
                setIsExpanded(true);
                setIsEditing((v) => !v);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] text-xs font-medium border transition-colors ${
                isEditing
                  ? 'bg-[#2383E2] text-white border-[#2383E2]'
                  : 'bg-white dark:bg-[#262625] border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC]'
              }`}
            >
              {isEditing ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Bitti</span>
                </>
              ) : (
                <>
                  <Edit3 className="w-3.5 h-3.5 text-[#2383E2]" />
                  <span>Düzenle</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {isExpanded && activeTab === 'yetkinlik' && (
        <YetkinlikHaritasiTab
          yetkinlikDurumu={yetkinlikDurumu}
          onUpdateYetkinlikDurumu={onUpdateYetkinlikDurumu}
        />
      )}

      {isExpanded && activeTab === 'program' && (
        <div className="space-y-3 pt-1">
          {/* Edit Mode Global Controls: Start Date + Phases + Week Insert */}
          {isEditing && (
            <div className="p-3 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[#787774] block">
                    1. Hafta Başlangıç Tarihi (Pazartesiye yuvarlanır)
                  </span>
                  <input
                    type="date"
                    value={userProgram.baslangic_tarihi}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const snapped = pazartesiyeYuvarla(e.target.value);
                      onUpdateUserProgram(
                        { ...userProgram, baslangic_tarihi: snapped },
                        'Program başlangıç tarihi güncellendi'
                      );
                    }}
                    className="w-full px-2.5 py-1.5 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] tabular-nums"
                  />
                </label>

                <div className="flex flex-wrap items-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddWeek(currentIdx >= 0 ? currentIdx : undefined)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Araya Hafta Ekle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddWeek()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Sona Hafta Ekle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPhasesEditor((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC] font-medium"
                  >
                    <span>{showPhasesEditor ? 'Fazları Gizle' : 'Fazları Düzenle'}</span>
                  </button>
                </div>
              </div>

              {showPhasesEditor && (
                <div className="pt-2 border-t border-[#E9E9E7] dark:border-[#333332] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                      Program Fazları
                    </span>
                    <button
                      type="button"
                      onClick={handleAddPhase}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2383E2] hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Faz Ekle</span>
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {userProgram.fazlar.map((f, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        <input
                          type="number"
                          min={1}
                          value={f.baslangic_hafta}
                          onChange={(e) =>
                            handleUpdatePhase(idx, {
                              baslangic_hafta: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-14 px-2 py-1 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] tabular-nums"
                          title="Başlangıç haftası"
                        />
                        <span className="text-[#787774]">–</span>
                        <input
                          type="number"
                          min={1}
                          value={f.bitis_hafta}
                          onChange={(e) =>
                            handleUpdatePhase(idx, {
                              bitis_hafta: Math.max(
                                f.baslangic_hafta,
                                Number(e.target.value) || f.baslangic_hafta
                              ),
                            })
                          }
                          className="w-14 px-2 py-1 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] tabular-nums"
                          title="Bitiş haftası"
                        />
                        <input
                          type="text"
                          value={f.baslik}
                          onChange={(e) =>
                            handleUpdatePhase(idx, { baslik: e.target.value })
                          }
                          className="flex-1 min-w-[160px] px-2 py-1 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332]"
                        />
                        {userProgram.fazlar.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeletePhase(idx)}
                            className="p-1 text-[#787774] hover:text-[#D44C47]"
                            title="Fazı sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Week Navigator Bar */}
          {currentWeek && (
            <div className="p-3 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-3">
              {/* Top week navigation & date range */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={currentIdx <= 0}
                    onClick={() =>
                      currentIdx > 0 &&
                      setSelectedWeekNo(userProgram.haftalar[currentIdx - 1].hafta)
                    }
                    className="p-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] disabled:opacity-35 hover:bg-[#F7F7F5] dark:hover:bg-[#2F2F2F]"
                    title="Önceki hafta"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>

                  <select
                    value={currentWeek.hafta}
                    onChange={(e) => setSelectedWeekNo(Number(e.target.value))}
                    className="px-2 py-1 rounded-[6px] bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC]"
                  >
                    {userProgram.haftalar.map((w) => (
                      <option key={w.id} value={w.hafta}>
                        Hafta {w.hafta} · {w.baslik}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={currentIdx >= userProgram.haftalar.length - 1}
                    onClick={() =>
                      currentIdx < userProgram.haftalar.length - 1 &&
                      setSelectedWeekNo(userProgram.haftalar[currentIdx + 1].hafta)
                    }
                    className="p-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] disabled:opacity-35 hover:bg-[#F7F7F5] dark:hover:bg-[#2F2F2F]"
                    title="Sonraki hafta"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  {activeWeekExists && currentWeek.hafta !== activeWeekNo && (
                    <button
                      type="button"
                      onClick={() => setSelectedWeekNo(activeWeekNo)}
                      className="px-2 py-1 rounded-[6px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-semibold hover:opacity-90"
                    >
                      Bu haftaya dön
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 text-[11px] text-[#787774]">
                  <span className="font-mono tabular-nums">
                    {haftaAraligi(userProgram, currentWeek.hafta)}
                  </span>
                  {currentWeek.hafif && (
                    <span className="px-1.5 py-0.5 rounded bg-[#FBF3DB] dark:bg-[#3D3417] text-[#9F7A00] dark:text-[#F6AD55] font-semibold">
                      hafif
                    </span>
                  )}
                  {currentPhase && (
                    <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-[#F1F1EF] dark:bg-[#333332] text-[#37352F] dark:text-[#EDEDEC]">
                      {currentPhase.baslik}
                    </span>
                  )}
                </div>
              </div>

              {/* Week Title, Move/Delete Controls & Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isEditing ? (
                    <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
                      <input
                        type="text"
                        value={currentWeek.baslik}
                        onChange={(e) =>
                          handleUpdateWeek(currentWeek.hafta, {
                            baslik: e.target.value,
                          })
                        }
                        className="flex-1 min-w-[180px] px-2.5 py-1 rounded bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-xs sm:text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]"
                      />
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#37352F] dark:text-[#EDEDEC] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!currentWeek.hafif}
                          onChange={(e) =>
                            handleUpdateWeek(currentWeek.hafta, {
                              hafif: e.target.checked,
                            })
                          }
                        />
                        <span>Hafif hafta</span>
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={currentIdx <= 0}
                          onClick={() => handleMoveWeek(currentIdx, -1)}
                          className="p-1 rounded border border-[#E9E9E7] dark:border-[#333332] disabled:opacity-35"
                          title="Haftayı bir öne taşı"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={currentIdx >= userProgram.haftalar.length - 1}
                          onClick={() => handleMoveWeek(currentIdx, 1)}
                          className="p-1 rounded border border-[#E9E9E7] dark:border-[#333332] disabled:opacity-35"
                          title="Haftayı bir sona taşı"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {userProgram.haftalar.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteWeek(currentWeek.hafta)}
                            className="p-1 rounded text-[#787774] hover:text-[#D44C47]"
                            title="Bu haftayı sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <h3 className="text-xs sm:text-sm font-bold text-[#37352F] dark:text-[#EDEDEC]">
                      Hafta {currentWeek.hafta} · {currentWeek.baslik}
                    </h3>
                  )}

                  <span className="text-[11px] font-mono tabular-nums text-[#787774]">
                    {progress.bitti}/{progress.toplam}
                  </span>
                </div>

                <div className="h-1.5 rounded-full bg-[#EFEFED] dark:bg-[#333332] overflow-hidden">
                  <div
                    className="h-full bg-[#448361] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Items List */}
              <ul className="space-y-1.5">
                {currentWeek.maddeler.map((item, itemIdx) => {
                  const isProject = item.tur === 'proje';
                  const addedInToday =
                    !!justAddedIds[item.id] ||
                    allPins.some((p) =>
                      isPinForProgramItemToday(p, item, todayKey)
                    );
                  const linkedCompetency = item.yetkinlik_id
                    ? competencyById.get(item.yetkinlik_id)
                    : undefined;

                  return (
                    <li
                      key={item.id}
                      className={`p-2.5 rounded-[6px] border transition-colors ${
                        item.tamamlandi && !isEditing
                          ? 'bg-[#EDF3EC]/45 dark:bg-[#1E2E24]/35 border-[#D2E4D6] dark:border-[#2C4735]'
                          : 'bg-[#FBFBFA] dark:bg-[#202020] border-[#E9E9E7] dark:border-[#2F2F2F]'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2 text-xs">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={item.metin}
                              onChange={(e) =>
                                handleUpdateItem(currentWeek.hafta, item.id, {
                                  metin: e.target.value,
                                })
                              }
                              placeholder="Madde metni"
                              className="flex-1 min-w-0 px-2.5 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                            />
                            <button
                              type="button"
                              disabled={itemIdx === 0}
                              onClick={() =>
                                handleMoveItem(currentWeek.hafta, itemIdx, -1)
                              }
                              className="p-1 rounded border border-[#E9E9E7] dark:border-[#333332] disabled:opacity-35"
                              title="Yukarı taşı"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                itemIdx === currentWeek.maddeler.length - 1
                              }
                              onClick={() =>
                                handleMoveItem(currentWeek.hafta, itemIdx, 1)
                              }
                              className="p-1 rounded border border-[#E9E9E7] dark:border-[#333332] disabled:opacity-35"
                              title="Aşağı taşı"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteItem(currentWeek.hafta, item.id)
                              }
                              className="p-1 text-[#787774] hover:text-[#D44C47]"
                              title="Maddeyi sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={item.tur}
                              onChange={(e) =>
                                handleUpdateItem(currentWeek.hafta, item.id, {
                                  tur: e.target.value as ProgramItemType,
                                })
                              }
                              className="px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                            >
                              <option value="calisma">Çalışma (60 dk)</option>
                              <option value="proje">
                                Proje geliştirme (90 dk)
                              </option>
                            </select>

                            <input
                              type="text"
                              value={item.not || ''}
                              onChange={(e) =>
                                handleUpdateItem(currentWeek.hafta, item.id, {
                                  not: e.target.value,
                                })
                              }
                              placeholder="Not (ör. Prometheus deploy)"
                              className="px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                            />

                            <select
                              value={item.yetkinlik_id || ''}
                              onChange={(e) =>
                                handleUpdateItem(currentWeek.hafta, item.id, {
                                  yetkinlik_id: e.target.value || undefined,
                                })
                              }
                              className="px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC]"
                              title="Tamamlanınca öğreniyorum'a geçecek yetkinlik konusu"
                            >
                              <option value="">Yetkinlik bağlantısı yok</option>
                              {competencyOptions.map((c) => (
                                <option key={c.konuId} value={c.konuId}>
                                  {c.alanBaslik} → {c.baslik}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={!!item.tamamlandi}
                            onChange={() =>
                              handleToggleItem(currentWeek.hafta, item)
                            }
                            aria-label={item.metin}
                            className="mt-0.5 w-4 h-4 rounded border-[#D3D2CF] text-[#2383E2] cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isProject && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-[10px] font-semibold border border-[#F3D5B5] dark:border-[#5C4326]">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  <span>Proje geliştirme</span>
                                </span>
                              )}
                              <span
                                className={`text-xs font-medium ${
                                  item.tamamlandi
                                    ? 'line-through text-[#787774]'
                                    : 'text-[#37352F] dark:text-[#EDEDEC]'
                                }`}
                              >
                                {item.metin}
                              </span>
                              {linkedCompetency && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF]">
                                  {linkedCompetency.baslik}
                                </span>
                              )}
                            </div>
                            {item.not && (
                              <p className="text-[11px] text-[#787774]">
                                {item.not}
                              </p>
                            )}
                          </div>

                          {!item.tamamlandi && (
                            <div className="shrink-0">
                              {addedInToday ? (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#EDF3EC] dark:bg-[#233A2B] text-[#448361] dark:text-[#8FCBA5] text-[11px] font-semibold">
                                  <Check className="w-3 h-3" />
                                  <span>
                                    {justAddedIds[item.id] || 'Eklendi'}
                                  </span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAddToToday(currentWeek, item)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-semibold hover:opacity-85"
                                  title="Takvimdeki ilk boş saate bugün görevi olarak ekle"
                                >
                                  <CalendarPlus className="w-3 h-3" />
                                  <span>Bugün&apos;e ekle</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>

              {isEditing && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAddItem(currentWeek.hafta)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Madde Ekle</span>
                  </button>

                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] text-xs text-[#787774] hover:text-[#D44C47]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Varsayılana sıfırla</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[#D44C47] font-medium">
                        Emin misiniz?
                      </span>
                      <button
                        type="button"
                        onClick={handleResetDefault}
                        className="px-2 py-1 rounded bg-[#D44C47] text-white font-semibold"
                      >
                        Evet, sıfırla
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="px-2 py-1 rounded border border-[#E9E9E7] dark:border-[#3D3D3B]"
                      >
                        İptal
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Doğal Dil Program Güncelleme (Gemini + Önce/Sonra Onay) */}
          <div className="p-3 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC]">
              <Wand2 className="w-3.5 h-3.5 text-[#8E24AA] dark:text-[#CE93D8]" />
              <span>Programımı güncelle (doğal dil ile)</span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAskNlUpdate();
                  }
                }}
                placeholder='Örn: "8. haftayı sınav haftası yap" veya "her haftaya SQL ekle"'
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-[6px] bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
              />
              <button
                type="button"
                disabled={nlBusy || !nlPrompt.trim()}
                onClick={handleAskNlUpdate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#2383E2] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-45 shrink-0"
              >
                {nlBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Öneri Oluştur</span>
              </button>
            </div>

            {nlFeedback && (
              <p className="text-xs text-[#787774]">{nlFeedback}</p>
            )}

            {pendingProposal && (
              <div className="p-3 rounded-[8px] bg-[#FBFBFA] dark:bg-[#1E1E1E] border border-[#2383E2]/40 space-y-2.5 text-xs">
                <div>
                  <div className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                    Önerilen Değişiklik Özeti
                  </div>
                  <p className="text-[#787774] mt-0.5">
                    {pendingProposal.ozet}
                  </p>
                </div>

                {pendingProposal.diffs.length === 0 ? (
                  <p className="text-[11px] text-[#787774]">
                    Yapısal fark algılanmadı.
                  </p>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {pendingProposal.diffs.map((d, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-1 text-[11px]"
                      >
                        <div className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                          {d.hafta > 0 ? `Hafta ${d.hafta}` : 'Program Tarihi'}
                        </div>
                        {d.once && (
                          <div className="text-[#D44C47] line-through">
                            Önce: {d.once}
                          </div>
                        )}
                        {d.sonra && (
                          <div className="text-[#448361] dark:text-[#8FCBA5] font-medium">
                            Sonra: {d.sonra}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingProposal(null)}
                    className="px-2.5 py-1 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#787774]"
                  >
                    İptal
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyProposal}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-[6px] bg-[#448361] text-white font-semibold hover:opacity-90"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Onayla ve Kaydet</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
