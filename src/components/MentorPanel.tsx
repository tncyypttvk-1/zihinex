import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, GraduationCap, Loader2, Plus, Check, RefreshCw, Volume2 } from 'lucide-react';
import { PinItem } from '../types/zihinex';
import { loadMentorState, saveMentorState } from '../lib/db';
import {
  DEFAULT_MENTOR_STATE,
  MentorCategory,
  MentorState,
  MentorTask,
  buildMentorPayload,
  getCurrentPhase,
  getMentorWeek,
  mentorTaskToPin,
  requestMentorDailyPlan,
  requestMentorRevision,
} from '../lib/mentor';
import { toIstanbulDateKey } from '../lib/recurrence';

interface MentorPanelProps {
  todayPins: PinItem[];
  allPins: PinItem[];
  nowMs: number;
  onAddPins: (pins: PinItem[]) => Promise<void>;
}

const KATEGORI_STIL: Record<MentorCategory, string> = {
  teknik: 'bg-[#E7F3F8] text-[#1F6C9F] dark:bg-[#1E3A4C] dark:text-[#8CC6EC]',
  proje: 'bg-[#F4EEEE] text-[#9F6B53] dark:bg-[#3A2C26] dark:text-[#D7A88E]',
  kariyer: 'bg-[#EDF3EC] text-[#448361] dark:bg-[#233A2B] dark:text-[#8FCBA5]',
  ingilizce: 'bg-[#FBF3DB] text-[#9F7A00] dark:bg-[#3D3417] dark:text-[#E8C766]',
};

const COLLAPSE_KEY = 'zihinex_mentor_kapali';

