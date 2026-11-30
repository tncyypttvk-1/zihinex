import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Camera,
  Check,
  Clock,
  CornerDownLeft,
  Hash,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Palette,
  Repeat,
  Sparkles,
  Square,
  Timer,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react';
import {
  ColorSource,
  CountdownReminders,
  LocationType,
  ParseCommandResponse,
  PinColorKey,
  PinItem,
  PinPhoto,
  PinStatus,
  PinType,
  PlaceMatchResult,
  PriorityLevel,
} from '../types/zihinex';
import {
  deterministicParseTurkishCommand,
  matchFallbackIstanbulPlace,
  parseNaturalLanguageCommand,
  validateParsedCommand,
} from '../lib/parser';
import {
  formatTurkishDateTime,
  getDefaultPinColorForType,
  getPinTypeMeta,
  getPriorityMeta,
  PIN_COLOR_LIST,
  PIN_COLOR_PALETTE,
} from '../lib/formatters';
import {
  createDefaultCountdownConfig,
  DEFAULT_COUNTDOWN_REMINDERS,
} from '../lib/countdown';
import { compressImageFileToPinPhoto } from '../lib/imageUtils';
import { formatRRuleTurkishSummary } from '../lib/recurrence';
import { RecurrencePicker } from './RecurrencePicker';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSavePin: (newPin: PinItem, flyToOnMap: boolean) => Promise<void>;
  onOpenNotebookScanner?: () => void;
}

type EditingBadgeField =
  | null
  | 'tip'
  | 'tarih'
  | 'konum'
  | 'kisiler'
  | 'etiketler'
  | 'oncelik'
  | 'tekrar';

