import React, { useState } from 'react';
import {
  AlertCircle,
  Bot,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  MapPin,
  Repeat,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { PinItem } from '../types/zihinex';
import {
  AiScheduleItem,
  callAiScheduleAssistant,
  convertAiItemToPin,
} from '../lib/aiAssistant';

interface AiScheduleAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDateStr: string;
  onAddPinToCalendar: (pin: PinItem) => Promise<void>;
  onApplySingleItemToForm?: (item: AiScheduleItem) => void;
}

const QUICK_PROMPT_SUGGESTIONS = [
  '3 ay boyunca her salı 10:00-12:00 A dersi',
  'Hafta içi her gün saat 09:00 İngilizce çalışması (1 ay)',
  'Her perşembe 18:30 pilates (2 ay)',
  'Pazartesi ve Çarşamba 14:00-15:30 Fizik dersi (1 dönem)',
  'Yarın saat 15:00 diş hekimi kontrolü',
  'Cuma günü 16:00 proje teslimi ve geri sayım aç',
];

export const AiScheduleAssistantModal: React.FC<AiScheduleAssistantModalProps> = ({
  isOpen,
  onClose,
  selectedDateStr,
  onAddPinToCalendar,
  onApplySingleItemToForm,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [responseMessage, setResponseMessage] = useState<string | null>(null);
  const [generatedItems, setGeneratedItems] = useState<AiScheduleItem[]>([]);
  const [addedItemIndices, setAddedItemIndices] = useState<Set<number>>(new Set());
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (textToSubmit?: string) => {
    const text = (textToSubmit || promptInput).trim();
    if (!text) return;

    setIsLoading(true);
    setStatusFeedback(null);
    setAddedItemIndices(new Set());

    try {
      const result = await callAiScheduleAssistant(text, selectedDateStr);
      setResponseMessage(result.mesaj);
      setGeneratedItems(result.items);
    } catch (err: any) {
      setStatusFeedback('Plan oluşturulurken bir sorun çıktı, lütfen tekrar deneyin.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddSingleItem = async (item: AiScheduleItem, index: number) => {
    const pin = convertAiItemToPin(item);
    await onAddPinToCalendar(pin);
    setAddedItemIndices((prev) => new Set([...prev, index]));
    setStatusFeedback(`"${item.baslik}" takvime eklendi!`);
    setTimeout(() => setStatusFeedback(null), 3000);
  };

  const handleAddAllItems = async () => {
    if (generatedItems.length === 0) return;
    setIsLoading(true);
    try {
      for (let i = 0; i < generatedItems.length; i++) {
        if (!addedItemIndices.has(i)) {
          const pin = convertAiItemToPin(generatedItems[i]);
          await onAddPinToCalendar(pin);
        }
      }
      setAddedItemIndices(new Set(generatedItems.map((_, i) => i)));
      setStatusFeedback(`Tüm program (${generatedItems.length} etkinlik) takvime eklendi!`);
      setTimeout(() => {
        setStatusFeedback(null);
      }, 4000);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-[#3C4043] dark:text-[#E8EAED]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DADCE0] dark:border-[#3C3C3E] bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-purple-50/50 dark:from-blue-950/20 dark:via-indigo-950/20 dark:to-purple-950/20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#202124] dark:text-white flex items-center gap-1.5">
                <span>AI Program Asistanı</span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                  Gemini 3.8
                </span>
              </h3>
              <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                Yazarak ders, toplantı veya periyodik programınızı otomatik oluşturun
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Quick Suggestions Chips */}
          <div>
            <label className="block text-[11px] font-semibold text-[#5F6368] dark:text-[#9AA0A6] uppercase tracking-wider mb-2">
              Örnek İstekler (Dokunun)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPT_SUGGESTIONS.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => {
                    setPromptInput(sug);
                    handleSubmit(sug);
                  }}
                  className="px-2.5 py-1 rounded-full text-xs bg-[#F1F3F4] dark:bg-[#2C2C2E] hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[#3C4043] dark:text-[#E8EAED] hover:text-[#1A73E8] dark:hover:text-[#8AB4F8] border border-transparent hover:border-[#1A73E8]/30 transition-all text-left"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>

          {/* Input Form */}
          <div className="relative">
            <textarea
              rows={3}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder='Örnek: "3 ay boyunca her salı 10:00-12:00 A dersi ekle" veya "Pzt ve Çarşamba 14:00 Fizik dersi, cuma 16:00 lab ekle"...'
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-sm text-[#202124] dark:text-white placeholder-[#80868B] focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none resize-none shadow-xs"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                Shift + Enter yeni satır, Enter gönderir
              </span>
              <button
                type="button"
                disabled={isLoading || !promptInput.trim()}
                onClick={() => handleSubmit()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition-all"
              >
                {isLoading ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Planlanıyor...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Programı Planla</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Feedback status */}
          {statusFeedback && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2 animate-in fade-in">
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 stroke-[2.5]" />
              <span>{statusFeedback}</span>
            </div>
          )}

          {/* AI Response Bubble */}
          {responseMessage && (
            <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 text-xs text-[#202124] dark:text-white flex items-start gap-2.5">
              <Bot className="w-4 h-4 text-[#1A73E8] dark:text-[#8AB4F8] shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <p className="font-semibold text-blue-900 dark:text-blue-300">
                  Asistan Yanıtı
                </p>
                <p className="leading-relaxed whitespace-pre-wrap">{responseMessage}</p>
              </div>
            </div>
          )}

          {/* Generated Event Items List */}
          {generatedItems.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#202124] dark:text-white">
                  Oluşturulan Etkinlikler ({generatedItems.length})
                </span>
                {generatedItems.length > 1 && (
                  <button
                    type="button"
                    onClick={handleAddAllItems}
                    disabled={isLoading || addedItemIndices.size === generatedItems.length}
                    className="text-xs text-[#1A73E8] dark:text-[#8AB4F8] font-bold hover:underline disabled:opacity-50"
                  >
                    {addedItemIndices.size === generatedItems.length
                      ? '✓ Tümü Eklendi'
                      : 'Hepsini Takvime Ekle'}
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {generatedItems.map((item, idx) => {
                  const isAdded = addedItemIndices.has(idx);
                  const isRec = Boolean(item.rrule);

                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-white dark:bg-[#202124] border border-[#DADCE0] dark:border-[#3C3C3E] hover:border-[#1A73E8] dark:hover:border-[#8AB4F8] transition-all shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-[#202124] dark:text-white truncate">
                            {item.baslik}
                          </span>
                          {isRec && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#5F6368] text-white text-[10px] font-semibold">
                              <Repeat className="w-3 h-3" />
                              <span>Periyodik · Gri Çip</span>
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[#E8EAED] dark:bg-[#343438] text-[10px] font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                            {item.tip === 'sinav' ? 'Sınav' : item.tip === 'gorev' ? 'Görev' : 'Ders / Toplantı'}
                          </span>
                          {item.oncelik && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              {item.oncelik}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-[#5F6368] dark:text-[#9AA0A6] flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {item.baslangic.slice(11, 16)}
                              {item.bitis ? ` - ${item.bitis.slice(11, 16)}` : ''}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{item.ozet || item.baslangic.slice(0, 10)}</span>
                          </span>
                          {item.konum_metni && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" />
                              <span className="truncate max-w-[120px]">{item.konum_metni}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        {onApplySingleItemToForm && (
                          <button
                            type="button"
                            onClick={() => {
                              onApplySingleItemToForm(item);
                              onClose();
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-[#DADCE0] dark:border-[#3C3C3E] text-xs font-medium text-[#3C4043] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] transition-colors"
                            title="Değerleri Form Alanına Aktar"
                          >
                            Forma Doldur
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isAdded}
                          onClick={() => handleAddSingleItem(item, idx)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-xs ${
                            isAdded
                              ? 'bg-emerald-600 text-white cursor-default'
                              : 'bg-[#1A73E8] dark:bg-[#8AB4F8] hover:bg-[#1557B0] dark:hover:bg-[#729ee6] text-white dark:text-[#131314]'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>Eklendi</span>
                            </>
                          ) : (
                            <>
                              <span>Takvime Ekle</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#DADCE0] dark:border-[#3C3C3E] bg-[#F8F9FA] dark:bg-[#181818] flex items-center justify-between">
          <span className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">
            Europe/Istanbul saat dilimiyle takvime kaydedilir.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
