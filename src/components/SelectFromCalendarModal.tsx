import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, Clock, Search, Timer, X } from 'lucide-react';
import { PinItem, PinType } from '../types/zihinex';
import {
  CountdownReminderPreset,
  getCountdown,
  getIstanbulCalendarDayDiff,
  getIstanbulDateString,
  isPinCountdownEnabled,
} from '../lib/countdown';
import {
  formatTurkishDateTime,
  getPinTypeMeta,
  getVisiblePinTags,
  isGoogleSourcePin,
  toAsciiTagKey,
} from '../lib/formatters';
import {
  formatRRuleTurkishSummary,
  getPinRRule,
  isRecurringPin,
  resolveRecurringCountdownOccurrence,
} from '../lib/recurrence';

interface SelectFromCalendarModalProps {
  isOpen: boolean;
  pins: PinItem[];
  nowMs: number;
  onClose: () => void;
  onApplyCountdowns: (
    selectedPinIds: string[],
    preset: CountdownReminderPreset
  ) => Promise<void>;
}

interface CandidateRow {
  pin: PinItem;
  startIso: string;
  endIso: string;
  isRecurring: boolean;
  recurringSummaryText: string | null;
  alreadyEnabled: boolean;
  countdown: ReturnType<typeof getCountdown>;
  group: 'bu_hafta' | 'bu_ay' | 'daha_sonra';
}

const SHORT_MONTHS_TR = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

function formatShortOccurrenceDate(iso: string, tumGun: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const day = parts.find((p) => p.type === 'day')?.value || '';
  const monthIdx =
    parseInt(parts.find((p) => p.type === 'month')?.value || '1', 10) - 1;
  const hour = parts.find((p) => p.type === 'hour')?.value || '00';
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  const monthShort = SHORT_MONTHS_TR[monthIdx] || '';

  if (tumGun) {
    return `${day} ${monthShort}`;
  }
  return `${day} ${monthShort} ${hour}:${minute}`;
}

export const SelectFromCalendarModal: React.FC<
  SelectFromCalendarModalProps
