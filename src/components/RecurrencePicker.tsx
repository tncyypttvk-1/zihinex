import React, { useEffect, useState } from 'react';
import { Calendar, Check, Clock, Repeat, Sparkles } from 'lucide-react';
import {
  formatRRuleTurkishSummary,
  parseRRuleParts,
  toIstanbulDateKey,
} from '../lib/recurrence';

interface RecurrencePickerProps {
  rrule: string | null | undefined;
  baslangicIso: string | null;
  tumGun?: boolean;
  onChange: (newRRule: string | null) => void;
  compact?: boolean;
}

type PresetKind =
  | 'yok'
  | 'her_gun'
  | 'hafta_ici'
  | 'her_hafta'
  | 'her_2_hafta'
  | 'her_ay'
  | 'her_yil'
  | 'ozel';

type EndKind = 'asla' | 'tarihte' | 'tekrar_sayisi';

const WEEKDAY_BUTTONS: Array<{ code: string; short: string; full: string }> = [
  { code: 'MO', short: 'Pzt', full: 'Pazartesi' },
  { code: 'TU', short: 'Sal', full: 'Salı' },
  { code: 'WE', short: 'Çar', full: 'Çarşamba' },
  { code: 'TH', short: 'Per', full: 'Perşembe' },
  { code: 'FR', short: 'Cum', full: 'Cuma' },
  { code: 'SA', short: 'Cmt', full: 'Cumartesi' },
  { code: 'SU', short: 'Paz', full: 'Pazar' },
];

const JS_DAY_TO_CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const TURKISH_DAYS_FULL = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
];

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

function addMonthsToDateString(baseDate: Date, months: number): string {
  const d = new Date(baseDate.getTime());
  d.setMonth(d.getMonth() + months);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateTurkishWithDay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  const dt = new Date(y, m, d);
  const dayName = TURKISH_DAYS_FULL[dt.getDay()];
  const monthName = TURKISH_MONTHS[m] || '';
  return `${d} ${monthName} ${y} ${dayName}`;
}