const EXAMPLE_COMMANDS = [
  "Her salı 18'de spor Moda'da #spor",
  "Yarın 14:30 Beşiktaş Meydanı'nda Pelin ile toplantı #proje !acil",
  "Her salı ve perşembe 18:00 Kadıköy Moda'da koşu, aralık sonuna kadar #sağlık",
  'Haftaya salı 10:00-11:30 Deniz ile Google Meet sunumu #iş/sunum !önemli',
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onSavePin,
  onOpenNotebookScanner,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const recognitionRef = useRef<any>(null);

  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [hasParsedPreview, setHasParsedPreview] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Voice Input State (Aşama 4 — #11)
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string>('');
  const [showVoicePanel, setShowVoicePanel] = useState<boolean>(false);
  const [voiceWarning, setVoiceWarning] = useState<string | null>(null);

  // Attached Photos State (Aşama 5 — #12)
  const [attachedPhotos, setAttachedPhotos] = useState<PinPhoto[]>([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Editable parsed state
  const [tip, setTip] = useState<PinType>('gorev');
  const [color, setColor] = useState<PinColorKey | null>(null);
  const [colorSource, setColorSource] = useState<ColorSource>('auto');
  const [baslik, setBaslik] = useState('');
  const [baslangic, setBaslangic] = useState<string | null>(null);
  const [bitis, setBitis] = useState<string | null>(null);
  const [tumGun, setTumGun] = useState(false);
  const [konumTuru, setKonumTuru] = useState<LocationType>('yok');
  const [konumMetni, setKonumMetni] = useState('');
  const [salonAmfi, setSalonAmfi] = useState('');
  const [baglantiUrl, setBaglantiUrl] = useState('');
  const [placeMatch, setPlaceMatch] = useState<PlaceMatchResult | null>(null);
  const [kisiler, setKisiler] = useState<string[]>([]);
  const [etiketler, setEtiketler] = useState<string[]>([]);
  const [oncelik, setOncelik] = useState<PriorityLevel>('P3');
  const [geriSayimGoster, setGeriSayimGoster] = useState(false);
  const [countdownReminders, setCountdownReminders] =
    useState<CountdownReminders>({ ...DEFAULT_COUNTDOWN_REMINDERS });
  const [hatirlatmaDk, setHatirlatmaDk] = useState<number | null>(null);
  const [rrule, setRrule] = useState<string | null>(null);
  const [belirsizlikler, setBelirsizlikler] = useState<string[]>([]);
  const [uyarilar, setUyarilar] = useState<string[]>([]);
  const [hasPastDate, setHasPastDate] = useState(false);
  const [hasInvalidRange, setHasInvalidRange] = useState(false);
  const [locationNotFound, setLocationNotFound] = useState(false);

  const [editingBadge, setEditingBadge] = useState<EditingBadgeField>(null);
  const [tempInputValue, setTempInputValue] = useState('');
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);

  const handleSelectPinType = (nextTip: PinType) => {
    setTip(nextTip);
    if (nextTip === 'sinav') {
      if (!baslangic) {
        const d = new Date(Date.now() + 7 * 86_400_000 + 3 * 3600_000);
        const pad = (n: number) => String(n).padStart(2, '0');
        setBaslangic(
          `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
            d.getUTCDate()
          )}T10:00:00+03:00`
        );
      }
      setGeriSayimGoster(true);
      setCountdownReminders({ ...DEFAULT_COUNTDOWN_REMINDERS });
      setHatirlatmaDk((prev) => (prev === null ? 60 : prev));
      setEtiketler((prev) => (prev.length === 0 ? ['okul/vize'] : prev));
      setHasParsedPreview(true);
    }
  };

  // Detect Web Speech API support on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    setSpeechSupported(Boolean(SpeechRec));
  }, []);

  // Cleanup active speech recognition if closed or unmounted
  const stopVoiceRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setIsRecordingVoice(false);
  };

  // Save previous activeElement and auto-focus input when opened
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    } else {
      stopVoiceRecording();
      setRawText('');
      setVoiceTranscript('');
      setShowVoicePanel(false);
      setVoiceWarning(null);
      setAttachedPhotos([]);
      setSalonAmfi('');
      setCountdownReminders({ ...DEFAULT_COUNTDOWN_REMINDERS });
      setRrule(null);
      setHasParsedPreview(false);
      setParseError(null);
      setEditingBadge(null);
      if (
        previousFocusRef.current &&
        typeof previousFocusRef.current.focus === 'function'
      ) {
        previousFocusRef.current.focus();
      }
    }
  }, [isOpen]);

  const startVoiceRecording = () => {
    if (typeof window === 'undefined') return;
    const SpeechRec =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechSupported(false);
      setShowVoicePanel(true);
      setVoiceWarning('Bu tarayıcı sesli girişi desteklemiyor');
      return;
    }

    setVoiceWarning(null);
    setShowVoicePanel(true);

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'tr-TR';
      recognition.continuous = true;
      recognition.interimResults = true;

      const initialBase = voiceTranscript.trim()
        ? `${voiceTranscript.trim()} `
        : rawText.trim()
        ? `${rawText.trim()} `
        : '';

      recognition.onstart = () => {
        setIsRecordingVoice(true);
      };

      recognition.onresult = (event: any) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalChunk += res[0].transcript + ' ';
          } else {
            interimChunk += res[0].transcript;
          }
        }
        const combined = `${initialBase}${finalChunk}${interimChunk}`.trim();
        setVoiceTranscript(combined);
        setRawText(combined);
      };

      recognition.onerror = (event: any) => {
        if (event?.error === 'not-allowed') {
          setVoiceWarning(
            'Mikrofon izni reddedildi. Tarayıcı adres çubuğundan mikrofon izni verin.'
          );
        } else if (event?.error !== 'aborted') {
          setVoiceWarning('Ses algılanırken bir sorun oluştu, metni elle düzenleyebilirsiniz.');
        }
        setIsRecordingVoice(false);
      };

      recognition.onend = () => {
        setIsRecordingVoice(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setVoiceWarning('Bu tarayıcı sesli girişi desteklemiyor');
      setIsRecordingVoice(false);
    }
  };

  // Handle adding photos (compressed to 1600px JPEG 0.8)
  const handleFilesSelected = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (fileArray.length === 0) return;

    setIsCompressingPhoto(true);
    try {
      const compressedList: PinPhoto[] = [];
      for (const file of fileArray) {
        const photo = await compressImageFileToPinPhoto(file);
        compressedList.push(photo);
      }
      setAttachedPhotos((prev) => [...prev, ...compressedList]);
    } catch (err: any) {
      setParseError(err?.message || 'Fotoğraf sıkıştırılırken hata oluştu.');
    } finally {
      setIsCompressingPhoto(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  };

  // Apply parsed response into editable state
  const applyParseResult = (res: ParseCommandResponse) => {
    const p = res.parsed;
    setTip(p.tip);
    setBaslik(p.baslik);
    setBaslangic(p.baslangic);
    setBitis(p.bitis);
    setTumGun(p.tum_gun);
    setKonumTuru(p.konum_turu);
    setKonumMetni(
      res.place?.matched && res.place.displayName
        ? res.place.displayName
        : p.konum_metni
    );
    setBaglantiUrl(p.baglanti_url || '');
    setPlaceMatch(res.place);
    setKisiler(p.kisiler);
    setEtiketler(
      p.tip === 'sinav' && (!p.etiketler || p.etiketler.length === 0)
        ? ['okul/vize']
        : p.etiketler
    );
    setOncelik(p.oncelik);

    const defaultCountdown =
      Boolean(p.baslangic) &&
      (p.tip === 'sinav' || p.oncelik === 'P1' || p.tip === 'toplanti');
    setGeriSayimGoster(defaultCountdown);
    setCountdownReminders({ ...DEFAULT_COUNTDOWN_REMINDERS });
    setHatirlatmaDk(
      p.tip === 'sinav' ? 60 : p.tip === 'toplanti' ? 10 : null
    );
    setRrule(p.rrule ? p.rrule.replace(/^RRULE:/i, '').trim() : null);

    setBelirsizlikler(p.belirsizlikler || []);
    setUyarilar(res.validationWarnings || []);
    setHasPastDate(res.hasPastDate);
    setHasInvalidRange(res.hasInvalidRange);
    setLocationNotFound(res.locationNotFound);
    setHasParsedPreview(true);
  };

  const handleAnalyzeCommand = async (textToAnalyze?: string) => {
    if (isRecordingVoice) {
      stopVoiceRecording();
    }
    const targetText = (textToAnalyze ?? (voiceTranscript || rawText)).trim();
    if (!targetText) return;
    if (targetText.length > 300) {
      setParseError('Komut metni en fazla 300 karakter olabilir.');
      return;
    }

    setRawText(targetText);
    setIsParsing(true);
    setParseError(null);
    try {
      const result = await parseNaturalLanguageCommand(targetText);
      applyParseResult(result);
    } catch {
      const nowIso = new Date().toISOString();
      const localParsed = deterministicParseTurkishCommand(targetText, nowIso);
      const localPlace =
        localParsed.konum_turu === 'fiziksel'
          ? matchFallbackIstanbulPlace(localParsed.konum_metni)
          : null;
      const localVal = validateParsedCommand(localParsed, localPlace, nowIso);
      applyParseResult({
        parsed: localParsed,
        place: localPlace,
        ...localVal,
      });
      setParseError(
        'Sunucu ayrıştırması yanıt vermedi; yerel ayrıştırıcı kullanıldı. Alanları kontrol edip Kaydet butonuna basabilirsiniz.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const buildPinFromCurrentState = (durum: PinStatus): PinItem => {
    const nowIso = new Date().toISOString();
    const typeMeta = getPinTypeMeta(tip);

    return {
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tip,
      typeSource: 'user',
      color: colorSource === 'user' ? color : null,
      colorSource,
      emoji: typeMeta.defaultEmoji,
      baslik: baslik.trim() || rawText.trim() || 'Yeni Kayıt',
      durum,
      olusturma: nowIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic,
        bitis,
        tum_gun: tumGun,
      },
      konum: {
        tur:
          salonAmfi.trim() && konumTuru === 'yok' && konumMetni.trim()
            ? 'fiziksel'
            : konumTuru,
        metin: konumMetni.trim(),
        salon_amfi: salonAmfi.trim() || undefined,
        koordinat:
          konumTuru === 'fiziksel' && placeMatch?.matched && placeMatch.location
            ? placeMatch.location
            : undefined,
        place_id: placeMatch?.placeId,
        baglanti_url: baglantiUrl.trim() || undefined,
        bulunamadi: locationNotFound,
      },
      salon_amfi: salonAmfi.trim() || undefined,
      kisiler,
      etiketler:
        tip === 'sinav' && etiketler.length === 0 ? ['okul/vize'] : etiketler,
      oncelik,
      not: '',
      not_bloklari: [
        {
          id: `blk-${Date.now()}-0`,
          tip: 'paragraf',
          icerik: '',
        },
      ],
      fotograflar: attachedPhotos,
      geri_sayim: {
        goster: Boolean(baslangic) && geriSayimGoster,
        baslangic: baslangic && geriSayimGoster ? nowIso : null,
      },
      countdown: createDefaultCountdownConfig(
        Boolean(baslangic) && geriSayimGoster,
        baslangic && geriSayimGoster ? nowIso : null,
        countdownReminders
      ),
      hatirlatma_dk: hatirlatmaDk,
      tekrar: rrule ? { rrule, istisnalar: {} } : null,
      rrule: rrule || null,
      tekrar_istisnalari: {},
      ham_metin: rawText.trim() || null,
      kaynak: 'palet',
      belirsizlikler,
      uyarilar,
    };
  };

  const handleSave = async (targetDurum: PinStatus) => {
    if (isRecordingVoice) {
      stopVoiceRecording();
    }
    if (!rawText.trim() && !baslik.trim() && attachedPhotos.length === 0) return;

    // Request notification permission on first reminder save (Aşama 2 — #6)
    if (
      hatirlatmaDk !== null &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore
      }
    }

    if (!hasParsedPreview && targetDurum === 'gelen_kutusu') {
      const nowIso = new Date().toISOString();
      const textToUse = (rawText || voiceTranscript).trim();
      const localParsed = deterministicParseTurkishCommand(textToUse, nowIso);
      const localPlace =
        localParsed.konum_turu === 'fiziksel'
          ? matchFallbackIstanbulPlace(localParsed.konum_metni)
          : null;
      const pin: PinItem = {
        id: `pin-${Date.now()}`,
        tip: localParsed.tip,
        emoji: '📥',
        baslik:
          localParsed.baslik ||
          textToUse ||
          (attachedPhotos.length > 0 ? 'Fotoğraflı Not' : 'Yeni Kayıt'),
        durum: 'gelen_kutusu',
        olusturma: nowIso,
        guncelleme: nowIso,
        tamamlanma: null,
        zaman: {
          baslangic: localParsed.baslangic,
          bitis: localParsed.bitis,
          tum_gun: localParsed.tum_gun,
        },
        konum: {
          tur: localParsed.konum_turu,
          metin: localPlace?.displayName || localParsed.konum_metni,
          koordinat: localPlace?.location,
          place_id: localPlace?.placeId,
          baglanti_url: localParsed.baglanti_url || undefined,
        },
        kisiler: localParsed.kisiler,
        etiketler: localParsed.etiketler,
        oncelik: localParsed.oncelik,
        not: '',
        not_bloklari: [{ id: `blk-${Date.now()}`, tip: 'paragraf', icerik: '' }],
        fotograflar: attachedPhotos,
        geri_sayim: {
          goster: false,
          baslangic: null,
        },
        hatirlatma_dk: null,
        tekrar: localParsed.rrule
          ? { rrule: localParsed.rrule, istisnalar: {} }
          : null,
        rrule: localParsed.rrule || null,
        tekrar_istisnalari: {},
        ham_metin: textToUse || null,
        kaynak: 'palet',
        belirsizlikler: localParsed.belirsizlikler,
      };
      await onSavePin(pin, false);
      onClose();
      return;
    }

    const pin = buildPinFromCurrentState(targetDurum);
    const shouldFly =
      targetDurum === 'aktif' &&
      pin.konum.tur === 'fiziksel' &&
      Boolean(pin.konum.koordinat);
    await onSavePin(pin, shouldFly);
    onClose();
  };

  const handleInputKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      await handleSave('gelen_kutusu');
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!hasParsedPreview) {
        await handleAnalyzeCommand();
      } else {
        await handleSave('aktif');
      }
    }
  };

  const handleManualLocationLookup = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setKonumTuru('yok');
      setKonumMetni('');
      setPlaceMatch(null);
      setLocationNotFound(false);
      setEditingBadge(null);
      return;
    }

    if (/^https?:\/\//i.test(trimmed) || /zoom|meet|teams/i.test(trimmed)) {
      setKonumTuru('cevrimici');
      setKonumMetni('Çevrim İçi Toplantı');
      if (/^https?:\/\//i.test(trimmed)) setBaglantiUrl(trimmed);
      setPlaceMatch(null);
      setLocationNotFound(false);
      setEditingBadge(null);
      return;
    }

    setIsSearchingPlace(true);
    try {
      const resp = await fetch('/api/places-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = await resp.json();
      const matchedPlace: PlaceMatchResult | undefined = data?.place;
      if (matchedPlace?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (matchedPlace && matchedPlace.matched && matchedPlace.location) {
        setKonumTuru('fiziksel');
        setKonumMetni(matchedPlace.displayName || trimmed);
        setPlaceMatch(matchedPlace);
        setLocationNotFound(false);
      } else {
        setKonumTuru('fiziksel');
        setKonumMetni(trimmed);
        setPlaceMatch(null);
        setLocationNotFound(true);
      }
    } catch {
      const fb = matchFallbackIstanbulPlace(trimmed);
      if (fb) {
        setKonumTuru('fiziksel');
        setKonumMetni(fb.displayName || trimmed);
        setPlaceMatch(fb);
        setLocationNotFound(false);
      } else {
        setKonumTuru('fiziksel');
        setKonumMetni(trimmed);
        setPlaceMatch(null);
        setLocationNotFound(true);
      }
    } finally {
      setIsSearchingPlace(false);
      setEditingBadge(null);
    }
  };

  if (!isOpen) return null;

  const typeMeta = getPinTypeMeta(tip);
  const priorityMeta = getPriorityMeta(oncelik);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-[2px] md:pt-[10vh] transition-opacity duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          handleFilesSelected(e.dataTransfer.files);
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Zihinex Hızlı Ekleme Komut Paleti"
        className={`w-full h-full md:h-auto md:max-h-[84vh] md:max-w-[680px] bg-[#FBFBFA] dark:bg-[#202020] md:rounded-[6px] border shadow-xl flex flex-col overflow-hidden transition-all duration-150 ${
          isDraggingOver
            ? 'border-[#2383E2] ring-2 ring-[#2383E2]/30'
            : 'border-[#E9E9E7] dark:border-[#2F2F2F]'
        }`}
      >
        {/* Top Input Row */}
        <div className="px-4 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-[#787774] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            maxLength={300}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setVoiceTranscript(e.target.value);
              if (hasParsedPreview) {
                setHasParsedPreview(false);
              }
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Yarın 17:00 Moda'da görüşme #iş !acil veya mikrofonla konuşun..."
            className="w-full bg-transparent text-[15px] text-[#37352F] dark:text-[#EDEDEC] placeholder-[#787774]/70 focus:outline-none"
          />

          {/* Voice Input Button (Aşama 4 — #11) */}
          {speechSupported ? (
            <button
              type="button"
              onClick={() => {
                if (isRecordingVoice) {
                  stopVoiceRecording();
                } else {
                  startVoiceRecording();
                }
              }}
              title={
                isRecordingVoice
                  ? 'Ses kaydını durdur'
                  : 'Sesle yaz (Türkçe Web Speech API)'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium border transition-colors shrink-0 ${
                isRecordingVoice
                  ? 'bg-[#FDEBEC] text-[#D44C47] border-[#F8D3D5] dark:bg-[#422325] dark:text-[#F28B82]'
                  : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] border-[#E9E9E7] dark:border-[#3D3D3B] hover:bg-[#EFEFED]'
              }`}
            >
              {isRecordingVoice ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#D44C47] animate-ping" />
                  <Square className="w-3 h-3 fill-current" />
                  <span>Durdur</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-[#2383E2]" />
                  <span className="hidden sm:inline">Sesli</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowVoicePanel(true);
                setVoiceWarning('Bu tarayıcı sesli girişi desteklemiyor');
              }}
              title="Bu tarayıcı sesli girişi desteklemiyor"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] text-[#787774] bg-[#F7F7F5] dark:bg-[#2C2C2B] border border-[#E9E9E7] dark:border-[#3D3D3B] shrink-0"
            >
              <MicOff className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Photo Attach Button (Aşama 5 — #12) */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            onChange={(e) => {
              if (e.target.files) handleFilesSelected(e.target.files);
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={isCompressingPhoto}
            title="Fotoğraf ekle (mobilde kamera, masaüstünde dosya veya sürükle-bırak)"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] border border-[#E9E9E7] dark:border-[#3D3D3B] hover:bg-[#EFEFED] shrink-0"
          >
            {isCompressingPhoto ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2383E2]" />
            ) : (
              <Camera className="w-3.5 h-3.5 text-[#787774]" />
            )}
            <span className="hidden sm:inline">Fotoğraf ekle</span>
          </button>

          {/* Notebook Page Scanner Trigger (Aşama 5 — #13) */}
          {onOpenNotebookScanner && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNotebookScanner();
              }}
              title="El yazısı defter sayfasını tara ve görevleri çıkar"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] border border-[#D3E7F2] dark:border-[#2C485C] hover:opacity-90 shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Defter tara</span>
            </button>
          )}

          {isParsing && (
            <Loader2 className="w-4 h-4 text-[#2383E2] animate-spin shrink-0" />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-[6px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Voice Recording & Editable Preview Box (Aşama 4 — #11) */}
        {(showVoicePanel || isRecordingVoice || voiceWarning) && (
          <div className="px-4 py-3 bg-[#F7F7F5] dark:bg-[#262625] border-b border-[#E9E9E7] dark:border-[#2F2F2F] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#37352F] dark:text-[#EDEDEC]">
                {isRecordingVoice ? (
                  <>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FDEBEC] text-[#D44C47] text-[11px] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#D44C47] animate-pulse" />
                      Dinleniyor (tr-TR)...
                    </span>
                    <div className="flex items-end gap-0.5 h-3">
                      <span className="w-1 h-2 bg-[#D44C47] animate-pulse rounded" />
                      <span className="w-1 h-3 bg-[#D44C47] animate-bounce rounded" />
                      <span className="w-1 h-1.5 bg-[#D44C47] animate-pulse rounded" />
                    </div>
                  </>
                ) : (
                  <span className="text-[#787774]">
                    Sesli Giriş Metin Önizlemesi (düzenleyebilirsiniz)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {isRecordingVoice ? (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#D44C47] text-white text-xs font-medium hover:opacity-90"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Durdur</span>
                  </button>
                ) : (
                  speechSupported && (
                    <button
                      type="button"
                      onClick={startVoiceRecording}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC]"
                    >
                      <Mic className="w-3 h-3 text-[#2383E2]" />
                      <span>Tekrar Konuş</span>
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={!voiceTranscript.trim() || isParsing}
                  onClick={() => handleAnalyzeCommand(voiceTranscript)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-[#2383E2] text-white text-xs font-medium hover:opacity-95 disabled:opacity-40"
                >
                  {isParsing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>Alanları doldur</span>
                </button>
              </div>
            </div>

            {voiceWarning ? (
              <div className="px-3 py-2 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{voiceWarning}</span>
              </div>
            ) : (
              <textarea
                rows={2}
                value={voiceTranscript}
                onChange={(e) => {
                  setVoiceTranscript(e.target.value);
                  setRawText(e.target.value);
                }}
                placeholder="Konuştuğunuz metin burada görünür. Kayıt bitince metni düzeltebilir ve 'Alanları doldur' butonuna basabilirsiniz..."
                className="w-full px-3 py-2 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
              />
            )}
          </div>
        )}

        {/* Attached Photos Preview Strip (Aşama 5 — #12) */}
        {attachedPhotos.length > 0 && (
          <div className="px-4 py-2.5 bg-[#F7F7F5] dark:bg-[#262625] border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center gap-2.5 overflow-x-auto">
            <span className="text-[11px] font-medium text-[#787774] shrink-0 flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5" />
              Eklenen Fotoğraflar ({attachedPhotos.length}):
            </span>
            {attachedPhotos.map((ph) => (
              <div
                key={ph.id}
                className="relative group w-12 h-12 rounded-[5px] overflow-hidden border border-[#E9E9E7] dark:border-[#3D3D3B] shrink-0 bg-black/5"
              >
                <img
                  src={ph.veri_url}
                  alt="Eklenen fotoğraf"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setAttachedPhotos((prev) =>
                      prev.filter((item) => item.id !== ph.id)
                    )
                  }
                  className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity"
                  title="Fotoğrafı kaldır"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Parsed Interactive Badges Preview */}
        {hasParsedPreview ? (
          <div className="p-4 space-y-4 overflow-y-auto">
            {/* Editable Clean Title / Ders Adı */}
            <div>
              <label className="block text-[11px] text-[#787774] mb-1">
                {tip === 'sinav'
                  ? 'Ders Adı (Başlık)'
                  : 'Ayrıştırılan Başlık (düzenlemek için tıklayın)'}
              </label>
              <input
                type="text"
                value={baslik}
                onChange={(e) => setBaslik(e.target.value)}
                placeholder={
                  tip === 'sinav'
                    ? 'Ör: İstatistik Vizesi veya Diferansiyel Denklemler Finali'
                    : 'Başlık...'
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSave('aktif');
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    onClose();
                  }
                }}
                className="w-full px-2.5 py-1.5 rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#2F2F2F] text-[15px] font-semibold text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2]"
              />
            </div>

            {/* Aşama C Madde 12: Dedicated Sınav Fields when tip === 'sinav' */}
            {tip === 'sinav' && (
              <div className="p-3 rounded-[6px] bg-[#F3EEF9]/45 dark:bg-[#2F243A]/40 border border-[#E1D5F2] dark:border-[#4A385C] space-y-2.5">
                <div className="text-[11px] font-semibold text-[#6940A5] dark:text-[#B794F4] flex items-center justify-between">
                  <span>🎓 Sınav Detayları</span>
                  <span>Sayaç ve hatırlatmalar otomatik açık</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#787774] mb-1">
                      Sınav Yeri (Harita / Google Places)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={konumMetni}
                        onChange={(e) => {
                          setKonumMetni(e.target.value);
                          if (e.target.value.trim()) {
                            setKonumTuru('fiziksel');
                          }
                        }}
                        onBlur={() => {
                          if (konumMetni.trim() && !placeMatch?.matched) {
                            handleManualLocationLookup(konumMetni);
                          }
                        }}
                        placeholder="Ör: İTÜ Ayazağa Kampüsü"
                        className="w-full px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#787774] mb-1">
                      Salon / Amfi (serbest metin)
                    </label>
                    <input
                      type="text"
                      value={salonAmfi}
                      onChange={(e) => setSalonAmfi(e.target.value)}
                      placeholder="Ör: B-204 Amfisi"
                      className="w-full px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#787774] mb-1">
                      Sınav Başlangıç Tarihi & Saati
                    </label>
                    <input
                      type="datetime-local"
                      value={baslangic ? baslangic.slice(0, 16) : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBaslangic(val ? `${val}:00+03:00` : null);
                      }}
                      className="w-full px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#787774] mb-1">
                      Sınav Bitiş Saati (opsiyonel)
                    </label>
                    <input
                      type="datetime-local"
                      value={bitis ? bitis.slice(0, 16) : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBitis(val ? `${val}:00+03:00` : null);
                      }}
                      className="w-full px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC] tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Interactive Clickable Badges */}
            <div>
              <div className="text-[11px] text-[#787774] mb-2">
                Ayrıştırılan Alanlar (değiştirmek için rozete tıklayın — siz
                &ldquo;Kaydet&rdquo; demeden kaydedilmez)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Type Selector Badges */}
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
                  const isSelected = tip === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleSelectPinType(t)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                        isSelected
                          ? `${m.bgLight} ${m.textLight} ${m.borderLight}`
                          : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#787774] border-[#E9E9E7] dark:border-[#3D3D3B] hover:text-[#37352F]'
                      }`}
                    >
                      <span>{m.defaultEmoji}</span>
                      <span>{m.label}</span>
                    </button>
                  );
                })}

                {/* Date-Time Badge */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingBadge(editingBadge === 'tarih' ? null : 'tarih');
                    setTempInputValue(
                      baslangic ? baslangic.slice(0, 16) : ''
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                    hasPastDate || hasInvalidRange
                      ? 'bg-[#FDEBEC] text-[#D44C47] border-[#F8D3D5] dark:bg-[#422325] dark:text-[#F28B82]'
                      : belirsizlikler.some((b) =>
                          b.toLocaleLowerCase('tr-TR').includes('saat')
                        )
                      ? 'bg-[#FAEBDD] text-[#D9730D] border-[#F2D9C2] dark:bg-[#42301B] dark:text-[#F6AD55]'
                      : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] border-[#E9E9E7] dark:border-[#3D3D3B]'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    {formatTurkishDateTime(baslangic, tumGun, bitis)}
                  </span>
                </button>

                {/* Location Badge */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingBadge(editingBadge === 'konum' ? null : 'konum');
                    setTempInputValue(konumMetni || baglantiUrl);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                    locationNotFound
                      ? 'bg-[#FDEBEC] text-[#D44C47] border-[#F8D3D5] dark:bg-[#422325] dark:text-[#F28B82]'
                      : konumTuru === 'fiziksel'
                      ? 'bg-[#EDF3EC] text-[#448361] border-[#D8E8D6] dark:bg-[#223527] dark:text-[#7CC39B]'
                      : konumTuru === 'cevrimici'
                      ? 'bg-[#E7F3F8] text-[#2383E2] border-[#D3E7F2] dark:bg-[#1E3240] dark:text-[#6EB5FF]'
                      : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#787774] border-[#E9E9E7] dark:border-[#3D3D3B]'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {locationNotFound
                      ? `Konum bulunamadı (${konumMetni || 'Seç'})`
                      : konumTuru === 'cevrimici'
                      ? `🔗 ${konumMetni || 'Çevrim İçi'}`
                      : konumMetni
                      ? salonAmfi.trim()
                        ? `${konumMetni} · ${salonAmfi.trim()}`
                        : konumMetni
                      : 'Konum ekle'}
                  </span>
                </button>

                {/* People Badge */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingBadge(
                      editingBadge === 'kisiler' ? null : 'kisiler'
                    );
                    setTempInputValue(kisiler.join(', '));
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                >
                  <User className="w-3.5 h-3.5 text-[#787774]" />
                  <span>
                    {kisiler.length > 0 ? kisiler.join(', ') : 'Kişi ekle'}
                  </span>
                </button>

                {/* Tags Badge */}
                <button
                  type="button"
                  onClick={() => {
                    setEditingBadge(
                      editingBadge === 'etiketler' ? null : 'etiketler'
                    );
                    setTempInputValue(etiketler.join(', '));
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                >
                  <Hash className="w-3.5 h-3.5 text-[#787774]" />
                  <span>
                    {etiketler.length > 0
                      ? etiketler.map((t) => `#${t}`).join(' · ')
                      : 'Etiket ekle'}
                  </span>
                </button>

                {/* Priority Badge */}
                {priorityMeta && (
                  <button
                    type="button"
                    onClick={() =>
                      setOncelik(
                        oncelik === 'P1' ? 'P2' : oncelik === 'P2' ? 'P3' : 'P1'
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${priorityMeta.bgClass} ${priorityMeta.textClass} ${priorityMeta.borderClass}`}
                  >
                    <span>{priorityMeta.label}</span>
                  </button>
                )}

                {/* Recurrence (Tekrarla ↻) Badge (Madde 2 & 3) */}
                <button
                  type="button"
                  onClick={() =>
                    setEditingBadge(
                      editingBadge === 'tekrar' ? null : 'tekrar'
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                    rrule
                      ? 'bg-[#E7F3F8] text-[#2383E2] border-[#D3E7F2] dark:bg-[#1E3240] dark:text-[#6EB5FF]'
                      : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#787774] border-[#E9E9E7] dark:border-[#3D3D3B]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>
                    {rrule
                      ? `↻ ${formatRRuleTurkishSummary(rrule, baslangic, tumGun)}`
                      : 'Tekrarla'}
                  </span>
                </button>

                {/* ⏳ Sayaç Toggle Badge (Aşama C Madde 12) */}
                <button
                  type="button"
                  disabled={!baslangic}
                  onClick={() => setGeriSayimGoster(!geriSayimGoster)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                    !baslangic
                      ? 'opacity-40 cursor-not-allowed bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#787774] border-[#E9E9E7]'
                      : geriSayimGoster
                      ? 'bg-[#E7F3F8] text-[#2383E2] border-[#D3E7F2] dark:bg-[#1E3240] dark:text-[#6EB5FF]'
                      : 'bg-[#F7F7F5] dark:bg-[#2C2C2B] text-[#787774] border-[#E9E9E7] dark:border-[#3D3D3B]'
                  }`}
                >
                  <span>⏳</span>
                  <span>
                    {geriSayimGoster ? 'Sayaç: Açık' : 'Sayaç: Kapalı'}
                  </span>
                </button>
              </div>

              {/* Renk Seçici (9 renk yuvarlağı + Varsayılan) */}
              <div className="mt-3 pt-2.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs text-[#787774] mr-1">
                  <Palette className="w-3.5 h-3.5" />
                  <span>Renk:</span>
                </span>
                {(() => {
                  const defaultKey = getDefaultPinColorForType(tip);
                  const defaultMeta = PIN_COLOR_PALETTE[defaultKey];
                  const isDefaultSelected =
                    colorSource !== 'user' || !color;
                  return (
                    <button
                      type="button"
                      aria-label={`Varsayılan (${defaultMeta.label})`}
                      title={`Varsayılan (${defaultMeta.label})`}
                      onClick={() => {
                        setColor(null);
                        setColorSource('auto');
                      }}
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-xs font-medium border transition-colors ${
                        isDefaultSelected
                          ? 'bg-[#F1F1EF] dark:bg-[#2C2C2B] text-[#37352F] dark:text-[#EDEDEC] border-[#37352F]/40 dark:border-[#EDEDEC]/40'
                          : 'border-transparent text-[#787774] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B]'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${defaultMeta.dotClass}`}
                      />
                      <span>Varsayılan</span>
                    </button>
                  );
                })()}
                {PIN_COLOR_LIST.map((c) => {
                  const isSelected = colorSource === 'user' && color === c.key;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-label={c.label}
                      title={c.label}
                      onClick={() => {
                        setColor(c.key);
                        setColorSource('user');
                      }}
                      className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2] ${
                        c.dotClass
                      } ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-[#37352F] dark:ring-[#EDEDEC] dark:ring-offset-[#202020] scale-110'
                          : 'opacity-80 hover:opacity-100 hover:scale-110'
                      }`}
                    >
                      {isSelected && (
                        <Check className="w-3 h-3 text-white stroke-[3]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inline Badge Editor Popover */}
            {editingBadge === 'tarih' && (
              <div className="p-3 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] flex flex-wrap items-center gap-2">
                <Clock className="w-4 h-4 text-[#787774]" />
                <input
                  type="datetime-local"
                  value={tempInputValue}
                  onChange={(e) => setTempInputValue(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (tempInputValue) {
                      const iso = `${tempInputValue}:00+03:00`;
                      setBaslangic(iso);
                      setHasPastDate(
                        new Date(iso).getTime() < Date.now() - 60000
                      );
                    } else {
                      setBaslangic(null);
                      setGeriSayimGoster(false);
                    }
                    setEditingBadge(null);
                  }}
                  className="px-3 py-1 text-xs font-medium rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]"
                >
                  Uygula
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBaslangic(null);
                    setBitis(null);
                    setGeriSayimGoster(false);
                    setHasPastDate(false);
                    setEditingBadge(null);
                  }}
                  className="px-2.5 py-1 text-xs text-[#787774] hover:text-[#D44C47]"
                >
                  Tarihi Kaldır
                </button>
              </div>
            )}

            {editingBadge === 'konum' && (
              <div className="p-3 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#787774] shrink-0" />
                <input
                  type="text"
                  value={tempInputValue}
                  onChange={(e) => setTempInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleManualLocationLookup(tempInputValue);
                    }
                  }}
                  placeholder="İstanbul mekan adı (ör. Moda İskelesi) veya Meet linki"
                  className="flex-1 px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC]"
                />
                <button
                  type="button"
                  disabled={isSearchingPlace}
                  onClick={() => handleManualLocationLookup(tempInputValue)}
                  className="px-3 py-1 text-xs font-medium rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]"
                >
                  {isSearchingPlace ? 'Aranıyor...' : 'Places ile Doğrula'}
                </button>
              </div>
            )}

            {editingBadge === 'kisiler' && (
              <div className="p-3 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] flex items-center gap-2">
                <User className="w-4 h-4 text-[#787774] shrink-0" />
                <input
                  type="text"
                  value={tempInputValue}
                  onChange={(e) => setTempInputValue(e.target.value)}
                  placeholder="Virgülle ayırarak kişiler (ör. Pelin, Mert)"
                  className="flex-1 px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setKisiler(
                      tempInputValue
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    );
                    setEditingBadge(null);
                  }}
                  className="px-3 py-1 text-xs font-medium rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]"
                >
                  Uygula
                </button>
              </div>
            )}

            {editingBadge === 'etiketler' && (
              <div className="p-3 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] flex items-center gap-2">
                <Hash className="w-4 h-4 text-[#787774] shrink-0" />
                <input
                  type="text"
                  value={tempInputValue}
                  onChange={(e) => setTempInputValue(e.target.value)}
                  placeholder="Etiketler (Türkçe karakter destekli: iş, çalışma, ödev, fotoğraf)"
                  className="flex-1 px-2.5 py-1 text-xs rounded-[6px] bg-white dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] text-[#37352F] dark:text-[#EDEDEC]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setEtiketler(
                      tempInputValue
                        .split(',')
                        .map((s) => s.replace(/^#/, '').trim())
                        .filter(Boolean)
                    );
                    setEditingBadge(null);
                  }}
                  className="px-3 py-1 text-xs font-medium rounded-[6px] bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]"
                >
                  Uygula
                </button>
              </div>
            )}

            {editingBadge === 'tekrar' && (
              <RecurrencePicker
                rrule={rrule}
                baslangicIso={baslangic}
                tumGun={tumGun}
                onChange={(nextRRule) => {
                  setRrule(nextRRule);
                  if (nextRRule && !baslangic) {
                    const now = new Date();
                    const istMs = now.getTime() + 3 * 3600 * 1000;
                    const d = new Date(istMs);
                    const pad = (n: number) => String(n).padStart(2, '0');
                    setBaslangic(
                      `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
                        d.getUTCDate()
                      )}T09:00:00+03:00`
                    );
                  }
                }}
                compact
              />
            )}

            {/* Ambiguities & Validation Warnings */}
            {(belirsizlikler.length > 0 || uyarilar.length > 0 || parseError) && (
              <div className="space-y-1.5">
                {belirsizlikler.map((b, idx) => (
                  <div
                    key={`bel-${idx}`}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-xs"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Belirsizlik: {b}</span>
                  </div>
                ))}
                {uyarilar.map((u, idx) => (
                  <div
                    key={`uyr-${idx}`}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#FDEBEC] dark:bg-[#422325] text-[#D44C47] dark:text-[#F28B82] text-xs"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Uyarı: {u}</span>
                  </div>
                ))}
                {parseError && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] text-xs">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{parseError}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Quick Examples when empty or typing */
          <div className="p-4 space-y-2.5 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-[#787774]">
                Örnek Türkçe Komutlar (denemek için tıklayın veya mikrofonla konuşun)
              </div>
              <button
                type="button"
                onClick={() => handleSelectPinType('sinav')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#F3EEF9] dark:bg-[#2F243A] text-[#6940A5] dark:text-[#B794F4] border border-[#E1D5F2] dark:border-[#4A385C] text-xs font-medium hover:opacity-90"
              >
                <span>🎓</span>
                <span>Sınav Ekle</span>
              </button>
            </div>
            <div className="space-y-1">
              {EXAMPLE_COMMANDS.map((cmd, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setRawText(cmd);
                    setVoiceTranscript(cmd);
                    handleAnalyzeCommand(cmd);
                  }}
                  className="w-full text-left px-3 py-2 rounded-[6px] text-xs text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] transition-colors flex items-center justify-between group"
                >
                  <span className="truncate">{cmd}</span>
                  <span className="text-[11px] text-[#787774] opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2">
                    Alanları doldur ↵
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-auto px-4 py-3 bg-[#F7F7F5] dark:bg-[#191919] border-t border-[#E9E9E7] dark:border-[#2F2F2F] flex flex-wrap items-center justify-between gap-2 text-xs text-[#787774]">
          <div className="flex items-center gap-2.5">
            <span>
              <strong className="font-medium text-[#37352F] dark:text-[#EDEDEC]">
                Enter
              </strong>{' '}
              {hasParsedPreview ? 'Kaydet' : 'Alanları doldur'}
            </span>
            <span>·</span>
            <span>
              <strong className="font-medium text-[#37352F] dark:text-[#EDEDEC]">
                Shift+Enter
              </strong>{' '}
              Gelen Kutusu
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={
                !rawText.trim() &&
                !baslik.trim() &&
                attachedPhotos.length === 0
              }
              onClick={() => handleSave('gelen_kutusu')}
              className="px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#323230] disabled:opacity-40 transition-colors"
            >
              Sonra Düzenle
            </button>

            {hasParsedPreview ? (
              <button
                type="button"
                onClick={() => handleSave('aktif')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] font-medium hover:opacity-90 transition-opacity"
              >
                <span>Kaydet</span>
                <CornerDownLeft className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!rawText.trim() || isParsing}
                onClick={() => handleAnalyzeCommand()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-[#2383E2] text-white font-medium disabled:opacity-40 hover:opacity-90 transition-opacity"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Alanları doldur</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
