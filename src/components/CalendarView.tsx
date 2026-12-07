import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  MapPin,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ColorSource,
  PinColorKey,
  PinItem,
  PinType,
  PriorityLevel,
} from '../types/zihinex';
import {
  calendarDisplayTitle,
  formatPinLocationDisplay,
  getDefaultPinColorForType,
  getPinTypeMeta,
  isAiEngOrMentorPin,
  isAiEngProjePin,
  isCalendarMaskedPin,
  isWorkoutPin,
  PIN_COLOR_LIST,
  PIN_COLOR_PALETTE,
  resolvePinColorKey,
} from '../lib/formatters';
import {
  computeItemCountdown,
  createDefaultCountdownConfig,
  isPinCountdownEnabled,
} from '../lib/countdown';
import { matchFallbackIstanbulPlace } from '../lib/parser';
import {
  expandPinsByDateRange,
  isRecurringPin,
  toIstanbulDateKey,
} from '../lib/recurrence';
import {
  WorkoutProgram,
  workoutDaysToVirtualPins,
} from '../lib/workoutProgram';
import { RecurrencePicker } from './RecurrencePicker';
import {
  AiScheduleItem,
  callAiScheduleAssistant,
  convertAiItemToPin,
} from '../lib/aiAssistant';
import { AiScheduleAssistantModal } from './AiScheduleAssistantModal';

interface CalendarViewProps {
  pins: PinItem[];
  workoutProgram?: WorkoutProgram | null;
  nowMs: number;
  selectedPinId: string | null;
  onSelectPin: (pinId: string, occurrenceDateKey?: string) => void;
  onSelectWorkoutDay?: (dayId: string, dateKey: string) => void;
  onCreateCalendarPin: (newPin: PinItem) => Promise<void>;
  onExportIcs: () => void;
  onOpenGoogleCalendarModal?: () => void;
  isGoogleConnected?: boolean;
  onTogglePinCountdown?: (pin: PinItem) => void;
}

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const TURKISH_WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const HOUR_HEIGHT = 64; // 64px per hour, 1 min ≈ 1.067px

function getIstanbulMinutesFromMidnight(isoOrMs: string | number): number {
  try {
    const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    let h = 0;
    let m = 0;
    for (const pt of parts) {
      if (pt.type === 'hour') h = parseInt(pt.value, 10) % 24;
      if (pt.type === 'minute') m = parseInt(pt.value, 10);
    }
    return h * 60 + m;
  } catch {
    return 0;
  }
}

/**
 * Returns authentic, high-contrast Google Calendar solid chip styling for dark theme
 * matching the user's reference mobile screenshots.
 */
