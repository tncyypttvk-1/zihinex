import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ExternalLink,
  Maximize2,
  Minimize2,
  Plus,
  Timer,
  X,
} from 'lucide-react';
import { PinItem } from '../types/zihinex';
import { ComputedCountdown, getActiveCountdowns } from '../lib/countdown';
import { formatTurkishDateTime } from '../lib/formatters';

interface CountdownWindowProps {
  isOpen: boolean;
  pins: PinItem[];
  nowMs: number;
  onClose: () => void;
  onSelectPin: (pinId: string) => void;
  onCompletePin: (pinId: string) => void;
  onQuickCreateCountdownEvent: (
    baslik: string,
    tarihSaatIso: string
  ) => Promise<void>;
}

export const CountdownWindow: React.FC<CountdownWindowProps> = ({
  isOpen,
  pins,
  nowMs,
  onClose,
  onSelectPin,
  onCompletePin,
  onQuickCreateCountdownEvent,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickDateTime, setQuickDateTime] = useState('');
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);

  const activeCountdowns = useMemo(
    () => getActiveCountdowns(pins, nowMs),
    [pins, nowMs]
  );

  // Open in a separate Document Picture-in-Picture window when supported (Karar 6)
  const handleTogglePipWindow = async () => {
    if (pipContainer) {
      try {
        const pipWin = (window as any).documentPictureInPicture?.window;
        if (pipWin) pipWin.close();
      } catch {
        // ignore
      }
      setPipContainer(null);
      return;
    }

    const docPip = (window as any).documentPictureInPicture;
    if (docPip && typeof docPip.requestWindow === 'function') {
      try {
        const pipWindow: Window = await docPip.requestWindow({
          width: 380,
          height: 480,
        });

        // Copy stylesheets into the PiP window so Tailwind classes render identically
        Array.from(document.styleSheets).forEach((styleSheet) => {
          try {
            const cssRules = Array.from(styleSheet.cssRules)
              .map((rule) => rule.cssText)
              .join('');
            const style = pipWindow.document.createElement('style');
            style.textContent = cssRules;
            pipWindow.document.head.appendChild(style);
          } catch {
            if (styleSheet.href) {
              const link = pipWindow.document.createElement('link');
              link.rel = 'stylesheet';
              link.href = styleSheet.href;
              pipWindow.document.head.appendChild(link);
            }
          }
        });

        // Ana penceredeki temayı (dark sınıfı, data-zx-*, --zx-* değişkenleri) PiP'e yansıt ve senkron tut
        const syncThemeToPip = () => {
          const src = document.documentElement;
          const dst = pipWindow.document.documentElement;
          dst.className = src.className;
          ['data-zx-theme', 'data-zx-style', 'data-zx-font'].forEach((a) => {
            const v = src.getAttribute(a);
            if (v) dst.setAttribute(a, v);
            else dst.removeAttribute(a);
          });
          dst.setAttribute('style', src.getAttribute('style') || '');
        };
        syncThemeToPip();
        const themeObserver = new MutationObserver(syncThemeToPip);
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class', 'style', 'data-zx-theme', 'data-zx-style', 'data-zx-font'],
        });
        pipWindow.addEventListener('pagehide', () => themeObserver.disconnect());

        pipWindow.document.title = 'Zihinex — Canlı Geri Sayım';
        const mountNode = pipWindow.document.createElement('div');
        mountNode.className = 'h-full w-full bg-[#FBFBFA] text-[#37352F]';
        pipWindow.document.body.style.margin = '0';
        pipWindow.document.body.appendChild(mountNode);

        pipWindow.addEventListener('pagehide', () => {
          setPipContainer(null);
        });

        setPipContainer(mountNode);
      } catch {
        // If PiP is blocked by iframe permissions, keep floating panel active
      }
    }
  };

  if (!isOpen && !pipContainer) return null;

  const getUrgencyStyle = (item: ComputedCountdown) => {
    switch (item.state) {
      case 'gecikti':
      case 'kritik_1s':
        return {
          badgeBg: 'bg-[#FDEBEC] dark:bg-[#422325]',
          badgeText: 'text-[#D44C47] dark:text-[#F28B82]',
          barColor: 'bg-[#D44C47]',
          border: 'border-[#F8D3D5] dark:border-[#5C3133]',
        };
      case 'uyari_24s':
        return {
          badgeBg: 'bg-[#FAEBDD] dark:bg-[#42301B]',
          badgeText: 'text-[#D9730D] dark:text-[#F6AD55]',
          barColor: 'bg-[#D9730D]',
          border: 'border-[#F2D9C2] dark:border-[#5C4326]',
        };
      case 'devam_ediyor':
        return {
          badgeBg: 'bg-[#EDF3EC] dark:bg-[#223527]',
          badgeText: 'text-[#448361] dark:text-[#7CC39B]',
          barColor: 'bg-[#448361]',
          border: 'border-[#D8E8D6] dark:border-[#324D3A]',
        };
      case 'gecti':
        return {
          badgeBg: 'bg-[#F1F1EF] dark:bg-[#2C2C2B]',
          badgeText: 'text-[#787774]',
          barColor: 'bg-[#787774]',
          border: 'border-[#E9E9E7] dark:border-[#333332]',
        };
      default:
        return {
          badgeBg: 'bg-[#E7F3F8] dark:bg-[#1E3240]',
          badgeText: 'text-[#2383E2] dark:text-[#6EB5FF]',
          barColor: 'bg-[#2383E2]',
          border: 'border-[#E9E9E7] dark:border-[#2F2F2F]',
        };
    }
  };

  const renderPanelBody = (inPip: boolean) => (
    <div
      className={`flex flex-col bg-[#FBFBFA] dark:bg-[#202020] text-[#37352F] dark:text-[#EDEDEC] ${
        inPip
          ? 'w-full h-screen'
          : 'w-full md:w-[390px] max-h-[75vh] md:max-h-[540px] rounded-t-[12px] md:rounded-[6px] border border-[#E9E9E7] dark:border-[#2F2F2F] shadow-2xl'
      } overflow-hidden`}
    >
      {/* Window Title Bar */}
      <div className="px-4 py-3 bg-[#F7F7F5] dark:bg-[#262625] border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="w-4 h-4 text-[#2383E2]" />
          <span className="text-xs font-semibold tracking-tight">
            Canlı Geri Sayım Penceresi ({activeCountdowns.length})
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowQuickAdd(!showQuickAdd)}
            className="p-1 rounded hover:bg-[#E9E9E7] dark:hover:bg-[#333332] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
            title="Hızlı geri sayım olayı ekle"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          {!inPip &&
            typeof window !== 'undefined' &&
            'documentPictureInPicture' in window && (
              <button
                type="button"
                onClick={handleTogglePipWindow}
                className="p-1 rounded hover:bg-[#E9E9E7] dark:hover:bg-[#333332] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
                title="Bağımsız ayrı pencerede aç (Picture-in-Picture)"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}

          {!inPip && (
            <button
              type="button"
              onClick={() => setIsMinimized(!isMinimized)}
              className="p-1 rounded hover:bg-[#E9E9E7] dark:hover:bg-[#333332] text-[#787774] hover:text-[#37352F]"
              title={isMinimized ? 'Genişlet' : 'Küçült'}
            >
              {isMinimized ? (
                <Maximize2 className="w-3.5 h-3.5" />
              ) : (
                <Minimize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#E9E9E7] dark:hover:bg-[#333332] text-[#787774] hover:text-[#D44C47]"
            title="Pencereyi kapat"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Quick Inline Countdown Event Creator */}
          {showQuickAdd && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!quickTitle.trim() || !quickDateTime) return;
                await onQuickCreateCountdownEvent(
                  quickTitle.trim(),
                  `${quickDateTime}:00+03:00`
                );
                setQuickTitle('');
                setQuickDateTime('');
                setShowQuickAdd(false);
              }}
              className="p-3 bg-[#F7F7F5] dark:bg-[#191919] border-b border-[#E9E9E7] dark:border-[#2F2F2F] space-y-2"
            >
              <input
                type="text"
                required
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Olay adı (ör. Vize sınavı, Uçuş saati)"
                className="w-full px-2.5 py-1.5 text-xs rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B]"
              />
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  required
                  value={quickDateTime}
                  onChange={(e) => setQuickDateTime(e.target.value)}
                  className="flex-1 px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] tabular-nums"
                />
                <button
                  type="submit"
                  className="px-3 py-1 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] text-xs font-medium"
                >
                  Ekle
                </button>
              </div>
            </form>
          )}

          {/* Countdown List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {activeCountdowns.length === 0 ? (
              <div className="py-8 px-4 text-center space-y-2">
                <Timer className="w-6 h-6 text-[#787774] mx-auto opacity-60" />
                <p className="text-xs text-[#787774]">
                  Henüz geri sayımı açık bir olay bulunmuyor.
                </p>
                <button
                  type="button"
                  onClick={() => setShowQuickAdd(true)}
                  className="px-3 py-1.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#2C2C2B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC]"
                >
                  + İlk Geri Sayımı Ekle
                </button>
              </div>
            ) : (
              activeCountdowns.map((item) => {
                const st = getUrgencyStyle(item);
                const isFaded = item.state === 'gecti';

                return (
                  <div
                    key={item.pin.id}
                    onClick={() => onSelectPin(item.pin.id)}
                    className={`group p-3 rounded-[6px] bg-white dark:bg-[#262625] border ${st.border} cursor-pointer hover:shadow-xs transition-all space-y-2 ${
                      isFaded ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-base shrink-0">
                          {item.pin.emoji}
                        </span>
                        <span className="text-xs font-semibold truncate">
                          {item.pin.baslik}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCompletePin(item.pin.id);
                        }}
                        title="Tamamlandı olarak işaretle"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#EDF3EC] text-[#787774] hover:text-[#448361] transition-opacity shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Live Tabular Countdown Readout */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#787774] tabular-nums">
                        {formatTurkishDateTime(
                          item.pin.zaman.baslangic,
                          item.pin.zaman.tum_gun,
                          item.pin.zaman.bitis
                        )}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-[5px] text-xs font-mono font-semibold tabular-nums ${st.badgeBg} ${st.badgeText}`}
                      >
                        {item.formattedTimer}
                      </span>
                    </div>

                    {/* Progress Bar: (şimdi - başlangıç) / (hedef - başlangıç) */}
                    <div className="w-full h-1.5 rounded-full bg-[#F1F1EF] dark:bg-[#191919] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${st.barColor}`}
                        style={{
                          width: `${Math.round(item.progress * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );

  if (pipContainer) {
    return createPortal(renderPanelBody(true), pipContainer);
  }

  return (
    <div className="fixed bottom-14 md:bottom-5 right-0 md:right-5 z-30 w-full md:w-auto px-2 md:px-0">
      {renderPanelBody(false)}
    </div>
  );
};
