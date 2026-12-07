import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  YETKINLIKLER,
  YetkinlikDurumu,
  YetkinlikDurumuState,
  konuIdOlustur,
  yetkinlikAlanIlerleme,
  yetkinlikGenelIlerleme,
} from '../lib/yetkinlikler';
import { yeniId } from '../lib/userProgram';

type YetkinlikFiltre = 'hepsi' | 'baslanmadi' | 'ogreniyorum' | 'tamam' | 'temel';

interface YetkinlikHaritasiTabProps {
  yetkinlikDurumu: YetkinlikDurumuState;
  onUpdateYetkinlikDurumu: (next: YetkinlikDurumuState) => Promise<void>;
}

const DURUM_ETIKET: Record<YetkinlikDurumu, string> = {
  0: 'Başlanmadı',
  1: 'Öğreniyorum',
  2: 'Tamam',
};

export const YetkinlikHaritasiTab: React.FC<YetkinlikHaritasiTabProps> = ({
  yetkinlikDurumu,
  onUpdateYetkinlikDurumu,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<YetkinlikFiltre>('hepsi');
  const [collapsedAreas, setCollapsedAreas] = useState<Record<string, boolean>>({});
  const [openNoteIds, setOpenNoteIds] = useState<Record<string, boolean>>({});
  const [newTopicDrafts, setNewTopicDrafts] = useState<Record<string, string>>({});

  const overall = useMemo(
    () => yetkinlikGenelIlerleme(yetkinlikDurumu),
    [yetkinlikDurumu]
  );

  const cycleTopicStatus = async (fullId: string) => {
    const cur = yetkinlikDurumu.durumlar[fullId] || 0;
    const nextVal = ((cur + 1) % 3) as YetkinlikDurumu;
    const nextDurumlar = { ...yetkinlikDurumu.durumlar };
    if (nextVal === 0) {
      delete nextDurumlar[fullId];
    } else {
      nextDurumlar[fullId] = nextVal;
    }
    await onUpdateYetkinlikDurumu({
      ...yetkinlikDurumu,
      durumlar: nextDurumlar,
    });
  };

  const updateTopicNote = async (fullId: string, text: string) => {
    const nextNotlar = { ...yetkinlikDurumu.notlar };
    if (!text.trim()) {
      delete nextNotlar[fullId];
    } else {
      nextNotlar[fullId] = text;
    }
    await onUpdateYetkinlikDurumu({
      ...yetkinlikDurumu,
      notlar: nextNotlar,
    });
  };

  const addCustomTopic = async (alanId: string) => {
    const title = (newTopicDrafts[alanId] || '').trim();
    if (!title) return;
    const prevList = yetkinlikDurumu.ozel[alanId] || [];
    const nextOzel = {
      ...yetkinlikDurumu.ozel,
      [alanId]: [...prevList, { id: yeniId('ozel'), t: title }],
    };
    setNewTopicDrafts((prev) => ({ ...prev, [alanId]: '' }));
    await onUpdateYetkinlikDurumu({
      ...yetkinlikDurumu,
      ozel: nextOzel,
    });
  };

  const deleteCustomTopic = async (alanId: string, ozelId: string) => {
    const fullId = konuIdOlustur(alanId, ozelId);
    const nextList = (yetkinlikDurumu.ozel[alanId] || []).filter(
      (o) => o.id !== ozelId
    );
    const nextOzel = { ...yetkinlikDurumu.ozel };
    if (nextList.length === 0) delete nextOzel[alanId];
    else nextOzel[alanId] = nextList;

    const nextDurumlar = { ...yetkinlikDurumu.durumlar };
    delete nextDurumlar[fullId];
    const nextNotlar = { ...yetkinlikDurumu.notlar };
    delete nextNotlar[fullId];

    await onUpdateYetkinlikDurumu({
      durumlar: nextDurumlar,
      notlar: nextNotlar,
      ozel: nextOzel,
    });
  };

  const q = search.trim().toLocaleLowerCase('tr-TR');

  const matchesFilterAndSearch = (
    fullId: string,
    title: string,
    desc: string,
    temel: boolean
  ) => {
    const d = yetkinlikDurumu.durumlar[fullId] || 0;
    if (filter === 'baslanmadi' && d !== 0) return false;
    if (filter === 'ogreniyorum' && d !== 1) return false;
    if (filter === 'tamam' && d !== 2) return false;
    if (filter === 'temel' && !temel) return false;
    if (!q) return true;
    const note = yetkinlikDurumu.notlar[fullId] || '';
    return (
      title.toLocaleLowerCase('tr-TR').includes(q) ||
      desc.toLocaleLowerCase('tr-TR').includes(q) ||
      note.toLocaleLowerCase('tr-TR').includes(q)
    );
  };

  return (
    <div className="space-y-3">
      {/* Overall Progress */}
      <div className="p-3 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
            Genel Yetkinlik İlerlemesi: %{overall.yuzde}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#787774]">
            <span>{overall.tamamSayisi} tamam</span>
            <span>{overall.ogreniyorumSayisi} öğreniyorum</span>
            <span>{overall.toplam} toplam konu</span>
          </div>
        </div>
        <div className="h-2 rounded-full bg-[#EFEFED] dark:bg-[#333332] overflow-hidden">
          <div
            className="h-full bg-[#2383E2] transition-all duration-300"
            style={{ width: `${overall.yuzde}%` }}
          />
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-[#787774] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Yetkinlik, araç veya not ara..."
            className="w-full pl-8 pr-7 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#787774]"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'hepsi', label: 'Hepsi' },
              { id: 'baslanmadi', label: 'Başlanmadı' },
              { id: 'ogreniyorum', label: 'Öğreniyorum' },
              { id: 'tamam', label: 'Tamam' },
              { id: 'temel', label: 'Sadece temel' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 rounded-[6px] text-[11px] font-medium border transition-colors ${
                filter === f.id
                  ? 'bg-[#2383E2] text-white border-[#2383E2]'
                  : 'bg-white dark:bg-[#262625] border-[#E9E9E7] dark:border-[#333332] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 11 Areas */}
      <div className="space-y-2.5">
        {YETKINLIKLER.map((alan) => {
          const areaStat = yetkinlikAlanIlerleme(alan, yetkinlikDurumu);
          const customTopics = yetkinlikDurumu.ozel[alan.id] || [];

          const visibleBuiltIn = alan.i.filter(([id, t, temel, desc]) =>
            matchesFilterAndSearch(
              konuIdOlustur(alan.id, id),
              t,
              desc,
              temel === 1
            )
          );
          const visibleCustom = customTopics.filter((o) =>
            matchesFilterAndSearch(konuIdOlustur(alan.id, o.id), o.t, '', false)
          );

          if ((q || filter !== 'hepsi') && visibleBuiltIn.length === 0 && visibleCustom.length === 0) {
            return null;
          }

          const isCollapsed = !!collapsedAreas[alan.id] && !q;

          return (
            <div
              key={alan.id}
              className="rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  setCollapsedAreas((prev) => ({
                    ...prev,
                    [alan.id]: !prev[alan.id],
                  }))
                }
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FBFBFA] dark:hover:bg-[#2A2A29]"
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4 text-[#787774] mt-0.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#787774] mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                      {alan.t}
                    </div>
                    <div className="text-[11px] text-[#787774] truncate">
                      {alan.w}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-16 h-1.5 rounded-full bg-[#EFEFED] dark:bg-[#333332] overflow-hidden">
                    <div
                      className="h-full bg-[#448361] transition-all"
                      style={{ width: `${areaStat.yuzde}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#787774] w-9 text-right">
                    %{areaStat.yuzde}
                  </span>
                </div>
              </button>

              {!isCollapsed && (
                <div className="px-3.5 pb-3 pt-1 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-1.5">
                  {visibleBuiltIn.map(([id, title, temel, desc]) => {
                    const fullId = konuIdOlustur(alan.id, id);
                    const status = yetkinlikDurumu.durumlar[fullId] || 0;
                    const note = yetkinlikDurumu.notlar[fullId] || '';
                    const isNoteOpen = !!openNoteIds[fullId] || !!note;

                    return (
                      <div
                        key={fullId}
                        className="p-2 rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] space-y-1.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => cycleTopicStatus(fullId)}
                            title={`Durum: ${DURUM_ETIKET[status]} (değiştirmek için dokun)`}
                            aria-label={`${title}: ${DURUM_ETIKET[status]}`}
                            className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                              status === 2
                                ? 'bg-[#448361] border-[#448361] text-white'
                                : status === 1
                                ? 'bg-[#FBF3DB] border-[#D9730D] text-[#D9730D] dark:bg-[#42301B] dark:border-[#F6AD55] dark:text-[#F6AD55]'
                                : 'border-[#D3D2CF] dark:border-[#4A4A48] bg-white dark:bg-[#262625]'
                            }`}
                          >
                            {status === 2 ? (
                              <Check className="w-3 h-3 stroke-[3]" />
                            ) : status === 1 ? (
                              <span className="w-2 h-2 rounded-full bg-current" />
                            ) : null}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-xs font-medium ${
                                  status === 2
                                    ? 'text-[#448361] dark:text-[#8FCBA5]'
                                    : 'text-[#37352F] dark:text-[#EDEDEC]'
                                }`}
                              >
                                {title}
                              </span>
                              {temel === 1 && (
                                <span className="px-1.5 py-0.2 rounded bg-[#FBF3DB] dark:bg-[#3D3417] text-[#9F7A00] dark:text-[#F6AD55] text-[10px] font-semibold border border-[#EED9A4] dark:border-[#5C491D]">
                                  Temel
                                </span>
                              )}
                              <span className="text-[10px] text-[#787774]">
                                · {DURUM_ETIKET[status]}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#787774] mt-0.5 leading-snug">
                              {desc}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenNoteIds((prev) => ({
                                ...prev,
                                [fullId]: !prev[fullId],
                              }))
                            }
                            title="Not ekle/düzenle"
                            className={`p-1 rounded hover:bg-[#EFEFED] dark:hover:bg-[#333332] shrink-0 ${
                              note ? 'text-[#2383E2]' : 'text-[#9B9A97]'
                            }`}
                          >
                            <StickyNote className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {isNoteOpen && (
                          <div className="pl-7">
                            <input
                              type="text"
                              value={note}
                              onChange={(e) =>
                                updateTopicNote(fullId, e.target.value)
                              }
                              placeholder="Bu konu için notun..."
                              className="w-full px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[11px] text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* User Custom Topics */}
                  {visibleCustom.map((o) => {
                    const fullId = konuIdOlustur(alan.id, o.id);
                    const status = yetkinlikDurumu.durumlar[fullId] || 0;
                    const note = yetkinlikDurumu.notlar[fullId] || '';
                    const isNoteOpen = !!openNoteIds[fullId] || !!note;

                    return (
                      <div
                        key={fullId}
                        className="p-2 rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-dashed border-[#D3D2CF] dark:border-[#3D3D3B] space-y-1.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => cycleTopicStatus(fullId)}
                            title={`Durum: ${DURUM_ETIKET[status]}`}
                            className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                              status === 2
                                ? 'bg-[#448361] border-[#448361] text-white'
                                : status === 1
                                ? 'bg-[#FBF3DB] border-[#D9730D] text-[#D9730D] dark:bg-[#42301B] dark:border-[#F6AD55] dark:text-[#F6AD55]'
                                : 'border-[#D3D2CF] dark:border-[#4A4A48] bg-white dark:bg-[#262625]'
                            }`}
                          >
                            {status === 2 ? (
                              <Check className="w-3 h-3 stroke-[3]" />
                            ) : status === 1 ? (
                              <span className="w-2 h-2 rounded-full bg-current" />
                            ) : null}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-medium text-[#37352F] dark:text-[#EDEDEC]">
                                {o.t}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF]">
                                Özel
                              </span>
                              <span className="text-[10px] text-[#787774]">
                                · {DURUM_ETIKET[status]}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenNoteIds((prev) => ({
                                  ...prev,
                                  [fullId]: !prev[fullId],
                                }))
                              }
                              title="Not ekle/düzenle"
                              className={`p-1 rounded hover:bg-[#EFEFED] dark:hover:bg-[#333332] ${
                                note ? 'text-[#2383E2]' : 'text-[#9B9A97]'
                              }`}
                            >
                              <StickyNote className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCustomTopic(alan.id, o.id)}
                              title="Özel konuyu sil"
                              className="p-1 rounded text-[#787774] hover:text-[#D44C47]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isNoteOpen && (
                          <div className="pl-7">
                            <input
                              type="text"
                              value={note}
                              onChange={(e) =>
                                updateTopicNote(fullId, e.target.value)
                              }
                              placeholder="Bu konu için notun..."
                              className="w-full px-2 py-1 rounded bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[11px] text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Add Custom Topic Row */}
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={newTopicDrafts[alan.id] || ''}
                      onChange={(e) =>
                        setNewTopicDrafts((prev) => ({
                          ...prev,
                          [alan.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomTopic(alan.id);
                        }
                      }}
                      placeholder={`${alan.t} alanına yeni konu ekle...`}
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#333332] text-[11px] text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
                    />
                    <button
                      type="button"
                      onClick={() => addCustomTopic(alan.id)}
                      disabled={!(newTopicDrafts[alan.id] || '').trim()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-semibold disabled:opacity-45"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Konu Ekle</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
