import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Hash,
  Image as ImageIcon,
  Link2,
  List,
  ListChecks,
  Loader2,
  MapPin,
  Palette,
  Plus,
  Repeat,
  SkipForward,
  Sparkles,
  Timer,
  Trash2,
  Type as TypeIcon,
  User,
  X,
} from 'lucide-react';
import {
  CountdownConfig,
  CountdownReminders,
  NoteBlock,
  NoteBlockType,
  PinColorKey,
  PinItem,
  PinPhoto,
  PinType,
  PriorityLevel,
} from '../types/zihinex';
import {
  ALL_DAY_REMINDER_OPTIONS,
  extractLinkedPinIds,
  formatTurkishDateTime,
  getDefaultPinColorForType,
  getPinTypeMeta,
  getPriorityMeta,
  getVisiblePinTags,
  isGoogleSourcePin,
  PIN_COLOR_LIST,
  PIN_COLOR_PALETTE,
  TIMED_REMINDER_OPTIONS,
} from '../lib/formatters';
import {
  computeItemCountdown,
  DEFAULT_COUNTDOWN_REMINDERS,
  updateCountdownState,
} from '../lib/countdown';
import { compressImageFileToPinPhoto } from '../lib/imageUtils';
import {
  formatRRuleTurkishSummary,
  getPinExceptions,
  getPinRRule,
  getRecentOccurrencesHistory,
  isRecurringPin,
} from '../lib/recurrence';
import { RecurrencePicker } from './RecurrencePicker';

interface SidePeekPanelProps {
  pin: PinItem | null;
  allPins: PinItem[];
  nowMs: number;
  onClose: () => void;
  onUpdatePin: (updated: PinItem) => Promise<void>;
  onDeletePin: (pinId: string) => Promise<void>;
  onSelectLinkedPin: (pinId: string) => void;
  onShowOnMap?: (pin: PinItem) => void;
  onOpenGoogleCalendarModal?: () => void;
  onOpenPhotoLightbox?: (photo: PinPhoto) => void;
  onScanPhotoAsNotebook?: (photo: PinPhoto, sourcePinId: string) => void;
}

const EMOJI_CHOICES = [
  '☑️',
  '📅',
  '📍',
  '☕',
  '📋',
  '💻',
  '🎓',
  '🌿',
  '🚀',
  '📚',
  '🏛️',
  '🎨',
  '⚡',
  '🧭',
  '📥',
  '📝',
];

