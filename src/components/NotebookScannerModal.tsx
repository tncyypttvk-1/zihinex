import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  FileText,
  Inbox,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  NotebookScannedItem,
  PinItem,
  PinLocation,
  PinPhoto,
  PriorityLevel,
} from '../types/zihinex';
import { compressImageFileToPinPhoto } from '../lib/imageUtils';
import { matchFallbackIstanbulPlace } from '../lib/parser';

interface NotebookScannerModalProps {
  isOpen: boolean;
  initialPhoto?: PinPhoto | null;
  sourceInboxPin?: PinItem | null;
  onClose: () => void;
  onSavePins: (newPins: PinItem[], removePinId?: string) => Promise<void>;
}

interface EditableScannedRow extends NotebookScannedItem {
  id: string;
  selected: boolean;
}

const TURKISH_WEEKDAYS = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

export const NotebookScannerModal: React.FC<NotebookScannerModalProps> = ({
  isOpen,
  initialPhoto = null,
  sourceInboxPin = null,
  onClose,
  onSavePins,
}) => {
  const [photo, setPhoto] = useState<PinPhoto | null>(initialPhoto);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [rows, setRows] = useState<EditableScannedRow[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      const initP =
        initialPhoto ||
        (sourceInboxPin?.fotograflar && sourceInboxPin.fotograflar[0]) ||
        null;
      setPhoto(initP);
      setTranscript(sourceInboxPin?.taranan_metin || '');
      setRows([]);
      setHasScanned(false);
      setErrorMsg(null);
    }
  }, [isOpen, initialPhoto, sourceInboxPin]);

  if (!isOpen) return null;

  const handleSelectFile = async (file: File) => {
    setErrorMsg(null);
    setIsCompressing(true);
    try {
      const compressed = await compressImageFileToPinPhoto(file);
      setPhoto(compressed);
      setHasScanned(false);
      setRows([]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Fotoğraf işlenemedi.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleScanWithGemini = async () => {
    if (!photo) return;
    setErrorMsg(null);
    setIsScanning(true);

    try {
      const now = new Date();
      const gunAdi = TURKISH_WEEKDAYS[now.getDay()];
      const res = await fetch('/api/scan-notebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: photo.veri_url,
          simdi: now.toISOString(),
          gun_adi: gunAdi,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData?.error || `Defter tarama hatası (${res.status})`
        );
      }

      const data = await res.json();
      setTranscript(data.transcript || '');
      const scannedItems: NotebookScannedItem[] = Array.isArray(data.items)
        ? data.items
        : [];
      setRows(
        scannedItems.map((item, idx) => ({
          ...item,
          id: `scan-row-${idx}-${Date.now()}`,
          selected: true,
        }))
      );
      setHasScanned(true);
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Sayfa taranırken bir sorun oluştu. Tekrar deneyin.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const resolveLocationForRow = async (
    locText: string
  ): Promise<PinLocation> => {
    const trimmed = locText.trim();
    if (!trimmed) return { tur: 'yok', metin: '' };

    const local = matchFallbackIstanbulPlace(trimmed);
    if (local && local.matched && local.location) {
      return {
        tur: 'fiziksel',
        metin: local.displayName || trimmed,
        koordinat: local.location,
        place_id: local.placeId,
      };
    }

    try {
      const res = await fetch('/api/places-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.place?.matched && data.place?.location) {
          return {
            tur: 'fiziksel',
            metin: data.place.displayName || trimmed,
            koordinat: data.place.location,
            place_id: data.place.placeId,
          };
        }
      }
    } catch {
      // ignore
    }

    return {
      tur: 'fiziksel',
      metin: trimmed,
      bulunamadi: true,
    };
  };

  // Save to Gelen Kutusu as "İşlenmemiş sayfa"
  const handleSaveAsUnprocessedInboxPage = async () => {
    if (!photo) return;
    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const newPin: PinItem = {
        id: sourceInboxPin?.id || `pin-defter-inbox-${Date.now()}`,
        tip: 'gorev',
        emoji: '📓',
        baslik: 'İşlenmemiş defter sayfası',
        durum: 'gelen_kutusu',
        olusturma: nowIso,
        guncelleme: nowIso,
        tamamlanma: null,
        zaman: { baslangic: null, bitis: null, tum_gun: false },
        konum: { tur: 'yok', metin: '' },
        kisiler: [],
        etiketler: ['defter'],
        oncelik: 'P3',
        not: transcript || 'Gelen Kutusu üzerinde taranmayı bekleyen defter sayfası.',
        not_bloklari: [
          {
            id: `blk-${Date.now()}`,
            tip: 'paragraf',
            icerik:
              transcript ||
              'Gelen Kutusu üzerinde taranmayı bekleyen defter sayfası.',
          },
        ],
        geri_sayim: { goster: false, baslangic: null },
        hatirlatma_dk: null,
        tekrar: null,
        ham_metin: null,
        kaynak: 'defter',
        fotograflar: [photo],
        taranan_metin: transcript || null,
        islenmemis_sayfa: true,
      };
      await onSavePins([newPin]);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  // "Sadece not olarak kaydet" (Görev ayıklamadan fotoğraflı not)
  const handleSaveAsNoteOnly = async () => {
    if (!photo) return;
    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const noteText =
        transcript.trim() || 'El yazısı defter sayfası notu.';
      const newPin: PinItem = {
        id: sourceInboxPin?.id || `pin-defter-not-${Date.now()}`,
        tip: 'gorev',
        emoji: '📝',
        baslik:
          transcript.trim().split('\n')[0]?.slice(0, 60) ||
          'Fotoğraflı Defter Notu',
        durum: 'aktif',
        olusturma: nowIso,
        guncelleme: nowIso,
        tamamlanma: null,
        zaman: { baslangic: null, bitis: null, tum_gun: false },
        konum: { tur: 'yok', metin: '' },
        kisiler: [],
        etiketler: ['not', 'fotoğraf'],
        oncelik: 'P3',
        not: noteText,
        not_bloklari: noteText.split('\n').map((line, i) => ({
          id: `blk-not-${Date.now()}-${i}`,
          tip: 'paragraf',
          icerik: line,
        })),
        geri_sayim: { goster: false, baslangic: null },
        hatirlatma_dk: null,
        tekrar: null,
        ham_metin: null,
        kaynak: 'defter',
        fotograflar: [photo],
        taranan_metin: transcript.trim() || null,
        islenmemis_sayfa: false,
      };
      await onSavePins([newPin]);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  // "Seçilenleri ekle" (Her kayıt kaynak fotoğrafa bağlı kalır ve transcript aramaya dahil edilir)
  const handleSaveSelectedItems = async () => {
    if (!photo) return;
    const selectedRows = rows.filter((r) => r.selected && r.title.trim());
    if (selectedRows.length === 0) return;

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const createdPins: PinItem[] = [];

      for (let i = 0; i < selectedRows.length; i++) {
        const r = selectedRows[i];
        let baslangicIso: string | null = null;
        let tumGun = false;

        if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date.trim())) {
          if (r.time && /^\d{2}:\d{2}$/.test(r.time.trim())) {
            baslangicIso = `${r.date.trim()}T${r.time.trim()}:00+03:00`;
          } else {
            baslangicIso = `${r.date.trim()}T09:00:00+03:00`;
            tumGun = true;
          }
        }

        const konum = await resolveLocationForRow(r.location);
        const noteText = transcript
          ? `Defter Sayfası Metni:\n${transcript}`
          : '';

        createdPins.push({
          id: `pin-scan-${Date.now()}-${i}`,
          tip: 'gorev',
          emoji: '☑️',
          baslik: r.title.trim(),
          durum: 'aktif',
          olusturma: nowIso,
          guncelleme: nowIso,
          tamamlanma: null,
          zaman: {
            baslangic: baslangicIso,
            bitis: null,
            tum_gun: tumGun,
          },
          konum,
          kisiler: [],
          etiketler: r.tags.length > 0 ? r.tags : ['defter'],
          oncelik: r.priority,
          not: noteText,
          not_bloklari: [
            {
              id: `blk-scan-${Date.now()}-${i}`,
              tip: 'paragraf',
              icerik: noteText,
            },
          ],
          geri_sayim: {
            goster: Boolean(baslangicIso) && r.priority === 'P1',
            baslangic: baslangicIso ? nowIso : null,
          },
          hatirlatma_dk: baslangicIso ? 10 : null,
          tekrar: null,
          ham_metin: transcript || null,
          kaynak: 'defter',
          fotograflar: [photo],
          taranan_metin: transcript || null,
          islenmemis_sayfa: false,
        });
      }

      await onSavePins(createdPins, sourceInboxPin?.id);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-[6px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[#2383E2]" />
            <div>
              <h2 className="text-sm font-bold text-[#37352F] dark:text-[#EDEDEC]">
                Defter Sayfası Tara (El Yazısı Not & Görev Ayıklama)
              </h2>
              <p className="text-[11px] text-[#787774]">
                El yazısı notlarınızı fotoğraflayın; Gemini ile metne çevirip görevlere dönüştürün veya doğrudan not olarak saklayın
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[6px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-[#37352F] dark:text-[#EDEDEC]">
          {errorMsg && (
            <div className="p-3 rounded-[6px] bg-[#FDEBEC] dark:bg-[#422325] text-[#D44C47] dark:text-[#F28B82] border border-[#F8D3D5] dark:border-[#5C3133]">
              {errorMsg}
            </div>
          )}

          {!photo ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  handleSelectFile(file);
                }
              }}
              className="border-2 border-dashed border-[#E9E9E7] dark:border-[#333332] rounded-[6px] p-10 text-center space-y-3 bg-[#F7F7F5]/60 dark:bg-[#262625]/50"
            >
              <Camera className="w-8 h-8 text-[#787774] mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">
                  Defter veya Plan Sayfası Fotoğrafı Yükleyin
                </p>
                <p className="text-xs text-[#787774]">
                  Mobilde kamerayla çekin veya masaüstünde görseli buraya sürükleyip bırakın (Otomatik 1600px JPEG sıkıştırma)
                </p>
              </div>
              <div className="pt-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectFile(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isCompressing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] font-semibold hover:opacity-90"
                >
                  {isCompressing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>Fotoğraf Seç / Kamera Aç</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Left Column: Photo Preview + Transcript */}
              <div className="md:col-span-5 space-y-3">
                <div className="relative rounded-[6px] overflow-hidden border border-[#E9E9E7] dark:border-[#333332] bg-black/5">
                  <img
                    src={photo.veri_url}
                    alt="Taranan defter sayfası"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[300px] object-contain mx-auto"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(null);
                      setHasScanned(false);
                      setRows([]);
                    }}
                    className="absolute top-2 right-2 px-2 py-1 rounded-[5px] bg-black/70 text-white text-[11px] hover:bg-black"
                  >
                    Değiştir
                  </button>
                </div>

                {!hasScanned && (
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={handleScanWithGemini}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-[6px] bg-[#2383E2] text-white font-semibold hover:opacity-95 disabled:opacity-50"
                  >
                    {isScanning ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {isScanning
                        ? 'El Yazısı Okunuyor...'
                        : 'El Yazısını Oku ve Görevleri Ayıkla'}
                    </span>
                  </button>
                )}

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#787774]">
                    Okunan Sayfa Metni (Transcript — Aramaya Dahil Edilir):
                  </label>
                  <textarea
                    rows={5}
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    placeholder="El yazısı metni burada görünür veya kendiniz not düşebilirsiniz..."
                    className="w-full p-2.5 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#333332] text-xs leading-relaxed"
                  />
                </div>
              </div>

              {/* Right Column: Extracted Tasks Approval List */}
              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs">
                    Bulunan Görev Maddeleri ({rows.filter((r) => r.selected).length}/
                    {rows.length} seçili)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRows((prev) => [
                        ...prev,
                        {
                          id: `manual-${Date.now()}`,
                          selected: true,
                          title: '',
                          date: '',
                          time: '',
                          location: '',
                          tags: ['defter'],
                          priority: 'P3',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs text-[#2383E2] hover:underline font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Madde Ekle</span>
                  </button>
                </div>

                {rows.length === 0 ? (
                  <div className="p-6 rounded-[6px] border border-dashed border-[#E9E9E7] dark:border-[#333332] text-center text-[#787774] space-y-2">
                    <p>
                      {hasScanned
                        ? 'Sayfada ayrıştırılacak madde bulunamadı. "+ Madde Ekle" ile ekleyebilir veya doğrudan "Sadece not olarak kaydet" diyebilirsiniz.'
                        : 'Soldaki "El Yazısını Oku ve Görevleri Ayıkla" butonuna basarak sayfadaki maddeleri otomatik çıkarabilirsiniz.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                    {rows.map((row) => (
                      <div
                        key={row.id}
                        className={`p-3 rounded-[6px] border transition-colors space-y-2 ${
                          row.selected
                            ? 'bg-white dark:bg-[#191919] border-[#E9E9E7] dark:border-[#333332]'
                            : 'bg-[#F7F7F5]/60 dark:bg-[#262625]/40 border-[#E9E9E7]/60 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, selected: e.target.checked }
                                    : r
                                )
                              )
                            }
                            className="w-4 h-4 rounded accent-[#2383E2]"
                          />
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, title: e.target.value }
                                    : r
                                )
                              )
                            }
                            placeholder="Görev başlığı..."
                            className="flex-1 px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] font-medium text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setRows((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              )
                            }
                            className="p-1 text-[#787774] hover:text-[#D44C47]"
                            title="Satırı kaldır"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pl-6">
                          <input
                            type="date"
                            value={row.date}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, date: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[11px]"
                          />
                          <input
                            type="time"
                            value={row.time}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, time: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[11px]"
                          />
                          <input
                            type="text"
                            value={row.location}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, location: e.target.value }
                                    : r
                                )
                              )
                            }
                            placeholder="Konum (ör. Moda)"
                            className="px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[11px]"
                          />
                          <input
                            type="text"
                            value={row.tags.join(', ')}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? {
                                        ...r,
                                        tags: e.target.value
                                          .split(',')
                                          .map((t) =>
                                            t.replace(/^#/, '').trim()
                                          )
                                          .filter(Boolean),
                                      }
                                    : r
                                )
                              )
                            }
                            placeholder="#etiket"
                            className="px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[11px]"
                          />
                          <select
                            value={row.priority}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? {
                                        ...r,
                                        priority: e.target
                                          .value as PriorityLevel,
                                      }
                                    : r
                                )
                              )
                            }
                            className="px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[11px]"
                          >
                            <option value="P1">P1 · Acil</option>
                            <option value="P2">P2 · Önemli</option>
                            <option value="P3">P3 · Normal</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {photo && (
          <div className="px-5 py-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] bg-[#F7F7F5] dark:bg-[#262625] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {!sourceInboxPin && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveAsUnprocessedInboxPage}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED]"
                >
                  <Inbox className="w-3.5 h-3.5 text-[#787774]" />
                  <span>Gelen Kutusu’na “İşlenmemiş sayfa” bırak</span>
                </button>
              )}

              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveAsNoteOnly}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED]"
              >
                <FileText className="w-3.5 h-3.5 text-[#787774]" />
                <span>Sadece not olarak kaydet</span>
              </button>
            </div>

            <button
              type="button"
              disabled={
                isSaving ||
                rows.filter((r) => r.selected && r.title.trim()).length === 0
              }
              onClick={handleSaveSelectedItems}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] font-semibold hover:opacity-90 disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                Seçilenleri ekle (
                {rows.filter((r) => r.selected && r.title.trim()).length})
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