export const RecurrencePicker: React.FC<RecurrencePickerProps> = ({
  rrule,
  baslangicIso,
  tumGun = false,
  onChange,
  compact = false,
}) => {
  // Determine default day of week & day of month from `baslangicIso` or today
  const refDate = baslangicIso ? new Date(baslangicIso) : new Date();
  const safeDate = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
  const defaultDayCode = JS_DAY_TO_CODE[safeDate.getDay()] || 'MO';
  const defaultDayName = TURKISH_DAYS_FULL[safeDate.getDay()] || 'Pazartesi';
  const defaultMonthDay = safeDate.getDate();
  const defaultNthWeek = Math.min(4, Math.floor((defaultMonthDay - 1) / 7) + 1);

  const [preset, setPreset] = useState<PresetKind>('yok');
  const [selectedDays, setSelectedDays] = useState<string[]>([defaultDayCode]);
  const [monthlyMode, setMonthlyMode] = useState<'gun_numarasi' | 'hafta_gunu'>(
    'gun_numarasi'
  );
  const [monthDayNum, setMonthDayNum] = useState<number>(defaultMonthDay);
  const [monthWeekOrd, setMonthWeekOrd] = useState<number>(defaultNthWeek);
  const [monthWeekDay, setMonthWeekDay] = useState<string>(defaultDayCode);

  // Custom frequency state
  const [customFreq, setCustomFreq] = useState<
    'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  >('WEEKLY');
  const [customInterval, setCustomInterval] = useState<number>(1);

  // End condition state
  const [endKind, setEndKind] = useState<EndKind>('asla');
  const [untilDateStr, setUntilDateStr] = useState<string>(() => {
    return addMonthsToDateString(safeDate, 3);
  });
  const [countVal, setCountVal] = useState<number>(10);
  const [activeDurationPreset, setActiveDurationPreset] = useState<
    '3_ay' | '1_ay' | '6_ay' | 'yil_sonu' | 'asla' | 'ozel'
  >('asla');

  // Keep day of week in sync if start date changes and no custom RRULE is set
  useEffect(() => {
    if (!baslangicIso) return;
    const d = new Date(baslangicIso);
    if (Number.isNaN(d.getTime())) return;
    const newDayCode = JS_DAY_TO_CODE[d.getDay()] || 'MO';
    if (!rrule) {
      setSelectedDays([newDayCode]);
      setMonthWeekDay(newDayCode);
      setMonthDayNum(d.getDate());
    }
  }, [baslangicIso, rrule]);

  // Sync internal state when incoming `rrule` prop changes externally
  useEffect(() => {
    if (!rrule || !rrule.trim()) {
      setPreset('yok');
      return;
    }

    const parts = parseRRuleParts(rrule);
    const freq = parts.FREQ || 'WEEKLY';
    const interval = parts.INTERVAL ? parseInt(parts.INTERVAL, 10) : 1;
    const byDayList = parts.BYDAY ? parts.BYDAY.split(',') : [];

    // End condition
    if (parts.UNTIL) {
      setEndKind('tarihte');
      const m = parts.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/);
      if (m) {
        const parsedUntil = `${m[1]}-${m[2]}-${m[3]}`;
        setUntilDateStr(parsedUntil);

        // Check if matching 3 months, 1 month, 6 months
        const m3 = addMonthsToDateString(safeDate, 3);
        const m1 = addMonthsToDateString(safeDate, 1);
        const m6 = addMonthsToDateString(safeDate, 6);
        if (parsedUntil === m3) {
          setActiveDurationPreset('3_ay');
        } else if (parsedUntil === m1) {
          setActiveDurationPreset('1_ay');
        } else if (parsedUntil === m6) {
          setActiveDurationPreset('6_ay');
        } else {
          setActiveDurationPreset('ozel');
        }
      }
    } else if (parts.COUNT) {
      setEndKind('tekrar_sayisi');
      setCountVal(Math.max(1, parseInt(parts.COUNT, 10) || 10));
      setActiveDurationPreset('ozel');
    } else {
      setEndKind('asla');
      setActiveDurationPreset('asla');
    }

    if (freq === 'DAILY' && interval === 1) {
      setPreset('her_gun');
    } else if (
      freq === 'WEEKLY' &&
      interval === 1 &&
      byDayList.length === 5 &&
      ['MO', 'TU', 'WE', 'TH', 'FR'].every((d) => byDayList.includes(d))
    ) {
      setPreset('hafta_ici');
    } else if (freq === 'WEEKLY' && interval === 1) {
      setPreset('her_hafta');
      if (byDayList.length > 0) setSelectedDays(byDayList);
    } else if (freq === 'WEEKLY' && interval === 2) {
      setPreset('her_2_hafta');
      if (byDayList.length > 0) setSelectedDays(byDayList);
    } else if (freq === 'MONTHLY' && interval === 1) {
      setPreset('her_ay');
      if (byDayList.length === 1) {
        const m = byDayList[0].match(/^([+-]?\d+)?([A-Z]{2})$/);
        setMonthlyMode('hafta_gunu');
        if (m) {
          setMonthWeekOrd(m[1] ? parseInt(m[1], 10) : 1);
          setMonthWeekDay(m[2]);
        }
      } else {
        setMonthlyMode('gun_numarasi');
        if (parts.BYMONTHDAY) {
          setMonthDayNum(parseInt(parts.BYMONTHDAY, 10) || defaultMonthDay);
        }
      }
    } else if (freq === 'YEARLY' && interval === 1) {
      setPreset('her_yil');
    } else {
      setPreset('ozel');
      if (
        freq === 'DAILY' ||
        freq === 'WEEKLY' ||
        freq === 'MONTHLY' ||
        freq === 'YEARLY'
      ) {
        setCustomFreq(freq);
      }
      setCustomInterval(interval);
      if (byDayList.length > 0) {
        setSelectedDays(
          byDayList.map((d) => d.replace(/^[+-]?\d+/, '')).filter(Boolean)
        );
      }
    }
  }, [rrule]);

  // Build RRULE string from UI state and notify parent
  const emitRRule = (
    nextPreset: PresetKind,
    nextDays: string[],
    nextMonthlyMode: 'gun_numarasi' | 'hafta_gunu',
    nextMonthDayNum: number,
    nextMonthWeekOrd: number,
    nextMonthWeekDay: string,
    nextCustomFreq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY',
    nextCustomInterval: number,
    nextEndKind: EndKind,
    nextUntilStr: string,
    nextCount: number
  ) => {
    if (nextPreset === 'yok') {
      onChange(null);
      return;
    }

    const segments: string[] = [];

    if (nextPreset === 'her_gun') {
      segments.push('FREQ=DAILY');
    } else if (nextPreset === 'hafta_ici') {
      segments.push('FREQ=WEEKLY');
      segments.push('BYDAY=MO,TU,WE,TH,FR');
    } else if (nextPreset === 'her_hafta') {
      segments.push('FREQ=WEEKLY');
      const days = nextDays.length > 0 ? nextDays : [defaultDayCode];
      segments.push(`BYDAY=${days.join(',')}`);
    } else if (nextPreset === 'her_2_hafta') {
      segments.push('FREQ=WEEKLY');
      segments.push('INTERVAL=2');
      const days = nextDays.length > 0 ? nextDays : [defaultDayCode];
      segments.push(`BYDAY=${days.join(',')}`);
    } else if (nextPreset === 'her_ay') {
      segments.push('FREQ=MONTHLY');
      if (nextMonthlyMode === 'gun_numarasi') {
        segments.push(`BYMONTHDAY=${Math.max(1, Math.min(31, nextMonthDayNum))}`);
      } else {
        segments.push(`BYDAY=${nextMonthWeekOrd}${nextMonthWeekDay}`);
      }
    } else if (nextPreset === 'her_yil') {
      segments.push('FREQ=YEARLY');
    } else if (nextPreset === 'ozel') {
      segments.push(`FREQ=${nextCustomFreq}`);
      if (nextCustomInterval > 1) {
        segments.push(`INTERVAL=${nextCustomInterval}`);
      }
      if (nextCustomFreq === 'WEEKLY' && nextDays.length > 0) {
        segments.push(`BYDAY=${nextDays.join(',')}`);
      }
    }

    if (nextEndKind === 'tarihte' && nextUntilStr) {
      const cleanDate = nextUntilStr.replace(/-/g, '');
      if (cleanDate.length === 8) {
        segments.push(`UNTIL=${cleanDate}T235959Z`);
      }
    } else if (nextEndKind === 'tekrar_sayisi' && nextCount > 0) {
      segments.push(`COUNT=${Math.max(1, nextCount)}`);
    }

    onChange(segments.join(';'));
  };

  const toggleDay = (code: string) => {
    const exists = selectedDays.includes(code);
    let next: string[];
    if (exists) {
      next =
        selectedDays.length > 1
          ? selectedDays.filter((d) => d !== code)
          : selectedDays;
    } else {
      const order = WEEKDAY_BUTTONS.map((w) => w.code);
      next = [...selectedDays, code].sort(
        (a, b) => order.indexOf(a) - order.indexOf(b)
      );
    }
    setSelectedDays(next);
    emitRRule(
      preset,
      next,
      monthlyMode,
      monthDayNum,
      monthWeekOrd,
      monthWeekDay,
      customFreq,
      customInterval,
      endKind,
      untilDateStr,
      countVal
    );
  };

  // Helper to select a duration preset (e.g. 3 ay boyunca)
  const handleApplyDurationPreset = (
    kind: '3_ay' | '1_ay' | '6_ay' | 'yil_sonu' | 'asla'
  ) => {
    setActiveDurationPreset(kind);
    if (kind === 'asla') {
      setEndKind('asla');
      emitRRule(
        preset,
        selectedDays,
        monthlyMode,
        monthDayNum,
        monthWeekOrd,
        monthWeekDay,
        customFreq,
        customInterval,
        'asla',
        untilDateStr,
        countVal
      );
    } else {
      let targetUntil = '';
      if (kind === '3_ay') {
        targetUntil = addMonthsToDateString(safeDate, 3);
      } else if (kind === '1_ay') {
        targetUntil = addMonthsToDateString(safeDate, 1);
      } else if (kind === '6_ay') {
        targetUntil = addMonthsToDateString(safeDate, 6);
      } else if (kind === 'yil_sonu') {
        targetUntil = `${safeDate.getFullYear()}-12-31`;
      }
      setEndKind('tarihte');
      setUntilDateStr(targetUntil);
      emitRRule(
        preset,
        selectedDays,
        monthlyMode,
        monthDayNum,
        monthWeekOrd,
        monthWeekDay,
        customFreq,
        customInterval,
        'tarihte',
        targetUntil,
        countVal
      );
    }
  };

  const readableSummary = rrule
    ? formatRRuleTurkishSummary(rrule, baslangicIso, tumGun)
    : 'Tekrarlanmıyor';

  // Format selected day names in Turkish for clear UI display
  const selectedDayNames = selectedDays
    .map((code) => WEEKDAY_BUTTONS.find((w) => w.code === code)?.full)
    .filter(Boolean)
    .join(', ');

  const startDateFormatted = formatDateTurkishWithDay(
    toIstanbulDateKey(safeDate)
  );
  const untilDateFormatted =
    endKind === 'tarihte' && untilDateStr
      ? formatDateTurkishWithDay(untilDateStr)
      : null;

  return (
    <div
      className={`rounded-xl bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] ${
        compact ? 'p-3 space-y-3' : 'p-4 space-y-3.5'
      } text-xs text-[#202124] dark:text-[#E8EAED] transition-colors`}
    >
      {/* ━━━ 1. Preset Selector ━━━ */}
      <div>
        <div className="text-[11px] font-semibold text-[#5F6368] dark:text-[#9AA0A6] uppercase tracking-wider mb-1.5 flex items-center justify-between">
          <span>Tekrar Sıklığı</span>
          {preset !== 'yok' && (
            <span className="text-[10px] text-[#5F6368] dark:text-[#9AA0A6] normal-case font-normal">
              ↻ Takvimde gri olarak gösterilir
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'yok' as PresetKind, label: 'Tekrarlama' },
            { id: 'her_hafta' as PresetKind, label: 'Her hafta' },
            { id: 'hafta_ici' as PresetKind, label: 'Hafta içi her gün' },
            { id: 'her_gun' as PresetKind, label: 'Her gün' },
            { id: 'her_2_hafta' as PresetKind, label: 'Her 2 haftada bir' },
            { id: 'her_ay' as PresetKind, label: 'Her ay' },
            { id: 'her_yil' as PresetKind, label: 'Her yıl' },
            { id: 'ozel' as PresetKind, label: 'Özel...' },
          ].map((opt) => {
            const active = preset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPreset(opt.id);
                  emitRRule(
                    opt.id,
                    selectedDays,
                    monthlyMode,
                    monthDayNum,
                    monthWeekOrd,
                    monthWeekDay,
                    customFreq,
                    customInterval,
                    endKind,
                    untilDateStr,
                    countVal
                  );
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  active
                    ? 'bg-[#1A73E8] text-white border-[#1A73E8] shadow-xs'
                    : 'bg-white dark:bg-[#121212] text-[#3C4043] dark:text-[#E8EAED] border-[#DADCE0] dark:border-[#3C3C3E] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ━━━ 2. Day of Week Selector: Hangi gün olduğu açıkça belli olsun ━━━ */}
      {(preset === 'her_hafta' ||
        preset === 'her_2_hafta' ||
        (preset === 'ozel' && customFreq === 'WEEKLY')) && (
        <div className="p-3 rounded-lg bg-white dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#3C4043] dark:text-[#E8EAED]">
              Hangi gün gerçekleşecek?
            </span>
            <span className="text-[11px] text-[#1A73E8] dark:text-[#8AB4F8] font-medium">
              Başlangıç günü: {defaultDayName}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_BUTTONS.map((wd) => {
              const isSel = selectedDays.includes(wd.code);
              const isStartDay = wd.code === defaultDayCode;

              return (
                <button
                  key={wd.code}
                  type="button"
                  onClick={() => toggleDay(wd.code)}
                  className={`py-1.5 px-1 rounded-lg text-xs font-bold border transition-all flex flex-col items-center justify-center gap-0.5 ${
                    isSel
                      ? 'bg-[#1A73E8] text-white border-[#1A73E8] shadow-xs'
                      : isStartDay
                      ? 'bg-[#E8F0FE] dark:bg-[#1E2E44] text-[#1A73E8] dark:text-[#8AB4F8] border-[#A8C7FA] dark:border-[#2B476F]'
                      : 'bg-white dark:bg-[#1E1E1E] text-[#5F6368] dark:text-[#9AA0A6] border-[#DADCE0] dark:border-[#3C3C3E] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]'
                  }`}
                  title={`${wd.full}${isStartDay ? ' (Başlangıç tarihi günü)' : ''}`}
                >
                  <span>{wd.short}</span>
                  {isSel && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </button>
              );
            })}
          </div>

          <div className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6] pt-0.5">
            Seçili Tekrar: <strong className="text-[#1A73E8] dark:text-[#8AB4F8]">{selectedDayNames ? `Her ${selectedDayNames}` : 'Gün seçiniz'}</strong>
          </div>
        </div>
      )}

      {/* ━━━ 3. Monthly Options ━━━ */}
      {preset === 'her_ay' && (
        <div className="p-3 rounded-lg bg-white dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] space-y-2">
          <div className="text-xs font-semibold text-[#3C4043] dark:text-[#E8EAED]">
            Ayın hangi günü?
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
              <input
                type="radio"
                checked={monthlyMode === 'gun_numarasi'}
                onChange={() => {
                  setMonthlyMode('gun_numarasi');
                  emitRRule(
                    preset,
                    selectedDays,
                    'gun_numarasi',
                    monthDayNum,
                    monthWeekOrd,
                    monthWeekDay,
                    customFreq,
                    customInterval,
                    endKind,
                    untilDateStr,
                    countVal
                  );
                }}
                className="text-[#1A73E8] focus:ring-0"
              />
              <span>Ayın</span>
              <input
                type="number"
                min={1}
                max={31}
                value={monthDayNum}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(31, Number(e.target.value) || 1));
                  setMonthDayNum(v);
                  setMonthlyMode('gun_numarasi');
                  emitRRule(
                    preset,
                    selectedDays,
                    'gun_numarasi',
                    v,
                    monthWeekOrd,
                    monthWeekDay,
                    customFreq,
                    customInterval,
                    endKind,
                    untilDateStr,
                    countVal
                  );
                }}
                className="w-12 px-1.5 py-0.5 rounded bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] text-center tabular-nums font-bold"
              />
              <span>. günü</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
              <input
                type="radio"
                checked={monthlyMode === 'hafta_gunu'}
                onChange={() => {
                  setMonthlyMode('hafta_gunu');
                  emitRRule(
                    preset,
                    selectedDays,
                    'hafta_gunu',
                    monthDayNum,
                    monthWeekOrd,
                    monthWeekDay,
                    customFreq,
                    customInterval,
                    endKind,
                    untilDateStr,
                    countVal
                  );
                }}
                className="text-[#1A73E8] focus:ring-0"
              />
              <span>Ayın</span>
              <select
                value={monthWeekOrd}
                onChange={(e) => {
                  const ord = Number(e.target.value);
                  setMonthWeekOrd(ord);
                  setMonthlyMode('hafta_gunu');
                  emitRRule(
                    preset,
                    selectedDays,
                    'hafta_gunu',
                    monthDayNum,
                    ord,
                    monthWeekDay,
                    customFreq,
                    customInterval,
                    endKind,
                    untilDateStr,
                    countVal
                  );
                }}
                className="px-2 py-0.5 rounded bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E]"
              >
                <option value={1}>ilk</option>
                <option value={2}>2.</option>
                <option value={3}>3.</option>
                <option value={4}>4.</option>
                <option value={-1}>son</option>
              </select>
              <select
                value={monthWeekDay}
                onChange={(e) => {
                  const d = e.target.value;
                  setMonthWeekDay(d);
                  setMonthlyMode('hafta_gunu');
                  emitRRule(
                    preset,
                    selectedDays,
                    'hafta_gunu',
                    monthDayNum,
                    monthWeekOrd,
                    d,
                    customFreq,
                    customInterval,
                    endKind,
                    untilDateStr,
                    countVal
                  );
                }}
                className="px-2 py-0.5 rounded bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E]"
              >
                {WEEKDAY_BUTTONS.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.full}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {/* ━━━ 4. Custom Frequency Controls ━━━ */}
      {preset === 'ozel' && (
        <div className="p-3 rounded-lg bg-white dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] flex flex-wrap items-center gap-2">
          <span className="font-semibold text-xs text-[#3C4043] dark:text-[#E8EAED]">
            Sıklık: Her
          </span>
          <input
            type="number"
            min={1}
            max={99}
            value={customInterval}
            onChange={(e) => {
              const v = Math.max(1, Number(e.target.value) || 1);
              setCustomInterval(v);
              emitRRule(
                preset,
                selectedDays,
                monthlyMode,
                monthDayNum,
                monthWeekOrd,
                monthWeekDay,
                customFreq,
                v,
                endKind,
                untilDateStr,
                countVal
              );
            }}
            className="w-14 px-2 py-1 rounded bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] text-center tabular-nums font-bold"
          />
          <select
            value={customFreq}
            onChange={(e) => {
              const f = e.target.value as
                | 'DAILY'
                | 'WEEKLY'
                | 'MONTHLY'
                | 'YEARLY';
              setCustomFreq(f);
              emitRRule(
                preset,
                selectedDays,
                monthlyMode,
                monthDayNum,
                monthWeekOrd,
                monthWeekDay,
                f,
                customInterval,
                endKind,
                untilDateStr,
                countVal
              );
            }}
            className="px-2.5 py-1 rounded bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs font-medium"
          >
            <option value="DAILY">günde bir</option>
            <option value="WEEKLY">haftada bir</option>
            <option value="MONTHLY">ayda bir</option>
            <option value="YEARLY">yılda bir</option>
          </select>
        </div>
      )}

      {/* ━━━ 5. Tarihler Aralığı & Süre Seçimi (Mesela 3 ay boyunca) ━━━ */}
      {preset !== 'yok' && (
        <div className="p-3 rounded-lg bg-white dark:bg-[#121212] border border-[#DADCE0] dark:border-[#3C3C3E] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#3C4043] dark:text-[#E8EAED] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#1A73E8]" />
              <span>Hangi tarihler aralığında sürecek?</span>
            </span>
            <span className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
              Hızlı süre şablonları:
            </span>
          </div>

          {/* Quick Duration Buttons (e.g. 3 ay boyunca her Salı) */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              {
                id: '3_ay' as const,
                label: '⭐ 3 Ay Boyunca (1 Dönem)',
                title: 'Başlangıçtan itibaren tam 3 ay boyunca tekrar eder',
              },
              {
                id: '1_ay' as const,
                label: '1 Ay Boyunca',
                title: '1 ay boyunca tekrar eder',
              },
              {
                id: '6_ay' as const,
                label: '6 Ay Boyunca',
                title: '6 ay boyunca tekrar eder',
              },
              {
                id: 'yil_sonu' as const,
                label: 'Yıl Sonuna Kadar',
                title: 'Yılın son gününe kadar (31 Aralık)',
              },
              {
                id: 'asla' as const,
                label: 'Süresiz (Bitişsiz)',
                title: 'Herhangi bir bitiş tarihi olmadan sürekli devam eder',
              },
            ].map((dur) => {
              const active = activeDurationPreset === dur.id;
              return (
                <button
                  key={dur.id}
                  type="button"
                  onClick={() => handleApplyDurationPreset(dur.id)}
                  title={dur.title}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-[#E8F0FE] dark:bg-[#1E2E44] text-[#1A73E8] dark:text-[#8AB4F8] border-[#1A73E8]'
                      : 'bg-white dark:bg-[#1E1E1E] text-[#5F6368] dark:text-[#9AA0A6] border-[#DADCE0] dark:border-[#3C3C3E] hover:bg-[#F1F3F4] dark:hover:bg-[#2C2C2E]'
                  }`}
                >
                  {dur.label}
                </button>
              );
            })}
          </div>

          {/* Detailed End Condition Date/Count Inputs */}
          <div className="pt-1.5 flex flex-wrap items-center gap-2 border-t border-[#F1F3F4] dark:border-[#2C2C2E]">
            <span className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6] font-medium">
              Özel Bitiş Seçimi:
            </span>
            <div className="inline-flex items-center gap-1.5">
              <input
                type="date"
                value={untilDateStr}
                min={toIstanbulDateKey(safeDate)}
                onChange={(e) => {
                  const val = e.target.value;
                  setUntilDateStr(val);
                  setEndKind('tarihte');
                  setActiveDurationPreset('ozel');
                  emitRRule(
                    preset,
                    selectedDays,
                    monthlyMode,
                    monthDayNum,
                    monthWeekOrd,
                    monthWeekDay,
                    customFreq,
                    customInterval,
                    'tarihte',
                    val,
                    countVal
                  );
                }}
                className="px-2 py-1 rounded-md bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs font-medium tabular-nums focus:border-[#1A73E8] focus:outline-none"
              />
              <span className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                tarihine kadar
              </span>
            </div>

            <span className="text-[#DADCE0] dark:text-[#3C3C3E]">|</span>

            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={365}
                value={countVal}
                onChange={(e) => {
                  const v = Math.max(1, Number(e.target.value) || 1);
                  setCountVal(v);
                  setEndKind('tekrar_sayisi');
                  setActiveDurationPreset('ozel');
                  emitRRule(
                    preset,
                    selectedDays,
                    monthlyMode,
                    monthDayNum,
                    monthWeekOrd,
                    monthWeekDay,
                    customFreq,
                    customInterval,
                    'tekrar_sayisi',
                    untilDateStr,
                    v
                  );
                }}
                className="w-12 px-1.5 py-1 rounded-md bg-[#F8F9FA] dark:bg-[#1E1E1E] border border-[#DADCE0] dark:border-[#3C3C3E] text-xs text-center font-bold tabular-nums"
              />
              <span className="text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                tekrar sonra bitir
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ━━━ 6. Tarihler Aralığı & Gün Özeti Kartı (Canlı Bilgilendirme) ━━━ */}
      {preset !== 'yok' && (
        <div className="p-3 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2430] border border-[#C2E7FF] dark:border-[#2C384E] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1A73E8] dark:text-[#8AB4F8] flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5" />
              <span>Tekrar Planı Özeti</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#5F6368] text-white text-[10px] font-semibold">
              Takvimde Gri
            </span>
          </div>

          <div className="text-xs space-y-1 text-[#202124] dark:text-[#E8EAED]">
            <div className="flex items-center gap-2">
              <span className="text-[#5F6368] dark:text-[#9AA0A6] w-24 shrink-0">Hangi Gün:</span>
              <strong className="text-[#1A73E8] dark:text-[#8AB4F8]">
                {preset === 'her_hafta' || preset === 'her_2_hafta'
                  ? `Her ${selectedDayNames}`
                  : readableSummary}
              </strong>
            </div>

            <div className="flex items-start gap-2">
              <span className="text-[#5F6368] dark:text-[#9AA0A6] w-24 shrink-0">Tarih Aralığı:</span>
              <div className="font-medium">
                <span>{startDateFormatted}</span>
                <span className="mx-1 text-[#1A73E8]">➔</span>
                <span>
                  {endKind === 'tarihte' && untilDateFormatted
                    ? untilDateFormatted
                    : endKind === 'tekrar_sayisi'
                    ? `${countVal} tekrar boyunca`
                    : 'Süresiz (Bitişsiz)'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