export const SidePeekPanel: React.FC<SidePeekPanelProps> = ({
  pin,
  allPins,
  nowMs,
  onClose,
  onUpdatePin,
  onDeletePin,
  onSelectLinkedPin,
  onShowOnMap,
  onOpenGoogleCalendarModal,
  onOpenPhotoLightbox,
  onScanPhotoAsNotebook,
}) => {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [editingDate, setEditingDate] = useState(false);
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationSearchInput, setLocationSearchInput] = useState('');
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [editingPeople, setEditingPeople] = useState(false);
  const [peopleInput, setPeopleInput] = useState('');
  const [editingTags, setEditingTags] = useState(false);
  const [tagsInput, setTagsInput] = useState('');
  const [editingRecurrence, setEditingRecurrence] = useState(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  // Slash menu `/` and Wiki-link `[[` state for block editor
  const [activeSlashBlockId, setActiveSlashBlockId] = useState<string | null>(
    null
  );
  const [activeLinkBlockId, setActiveLinkBlockId] = useState<string | null>(
    null
  );
  const [linkSearchQuery, setLinkSearchQuery] = useState('');

  // Draft state for free text fields to avoid triggering scope modal on every keystroke
  const [draftBaslik, setDraftBaslik] = useState(pin?.baslik ?? '');
  const [draftSalonAmfi, setDraftSalonAmfi] = useState(pin?.salon_amfi ?? '');
  const [draftTarananMetin, setDraftTarananMetin] = useState(pin?.taranan_metin ?? '');
  const [draftBlocks, setDraftBlocks] = useState<NoteBlock[]>(pin?.not_bloklari ?? []);

  const prevPinRef = useRef<PinItem | null>(pin);
  const draftBaslikRef = useRef(pin?.baslik ?? '');
  const draftSalonAmfiRef = useRef(pin?.salon_amfi ?? '');
  const draftTarananMetinRef = useRef(pin?.taranan_metin ?? '');
  const draftBlocksRef = useRef<NoteBlock[]>(pin?.not_bloklari ?? []);

  const lastCommittedBaslikRef = useRef(pin?.baslik ?? '');
  const lastCommittedSalonAmfiRef = useRef(pin?.salon_amfi ?? '');
  const lastCommittedTarananMetinRef = useRef(pin?.taranan_metin ?? '');
  const lastCommittedBlocksRef = useRef<string>(JSON.stringify(pin?.not_bloklari ?? []));

  useEffect(() => {
    if (!pin) {
      prevPinRef.current = null;
      return;
    }

    if (prevPinRef.current && prevPinRef.current.id !== pin.id) {
      const prevPin = prevPinRef.current;
      const hasBaslikDiff = draftBaslikRef.current !== prevPin.baslik;
      const hasSalonDiff = (draftSalonAmfiRef.current || '') !== (prevPin.salon_amfi || '');
      const hasTarananDiff = (draftTarananMetinRef.current || '') !== (prevPin.taranan_metin || '');
      const hasBlocksDiff = JSON.stringify(draftBlocksRef.current) !== JSON.stringify(prevPin.not_bloklari);

      if (hasBaslikDiff || hasSalonDiff || hasTarananDiff || hasBlocksDiff) {
        const plainText = draftBlocksRef.current.map((b) => b.icerik).join('\n');
        onUpdatePin({
          ...prevPin,
          baslik: draftBaslikRef.current,
          salon_amfi: draftSalonAmfiRef.current,
          taranan_metin: draftTarananMetinRef.current,
          not_bloklari: draftBlocksRef.current,
          not: plainText,
        });
      }

      setDraftBaslik(pin.baslik);
      draftBaslikRef.current = pin.baslik;
      lastCommittedBaslikRef.current = pin.baslik;

      setDraftSalonAmfi(pin.salon_amfi || '');
      draftSalonAmfiRef.current = pin.salon_amfi || '';
      lastCommittedSalonAmfiRef.current = pin.salon_amfi || '';

      setDraftTarananMetin(pin.taranan_metin || '');
      draftTarananMetinRef.current = pin.taranan_metin || '';
      lastCommittedTarananMetinRef.current = pin.taranan_metin || '';

      setDraftBlocks(pin.not_bloklari);
      draftBlocksRef.current = pin.not_bloklari;
      lastCommittedBlocksRef.current = JSON.stringify(pin.not_bloklari);
    } else if (prevPinRef.current && prevPinRef.current.id === pin.id) {
      if (pin.baslik !== prevPinRef.current.baslik && draftBaslikRef.current === prevPinRef.current.baslik) {
        setDraftBaslik(pin.baslik);
        draftBaslikRef.current = pin.baslik;
        lastCommittedBaslikRef.current = pin.baslik;
      }
      if ((pin.salon_amfi || '') !== (prevPinRef.current.salon_amfi || '') && draftSalonAmfiRef.current === (prevPinRef.current.salon_amfi || '')) {
        setDraftSalonAmfi(pin.salon_amfi || '');
        draftSalonAmfiRef.current = pin.salon_amfi || '';
        lastCommittedSalonAmfiRef.current = pin.salon_amfi || '';
      }
      if ((pin.taranan_metin || '') !== (prevPinRef.current.taranan_metin || '') && draftTarananMetinRef.current === (prevPinRef.current.taranan_metin || '')) {
        setDraftTarananMetin(pin.taranan_metin || '');
        draftTarananMetinRef.current = pin.taranan_metin || '';
        lastCommittedTarananMetinRef.current = pin.taranan_metin || '';
      }
      if (JSON.stringify(pin.not_bloklari) !== JSON.stringify(prevPinRef.current.not_bloklari) && JSON.stringify(draftBlocksRef.current) === JSON.stringify(prevPinRef.current.not_bloklari)) {
        setDraftBlocks(pin.not_bloklari);
        draftBlocksRef.current = pin.not_bloklari;
        lastCommittedBlocksRef.current = JSON.stringify(pin.not_bloklari);
      }
    }

    prevPinRef.current = pin;
  }, [pin, onUpdatePin]);

  const countdownInfo = useMemo(() => {
    if (!pin) return null;
    return computeItemCountdown(pin, nowMs);
  }, [pin, nowMs]);

  if (!pin) return null;

  const typeMeta = getPinTypeMeta(pin.tip);
  const visibleTags = getVisiblePinTags(pin);
  const isGoogle = isGoogleSourcePin(pin);
  const photos = pin.fotograflar || [];
  const activeRRule = getPinRRule(pin);
  const isRecurring = isRecurringPin(pin);
  const recentHistory = isRecurring
    ? getRecentOccurrencesHistory(pin, nowMs, 8)
    : [];

  const updateFields = (partial: Partial<PinItem>) => {
    onUpdatePin({
      ...pin,
      ...partial,
    });
  };

  const commitBaslik = (overrideVal?: string) => {
    const val = overrideVal !== undefined ? overrideVal : draftBaslikRef.current;
    if (val !== pin.baslik && val !== lastCommittedBaslikRef.current) {
      lastCommittedBaslikRef.current = val;
      draftBaslikRef.current = val;
      updateFields({ baslik: val });
    }
  };

  const commitSalonAmfi = (overrideVal?: string) => {
    const val = overrideVal !== undefined ? overrideVal : draftSalonAmfiRef.current;
    if (val !== (pin.salon_amfi || '') && val !== lastCommittedSalonAmfiRef.current) {
      lastCommittedSalonAmfiRef.current = val;
      draftSalonAmfiRef.current = val;
      updateFields({ salon_amfi: val });
    }
  };

  const commitTarananMetin = (overrideVal?: string) => {
    const val = overrideVal !== undefined ? overrideVal : draftTarananMetinRef.current;
    if (val !== (pin.taranan_metin || '') && val !== lastCommittedTarananMetinRef.current) {
      lastCommittedTarananMetinRef.current = val;
      draftTarananMetinRef.current = val;
      updateFields({ taranan_metin: val });
    }
  };

  const commitBlocks = (blocksToCommit?: NoteBlock[]) => {
    const nextBlocks = blocksToCommit || draftBlocksRef.current;
    const serialized = JSON.stringify(nextBlocks);
    if (serialized !== JSON.stringify(pin.not_bloklari) && serialized !== lastCommittedBlocksRef.current) {
      lastCommittedBlocksRef.current = serialized;
      const plainText = nextBlocks.map((b) => b.icerik).join('\n');
      updateFields({
        not_bloklari: nextBlocks,
        not: plainText,
      });
    }
  };

  const commitAllDrafts = () => {
    commitBaslik();
    commitSalonAmfi();
    commitTarananMetin();
    commitBlocks();
  };

  const handlePhotoFilesUpload = async (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (imageFiles.length === 0) return;

    setIsCompressingPhoto(true);
    try {
      const added: PinPhoto[] = [];
      for (const file of imageFiles) {
        const compressed = await compressImageFileToPinPhoto(file);
        added.push(compressed);
      }
      updateFields({
        fotograflar: [...photos, ...added],
      });
    } catch (err) {
      console.error('Fotoğraf yükleme hatası:', err);
    } finally {
      setIsCompressingPhoto(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  };

  const handleSingleBlockTextChange = (blockId: string, value: string) => {
    if (value === '/' || value.endsWith(' /')) {
      setActiveSlashBlockId(blockId);
    } else if (activeSlashBlockId === blockId) {
      setActiveSlashBlockId(null);
    }

    const openLinkMatch = value.match(/\[\[([^\]\n]*)$/);
    if (openLinkMatch) {
      setActiveLinkBlockId(blockId);
      setLinkSearchQuery(openLinkMatch[1] || '');
    } else if (activeLinkBlockId === blockId) {
      setActiveLinkBlockId(null);
      setLinkSearchQuery('');
    }

    const updated = draftBlocksRef.current.map((b) =>
      b.id === blockId ? { ...b, icerik: value } : b
    );
    setDraftBlocks(updated);
    draftBlocksRef.current = updated;
  };

  const applySlashCommand = (blockId: string, newType: NoteBlockType) => {
    const updated = draftBlocksRef.current.map((b) => {
      if (b.id !== blockId) return b;
      const cleaned = b.icerik.replace(/(?:^|\s)\/$/, '');
      return {
        ...b,
        tip: newType,
        icerik: cleaned,
        tamamlandi: newType === 'yapilacak' ? false : undefined,
      };
    });
    setActiveSlashBlockId(null);
    setDraftBlocks(updated);
    draftBlocksRef.current = updated;
    commitBlocks(updated);
  };

  const insertPinLinkIntoBlock = (blockId: string, targetPin: PinItem) => {
    const updated = draftBlocksRef.current.map((b) => {
      if (b.id !== blockId) return b;
      const replaced = b.icerik.replace(
        /\[\[([^\]\n]*)$/,
        `[[pin:${targetPin.id}]] `
      );
      return { ...b, icerik: replaced };
    });
    setActiveLinkBlockId(null);
    setLinkSearchQuery('');
    setDraftBlocks(updated);
    draftBlocksRef.current = updated;
    commitBlocks(updated);
  };

  const handleLocationLookup = async () => {
    const trimmed = locationSearchInput.trim();
    if (!trimmed) {
      updateFields({
        konum: { tur: 'yok', metin: '' },
      });
      setEditingLocation(false);
      return;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      updateFields({
        konum: {
          tur: 'cevrimici',
          metin: 'Çevrim İçi Bağlantı',
          baglanti_url: trimmed,
        },
      });
      setEditingLocation(false);
      return;
    }

    setIsSearchingLocation(true);
    try {
      const resp = await fetch('/api/places-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = await resp.json();
      const place = data?.place;
      if (place?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (place && place.matched && place.location) {
        updateFields({
          konum: {
            tur: 'fiziksel',
            metin: place.displayName || trimmed,
            koordinat: place.location,
            place_id: place.placeId,
            bulunamadi: false,
          },
        });
      } else {
        updateFields({
          konum: {
            tur: 'fiziksel',
            metin: trimmed,
            bulunamadi: true,
          },
        });
      }
    } catch {
      updateFields({
        konum: {
          tur: 'fiziksel',
          metin: trimmed,
          bulunamadi: true,
        },
      });
    } finally {
      setIsSearchingLocation(false);
      setEditingLocation(false);
    }
  };

  const handleSetReminder = async (minutes: number | null) => {
    if (
      minutes !== null &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore permission errors in restricted frames
      }
    }
    updateFields({ hatirlatma_dk: minutes });
  };

  const isCountdownEnabled = Boolean(
    pin.countdown?.enabled ?? pin.geri_sayim?.goster
  );
  const currentReminders: CountdownReminders = {
    ...DEFAULT_COUNTDOWN_REMINDERS,
    ...(pin.countdown?.reminders || {}),
  };

  const handleToggleCountdown = async () => {
    if (!pin.zaman.baslangic) return;
    const nextEnabled = !isCountdownEnabled;
    if (
      nextEnabled &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore permission errors in restricted frames
      }
    }
    const nextCd = updateCountdownState(pin.countdown, nextEnabled);
    updateFields({
      countdown: nextCd,
      geri_sayim: {
        goster: nextCd.enabled,
        baslangic: nextCd.startedAt,
      },
    });
  };

  const handleToggleCountdownReminderStep = async (
    stepKey: keyof CountdownReminders
  ) => {
    const nextVal = !currentReminders[stepKey];
    if (
      nextVal &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore
      }
    }
    const baseCd = updateCountdownState(pin.countdown, true);
    const nextCd: CountdownConfig = {
      ...baseCd,
      reminders: {
        ...currentReminders,
        [stepKey]: nextVal,
      },
    };
    updateFields({
      countdown: nextCd,
      geri_sayim: {
        goster: true,
        baslangic: nextCd.startedAt,
      },
    });
  };

  const linkedPinIds = extractLinkedPinIds(pin);

  const linkCandidates = allPins.filter(
    (p) =>
      p.id !== pin.id &&
      p.durum !== 'arsiv' &&
      p.baslik
        .toLocaleLowerCase('tr-TR')
        .includes(linkSearchQuery.toLocaleLowerCase('tr-TR'))
  );

  const renderResolvedLinksPreview = (text: string) => {
    if (!text.includes('[[pin:')) return null;
    const parts = text.split(/(\[\[pin:[^\]]+\]\])/g);
    return (
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#787774]">
        <span>Bağlantılar:</span>
        {parts.map((part, idx) => {
          const m = part.match(/^\[\[pin:([^\]]+)\]\]$/);
          if (!m) return null;
          const targetId = m[1];
          const targetPin = allPins.find((p) => p.id === targetId);
          if (!targetPin) {
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#F1F1EF] dark:bg-[#2C2C2B] text-[#787774] line-through"
              >
                <Link2 className="w-3 h-3" />
                silinmiş kayıt
              </span>
            );
          }
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectLinkedPin(targetPin.id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] hover:underline font-medium"
            >
              <span>{targetPin.emoji}</span>
              <span>{targetPin.baslik}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <aside
      aria-label="Kayıt Detay Paneli"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingPhoto(true);
      }}
      onDragLeave={() => setIsDraggingPhoto(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingPhoto(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          handlePhotoFilesUpload(e.dataTransfer.files);
        }
      }}
      className={`fixed inset-0 z-40 md:static md:z-20 w-full md:w-[430px] shrink-0 h-full bg-[#FBFBFA] dark:bg-[#202020] border-l flex flex-col overflow-hidden transition-all duration-150 ${
        isDraggingPhoto
          ? 'border-[#2383E2] ring-2 ring-[#2383E2]/30'
          : 'border-[#E9E9E7] dark:border-[#2F2F2F]'
      }`}
    >
      {/* Top Action Bar */}
      <div className="px-4 py-3 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            commitAllDrafts();
            onClose();
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors min-h-[36px]"
        >
          <ArrowLeft className="w-4 h-4 md:hidden" />
          <span>Kapat</span>
        </button>

        <div className="flex items-center gap-1.5">
          {pin.durum === 'gelen_kutusu' && (
            <button
              type="button"
              onClick={() =>
                updateFields({ durum: 'aktif', islenmemis_sayfa: false })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#EDF3EC] dark:bg-[#223527] text-[#448361] dark:text-[#7CC39B] text-xs font-medium hover:opacity-90 transition-opacity"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Düzenlendi (Aktif Yap)</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              updateFields({
                durum: pin.durum === 'tamamlandi' ? 'aktif' : 'tamamlandi',
                tamamlanma:
                  pin.durum === 'tamamlandi' ? null : new Date().toISOString(),
              })
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium border transition-colors ${
              pin.durum === 'tamamlandi'
                ? 'bg-[#EDF3EC] text-[#448361] border-[#D8E8D6] dark:bg-[#223527] dark:text-[#7CC39B]'
                : 'bg-white dark:bg-[#262625] text-[#37352F] dark:text-[#EDEDEC] border-[#E9E9E7] dark:border-[#3D3D3B]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {pin.durum === 'tamamlandi' ? 'Tamamlandı' : 'Tamamla'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onDeletePin(pin.id)}
            aria-label="Kaydı Sil"
            className="p-1.5 rounded-[6px] text-[#787774] hover:text-[#D44C47] hover:bg-[#FDEBEC] dark:hover:bg-[#422325] transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Notion Page Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* Emoji Icon, Source Badge & Editable Title */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="relative inline-block">
              <button
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                className="w-12 h-12 rounded-[6px] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] flex items-center justify-center text-3xl transition-colors"
                title="İkonu değiştir"
              >
                {pin.emoji || typeMeta.defaultEmoji}
              </button>

              {showEmojiPicker && (
                <div className="absolute left-0 top-full mt-1 z-30 p-2 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] shadow-lg grid grid-cols-8 gap-1 w-64">
                  {EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        updateFields({ emoji: em });
                        setShowEmojiPicker(false);
                      }}
                      className="w-7 h-7 rounded hover:bg-[#F7F7F5] dark:hover:bg-[#333332] flex items-center justify-center text-base"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isGoogle && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-medium border border-[#D3E7F2] dark:border-[#2C485C]">
                <span>Google</span>
              </span>
            )}
          </div>

          <textarea
            rows={2}
            value={draftBaslik}
            onChange={(e) => {
              const val = e.target.value;
              setDraftBaslik(val);
              draftBaslikRef.current = val;
            }}
            onBlur={() => commitBaslik()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitBaslik();
                (e.target as HTMLTextAreaElement).blur();
              }
            }}
            placeholder={pin.tip === 'sinav' ? 'Ders Adı...' : 'Başlık...'}
            className={`w-full resize-none bg-transparent text-xl font-bold leading-snug text-[#37352F] dark:text-[#EDEDEC] focus:outline-none ${
              pin.durum === 'tamamlandi' ? 'line-through opacity-60' : ''
            }`}
          />
        </div>

        {/* Raw Command Reference & Unresolved Warnings */}
        {(pin.ham_metin ||
          (pin.belirsizlikler && pin.belirsizlikler.length > 0) ||
          (pin.uyarilar && pin.uyarilar.length > 0) ||
          pin.konum.bulunamadi) && (
          <div className="space-y-1.5">
            {pin.ham_metin && (
              <div className="text-[11px] text-[#787774] bg-[#F7F7F5] dark:bg-[#262625] px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#333332]">
                <span className="font-medium">Ham cümle:</span> “{pin.ham_metin}”
              </div>
            )}
            {pin.belirsizlikler?.map((b, i) => (
              <div
                key={`b-${i}`}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-xs"
              >
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {b}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateFields({
                      belirsizlikler: pin.belirsizlikler?.filter(
                        (_, idx) => idx !== i
                      ),
                    })
                  }
                  className="text-[11px] underline shrink-0"
                >
                  Onayla
                </button>
              </div>
            ))}
            {pin.konum.bulunamadi && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#FDEBEC] dark:bg-[#422325] text-[#D44C47] dark:text-[#F28B82] text-xs">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Konum haritada eşleştirilemedi. Aşağıdaki Konum satırından
                  düzenleyebilirsiniz.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Notion Property Rows */}
        <div className="space-y-1 text-[13px]">
          {/* Tür */}
          <div className="flex items-center py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tür</span>
            </div>
            <div className="flex-1 flex flex-wrap items-center gap-1.5">
              {(
                [
                  'gorev',
                  'toplanti',
                  'etkinlik',
                  'sinav',
                  'mekan',
                ] as PinType[]
              ).map((t) => {
                const m = getPinTypeMeta(t);
                const active = pin.tip === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      const defaultIcons = ['☑️', '📅', '🗓️', '🎓', '📍'];
                      const nextEmoji = defaultIcons.includes(pin.emoji)
                        ? m.defaultEmoji
                        : pin.emoji;
                      if (t === 'sinav') {
                        const nextCd = updateCountdownState(
                          pin.countdown,
                          true
                        );
                        const hasOkulTag = pin.etiketler.some((et) =>
                          et.toLocaleLowerCase('tr-TR').startsWith('okul')
                        );
                        updateFields({
                          tip: 'sinav',
                          typeSource: 'user',
                          emoji: nextEmoji,
                          etiketler: hasOkulTag
                            ? pin.etiketler
                            : ['okul/vize', ...pin.etiketler],
                          countdown: nextCd,
                          geri_sayim: {
                            goster: true,
                            baslangic: nextCd.startedAt,
                          },
                        });
                      } else {
                        updateFields({
                          tip: t,
                          typeSource: 'user',
                          emoji: nextEmoji,
                        });
                      }
                    }}
                    className={`px-2 py-0.5 rounded-[6px] text-xs font-medium border transition-colors ${
                      active
                        ? `${m.bgLight} ${m.textLight} ${m.borderLight}`
                        : 'border-transparent text-[#787774] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tarih-Saat */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>Tarih-Saat</span>
            </div>
            <div className="flex-1">
              {!editingDate ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDate(true)}
                    className="px-2 py-1 rounded-[6px] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] font-medium tabular-nums text-left"
                  >
                    {formatTurkishDateTime(
                      pin.zaman.baslangic,
                      pin.zaman.tum_gun,
                      pin.zaman.bitis
                    )}
                  </button>
                  {countdownInfo && (
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[11px] font-mono tabular-nums ${
                        countdownInfo.tone === 'critical'
                          ? 'bg-[#FDEBEC] text-[#D44C47] dark:bg-[#422325] dark:text-[#F28B82]'
                          : countdownInfo.tone === 'warning'
                          ? 'bg-[#FAEBDD] text-[#D9730D] dark:bg-[#42301B] dark:text-[#F6AD55]'
                          : countdownInfo.tone === 'past'
                          ? 'bg-[#F1F1EF] text-[#787774] dark:bg-[#2C2C2B] dark:text-[#9B9A97]'
                          : 'bg-[#E7F3F8] text-[#2383E2] dark:bg-[#1E3240] dark:text-[#6EB5FF]'
                      }`}
                    >
                      {countdownInfo.label}
                    </span>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2">
                  <div>
                    <label className="block text-[11px] text-[#787774] mb-0.5">
                      Başlangıç
                    </label>
                    <input
                      type="datetime-local"
                      defaultValue={
                        pin.zaman.baslangic
                          ? pin.zaman.baslangic.slice(0, 16)
                          : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        // Rule 2: Hedef tarih değişirse startedAt değişmez, oran yeniden hesaplanır.
                        updateFields({
                          zaman: {
                            ...pin.zaman,
                            baslangic: val ? `${val}:00+03:00` : null,
                          },
                        });
                      }}
                      className="w-full px-2 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#787774] mb-0.5">
                      Bitiş (opsiyonel)
                    </label>
                    <input
                      type="datetime-local"
                      defaultValue={
                        pin.zaman.bitis ? pin.zaman.bitis.slice(0, 16) : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        updateFields({
                          zaman: {
                            ...pin.zaman,
                            bitis: val ? `${val}:00+03:00` : null,
                          },
                        });
                      }}
                      className="w-full px-2 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const disabledCd = updateCountdownState(
                          pin.countdown,
                          false
                        );
                        updateFields({
                          zaman: {
                            baslangic: null,
                            bitis: null,
                            tum_gun: false,
                          },
                          countdown: disabledCd,
                          geri_sayim: { goster: false, baslangic: null },
                        });
                        setEditingDate(false);
                      }}
                      className="text-xs text-[#D44C47] hover:underline"
                    >
                      Tarihi Temizle
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDate(false)}
                      className="px-2.5 py-1 rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919] text-xs font-medium"
                    >
                      Tamam
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Öncelik */}
          <div className="flex items-center py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Öncelik</span>
            </div>
            <div className="flex-1 flex flex-wrap items-center gap-1.5">
              {(['P1', 'P2', 'P3'] as PriorityLevel[]).map((lvl) => {
                const pm = getPriorityMeta(lvl);
                if (!pm) return null;
                const active = pin.oncelik === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      updateFields({
                        oncelik: active ? null : lvl,
                        prioritySource: 'user',
                      })
                    }
                    className={`px-2 py-0.5 rounded-[6px] text-xs font-medium border transition-colors ${
                      active
                        ? `${pm.bgClass} ${pm.textClass} ${pm.borderClass}`
                        : 'border-transparent text-[#787774] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                    }`}
                  >
                    {pm.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  updateFields({
                    oncelik: null,
                    prioritySource: 'user',
                  })
                }
                className={`px-2 py-0.5 rounded-[6px] text-xs font-medium border transition-colors ${
                  pin.oncelik === null
                    ? 'bg-[#F1F1EF] dark:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] border-[#E3E2E0] dark:border-[#3D3D3B]'
                    : 'border-transparent text-[#787774] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                }`}
              >
                Yok
              </button>
            </div>
          </div>

          {/* Kişiler */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <User className="w-3.5 h-3.5" />
              <span>Kişiler</span>
            </div>
            <div className="flex-1">
              {!editingPeople ? (
                <button
                  type="button"
                  onClick={() => {
                    setPeopleInput(pin.kisiler.join(', '));
                    setEditingPeople(true);
                  }}
                  className="px-2 py-1 rounded-[6px] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] text-left w-full text-[#37352F] dark:text-[#EDEDEC]"
                >
                  {pin.kisiler.length > 0 ? (
                    <span>{pin.kisiler.join(' · ')}</span>
                  ) : (
                    <span className="text-[#787774]">Kişi ekle...</span>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={peopleInput}
                    onChange={(e) => setPeopleInput(e.target.value)}
                    placeholder="Ör: Pelin, Mert"
                    className="flex-1 px-2 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      updateFields({
                        kisiler: peopleInput
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      });
                      setEditingPeople(false);
                    }}
                    className="px-2.5 py-1 text-xs rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]"
                  >
                    Kaydet
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Etiketler (Türkçe karakter destekli, google-takvim gizli) */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <Hash className="w-3.5 h-3.5" />
              <span>Etiketler</span>
            </div>
            <div className="flex-1">
              {!editingTags ? (
                <button
                  type="button"
                  onClick={() => {
                    setTagsInput(visibleTags.join(', '));
                    setEditingTags(true);
                  }}
                  className="px-2 py-1 rounded-[6px] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] text-left w-full text-[#37352F] dark:text-[#EDEDEC]"
                >
                  {visibleTags.length > 0 ? (
                    <span>
                      {visibleTags.map((t) => `#${t}`).join(' · ')}
                    </span>
                  ) : (
                    <span className="text-[#787774]">
                      #etiket ekle (ör. okul/vize, iş, çalışma)...
                    </span>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="Ör: okul/vize, iş, çalışma, ödev"
                    className="flex-1 px-2 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      updateFields({
                        etiketler: tagsInput
                          .split(',')
                          .map((s) => s.replace(/^#/, '').trim())
                          .filter(
                            (t) =>
                              Boolean(t) &&
                              t.toLocaleLowerCase('tr-TR') !== 'google-takvim'
                          ),
                      });
                      setEditingTags(false);
                    }}
                    className="px-2.5 py-1 text-xs rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]"
                  >
                    Kaydet
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Konum & Salon/Amfi */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <MapPin className="w-3.5 h-3.5" />
              <span>{pin.tip === 'sinav' ? 'Sınav Yeri' : 'Konum'}</span>
            </div>
            <div className="flex-1 space-y-1.5">
              {!editingLocation ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLocationSearchInput(
                        pin.konum.baglanti_url || pin.konum.metin || ''
                      );
                      setEditingLocation(true);
                    }}
                    className="px-2 py-1 rounded-[6px] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] text-left text-[#37352F] dark:text-[#EDEDEC]"
                  >
                    {pin.konum.tur === 'cevrimici' ? (
                      <span className="text-[#2383E2] dark:text-[#6EB5FF]">
                        🔗 {pin.konum.metin || 'Çevrim İçi Toplantı'}
                      </span>
                    ) : pin.konum.metin ? (
                      <span>{pin.konum.metin}</span>
                    ) : (
                      <span className="text-[#787774]">Konum eşleştir...</span>
                    )}
                  </button>

                  {onShowOnMap &&
                    pin.konum.tur !== 'cevrimici' &&
                    Boolean(pin.konum.metin || pin.konum.koordinat) && (
                      <button
                        type="button"
                        onClick={() => onShowOnMap(pin)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-xs font-medium text-[#2383E2] dark:text-[#6EB5FF] hover:underline"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>
                          {pin.konum.koordinat
                            ? 'Haritada göster'
                            : 'Haritada bul'}
                        </span>
                      </button>
                    )}

                  {pin.konum.baglanti_url && (
                    <a
                      href={pin.konum.baglanti_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-xs font-medium text-[#2383E2] dark:text-[#6EB5FF] hover:underline"
                    >
                      <span>Katıl</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {pin.konum.koordinat && (
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${pin.konum.koordinat.lat},${pin.konum.koordinat.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EDF3EC] dark:bg-[#223527] text-xs font-medium text-[#448361] dark:text-[#7CC39B] hover:underline"
                    >
                      <span>Yol tarifi</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={locationSearchInput}
                      onChange={(e) => setLocationSearchInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleLocationLookup();
                        }
                      }}
                      placeholder="İstanbul mekan adı veya Meet URL"
                      className="flex-1 px-2 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                    />
                    <button
                      type="button"
                      disabled={isSearchingLocation}
                      onClick={handleLocationLookup}
                      className="px-2.5 py-1 text-xs rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]"
                    >
                      {isSearchingLocation ? '...' : 'Bul'}
                    </button>
                  </div>
                </div>
              )}

              {/* Salon / Amfi input (always visible for Sınav, or when already filled / physical location) */}
              {(pin.tip === 'sinav' ||
                Boolean(draftSalonAmfi) ||
                pin.konum.tur === 'fiziksel') && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="text"
                    value={draftSalonAmfi}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftSalonAmfi(val);
                      draftSalonAmfiRef.current = val;
                    }}
                    onBlur={() => commitSalonAmfi()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitSalonAmfi();
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    placeholder="Salon / Amfi (ör. B-204 Amfisi)"
                    className="w-full px-2 py-1 text-xs rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* ⏳ Sayaç & Hatırlatma Basamakları (Aşama A, C & D) */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <Timer className="w-3.5 h-3.5" />
              <span>⏳ Sayaç</span>
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!pin.zaman.baslangic}
                  onClick={handleToggleCountdown}
                  className={`px-2.5 py-0.5 rounded-[6px] text-xs font-medium border transition-colors ${
                    !pin.zaman.baslangic
                      ? 'opacity-40 cursor-not-allowed border-[#E9E9E7] text-[#787774]'
                      : isCountdownEnabled
                      ? 'bg-[#FAEBDD] text-[#D9730D] border-[#F3D5B5] dark:bg-[#42301B] dark:text-[#F6AD55] dark:border-[#5C4326]'
                      : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#787774] border-[#E9E9E7] dark:border-[#3D3D3B]'
                  }`}
                >
                  {isCountdownEnabled ? '⏳ Açık' : 'Kapalı'}
                </button>
                {!pin.zaman.baslangic && (
                  <span className="text-[11px] text-[#787774]">
                    (Önce başlangıç tarihi seçin)
                  </span>
                )}
              </div>

              {isCountdownEnabled && pin.zaman.baslangic && (
                <div className="p-2.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-2">
                  <div className="text-[11px] font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                    Sayaç Hatırlatma Basamakları
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { key: 'week', label: '1 hafta önce' },
                        { key: 'threeDays', label: '3 gün önce' },
                        { key: 'oneDay', label: '1 gün önce' },
                        { key: 'morning', label: 'Günün sabahı 08:00' },
                        { key: 'oneHour', label: '1 saat önce' },
                      ] as { key: keyof CountdownReminders; label: string }[]
                    ).map((step) => {
                      const active = currentReminders[step.key];
                      return (
                        <button
                          key={step.key}
                          type="button"
                          onClick={() =>
                            handleToggleCountdownReminderStep(step.key)
                          }
                          className={`flex items-center gap-1.5 px-2 py-1 rounded-[5px] text-[11px] font-medium border text-left transition-colors ${
                            active
                              ? 'bg-white dark:bg-[#191919] text-[#2383E2] dark:text-[#6EB5FF] border-[#2383E2]/40'
                              : 'bg-transparent text-[#787774] border-[#E9E9E7] dark:border-[#333332] hover:bg-white/60'
                          }`}
                        >
                          <span className="w-3.5 h-3.5 rounded flex items-center justify-center border border-current text-[9px]">
                            {active ? '✓' : ''}
                          </span>
                          <span className="truncate">{step.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Son 7 gün her sabah hatırlat */}
                  <div className="pt-1 border-t border-[#E9E9E7] dark:border-[#333332]">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleCountdownReminderStep('dailyLast7')
                      }
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[5px] text-[11px] font-medium border transition-colors ${
                        currentReminders.dailyLast7
                          ? 'bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] border-[#F3D5B5] dark:border-[#5C4326]'
                          : 'bg-white dark:bg-[#191919] text-[#787774] border-[#E9E9E7] dark:border-[#333332]'
                      }`}
                    >
                      <span>Son 7 gün her sabah (08:00) hatırlat</span>
                      <span>{currentReminders.dailyLast7 ? 'Açık' : 'Kapalı'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Hatırlatma (Aşama 2 — #6: Zamanında, 10 dk önce, 30 dk önce, 1 saat önce) */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <Bell className="w-3.5 h-3.5" />
              <span>Hatırlatma</span>
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { label: 'Yok', val: null },
                  { label: 'Zamanında', val: 0 },
                  { label: '10 dk önce', val: 10 },
                  { label: '30 dk önce', val: 30 },
                  { label: '1 saat önce', val: 60 },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => handleSetReminder(opt.val)}
                    className={`px-2 py-0.5 rounded-[6px] text-xs transition-colors ${
                      pin.hatirlatma_dk === opt.val
                        ? 'bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919] font-medium'
                        : 'text-[#787774] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {pin.hatirlatma_dk !== null && (
                <p className="text-[11px] text-[#787774]">
                  Bildirimde &ldquo;Ertele 10 dk&rdquo; ve &ldquo;Tamamla&rdquo;
                  seçenekleri yer alır.
                </p>
              )}
            </div>
          </div>

          {/* Tekrarla (RFC 5545 RRULE — Madde 2 & 11) */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <Repeat className="w-3.5 h-3.5" />
              <span>Tekrarla</span>
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRecurrence(!editingRecurrence)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                    activeRRule
                      ? 'bg-[#E7F3F8] text-[#2383E2] border-[#D3E7F2] dark:bg-[#1E3240] dark:text-[#6EB5FF]'
                      : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#787774] border-[#E9E9E7] dark:border-[#3D3D3B]'
                  }`}
                >
                  <Repeat className="w-3 h-3" />
                  <span>
                    {activeRRule
                      ? `↻ ${formatRRuleTurkishSummary(
                          activeRRule,
                          pin.zaman.baslangic,
                          pin.zaman.tum_gun
                        )}`
                      : 'Tekrarlanmıyor (Ayarla...)'}
                  </span>
                </button>
              </div>

              {editingRecurrence && (
                <RecurrencePicker
                  rrule={activeRRule}
                  baslangicIso={pin.zaman.baslangic}
                  tumGun={pin.zaman.tum_gun}
                  onChange={(nextRRule) => {
                    const existingExc = getPinExceptions(pin);
                    updateFields({
                      rrule: nextRRule,
                      tekrar: nextRRule
                        ? { rrule: nextRRule, istisnalar: existingExc }
                        : null,
                    });
                  }}
                  compact
                />
              )}

              {/* Madde 11: Son 8 Tekrarın Tamamlandı / Atlandı Geçmişi */}
              {isRecurring && recentHistory.length > 0 && (
                <div className="p-2.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#787774] flex items-center justify-between">
                    <span>Son {recentHistory.length} Tekrar Geçmişi</span>
                    <span className="font-normal text-[10px]">
                      Durumu değiştirmek için tıklayın
                    </span>
                  </div>
                  <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
                    {recentHistory.map((item) => {
                      const excMap = getPinExceptions(pin);
                      return (
                        <div
                          key={item.dateKey}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#333332] text-[11px]"
                        >
                          <span className="tabular-nums text-[#37352F] dark:text-[#EDEDEC] truncate">
                            {item.label}
                            {item.yeniSaat ? ` (${item.yeniSaat.slice(0, 5)})` : ''}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const nextExc = { ...excMap };
                                if (item.durum === 'tamamlandı') {
                                  delete nextExc[item.dateKey];
                                } else {
                                  nextExc[item.dateKey] = {
                                    ...nextExc[item.dateKey],
                                    durum: 'tamamlandı',
                                  };
                                }
                                updateFields({
                                  tekrar_istisnalari: nextExc,
                                  tekrar: activeRRule
                                    ? { rrule: activeRRule, istisnalar: nextExc }
                                    : pin.tekrar,
                                });
                              }}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-0.5 transition-colors ${
                                item.durum === 'tamamlandı'
                                  ? 'bg-[#EDF3EC] text-[#448361] dark:bg-[#223527] dark:text-[#7CC39B]'
                                  : 'text-[#787774] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5" />
                              <span>Tamamlandı</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const nextExc = { ...excMap };
                                if (item.durum === 'atlandı') {
                                  delete nextExc[item.dateKey];
                                } else {
                                  nextExc[item.dateKey] = {
                                    ...nextExc[item.dateKey],
                                    durum: 'atlandı',
                                  };
                                }
                                updateFields({
                                  tekrar_istisnalari: nextExc,
                                  tekrar: activeRRule
                                    ? { rrule: activeRRule, istisnalar: nextExc }
                                    : pin.tekrar,
                                });
                              }}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-0.5 transition-colors ${
                                item.durum === 'atlandı'
                                  ? 'bg-[#FAEBDD] text-[#D9730D] dark:bg-[#42301B] dark:text-[#F6AD55]'
                                  : 'text-[#787774] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                              }`}
                            >
                              <SkipForward className="w-2.5 h-2.5" />
                              <span>Atlandı</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Google Calendar Durumu */}
          <div className="flex items-start py-1.5">
            <div className="w-28 shrink-0 text-[#787774] flex items-center gap-1.5 pt-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>Kaynak</span>
            </div>
            <div className="flex-1 flex flex-wrap items-center gap-2 pt-0.5">
              {pin.google_calendar_event_id || isGoogle ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#E7F3F8] text-[#2383E2] dark:bg-[#1E3240] dark:text-[#6EB5FF] text-xs font-medium">
                    <Check className="w-3 h-3" />
                    Google
                  </span>
                  {pin.google_calendar_html_link && (
                    <a
                      href={pin.google_calendar_html_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#2383E2] hover:underline"
                    >
                      <span>Takvimde Aç</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {onOpenGoogleCalendarModal && (
                    <button
                      type="button"
                      onClick={onOpenGoogleCalendarModal}
                      className="text-xs text-[#787774] hover:underline"
                    >
                      Yönet
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenGoogleCalendarModal}
                  className="px-2.5 py-0.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#2C2C2B] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs text-[#2383E2] dark:text-[#6EB5FF] hover:opacity-90"
                >
                  Google Calendar ile Eşitle...
                </button>
              )}
            </div>
          </div>
        </div>

        <hr className="border-[#E9E9E7] dark:border-[#2F2F2F]" />

        {/* Photo Attachments Section (Aşama 5 — #12 & #13) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#787774] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Fotoğraflar ({photos.length})</span>
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={(e) => {
                  if (e.target.files) handlePhotoFilesUpload(e.target.files);
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={isCompressingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#F7F7F5] dark:bg-[#2C2C2B] hover:bg-[#EFEFED] dark:hover:bg-[#333332] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] transition-colors"
              >
                {isCompressingPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2383E2]" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-[#2383E2]" />
                )}
                <span>Fotoğraf ekle</span>
              </button>
            </div>
          </div>

          {photos.length === 0 ? (
            <div
              onClick={() => photoInputRef.current?.click()}
              className="p-3 rounded-[6px] border border-dashed border-[#E9E9E7] dark:border-[#333332] text-center cursor-pointer hover:border-[#2383E2] transition-colors"
            >
              <p className="text-[11px] text-[#787774]">
                Fotoğraf eklemek için tıklayın veya bu panele sürükleyip bırakın
                (1600px JPEG olarak IndexedDB&apos;de saklanır).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((ph) => (
                <div
                  key={ph.id}
                  className="group relative rounded-[6px] overflow-hidden border border-[#E9E9E7] dark:border-[#333332] bg-black/5 aspect-square flex flex-col"
                >
                  <img
                    src={ph.veri_url}
                    alt="Kayıt fotoğrafı"
                    onClick={() => onOpenPhotoLightbox?.(ph)}
                    className="w-full h-full object-cover cursor-zoom-in"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-1 bg-black/65 opacity-0 group-hover:opacity-100 flex items-center justify-between transition-opacity">
                    {onScanPhotoAsNotebook && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onScanPhotoAsNotebook(ph, pin.id);
                        }}
                        className="px-1.5 py-0.5 rounded bg-[#2383E2] text-white text-[10px] font-medium flex items-center gap-1"
                        title="Bu fotoğrafı defter sayfası olarak tara ve görevleri çıkar"
                      >
                        <BookOpen className="w-2.5 h-2.5" />
                        <span>Tara</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateFields({
                          fotograflar: photos.filter((item) => item.id !== ph.id),
                        });
                      }}
                      className="p-1 rounded bg-[#D44C47] text-white ml-auto"
                      title="Fotoğrafı sil"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Scanned Handwritten Transcript if present (Aşama 5 — #13) */}
          {(draftTarananMetin !== '' || (pin.taranan_metin !== undefined && pin.taranan_metin !== '')) && (
            <div className="p-2.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] space-y-1">
              <div className="text-[11px] font-medium text-[#787774] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#2383E2]" />
                <span>Taranan El Yazısı Metni (Aramaya Dahildir):</span>
              </div>
              <textarea
                rows={3}
                value={draftTarananMetin}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftTarananMetin(val);
                  draftTarananMetinRef.current = val;
                }}
                onBlur={() => commitTarananMetin()}
                className="w-full bg-white dark:bg-[#191919] px-2 py-1.5 rounded border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none"
              />
            </div>
          )}
        </div>

        <hr className="border-[#E9E9E7] dark:border-[#2F2F2F]" />

        {/* Notion Block & Free Note Area with `/` Menu and `[[` Links */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#787774]">
              Notlar (Komut için <code className="font-mono">/</code>, başka
              pine bağlamak için <code className="font-mono">[[</code> yazın)
            </span>
            <button
              type="button"
              onClick={() => {
                const nextBlocks = [
                  ...draftBlocksRef.current,
                  {
                    id: `blk-${Date.now()}`,
                    tip: 'paragraf' as NoteBlockType,
                    icerik: '',
                  },
                ];
                setDraftBlocks(nextBlocks);
                draftBlocksRef.current = nextBlocks;
                commitBlocks(nextBlocks);
              }}
              className="inline-flex items-center gap-1 text-xs text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Satır Ekle</span>
            </button>
          </div>

          <div className="space-y-2">
            {draftBlocks.map((block, index) => (
              <div key={block.id} className="group relative">
                <div className="flex items-start gap-2">
                  {block.tip === 'yapilacak' && (
                    <input
                      type="checkbox"
                      checked={Boolean(block.tamamlandi)}
                      onChange={(e) => {
                        const updated = draftBlocksRef.current.map((b) =>
                          b.id === block.id
                            ? { ...b, tamamlandi: e.target.checked }
                            : b
                        );
                        setDraftBlocks(updated);
                        draftBlocksRef.current = updated;
                        commitBlocks(updated);
                      }}
                      className="mt-1.5 rounded border-[#E9E9E7] text-[#2383E2] focus:ring-0 cursor-pointer"
                    />
                  )}
                  {block.tip === 'madde' && (
                    <span className="mt-1 text-[#787774] select-none">•</span>
                  )}

                  <div className="flex-1">
                    <input
                      type="text"
                      value={block.icerik}
                      onChange={(e) =>
                        handleSingleBlockTextChange(block.id, e.target.value)
                      }
                      onBlur={() => commitBlocks()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          const newBlk: NoteBlock = {
                            id: `blk-${Date.now()}-${index}`,
                            tip:
                              block.tip === 'baslik' ? 'paragraf' : block.tip,
                            icerik: '',
                            tamamlandi:
                              block.tip === 'yapilacak' ? false : undefined,
                          };
                          const nextBlocks = [...draftBlocksRef.current];
                          nextBlocks.splice(index + 1, 0, newBlk);
                          setDraftBlocks(nextBlocks);
                          draftBlocksRef.current = nextBlocks;
                          commitBlocks(nextBlocks);
                        } else if (
                          e.key === 'Backspace' &&
                          !block.icerik &&
                          draftBlocksRef.current.length > 1
                        ) {
                          e.preventDefault();
                          const nextBlocks = draftBlocksRef.current.filter((b) => b.id !== block.id);
                          setDraftBlocks(nextBlocks);
                          draftBlocksRef.current = nextBlocks;
                          commitBlocks(nextBlocks);
                        }
                      }}
                      placeholder={
                        block.tip === 'baslik'
                          ? 'Alt başlık...'
                          : block.tip === 'yapilacak'
                          ? 'Yapılacak madde...'
                          : "Not yazın veya '/' ile blok seçin, '[[' ile pin bağlayın..."
                      }
                      className={`w-full bg-transparent focus:outline-none ${
                        block.tip === 'baslik'
                          ? 'text-base font-semibold text-[#37352F] dark:text-[#EDEDEC] pt-1'
                          : 'text-[14px] text-[#37352F] dark:text-[#EDEDEC]'
                      } ${
                        block.tamamlandi ? 'line-through text-[#787774]' : ''
                      }`}
                    />
                    {renderResolvedLinksPreview(block.icerik)}
                  </div>

                  {draftBlocks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextBlocks = draftBlocksRef.current.filter((b) => b.id !== block.id);
                        setDraftBlocks(nextBlocks);
                        draftBlocksRef.current = nextBlocks;
                        commitBlocks(nextBlocks);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-[#787774] hover:text-[#D44C47] transition-opacity"
                      title="Bloğu kaldır"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* `/` Slash Command Popover Menu */}
                {activeSlashBlockId === block.id && (
                  <div className="mt-1 z-30 w-56 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] shadow-lg p-1 space-y-0.5">
                    <div className="px-2 py-1 text-[11px] text-[#787774]">
                      Blok Tipi Seçin
                    </div>
                    <button
                      type="button"
                      onClick={() => applySlashCommand(block.id, 'yapilacak')}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                    >
                      <ListChecks className="w-3.5 h-3.5 text-[#2383E2]" />
                      <span>Yapılacak Listesi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applySlashCommand(block.id, 'baslik')}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                    >
                      <TypeIcon className="w-3.5 h-3.5 text-[#9065B0]" />
                      <span>Başlık</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applySlashCommand(block.id, 'madde')}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                    >
                      <List className="w-3.5 h-3.5 text-[#448361]" />
                      <span>Madde İşareti</span>
                    </button>
                  </div>
                )}

                {/* `[[` Pin Linker Popover Menu */}
                {activeLinkBlockId === block.id && (
                  <div className="mt-1 z-30 w-72 max-h-48 overflow-y-auto rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] shadow-lg p-1 space-y-0.5">
                    <div className="px-2 py-1 text-[11px] text-[#787774]">
                      Bağlanacak Pini Seçin (Haritada kesikli çizgi oluşturur)
                    </div>
                    {linkCandidates.length > 0 ? (
                      linkCandidates.map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() =>
                            insertPinLinkIntoBlock(block.id, cand)
                          }
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                        >
                          <span>{cand.emoji}</span>
                          <span className="truncate font-medium">
                            {cand.baslik}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="px-2.5 py-2 text-xs text-[#787774]">
                        Eşleşen kayıt bulunamadı.
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Connected Pins Summary Footer */}
          {linkedPinIds.length > 0 && (
            <div className="pt-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F]">
              <div className="text-[11px] text-[#787774] mb-1.5">
                Mekânsal Ağ Bağlantıları ({linkedPinIds.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {linkedPinIds.map((id) => {
                  const target = allPins.find((p) => p.id === id);
                  if (!target) {
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-[#F1F1EF] dark:bg-[#2C2C2B] text-xs text-[#787774] line-through"
                      >
                        silinmiş kayıt
                      </span>
                    );
                  }
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectLinkedPin(target.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#F7F7F5] dark:bg-[#2C2C2B] hover:bg-[#E7F3F8] dark:hover:bg-[#1E3240] text-xs text-[#37352F] dark:text-[#EDEDEC] border border-[#E9E9E7] dark:border-[#3D3D3B] transition-colors"
                    >
                      <span>{target.emoji}</span>
                      <span className="truncate max-w-[200px]">
                        {target.baslik}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
