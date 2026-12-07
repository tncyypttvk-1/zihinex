import React, { useMemo, useState } from 'react';
import { Check, Moon, Palette, RotateCcw, Shuffle, Sun } from 'lucide-react';
import { AppSettings } from '../types/zihinex';
import { KLASIK_ID, THEMES, ZihinexTheme, getThemeById } from '../lib/themes';

type Filtre = 'tumu' | 'acik' | 'koyu' | 'cam' | 'serif';

const FILTRELER: { id: Filtre; label: string }[] = [
  { id: 'tumu', label: 'Tümü' },
  { id: 'acik', label: 'Açık' },
  { id: 'koyu', label: 'Koyu' },
  { id: 'cam', label: 'Cam' },
  { id: 'serif', label: 'Editoryal' },
];

interface ThemePickerProps {
  settings: AppSettings;
  onChange: (partial: Partial<AppSettings>) => void | Promise<void>;
}

/** Tema kartındaki küçük arayüz önizlemesi — kendi renkleriyle (inline) çizilir. */
const ThemePreview: React.FC<{ theme: ZihinexTheme }> = ({ theme }) => {
  const [bg, surface, accent, accent2, text] = theme.palette;
  const r = Math.min(theme.radius ?? 6, 10);
  const background = theme.glass
    ? `radial-gradient(120px 70px at 0% 0%, ${accent2}66, transparent 70%), radial-gradient(120px 80px at 100% 100%, ${accent}44, transparent 70%), ${bg}`
    : bg;
  const border = theme.brutal ? `1.5px solid ${text}` : `1px solid ${text}1A`;
  const serif = theme.font === 'serif-head' ? "'Source Serif 4', Georgia, serif" : undefined;
  const mono = theme.font === 'mono' ? "'JetBrains Mono', monospace" : undefined;
  return (
    <div
      aria-hidden
      className="relative h-[86px] w-full overflow-hidden"
      style={{ background, fontFamily: mono }}
    >
      {/* kenar çubuğu */}
      <div
        className="absolute left-1.5 top-1.5 bottom-1.5 w-[26%] p-1.5 flex flex-col gap-1"
        style={{ background: theme.glass ? `${surface}99` : surface, borderRadius: r, border }}
      >
        <div className="h-2 rounded-full" style={{ background: accent, width: '80%' }} />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-1 rounded-full" style={{ background: `${text}30`, width: `${70 - i * 12}%` }} />
        ))}
      </div>
      {/* içerik */}
      <div className="absolute left-[31%] right-1.5 top-1.5 bottom-1.5 flex flex-col gap-1">
        <div className="text-[9px] font-semibold leading-none truncate" style={{ color: text, fontFamily: serif }}>
          İyi akşamlar
        </div>
        <div className="flex-1 flex gap-1">
          <div
            className="flex-1 p-1 flex flex-col gap-1 justify-between"
            style={{ background: theme.glass ? `${surface}AA` : surface, borderRadius: r, border, boxShadow: theme.brutal ? `2px 2px 0 ${text}` : undefined }}
          >
            <div className="h-1 rounded-full" style={{ background: `${text}55`, width: '70%' }} />
            <div className="h-1 rounded-full" style={{ background: `${text}25`, width: '90%' }} />
            <div className="h-2.5" style={{ background: accent, borderRadius: Math.max(2, r - 2) }} />
          </div>
          <div
            className="w-[38%] p-1 flex flex-wrap gap-[3px] content-start"
            style={{ background: theme.glass ? `${surface}AA` : surface, borderRadius: r, border }}
          >
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="w-[7px] h-[7px] rounded-full"
                style={{ background: i === 0 ? accent : `${text}22` }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const ThemeCard: React.FC<{
  theme: ZihinexTheme;
  selected: boolean;
  onSelect: () => void;
}> = ({ theme, selected, onSelect }) => (
  <button
    type="button"
    onClick={onSelect}
    aria-pressed={selected}
    title={`${theme.ad} — ${theme.aciklama}`}
    className={`group text-left rounded-[6px] overflow-hidden border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2383E2] ${
      selected
        ? 'border-[#2383E2] ring-2 ring-[#2383E2]'
        : 'border-[#E9E9E7] dark:border-[#333332] hover:border-[#787774]'
    }`}
  >
    <ThemePreview theme={theme} />
    <div className="px-2 py-1.5 bg-white dark:bg-[#191919] border-t border-[#E9E9E7] dark:border-[#333332]">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-semibold text-[#37352F] dark:text-[#EDEDEC] truncate">
          {theme.no > 0 && <span className="text-[#787774] font-normal mr-1">{String(theme.no).padStart(2, '0')}</span>}
          {theme.ad}
        </span>
        {selected ? (
          <Check className="w-3.5 h-3.5 shrink-0 text-[#2383E2] dark:text-[#6EB5FF]" />
        ) : theme.mode === 'dark' ? (
          <Moon className="w-3 h-3 shrink-0 text-[#787774]" />
        ) : (
          <Sun className="w-3 h-3 shrink-0 text-[#787774]" />
        )}
      </div>
      <div className="mt-1 flex items-center gap-1">
        {theme.palette.map((c, i) => (
          <span
            key={i}
            className="w-2.5 h-2.5 rounded-full"
            style={{ background: c, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.12)' }}
          />
        ))}
        <span className="ml-auto text-[10px] text-[#787774] truncate">{theme.kategori}</span>
      </div>
    </div>
  </button>
);

export const ThemePicker: React.FC<ThemePickerProps> = ({ settings, onChange }) => {
  const [filtre, setFiltre] = useState<Filtre>('tumu');
  const aktif = getThemeById(settings.tema_id);

  const liste = useMemo(() => {
    switch (filtre) {
      case 'acik':
        return THEMES.filter((t) => t.mode === 'light');
      case 'koyu':
        return THEMES.filter((t) => t.mode === 'dark');
      case 'cam':
        return THEMES.filter((t) => t.glass);
      case 'serif':
        return THEMES.filter((t) => t.font === 'serif-head' || t.font === 'mono' || t.brutal);
      default:
        return THEMES;
    }
  }, [filtre]);

  const gecisAnimasyonu = () => {
    const root = document.documentElement;
    root.classList.add('zx-theme-transition');
    window.setTimeout(() => root.classList.remove('zx-theme-transition'), 320);
  };

  const sec = (theme: ZihinexTheme) => {
    gecisAnimasyonu();
    return onChange({ tema_id: theme.id });
  };

  const klasigeDon = () => {
    gecisAnimasyonu();
    return onChange({ tema_id: KLASIK_ID });
  };

  const rastgele = () => {
    const havuz = THEMES.filter((t) => t.id !== aktif?.id);
    sec(havuz[Math.floor(Math.random() * havuz.length)]);
  };

  return (
    <div className="space-y-3">
      <div className="p-3.5 rounded-[6px] bg-[#F7F7F5] dark:bg-[#262625] border border-[#E9E9E7] dark:border-[#333332] flex items-start gap-3">
        <Palette className="w-4 h-4 mt-0.5 text-[#2383E2] dark:text-[#6EB5FF] shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm">
            {aktif
              ? `Koleksiyon teması: ${String(aktif.no).padStart(2, '0')} · ${aktif.ad}`
              : 'Koleksiyon teması: yok (klasik görünüm)'}
          </div>
          <p className="text-[#787774] leading-relaxed mt-0.5">
            {aktif
              ? aktif.aciklama + ' Yukarıdaki mod düğmelerinden birine basarsanız klasik görünüme dönülür.'
              : '30 tasarım arasından birini seçin; seçim yukarıdaki açık/koyu/otomatik modun yerine geçer.'}
          </p>
        </div>
        <div className="shrink-0 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={rastgele}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[#E9E9E7] dark:border-[#3D3D3B] bg-white dark:bg-[#191919] text-[#37352F] dark:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]"
            title="Rastgele bir tema dene"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Şansıma</span>
          </button>
          {aktif && (
            <button
              type="button"
              onClick={klasigeDon}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[#787774] hover:text-[#37352F] dark:hover:text-[#EDEDEC] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Klasiğe dön</span>
            </button>
          )}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#787774]">
            Tema koleksiyonu · {liste.length}
          </div>
          <div className="flex items-center gap-1" role="tablist" aria-label="Tema filtresi">
            {FILTRELER.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filtre === f.id}
                onClick={() => setFiltre(f.id)}
                className={`px-2 py-0.5 rounded-[5px] text-[11px] transition-colors ${
                  filtre === f.id
                    ? 'bg-[#37352F] text-white dark:bg-[#EDEDEC] dark:text-[#191919]'
                    : 'text-[#787774] hover:bg-[#EFEFED] dark:hover:bg-[#2C2C2B]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {liste.map((t) => (
            <ThemeCard key={t.id} theme={t} selected={aktif?.id === t.id} onSelect={() => sec(t)} />
          ))}
        </div>
      </div>
    </div>
  );
};