function getGoogleCalendarColorStyle(pin: PinItem): {
  bg: string;
  text: string;
  border: string;
} {
  // Antrenman günleri her zaman sabit kırmızı renkte görünsün
  if (isWorkoutPin(pin)) {
    return {
      bg: 'bg-[#D93025]',
      text: 'text-white',
      border: 'border-[#C5221F]',
    };
  }

  // ai-eng/proje turuncu, diğer ai-eng* ve mentor* kayıtları mor
  if (isAiEngProjePin(pin)) {
    return {
      bg: 'bg-[#E8710A]',
      text: 'text-white',
      border: 'border-[#D56B09]',
    };
  }
  if (isAiEngOrMentorPin(pin)) {
    return {
      bg: 'bg-[#8E24AA]',
      text: 'text-white',
      border: 'border-[#7B1FA2]',
    };
  }

  // Periyodik olarak gerçekleşecek işler için takvimde gri olarak gözüksün
  if (isRecurringPin(pin)) {
    return {
      bg: 'bg-[#5F6368]',
      text: 'text-white',
      border: 'border-[#4E5256]',
    };
  }

  const colorKey = resolvePinColorKey(pin);
  switch (colorKey) {
    case 'yesil':
      return {
        bg: 'bg-[#1E8E3E]',
        text: 'text-white',
        border: 'border-[#188038]',
      };
    case 'mor':
      return {
        bg: 'bg-[#8E24AA]',
        text: 'text-white',
        border: 'border-[#7B1FA2]',
      };
    case 'kirmizi':
      return {
        bg: 'bg-[#D93025]',
        text: 'text-white',
        border: 'border-[#C5221F]',
      };
    case 'turuncu':
      return {
        bg: 'bg-[#E8710A]',
        text: 'text-white',
        border: 'border-[#D56B09]',
      };
    case 'sari':
      return {
        bg: 'bg-[#F29900]',
        text: 'text-[#121212]',
        border: 'border-[#E37400]',
      };
    case 'pembe':
      return {
        bg: 'bg-[#D81B60]',
        text: 'text-white',
        border: 'border-[#C2185B]',
      };
    case 'kahverengi':
      return {
        bg: 'bg-[#795548]',
        text: 'text-white',
        border: 'border-[#6D4C41]',
      };
    case 'gri':
      return {
        bg: 'bg-[#5F6368]',
        text: 'text-white',
        border: 'border-[#4E5256]',
      };
    case 'mavi':
    default:
      // Google Calendar Vibrant Blue (matching screenshots)
      return {
        bg: 'bg-[#4285F4]',
        text: 'text-white',
        border: 'border-[#1A73E8]',
      };
  }
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  pins,
  workoutProgram,
  nowMs,
  selectedPinId,
  onSelectPin,
  onSelectWorkoutDay,
  onCreateCalendarPin,
  onExportIcs,
  onOpenGoogleCalendarModal,
  isGoogleConnected = false,
  onTogglePinCountdown,
}) => {
  // Live clock updated every minute for current-time line precision
  const [liveNowMs, setLiveNowMs] = useState<number>(nowMs);
  useEffect(() => {
    setLiveNowMs(nowMs);
  }, [nowMs]);

  useEffect(() => {
    const timer = setInterval(() => {
      setLiveNowMs(Date.now());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const todayDateKey = useMemo(() => toIstanbulDateKey(liveNowMs), [liveNowMs]);
  const [initY, initM] = useMemo(() => {
    const parts = todayDateKey.split('-').map(Number);
    return [parts[0] || 2026, parts[1] || 11];
  }, [todayDateKey]);

  const [mode, setMode] = useState<'aylik' | 'gunluk'>('aylik');
  const [viewYear, setViewYear] = useState(initY);
  const [viewMonth, setViewMonth] = useState(initM - 1);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayDateKey);
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [isPendingTasksExpanded, setIsPendingTasksExpanded] = useState(false);

  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleSelectDate = (dateStr: string) => {
    setSelectedDateStr(dateStr);
    const [y, m] = dateStr.split('-').map(Number);
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  };

  const shiftDay = (delta: number) => {
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    const curDate = new Date(y, m - 1, d);
    curDate.setDate(curDate.getDate() + delta);
    const pad = (n: number) => String(n).padStart(2, '0');
    const nextDateStr = `${curDate.getFullYear()}-${pad(
      curDate.getMonth() + 1
    )}-${pad(curDate.getDate())}`;
    handleSelectDate(nextDateStr);
  };

  const shiftMonth = (delta: number) => {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    } else if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    }
    setViewMonth(nextM);
    setViewYear(nextY);
  };

  const handleGoToday = () => {
    handleSelectDate(todayDateKey);
  };

  const handleBackToMonth = () => {
    const [y, m] = selectedDateStr.split('-').map(Number);
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
    setMode('aylik');
  };

  // Day subheader data for Day View (e.g. "Cum" and "6")
  const daySubheader = useMemo(() => {
    if (!selectedDateStr) return { weekdayShort: '', dayNum: 1, fullDate: '' };
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const weekdayShort = new Intl.DateTimeFormat('tr-TR', {
      weekday: 'short',
    }).format(dateObj);
    const fullDate = new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dateObj);
    return {
      weekdayShort,
      dayNum: d,
      fullDate,
    };
  }, [selectedDateStr]);

  // Touch Swipe Handlers for Month / Day switching
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length === 0) return;
    const dx = touchStartRef.current.x - e.changedTouches[0].clientX;
    const dy = touchStartRef.current.y - e.changedTouches[0].clientY;
    touchStartRef.current = null;

    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx > 0) {
        if (mode === 'aylik') {
          shiftMonth(1);
        } else {
          shiftDay(1);
        }
      } else {
        if (mode === 'aylik') {
          shiftMonth(-1);
        } else {
          shiftDay(-1);
        }
      }
    }
  };

  // New Event Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newBaslik, setNewBaslik] = useState('');
  const [newTip, setNewTip] = useState<PinType>('toplanti');
  const [newColor, setNewColor] = useState<PinColorKey | null>(null);
  const [newColorSource, setNewColorSource] = useState<ColorSource>('auto');
  const [newStartTime, setNewStartTime] = useState('14:00');
  const [newEndTime, setNewEndTime] = useState('15:00');
  const [newOncelik, setNewOncelik] = useState<PriorityLevel>('P2');
  const [newKonum, setNewKonum] = useState('');
  const [newSalonAmfi, setNewSalonAmfi] = useState('');
  const [newEtiketler, setNewEtiketler] = useState('takvim');
  const [newGeriSayim, setNewGeriSayim] = useState(false);
  const [newRRule, setNewRRule] = useState<string | null>(null);

  // AI Schedule Assistant State
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [quickAiText, setQuickAiText] = useState('');
  const [isQuickAiLoading, setIsQuickAiLoading] = useState(false);
  const [quickAiStatus, setQuickAiStatus] = useState<string | null>(null);

  const applyAiItemToForm = (item: AiScheduleItem) => {
    setNewBaslik(item.baslik);
    setNewTip(item.tip);
    if (item.baslangic) {
      const dStr = item.baslangic.slice(0, 10);
      setSelectedDateStr(dStr);
      const [y, m] = dStr.split('-').map(Number);
      if (!Number.isNaN(y) && !Number.isNaN(m)) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
      const tStr = item.baslangic.slice(11, 16);
      if (tStr) setNewStartTime(tStr);
    }
    if (item.bitis) {
      const etStr = item.bitis.slice(11, 16);
      if (etStr) setNewEndTime(etStr);
    }
    if (item.rrule) {
      setNewRRule(item.rrule);
      setNewColor('gri');
      setNewColorSource('user');
    }
    if (item.konum_metni) {
      setNewKonum(item.konum_metni);
    }
    if (item.etiketler && item.etiketler.length > 0) {
      setNewEtiketler(item.etiketler.join(', '));
    }
    if (item.oncelik) {
      setNewOncelik(item.oncelik);
    }
    if (item.geri_sayim) {
      setNewGeriSayim(true);
    }
    setIsAddModalOpen(true);
  };

  const handleQuickAiFill = async (autoAdd: boolean = false) => {
    if (!quickAiText.trim()) return;
    setIsQuickAiLoading(true);
    setQuickAiStatus(null);
    try {
      const result = await callAiScheduleAssistant(quickAiText, selectedDateStr);
      if (result.items.length > 0) {
        const first = result.items[0];
        if (autoAdd) {
          for (const it of result.items) {
            const pin = convertAiItemToPin(it);
            await onCreateCalendarPin(pin);
          }
          setIsAddModalOpen(false);
          setQuickAiText('');
        } else {
          applyAiItemToForm(first);
          setQuickAiStatus(`✓ AI Asistan: "${first.baslik}" (${first.ozet || 'ayarlar'}) dolduruldu.`);
        }
      }
    } catch {
      setQuickAiStatus('Hata oluştu, lütfen tekrar deneyin.');
    } finally {
      setIsQuickAiLoading(false);
    }
  };


  const selectedDayName = useMemo(() => {
    if (!selectedDateStr) return '';
    const d = new Date(`${selectedDateStr}T12:00:00+03:00`);
    if (Number.isNaN(d.getTime())) return '';
    const days = [
      'Pazar',
      'Pazartesi',
      'Salı',
      'Çarşamba',
      'Perşembe',
      'Cuma',
      'Cumartesi',
    ];
    return days[d.getDay()];
  }, [selectedDateStr]);

  // Build 42-cell monthly grid (Monday-first)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startDow = (firstDayOfMonth.getDay() + 6) % 7; // 0 = Monday
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: {
      dateStr: string;
      dayNumber: number;
      inCurrentMonth: boolean;
    }[] = [];

    const pad = (n: number) => String(n).padStart(2, '0');

    // Previous month trailing days
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startDow - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
      cells.push({
        dateStr: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
          d.getDate()
        )}`,
        dayNumber: d.getDate(),
        inCurrentMonth: false,
      });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        dateStr: `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`,
        dayNumber: day,
        inCurrentMonth: true,
      });
    }

    // Next month leading days
    const remaining = 42 - cells.length;
    for (let day = 1; day <= remaining; day++) {
      const d = new Date(viewYear, viewMonth + 1, day);
      cells.push({
        dateStr: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
          d.getDate()
        )}`,
        dayNumber: d.getDate(),
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  // Expand dated + recurring pins across visible calendar range
  const pinsByDateKey = useMemo(() => {
    if (calendarCells.length === 0) return new Map<string, PinItem[]>();
    const startKey =
      calendarCells[0].dateStr < selectedDateStr
        ? calendarCells[0].dateStr
        : selectedDateStr;
    const endKey =
      calendarCells[calendarCells.length - 1].dateStr > selectedDateStr
        ? calendarCells[calendarCells.length - 1].dateStr
        : selectedDateStr;
    const map = expandPinsByDateRange(pins, startKey, endKey);

    // Also include timeless pins (e.g. tasks created without start time or on that date)
    for (const pin of pins) {
      if (pin.durum === 'arsiv') continue;
      if (pin.zaman?.baslangic) continue; // already handled by expandPinsByDateRange
      const dateKey = toIstanbulDateKey(pin.olusturma);
      if (dateKey && dateKey >= startKey && dateKey <= endKey) {
        const arr = map.get(dateKey) || [];
        if (!arr.some((p) => p.id === pin.id)) {
          arr.push(pin);
          map.set(dateKey, arr);
        }
      }
    }

    // Sanal antrenman olaylarını görünür tarih aralığına ekle
    if (workoutProgram && workoutProgram.aktif) {
      const virtualWorkouts = workoutDaysToVirtualPins(
        workoutProgram,
        startKey,
        endKey
      );
      for (const wp of virtualWorkouts) {
        const dk = wp._workout_date_key || wp.zaman.baslangic?.slice(0, 10);
        if (!dk) continue;
        const arr = map.get(dk) || [];
        arr.push(wp);
        map.set(dk, arr);
      }
    }

    return map;
  }, [pins, workoutProgram, calendarCells, selectedDateStr]);

  const selectedDayPins = useMemo(() => {
    return pinsByDateKey.get(selectedDateStr) || [];
  }, [pinsByDateKey, selectedDateStr]);

  // Partition pins for Day view
  // 1. Timed events (appear on the vertical hourly timeline)
  const timedPins = useMemo(() => {
    return selectedDayPins.filter(
      (p) => !p.zaman.tum_gun && Boolean(p.zaman.baslangic)
    );
  }, [selectedDayPins]);

  // 2. All-day events (appear in the top shelf above the timeline)
  const allDayPins = useMemo(() => {
    return selectedDayPins.filter(
      (p) => p.zaman.tum_gun || (!p.zaman.baslangic && p.durum !== 'tamamlandi' && p.tip !== 'gorev')
    );
  }, [selectedDayPins]);

  // 3. Timeless pending tasks (appear as "✓ N bekleyen görev" pill in top shelf)
  const pendingTimelessPins = useMemo(() => {
    return selectedDayPins.filter(
      (p) => !p.zaman.baslangic && p.durum !== 'tamamlandi' && p.tip === 'gorev'
    );
  }, [selectedDayPins]);

  interface TimedLayoutItem {
    pin: PinItem;
    startMinutes: number;
    endMinutes: number;
    visualEndMinutes: number;
    colIndex: number;
    totalCols: number;
  }

  // Multi-column layout algorithm for overlapping timed events
  const timedLayoutItems = useMemo<TimedLayoutItem[]>(() => {
    if (timedPins.length === 0) return [];

    const items: TimedLayoutItem[] = timedPins.map((pin) => {
      const startMinutes = getIstanbulMinutesFromMidnight(pin.zaman.baslangic!);
      let endMinutes = pin.zaman.bitis
        ? getIstanbulMinutesFromMidnight(pin.zaman.bitis)
        : startMinutes + 60;

      if (endMinutes <= startMinutes) {
        endMinutes = 1440; // clamp to end of day if crossing midnight
      }
      const visualMinutes = Math.max(30, endMinutes - startMinutes);
      const visualEndMinutes = Math.min(1440, startMinutes + visualMinutes);

      return {
        pin,
        startMinutes,
        endMinutes,
        visualEndMinutes,
        colIndex: 0,
        totalCols: 1,
      };
    });

    items.sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) {
        return a.startMinutes - b.startMinutes;
      }
      return b.visualEndMinutes - a.visualEndMinutes;
    });

    const clusters: TimedLayoutItem[][] = [];
    let currentCluster: TimedLayoutItem[] = [];
    let clusterEnd = -1;

    for (const item of items) {
      if (currentCluster.length === 0) {
        currentCluster.push(item);
        clusterEnd = item.visualEndMinutes;
      } else {
        if (item.startMinutes < clusterEnd) {
          currentCluster.push(item);
          clusterEnd = Math.max(clusterEnd, item.visualEndMinutes);
        } else {
          clusters.push(currentCluster);
          currentCluster = [item];
          clusterEnd = item.visualEndMinutes;
        }
      }
    }
    if (currentCluster.length > 0) {
      clusters.push(currentCluster);
    }

    for (const cluster of clusters) {
      const colEnds: number[] = [];
      for (const item of cluster) {
        let assignedCol = -1;
        for (let c = 0; c < colEnds.length; c++) {
          if (colEnds[c] <= item.startMinutes) {
            assignedCol = c;
            colEnds[c] = item.visualEndMinutes;
            break;
          }
        }
        if (assignedCol === -1) {
          assignedCol = colEnds.length;
          colEnds.push(item.visualEndMinutes);
        }
        item.colIndex = assignedCol;
      }
      const totalCols = colEnds.length;
      for (const item of cluster) {
        item.totalCols = totalCols;
      }
    }

    return items;
  }, [timedPins]);

  const isSelectedDateToday = selectedDateStr === todayDateKey;
  const nowMinutes = useMemo(() => {
    return getIstanbulMinutesFromMidnight(liveNowMs);
  }, [liveNowMs]);
  const currentLineTop = (nowMinutes / 60) * HOUR_HEIGHT;

  // Auto-scroll timeline to current time line on today, or earliest event, or 08:00
  useEffect(() => {
    if (mode !== 'gunluk') return;
    const scrollEl = timelineScrollRef.current;
    if (!scrollEl) return;

    let targetScroll = 8 * HOUR_HEIGHT; // default 08:00
    if (isSelectedDateToday) {
      const containerHeight = scrollEl.clientHeight || 500;
      targetScroll = Math.max(0, currentLineTop - containerHeight / 3);
    } else if (timedPins.length > 0) {
      const minStartMinutes = Math.min(
        ...timedPins.map((p) =>
          getIstanbulMinutesFromMidnight(p.zaman.baslangic!)
        )
      );
      targetScroll = Math.max(0, (minStartMinutes / 60) * HOUR_HEIGHT - 20);
    }

    requestAnimationFrame(() => {
      if (timelineScrollRef.current) {
        timelineScrollRef.current.scrollTo({
          top: targetScroll,
          behavior: 'smooth',
        });
      }
    });
  }, [mode, selectedDateStr, isSelectedDateToday, currentLineTop, timedPins]);

  const openQuickEventForDate = (
    dateStr: string,
    startTimeStr?: string,
    endTimeStr?: string
  ) => {
    setSelectedDateStr(dateStr);
    const [y, m] = dateStr.split('-').map(Number);
    if (!Number.isNaN(y) && !Number.isNaN(m)) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
    if (startTimeStr) {
      setNewStartTime(startTimeStr);
      if (endTimeStr) {
        setNewEndTime(endTimeStr);
      } else {
        const [sh, sm] = startTimeStr.split(':').map(Number);
        const nextH = Math.min(23, sh + 1);
        setNewEndTime(
          `${String(nextH).padStart(2, '0')}:${String(sm || 0).padStart(2, '0')}`
        );
      }
    } else {
      setNewStartTime('14:00');
      setNewEndTime('15:00');
    }
    setNewBaslik('');
    setNewKonum('');
    setNewSalonAmfi('');
    setNewTip('toplanti');
    setNewColor(null);
    setNewColorSource('auto');
    setNewEtiketler('takvim');
    setNewGeriSayim(false);
    setNewRRule(null);
    setIsAddModalOpen(true);
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const totalMinutes = (clickY / (24 * HOUR_HEIGHT)) * (24 * 60);
    const rounded = Math.floor(totalMinutes / 30) * 30;
    const clamped = Math.max(0, Math.min(1410, rounded));
    const sh = Math.floor(clamped / 60);
    const sm = clamped % 60;
    const eh = Math.min(23, sh + 1);
    const em = sm;
    const pad = (n: number) => String(n).padStart(2, '0');
    openQuickEventForDate(
      selectedDateStr,
      `${pad(sh)}:${pad(sm)}`,
      `${pad(eh)}:${pad(em)}`
    );
  };

  const handleSelectNewTip = (nextTip: PinType) => {
    setNewTip(nextTip);
    if (nextTip === 'sinav') {
      setNewGeriSayim(true);
      setNewEtiketler('okul/vize');
      setNewOncelik('P1');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBaslik.trim()) return;

    const nowIso = new Date().toISOString();
    const baslangicIso = `${selectedDateStr}T${newStartTime}:00+03:00`;
    const bitisIso = newEndTime
      ? `${selectedDateStr}T${newEndTime}:00+03:00`
      : null;

    const fbPlace = newKonum.trim()
      ? matchFallbackIstanbulPlace(newKonum.trim())
      : null;

    const parsedTags = newEtiketler
      .split(',')
      .map((s) => s.replace(/^#/, '').trim())
      .filter(Boolean);
    const finalTags =
      parsedTags.length > 0
        ? parsedTags
        : newTip === 'sinav'
        ? ['okul/vize']
        : ['takvim'];

    const typeMeta = getPinTypeMeta(newTip);
    const pin: PinItem = {
      id: `pin-cal-${Date.now()}`,
      tip: newTip,
      typeSource: 'user',
      color: newColorSource === 'user' ? newColor : null,
      colorSource: newColorSource,
      emoji: typeMeta.defaultEmoji,
      baslik: newBaslik.trim(),
      durum: 'aktif',
      olusturma: nowIso,
      guncelleme: nowIso,
      tamamlanma: null,
      zaman: {
        baslangic: baslangicIso,
        bitis: bitisIso,
        tum_gun: false,
      },
      konum:
        newKonum.trim() || newSalonAmfi.trim()
          ? {
              tur: newKonum.trim() ? 'fiziksel' : 'yok',
              metin: fbPlace?.displayName || newKonum.trim(),
              salon_amfi: newSalonAmfi.trim() || undefined,
              koordinat: fbPlace?.location,
              place_id: fbPlace?.placeId,
            }
          : {
              tur: 'yok',
              metin: '',
            },
      salon_amfi: newSalonAmfi.trim() || undefined,
      kisiler: [],
      etiketler: finalTags,
      oncelik: newOncelik,
      prioritySource: 'user',
      not: '',
      not_bloklari: [{ id: `blk-${Date.now()}`, tip: 'paragraf', icerik: '' }],
      geri_sayim: {
        goster: newGeriSayim,
        baslangic: newGeriSayim ? nowIso : null,
      },
      countdown: createDefaultCountdownConfig(
        newGeriSayim,
        newGeriSayim ? nowIso : null
      ),
      hatirlatma_dk: newTip === 'sinav' ? 60 : 10,
      tekrar: newRRule ? { rrule: newRRule, istisnalar: {} } : null,
      rrule: newRRule,
      tekrar_istisnalari: {},
      ham_metin: null,
      kaynak: 'takvim',
    };

    await onCreateCalendarPin(pin);
    setIsAddModalOpen(false);
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full h-full flex flex-col bg-white dark:bg-[#121212] text-[#37352F] dark:text-[#E8EAED] overflow-hidden select-none transition-colors"
    >
      {/* Top Google Calendar Header Toolbar */}
      <div className="px-3 sm:px-6 py-2.5 border-b border-[#E9E9E7] dark:border-[#2C2C2E] bg-white dark:bg-[#1E1E1E] flex flex-wrap items-center justify-between gap-2 shrink-0 z-20 transition-colors">
        <div className="flex items-center gap-2 sm:gap-3">
          {mode === 'gunluk' && (
            <button
              type="button"
              onClick={handleBackToMonth}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-[#37352F] dark:text-[#E8EAED] bg-[#F1F1EF] dark:bg-[#2C2C2E] hover:bg-[#E5E5E3] dark:hover:bg-[#38383A] transition-colors"
              title="Aylık görünüme dön"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Ay</span>
            </button>
          )}

          {/* Month & Year Dropdown Trigger (Sabit genişlik: En uzun ay olan "Ağustos 202X" referans alınarak ok butonlarının yeri kilitlenmiştir) */}
          <div className="relative w-[160px] sm:w-[176px] shrink-0">
            <button
              type="button"
              onClick={() => setIsMonthPickerOpen((prev) => !prev)}
              className="w-full inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-[#FFFFFF] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] transition-colors"
              title="Ay ve yıl seç"
            >
              <span className="whitespace-nowrap tabular-nums">
                {TURKISH_MONTHS[viewMonth]} {viewYear}
              </span>
              <ChevronDown className="w-4 h-4 text-[#5F6368] dark:text-[#9AA0A6] shrink-0" />
            </button>

            {/* Month / Year Popover */}
            {isMonthPickerOpen && (
              <div
                className="absolute top-full left-0 mt-1 z-50 w-64 p-3 rounded-2xl bg-white dark:bg-[#242426] border border-[#E9E9E7] dark:border-[#3C3C3E] shadow-2xl space-y-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#1F1F1F] dark:text-white">{viewYear}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setViewYear((y) => y - 1)}
                      className="p-1 rounded-md text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-white hover:bg-[#F1F3F4] dark:hover:bg-[#323234]"
                      title="Önceki Yıl"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewYear((y) => y + 1)}
                      className="p-1 rounded-md text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-white hover:bg-[#F1F3F4] dark:hover:bg-[#323234]"
                      title="Sonraki Yıl"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {TURKISH_MONTHS.map((mName, mIdx) => {
                    const isSelectedMonth = mIdx === viewMonth;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setViewMonth(mIdx);
                          setIsMonthPickerOpen(false);
                        }}
                        className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                          isSelectedMonth
                            ? 'bg-[#1A73E8] dark:bg-[#8AB4F8] text-white dark:text-[#131314] font-bold'
                            : 'text-[#37352F] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#323234]'
                        }`}
                      >
                        {mName.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1 border-t border-[#E9E9E7] dark:border-[#3C3C3E] flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => {
                      const [y, m] = todayDateKey.split('-').map(Number);
                      setViewYear(y);
                      setViewMonth(m - 1);
                      setIsMonthPickerOpen(false);
                    }}
                    className="text-xs text-[#1A73E8] dark:text-[#8AB4F8] font-medium hover:underline"
                  >
                    Bu Ay
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMonthPickerOpen(false)}
                    className="text-xs text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-white"
                  >
                    Kapat
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Stepper navigation arrows */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                if (mode === 'aylik') {
                  shiftMonth(-1);
                } else {
                  shiftDay(-1);
                }
              }}
              className="p-1.5 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-[#FFFFFF] transition-colors"
              aria-label="Önceki"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode === 'aylik') {
                  shiftMonth(1);
                } else {
                  shiftDay(1);
                }
              }}
              className="p-1.5 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-[#FFFFFF] transition-colors"
              aria-label="Sonraki"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right side controls: AI Asistan, Bugün, View switch, Google, .ics */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* AI Program Asistanı Button */}
          <button
            type="button"
            onClick={() => setIsAiAssistantOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:via-indigo-700 hover:to-purple-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95"
            title="Yapay Zeka ile Program Ayarla"
          >
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            <span className="hidden sm:inline">AI Asistan</span>
            <span className="sm:hidden">AI</span>
          </button>

          <button
            type="button"
            onClick={handleGoToday}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
              isSelectedDateToday
                ? 'bg-[#1A73E8] dark:bg-[#8AB4F8] text-white dark:text-[#131314] border-transparent shadow-xs'
                : 'border-[#DADCE0] dark:border-[#3C3C3E] text-[#3C4043] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]'
            }`}
          >
            Bugün
          </button>

          {/* Mode Switch (Ay / Gün) */}
          <div className="flex items-center p-0.5 rounded-full bg-[#F1F1EF] dark:bg-[#2C2C2E] border border-[#DADCE0] dark:border-[#3C3C3E]">
            <button
              type="button"
              onClick={() => setMode('aylik')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                mode === 'aylik'
                  ? 'bg-white dark:bg-[#3C3C3E] text-[#1F1F1F] dark:text-white shadow-xs'
                  : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-[#E8EAED]'
              }`}
            >
              Ay
            </button>
            <button
              type="button"
              onClick={() => setMode('gunluk')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                mode === 'gunluk'
                  ? 'bg-white dark:bg-[#3C3C3E] text-[#1F1F1F] dark:text-white shadow-xs'
                  : 'text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#1F1F1F] dark:hover:text-[#E8EAED]'
              }`}
            >
              Gün
            </button>
          </div>

          {onOpenGoogleCalendarModal && (
            <button
              type="button"
              onClick={onOpenGoogleCalendarModal}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                isGoogleConnected
                  ? 'border-[#C2E7FF] bg-[#E7F3F8] text-[#0B57D0] dark:border-[#1E3240] dark:bg-[#1E3240] dark:text-[#6EB5FF]'
                  : 'border-[#DADCE0] dark:border-[#3C3C3E] bg-white dark:bg-[#242426] text-[#3C4043] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]'
              }`}
              title={
                isGoogleConnected
                  ? 'Google Calendar (Bağlı)'
                  : 'Google Calendar Bağla'
              }
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {isGoogleConnected ? 'Google (Bağlı)' : 'Google Bağla'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onExportIcs}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#DADCE0] dark:border-[#3C3C3E] bg-white dark:bg-[#242426] text-xs font-medium text-[#3C4043] dark:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] transition-colors"
            title="Takvimi .ics olarak dışa aktar"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">.ics</span>
          </button>
        </div>
      </div>

      {/* Main View Area: Month or Day */}
      {mode === 'aylik' ? (
        /* ━━━ 1) AY GÖRÜNÜMÜ ━━━ */
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto px-1 sm:px-4 py-2 bg-[#F8F9FA] dark:bg-[#121212] transition-colors">
          {/* Weekday Labels (Mon -> Sun) */}
          <div className="grid grid-cols-7 pb-2 mb-1 border-b border-[#E0E0E0] dark:border-[#2C2C2E]">
            {TURKISH_WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] sm:text-xs font-semibold text-[#5F6368] dark:text-[#9AA0A6] uppercase tracking-wider"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* 7-column 6-row Month Grid */}
          <div className="flex-1 grid grid-cols-7 grid-rows-6 gap-px bg-[#E0E0E0] dark:bg-[#2C2C2E] border border-[#E0E0E0] dark:border-[#2C2C2E] rounded-xl overflow-hidden min-h-[500px]">
            {calendarCells.map((cell) => {
              const cellPins = pinsByDateKey.get(cell.dateStr) || [];
              const isSelectedDate = cell.dateStr === selectedDateStr;
              const isToday = cell.dateStr === todayDateKey;
              const visibleChips = cellPins.slice(0, 3);
              const extraCount = cellPins.length - 3;

              return (
                <div
                  key={cell.dateStr}
                  onClick={() => {
                    handleSelectDate(cell.dateStr);
                    setMode('gunluk');
                  }}
                  className={`group relative p-1 sm:p-1.5 flex flex-col bg-white dark:bg-[#1E1E1E] hover:bg-[#F1F3F4] dark:hover:bg-[#252528] cursor-pointer transition-colors ${
                    !cell.inCurrentMonth ? 'opacity-35' : ''
                  } ${
                    isSelectedDate ? 'ring-2 ring-inset ring-[#1A73E8] dark:ring-[#8AB4F8]' : ''
                  }`}
                >
                  {/* Top Day Number Row */}
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs tabular-nums flex items-center justify-center transition-all ${
                        isToday
                          ? 'w-6 h-6 rounded-full bg-[#1A73E8] dark:bg-white text-white dark:text-[#121212] font-extrabold shadow-sm'
                          : 'font-medium text-[#3C4043] dark:text-[#E8EAED]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openQuickEventForDate(cell.dateStr);
                      }}
                      className="opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 p-0.5 rounded hover:bg-[#E8EAED] dark:hover:bg-[#323234] text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white transition-opacity"
                      title="Bu güne görev/olay ekle"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Task Chips in Month Cell (Authentic Google Calendar solid chips) */}
                  <div className="space-y-1 overflow-hidden flex-1">
                    {visibleChips.map((p) => {
                      const colorStyle = getGoogleCalendarColorStyle(p);
                      const isMasked = isCalendarMaskedPin(p);
                      const isDone = p.durum === 'tamamlandi';
                      const isRec = !isMasked && isRecurringPin(p);
                      const hasCd = !isMasked && isPinCountdownEnabled(p);
                      const displayTitle = calendarDisplayTitle(p);

                      return (
                        <div
                          key={`${p.id}-${p._tekrar_tarihi || cell.dateStr}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (p._workout_day_id && onSelectWorkoutDay) {
                              onSelectWorkoutDay(
                                p._workout_day_id,
                                p._workout_date_key || cell.dateStr
                              );
                            } else {
                              onSelectPin(p.id, p._tekrar_tarihi || cell.dateStr);
                            }
                          }}
                          className={`w-full text-left px-1.5 py-0.5 rounded-[4px] text-[11px] font-semibold leading-tight truncate flex items-center gap-1 shadow-xs transition-all ${
                            colorStyle.bg
                          } ${colorStyle.text} ${
                            isDone ? 'line-through opacity-50' : 'opacity-100'
                          } ${
                            p.id === selectedPinId
                              ? 'ring-1 ring-black dark:ring-white'
                              : ''
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-2.5 h-2.5 text-white stroke-[3] shrink-0" />
                          ) : (
                            isRec && (
                              <span className="font-bold text-[10px] shrink-0">
                                ↻
                              </span>
                            )
                          )}
                          {hasCd && (
                            <span className="text-[10px] shrink-0" title="Sayaç açık">
                              ⏳
                            </span>
                          )}
                          <span className="truncate">{displayTitle}</span>
                        </div>
                      );
                    })}

                    {/* Overflow Indicator (+N) */}
                    {extraCount > 0 && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectDate(cell.dateStr);
                          setMode('gunluk');
                        }}
                        className="text-[10px] font-bold text-[#1A73E8] dark:text-[#8AB4F8] hover:underline px-1 py-0.5 cursor-pointer"
                      >
                        +{extraCount}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ━━━ 2) GÜN GÖRÜNÜMÜ (Google Calendar Mobile Flow) ━━━ */
        <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#121212] overflow-hidden transition-colors">
          {/* Top Subheader with Day Name / Circle Date & All-Day / Pending Shelf */}
          <div className="shrink-0 border-b border-[#E0E0E0] dark:border-[#2C2C2E] bg-[#F8F9FA] dark:bg-[#1A1A1C] px-3 sm:px-6 py-2.5 flex items-start gap-3 sm:gap-4 transition-colors">
            {/* Day Name & Circled Number (Left side aligned with timeline hour column) */}
            <div className="w-12 sm:w-16 shrink-0 flex flex-col items-center justify-start select-none pt-0.5">
              <span className="text-[11px] sm:text-xs uppercase font-medium text-[#5F6368] dark:text-[#9AA0A6] tracking-wider">
                {daySubheader.weekdayShort}
              </span>
              <div
                className={`mt-1 w-9 h-9 rounded-full flex items-center justify-center font-bold text-base transition-colors ${
                  isSelectedDateToday
                    ? 'bg-[#1A73E8] dark:bg-white text-white dark:text-[#121212] shadow-md ring-2 ring-[#1A73E8]/20 dark:ring-white/20'
                    : 'text-[#3C4043] dark:text-[#E8EAED] hover:bg-[#E8EAED] dark:hover:bg-[#2C2C2E]'
                }`}
              >
                {daySubheader.dayNum}
              </div>
            </div>

            {/* Right Shelf: All-Day Events & Collapsible Pending Tasks (stacked full-width like Google Calendar) */}
            <div className="flex-1 min-w-0 flex flex-col gap-1.5 py-0.5">
              {/* All-Day & Top Shelf Event Chips */}
              {allDayPins.map((p) => {
                const colorStyle = getGoogleCalendarColorStyle(p);
                const isMasked = isCalendarMaskedPin(p);
                const isDone = p.durum === 'tamamlandi';
                const isRec = !isMasked && isRecurringPin(p);
                const cd = isMasked ? null : computeItemCountdown(p, liveNowMs);
                const displayTitle = calendarDisplayTitle(p);

                return (
                  <button
                    key={`${p.id}-${p._tekrar_tarihi || selectedDateStr}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (p._workout_day_id && onSelectWorkoutDay) {
                        onSelectWorkoutDay(
                          p._workout_day_id,
                          p._workout_date_key || selectedDateStr
                        );
                      } else {
                        onSelectPin(p.id, p._tekrar_tarihi || selectedDateStr);
                      }
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      colorStyle.bg
                    } ${
                      colorStyle.text
                    } shadow-xs truncate hover:brightness-110 transition-all flex items-center justify-between gap-1.5 ${
                      isDone ? 'line-through opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      {isDone ? (
                        <Check className="w-3.5 h-3.5 text-white stroke-[3] shrink-0" />
                      ) : (
                        !isMasked && <span>{p.emoji}</span>
                      )}
                      {isRec && (
                        <span className="font-bold text-[10px]">↻</span>
                      )}
                      <span className="truncate">{displayTitle}</span>
                    </div>
                    {cd && (
                      <span className="text-[10px] opacity-80 font-mono shrink-0">
                        ⏳ {cd.label}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Pending Timeless Tasks Collapsible Pill */}
              {pendingTimelessPins.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setIsPendingTasksExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-[#202124] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs font-semibold text-[#1A73E8] dark:text-[#8AB4F8] transition-colors shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5 text-[#1A73E8] dark:text-[#8AB4F8] stroke-[2.5]" />
                    <span>
                      {pendingTimelessPins.length} bekleyen görev
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isPendingTasksExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Expanded Pending Tasks Drawer */}
                  {isPendingTasksExpanded && (
                    <div className="mt-1.5 p-2 rounded-xl bg-white dark:bg-[#202022] border border-[#DADCE0] dark:border-[#343438] shadow-sm space-y-1.5 max-h-40 overflow-y-auto">
                      {pendingTimelessPins.map((p) => {
                        const isMasked = isCalendarMaskedPin(p);
                        return (
                          <div
                            key={p.id}
                            onClick={() => onSelectPin(p.id, selectedDateStr)}
                            className="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E] cursor-pointer text-xs text-[#3C4043] dark:text-[#E8EAED] transition-colors"
                          >
                            <div className="flex items-center gap-2 truncate">
                              {!isMasked && <span>{p.emoji}</span>}
                              <span className="font-medium truncate">
                                {calendarDisplayTitle(p)}
                              </span>
                            </div>
                            {!isMasked && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E8EAED] dark:bg-[#323234] text-[#5F6368] dark:text-[#9AA0A6] font-mono shrink-0">
                                {p.oncelik}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 24-hour Scrollable Timeline Container */}
          <div
            ref={timelineScrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-2 sm:px-6 py-2 select-none relative bg-white dark:bg-[#121212] transition-colors"
          >
            <div
              className="relative flex min-w-0"
              style={{ height: `${24 * HOUR_HEIGHT}px` }}
            >
              {/* Left Column: 24 Hour Labels (00:00 - 23:00) */}
              <div className="w-12 sm:w-16 shrink-0 relative select-none">
                {Array.from({ length: 24 }, (_, i) => i).map((hour) => {
                  return (
                    <div
                      key={hour}
                      style={{
                        top: `${hour * HOUR_HEIGHT}px`,
                        height: `${HOUR_HEIGHT}px`,
                      }}
                      className="absolute left-0 right-0 pointer-events-none"
                    >
                      <span className="block -translate-y-2 text-[11px] font-mono tabular-nums text-[#70757A] dark:text-[#80868B] text-right pr-2">
                        {String(hour).padStart(2, '0')}:00
                      </span>
                    </div>
                  );
                })}

                {/* Left Circular Dot for Current Time Line if Today */}
                {isSelectedDateToday && (
                  <div
                    style={{ top: `${currentLineTop}px` }}
                    className="absolute right-0 -translate-y-1/2 flex items-center justify-end z-30 pointer-events-none"
                  >
                    <div className="w-2.5 h-2.5 rounded-full bg-[#EA4335] dark:bg-white shadow-md mr-[-5px]" />
                  </div>
                )}
              </div>

              {/* Right Column: Grid Lines & Timed Event Blocks */}
              <div
                onClick={handleTimelineClick}
                className="flex-1 relative border-l border-[#E0E0E0] dark:border-[#2C2C2E] cursor-pointer"
              >
                {/* 24 Hour Divider Lines */}
                {Array.from({ length: 24 }, (_, i) => i).map((hour) => (
                  <div
                    key={hour}
                    style={{
                      top: `${hour * HOUR_HEIGHT}px`,
                      height: `${HOUR_HEIGHT}px`,
                    }}
                    className="absolute left-0 right-0 border-b border-[#E0E0E0]/80 dark:border-[#2C2C2E]/60 pointer-events-none"
                  />
                ))}

                {/* ━━━ ŞU ANKİ SAAT ÇİZGİSİ: Current Time Line (Red/White Dot & Line across timeline) ━━━ */}
                {isSelectedDateToday && (
                  <div
                    style={{ top: `${currentLineTop}px` }}
                    className="absolute left-0 right-0 z-30 pointer-events-none flex items-center"
                  >
                    <div className="h-[1.5px] w-full bg-[#EA4335] dark:bg-white shadow-sm" />
                  </div>
                )}

                {/* Timed Event Blocks: Solid, Bold & Vibrant Google Calendar Mobile styling */}
                {timedLayoutItems.map((item) => {
                  const colorStyle = getGoogleCalendarColorStyle(item.pin);
                  const isMasked = isCalendarMaskedPin(item.pin);
                  const isDone = item.pin.durum === 'tamamlandi';
                  const isRec = !isMasked && isRecurringPin(item.pin);
                  const hasCd = !isMasked && isPinCountdownEnabled(item.pin);
                  const cd = isMasked ? null : computeItemCountdown(item.pin, liveNowMs);
                  const displayTitle = calendarDisplayTitle(item.pin);

                  const sh = Math.floor(item.startMinutes / 60);
                  const sm = item.startMinutes % 60;
                  const eh = Math.floor(item.endMinutes / 60);
                  const em = item.endMinutes % 60;
                  const pad = (n: number) => String(n).padStart(2, '0');
                  const timeRangeStr = `${pad(sh)}:${pad(sm)} – ${pad(eh)}:${pad(
                    em
                  )}`;

                  const blockTop = (item.startMinutes / 60) * HOUR_HEIGHT;
                  const blockHeight = Math.max(
                    34,
                    ((item.visualEndMinutes - item.startMinutes) / 60) *
                      HOUR_HEIGHT
                  );
                  const colWidthPct = 100 / item.totalCols;
                  const colLeftPct = item.colIndex * colWidthPct;
                  const locationDisplay = isMasked
                    ? ''
                    : formatPinLocationDisplay(item.pin);

                  return (
                    <div
                      key={`${item.pin.id}-${item.pin._tekrar_tarihi || selectedDateStr}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (item.pin._workout_day_id && onSelectWorkoutDay) {
                          onSelectWorkoutDay(
                            item.pin._workout_day_id,
                            item.pin._workout_date_key || selectedDateStr
                          );
                        } else {
                          onSelectPin(
                            item.pin.id,
                            item.pin._tekrar_tarihi || selectedDateStr
                          );
                        }
                      }}
                      style={{
                        top: `${blockTop}px`,
                        height: `${blockHeight}px`,
                        left: `calc(${colLeftPct}% + 2px)`,
                        width: `calc(${colWidthPct}% - 4px)`,
                      }}
                      className={`group/dayevent absolute z-10 rounded-xl p-2.5 text-xs ${
                        colorStyle.bg
                      } ${
                        colorStyle.text
                      } cursor-pointer hover:brightness-110 shadow-md transition-all overflow-hidden flex flex-col justify-between ${
                        item.pin.id === selectedPinId
                          ? 'ring-2 ring-white'
                          : ''
                      } ${isDone ? 'line-through opacity-50' : 'opacity-100'}`}
                    >
                      <div className="min-w-0">
                        {/* Title & Icons */}
                        <div className="flex items-center gap-1 font-bold text-xs truncate leading-tight">
                          {isDone ? (
                            <Check className="w-3.5 h-3.5 text-white stroke-[3] shrink-0" />
                          ) : (
                            !isMasked && <span>{item.pin.emoji}</span>
                          )}
                          {isRec && (
                            <span className="text-[10px] font-bold">↻</span>
                          )}
                          {hasCd && (
                            <span className="text-[10px]" title="Sayaç açık">
                              ⏳
                            </span>
                          )}
                          <span className="truncate">{displayTitle}</span>
                        </div>

                        {/* Time Range */}
                        <div className="text-[11px] font-mono tabular-nums opacity-90 mt-0.5 truncate">
                          {timeRangeStr}
                        </div>

                        {/* Location Pin */}
                        {locationDisplay && (
                          <div className="text-[10px] opacity-85 truncate mt-0.5 flex items-center gap-0.5">
                            <MapPin className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{locationDisplay}</span>
                          </div>
                        )}
                      </div>

                      {/* Footer: Countdown & Toggle Button (hidden on masked items) */}
                      {!isMasked && (
                        <div className="flex items-center justify-between gap-1 mt-1 shrink-0">
                          {onTogglePinCountdown && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePinCountdown(item.pin);
                              }}
                              className="opacity-0 group-hover/dayevent:opacity-100 [@media(hover:none)]:opacity-100 px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-medium border border-white/30 hover:border-white transition-opacity"
                            >
                              {hasCd ? '⏳ Kaldır' : '⏳ Sayaç'}
                            </button>
                          )}
                          {cd && (
                            <span className="text-[10px] font-mono tabular-nums font-semibold ml-auto opacity-90">
                              ⏳ {cd.label}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ━━━ GÖREV EKLEME: FLOATING ACTION BUTTON (FAB) ━━━ */}
      <button
        type="button"
        onClick={() => openQuickEventForDate(selectedDateStr)}
        className="fixed bottom-6 right-6 sm:bottom-8 sm:right-8 z-40 w-14 h-14 rounded-2xl bg-[#1A73E8] hover:bg-[#1557B0] dark:bg-[#323639] dark:hover:bg-[#3C4043] text-white shadow-2xl flex items-center justify-center transition-transform hover:scale-105 active:scale-95 focus:outline-none focus:ring-4 focus:ring-[#1A73E8]/30 dark:focus:ring-[#8AB4F8]/40 border border-[#1A73E8] dark:border-[#484C50]"
        title="Yeni Görev / Olay Ekle"
      >
        <Plus className="w-7 h-7 stroke-[2.5]" />
      </button>

      {/* Modal for Adding Dated Event with Time & Countdown */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] shadow-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto text-[#3C4043] dark:text-[#E8EAED]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#202124] dark:text-white">
                Tarihe Görev / Olay Ekle ({selectedDateStr})
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-full text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* AI Magic Bar inside Event Creation Modal */}
            <div className="p-3 rounded-xl bg-gradient-to-r from-blue-50/80 via-indigo-50/60 to-purple-50/60 dark:from-blue-950/30 dark:via-indigo-950/30 dark:to-purple-950/30 border border-blue-200/80 dark:border-blue-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>AI ile Yazarak Programı Ayarla</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setIsAiAssistantOpen(true);
                  }}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold flex items-center gap-0.5"
                >
                  <span>Gelişmiş Asistan</span>
                  <span>↗</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={quickAiText}
                  onChange={(e) => setQuickAiText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickAiFill(false);
                    }
                  }}
                  placeholder='Örn: "3 ay boyunca her salı 10:00-12:00 A dersi"'
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121212] border border-blue-200 dark:border-blue-800 text-xs text-[#202124] dark:text-white placeholder-[#80868B] focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  disabled={isQuickAiLoading || !quickAiText.trim()}
                  onClick={() => handleQuickAiFill(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition-all shrink-0"
                >
                  {isQuickAiLoading ? '...' : 'Doldur'}
                </button>
              </div>

              {quickAiStatus && (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 animate-in fade-in">
                  {quickAiStatus}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                {newTip === 'sinav'
                  ? 'Ders Adı (Başlık)'
                  : 'Görev / Olay Başlığı'}
              </label>
              <input
                type="text"
                required
                autoFocus
                value={newBaslik}
                onChange={(e) => setNewBaslik(e.target.value)}
                placeholder={
                  newTip === 'sinav'
                    ? 'Ör: İstatistik Vizesi'
                    : 'Ör: Proje teslim sunumu'
                }
                className="w-full px-3 py-2 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-sm text-[#202124] dark:text-white placeholder-[#9AA0A6] dark:placeholder-[#80868B] focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="flex items-center justify-between text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                  <span>Tarih</span>
                  <span className="font-bold text-[#1A73E8] dark:text-[#8AB4F8]">
                    {selectedDayName}
                  </span>
                </label>
                <input
                  type="date"
                  value={selectedDateStr}
                  onChange={(e) => setSelectedDateStr(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white tabular-nums focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                  Başlangıç
                </label>
                <input
                  type="time"
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white tabular-nums focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                  Bitiş
                </label>
                <input
                  type="time"
                  value={newEndTime}
                  onChange={(e) => setNewEndTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white tabular-nums focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">Tür</label>
                <select
                  value={newTip}
                  onChange={(e) => handleSelectNewTip(e.target.value as PinType)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
                >
                  <option value="toplanti">📅 Toplantı</option>
                  <option value="etkinlik">🗓️ Etkinlik</option>
                  <option value="sinav">🎓 Sınav</option>
                  <option value="gorev">☑️ Görev</option>
                  <option value="mekan">📍 Mekân</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                  Öncelik
                </label>
                <select
                  value={newOncelik}
                  onChange={(e) =>
                    setNewOncelik(e.target.value as PriorityLevel)
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
                >
                  <option value="P1">P1 · Acil</option>
                  <option value="P2">P2 · Önemli</option>
                  <option value="P3">P3 · Normal</option>
                </select>
              </div>
            </div>

            {/* Renk Seçici */}
            <div>
              <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1.5">
                Renk
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(() => {
                  const defaultKey = getDefaultPinColorForType(newTip);
                  const defaultMeta = PIN_COLOR_PALETTE[defaultKey];
                  const isDefaultSelected =
                    newColorSource !== 'user' || !newColor;
                  return (
                    <button
                      type="button"
                      aria-label={`Varsayılan (${defaultMeta.label})`}
                      title={`Varsayılan (${defaultMeta.label})`}
                      onClick={() => {
                        setNewColor(null);
                        setNewColorSource('auto');
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                        isDefaultSelected
                          ? 'bg-[#E8EAED] dark:bg-[#2C2C2E] text-[#202124] dark:text-white border-black/20 dark:border-white/40'
                          : 'border-transparent text-[#5F6368] dark:text-[#9AA0A6] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]'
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
                  const isSelected =
                    newColorSource === 'user' && newColor === c.key;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-label={c.label}
                      title={c.label}
                      onClick={() => {
                        setNewColor(c.key);
                        setNewColorSource('user');
                      }}
                      className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform focus:outline-none ${
                        c.dotClass
                      } ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-[#1A73E8] dark:ring-white ring-offset-white dark:ring-offset-[#1E1E1E] scale-110'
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                  {newTip === 'sinav'
                    ? 'Sınav Yeri (Konum)'
                    : 'Konum (opsiyonel)'}
                </label>
                <input
                  type="text"
                  value={newKonum}
                  onChange={(e) => setNewKonum(e.target.value)}
                  placeholder={
                    newTip === 'sinav'
                      ? 'Ör: İTÜ Ayazağa Kampüsü'
                      : 'Ör: Beşiktaş Meydanı veya Kadıköy'
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white placeholder-[#9AA0A6] dark:placeholder-[#80868B] focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                  {newTip === 'sinav'
                    ? 'Salon / Amfi'
                    : 'Salon / Amfi (opsiyonel)'}
                </label>
                <input
                  type="text"
                  value={newSalonAmfi}
                  onChange={(e) => setNewSalonAmfi(e.target.value)}
                  placeholder="Ör: B-204 Amfisi"
                  className="w-full px-3 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white placeholder-[#9AA0A6] dark:placeholder-[#80868B] focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#5F6368] dark:text-[#9AA0A6] mb-1">
                Etiketler (virgülle ayırın)
              </label>
              <input
                type="text"
                value={newEtiketler}
                onChange={(e) => setNewEtiketler(e.target.value)}
                placeholder="Ör: okul/vize, çalışma"
                className="w-full px-3 py-1.5 rounded-lg bg-[#F8F9FA] dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-[#202124] dark:text-white placeholder-[#9AA0A6] dark:placeholder-[#80868B] focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#5F6368] dark:text-[#9AA0A6]">
                  Tekrar Kuralı (Periyodik Olaylar)
                </label>
                {newRRule && (
                  <span className="text-[10px] font-semibold text-white bg-[#5F6368] px-2 py-0.5 rounded-full">
                    ↻ Takvimde gri çip
                  </span>
                )}
              </div>
              <RecurrencePicker
                rrule={newRRule}
                baslangicIso={`${selectedDateStr}T${newStartTime}:00+03:00`}
                tumGun={false}
                onChange={setNewRRule}
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={newGeriSayim}
                onChange={(e) => setNewGeriSayim(e.target.checked)}
                className="rounded border-[#DADCE0] dark:border-[#3C3C3E] bg-[#F8F9FA] dark:bg-[#121212] text-[#1A73E8] dark:text-[#8AB4F8] focus:ring-0"
              />
              <span>⏳</span>
              <span className="text-xs font-medium text-[#3C4043] dark:text-[#E8EAED]">
                Sayaç (Önemli tarih geri sayımı ve hatırlatma basamaklarını aç)
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-3.5 py-1.5 rounded-full text-xs text-[#5F6368] dark:text-[#9AA0A6] hover:text-[#202124] dark:hover:text-white hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]"
              >
                İptal
              </button>
              <button
                type="submit"
                className="px-5 py-1.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] dark:bg-[#8AB4F8] dark:hover:bg-[#A8C7FA] text-white dark:text-[#131314] text-xs font-bold transition-colors shadow-sm"
              >
                Görevi Kaydet
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AI Schedule Assistant Modal */}
      <AiScheduleAssistantModal
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        selectedDateStr={selectedDateStr}
        onAddPinToCalendar={onCreateCalendarPin}
        onApplySingleItemToForm={(item) => applyAiItemToForm(item)}
      />
    </div>
  );
};
