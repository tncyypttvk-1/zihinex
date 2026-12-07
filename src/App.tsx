import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Code,
  ExternalLink,
  FolderTree,
  Hash,
  Image as ImageIcon,
  Inbox,
  Map as MapIcon,
  Moon,
  MoreHorizontal,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  SkipForward,
  Sparkles,
  Star,
  Sun,
  Timer,
  Trash2,
  X,
  Dumbbell,
} from 'lucide-react';
import {
  ActiveView,
  AppSettings,
  PinItem,
  PinPhoto,
  RecurrenceEditScope,
  TagTreeNode,
  ThemeMode,
  UndoAction,
} from './types/zihinex';
import {
  createIcsExport,
  deletePinFromDb,
  loadAllPins,
  loadSettings,
  loadUserProgram,
  loadWorkoutProgram,
  loadYetkinlikDurumu,
  replaceAllPinsInDb,
  savePin,
  saveSettings,
  saveUserProgram,
  saveWorkoutProgram,
  saveYetkinlikDurumu,
} from './lib/db';
import {
  UserProgram,
  aktifHaftaBul,
  haftaIlerlemesi,
  varsayilanProgram,
} from './lib/userProgram';
import {
  YetkinlikDurumuState,
  varsayilanYetkinlikDurumu,
} from './lib/yetkinlikler';
import {
  VARSAYILAN_ANTRENMAN,
  WorkoutProgram,
  sonKayit,
} from './lib/workoutProgram';
import {
  buildReminderHistoryKey,
  computeItemCountdown,
  CountdownReminderPreset,
  formatYaklasanlarSummary,
  getActiveCountdowns,
  getRemindersForPreset,
  getStrictlyActiveCountdowns,
  groupCountdownsForYaklasanlar,
  isPinCountdownEnabled,
  updateCountdownState,
  useGlobalTick,
} from './lib/countdown';
import {
  buildTagTree,
  formatPinLocationDisplay,
  formatTodaySummaryParts,
  formatTurkishDateTime,
  getFlatTagList,
  getPinColorMeta,
  getPinTypeMeta,
  getPriorityMeta,
  getVisiblePinTags,
  isGoogleSourcePin,
  isOverdueTask,
  toAsciiTagKey,
} from './lib/formatters';
import {
  expandPinsByDateRange,
  expandPinsForTodayView,
  formatDateKeyTurkish,
  formatRRuleTurkishSummary,
  getPinExceptions,
  getPinRRule,
  isRecurringPin,
  preparePinsForMainMap,
  terminateRRuleBeforeDate,
  toIstanbulDateKey,
} from './lib/recurrence';
import { CommandPalette } from './components/CommandPalette';
import { MapCanvas } from './components/MapCanvas';
import { SidePeekPanel } from './components/SidePeekPanel';
import { CalendarView } from './components/CalendarView';
import { CountdownWindow } from './components/CountdownWindow';
import { BackupModal, BackupModalTab } from './components/BackupModal';
import { applyZihinexTheme, getThemeById, KLASIK_ID } from './lib/themes';
import { GoogleCalendarModal } from './components/GoogleCalendarModal';
import { PhotoLightboxModal } from './components/PhotoLightboxModal';
import { NotebookScannerModal } from './components/NotebookScannerModal';
import { RecurrenceScopeModal } from './components/RecurrenceScopeModal';
import { SelectFromCalendarModal } from './components/SelectFromCalendarModal';
import { InboxView } from './components/InboxView';
import { AsistanView } from './components/AsistanView';
import { AiEngTodayCard } from './components/AiEngTodayCard';
import { WorkoutTodayCard } from './components/WorkoutTodayCard';
import {
  GmailMessageItem,
  convertGmailMessageToPinItem,
  fetchGmailInboxMessages,
  fetchGmailProfile,
} from './lib/gmail';
import {
  fetchGoogleCalendarEventsAsPins,
  googleSignIn,
  initAuth,
  logoutGoogle,
  mergeGoogleSyncedPin,
} from './lib/googleCalendar';
import { User } from 'firebase/auth';

function stripTransientPinFields(pin: PinItem): PinItem {
  const copy = { ...pin };
  delete copy._tekrar_tarihi;
  delete copy._orijinal_pin_id;
  delete copy._sonraki_tekrar_metni;
  delete copy._bugun_sirasi;
  return copy;
}

