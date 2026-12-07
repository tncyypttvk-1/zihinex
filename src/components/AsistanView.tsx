import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Compass,
  Loader2,
  Map as MapIcon,
  MapPin,
  Plus,
  Repeat,
  Send,
  Sparkles,
  Timer,
} from 'lucide-react';
import { ActiveView, PinItem } from '../types/zihinex';
import {
  AiScheduleItem,
  callAiScheduleAssistant,
  convertAiItemToPin,
} from '../lib/aiAssistant';
import {
  DEFAULT_MENTOR_STATE,
  MentorState,
} from '../lib/mentor';
import { MentorPanel } from './MentorPanel';
import { ProgramPlannerPanel } from './ProgramPlannerPanel';
import { UserProgramCard } from './UserProgramCard';
import { WorkoutEditor } from './WorkoutEditor';
import {
  UserProgram,
  aktifFazBul,
  programHaftasi,
  varsayilanProgram,
} from '../lib/userProgram';
import { WorkoutProgram } from '../lib/workoutProgram';
import {
  YetkinlikDurumuState,
  varsayilanYetkinlikDurumu,
} from '../lib/yetkinlikler';
import {
  extractTimeHHmmInIstanbul,
  formatDateKeyTurkish,
  toIstanbulDateKey,
} from '../lib/recurrence';
import { getPinColorMeta, getPinTypeMeta } from '../lib/formatters';

interface AsistanViewProps {
  todayPins: PinItem[];
  allPins: PinItem[];
  nowMs: number;
  strictlyActiveCountdownCount: number;
  nearestCountdownText?: string | null;
  userProgram?: UserProgram | null;
  onUpdateUserProgram?: (next: UserProgram, undoLabel?: string) => Promise<void>;
  onToggleProgramItem?: (weekNo: number, itemId: string, nextDone: boolean) => Promise<void>;
  yetkinlikDurumu?: YetkinlikDurumuState | null;
  onUpdateYetkinlikDurumu?: (next: YetkinlikDurumuState) => Promise<void>;
  workoutProgram?: WorkoutProgram | null;
  onUpdateWorkoutProgram?: (next: WorkoutProgram) => Promise<void>;
  editFocusSignal?: { section: 'program' | 'workout'; ts: number } | null;
  onAddPins: (pins: PinItem[]) => Promise<void>;
  onUpdatePin?: (pin: PinItem) => Promise<void>;
  onSelectPin: (pinId: string, occurrenceDateKey?: string) => void;
  onNavigateView: (view: ActiveView) => void;
  onOpenPalette: () => void;
  onOpenNotebookScanner: () => void;
}

const QUICK_AI_EXAMPLES = [
  '3 ay boyunca her salı 10:00-12:00 A dersi',
  'Hafta içi her gün 09:00 İngilizce çalışması',
  'Yarın 15:00 Beşiktaş Meydanı Pelin ile toplantı',
  'Cuma 18:00 proje teslimi ve geri sayım aç',
];

