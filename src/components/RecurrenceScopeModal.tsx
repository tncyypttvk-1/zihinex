import React from 'react';
import { Repeat, Trash2, X } from 'lucide-react';
import { RecurrenceEditScope } from '../types/zihinex';
import { formatDateKeyTurkish } from '../lib/recurrence';

interface RecurrenceScopeModalProps {
  isOpen: boolean;
  actionType: 'duzenle' | 'sil';
  pinTitle: string;
  occurrenceDateKey: string;
  onSelectScope: (scope: RecurrenceEditScope) => void;
  onCancel: () => void;
}

export const RecurrenceScopeModal: React.FC<RecurrenceScopeModalProps> = ({
  isOpen,
  actionType,
  pinTitle,
  occurrenceDateKey,
  onSelectScope,
  onCancel,
}) => {
  if (!isOpen) return null;

  const isDelete = actionType === 'sil';
  const dateLabel = formatDateKeyTurkish(occurrenceDateKey, true, true);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          isDelete
            ? 'Tekrarlayan Kaydı Silme Seçenekleri'
            : 'Tekrarlayan Kaydı Düzenleme Seçenekleri'
        }
        className="w-full max-w-md rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] shadow-xl p-5 space-y-4 text-xs text-[#37352F] dark:text-[#EDEDEC]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {isDelete ? (
              <Trash2 className="w-4 h-4 text-[#D44C47] shrink-0" />
            ) : (
              <Repeat className="w-4 h-4 text-[#2383E2] shrink-0" />
            )}
            <h3 className="text-sm font-bold">
              {isDelete
                ? 'Tekrarlayan Kaydı Sil'
                : 'Tekrarlayan Kaydı Düzenle'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded text-[#787774] hover:text-[#37352F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[#787774] leading-relaxed">
          <strong className="text-[#37352F] dark:text-[#EDEDEC]">
            “{pinTitle}”
          </strong>{' '}
          tekrarlayan bir kayıttır ({dateLabel}). Bu işlemi hangi tekrarlara
          uygulamak istiyorsunuz?
        </p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onSelectScope('sadece_bu')}
            className="w-full text-left p-3 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] hover:border-[#2383E2] transition-colors space-y-0.5"
          >
            <div className="font-semibold text-xs text-[#37352F] dark:text-[#EDEDEC]">
              Sadece bu
            </div>
            <div className="text-[11px] text-[#787774]">
              {isDelete
                ? `Yalnızca ${dateLabel} tarihindeki tekrarı atlar; diğer tekrarlar korunur.`
                : `Yalnızca ${dateLabel} tarihindeki tekrarı istisna olarak günceller.`}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectScope('bu_ve_sonrakiler')}
            className="w-full text-left p-3 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] hover:border-[#2383E2] transition-colors space-y-0.5"
          >
            <div className="font-semibold text-xs text-[#37352F] dark:text-[#EDEDEC]">
              Bu ve sonrakiler
            </div>
            <div className="text-[11px] text-[#787774]">
              {isDelete
                ? `${dateLabel} öncesindeki geçmiş tekrarları korur, bu ve sonraki tekrarları sonlandırır.`
                : `Geçmiş tekrarları korur; ${dateLabel} ve sonrasını yeni ayarlarla sürdürür.`}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectScope('tumu')}
            className={`w-full text-left p-3 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] transition-colors space-y-0.5 ${
              isDelete
                ? 'hover:border-[#D44C47] hover:bg-[#FDEBEC]/30'
                : 'hover:border-[#2383E2]'
            }`}
          >
            <div
              className={`font-semibold text-xs ${
                isDelete
                  ? 'text-[#D44C47]'
                  : 'text-[#37352F] dark:text-[#EDEDEC]'
              }`}
            >
              Tümü
            </div>
            <div className="text-[11px] text-[#787774]">
              {isDelete
                ? 'Tekrarlayan kaydı ve tüm geçmiş/gelecek tekrarlarını tamamen siler.'
                : 'Değişikliği serideki tüm tekrarlara uygular.'}
            </div>
          </button>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-[6px] text-xs text-[#787774] hover:text-[#37352F]"
          >
            Vazgeç
          </button>
        </div>
      </div>
    </div>
  );
};