const HierarchicalTagBranch: React.FC<{
  node: TagTreeNode;
  selectedTag: string | null;
  favoriteTags: string[];
  onSelectTag: (tagPath: string | null) => void;
  onToggleFavorite: (tagPath: string) => void;
  depth?: number;
}> = ({
  node,
  selectedTag,
  favoriteTags,
  onSelectTag,
  onToggleFavorite,
  depth = 0,
}) => {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = node.children.length > 0;
  const isSelected =
    selectedTag !== null &&
    toAsciiTagKey(selectedTag) === toAsciiTagKey(node.fullPath);
  const isFav = favoriteTags.some(
    (f) => toAsciiTagKey(f) === toAsciiTagKey(node.fullPath)
  );

  return (
    <div>
      <div
        className={`group flex items-center justify-between px-2 py-1 rounded-[6px] text-xs cursor-pointer transition-colors ${
          isSelected
            ? 'bg-[#E7F3F8] text-[#2383E2] dark:bg-[#1E3240] dark:text-[#6EB5FF] font-medium'
            : 'text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]'
        }`}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        onClick={() => onSelectTag(isSelected ? null : node.fullPath)}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(!expanded);
              }}
              className="p-0.5 text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
            >
              {expanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
            </button>
          ) : (
            <Hash className="w-3 h-3 text-[#787774] shrink-0" />
          )}
          <span className="truncate">{node.name}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(node.fullPath);
            }}
            title={isFav ? 'Favorilerden çıkar' : 'Favori etiketlere ekle (en fazla 5)'}
            className={`p-0.5 rounded transition-opacity ${
              isFav
                ? 'text-[#D9730D] opacity-100'
                : 'text-[#787774] opacity-0 group-hover:opacity-100 hover:text-[#D9730D]'
            }`}
          >
            <Star
              className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`}
            />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-[#787774]">
            {node.count}
          </span>
        </div>
      </div>

      {hasChildren && expanded && (
        <div className="mt-0.5 space-y-0.5">
          {node.children.map((child) => (
            <HierarchicalTagBranch
              key={child.fullPath}
              node={child}
              selectedTag={selectedTag}
              favoriteTags={favoriteTags}
              onSelectTag={onSelectTag}
              onToggleFavorite={onToggleFavorite}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface ActiveReminderToast {
  pinId: string;
  occurrenceDateKey?: string;
  baslik: string;
  konumMetni?: string;
  hatirlatmaDk: number;
}

export default function App() {
  const nowMs = useGlobalTick();

  const [pins, setPins] = useState<PinItem[]>([]);
  const pinsRef = useRef<PinItem[]>([]);
  pinsRef.current = pins;
  const [userProgram, setUserProgram] = useState<UserProgram>(varsayilanProgram);
  const userProgramRef = useRef<UserProgram>(userProgram);
  userProgramRef.current = userProgram;
  const [yetkinlikDurumu, setYetkinlikDurumu] = useState<YetkinlikDurumuState>(
    varsayilanYetkinlikDurumu
  );
  const yetkinlikDurumuRef = useRef<YetkinlikDurumuState>(yetkinlikDurumu);
  yetkinlikDurumuRef.current = yetkinlikDurumu;
  const [workoutProgram, setWorkoutProgram] = useState<WorkoutProgram>(
    VARSAYILAN_ANTRENMAN
  );
  const [asistanEditFocusSignal, setAsistanEditFocusSignal] = useState<{
    section: 'program' | 'workout';
    ts: number;
  } | null>(null);
  const [workoutForceExpandTick, setWorkoutForceExpandTick] = useState(0);
  const [calendarWorkoutDetail, setCalendarWorkoutDetail] = useState<{
    dayId: string;
    dateKey: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [settings, setSettings] = useState<AppSettings>({
    tema: 'otomatik',
    son_yedek_tarihi: new Date().toISOString(),
    geri_sayim_penceresi_acik: false,
    kenar_cubugu_dar: false,
    favori_etiketler: ['iş', 'çalışma', 'ödev'],
  });

  // Requirement #5: "Tekrarlananları göster" filter toggle on Harita tab
  const [showRecurringOnMap, setShowRecurringOnMap] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('zihinex_harita_tekrarlayan_goster');
      return saved !== 'false';
    } catch {
      return true;
    }
  });

  const handleToggleShowRecurringOnMap = useCallback(() => {
    setShowRecurringOnMap((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('zihinex_harita_tekrarlayan_goster', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Aşama 3 (#9): Bugün Filter ("tumu" vs "yaklasanlar") & Collapsible Tag Tree
  const [todayFilter, setTodayFilter] = useState<'tumu' | 'yaklasanlar'>('tumu');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAllTagsExpanded, setIsAllTagsExpanded] = useState(false);

  // Aşama 2 (#4): Active Snooze ("Ertele") menu state per card
  const [openSnoozePinId, setOpenSnoozePinId] = useState<string | null>(null);
  const [openCountdownMenuKey, setOpenCountdownMenuKey] = useState<string | null>(null);
  const [customSnoozePinId, setCustomSnoozePinId] = useState<string | null>(
    null
  );
  const [customSnoozeValue, setCustomSnoozeValue] = useState('');

  // Aşama 5 (#12, #13): Lightbox & Notebook Scanner Modals
  const [lightboxState, setLightboxState] = useState<{
    pinId: string;
    photo: PinPhoto;
  } | null>(null);
  const [notebookScannerState, setNotebookScannerState] = useState<{
    isOpen: boolean;
    initialPhoto?: PinPhoto | null;
    sourcePinId?: string | null;
  }>({ isOpen: false, initialPhoto: null, sourcePinId: null });

  const [activeView, setActiveView] = useState<ActiveView>('asistan');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [selectedOccurrenceDateKey, setSelectedOccurrenceDateKey] = useState<
    string | null
  >(null);
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    ts: number;
  } | null>(null);
  const [mapExternalSearchRequest, setMapExternalSearchRequest] = useState<{
    query: string;
    ts: number;
  } | null>(null);
  const [temporarilyRevealedMapPinId, setTemporarilyRevealedMapPinId] =
    useState<string | null>(null);

  // Requirement #8: Recurrence Scope Modal ("Sadece bu", "Bu ve sonrakiler", "Tümü")
  const [recurrenceModalState, setRecurrenceModalState] = useState<{
    isOpen: boolean;
    mode: 'edit' | 'delete';
    pin: PinItem;
    updatedPin?: PinItem;
    occurrenceDateKey: string;
  } | null>(null);

  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isSelectFromCalendarOpen, setIsSelectFromCalendarOpen] =
    useState(false);
  const [backupModalState, setBackupModalState] = useState<{
    isOpen: boolean;
    tab: BackupModalTab;
  }>({ isOpen: false, tab: 'tema' });
  const [isGoogleCalendarModalOpen, setIsGoogleCalendarModalOpen] =
    useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Google Workspace OAuth State
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Gmail State
  const [gmailMessages, setGmailMessages] = useState<GmailMessageItem[]>([]);
  const [gmailUserEmail, setGmailUserEmail] = useState<string | null>(null);
  const [isLoadingGmail, setIsLoadingGmail] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [convertedEmailIds, setConvertedEmailIds] = useState<Set<string>>(
    new Set()
  );

  // Aşama 2 (#5): 6-Second Undo Toast State
  const [lastUndoAction, setLastUndoAction] = useState<UndoAction | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Aşama 2 (#6): Active In-App Reminder Toast with "Ertele 10 dk" & "Tamamla"
  const [activeReminderToast, setActiveReminderToast] =
    useState<ActiveReminderToast | null>(null);
  const notifiedRemindersRef = useRef<Set<string>>(new Set());

  // Initialize Firebase Auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setNeedsAuth(true);
        setGmailMessages([]);
        setGmailUserEmail(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Listen to Google Maps Platform Quota Exceeded custom event
  useEffect(() => {
    const handleQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Load initial pins, settings, userProgram, yetkinlikDurumu and workoutProgram from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          loadedPins,
          loadedSettings,
          loadedUserProg,
          loadedWorkoutProg,
          loadedYetkinlik,
        ] = await Promise.all([
          loadAllPins(),
          loadSettings(),
          loadUserProgram(),
          loadWorkoutProgram(),
          loadYetkinlikDurumu(),
        ]);
        if (!mounted) return;
        setPins(loadedPins);
        setSettings(loadedSettings);
        setUserProgram(loadedUserProg);
        setWorkoutProgram(loadedWorkoutProg);
        setYetkinlikDurumu(loadedYetkinlik);
      } catch (err) {
        console.error('Veritabanı yükleme hatası:', err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleUpdateWorkoutProgram = useCallback(
    async (next: WorkoutProgram) => {
      setWorkoutProgram(next);
      await saveWorkoutProgram(next);
    },
    []
  );

  // Live calculation of daytime vs nighttime for 'otomatik' mode
  const effectiveTheme: 'acik' | 'koyu' = useMemo(() => {
    if (settings.tema === 'koyu') return 'koyu';
    if (settings.tema === 'acik') return 'acik';

    // 'otomatik': Gündüz (07:00–19:00) açık/beyaz tema, Gece (19:00–07:00) koyu/siyah tema
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Istanbul',
        hour: '2-digit',
        hour12: false,
      }).formatToParts(new Date(nowMs));
      const hourPart = parts.find((p) => p.type === 'hour');
      const hour = hourPart ? parseInt(hourPart.value, 10) : new Date(nowMs).getHours();
      return hour >= 7 && hour < 19 ? 'acik' : 'koyu';
    } catch {
      const hour = new Date(nowMs).getHours();
      return hour >= 7 && hour < 19 ? 'acik' : 'koyu';
    }
  }, [settings.tema, nowMs]);

  // Katalog teması seçiliyse onun modu (açık/koyu) geçerlidir; değilse klasik mod
  const catalogTheme = getThemeById(settings.tema_id);
  const isDarkTheme = catalogTheme ? catalogTheme.mode === 'dark' : effectiveTheme === 'koyu';

  // <html> üzerine dark sınıfı + katalog teması (data-zx-theme, --zx-* değişkenleri)
  useEffect(() => {
    if (isLoading) return; // IndexedDB yüklenene kadar main.tsx'teki önbellek teması kalsın
    applyZihinexTheme(settings.tema_id, effectiveTheme);
  }, [settings.tema_id, effectiveTheme, isLoading]);

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next = { ...settings, ...partial };
      setSettings(next);
      await saveSettings(next);
    },
    [settings]
  );

  // Aşama 3 (#9): Toggle favorite tag (max 5)
  const handleToggleFavoriteTag = useCallback(
    async (tagPath: string) => {
      const currentFavs = settings.favori_etiketler || [];
      const exists = currentFavs.some(
        (f) => toAsciiTagKey(f) === toAsciiTagKey(tagPath)
      );
      let nextFavs: string[];
      if (exists) {
        nextFavs = currentFavs.filter(
          (f) => toAsciiTagKey(f) !== toAsciiTagKey(tagPath)
        );
      } else {
        nextFavs = [tagPath, ...currentFavs].slice(0, 5);
      }
      try {
        localStorage.setItem(
          'zihinex_favori_etiketler',
          JSON.stringify(nextFavs)
        );
      } catch {
        // ignore localStorage errors
      }
      await updateSettings({ favori_etiketler: nextFavs });
    },
    [settings.favori_etiketler, updateSettings]
  );

  // Aşama 2 (#5): 6-second Undo Toast Registration
  const registerUndoAction = useCallback((action: UndoAction) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setLastUndoAction(action);
    undoTimerRef.current = setTimeout(() => {
      setLastUndoAction((prev) => (prev?.id === action.id ? null : prev));
    }, 6000);
  }, []);

  const handleTriggerUndo = useCallback(async () => {
    if (!lastUndoAction) return;
    const actionToRun = lastUndoAction;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setLastUndoAction(null);
    await actionToRun.restore();
  }, [lastUndoAction]);

  const handleUpdateUserProgram = useCallback(
    async (next: UserProgram, undoLabel?: string) => {
      const prevSnapshot = userProgramRef.current;
      userProgramRef.current = next;
      setUserProgram(next);
      await saveUserProgram(next);
      if (undoLabel) {
        registerUndoAction({
          id: `undo-prog-${Date.now()}`,
          label: undoLabel,
          timestamp: Date.now(),
          restore: async () => {
            userProgramRef.current = prevSnapshot;
            setUserProgram(prevSnapshot);
            await saveUserProgram(prevSnapshot);
          },
        });
      }
    },
    [registerUndoAction]
  );

  const handleUpdateYetkinlikDurumu = useCallback(
    async (next: YetkinlikDurumuState) => {
      yetkinlikDurumuRef.current = next;
      setYetkinlikDurumu(next);
      await saveYetkinlikDurumu(next);
    },
    []
  );

  const syncProgramFromPinStatus = useCallback(
    async (pin: PinItem, nextDone: boolean) => {
      if (pin.durum === 'arsiv') return;
      const isAiEngTagged = pin.etiketler.some((t) =>
        toAsciiTagKey(t).startsWith('ai-eng/')
      );
      if (!pin.ai_eng_item_id && !isAiEngTagged) return;

      const currProg = userProgramRef.current;
      let matchedYetkinlikId: string | undefined;
      let changed = false;

      const nextHaftalar = currProg.haftalar.map((h) => ({
        ...h,
        maddeler: h.maddeler.map((m) => {
          const idMatch = pin.ai_eng_item_id && m.id === pin.ai_eng_item_id;
          const titleMatch =
            !pin.ai_eng_item_id &&
            isAiEngTagged &&
            m.metin.trim().toLowerCase() === pin.baslik.trim().toLowerCase();
          if ((idMatch || titleMatch) && m.tamamlandi !== nextDone) {
            changed = true;
            if (nextDone && m.yetkinlik_id) matchedYetkinlikId = m.yetkinlik_id;
            return { ...m, tamamlandi: nextDone };
          }
          return m;
        }),
      }));

      if (changed) {
        const nextProg: UserProgram = { ...currProg, haftalar: nextHaftalar };
        userProgramRef.current = nextProg;
        setUserProgram(nextProg);
        await saveUserProgram(nextProg);
      }

      if (nextDone && matchedYetkinlikId) {
        const currY = yetkinlikDurumuRef.current;
        if ((currY.durumlar[matchedYetkinlikId] ?? 0) === 0) {
          const nextY: YetkinlikDurumuState = {
            ...currY,
            durumlar: { ...currY.durumlar, [matchedYetkinlikId]: 1 },
          };
          await handleUpdateYetkinlikDurumu(nextY);
        }
      }
    },
    [handleUpdateYetkinlikDurumu]
  );

  const handleToggleProgramItem = useCallback(
    async (weekNo: number, itemId: string, nextDone: boolean) => {
      const currProg = userProgramRef.current;
      const targetWeek = currProg.haftalar.find((h) => h.hafta === weekNo);
      const targetItem = targetWeek?.maddeler.find((m) => m.id === itemId);
      if (!targetItem) return;

      const nextProg: UserProgram = {
        ...currProg,
        haftalar: currProg.haftalar.map((h) =>
          h.hafta !== weekNo
            ? h
            : {
                ...h,
                maddeler: h.maddeler.map((m) =>
                  m.id === itemId ? { ...m, tamamlandi: nextDone } : m
                ),
              }
        ),
      };
      await handleUpdateUserProgram(nextProg, 'Program maddesi güncellendi');

      // Two-way sync to linked Bugün/Takvim pins
      const matchingPins = pinsRef.current.filter((p) => {
        if (p.durum === 'arsiv' || isRecurringPin(p)) return false;
        if (p.ai_eng_item_id && p.ai_eng_item_id === itemId) return true;
        return (
          p.etiketler.some((t) => toAsciiTagKey(t).startsWith('ai-eng/')) &&
          p.baslik.trim().toLowerCase() === targetItem.metin.trim().toLowerCase()
        );
      });

      if (matchingPins.length > 0) {
        const updatedPinsMap = new Map<string, PinItem>();
        const nowIso = new Date().toISOString();
        for (const p of matchingPins) {
          const isCurrentlyDone = p.durum === 'tamamlandi';
          if (isCurrentlyDone === nextDone) continue;
          const saved = await savePin({
            ...p,
            durum: nextDone ? 'tamamlandi' : 'aktif',
            tamamlanma: nextDone ? nowIso : null,
            guncelleme: nowIso,
          });
          updatedPinsMap.set(saved.id, saved);
        }
        if (updatedPinsMap.size > 0) {
          setPins((prev) =>
            prev.map((p) => updatedPinsMap.get(p.id) || p)
          );
        }
      }

      // Auto-advance linked competency from "başlanmadı" (0) to "öğreniyorum" (1)
      if (nextDone && targetItem.yetkinlik_id) {
        const currY = yetkinlikDurumuRef.current;
        if ((currY.durumlar[targetItem.yetkinlik_id] ?? 0) === 0) {
          await handleUpdateYetkinlikDurumu({
            ...currY,
            durumlar: { ...currY.durumlar, [targetItem.yetkinlik_id]: 1 },
          });
        }
      }
    },
    [handleUpdateUserProgram, handleUpdateYetkinlikDurumu]
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const isEditableElement = (el: EventTarget | Element | null): boolean => {
        if (!el || !(el instanceof HTMLElement)) return false;
        const tag = el.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') {
          return true;
        }
        if (el.isContentEditable) return true;
        return false;
      };

      if (
        isEditableElement(e.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }

      const isCmdOrCtrlK =
        (e.metaKey || e.ctrlKey) && !e.altKey && e.code === 'KeyK';
      const isAltZ =
        e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyZ';

      if (isCmdOrCtrlK || isAltZ) {
        e.preventDefault();
        if (!isPaletteOpen) {
          setIsPaletteOpen(true);
        }
        return;
      }

      const isCmdOrCtrlZ =
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.code === 'KeyZ';

      if (isCmdOrCtrlZ && lastUndoAction) {
        e.preventDefault();
        handleTriggerUndo();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isPaletteOpen, lastUndoAction, handleTriggerUndo]);

  // CRUD Handlers with 6-second Undo Registration (Aşama 2 — #5)
  const handleSaveNewPin = async (newPin: PinItem, flyToOnMap: boolean) => {
    const cleanPin = stripTransientPinFields(newPin);
    const saved = await savePin(cleanPin);
    setPins((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
    setSelectedPinId(saved.id);

    if (flyToOnMap && saved.konum.koordinat) {
      setFlyToTarget({
        lat: saved.konum.koordinat.lat,
        lng: saved.konum.koordinat.lng,
        zoom: 15,
        ts: Date.now(),
      });
    }
  };

  const handleSaveMultiplePins = async (newPins: PinItem[]) => {
    const savedList: PinItem[] = [];
    for (const p of newPins) {
      const s = await savePin(stripTransientPinFields(p));
      savedList.push(s);
    }
    setPins((prev) => [
      ...savedList,
      ...prev.filter((existing) => !savedList.some((s) => s.id === existing.id)),
    ]);
    if (savedList.length > 0) {
      setSelectedPinId(savedList[0].id);
    }
  };

  // Direct update of a master pin in IndexedDB with 6-second Undo support
  const commitDirectPinUpdate = useCallback(
    async (updated: PinItem, customUndoLabel?: string) => {
      const cleanUpdated = stripTransientPinFields(updated);
      const previous = pins.find((p) => p.id === cleanUpdated.id);
      const saved = await savePin(cleanUpdated);
      setPins((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));

      if (previous) {
        let label: string | null = customUndoLabel || null;
        if (!label && previous.durum !== saved.durum) {
          label =
            saved.durum === 'tamamlandi'
              ? 'Görev tamamlandı'
              : 'Kayıt durumu güncellendi';
        }
        if (label) {
          registerUndoAction({
            id: `undo-${Date.now()}`,
            label,
            timestamp: Date.now(),
            restore: async () => {
              const restored = await savePin(previous);
              setPins((curr) =>
                curr.map((p) => (p.id === restored.id ? restored : p))
              );
              if (
                previous.durum === 'tamamlandi' ||
                previous.durum === 'aktif'
              ) {
                void syncProgramFromPinStatus(
                  restored,
                  previous.durum === 'tamamlandi'
                );
              }
            },
          });
        }
        if (
          previous.durum !== saved.durum &&
          (saved.durum === 'tamamlandi' || saved.durum === 'aktif')
        ) {
          void syncProgramFromPinStatus(saved, saved.durum === 'tamamlandi');
        }
      }
    },
    [pins, registerUndoAction, syncProgramFromPinStatus]
  );

  // Requirement #7 & #8: Smart Update Handler (handles recurring exceptions vs. scope prompt)
  const handleUpdatePin = async (
    updated: PinItem,
    customUndoLabel?: string,
    skipScopePrompt?: boolean
  ) => {
    const masterId = updated._orijinal_pin_id || updated.id;
    const previous = pins.find((p) => p.id === masterId);
    if (!previous) {
      await commitDirectPinUpdate(updated, customUndoLabel);
      return;
    }

    const wasRecurring = isRecurringPin(previous);
    const isNowRecurring = isRecurringPin(updated);

    // If user only changed tekrar_istisnalari or rrule directly, save immediately
    const coreFieldsChanged =
      previous.baslik !== updated.baslik ||
      previous.not !== updated.not ||
      previous.oncelik !== updated.oncelik ||
      previous.tip !== updated.tip ||
      previous.konum.metin !== updated.konum.metin ||
      previous.zaman.baslangic !== updated.zaman.baslangic ||
      JSON.stringify(previous.etiketler) !== JSON.stringify(updated.etiketler);

    const rruleChanged = getPinRRule(previous) !== getPinRRule(updated);

    if (
      wasRecurring &&
      isNowRecurring &&
      coreFieldsChanged &&
      !rruleChanged &&
      !skipScopePrompt
    ) {
      const occDateKey =
        updated._tekrar_tarihi ||
        selectedOccurrenceDateKey ||
        toIstanbulDateKey(nowMs);
      setRecurrenceModalState({
        isOpen: true,
        mode: 'edit',
        pin: previous,
        updatedPin: stripTransientPinFields({ ...updated, id: masterId }),
        occurrenceDateKey: occDateKey,
      });
      return;
    }

    await commitDirectPinUpdate(
      { ...updated, id: masterId },
      customUndoLabel
    );
  };

  // Requirement #7: Per-occurrence "Tamamla" & "Bu seferlik atla"
  const handleToggleCompletePinOrOccurrence = async (
    pin: PinItem,
    explicitDateKey?: string
  ) => {
    const masterId = pin._orijinal_pin_id || pin.id;
    const masterPin = pins.find((p) => p.id === masterId);
    if (!masterPin) return;

    if (isRecurringPin(masterPin)) {
      const occDateKey =
        explicitDateKey ||
        pin._tekrar_tarihi ||
        selectedOccurrenceDateKey ||
        toIstanbulDateKey(nowMs);
      const currentExMap = getPinExceptions(masterPin);
      const currentEx = currentExMap[occDateKey];
      const isAlreadyDone =
        currentEx?.durum === 'tamamlandı' || pin.durum === 'tamamlandi';

      const nextExMap = { ...currentExMap };
      if (isAlreadyDone) {
        if (currentEx?.yeniSaat || currentEx?.notlar) {
          nextExMap[occDateKey] = {
            ...currentEx,
            durum: undefined,
          };
        } else {
          delete nextExMap[occDateKey];
        }
      } else {
        nextExMap[occDateKey] = {
          ...currentEx,
          durum: 'tamamlandı',
        };
      }

      await commitDirectPinUpdate(
        {
          ...masterPin,
          tekrar_istisnalari: nextExMap,
        },
        isAlreadyDone ? 'Tekrar durumu geri alındı' : 'Görev tamamlandı'
      );
      return;
    }

    const isDone = masterPin.durum === 'tamamlandi';
    await commitDirectPinUpdate(
      {
        ...masterPin,
        durum: isDone ? 'aktif' : 'tamamlandi',
        tamamlanma: isDone ? null : new Date().toISOString(),
      },
      isDone ? undefined : 'Görev tamamlandı'
    );
  };

  const handleSkipOccurrenceOnce = async (
    pin: PinItem,
    explicitDateKey?: string
  ) => {
    const masterId = pin._orijinal_pin_id || pin.id;
    const masterPin = pins.find((p) => p.id === masterId);
    if (!masterPin || !isRecurringPin(masterPin)) return;

    const occDateKey =
      explicitDateKey ||
      pin._tekrar_tarihi ||
      selectedOccurrenceDateKey ||
      toIstanbulDateKey(nowMs);
    const currentExMap = getPinExceptions(masterPin);
    const nextExMap = {
      ...currentExMap,
      [occDateKey]: {
        ...currentExMap[occDateKey],
        durum: 'atlandı' as const,
      },
    };

    await commitDirectPinUpdate(
      {
        ...masterPin,
        tekrar_istisnalari: nextExMap,
      },
      'Tekrar atlandı'
    );
  };

  // Requirement #8: Delete Handler (opens RecurrenceScopeModal if recurring)
  const handleDeletePin = async (
    pinId: string,
    explicitOccurrenceDateKey?: string
  ) => {
    const target = pins.find((p) => p.id === pinId);
    if (!target) return;

    if (isRecurringPin(target)) {
      const occDateKey =
        explicitOccurrenceDateKey ||
        selectedOccurrenceDateKey ||
        toIstanbulDateKey(nowMs);
      setRecurrenceModalState({
        isOpen: true,
        mode: 'delete',
        pin: target,
        occurrenceDateKey: occDateKey,
      });
      return;
    }

    await deletePinFromDb(pinId);
    setPins((prev) => prev.filter((p) => p.id !== pinId));
    if (selectedPinId === pinId) setSelectedPinId(null);

    registerUndoAction({
      id: `undo-del-${Date.now()}`,
      label: 'Görev silindi',
      timestamp: Date.now(),
      restore: async () => {
        const restored = await savePin(target);
        setPins((curr) => [restored, ...curr]);
      },
    });
  };

  // Requirement #8: Execute "Sadece bu", "Bu ve sonrakiler", or "Tümü" for Edit / Delete with 6s Undo
  const handleConfirmRecurrenceScope = async (scope: RecurrenceEditScope) => {
    if (!recurrenceModalState) return;
    const { mode, pin: masterPin, updatedPin, occurrenceDateKey } =
      recurrenceModalState;
    setRecurrenceModalState(null);

    const snapshot = pins.map((p) => stripTransientPinFields(p));

    if (mode === 'delete') {
      if (scope === 'sadece_bu') {
        const currentExMap = getPinExceptions(masterPin);
        const nextExMap = {
          ...currentExMap,
          [occurrenceDateKey]: {
            ...currentExMap[occurrenceDateKey],
            durum: 'atlandı' as const,
          },
        };
        await commitDirectPinUpdate(
          {
            ...masterPin,
            tekrar_istisnalari: nextExMap,
          },
          'Tekrar silindi'
        );
        return;
      }

      if (scope === 'bu_ve_sonrakiler') {
        const startKey = masterPin.zaman.baslangic
          ? masterPin.zaman.baslangic.slice(0, 10)
          : occurrenceDateKey;

        if (occurrenceDateKey <= startKey) {
          await deletePinFromDb(masterPin.id);
          setPins((prev) => prev.filter((p) => p.id !== masterPin.id));
          if (selectedPinId === masterPin.id) setSelectedPinId(null);
        } else {
          const rrule = getPinRRule(masterPin);
          const terminatedRRule = rrule
            ? terminateRRuleBeforeDate(rrule, occurrenceDateKey)
            : null;
          const saved = await savePin({
            ...masterPin,
            rrule: terminatedRRule,
            tekrar: terminatedRRule
              ? {
                  ...(masterPin.tekrar || { siklik: 'ozel' }),
                  rrule: terminatedRRule,
                }
              : null,
          });
          setPins((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        }

        registerUndoAction({
          id: `undo-scope-del-${Date.now()}`,
          label: 'Bu ve sonraki tekrarlar silindi',
          timestamp: Date.now(),
          restore: async () => {
            const restoredList = await replaceAllPinsInDb(snapshot);
            setPins(restoredList);
          },
        });
        return;
      }

      // scope === 'tumu'
      await deletePinFromDb(masterPin.id);
      setPins((prev) => prev.filter((p) => p.id !== masterPin.id));
      if (selectedPinId === masterPin.id) setSelectedPinId(null);

      registerUndoAction({
        id: `undo-del-all-${Date.now()}`,
        label: 'Tüm tekrar serisi silindi',
        timestamp: Date.now(),
        restore: async () => {
          const restoredList = await replaceAllPinsInDb(snapshot);
          setPins(restoredList);
        },
      });
      return;
    }

    // mode === 'edit'
    if (!updatedPin) return;

    if (scope === 'tumu') {
      await commitDirectPinUpdate(updatedPin, 'Tüm tekrarlar güncellendi');
      return;
    }

    if (scope === 'sadece_bu') {
      // Mark this occurrence as skipped on master and create a single detached record for this occurrence
      // OR if only time/notes changed, update tekrar_istisnalari directly
      const onlyTimeOrNoteChanged =
        masterPin.baslik === updatedPin.baslik &&
        masterPin.konum.metin === updatedPin.konum.metin &&
        masterPin.oncelik === updatedPin.oncelik &&
        masterPin.tip === updatedPin.tip &&
        JSON.stringify(masterPin.etiketler) ===
          JSON.stringify(updatedPin.etiketler);

      const currentExMap = getPinExceptions(masterPin);
      if (onlyTimeOrNoteChanged) {
        const nextExMap = {
          ...currentExMap,
          [occurrenceDateKey]: {
            ...currentExMap[occurrenceDateKey],
            yeniSaat: updatedPin.zaman.baslangic || undefined,
            notlar: updatedPin.not,
          },
        };
        await commitDirectPinUpdate(
          {
            ...masterPin,
            tekrar_istisnalari: nextExMap,
          },
          'Sadece bu tekrar güncellendi'
        );
        return;
      }

      const nextExMap = {
        ...currentExMap,
        [occurrenceDateKey]: {
          ...currentExMap[occurrenceDateKey],
          durum: 'atlandı' as const,
        },
      };
      const timeSuffix = updatedPin.zaman.baslangic
        ? updatedPin.zaman.baslangic.slice(10)
        : 'T09:00:00+03:00';
      const detachedPin: PinItem = {
        ...stripTransientPinFields(updatedPin),
        id: `pin-ex-${Date.now()}`,
        rrule: null,
        tekrar: null,
        tekrar_istisnalari: {},
        zaman: {
          ...updatedPin.zaman,
          baslangic: `${occurrenceDateKey}${timeSuffix}`,
        },
      };

      const savedMaster = await savePin({
        ...masterPin,
        tekrar_istisnalari: nextExMap,
      });
      const savedDetached = await savePin(detachedPin);
      setPins((prev) => [
        savedDetached,
        ...prev.map((p) => (p.id === savedMaster.id ? savedMaster : p)),
      ]);
      setSelectedPinId(savedDetached.id);

      registerUndoAction({
        id: `undo-edit-single-${Date.now()}`,
        label: 'Sadece bu tekrar güncellendi',
        timestamp: Date.now(),
        restore: async () => {
          const restoredList = await replaceAllPinsInDb(snapshot);
          setPins(restoredList);
          setSelectedPinId(masterPin.id);
        },
      });
      return;
    }

    // scope === 'bu_ve_sonrakiler'
    const startKey = masterPin.zaman.baslangic
      ? masterPin.zaman.baslangic.slice(0, 10)
      : occurrenceDateKey;

    if (occurrenceDateKey <= startKey) {
      await commitDirectPinUpdate(
        updatedPin,
        'Bu ve sonraki tekrarlar güncellendi'
      );
      return;
    }

    const rrule = getPinRRule(masterPin);
    const terminatedRRule = rrule
      ? terminateRRuleBeforeDate(rrule, occurrenceDateKey)
      : null;

    const timeSuffix = updatedPin.zaman.baslangic
      ? updatedPin.zaman.baslangic.slice(10)
      : 'T09:00:00+03:00';

    const futureSeriesPin: PinItem = {
      ...stripTransientPinFields(updatedPin),
      id: `pin-split-${Date.now()}`,
      zaman: {
        ...updatedPin.zaman,
        baslangic: `${occurrenceDateKey}${timeSuffix}`,
      },
      tekrar_istisnalari: {},
    };

    const savedMaster = await savePin({
      ...masterPin,
      rrule: terminatedRRule,
      tekrar: terminatedRRule
        ? {
            ...(masterPin.tekrar || { siklik: 'ozel' }),
            rrule: terminatedRRule,
          }
        : null,
    });
    const savedFuture = await savePin(futureSeriesPin);

    setPins((prev) => [
      savedFuture,
      ...prev.map((p) => (p.id === savedMaster.id ? savedMaster : p)),
    ]);
    setSelectedPinId(savedFuture.id);

    registerUndoAction({
      id: `undo-edit-future-${Date.now()}`,
      label: 'Bu ve sonraki tekrarlar güncellendi',
      timestamp: Date.now(),
      restore: async () => {
        const restoredList = await replaceAllPinsInDb(snapshot);
        setPins(restoredList);
        setSelectedPinId(masterPin.id);
      },
    });
  };

  // Aşama 2 (#4) & Requirement #7: Quick Snooze ("Ertele") Handler (affects only that occurrence if recurring)
  const istanbulDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const formatIstanbulIsoFromMs = (epochMs: number): string => {
    const parts = istanbulDateTimeFormatter.formatToParts(new Date(epochMs));
    let year = '';
    let month = '';
    let day = '';
    let hour = '';
    let minute = '';
    for (const p of parts) {
      if (p.type === 'year') year = p.value;
      else if (p.type === 'month') month = p.value;
      else if (p.type === 'day') day = p.value;
      else if (p.type === 'hour') hour = p.value;
      else if (p.type === 'minute') minute = p.value;
    }
    if (hour === '24') hour = '00';
    return `${year}-${month}-${day}T${hour}:${minute}:00+03:00`;
  };

  const handleSnoozePin = async (
    pin: PinItem,
    preset: '15dk' | '1saat' | 'bu_aksam' | 'yarin' | 'custom',
    customIso?: string,
    explicitOccurrenceDateKey?: string
  ) => {
    const currentMs = Date.now();
    let nextIso = '';

    if (preset === '15dk') {
      const baseMs = pin.zaman.baslangic
        ? Math.max(currentMs, new Date(pin.zaman.baslangic).getTime())
        : currentMs;
      nextIso = formatIstanbulIsoFromMs(baseMs + 15 * 60 * 1000);
    } else if (preset === '1saat') {
      const baseMs = pin.zaman.baslangic
        ? Math.max(currentMs, new Date(pin.zaman.baslangic).getTime())
        : currentMs;
      nextIso = formatIstanbulIsoFromMs(baseMs + 60 * 60 * 1000);
    } else if (preset === 'bu_aksam') {
      const parts = istanbulDateTimeFormatter.formatToParts(new Date(currentMs));
      let y = 0, m = 0, d = 0;
      for (const p of parts) {
        if (p.type === 'year') y = parseInt(p.value, 10);
        else if (p.type === 'month') m = parseInt(p.value, 10);
        else if (p.type === 'day') d = parseInt(p.value, 10);
      }
      // Istanbul 20:00 is UTC 17:00 on the same date (UTC+3)
      const target20Ms = Date.UTC(y, m - 1, d, 17, 0, 0);
      if (target20Ms <= currentMs) {
        nextIso = formatIstanbulIsoFromMs(currentMs + 2 * 60 * 60 * 1000);
      } else {
        nextIso = formatIstanbulIsoFromMs(target20Ms);
      }
    } else if (preset === 'yarin') {
      const parts = istanbulDateTimeFormatter.formatToParts(new Date(currentMs));
      let y = 0, m = 0, d = 0;
      for (const p of parts) {
        if (p.type === 'year') y = parseInt(p.value, 10);
        else if (p.type === 'month') m = parseInt(p.value, 10);
        else if (p.type === 'day') d = parseInt(p.value, 10);
      }
      // Istanbul tomorrow 09:00 is UTC 06:00 on day + 1 (UTC+3)
      const targetTomorrowMs = Date.UTC(y, m - 1, d + 1, 6, 0, 0);
      nextIso = formatIstanbulIsoFromMs(targetTomorrowMs);
    } else if (preset === 'custom' && customIso) {
      if (customIso.length === 16) {
        nextIso = `${customIso}:00+03:00`;
      } else {
        nextIso = formatIstanbulIsoFromMs(new Date(customIso).getTime());
      }
    }

    setOpenSnoozePinId(null);
    setCustomSnoozePinId(null);

    const masterId = pin._orijinal_pin_id || pin.id;
    const masterPin = pins.find((p) => p.id === masterId);

    if (masterPin && isRecurringPin(masterPin)) {
      const occDateKey =
        explicitOccurrenceDateKey ||
        pin._tekrar_tarihi ||
        selectedOccurrenceDateKey ||
        toIstanbulDateKey(nowMs);
      const currentExMap = getPinExceptions(masterPin);
      const nextExMap = {
        ...currentExMap,
        [occDateKey]: {
          ...currentExMap[occDateKey],
          durum: undefined,
          yeniSaat: nextIso,
        },
      };
      await commitDirectPinUpdate(
        {
          ...masterPin,
          tekrar_istisnalari: nextExMap,
        },
        'Görev ertelendi'
      );
      return;
    }

    await commitDirectPinUpdate(
      {
        ...(masterPin || pin),
        durum: 'aktif',
        zaman: {
          ...(masterPin || pin).zaman,
          baslangic: nextIso,
          tum_gun: false,
        },
      },
      'Görev ertelendi'
    );
  };

  const handleDoubleClickMapCreatePin = async (
    lat: number,
    lng: number,
    placeMeta?: {
      displayName?: string;
      formattedAddress?: string;
      placeId?: string;
    }
  ) => {
    const nowIso = new Date().toISOString();
    const initialNote = placeMeta?.formattedAddress
      ? `Adres: ${placeMeta.formattedAddress}`
      : '';
    const newPin: PinItem = {
      id: `pin-map-${Date.now()}`,
      tip: 'mekan',
      emoji: '📍',
      baslik: placeMeta?.displayName || 'Yeni Harita Noktası',
      durum: 'aktif',
      olusturma: nowIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: null,
        bitis: null,
        tum_gun: false,
      },
      konum: {
        tur: 'fiziksel',
        metin:
          placeMeta?.displayName ||
          placeMeta?.formattedAddress ||
          `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        koordinat: { lat, lng },
        place_id: placeMeta?.placeId,
      },
      kisiler: [],
      etiketler: [],
      oncelik: 'P3',
      not: initialNote,
      not_bloklari: [
        { id: `blk-${Date.now()}`, tip: 'paragraf', icerik: initialNote },
      ],
      fotograflar: [],
      geri_sayim: {
        goster: false,
        baslangic: null,
      },
      hatirlatma_dk: null,
      tekrar: null,
      rrule: null,
      tekrar_istisnalari: {},
      ham_metin: null,
      kaynak: 'harita',
    };

    const saved = await savePin(newPin);
    setPins((prev) => [saved, ...prev]);
    setSelectedPinId(saved.id);
    setFlyToTarget({ lat, lng, zoom: 15, ts: Date.now() });
  };

  const handleExportIcs = () => {
    const icsContent = createIcsExport(pins, workoutProgram);
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zihinex-takvim-${new Date().toISOString().slice(0, 10)}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Requirement #10 & #3 & Revision #1: Merge Google Calendar synced pins preserving user/tag preferences, RRULE, recurrence exceptions, and Zihinex-only countdowns
  const handleMergeGoogleCalendarPins = useCallback(
    async (syncedPins: PinItem[]) => {
      const existingByEventId = new Map<string, PinItem>();
      const nextMap = new Map<string, PinItem>();

      for (const p of pins) {
        nextMap.set(p.id, p);
        if (p.google_calendar_event_id) {
          existingByEventId.set(p.google_calendar_event_id, p);
        }
      }

      for (const incoming of syncedPins) {
        const eventId = incoming.google_calendar_event_id;
        const matchedExisting = eventId
          ? existingByEventId.get(eventId)
          : nextMap.get(incoming.id);
        if (matchedExisting) {
          const mergedPin = mergeGoogleSyncedPin(matchedExisting, incoming);
          const mergedRRule =
            getPinRRule(incoming) ?? getPinRRule(matchedExisting) ?? null;
          nextMap.set(matchedExisting.id, {
            ...mergedPin,
            id: matchedExisting.id,
            konum: incoming.konum.koordinat
              ? incoming.konum
              : matchedExisting.konum.koordinat
              ? matchedExisting.konum
              : incoming.konum,
            etiketler:
              getVisiblePinTags(matchedExisting).length > 0
                ? getVisiblePinTags(matchedExisting)
                : getVisiblePinTags(incoming),
            rrule: mergedRRule,
            tekrar: mergedRRule
              ? { siklik: 'ozel', rrule: mergedRRule }
              : null,
          });
        } else {
          nextMap.set(incoming.id, {
            ...incoming,
            kaynak: 'google_calendar',
            etiketler: getVisiblePinTags(incoming),
          });
        }
      }

      const merged = Array.from(nextMap.values());
      const savedList = await replaceAllPinsInDb(merged);
      setPins(savedList);
    },
    [pins]
  );

  // Requirement #4 & #5: Toggle or remove countdown on a single record (with 6s Undo toast; Google Calendar events stored only in Zihinex)
  const handleTogglePinCountdown = useCallback(
    async (pin: PinItem, forceEnable?: boolean) => {
      const masterId = pin._orijinal_pin_id || pin.id;
      const masterPin = pins.find((p) => p.id === masterId);
      if (!masterPin) return;

      const currentlyEnabled = isPinCountdownEnabled(masterPin);
      const nextEnabled =
        typeof forceEnable === 'boolean' ? forceEnable : !currentlyEnabled;
      const nowIso = new Date().toISOString();

      if (
        nextEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        try {
          Notification.requestPermission();
        } catch {
          // ignore
        }
      }

      const reminderOverrides =
        nextEnabled && !currentlyEnabled
          ? getRemindersForPreset(
              masterPin.tip === 'sinav' ? 'sinav' : 'varsayilan'
            )
          : undefined;

      const nextCountdown = updateCountdownState(
        masterPin.countdown,
        nextEnabled,
        nowIso,
        reminderOverrides
      );

      await commitDirectPinUpdate(
        {
          ...masterPin,
          guncelleme: nowIso,
          countdown: nextCountdown,
          geri_sayim: {
            goster: nextEnabled,
            baslangic: nextCountdown.startedAt,
          },
        },
        nextEnabled ? 'Sayaç eklendi' : 'Sayaç kaldırıldı'
      );
    },
    [pins, commitDirectPinUpdate]
  );

  // Requirement #3: Apply countdowns to selected calendar events (startedAt = şimdi, apply preset, keep Google events local to Zihinex)
  const handleApplyCalendarCountdowns = useCallback(
    async (selectedPinIds: string[], preset: CountdownReminderPreset) => {
      if (selectedPinIds.length === 0) return;
      const nowIso = new Date().toISOString();
      const targetSet = new Set(selectedPinIds);
      const snapshot = pins.map((p) => stripTransientPinFields(p));

      const updatedAll = pins.map((p) => {
        if (!targetSet.has(p.id)) return p;
        const effectivePreset: CountdownReminderPreset =
          p.tip === 'sinav' && preset !== 'yok' ? 'sinav' : preset;
        const reminders = getRemindersForPreset(effectivePreset);
        const nextCountdown = {
          enabled: true,
          startedAt: nowIso,
          reminders,
          morningTime: p.countdown?.morningTime || '08:00',
          explicit: true,
        };
        return stripTransientPinFields({
          ...p,
          guncelleme: nowIso,
          countdown: nextCountdown,
          geri_sayim: {
            goster: true,
            baslangic: nowIso,
          },
        });
      });

      const savedList = await replaceAllPinsInDb(updatedAll);
      setPins(savedList);

      registerUndoAction({
        id: `undo-cal-cd-${Date.now()}`,
        label:
          selectedPinIds.length === 1
            ? 'Sayaç eklendi'
            : `${selectedPinIds.length} kayda sayaç eklendi`,
        timestamp: Date.now(),
        restore: async () => {
          const restored = await replaceAllPinsInDb(snapshot);
          setPins(restored);
        },
      });
    },
    [pins, registerUndoAction]
  );

  const handleFetchGmail = useCallback(
    async (tokenOverride?: string) => {
      setIsLoadingGmail(true);
      setGmailError(null);
      try {
        const [profile, messages] = await Promise.all([
          fetchGmailProfile(tokenOverride),
          fetchGmailInboxMessages(30, 'in:inbox', tokenOverride),
        ]);
        if (profile?.emailAddress) {
          setGmailUserEmail(profile.emailAddress);
        }
        setGmailMessages(messages);
      } catch (err: unknown) {
        console.error('Gmail yükleme hatası:', err);
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          setNeedsAuth(true);
          setGmailError('Google oturum süresi doldu. Lütfen tekrar bağlanın.');
        } else {
          setGmailError('E-postalar alınırken bir sorun oluştu.');
        }
      } finally {
        setIsLoadingGmail(false);
      }
    },
    []
  );

  const handleConvertEmailToPin = useCallback(
    async (email: GmailMessageItem) => {
      const newPin = convertGmailMessageToPinItem(email);
      await handleSaveNewPin(newPin, false);
      setConvertedEmailIds((prev) => new Set([...prev, email.id]));
      registerUndoAction({
        id: `email-to-pin-${email.id}-${Date.now()}`,
        label: `"${email.subject.slice(0, 30)}" göreve dönüştürüldü`,
        timestamp: Date.now(),
        restore: async () => {
          await handleDeletePin(newPin.id);
          setConvertedEmailIds((prev) => {
            const next = new Set(prev);
            next.delete(email.id);
            return next;
          });
        },
      });
    },
    [handleSaveNewPin, handleDeletePin, registerUndoAction]
  );

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setGoogleUser(result.user);
        setNeedsAuth(false);
        const now = Date.now();
        const timeMin = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
        const timeMax = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
        try {
          const fetchedPins = await fetchGoogleCalendarEventsAsPins(
            timeMin,
            timeMax
          );
          await handleMergeGoogleCalendarPins(fetchedPins);
        } catch (calErr) {
          console.warn('Google Calendar sync error:', calErr);
        }
        try {
          await handleFetchGmail(result.accessToken);
        } catch (mailErr) {
          console.warn('Gmail sync error:', mailErr);
        }
      }
    } catch (err) {
      console.error('Google Calendar & Gmail giriş hatası:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setNeedsAuth(true);
    setGmailMessages([]);
    setGmailUserEmail(null);
  };

  // Auto-sync Google Calendar & Gmail whenever user is authenticated
  const hasAutoSyncedGoogleRef = useRef(false);
  useEffect(() => {
    if (!needsAuth && googleUser && !hasAutoSyncedGoogleRef.current) {
      hasAutoSyncedGoogleRef.current = true;
      (async () => {
        try {
          const now = Date.now();
          const timeMin = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
          const timeMax = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
          const fetchedPins = await fetchGoogleCalendarEventsAsPins(
            timeMin,
            timeMax
          );
          await handleMergeGoogleCalendarPins(fetchedPins);
        } catch (calErr) {
          console.warn('Auto calendar sync error:', calErr);
        }
        try {
          await handleFetchGmail();
        } catch (mailErr) {
          console.warn('Auto gmail sync error:', mailErr);
        }
      })();
    } else if (needsAuth || !googleUser) {
      hasAutoSyncedGoogleRef.current = false;
    }
  }, [needsAuth, googleUser, handleMergeGoogleCalendarPins, handleFetchGmail]);

  // Filter pins by selected hierarchical tag (ASCII-normalized matching so #iş matches #is) + search query (including notebook transcript)
  const tagFilteredPins = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return pins.filter((p) => {
      if (selectedTag) {
        const targetKey = toAsciiTagKey(selectedTag);
        const visibleTags = getVisiblePinTags(p);
        const matchesTag = visibleTags.some((t) => {
          const tk = toAsciiTagKey(t);
          return tk === targetKey || tk.startsWith(`${targetKey}/`);
        });
        if (!matchesTag) return false;
      }

      if (q) {
        const haystack = [
          p.baslik,
          p.not,
          p.konum.metin,
          p.taranan_metin || '',
          ...p.etiketler,
          ...p.kisiler,
        ]
          .join(' ')
          .toLocaleLowerCase('tr-TR');
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [pins, selectedTag, searchQuery]);

  // Requirement #4: Today's records + dynamically computed recurring occurrences due today
  const todayPins = useMemo(() => {
    return expandPinsForTodayView(tagFilteredPins, nowMs);
  }, [tagFilteredPins, nowMs]);

  const activeCountdowns = useMemo(
    () => getActiveCountdowns(tagFilteredPins, nowMs),
    [tagFilteredPins, nowMs]
  );

  // Exclude "Geçti" records from sidebar badge, active count summary, nearest countdown, and Bugün header summary
  const strictlyActiveCountdowns = useMemo(
    () => getStrictlyActiveCountdowns(activeCountdowns),
    [activeCountdowns]
  );

  const yaklasanlarGroups = useMemo(
    () => groupCountdownsForYaklasanlar(activeCountdowns, nowMs),
    [activeCountdowns, nowMs]
  );

  const yaklasanlarSummaryText = useMemo(
    () => formatYaklasanlarSummary(activeCountdowns),
    [activeCountdowns]
  );

  // Requirement #5 & Madde 13: Harita tab pins + temporary reveal if pin is hidden by active filter
  const { mainMapPins, isRevealedPinHiddenByFilter } = useMemo(() => {
    const basePins = preparePinsForMainMap(
      tagFilteredPins,
      nowMs,
      showRecurringOnMap
    );
    if (!temporarilyRevealedMapPinId) {
      return { mainMapPins: basePins, isRevealedPinHiddenByFilter: false };
    }
    const alreadyVisible = basePins.some(
      (p) => (p._orijinal_pin_id || p.id) === temporarilyRevealedMapPinId
    );
    if (alreadyVisible) {
      return { mainMapPins: basePins, isRevealedPinHiddenByFilter: false };
    }
    const hiddenMaster = pins.find((p) => p.id === temporarilyRevealedMapPinId);
    if (
      hiddenMaster &&
      hiddenMaster.konum.tur === 'fiziksel' &&
      hiddenMaster.konum.koordinat
    ) {
      const revealedPins = preparePinsForMainMap([hiddenMaster], nowMs, true);
      return {
        mainMapPins: [...revealedPins, ...basePins],
        isRevealedPinHiddenByFilter: true,
      };
    }
    return { mainMapPins: basePins, isRevealedPinHiddenByFilter: false };
  }, [
    tagFilteredPins,
    nowMs,
    showRecurringOnMap,
    temporarilyRevealedMapPinId,
    pins,
  ]);

  // Requirement #9 & All-Day Reminders: Trigger reminders independently for each occurrence (including 1d/3d before all-day events)
  useEffect(() => {
    const startKey = toIstanbulDateKey(nowMs);
    const endKey = toIstanbulDateKey(nowMs + 4 * 86_400_000);
    const rangeMap = expandPinsByDateRange(pins, startKey, endKey);
    const candidatePins: PinItem[] = [];
    const seenKeys = new Set<string>();
    for (const dayList of rangeMap.values()) {
      for (const item of dayList) {
        const k = `${item._orijinal_pin_id || item.id}::${
          item._tekrar_tarihi || item.zaman.baslangic
        }`;
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          candidatePins.push(item);
        }
      }
    }

    for (const pin of candidatePins) {
      if (
        pin.durum !== 'aktif' ||
        !pin.zaman.baslangic ||
        pin.hatirlatma_dk === null
      ) {
        continue;
      }
      const targetMs = new Date(pin.zaman.baslangic).getTime();
      const remindAtMs = targetMs - pin.hatirlatma_dk * 60 * 1000;
      const masterId = pin._orijinal_pin_id || pin.id;
      const key = buildReminderHistoryKey(
        masterId,
        pin.zaman.baslangic,
        `${pin.hatirlatma_dk}m`
      );

      if (
        nowMs >= remindAtMs &&
        nowMs <= remindAtMs + 60 * 1000 &&
        !notifiedRemindersRef.current.has(key)
      ) {
        notifiedRemindersRef.current.add(key);

        setActiveReminderToast({
          pinId: pin.id,
          occurrenceDateKey: pin._tekrar_tarihi,
          baslik: pin.baslik,
          konumMetni: pin.konum.metin,
          hatirlatmaDk: pin.hatirlatma_dk,
        });

        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            const bodyText =
              pin.hatirlatma_dk === -480
                ? `Bugün (Tüm gün) · ${pin.konum.metin || ''}`
                : pin.hatirlatma_dk === 240
                ? `Yarın (Tüm gün) · ${pin.konum.metin || ''}`
                : pin.hatirlatma_dk === 3120
                ? `3 gün sonra (Tüm gün) · ${pin.konum.metin || ''}`
                : pin.hatirlatma_dk === 0
                ? `Şimdi · ${pin.konum.metin || 'Zamanı geldi'} (Ertele 10 dk / Tamamla için uygulamaya tıklayın)`
                : `${pin.hatirlatma_dk} dk sonra · ${pin.konum.metin || ''}`;
            const notif = new Notification(`Zihinex: ${pin.baslik}`, {
              body: bodyText,
            });
            notif.onclick = () => {
              window.focus();
              setSelectedPinId(pin.id);
              if (pin._tekrar_tarihi) {
                setSelectedOccurrenceDateKey(pin._tekrar_tarihi);
              }
            };
          } catch {
            // ignore notification error
          }
        }
      }
    }
  }, [pins, nowMs]);

  // Gelen Kutusu items
  const inboxPins = useMemo(
    () => tagFilteredPins.filter((p) => p.durum === 'gelen_kutusu'),
    [tagFilteredPins]
  );

  const tagTree = useMemo(() => buildTagTree(pins), [pins]);
  const flatTags = useMemo(() => getFlatTagList(pins), [pins]);

  // Aşama 3 (#9): Up to 5 favorite tags at the top of the tag section
  const favoriteTagItems = useMemo(() => {
    const favKeys = settings.favori_etiketler || [];
    const result: { fullPath: string; count: number }[] = [];
    for (const fav of favKeys) {
      if (result.length >= 5) break;
      const matched = flatTags.find(
        (ft) => toAsciiTagKey(ft.fullPath) === toAsciiTagKey(fav)
      );
      result.push({
        fullPath: matched ? matched.fullPath : fav,
        count: matched ? matched.count : 0,
      });
    }
    return result;
  }, [settings.favori_etiketler, flatTags]);

  const selectedPin = useMemo(
    () => pins.find((p) => p.id === selectedPinId) || null,
    [pins, selectedPinId]
  );

  // Daily summary subtitle for Bugün header (nearest active countdown is clickable to open Yaklaşanlar)
  const todaySummaryParts = useMemo(() => {
    const nearestActive = strictlyActiveCountdowns[0] || null;
    return formatTodaySummaryParts(
      todayPins,
      nowMs,
      nearestActive
        ? { title: nearestActive.pin.baslik, label: nearestActive.label }
        : null
    );
  }, [todayPins, strictlyActiveCountdowns, nowMs]);

  const needsBackupReminder = useMemo(() => {
    if (!settings.son_yedek_tarihi) return true;
    const diffDays =
      (Date.now() - new Date(settings.son_yedek_tarihi).getTime()) /
      (1000 * 60 * 60 * 24);
    return diffDays >= 7;
  }, [settings.son_yedek_tarihi]);

  // Aşama 1 (#3): Clicking a row selects the pin (and flies to it if on Harita)
  const handleSelectAndFlyToPin = useCallback(
    (pinId: string, occurrenceDateKey?: string) => {
      const masterId =
        pins.find((p) => p.id === pinId)?._orijinal_pin_id || pinId;
      setSelectedPinId(masterId);
      setSelectedOccurrenceDateKey(
        occurrenceDateKey || toIstanbulDateKey(nowMs)
      );
      const target = pins.find((p) => p.id === masterId);
      if (target?.konum.tur === 'fiziksel' && target.konum.koordinat) {
        setFlyToTarget({
          lat: target.konum.koordinat.lat,
          lng: target.konum.koordinat.lng,
          zoom: 15,
          ts: Date.now(),
        });
      }
    },
    [pins, nowMs]
  );

  // Madde 13: Kartta konuma tıklanınca ("Haritada göster" / "Haritada bul")
  const handleShowPinLocationOnMap = useCallback(
    (pin: PinItem) => {
      const masterId = pin._orijinal_pin_id || pin.id;
      const masterPin = pins.find((p) => p.id === masterId) || pin;

      setActiveView('harita');
      setSelectedPinId(masterId);
      setSelectedOccurrenceDateKey(
        pin._tekrar_tarihi || toIstanbulDateKey(nowMs)
      );

      if (masterPin.konum.koordinat) {
        setTemporarilyRevealedMapPinId(masterId);
        setFlyToTarget({
          lat: masterPin.konum.koordinat.lat,
          lng: masterPin.konum.koordinat.lng,
          zoom: 15,
          ts: Date.now(),
        });
      } else {
        const queryText = (
          masterPin.konum.metin ||
          masterPin.salon_amfi ||
          ''
        ).trim();
        if (queryText) {
          setMapExternalSearchRequest({
            query: queryText,
            ts: Date.now(),
          });
        }
      }
    },
    [pins, nowMs]
  );

  return (
    <div
      className="zx-app-root h-screen w-screen flex flex-col bg-[#FBFBFA] dark:bg-[#191919] text-[#37352F] dark:text-[#EDEDEC] overflow-hidden select-none"
      onClick={() => {
        if (openSnoozePinId) setOpenSnoozePinId(null);
        if (openCountdownMenuKey) setOpenCountdownMenuKey(null);
      }}
    >
      {/* Google Maps Platform Quota Reached Sticky Top Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Main Workspace Container */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Desktop Left Sidebar (Shortened per Aşama 3 — #9) */}
        <aside
          aria-label="Zihinex Kenar Çubuğu"
          className={`hidden md:flex flex-col shrink-0 h-full bg-[#F7F7F5] dark:bg-[#202020] border-r border-[#E9E9E7] dark:border-[#2F2F2F] transition-all duration-150 ${
            settings.kenar_cubugu_dar ? 'w-[60px]' : 'w-[236px]'
          }`}
        >
          {/* Sidebar Header */}
          <div className="px-3 py-3 flex items-center justify-between gap-1">
            {!settings.kenar_cubugu_dar && (
              <div className="flex items-center gap-2 px-1">
                <div className="w-5 h-5 rounded-[5px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] flex items-center justify-center text-xs font-bold">
                  Z
                </div>
                <span className="font-bold text-sm tracking-tight text-[#37352F] dark:text-[#EDEDEC]">
                  Zihinex
                </span>
              </div>
            )}

            <div className="flex items-center gap-1 ml-auto">
              {!settings.kenar_cubugu_dar && (
                <button
                  type="button"
                  onClick={() => {
                    const next: ThemeMode =
                      settings.tema === 'otomatik'
                        ? 'acik'
                        : settings.tema === 'acik'
                        ? 'koyu'
                        : 'otomatik';
                    updateSettings({ tema: next, tema_id: KLASIK_ID });
                  }}
                  className="p-1.5 rounded-[6px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
                  title={
                    settings.tema === 'otomatik'
                      ? 'Tema: Otomatik (Gündüz beyaz / Gece siyah) - Tıklayarak Aydınlık moda geç'
                      : settings.tema === 'acik'
                      ? 'Tema: Aydınlık Mod - Tıklayarak Karanlık moda geç'
                      : 'Tema: Karanlık Mod - Tıklayarak Otomatik moda geç'
                  }
                >
                  {settings.tema === 'otomatik' ? (
                    <Sparkles className="w-3.5 h-3.5 text-[#2383E2]" />
                  ) : settings.tema === 'acik' ? (
                    <Sun className="w-3.5 h-3.5 text-[#EA580C]" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-[#9AA0A6]" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    kenar_cubugu_dar: !settings.kenar_cubugu_dar,
                  })
                }
                className="p-1.5 rounded-[6px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
                title={
                  settings.kenar_cubugu_dar
                    ? 'Kenar çubuğunu genişlet'
                    : 'Kenar çubuğunu daralt'
                }
              >
                {settings.kenar_cubugu_dar ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Top "Hızlı Ekle" & "Defter Sayfası Tara" Buttons */}
          <div className="px-2.5 pb-2 space-y-1.5">
            <button
              type="button"
              onClick={() => setIsPaletteOpen(true)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] shadow-2xs transition-colors"
              title="Hızlı Ekleme Komut Paleti (Ctrl+K)"
            >
              <div className="flex items-center gap-2 truncate">
                <Plus className="w-3.5 h-3.5 shrink-0 text-[#2383E2]" />
                {!settings.kenar_cubugu_dar && (
                  <span className="font-medium text-[#37352F] dark:text-[#EDEDEC]">
                    Hızlı Ekle / Sesli
                  </span>
                )}
              </div>
              {!settings.kenar_cubugu_dar && (
                <kbd className="px-1.5 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#191919] text-[10px] font-mono text-[#787774] border border-[#E9E9E7] dark:border-[#333332]">
                  Ctrl+K
                </kbd>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setNotebookScannerState({
                  isOpen: true,
                  initialPhoto: null,
                  sourcePinId: null,
                })
              }
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] bg-[#E7F3F8]/70 dark:bg-[#1E3240]/60 border border-[#D3E7F2] dark:border-[#2C485C] text-xs text-[#2383E2] dark:text-[#6EB5FF] hover:opacity-90 transition-opacity"
              title="El yazısı defter sayfasını tara"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              {!settings.kenar_cubugu_dar && (
                <span className="font-medium truncate">Defter sayfası tara</span>
              )}
            </button>
          </div>

          {/* Primary Navigation Sections: Asistan, Bugün, ⏳ Yaklaşanlar, Harita, Takvim, Gelen Kutusu */}
          <nav className="px-2.5 space-y-0.5">
            {[
              {
                id: 'asistan' as ActiveView,
                label: 'Asistan',
                icon: Sparkles,
                count: 0,
              },
              {
                id: 'bugun' as ActiveView,
                label: 'Bugün',
                icon: CheckSquare,
                count: todayPins.filter((p) => p.durum !== 'tamamlandi').length,
              },
              {
                id: 'yaklasanlar' as ActiveView,
                label: '⏳ Yaklaşanlar',
                icon: Timer,
                count: strictlyActiveCountdowns.length,
              },
              {
                id: 'harita' as ActiveView,
                label: 'Harita',
                icon: MapIcon,
                count: tagFilteredPins.filter(
                  (p) =>
                    p.durum !== 'arsiv' &&
                    p.konum.tur === 'fiziksel' &&
                    p.konum.koordinat
                ).length,
              },
              {
                id: 'takvim' as ActiveView,
                label: 'Takvim',
                icon: Calendar,
                count: tagFilteredPins.filter(
                  (p) => p.durum !== 'arsiv' && p.zaman.baslangic
                ).length,
              },
              {
                id: 'gelen_kutusu' as ActiveView,
                label: 'Gelen Kutusu',
                icon: Inbox,
                count: inboxPins.length + gmailMessages.length,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] text-[13px] transition-colors ${
                    active
                      ? 'bg-[#EFEFED] dark:bg-[#2C2C2B] font-semibold text-[#37352F] dark:text-[#EDEDEC]'
                      : 'text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED]/60 dark:hover:bg-[#2C2C2B]/50'
                  }`}
                  title={item.label}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!settings.kenar_cubugu_dar && <span>{item.label}</span>}
                  </div>
                  {!settings.kenar_cubugu_dar && item.count > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[#787774]">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Shortened Tag Section: Top 5 Favorites + Collapsible "Tüm etiketler" (Aşama 3 — #9) */}
          {!settings.kenar_cubugu_dar && (
            <div className="flex-1 overflow-y-auto px-2.5 pt-4 pb-3 space-y-2">
              <div className="px-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#787774] flex items-center gap-1.5">
                  <Star className="w-3 h-3 text-[#D9730D]" />
                  Favori Etiketler
                </span>
                {selectedTag && (
                  <button
                    type="button"
                    onClick={() => setSelectedTag(null)}
                    className="text-[11px] text-[#2383E2] hover:underline"
                  >
                    Temizle
                  </button>
                )}
              </div>

              {/* Up to 5 Favorite Tags */}
              <div className="space-y-0.5">
                {favoriteTagItems.map((fav) => {
                  const isSel =
                    selectedTag !== null &&
                    toAsciiTagKey(selectedTag) === toAsciiTagKey(fav.fullPath);
                  return (
                    <div
                      key={fav.fullPath}
                      onClick={() =>
                        setSelectedTag(isSel ? null : fav.fullPath)
                      }
                      className={`group flex items-center justify-between px-2 py-1 rounded-[6px] text-xs cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#E7F3F8] text-[#2383E2] dark:bg-[#1E3240] dark:text-[#6EB5FF] font-medium'
                          : 'text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <Hash className="w-3 h-3 text-[#787774] shrink-0" />
                        <span className="truncate">{fav.fullPath}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleFavoriteTag(fav.fullPath);
                          }}
                          className="p-0.5 text-[#D9730D] hover:opacity-80"
                          title="Favorilerden çıkar"
                        >
                          <Star className="w-3 h-3 fill-current" />
                        </button>
                        {fav.count > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-[#787774]">
                            {fav.count}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Collapsible "Tüm etiketler" Link */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setIsAllTagsExpanded(!isAllTagsExpanded)}
                  className="w-full px-2 py-1 rounded-[6px] text-xs font-medium text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <FolderTree className="w-3 h-3" />
                    <span>Tüm etiketler ({flatTags.length})</span>
                  </span>
                  {isAllTagsExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>

                {isAllTagsExpanded && (
                  <div className="mt-1 space-y-0.5 pl-1 border-l border-[#E9E9E7] dark:border-[#2F2F2F]">
                    {tagTree.length === 0 ? (
                      <div className="px-2 py-1.5 text-[11px] text-[#787774]">
                        Henüz etiket yok (#iş, #çalışma, #ödev gibi ekleyin)
                      </div>
                    ) : (
                      tagTree.map((node) => (
                        <HierarchicalTagBranch
                          key={node.fullPath}
                          node={node}
                          selectedTag={selectedTag}
                          favoriteTags={settings.favori_etiketler || []}
                          onSelectTag={setSelectedTag}
                          onToggleFavorite={handleToggleFavoriteTag}
                        />
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Sidebar Footer: Ayarlar → Bağlantılar & Veri Yedekleme (Google Calendar moved out of sidebar per Aşama 3 — #9) */}
          <div className="mt-auto p-2.5 border-t border-[#E9E9E7] dark:border-[#2F2F2F] space-y-1.5">
            {needsBackupReminder && !settings.kenar_cubugu_dar && (
              <div className="p-2 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-[11px] flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <div>
                  Son yedeklemeden 7+ gün geçti.{' '}
                  <button
                    type="button"
                    onClick={() =>
                      setBackupModalState({ isOpen: true, tab: 'yedekleme' })
                    }
                    className="underline font-semibold"
                  >
                    Yedekle
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                setBackupModalState({ isOpen: true, tab: 'claude' })
              }
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[6px] text-xs font-medium text-[#2383E2] dark:text-[#6EB5FF] hover:bg-[#E7F3F8] dark:hover:bg-[#1E3240] transition-colors"
              title="Tüm Proje Kodlarını Claude'a Aktar (Kopyala & İndir)"
            >
              <div className="flex items-center gap-2 truncate">
                <Code className="w-3.5 h-3.5 shrink-0" />
                {!settings.kenar_cubugu_dar && (
                  <span>Claude Kod Paylaşımı</span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setBackupModalState({ isOpen: true, tab: 'baglantilar' })
              }
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[6px] text-xs text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B] transition-colors"
              title="Ayarlar, Bağlantılar (Google Calendar) ve Veri Yedekleme"
            >
              <div className="flex items-center gap-2 truncate">
                <Settings className="w-3.5 h-3.5 shrink-0" />
                {!settings.kenar_cubugu_dar && (
                  <span>Ayarlar & Bağlantılar</span>
                )}
              </div>
              {!settings.kenar_cubugu_dar && !needsAuth && googleUser && (
                <span
                  className="w-2 h-2 rounded-full bg-[#0F7B6C]"
                  title="Google Calendar Bağlı"
                />
              )}
            </button>
          </div>
        </aside>

        {/* Center Main Content Area */}
        <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative pb-14 md:pb-0">
          {/* Active Tag Filter Banner */}
          {selectedTag && (
            <div className="px-4 py-2 bg-[#E7F3F8] dark:bg-[#1E3240] border-b border-[#D3E7F2] dark:border-[#2C485C] flex items-center justify-between text-xs text-[#2383E2] dark:text-[#6EB5FF] shrink-0">
              <span>
                Etiket filtresi: <strong>#{selectedTag}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                className="inline-flex items-center gap-1 font-medium hover:underline"
              >
                <X className="w-3.5 h-3.5" />
                Filtreyi Kaldır
              </button>
            </div>
          )}

          {/* View 0: ASİSTAN (Uygulamanın Ana Amacı) */}
          {activeView === 'asistan' && (
            <AsistanView
              todayPins={todayPins}
              allPins={pins}
              nowMs={nowMs}
              strictlyActiveCountdownCount={strictlyActiveCountdowns.length}
              nearestCountdownText={todaySummaryParts.countdownText}
              userProgram={userProgram}
              onUpdateUserProgram={handleUpdateUserProgram}
              onToggleProgramItem={handleToggleProgramItem}
              yetkinlikDurumu={yetkinlikDurumu}
              onUpdateYetkinlikDurumu={handleUpdateYetkinlikDurumu}
              workoutProgram={workoutProgram}
              onUpdateWorkoutProgram={handleUpdateWorkoutProgram}
              editFocusSignal={asistanEditFocusSignal}
              onAddPins={handleSaveMultiplePins}
              onUpdatePin={(updated) => handleUpdatePin(updated, undefined, true)}
              onSelectPin={handleSelectAndFlyToPin}
              onNavigateView={(view) => setActiveView(view)}
              onOpenPalette={() => setIsPaletteOpen(true)}
              onOpenNotebookScanner={() =>
                setNotebookScannerState({
                  isOpen: true,
                  initialPhoto: null,
                  sourcePinId: null,
                })
              }
            />
          )}

          {/* View 1: BUGÜN (Başlık + Tıklanabilir Sayaç Özeti + Bugünün Görev Listesi) */}
          {activeView === 'bugun' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                {/* Bugün Header & Daily Summary */}
                <div className="px-5 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h1 className="text-lg font-bold text-[#37352F] dark:text-[#EDEDEC]">
                        Bugün
                      </h1>
                    </div>

                    {/* Dynamic Daily Summary Line with Clickable Nearest Countdown */}
                    <p className="text-xs text-[#787774] mt-1 font-medium">
                      <span>{todaySummaryParts.baseSummary}</span>
                      {todaySummaryParts.countdownText && (
                        <>
                          <span> · </span>
                          <button
                            type="button"
                            onClick={() => setActiveView('yaklasanlar')}
                            className="text-[#D9730D] dark:text-[#F6AD55] hover:underline font-semibold cursor-pointer"
                            title="Yaklaşanlar sayfasını aç"
                          >
                            {todaySummaryParts.countdownText}
                          </button>
                        </>
                      )}
                    </p>

                    {(() => {
                      const activeBugunWeek = aktifHaftaBul(
                        userProgram,
                        toIstanbulDateKey(nowMs)
                      );
                      if (!activeBugunWeek) return null;
                      const prog = haftaIlerlemesi(activeBugunWeek);
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveView('asistan');
                            window.setTimeout(() => {
                              document
                                .getElementById('asistan-programim-karti')
                                ?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'start',
                                });
                            }, 60);
                          }}
                          className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6B21A8] dark:text-[#C084FC] hover:underline cursor-pointer"
                          title="Asistan'daki Programım kartına git"
                        >
                          <span>
                            Bu hafta: {activeBugunWeek.baslik} · {prog.bitti}/{prog.toplam}
                          </span>
                        </button>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Search Input (includes handwritten transcript) */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#787774] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Kayıt veya el yazısı ara..."
                        className="pl-8 pr-6 py-1.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs text-[#37352F] dark:text-[#EDEDEC] focus:outline-none focus:border-[#2383E2] w-44 sm:w-52"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#787774]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setNotebookScannerState({
                          isOpen: true,
                          initialPhoto: null,
                          sourcePinId: null,
                        })
                      }
                      className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5]"
                      title="Defter sayfası tara"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#2383E2]" />
                      <span>Defter tara</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPaletteOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] text-xs font-medium hover:opacity-90 transition-opacity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Hızlı Ekle</span>
                    </button>
                  </div>
                </div>

                {/* Scrollable Task List */}
                <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5">
                  {isLoading ? (
                    <div className="py-8 text-center text-xs text-[#787774]">
                      Yükleniyor...
                    </div>
                  ) : (
                    <>
                      {/* A) AI Eng. Programı ve B) Antrenman Kartları (Görev listesinden önce) */}
                      <div className="space-y-2.5 mb-3">
                        <AiEngTodayCard
                          userProgram={userProgram}
                          workoutProgram={workoutProgram}
                          allPins={pins}
                          nowMs={nowMs}
                          todayKey={toIstanbulDateKey(nowMs)}
                          onUpdateUserProgram={handleUpdateUserProgram}
                          onToggleProgramItem={handleToggleProgramItem}
                          onAddPins={handleSaveMultiplePins}
                          onEditProgram={() => {
                            setActiveView('asistan');
                            setAsistanEditFocusSignal({
                              section: 'program',
                              ts: Date.now(),
                            });
                          }}
                        />

                        <WorkoutTodayCard
                          workoutProgram={workoutProgram}
                          todayKey={toIstanbulDateKey(nowMs)}
                          forceExpandTick={workoutForceExpandTick}
                          onUpdateWorkoutProgram={handleUpdateWorkoutProgram}
                          onEditWorkout={() =>
                            setBackupModalState({
                              isOpen: true,
                              tab: 'antrenman',
                            })
                          }
                        />
                      </div>

                      {todayPins.length === 0 ? (
                        <div className="py-6 px-4 text-center space-y-2">
                          <p className="text-xs text-[#787774]">
                            Bugün için planlanmış bir görev, sınav veya toplantı görünmüyor.
                          </p>
                          <div className="flex items-center justify-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setIsPaletteOpen(true)}
                              className="px-3 py-1.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#2C2C2B] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium hover:bg-[#EFEFED] dark:hover:bg-[#333332]"
                            >
                              + Yeni Kayıt Ekle
                            </button>
                          </div>
                        </div>
                      ) : (
                        todayPins.map((pin) => {
                      const typeMeta = getPinTypeMeta(pin.tip);
                      const colorMeta = getPinColorMeta(pin);
                      const prioMeta = getPriorityMeta(pin.oncelik);
                      const cd = computeItemCountdown(pin, nowMs);
                      const isDone = pin.durum === 'tamamlandi';
                      const isOverdue = isOverdueTask(pin);
                      const isGoogle = isGoogleSourcePin(pin);
                      const visiblePinTags = getVisiblePinTags(pin);
                      const hasPhotos = (pin.fotograflar?.length || 0) > 0;
                      const recurring = isRecurringPin(pin);
                      const hasCountdown = Boolean(
                        pin.countdown?.enabled ?? pin.geri_sayim?.goster
                      );
                      const rruleSummary = recurring
                        ? formatRRuleTurkishSummary(
                            getPinRRule(pin),
                            pin.zaman.baslangic
                          )
                        : '';
                      const locDisplay = formatPinLocationDisplay(pin);
                      const masterId = pin._orijinal_pin_id || pin.id;
                      const rowKey = pin._tekrar_tarihi
                        ? `${masterId}:${pin._tekrar_tarihi}`
                        : pin.id;

                      return (
                        <div
                          key={rowKey}
                          onMouseEnter={() => setHoveredPinId(masterId)}
                          onMouseLeave={() => setHoveredPinId(null)}
                          onClick={() =>
                            handleSelectAndFlyToPin(masterId, pin._tekrar_tarihi)
                          }
                          className={`group relative flex items-start gap-3 px-3.5 py-2.5 rounded-[6px] border border-l-[3px] ${
                            colorMeta.stripeClass
                          } transition-all duration-150 cursor-pointer ${
                            selectedPinId === masterId
                              ? 'bg-[#F7F7F5] dark:bg-[#262625] border-[#2383E2]'
                              : 'bg-white dark:bg-[#202020] border-[#E9E9E7] dark:border-[#2F2F2F] hover:bg-[#F7F7F5] dark:hover:bg-[#262625]'
                          }`}
                        >
                          {/* Checkbox (Requirement #7: affects only that occurrence if recurring) */}
                          <input
                            type="checkbox"
                            checked={isDone}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() =>
                              handleToggleCompletePinOrOccurrence(
                                pin,
                                pin._tekrar_tarihi
                              )
                            }
                            className="mt-1 w-4 h-4 rounded border-[#E9E9E7] text-[#2383E2] cursor-pointer shrink-0"
                          />

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span>{pin.emoji}</span>
                              <span
                                className={`text-[14px] font-medium truncate ${
                                  isDone
                                    ? 'line-through text-[#787774]'
                                    : 'text-[#37352F] dark:text-[#EDEDEC]'
                                }`}
                              >
                                {pin.baslik}
                              </span>

                              {hasCountdown && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#FAEBDD] dark:bg-[#42301B] text-[#D9730D] dark:text-[#F6AD55] text-[10px] font-semibold border border-[#F3D5B5] dark:border-[#5C4326]"
                                  title="Sayaç açık"
                                >
                                  ⏳
                                </span>
                              )}

                              {/* Requirement #4: ↻ Icon on Recurring Cards */}
                              {recurring && (
                                <span
                                  className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[10px] font-semibold border border-[#D3E7F2] dark:border-[#2C485C]"
                                  title={rruleSummary}
                                >
                                  <span>↻</span>
                                  <span className="hidden sm:inline max-w-[160px] truncate">
                                    {rruleSummary}
                                  </span>
                                </span>
                              )}

                              {/* Requirement #7: Show next occurrence date after completion ("Sonraki: 1 Kasım Salı") */}
                              {isDone && pin._sonraki_tekrar_metni && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[#EDF3EC] dark:bg-[#223527] text-[#448361] dark:text-[#7CC39B] text-[10px] font-semibold border border-[#CBE3D4] dark:border-[#2F4F3A]">
                                  {pin._sonraki_tekrar_metni}
                                </span>
                              )}

                              {/* Aşama 2 (#8): "Google" Source Badge */}
                              {isGoogle && (
                                <span className="px-1.5 py-0.2 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[10px] font-semibold border border-[#D3E7F2] dark:border-[#2C485C]">
                                  Google
                                </span>
                              )}

                              {/* Aşama 5 (#12): Photo Indicator Icon on Card */}
                              {hasPhotos && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#F1F1EF] dark:bg-[#2C2C2B] text-[#787774] text-[10px] font-medium"
                                  title={`${pin.fotograflar?.length} fotoğraf eklendi`}
                                >
                                  <ImageIcon className="w-3 h-3" />
                                  <span>{pin.fotograflar?.length}</span>
                                </span>
                              )}
                            </div>

                            {/* Metadata Row with Pure Countdown Label & Clickable Location (Madde 3, 12, 13) */}
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#787774]">
                              <span className="font-mono tabular-nums text-[#37352F] dark:text-[#EDEDEC]">
                                {formatTurkishDateTime(
                                  pin.zaman.baslangic,
                                  pin.zaman.tum_gun,
                                  pin.zaman.bitis
                                )}
                              </span>

                              {cd && (
                                <>
                                  <span>·</span>
                                  <span
                                    className={`font-mono tabular-nums font-medium ${
                                      isOverdue || cd.tone === 'critical'
                                        ? 'text-[#D44C47] font-semibold'
                                        : cd.tone === 'warning'
                                        ? 'text-[#D9730D]'
                                        : cd.tone === 'past'
                                        ? 'text-[#787774]'
                                        : 'text-[#2383E2]'
                                    }`}
                                  >
                                    {cd.label}
                                  </span>
                                </>
                              )}

                              {locDisplay && (
                                <>
                                  <span>·</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleShowPinLocationOnMap(pin);
                                    }}
                                    className="inline-flex items-center gap-1 truncate max-w-[240px] text-[#2383E2] dark:text-[#6EB5FF] hover:underline font-medium"
                                    title={
                                      pin.konum.koordinat
                                        ? 'Haritada göster'
                                        : 'Haritada bul'
                                    }
                                  >
                                    <span>📍 {locDisplay}</span>
                                  </button>
                                </>
                              )}

                              {visiblePinTags.length > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#787774]">
                                    {visiblePinTags
                                      .slice(0, 2)
                                      .map((t) => `#${t}`)
                                      .join(' ')}
                                  </span>
                                </>
                              )}

                              <span>·</span>
                              <span
                                className={`px-1.5 py-0.2 rounded text-[11px] font-medium ${typeMeta.bgLight} ${typeMeta.textLight}`}
                              >
                                {typeMeta.label}
                              </span>

                              {prioMeta && pin.oncelik && pin.oncelik !== 'P3' && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[11px] font-medium ${prioMeta.bgClass} ${prioMeta.textClass}`}
                                >
                                  {prioMeta.short}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Aşama 2 (#4) & Requirement #7: Quick Action Buttons */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 flex flex-wrap items-center gap-1 transition-opacity shrink-0"
                          >
                            {/* Madde 13: "Haritada göster" / "Haritada bul" */}
                            {pin.konum.tur !== 'cevrimici' && locDisplay && (
                              <button
                                type="button"
                                onClick={() => handleShowPinLocationOnMap(pin)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-medium hover:opacity-90"
                                title={
                                  pin.konum.koordinat
                                    ? 'Harita sekmesinde bu pine odaklan'
                                    : 'Harita sekmesinde bu konumu ara'
                                }
                              >
                                <MapIcon className="w-3 h-3" />
                                <span>
                                  {pin.konum.koordinat
                                    ? 'Haritada göster'
                                    : 'Haritada bul'}
                                </span>
                              </button>
                            )}

                            {/* Online Meeting: "Katıl" */}
                            {pin.konum.baglanti_url && (
                              <a
                                href={pin.konum.baglanti_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[11px] font-medium hover:opacity-90"
                                title="Toplantıya yeni sekmede katıl"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Katıl</span>
                              </a>
                            )}

                            {/* Physical Location: "Yol tarifi" */}
                            {pin.konum.koordinat && (
                              <a
                                href={`https://www.google.com/maps/dir/?api=1&destination=${pin.konum.koordinat.lat},${pin.konum.koordinat.lng}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#EDF3EC] dark:bg-[#223527] text-[#448361] dark:text-[#7CC39B] text-[11px] font-medium hover:opacity-90"
                                title="Google Maps yol tarifini yeni sekmede aç"
                              >
                                <Navigation className="w-3 h-3" />
                                <span>Yol tarifi</span>
                              </a>
                            )}

                            {/* Task / Item: "Tamamla" (affects only that occurrence if recurring) */}
                            {!isDone && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleCompletePinOrOccurrence(
                                    pin,
                                    pin._tekrar_tarihi
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#2C2C2B] hover:bg-[#EDF3EC] dark:hover:bg-[#223527] text-[#37352F] dark:text-[#EDEDEC] hover:text-[#448361] text-[11px] font-medium border border-[#E9E9E7] dark:border-[#3D3D3B]"
                              >
                                <Check className="w-3 h-3" />
                                <span>Tamamla</span>
                              </button>
                            )}

                            {/* Requirement #7: Recurring Item: "Bu seferlik atla" */}
                            {!isDone && recurring && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSkipOccurrenceOnce(
                                    pin,
                                    pin._tekrar_tarihi
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#2C2C2B] hover:bg-[#FAEBDD] dark:hover:bg-[#42301B] text-[#787774] hover:text-[#D9730D] text-[11px] font-medium border border-[#E9E9E7] dark:border-[#3D3D3B]"
                                title="Bu tekrarı atla"
                              >
                                <SkipForward className="w-3 h-3" />
                                <span>Bu seferlik atla</span>
                              </button>
                            )}

                            {/* Task / Item: "Ertele" Dropdown */}
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenSnoozePinId(
                                    openSnoozePinId === rowKey ? null : rowKey
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#2C2C2B] hover:bg-[#EFEFED] text-[#37352F] dark:text-[#EDEDEC] text-[11px] font-medium border border-[#E9E9E7] dark:border-[#3D3D3B]"
                              >
                                <Clock className="w-3 h-3" />
                                <span>Ertele</span>
                              </button>

                              {openSnoozePinId === rowKey && (
                                <div className="absolute right-0 top-full mt-1 z-40 w-44 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] shadow-lg p-1 space-y-0.5 text-xs">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSnoozePin(
                                        pin,
                                        '15dk',
                                        undefined,
                                        pin._tekrar_tarihi
                                      )
                                    }
                                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                                  >
                                    15 dk
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSnoozePin(
                                        pin,
                                        '1saat',
                                        undefined,
                                        pin._tekrar_tarihi
                                      )
                                    }
                                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                                  >
                                    1 saat
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSnoozePin(
                                        pin,
                                        'bu_aksam',
                                        undefined,
                                        pin._tekrar_tarihi
                                      )
                                    }
                                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                                  >
                                    Bu akşam (20:00)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSnoozePin(
                                        pin,
                                        'yarin',
                                        undefined,
                                        pin._tekrar_tarihi
                                      )
                                    }
                                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                                  >
                                    Yarın (09:00)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCustomSnoozePinId(rowKey);
                                      setCustomSnoozeValue(
                                        pin.zaman.baslangic
                                          ? pin.zaman.baslangic.slice(0, 16)
                                          : ''
                                      );
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#F7F7F5] dark:hover:bg-[#333332] text-[#2383E2] font-medium"
                                  >
                                    Tarih seç…
                                  </button>

                                  {customSnoozePinId === rowKey && (
                                    <div className="p-1.5 border-t border-[#E9E9E7] dark:border-[#3D3D3B] space-y-1.5">
                                      <input
                                        type="datetime-local"
                                        value={customSnoozeValue}
                                        onChange={(e) =>
                                          setCustomSnoozeValue(e.target.value)
                                        }
                                        className="w-full px-1.5 py-1 text-[11px] rounded bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (customSnoozeValue) {
                                            handleSnoozePin(
                                              pin,
                                              'custom',
                                              `${customSnoozeValue}:00+03:00`,
                                              pin._tekrar_tarihi
                                            );
                                          }
                                        }}
                                        className="w-full py-1 rounded bg-[#2383E2] text-white text-[11px] font-medium"
                                      >
                                        Uygula
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {hasCountdown && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleTogglePinCountdown(pin, false)
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#FAEBDD] dark:bg-[#42301B] hover:bg-[#FDEBEC] dark:hover:bg-[#422325] text-[#D9730D] dark:text-[#F6AD55] hover:text-[#D44C47] text-[11px] font-medium border border-[#F3D5B5] dark:border-[#5C4326]"
                                title="Bu kaydın geri sayım sayacını kaldır"
                              >
                                <span>⏳</span>
                                <span>Sayacı kaldır</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                handleDeletePin(masterId, pin._tekrar_tarihi)
                              }
                              className="p-1 rounded text-[#787774] hover:text-[#D44C47]"
                              title="Kaydı Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* View 2: YAKLAŞANLAR (Dedicated Vertical Countdown List with Relative Groups) */}
          {activeView === 'yaklasanlar' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Yaklaşanlar Header */}
              <div className="px-5 py-3.5 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div>
                  <h1 className="text-lg font-bold text-[#37352F] dark:text-[#EDEDEC]">
                    Yaklaşanlar
                  </h1>
                  <p className="text-xs text-[#787774] mt-1 font-medium">
                    {yaklasanlarSummaryText}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsSelectFromCalendarOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5] dark:hover:bg-[#2C2C2B] transition-colors"
                  >
                    <span>⏳</span>
                    <span>Takvimden seç</span>
                  </button>
                </div>
              </div>

              {/* Single Vertical List Grouped by Relative Time */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
                {yaklasanlarGroups.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-3 border border-dashed border-[#E9E9E7] dark:border-[#2F2F2F] rounded-[6px] max-w-lg mx-auto my-6">
                    <Timer className="w-7 h-7 text-[#787774] mx-auto opacity-60" />
                    <p className="text-sm font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                      Henüz sayaç yok
                    </p>
                    <p className="text-xs text-[#787774]">
                      Takviminizdeki sınav, toplantı ve etkinlikleri seçerek veya yeni bir kayıt oluşturarak geri sayım başlatabilirsiniz.
                    </p>
                    <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                      <button
                        type="button"
                        onClick={() => setIsSelectFromCalendarOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-[#FAEBDD] dark:bg-[#42301B] border border-[#F3D5B5] dark:border-[#5C4326] text-[#D9730D] dark:text-[#F6AD55] text-xs font-semibold hover:opacity-90"
                      >
                        <span>⏳</span>
                        <span>Takvimden seç</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPaletteOpen(true)}
                        className="px-3.5 py-1.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#2C2C2B] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#333332]"
                      >
                        + Yeni Kayıt Ekle
                      </button>
                    </div>
                  </div>
                ) : (
                  yaklasanlarGroups.map((group) => (
                    <section key={group.id} className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-[#787774]">
                          {group.title}
                        </h2>
                        <span className="text-[11px] font-mono tabular-nums text-[#787774]">
                          {group.items.length}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {group.items.map((c) => {
                          const pin = c.pin;
                          const masterId = pin._orijinal_pin_id || pin.id;
                          const rowKey = `${masterId}:${pin._tekrar_tarihi || c.targetStartIso}`;
                          const isSelected = selectedPinId === masterId;
                          const typeMeta = getPinTypeMeta(pin.tip);
                          const colorMeta = getPinColorMeta(pin);
                          const prioMeta = getPriorityMeta(pin.oncelik);
                          const visiblePinTags = getVisiblePinTags(pin);
                          const isGoogle = isGoogleSourcePin(pin);
                          const recurring = isRecurringPin(pin);
                          const rruleSummary = recurring
                            ? formatRRuleTurkishSummary(
                                getPinRRule(pin),
                                pin.zaman.baslangic
                              )
                            : '';
                          const locDisplay = formatPinLocationDisplay(pin);
                          const isPastItem = c.pureState === 'past';

                          const labelToneClasses =
                            c.tone === 'critical'
                              ? 'text-[#D44C47] dark:text-[#F28B82]'
                              : c.tone === 'warning'
                              ? 'text-[#D9730D] dark:text-[#F6AD55]'
                              : c.tone === 'past'
                              ? 'text-[#787774] dark:text-[#9B9A97]'
                              : 'text-[#37352F] dark:text-[#EDEDEC]';

                          const barToneClasses =
                            c.tone === 'critical'
                              ? 'bg-[#D44C47]'
                              : c.tone === 'warning'
                              ? 'bg-[#D9730D]'
                              : c.tone === 'past'
                              ? 'bg-[#9B9A97]'
                              : 'bg-[#2383E2]';

                          return (
                            <div
                              key={rowKey}
                              tabIndex={0}
                              role="listitem"
                              aria-label={`${pin.baslik}: ${c.label}`}
                              onClick={() =>
                                handleSelectAndFlyToPin(
                                  masterId,
                                  pin._tekrar_tarihi
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.target !== e.currentTarget) return;
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSelectAndFlyToPin(
                                    masterId,
                                    pin._tekrar_tarihi
                                  );
                                } else if (e.key === 'Delete') {
                                  e.preventDefault();
                                  handleTogglePinCountdown(pin, false);
                                }
                              }}
                              className={`group relative w-full rounded-[6px] border border-l-[3px] ${
                                colorMeta.stripeClass
                              } px-4 py-3 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2] ${
                                isPastItem ? 'opacity-60' : ''
                              } ${
                                isSelected
                                  ? 'bg-[#F7F7F5] dark:bg-[#262625] border-[#2383E2]'
                                  : 'bg-white dark:bg-[#202020] border-[#E9E9E7] dark:border-[#2F2F2F] hover:bg-[#F7F7F5] dark:hover:bg-[#262625]'
                              }`}
                            >
                              <div className="flex items-center gap-4 min-w-0">
                                {/* Left: Large Remaining Time (font-mono tabular-nums, colored by tone) */}
                                <div className="w-24 sm:w-28 shrink-0 flex flex-col justify-center">
                                  <span
                                    className={`text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight leading-tight ${labelToneClasses}`}
                                  >
                                    {c.label}
                                  </span>
                                </div>

                                {/* Middle: Type Icon + Single-line Truncated Title, Date & Tags Below */}
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="shrink-0 text-base leading-none">
                                      {pin.emoji || typeMeta.defaultEmoji}
                                    </span>
                                    <span className="text-[14px] font-semibold text-[#37352F] dark:text-[#EDEDEC] truncate">
                                      {pin.baslik}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#787774]">
                                    <span className="font-mono tabular-nums text-[#37352F] dark:text-[#EDEDEC]">
                                      {formatTurkishDateTime(
                                        c.targetStartIso,
                                        pin.zaman.tum_gun,
                                        c.targetEndIso
                                      )}
                                    </span>

                                    <span>·</span>
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[11px] font-medium ${typeMeta.bgLight} ${typeMeta.textLight}`}
                                    >
                                      {typeMeta.label}
                                    </span>

                                    {prioMeta &&
                                      pin.oncelik &&
                                      pin.oncelik !== 'P3' && (
                                        <span
                                          className={`px-1.5 py-0.2 rounded text-[11px] font-medium ${prioMeta.bgClass} ${prioMeta.textClass}`}
                                        >
                                          {prioMeta.short}
                                        </span>
                                      )}

                                    {recurring && (
                                      <span
                                        className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[10px] font-semibold border border-[#D3E7F2] dark:border-[#2C485C]"
                                        title={rruleSummary}
                                      >
                                        <span>↻</span>
                                        <span className="hidden sm:inline max-w-[140px] truncate">
                                          {rruleSummary}
                                        </span>
                                      </span>
                                    )}

                                    {isGoogle && (
                                      <span className="px-1.5 py-0.2 rounded bg-[#E7F3F8] dark:bg-[#1E3240] text-[#2383E2] dark:text-[#6EB5FF] text-[10px] font-semibold border border-[#D3E7F2] dark:border-[#2C485C]">
                                        Google
                                      </span>
                                    )}

                                    {locDisplay && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleShowPinLocationOnMap(pin);
                                        }}
                                        className="inline-flex items-center gap-1 truncate max-w-[200px] text-[#2383E2] dark:text-[#6EB5FF] hover:underline font-medium"
                                        title={
                                          pin.konum.koordinat
                                            ? 'Haritada göster'
                                            : 'Haritada bul'
                                        }
                                      >
                                        <span>📍 {locDisplay}</span>
                                      </button>
                                    )}

                                    {visiblePinTags.length > 0 && (
                                      <span className="text-[#787774]">
                                        {visiblePinTags
                                          .slice(0, 3)
                                          .map((t) => `#${t}`)
                                          .join(' ')}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Right: "Detay" and "Sayacı kaldır" Actions (Hover, Focus-within, Touch, and ⋯ Menu) */}
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="shrink-0 flex items-center gap-1.5"
                                >
                                  <div className="hidden sm:flex items-center gap-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                                    <button
                                      type="button"
                                      aria-label={`${pin.baslik} detayını aç`}
                                      onClick={() =>
                                        handleSelectAndFlyToPin(
                                          masterId,
                                          pin._tekrar_tarihi
                                        )
                                      }
                                      className="px-2.5 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#2C2C2B] hover:bg-[#EFEFED] dark:hover:bg-[#333332] text-[#37352F] dark:text-[#EDEDEC] text-xs font-medium border border-[#E9E9E7] dark:border-[#3D3D3B]"
                                    >
                                      Detay
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`${pin.baslik} sayacını kaldır`}
                                      onClick={() =>
                                        handleTogglePinCountdown(pin, false)
                                      }
                                      className="px-2.5 py-1 rounded-[5px] bg-[#FAEBDD] dark:bg-[#42301B] hover:bg-[#FDEBEC] dark:hover:bg-[#422325] text-[#D9730D] dark:text-[#F6AD55] hover:text-[#D44C47] text-xs font-medium border border-[#F3D5B5] dark:border-[#5C4326]"
                                    >
                                      Sayacı kaldır
                                    </button>
                                  </div>

                                  {/* Touch / Compact "⋯" Action Menu Button */}
                                  <div className="relative sm:hidden">
                                    <button
                                      type="button"
                                      aria-label={`${pin.baslik} işlemleri`}
                                      onClick={() =>
                                        setOpenCountdownMenuKey(
                                          openCountdownMenuKey === rowKey
                                            ? null
                                            : rowKey
                                        )
                                      }
                                      className="px-2 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#2C2C2B] border border-[#E9E9E7] dark:border-[#3D3D3B] text-xs font-bold text-[#37352F] dark:text-[#EDEDEC]"
                                    >
                                      ⋯
                                    </button>
                                    {openCountdownMenuKey === rowKey && (
                                      <div className="absolute right-0 top-full mt-1 z-40 w-36 rounded-[6px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#3D3D3B] shadow-lg p-1 space-y-0.5 text-xs">
                                        <button
                                          type="button"
                                          aria-label={`${pin.baslik} detayını aç`}
                                          onClick={() => {
                                            setOpenCountdownMenuKey(null);
                                            handleSelectAndFlyToPin(
                                              masterId,
                                              pin._tekrar_tarihi
                                            );
                                          }}
                                          className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#F7F7F5] dark:hover:bg-[#333332]"
                                        >
                                          Detay
                                        </button>
                                        <button
                                          type="button"
                                          aria-label={`${pin.baslik} sayacını kaldır`}
                                          onClick={() => {
                                            setOpenCountdownMenuKey(null);
                                            handleTogglePinCountdown(pin, false);
                                          }}
                                          className="w-full text-left px-2.5 py-1.5 rounded text-[#D44C47] hover:bg-[#FDEBEC] dark:hover:bg-[#422325]"
                                        >
                                          Sayacı kaldır
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Bottom: Thin Progress Bar (startedAt -> startAt) */}
                              <div className="w-full h-1 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden mt-2.5">
                                <div
                                  className={`h-full transition-all duration-300 ${barToneClasses}`}
                                  style={{ width: `${c.progressPercent}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))
                )}
              </div>
            </div>
          )}

          {/* View 3: HARİTA (Full-Height Map with Recurring Pins, Filter Toggle & Hidden Filter Notice per Madde 13) */}
          {activeView === 'harita' && (
            <div className="flex-1 w-full h-full">
              <MapCanvas
                pins={mainMapPins}
                selectedPinId={selectedPinId}
                hoveredPinId={hoveredPinId}
                flyToTarget={flyToTarget}
                externalSearchRequest={mapExternalSearchRequest}
                hiddenFilterNotice={
                  isRevealedPinHiddenByFilter
                    ? {
                        onClearFilters: () => {
                          setSelectedTag(null);
                          setSearchQuery('');
                          setShowRecurringOnMap(true);
                          setTemporarilyRevealedMapPinId(null);
                        },
                      }
                    : null
                }
                onSelectPin={handleSelectAndFlyToPin}
                onDoubleClickMapCreatePin={handleDoubleClickMapCreatePin}
                darkMode={isDarkTheme}
                showRecurringFilterToggle={true}
                showRecurringPins={showRecurringOnMap}
                onToggleShowRecurringPins={handleToggleShowRecurringOnMap}
              />
            </div>
          )}

          {/* View 4: TAKVİM */}
          {activeView === 'takvim' && (
            <CalendarView
              pins={tagFilteredPins}
              workoutProgram={workoutProgram}
              nowMs={nowMs}
              selectedPinId={selectedPinId}
              onSelectPin={handleSelectAndFlyToPin}
              onSelectWorkoutDay={(dayId, dateKey) =>
                setCalendarWorkoutDetail({ dayId, dateKey })
              }
              onCreateCalendarPin={(pin) => handleSaveNewPin(pin, false)}
              onExportIcs={handleExportIcs}
              onOpenGoogleCalendarModal={() =>
                setIsGoogleCalendarModalOpen(true)
              }
              isGoogleConnected={!needsAuth && Boolean(googleUser)}
              onTogglePinCountdown={(pin) => handleTogglePinCountdown(pin)}
            />
          )}

          {/* View 5: GELEN KUTUSU with Gmail Integration & Notebook Scanner */}
          {activeView === 'gelen_kutusu' && (
            <InboxView
              inboxPins={inboxPins}
              emails={gmailMessages}
              isLoadingEmails={isLoadingGmail}
              emailError={gmailError}
              googleUser={googleUser}
              needsAuth={needsAuth}
              isLoggingIn={isLoggingIn}
              userEmail={gmailUserEmail}
              onLogin={handleGoogleLogin}
              onRefreshEmails={() => handleFetchGmail()}
              onConvertEmailToPin={handleConvertEmailToPin}
              onSelectPin={(id) => setSelectedPinId(id)}
              onUpdatePin={handleUpdatePin}
              onOpenScanner={(photo, sourcePinId) =>
                setNotebookScannerState({
                  isOpen: true,
                  initialPhoto: photo || null,
                  sourcePinId: sourcePinId || null,
                })
              }
              onOpenPalette={() => setIsPaletteOpen(true)}
              onShowPinOnMap={handleShowPinLocationOnMap}
              convertedEmailIds={convertedEmailIds}
            />
          )}
        </main>

        {/* Right Side Peek Detail Panel */}
        {selectedPin && (
          <SidePeekPanel
            pin={selectedPin}
            allPins={pins}
            nowMs={nowMs}
            onClose={() => setSelectedPinId(null)}
            onUpdatePin={handleUpdatePin}
            onDeletePin={(id) =>
              handleDeletePin(id, selectedOccurrenceDateKey || undefined)
            }
            onSelectLinkedPin={handleSelectAndFlyToPin}
            onShowOnMap={handleShowPinLocationOnMap}
            onOpenGoogleCalendarModal={() =>
              setIsGoogleCalendarModalOpen(true)
            }
            onOpenPhotoLightbox={(photo) =>
              setLightboxState({ pinId: selectedPin.id, photo })
            }
            onScanPhotoAsNotebook={(photo, sourceId) =>
              setNotebookScannerState({
                isOpen: true,
                initialPhoto: photo,
                sourcePinId: sourceId,
              })
            }
          />
        )}
      </div>

      {/* Floating Countdown Window (if opened) */}
      <CountdownWindow
        isOpen={settings.geri_sayim_penceresi_acik}
        pins={todayPins}
        nowMs={nowMs}
        onClose={() => updateSettings({ geri_sayim_penceresi_acik: false })}
        onSelectPin={handleSelectAndFlyToPin}
        onCompletePin={(pinId) => {
          const target = pins.find((p) => p.id === pinId);
          if (target) {
            handleToggleCompletePinOrOccurrence(target);
          }
        }}
        onQuickCreateCountdownEvent={async (baslik, tarihSaatIso) => {
          const nowIso = new Date().toISOString();
          await handleSaveNewPin(
            {
              id: `pin-cd-${Date.now()}`,
              tip: 'toplanti',
              emoji: '⏱️',
              baslik,
              durum: 'aktif',
              olusturma: nowIso,
              guncelleme: nowIso,
              tamamlanma: null,
              zaman: {
                baslangic: tarihSaatIso,
                bitis: null,
                tum_gun: false,
              },
              konum: { tur: 'yok', metin: '' },
              kisiler: [],
              etiketler: ['geri-sayim'],
              oncelik: 'P1',
              not: '',
              not_bloklari: [
                { id: `blk-${Date.now()}`, tip: 'paragraf', icerik: '' },
              ],
              fotograflar: [],
              geri_sayim: {
                goster: true,
                baslangic: nowIso,
              },
              hatirlatma_dk: 10,
              tekrar: null,
              rrule: null,
              tekrar_istisnalari: {},
              ham_metin: null,
              kaynak: 'takvim',
            },
            false
          );
        }}
      />

      {/* Aşama 2 (#6) & Requirement #9: Interactive In-App Reminder Toast with "Ertele 10 dk" & "Tamamla" */}
      {activeReminderToast && (
        <div className="fixed top-4 right-4 z-50 w-80 rounded-[6px] bg-white dark:bg-[#262625] border border-[#2383E2] shadow-xl p-3.5 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[#2383E2] dark:text-[#6EB5FF]">
              <Bell className="w-4 h-4 shrink-0" />
              <span>Hatırlatma</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveReminderToast(null)}
              className="text-[#787774] hover:text-[#37352F]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div>
            <div className="font-semibold text-sm text-[#37352F] dark:text-[#EDEDEC]">
              {activeReminderToast.baslik}
            </div>
            {activeReminderToast.konumMetni && (
              <div className="text-[#787774] mt-0.5">
                📍 {activeReminderToast.konumMetni}
              </div>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                const target = pins.find(
                  (p) => p.id === activeReminderToast.pinId
                );
                const occKey = activeReminderToast.occurrenceDateKey;
                setActiveReminderToast(null);
                if (target) {
                  const baseMs = Math.max(
                    Date.now(),
                    target.zaman.baslangic
                      ? new Date(target.zaman.baslangic).getTime()
                      : Date.now()
                  );
                  const iso = formatIstanbulIsoFromMs(baseMs + 10 * 60 * 1000);
                  handleSnoozePin(target, 'custom', iso, occKey);
                }
              }}
              className="px-2.5 py-1 rounded-[5px] bg-[#F7F7F5] dark:bg-[#191919] border border-[#E9E9E7] dark:border-[#3D3D3B] font-medium hover:bg-[#EFEFED]"
            >
              Ertele 10 dk
            </button>
            <button
              type="button"
              onClick={() => {
                const target = pins.find(
                  (p) => p.id === activeReminderToast.pinId
                );
                const occKey = activeReminderToast.occurrenceDateKey;
                setActiveReminderToast(null);
                if (target) {
                  handleToggleCompletePinOrOccurrence(target, occKey);
                }
              }}
              className="px-2.5 py-1 rounded-[5px] bg-[#448361] text-white font-medium hover:opacity-90"
            >
              Tamamla
            </button>
          </div>
        </div>
      )}

      {/* Aşama 2 (#5): 6-Second Undo Toast Notification ("Görev silindi · Geri al") */}
      {lastUndoAction && (
        <div className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-[6px] bg-[#37352F] text-white text-xs shadow-lg">
          <span>{lastUndoAction.label}</span>
          <span>·</span>
          <button
            type="button"
            onClick={handleTriggerUndo}
            className="inline-flex items-center gap-1 font-semibold text-[#6EB5FF] hover:underline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Geri al</span>
          </button>
        </div>
      )}

      {/* Desktop Bottom-Center Assistant Launcher Button */}
      <div className="hidden md:flex fixed bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
        <button
          type="button"
          onClick={() => setActiveView('asistan')}
          aria-label="Asistanı Aç"
          className={`pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-full shadow-lg border transition-all active:scale-95 ${
            activeView === 'asistan'
              ? 'bg-gradient-to-r from-[#2383E2] to-indigo-600 text-white border-transparent ring-4 ring-[#2383E2]/20'
              : 'bg-white dark:bg-[#262625] text-[#37352F] dark:text-[#EDEDEC] border-[#E9E9E7] dark:border-[#3D3D3B] hover:border-[#2383E2]'
          }`}
        >
          <Sparkles
            className={`w-4 h-4 ${
              activeView === 'asistan' ? 'text-white' : 'text-[#2383E2]'
            }`}
          />
          <span className="text-xs font-semibold">Asistan</span>
        </button>
      </div>

      {/* Mobile Floating "+" Quick-Add Button */}
      <button
        type="button"
        onClick={() => setIsPaletteOpen(true)}
        aria-label="Hızlı Ekle"
        className="md:hidden fixed bottom-16 right-4 z-30 w-11 h-11 rounded-full bg-[#37352F] dark:bg-[#EDEDEC] text-white dark:text-[#191919] shadow-lg flex items-center justify-center"
      >
        <Plus className="w-5 h-5" />
      </button>

      {/* Mobile Bottom Navigation Bar — Center Dedicated Assistant Icon */}
      <nav
        aria-label="Mobil Alt Menü"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#F7F7F5] dark:bg-[#202020] border-t border-[#E9E9E7] dark:border-[#2F2F2F] grid grid-cols-7 items-center"
      >
        {[
          { id: 'bugun' as ActiveView, label: 'Bugün', icon: CheckSquare },
          { id: 'yaklasanlar' as ActiveView, label: 'Yaklaşan', icon: Timer },
          { id: 'harita' as ActiveView, label: 'Harita', icon: MapIcon },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] ${
                active ? 'text-[#2383E2] font-semibold' : 'text-[#787774]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}

        {/* Centered Prominent Asistan Icon */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => setActiveView('asistan')}
            aria-label="Asistan"
            className={`-mt-4 flex flex-col items-center justify-center w-12 h-12 rounded-2xl shadow-lg border transition-all active:scale-95 ${
              activeView === 'asistan'
                ? 'bg-gradient-to-tr from-[#2383E2] to-indigo-600 text-white border-white/20 ring-4 ring-[#2383E2]/20'
                : 'bg-white dark:bg-[#2C2C2B] text-[#2383E2] border-[#E9E9E7] dark:border-[#3D3D3B]'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            <span className="text-[9px] font-bold leading-none mt-0.5">
              Asistan
            </span>
          </button>
        </div>

        {[
          { id: 'takvim' as ActiveView, label: 'Takvim', icon: Calendar },
          {
            id: 'gelen_kutusu' as ActiveView,
            label: 'Gelen',
            icon: Inbox,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] ${
                active ? 'text-[#2383E2] font-semibold' : 'text-[#787774]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() =>
            setBackupModalState({ isOpen: true, tab: 'baglantilar' })
          }
          className="flex flex-col items-center justify-center min-h-[44px] text-[10px] text-[#787774]"
        >
          <Settings className="w-4 h-4 mb-0.5" />
          <span>Ayarlar</span>
        </button>
      </nav>

      {/* Command Palette Modal */}
      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onSavePin={handleSaveNewPin}
        onOpenNotebookScanner={() =>
          setNotebookScannerState({
            isOpen: true,
            initialPhoto: null,
            sourcePinId: null,
          })
        }
      />

      {/* Takvimden Tıklanan Antrenman Günü Detay Penceresi */}
      {calendarWorkoutDetail && (() => {
        const day = workoutProgram.gunler.find(
          (g) => g.id === calendarWorkoutDetail.dayId
        );
        if (!day) return null;
        const isTodayWorkout =
          calendarWorkoutDetail.dateKey === toIstanbulDateKey(nowMs);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCalendarWorkoutDetail(null);
            }}
          >
            <div className="w-full max-w-md rounded-[12px] bg-[#FBFBFA] dark:bg-[#202020] border border-[#E9E9E7] dark:border-[#2F2F2F] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
              <div className="px-4 py-3 border-b border-[#E9E9E7] dark:border-[#2F2F2F] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#FCEEEE] dark:bg-[#382222] text-[#D93025] flex items-center justify-center shrink-0">
                    <Dumbbell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#37352F] dark:text-[#EDEDEC] truncate">
                      {day.ad} · {day.saat} · {day.sure_dk} dk
                    </h3>
                    <p className="text-[11px] text-[#787774]">
                      {formatDateKeyTurkish(calendarWorkoutDetail.dateKey)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCalendarWorkoutDetail(null)}
                  className="p-1 rounded text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-2">
                {day.egzersizler.map((ex, i) => {
                  const last = sonKayit(
                    workoutProgram,
                    day.id,
                    ex.id,
                    calendarWorkoutDetail.dateKey
                  );
                  return (
                    <div
                      key={ex.id}
                      className="p-2.5 rounded-[8px] bg-white dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#37352F] dark:text-[#EDEDEC]">
                          {i + 1}. {ex.ad}
                        </span>
                        <span className="font-mono text-[#787774] shrink-0">
                          {ex.set} × {ex.tekrar}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#787774]">
                        {ex.agirlik && <span>Hedef: {ex.agirlik}</span>}
                        {ex.dinlenme_sn ? (
                          <span>Dinlenme: {ex.dinlenme_sn} sn</span>
                        ) : null}
                        {last && (
                          <span className="text-[#448361] dark:text-[#8FCBA5] font-medium">
                            Geçen sefer:{' '}
                            {last.agirlik !== undefined
                              ? `${last.agirlik} kg`
                              : ''}
                            {last.agirlik !== undefined &&
                            last.tekrar !== undefined
                              ? ' × '
                              : ''}
                            {last.tekrar !== undefined ? `${last.tekrar}` : ''}
                          </span>
                        )}
                      </div>
                      {ex.not && (
                        <p className="text-[11px] text-[#787774]">{ex.not}</p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="px-4 py-3 border-t border-[#E9E9E7] dark:border-[#2F2F2F] flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCalendarWorkoutDetail(null);
                    setBackupModalState({ isOpen: true, tab: 'antrenman' });
                  }}
                  className="px-3 py-1.5 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#262625] text-xs font-medium text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#F7F7F5]"
                >
                  Programı Düzenle
                </button>
                {isTodayWorkout && (
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarWorkoutDetail(null);
                      setWorkoutForceExpandTick((t) => t + 1);
                      setActiveView('bugun');
                    }}
                    className="px-3.5 py-1.5 rounded-[6px] bg-[#D93025] text-white text-xs font-semibold hover:opacity-90"
                  >
                    Bugün&apos;de Antrenmanı Aç
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Settings, Connections & Backup Modal */}
      <BackupModal
        isOpen={backupModalState.isOpen}
        initialTab={backupModalState.tab}
        pins={pins}
        settings={settings}
        userProgram={userProgram}
        workoutProgram={workoutProgram}
        yetkinlikDurumu={yetkinlikDurumu}
        onUpdateWorkoutProgram={handleUpdateWorkoutProgram}
        onImportPrograms={async (
          importedUserProg,
          importedWorkoutProg,
          importedYetkinlik
        ) => {
          if (importedUserProg) {
            await handleUpdateUserProgram(importedUserProg);
          }
          if (importedWorkoutProg) {
            await handleUpdateWorkoutProgram(importedWorkoutProg);
          }
          if (importedYetkinlik) {
            await handleUpdateYetkinlikDurumu(importedYetkinlik);
          }
        }}
        googleUser={googleUser}
        needsAuth={needsAuth}
        isLoggingIn={isLoggingIn}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        onOpenGoogleCalendarModal={() => setIsGoogleCalendarModalOpen(true)}
        onClose={() =>
          setBackupModalState((prev) => ({ ...prev, isOpen: false }))
        }
        onExportDone={async () => {
          await updateSettings({
            son_yedek_tarihi: new Date().toISOString(),
          });
        }}
        onImportPins={async (importedPins, mode) => {
          if (mode === 'uzerine_yaz') {
            const next = await replaceAllPinsInDb(importedPins);
            setPins(next);
          } else {
            const existingMap = new Map(pins.map((p) => [p.id, p]));
            for (const imp of importedPins) {
              existingMap.set(imp.id, imp);
            }
            const merged = Array.from(existingMap.values());
            const next = await replaceAllPinsInDb(merged);
            setPins(next);
          }
          await updateSettings({
            son_yedek_tarihi: new Date().toISOString(),
          });
        }}
        onExportIcs={handleExportIcs}
        onUpdateSettings={updateSettings}
      />

      {/* Google Calendar Optimization & Two-Way Sync Modal */}
      <GoogleCalendarModal
        isOpen={isGoogleCalendarModalOpen}
        onClose={() => setIsGoogleCalendarModalOpen(false)}
        googleUser={googleUser}
        needsAuth={needsAuth}
        isLoggingIn={isLoggingIn}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        pins={pins}
        onMergeSyncedPins={handleMergeGoogleCalendarPins}
        onUpdateSinglePin={(p) => handleUpdatePin(p, undefined, true)}
        onRequireReauth={() => setNeedsAuth(true)}
      />

      {/* Photo Lightbox Modal (Aşama 5 — #12) */}
      <PhotoLightboxModal
        photo={lightboxState?.photo || null}
        onClose={() => setLightboxState(null)}
        onDeletePhoto={(photoId) => {
          if (!lightboxState) return;
          const targetPin = pins.find((p) => p.id === lightboxState.pinId);
          if (targetPin) {
            handleUpdatePin(
              {
                ...targetPin,
                fotograflar: (targetPin.fotograflar || []).filter(
                  (ph) => ph.id !== photoId
                ),
              },
              undefined,
              true
            );
          }
          setLightboxState(null);
        }}
      />

      {/* Handwritten Notebook Page Scanner Modal (Aşama 5 — #13) */}
      <NotebookScannerModal
        isOpen={notebookScannerState.isOpen}
        initialPhoto={notebookScannerState.initialPhoto}
        sourceInboxPin={
          notebookScannerState.sourcePinId
            ? pins.find((p) => p.id === notebookScannerState.sourcePinId) ||
              null
            : null
        }
        onClose={() =>
          setNotebookScannerState({
            isOpen: false,
            initialPhoto: null,
            sourcePinId: null,
          })
        }
        onSavePins={async (newPins, removePinId) => {
          if (removePinId) {
            await deletePinFromDb(removePinId);
            setPins((prev) => prev.filter((p) => p.id !== removePinId));
          }
          await handleSaveMultiplePins(newPins);
        }}
      />

      {/* Requirement #8: Recurrence Scope Prompt Modal ("Sadece bu", "Bu ve sonrakiler", "Tümü") */}
      {recurrenceModalState && (
        <RecurrenceScopeModal
          isOpen={recurrenceModalState.isOpen}
          actionType={
            recurrenceModalState.mode === 'delete' ? 'sil' : 'duzenle'
          }
          pinTitle={recurrenceModalState.pin.baslik}
          occurrenceDateKey={recurrenceModalState.occurrenceDateKey}
          onSelectScope={handleConfirmRecurrenceScope}
          onCancel={() => setRecurrenceModalState(null)}
        />
      )}

      {/* Requirement #2 & #3: "Takvimden seç" Modal for Yaklaşanlar */}
      <SelectFromCalendarModal
        isOpen={isSelectFromCalendarOpen}
        pins={pins}
        nowMs={nowMs}
        onClose={() => setIsSelectFromCalendarOpen(false)}
        onApplyCountdowns={handleApplyCalendarCountdowns}
      />
    </div>
  );
}