export const MentorPanel: React.FC<MentorPanelProps> = ({ todayPins, allPins, nowMs, onAddPins }) => {
  const [state, setState] = useState<MentorState | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [lifeNote, setLifeNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const today = toIstanbulDateKey(nowMs);

  useEffect(() => {
    loadMentorState<MentorState>(DEFAULT_MENTOR_STATE).then(setState).catch(() => setState(DEFAULT_MENTOR_STATE));
  }, []);

  const update = async (next: MentorState) => {
    setState(next);
    try {
      await saveMentorState(next);
    } catch (err) {
      console.error('Mentor durumu kaydedilemedi:', err);
    }
  };

  const toggleCollapsed = () => {
    setIsCollapsed((v) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1');
      } catch {
        /* yoksay */
      }
      return !v;
    });
  };

  const plan = state?.son_plan && state.son_plan.tarih === today ? state.son_plan : null;
  const added = new Set(state?.eklenen_gorevler[today] || []);
  const week = state ? getMentorWeek(state, today) : 1;
  const phase = state ? getCurrentPhase(state, today) : null;
  const notAdded = useMemo(() => (plan ? plan.gorevler.filter((g) => !added.has(g.baslik)) : []), [plan, state]);

  const handlePlan = async () => {
    if (!state) return;
    setIsLoading(true);
    setFeedback(null);
    try {
      const payload = buildMentorPayload(state, todayPins, allPins, nowMs);
      const next = await requestMentorDailyPlan(state, payload);
      await update({ ...state, son_plan: next });
    } finally {
      setIsLoading(false);
    }
  };

  const addTasks = async (tasks: MentorTask[]) => {
    if (!state || tasks.length === 0) return;
    await onAddPins(tasks.map((t) => mentorTaskToPin(t, today)));
    const prev = state.eklenen_gorevler[today] || [];
    // Son 14 günün kaydını tut
    const kept = Object.fromEntries(
      Object.entries(state.eklenen_gorevler).filter(([d]) => d >= toIstanbulDateKey(nowMs - 14 * 864e5))
    );
    await update({ ...state, eklenen_gorevler: { ...kept, [today]: [...prev, ...tasks.map((t) => t.baslik)] } });
    setFeedback(tasks.length === 1 ? `"${tasks[0].baslik}" Bugün'e eklendi.` : `${tasks.length} görev Bugün'e eklendi.`);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleLifeNote = async () => {
    const text = lifeNote.trim();
    if (!state || !text) return;
    setIsLoading(true);
    try {
      const r = await requestMentorRevision(state, text, today);
      await update({
        ...state,
        fazlar: r.fazlar || state.fazlar,
        hayat_notlari: [...state.hayat_notlari, { tarih: today, metin: text, ozet: r.ozet }].slice(-30),
      });
      setLifeNote('');
      setFeedback(r.ozet);
    } finally {
      setIsLoading(false);
    }
  };

  const speak = (text: string) => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.9;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      /* tarayıcı desteklemiyor */
    }
  };

  if (!state) return null;

  return (
    <section className="rounded-[8px] border border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#FBFBFA] dark:bg-[#202020] mb-3">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex items-center gap-2 min-w-0 text-left"
          aria-expanded={!isCollapsed}
        >
          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-[#787774]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#787774]" />}
          <GraduationCap className="w-4 h-4 text-[#2383E2] shrink-0" />
          <span className="text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]">Mentor</span>
          <span className="text-xs text-[#787774] truncate">
            Hafta {week}
            {phase ? ` · ${phase.baslik}` : ''}
          </span>
        </button>
        {!isCollapsed && (
          <button
            type="button"
            onClick={handlePlan}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#2383E2] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 shrink-0"
          >
            {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : plan ? <RefreshCw className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{plan ? 'Yeniden planla' : 'Bugünü planla'}</span>
          </button>
        )}
      </div>

      {!isCollapsed && (
        <div className="px-3 pb-3 space-y-3">
          {!plan ? (
            <p className="text-xs text-[#787774]">
              Mentor takvimindeki dolu saatlere, yol haritana ve dünkü görevlerine bakıp bugünün çalışma planını hazırlar; görevleri boş saatlere yerleştirir.
            </p>
          ) : (
            <>
              <div>
                <p className="text-sm font-medium text-[#37352F] dark:text-[#EDEDEC]">{plan.odak}</p>
                {plan.mesaj && <p className="text-xs text-[#787774] mt-0.5">{plan.mesaj}</p>}
              </div>

              <ul className="space-y-1">
                {plan.gorevler.map((g, i) => {
                  const isAdded = added.has(g.baslik);
                  return (
                    <li
                      key={`${g.baslik}-${i}`}
                      className="flex items-start gap-2 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] px-2.5 py-1.5"
                    >
                      <span className="text-xs font-mono text-[#787774] w-11 shrink-0 pt-0.5 tabular-nums">{g.saat || '—'}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-medium text-[#37352F] dark:text-[#EDEDEC]">{g.baslik}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${KATEGORI_STIL[g.kategori]}`}>{g.kategori}</span>
                          <span className="text-[10px] text-[#787774] whitespace-nowrap">{g.dakika} dk</span>
                        </div>
                        {g.aciklama && <p className="text-[11px] text-[#787774] mt-0.5">{g.aciklama}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => addTasks([g])}
                        disabled={isAdded}
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[11px] text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] disabled:opacity-60"
                        title={g.saat ? `${g.saat} için Bugün'e ekle` : "Saatsiz olarak Bugün'e ekle"}
                      >
                        {isAdded ? <Check className="w-3 h-3 text-[#448361]" /> : <Plus className="w-3 h-3" />}
                        {isAdded ? 'Eklendi' : 'Ekle'}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {notAdded.length > 0 && (
                <button
                  type="button"
                  onClick={() => addTasks(notAdded)}
                  className="text-xs font-medium text-[#2383E2] hover:underline"
                >
                  Tümünü Bugün'e ekle ({notAdded.length})
                </button>
              )}

              {(plan.speaking_konusu || plan.kelimeler.length > 0) && (
                <details className="rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] px-2.5 py-1.5">
                  <summary className="text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] cursor-pointer">
                    İngilizce: speaking konusu ve {plan.kelimeler.length} kelime
                  </summary>
                  {plan.speaking_konusu && (
                    <div className="flex items-start gap-2 mt-2">
                      <p className="text-xs text-[#37352F] dark:text-[#EDEDEC] flex-1">“{plan.speaking_konusu}”</p>
                      <button type="button" onClick={() => speak(plan.speaking_konusu)} title="Sesli oku" className="text-[#787774] hover:text-[#2383E2]">
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <ul className="mt-2 space-y-1">
                    {plan.kelimeler.map((k) => (
                      <li key={k.kelime} className="text-xs">
                        <button type="button" onClick={() => speak(`${k.kelime}. ${k.ornek}`)} className="font-semibold text-[#37352F] dark:text-[#EDEDEC] hover:text-[#2383E2]">
                          {k.kelime}
                        </button>
                        <span className="text-[#787774]"> — {k.anlam}. </span>
                        <span className="italic text-[#787774]">{k.ornek}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {plan.kaynak === 'yerel' && (
                <p className="text-[11px] text-[#9F7A00]">Gemini’ye ulaşılamadı, haftalık ritme göre yerel plan gösteriliyor.</p>
              )}
            </>
          )}

          <div className="flex gap-2 items-center">
            <input
              type="text"
              value={lifeNote}
              onChange={(e) => setLifeNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleLifeNote();
              }}
              placeholder="Hayatında bir değişiklik var mı? (ör. bu hafta vizelerim var)"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
            />
            <button
              type="button"
              onClick={handleLifeNote}
              disabled={isLoading || !lifeNote.trim()}
              className="px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] disabled:opacity-50 shrink-0"
            >
              Planı güncelle
            </button>
          </div>

          {feedback && <p className="text-xs text-[#448361]">{feedback}</p>}
        </div>
      )}
    </section>
  );
};