> = ({ isOpen, pins, nowMs, onClose, onApplyCountdowns }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<
    'all' | PinType
  >('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(
    null
  );
  const [showPastRecords, setShowPastRecords] = useState(false);
  const [checkedPinIds, setCheckedPinIds] = useState<Set<string>>(new Set());
  const [initialEnabledIds, setInitialEnabledIds] = useState<Set<string>>(
    new Set()
  );
  const [preset, setPreset] = useState<CountdownReminderPreset>('varsayilan');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize checked state from records that already have an active countdown
  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setSelectedTypeFilter('all');
    setSelectedTagFilter(null);
    setShowPastRecords(false);

    const enabledSet = new Set<string>();
    for (const p of pins) {
      const masterId = p._orijinal_pin_id || p.id;
      if (
        p.durum !== 'tamamlandi' &&
        p.durum !== 'arsiv' &&
        p.zaman.baslangic &&
        isPinCountdownEnabled(p)
      ) {
        enabledSet.add(masterId);
      }
    }
    setInitialEnabledIds(enabledSet);
    setCheckedPinIds(new Set(enabledSet));
    setPreset('varsayilan');
  }, [isOpen, pins]);

  // Build deduplicated future candidate rows (single row per recurring series)
  const allCandidates = useMemo<CandidateRow[]>(() => {
    const seenMasterIds = new Set<string>();
    const rows: CandidateRow[] = [];
    const nowDateStr = getIstanbulDateString(nowMs);
    const nowYearMonth = nowDateStr.slice(0, 7);

    for (const rawPin of pins) {
      const masterId = rawPin._orijinal_pin_id || rawPin.id;
      if (seenMasterIds.has(masterId)) continue;
      if (rawPin.durum === 'tamamlandi' || rawPin.durum === 'arsiv') continue;
      if (!rawPin.zaman.baslangic) continue;

      seenMasterIds.add(masterId);

      const recurring = isRecurringPin(rawPin);
      let startIso = rawPin.zaman.baslangic;
      let endIso = rawPin.zaman.bitis || rawPin.zaman.baslangic;
      let recurringSummaryText: string | null = null;

      if (recurring) {
        const resolved = resolveRecurringCountdownOccurrence(rawPin, nowMs);
        if (!resolved) continue;
        startIso = resolved.startIso;
        endIso = resolved.endIso;
        const rruleSummary = formatRRuleTurkishSummary(
          getPinRRule(rawPin),
          rawPin.zaman.baslangic
        );
        const nextShort = formatShortOccurrenceDate(
          startIso,
          rawPin.zaman.tum_gun
        );
        recurringSummaryText = `↻ ${rruleSummary} · Sonraki: ${nextShort}`;
      }

      const cd = getCountdown(
        nowMs,
        startIso,
        endIso,
        Boolean(rawPin.zaman.tum_gun)
      );
      if (!showPastRecords && cd.state === 'past') {
        continue;
      }

      const dayDiff = getIstanbulCalendarDayDiff(nowMs, startIso);

      let group: 'bu_hafta' | 'bu_ay' | 'daha_sonra' = 'daha_sonra';
      if (cd.state === 'ongoing' || dayDiff <= 7) {
        group = 'bu_hafta';
      } else if (dayDiff <= 30) {
        group = 'bu_ay';
      }

      rows.push({
        pin: rawPin,
        startIso,
        endIso,
        isRecurring: recurring,
        recurringSummaryText,
        alreadyEnabled: isPinCountdownEnabled(rawPin),
        countdown: cd,
        group,
      });
    }

    return rows.sort(
      (a, b) =>
        new Date(a.startIso).getTime() - new Date(b.startIso).getTime()
    );
  }, [pins, nowMs, showPastRecords]);

  // Collect available tags from candidate rows for quick filter pills
  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of allCandidates) {
      for (const t of getVisiblePinTags(row.pin)) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    // Ensure 'okul/vize' is surfaced if any exam or school tag exists
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [allCandidates]);

  // Filter rows by search query, type, and tag
  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return allCandidates.filter((row) => {
      if (selectedTypeFilter !== 'all' && row.pin.tip !== selectedTypeFilter) {
        return false;
      }
      if (selectedTagFilter) {
        const targetKey = toAsciiTagKey(selectedTagFilter);
        const tags = getVisiblePinTags(row.pin);
        const matches = tags.some((t) => {
          const tk = toAsciiTagKey(t);
          return tk === targetKey || tk.startsWith(`${targetKey}/`);
        });
        if (!matches) return false;
      }
      if (q) {
        const haystack = [
          row.pin.baslik,
          row.pin.konum.metin,
          row.pin.salon_amfi || '',
          ...getVisiblePinTags(row.pin),
        ]
          .join(' ')
          .toLocaleLowerCase('tr-TR');
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allCandidates, searchQuery, selectedTypeFilter, selectedTagFilter]);

  const groupedCandidates = useMemo(() => {
    const buHafta: CandidateRow[] = [];
    const buAy: CandidateRow[] = [];
    const dahaSonra: CandidateRow[] = [];

    for (const row of filteredCandidates) {
      if (row.group === 'bu_hafta') buHafta.push(row);
      else if (row.group === 'bu_ay') buAy.push(row);
      else dahaSonra.push(row);
    }

    return [
      { id: 'bu_hafta', title: '7 gün içinde', items: buHafta },
      { id: 'bu_ay', title: '30 gün içinde', items: buAy },
      { id: 'daha_sonra', title: 'Daha sonra', items: dahaSonra },
    ].filter((g) => g.items.length > 0);
  }, [filteredCandidates]);

  const handleToggleRow = (row: CandidateRow) => {
    const id = row.pin._orijinal_pin_id || row.pin.id;
    setCheckedPinIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        // Requirement #2: Sınav türündeki kayıtlar için otomatik olarak "Sınav" ön ayarı seçili gelsin
        if (row.pin.tip === 'sinav') {
          setPreset('sinav');
        }
      }
      return next;
    });
  };

  // Count how many records will receive a countdown (newly checked or total checked)
  const newlySelectedIds = useMemo(() => {
    return Array.from(checkedPinIds).filter(
      (id) => !initialEnabledIds.has(id)
    );
  }, [checkedPinIds, initialEnabledIds]);

  const actionableSelectedIds = useMemo(() => {
    return newlySelectedIds.length > 0
      ? newlySelectedIds
      : Array.from(checkedPinIds);
  }, [newlySelectedIds, checkedPinIds]);

  const buttonCount =
    newlySelectedIds.length > 0
      ? newlySelectedIds.length
      : checkedPinIds.size;

  const handleConfirm = async () => {
    if (actionableSelectedIds.length === 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      // Requirement #3: Bildirim izni gerekiyorsa bu butona basıldığı anda istensin
      if (
        preset !== 'yok' &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        try {
          await Notification.requestPermission();
        } catch {
          // ignore permission prompt error
        }
      }

      await onApplyCountdowns(actionableSelectedIds, preset);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-[8px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-base">⏳</span>
            <div>
              <h2 className="text-sm font-bold text-[#37352F] dark:text-[#EDEDEC]">
                Takvimden Sayaç Seç
              </h2>
              <p className="text-[11px] text-[#787774]">
                Gelecekteki Zihinex ve Google Calendar kayıtlarından geri sayım
                açmak istediklerinizi seçin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[6px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Type/Tag Filters */}
        <div className="px-5 py-3 border-b border-[#E9E9E7] dark:border-[#2F2F2F] space-y-2.5 bg-[#F7F7F5]/60 dark:bg-[#191919]/50 shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#787774] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Başlık, ders adı, konum veya #etiket ara..."
                className="w-full pl-8 pr-7 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#787774]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#787774] cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={showPastRecords}
                onChange={(e) => setShowPastRecords(e.target.checked)}
                className="rounded border-[#E9E9E7] text-[#2383E2]"
              />
              <span>Geçmişi göster</span>
            </label>
          </div>

          {/* Type & Tag Filter Chips */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'sinav', label: '🎓 Sınav' },
                { id: 'gorev', label: '☑️ Görev' },
                { id: 'toplanti', label: '📅 Toplantı' },
                { id: 'etkinlik', label: '🗓️ Etkinlik' },
              ] as const
            ).map((t) => {
              const active = selectedTypeFilter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTypeFilter(t.id);
                    if (t.id === 'sinav') {
                      setPreset('sinav');
                    }
                  }}
                  className={`px-2.5 py-1 rounded-[5px] text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] border-[#37352F] dark:border-[#EDEDEC]'
                      : 'bg-white dark:bg-[#262625] text-[#787774] border-[#E9E9E7] dark:border-[#333332] hover:text-[#37352F]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}

            {availableTags.map((tag) => {
              const active =
                selectedTagFilter !== null &&
                toAsciiTagKey(selectedTagFilter) === toAsciiTagKey(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTagFilter(active ? null : tag)}
                  className={`px-2 py-1 rounded-[5px] text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] border-[#2383E2]'
                      : 'bg-white dark:bg-[#262625] text-[#787774] border-[#E9E9E7] dark:border-[#333332] hover:text-[#37352F]'
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grouped List ("Bu hafta", "Bu ay", "Daha sonra") */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-4">
          {groupedCandidates.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <Calendar className="w-6 h-6 text-[#787774] mx-auto opacity-60" />
              <p className="text-xs font-medium text-[#37352F] dark:text-[#EDEDEC]">
                Eşleşen gelecek kayıt bulunamadı.
              </p>
              <p className="text-[11px] text-[#787774]">
                Farklı bir filtre deneyebilir veya Takvim sekmesinden yeni olay
                ekleyebilirsiniz.
              </p>
            </div>
          ) : (
            groupedCandidates.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#787774]">
                    {group.title} ({group.items.length})
                  </span>
                </div>

                <div className="space-y-1">
                  {group.items.map((row) => {
                    const id = row.pin._orijinal_pin_id || row.pin.id;
                    const isChecked = checkedPinIds.has(id);
                    const typeMeta = getPinTypeMeta(row.pin.tip);
                    const tags = getVisiblePinTags(row.pin);
                    const isGoogle = isGoogleSourcePin(row.pin);
                    const cd = row.countdown;

                    const badgeToneClass =
                      cd.tone === 'critical'
                        ? 'bg-[#FDEBEC] dark:bg-[#422325] text-[#D44C47] dark:text-[#F28B82] border-[#F5C6CB] dark:border-[#6B2D30]'
                        : cd.tone === 'warning'
                        ? 'bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] border-[#F3D5B5] dark:border-[#5C4326]'
                        : cd.tone === 'past'
                        ? 'bg-[#F1F1EF] dark:bg-[#262625] text-[#787774] border-[#E9E9E7] dark:border-[#333332]'
                        : 'bg-[#F7F7F5] dark:bg-[#262625] text-[#37352F] dark:text-[#EDEDEC] border-[#E9E9E7] dark:border-[#333332]';

                    return (
                      <div
                        key={id}
                        onClick={() => handleToggleRow(row)}
                        className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-[6px] border cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[#E7F3F8]/50 dark:bg-[#1E3240]/40 border-[#2383E2]'
                            : 'bg-white dark:bg-[#262625] border-[#E9E9E7] dark:border-[#333332] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleRow(row);
                            }}
                            className="mt-0.5 w-4 h-4 rounded border-[#E9E9E7] text-[#2383E2] cursor-pointer shrink-0"
                          />

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="text-sm shrink-0"
                                title={typeMeta.label}
                              >
                                {row.pin.emoji || typeMeta.defaultEmoji}
                              </span>
                              <span className="text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC] truncate">
                                {row.pin.baslik}
                              </span>

                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-medium ${typeMeta.bgLight} ${typeMeta.textLight}`}
                              >
                                {typeMeta.label}
                              </span>

                              {row.alreadyEnabled && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-[10px] font-semibold border border-[#F3D5B5] dark:border-[#5C4326]">
                                  <span>⏳</span>
                                  <span>Sayaç açık</span>
                                </span>
                              )}

                              {isGoogle && (
                                <span className="px-1.5 py-0.2 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[10px] font-semibold border border-[#D3E7F2] dark:border-[#2C485C]">
                                  Google Takvim
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#787774]">
                              {row.isRecurring && row.recurringSummaryText ? (
                                <span className="font-mono tabular-nums text-[#2383E2] dark:text-[#6EB5FF] font-medium">
                                  {row.recurringSummaryText}
                                </span>
                              ) : (
                                <span className="font-mono tabular-nums">
                                  {formatTurkishDateTime(
                                    row.startIso,
                                    row.pin.zaman.tum_gun,
                                    row.endIso
                                  )}
                                </span>
                              )}

                              {tags.length > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#787774]">
                                    {tags.map((t) => `#${t}`).join(' ')}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Remaining Time Badge via getCountdown */}
                        <span
                          className={`px-2 py-1 rounded-[5px] border text-xs font-mono tabular-nums font-bold shrink-0 ${badgeToneClass}`}
                        >
                          {cd.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer: Reminder Preset Selector + Confirm Button */}
        <div className="px-5 py-3.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#191919] space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-semibold text-[#37352F] dark:text-[#EDEDEC]">
              Hatırlatma ön ayarı:
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'varsayilan',
                    label: 'Varsayılan (1 gün önce + 1 saat önce)',
                  },
                  { id: 'sinav', label: 'Sınav (tüm basamaklar)' },
                  { id: 'yok', label: 'Hatırlatma yok' },
                ] as const
              ).map((opt) => {
                const active = preset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreset(opt.id)}
                    className={`px-2.5 py-1 rounded-[5px] text-[11px] font-medium border transition-colors ${
                      active
                        ? 'bg-[#2383E2] text-white border-[#2383E2]'
                        : 'bg-white dark:bg-[#262625] text-[#37352F] dark:text-[#EDEDEC] border-[#E9E9E7] dark:border-[#333332] hover:bg-[#EFEFED]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-[#787774]">
              Google Calendar etkinliklerinde sayaç yalnızca Zihinex&apos;te
              saklanır.
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-[6px] text-xs font-medium text-[#787774] hover:text-[#37352F]"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={buttonCount === 0 || isSubmitting}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity"
              >
                <span>⏳</span>
                <span>Seçilenlere sayaç ekle ({buttonCount})</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