export const AsistanView: React.FC<AsistanViewProps> = ({
  todayPins,
  allPins,
  nowMs,
  strictlyActiveCountdownCount,
  nearestCountdownText,
  userProgram,
  onUpdateUserProgram,
  onToggleProgramItem,
  yetkinlikDurumu,
  onUpdateYetkinlikDurumu,
  workoutProgram,
  onUpdateWorkoutProgram,
  editFocusSignal,
  onAddPins,
  onUpdatePin,
  onSelectPin,
  onNavigateView,
  onOpenPalette,
  onOpenNotebookScanner,
}) => {
  const todayKey = toIstanbulDateKey(nowMs);
  const todayLabel = formatDateKeyTurkish(todayKey);
  const programSectionRef = useRef<HTMLDivElement>(null);
  const workoutSectionRef = useRef<HTMLDivElement>(null);
  const [programEditTick, setProgramEditTick] = useState(0);

  useEffect(() => {
    if (!editFocusSignal) return;
    if (editFocusSignal.section === 'program') {
      setProgramEditTick(editFocusSignal.ts);
      requestAnimationFrame(() => {
        programSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else if (editFocusSignal.section === 'workout') {
      requestAnimationFrame(() => {
        workoutSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [editFocusSignal]);

  // Doğal Dil Program Asistanı State
  const [promptInput, setPromptInput] = useState('');
  const [isPlanning, setIsPlanning] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [aiItems, setAiItems] = useState<AiScheduleItem[]>([]);
  const [addedIndices, setAddedIndices] = useState<Set<number>>(new Set());
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);

  // Mentor State mirror (synced from MentorPanel)
  const [mentorState, setMentorState] = useState<MentorState>(DEFAULT_MENTOR_STATE);

  const effectiveProgram = userProgram || varsayilanProgram();
  const effectiveYetkinlik = yetkinlikDurumu || varsayilanYetkinlikDurumu();
  const week = programHaftasi(effectiveProgram, todayKey);
  const currentPhase = aktifFazBul(effectiveProgram, week);

  const pendingTodayPins = useMemo(
    () => todayPins.filter((p) => p.durum !== 'tamamlandi'),
    [todayPins]
  );

  const handlePlanPrompt = async (customText?: string) => {
    const query = (customText ?? promptInput).trim();
    if (!query) return;

    setIsPlanning(true);
    setQuickFeedback(null);
    setAddedIndices(new Set());
    try {
      const res = await callAiScheduleAssistant(query, todayKey);
      setAiMessage(res.mesaj);
      setAiItems(res.items);
    } catch {
      setQuickFeedback('Plan oluşturulurken bir hata oluştu, lütfen tekrar deneyin.');
    } finally {
      setIsPlanning(false);
    }
  };

  const handleAddSingleAiItem = async (item: AiScheduleItem, idx: number) => {
    const pin = convertAiItemToPin(item);
    await onAddPins([pin]);
    setAddedIndices((prev) => new Set([...prev, idx]));
    setQuickFeedback(`"${item.baslik}" eklendi.`);
    setTimeout(() => setQuickFeedback(null), 3000);
  };

  const handleAddAllAiItems = async () => {
    const remaining = aiItems.filter((_, idx) => !addedIndices.has(idx));
    if (remaining.length === 0) return;
    setIsPlanning(true);
    try {
      await onAddPins(remaining.map(convertAiItemToPin));
      setAddedIndices(new Set(aiItems.map((_, idx) => idx)));
      setQuickFeedback(`${remaining.length} etkinlik takvime ve Bugün'e eklendi.`);
      setTimeout(() => setQuickFeedback(null), 3500);
    } finally {
      setIsPlanning(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-white dark:bg-[#191919]">
      {/* Header */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] shrink-0">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#2383E2] to-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-[#37352F] dark:text-[#EDEDEC]">
                  Zihinex Asistan
                </h1>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF]">
                  Hafta {week}
                </span>
              </div>
              <p className="text-xs text-[#787774] truncate">
                {todayLabel}
                {currentPhase ? ` · ${currentPhase.baslik}` : ''}
              </p>
            </div>
          </div>

          {/* Quick Jump Actions */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onNavigateView('bugun')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]"
            >
              <CheckSquare className="w-3.5 h-3.5 text-[#2383E2]" />
              <span>Bugün</span>
              {pendingTodayPins.length > 0 && (
                <span className="text-[10px] font-mono px-1 rounded bg-[#EFEFED] dark:bg-[#333332]">
                  {pendingTodayPins.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigateView('takvim')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]"
            >
              <Calendar className="w-3.5 h-3.5 text-[#448361]" />
              <span>Takvim</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateView('harita')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]"
            >
              <MapIcon className="w-3.5 h-3.5 text-[#9F6B53]" />
              <span>Harita</span>
            </button>

            <button
              type="button"
              onClick={onOpenNotebookScanner}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]"
              title="El yazısı defter sayfasını tara"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#2383E2]" />
              <span>Defter Tara</span>
            </button>

            <button
              type="button"
              onClick={onOpenPalette}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] text-xs font-medium hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Hızlı Ekle</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Scrollable Assistant Workspace */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 pb-24 md:pb-20">
        <div className="max-w-5xl mx-auto space-y-5">
          {/* Status Strip */}
          {(strictlyActiveCountdownCount > 0 || nearestCountdownText) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-[8px] bg-[#FBF3DB]/70 dark:bg-[#332A14]/50 border border-[#EED9A4] dark:border-[#534218] text-xs">
              <div className="flex items-center gap-2 text-[#9F7A00] dark:text-[#F6AD55] font-medium">
                <Timer className="w-4 h-4 shrink-0" />
                <span>
                  {nearestCountdownText
                    ? `En yakın geri sayım: ${nearestCountdownText}`
                    : `${strictlyActiveCountdownCount} aktif geri sayım`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateView('yaklasanlar')}
                className="font-semibold text-[#9F7A00] dark:text-[#F6AD55] hover:underline"
              >
                Yaklaşanları Gör →
              </button>
            </div>
          )}

          {/* 1. Ana Plan → Gün Gün Program & Anlık Revizyon Motoru */}
          <ProgramPlannerPanel
            allPins={allPins}
            nowMs={nowMs}
            userProgram={effectiveProgram}
            workoutProgram={workoutProgram}
            onAddPins={onAddPins}
            onUpdatePin={onUpdatePin}
          />

          {/* 1B. Programım (AI Eng. Müfredat Düzenleyici + Yetkinlik Haritası) */}
          {onUpdateUserProgram && (
            <div id="asistan-programim-karti" ref={programSectionRef}>
              <UserProgramCard
                userProgram={effectiveProgram}
                yetkinlikDurumu={effectiveYetkinlik}
                allPins={allPins}
                workoutProgram={workoutProgram}
                mentorState={mentorState}
                nowMs={nowMs}
                todayKey={todayKey}
                forceEditSignal={programEditTick}
                onUpdateUserProgram={onUpdateUserProgram}
                onUpdateYetkinlikDurumu={
                  onUpdateYetkinlikDurumu || (async () => {})
                }
                onAddPins={onAddPins}
                onToggleProgramItem={onToggleProgramItem}
              />
            </div>
          )}

          {/* 1C. Antrenman Programım (Push / Pull / Legs / Upper Düzenleyici) */}
          {workoutProgram && onUpdateWorkoutProgram && (
            <div ref={workoutSectionRef}>
              <WorkoutEditor
                workoutProgram={workoutProgram}
                onUpdateWorkoutProgram={onUpdateWorkoutProgram}
              />
            </div>
          )}

          {/* 2. Yazarak Hızlı Tekil / Periyodik Görev Ayarla */}
          <section className="rounded-[10px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#2383E2]" />
                <h2 className="text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                  Yazarak Program veya Görev Oluştur
                </h2>
              </div>
              <span className="text-[11px] text-[#787774]">
                Periyodik dersler, toplantılar, konum ve sayaç otomatik ayarlanır
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handlePlanPrompt();
                  }
                }}
                placeholder='Örn: "3 ay boyunca her salı 10:00-12:00 A dersi" veya "Yarın 14:30 Kadıköy toplantı"'
                className="flex-1 min-w-0 px-3 py-2 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs sm:text-sm text-[#37352F] dark:text-[#EDEDEC] placeholder-[#9B9A97] focus:outline-none focus:border-[#2383E2]"
              />
              <button
                type="button"
                disabled={isPlanning || !promptInput.trim()}
                onClick={() => handlePlanPrompt()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-[#2383E2] hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold shrink-0 transition-opacity"
              >
                {isPlanning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Planla</span>
              </button>
            </div>

            {/* Quick Suggestion Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_AI_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setPromptInput(ex);
                    handlePlanPrompt(ex);
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#787774] hover:text-[#2383E2] hover:border-[#2383E2]/40 transition-colors"
                >
                  {ex}
                </button>
              ))}
            </div>

            {quickFeedback && (
              <div className="text-xs text-[#448361] font-medium flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                <span>{quickFeedback}</span>
              </div>
            )}

            {/* Generated Preview */}
            {aiMessage && (
              <div className="space-y-2.5 pt-1">
                <div className="p-3 rounded-[8px] bg-[#E7F3F8]/60 dark:bg-[#1E3240]/60 border border-[#D3E7F2] dark:border-[#2C485C] text-xs text-[#37352F] dark:text-[#EDEDEC]">
                  {aiMessage}
                </div>

                {aiItems.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                        Önerilen Kayıtlar ({aiItems.length})
                      </span>
                      {aiItems.length > 1 && (
                        <button
                          type="button"
                          onClick={handleAddAllAiItems}
                          disabled={isPlanning || addedIndices.size === aiItems.length}
                          className="text-xs font-semibold text-[#2383E2] hover:underline disabled:opacity-50"
                        >
                          {addedIndices.size === aiItems.length
                            ? '✓ Tümü Eklendi'
                            : 'Hepsini Ekle'}
                        </button>
                      )}
                    </div>

                    {aiItems.map((it, idx) => {
                      const isAdded = addedIndices.has(idx);
                      return (
                        <div
                          key={`${it.baslik}-${idx}`}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332]"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                                {it.baslik}
                              </span>
                              {it.rrule && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#5F6368] text-white text-[10px]">
                                  <Repeat className="w-2.5 h-2.5" />
                                  <span>Periyodik · Gri</span>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2.5 text-[11px] text-[#787774] flex-wrap">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {it.baslangic.slice(11, 16)}
                                  {it.bitis ? `-${it.bitis.slice(11, 16)}` : ''}
                                </span>
                              </span>
                              <span>{it.ozet || it.baslangic.slice(0, 10)}</span>
                              {it.konum_metni && (
                                <span className="inline-flex items-center gap-0.5">
                                  <MapPin className="w-3 h-3" />
                                  <span>{it.konum_metni}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isAdded}
                            onClick={() => handleAddSingleAiItem(it, idx)}
                            className={`shrink-0 px-2.5 py-1 rounded-[6px] text-xs font-medium transition-colors ${
                              isAdded
                                ? 'bg-[#EDF3EC] text-[#448361] dark:bg-[#233A2B] dark:text-[#8FCBA5]'
                                : 'bg-[#2383E2] text-white hover:opacity-90'
                            }`}
                          >
                            {isAdded ? '✓ Eklendi' : 'Takvime Ekle'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. Kişisel Mentor & Günlük Planlayıcı (Ana Mentor Paneli) */}
          {onUpdateUserProgram && (
            <MentorPanel
              todayPins={todayPins}
              allPins={allPins}
              nowMs={nowMs}
              userProgram={effectiveProgram}
              workoutProgram={workoutProgram}
              onAddPins={onAddPins}
              onUpdateUserProgram={onUpdateUserProgram}
              defaultExpanded={true}
              onStateChange={setMentorState}
            />
          )}

          {/* 3. Alt Bilgi Grid: Bugünkü Program & 16 Haftalık Yol Haritası */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Bugünkü Program Özeti */}
            <section className="rounded-[10px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                  Bugünün Akışı ({pendingTodayPins.length} açık)
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateView('bugun')}
                  className="text-xs font-medium text-[#2383E2] hover:underline"
                >
                  Tümünü Gör →
                </button>
              </div>

              {todayPins.length === 0 ? (
                <p className="text-xs text-[#787774] py-2">
                  Bugün için kayıt yok. Yukarıdan mentor planı oluşturabilir veya yazarak etkinlik ekleyebilirsiniz.
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                  {todayPins.slice(0, 8).map((pin) => {
                    const typeMeta = getPinTypeMeta(pin.tip);
                    const colorMeta = getPinColorMeta(pin);
                    const isDone = pin.durum === 'tamamlandi';
                    const timeStr =
                      !pin.zaman.tum_gun && pin.zaman.baslangic
                        ? extractTimeHHmmInIstanbul(pin.zaman.baslangic)
                        : 'Tüm gün';

                    return (
                      <li key={pin.id}>
                        <button
                          type="button"
                          onClick={() => onSelectPin(pin.id, pin._tekrar_tarihi || todayKey)}
                          className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] hover:border-[#2383E2]/50 transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${colorMeta.dotClass}`}
                            />
                            <span className="text-xs shrink-0">{pin.emoji || typeMeta.defaultEmoji}</span>
                            <span
                              className={`text-xs font-medium truncate ${
                                isDone
                                  ? 'line-through text-[#787774]'
                                  : 'text-[#37352F] dark:text-[#EDEDEC]'
                              }`}
                            >
                              {pin.baslik}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-[#787774] shrink-0">
                            {timeStr}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Program Fazları Özeti (Tek kaynak: userProgram) */}
            <section className="rounded-[10px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-[#2383E2]" />
                  <h3 className="text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                    Program Fazları (Hafta {week})
                  </h3>
                </div>
                <span className="text-[11px] text-[#787774]">
                  {effectiveProgram.haftalar.length} hafta · {mentorState.gunluk_dakika} dk/gün
                </span>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                {effectiveProgram.fazlar.map((f, idx) => {
                  const isCurrent = week >= f.baslangic_hafta && week <= f.bitis_hafta;
                  const phaseWeeks = effectiveProgram.haftalar.filter(
                    (h) => h.hafta >= f.baslangic_hafta && h.hafta <= f.bitis_hafta
                  );
                  return (
                    <div
                      key={`${f.baslik}-${idx}`}
                      className={`p-2.5 rounded-[8px] border text-xs ${
                        isCurrent
                          ? 'bg-[#E7F3F8]/60 dark:bg-[#1E3240]/50 border-[#2383E2]/40'
                          : 'bg-white dark:bg-[#262625] border-[#E9E9E7] dark:border-[#333332]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                          Hf {f.baslangic_hafta}-{f.bitis_hafta}: {f.baslik}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#2383E2] text-white shrink-0">
                            Mevcut
                          </span>
                        )}
                      </div>
                      {phaseWeeks.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-[11px] text-[#787774] list-disc list-inside">
                          {phaseWeeks.map((pw) => (
                            <li key={pw.id} className={pw.hafta === week ? 'text-[#2383E2] dark:text-[#6EB5FF] font-medium' : ''}>
                              Hafta {pw.hafta}: {pw.baslik}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
