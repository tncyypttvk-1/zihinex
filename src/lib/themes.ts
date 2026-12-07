/**
 * Zihinex Tema Kataloğu — 30 tema + 2 klasik (açık / koyu).
 *
 * Nasıl çalışır?
 *  - Bileşenlerdeki sabit Notion renkleri (#FBFBFA, #37352F, #2383E2 …) değiştirilmez.
 *  - Bir katalog teması seçildiğinde <html> etiketine `data-zx-theme` eklenir ve
 *    `--zx-*` CSS değişkenleri yazılır. `src/themes.css` bu sabit renk sınıflarını
 *    değişkenlere yönlendirir. Klasik temalarda hiçbir şey ezilmez.
 *  - Koyu temalarda `.dark` sınıfı da eklenir; böylece durum renkleri
 *    (kırmızı/turuncu/yeşil rozetler) mevcut koyu karşılıklarını kullanır.
 */

export type ThemeMode = 'light' | 'dark';
export type ThemeFont = 'sans' | 'serif-head' | 'mono';

export interface ZihinexTheme {
  id: string;
  no: number; // katalog numarası (0 = klasik)
  ad: string;
  kategori: string;
  aciklama: string;
  mode: ThemeMode;
  /** Katalogdaki renk sistemi: [zemin, yüzey, vurgu, ikincil vurgu, metin] */
  palette: [string, string, string, string, string];
  font?: ThemeFont;
  radius?: number; // px — kart & buton köşeleri
  glass?: boolean; // yarı saydam kartlar + degrade zemin
  brutal?: boolean; // kalın çerçeve + sert gölge
  /** İsteğe bağlı ince ayarlar */
  accentInk?: string; // metin/ikon olarak kullanılan vurgu rengi
  gradient?: string; // cam temalarında zemin degradesi
}

export const KLASIK_ID = 'klasik';

export const THEMES: ZihinexTheme[] = [
  { id: 'frosted-sage', no: 1, ad: 'Frosted Sage', kategori: 'Cam / Doğal', aciklama: 'Buğulu yeşil cam, ince beyaz hatlar, sakin kontrast.', mode: 'light',
    palette: ['#86A79F', '#B3CBC3', '#E2EFE7', '#63A998', '#102F30'], glass: true, radius: 14,
    accentInk: '#1E5A50', gradient: 'linear-gradient(160deg, #3C5D5A 0%, #6F928A 45%, #9BB8AF 100%)' },
  { id: 'glacier-glass', no: 2, ad: 'Glacier Glass', kategori: 'Cam / Buz Mavisi', aciklama: 'Buz kristali dokusu, yarı saydam kartlar, serin mavi ışık.', mode: 'light',
    palette: ['#D9E8EF', '#EBF4F9', '#18659D', '#80AED2', '#163A52'], glass: true, radius: 14 },
  { id: 'aurora-glass', no: 3, ad: 'Aurora Glass', kategori: 'Cam / Kuzey Işığı', aciklama: 'Koyu arayüz, turkuaz ve lavanta ışık geçişleri.', mode: 'dark',
    palette: ['#121D31', '#293647', '#6AE9D8', '#A78BFA', '#F2F7FD'], glass: true, radius: 14 },
  { id: 'rose-quartz', no: 4, ad: 'Rose Quartz', kategori: 'Cam / Pudra', aciklama: 'Pudra ve mürdüm geçişleriyle yumuşak, zarif planlayıcı.', mode: 'light',
    palette: ['#F7DDE0', '#FFF1F4', '#994C80', '#DC91A8', '#452942'], glass: true, radius: 14 },
  { id: 'obsidian', no: 5, ad: 'Obsidian', kategori: 'Premium / Siyah', aciklama: 'Mat siyah, şampanya vurguları, yalın ve lüks çizgiler.', mode: 'dark',
    palette: ['#101115', '#24252A', '#E7C98B', '#8F7859', '#F4F0E5'], font: 'serif-head', radius: 10 },
  { id: 'ivory-minimal', no: 6, ad: 'Ivory Minimal', kategori: 'Minimal / Fildişi', aciklama: 'Sıcak beyaz yüzey, geniş boşluklar, mürekkep tonları.', mode: 'light',
    palette: ['#F4F1E8', '#FFFFFF', '#367653', '#B7C6AF', '#262B27'], font: 'serif-head', radius: 8 },
  { id: 'carbon-blue', no: 7, ad: 'Carbon Blue', kategori: 'Teknolojik / Mavi', aciklama: 'Karbon yüzey, yüksek kontrastlı elektrik mavisi, net modüller.', mode: 'dark',
    palette: ['#0F1A2E', '#192943', '#3B6EF5', '#64A4FE', '#EDF3FF'], radius: 8, accentInk: '#7DB3FF' },
  { id: 'moss-journal', no: 8, ad: 'Moss Journal', kategori: 'Doğal / Günlük', aciklama: 'Kâğıt hissi, zeytin yeşili, sakin tipografi ve defter düzeni.', mode: 'light',
    palette: ['#E9E9DD', '#F8F5EC', '#586F39', '#A4B281', '#2F3B25'], font: 'serif-head', radius: 8 },
  { id: 'lavender-cloud', no: 9, ad: 'Lavender Cloud', kategori: 'Yumuşak / Lavanta', aciklama: 'Pastel mor, yuvarlak kartlar, ağırlıksız gölge hissi.', mode: 'light',
    palette: ['#EEE9FD', '#F9F8FE', '#7756CB', '#BCA8FF', '#332850'], radius: 16 },
  { id: 'solar-flare', no: 10, ad: 'Solar Flare', kategori: 'Dinamik / Amber', aciklama: 'Koyu kömür zeminde enerjik turuncu ve sıcak sarı.', mode: 'dark',
    palette: ['#221A17', '#33241F', '#FFB04B', '#FA6835', '#FEF4EA'], radius: 10 },
  { id: 'paper-ink', no: 11, ad: 'Paper & Ink', kategori: 'Editoryal / Monokrom', aciklama: 'Kitap sayfası gibi; serif başlıklar, siyah-beyaz ayrımlar.', mode: 'light',
    palette: ['#F4F3EF', '#FFFEFA', '#252525', '#B5A999', '#252525'], font: 'serif-head', radius: 4 },
  { id: 'ocean-depth', no: 12, ad: 'Ocean Depth', kategori: 'Premium / Lacivert', aciklama: 'Derin deniz tonları, parlak camgöbeği, geniş kartlar.', mode: 'dark',
    palette: ['#071D2A', '#113140', '#71D6D0', '#2E829A', '#E7F9FB'], radius: 12 },
  { id: 'peach-studio', no: 13, ad: 'Peach Studio', kategori: 'Yumuşak / Şeftali', aciklama: 'Sıcak şeftali, krem ve mercan; hafif ve yaratıcı.', mode: 'light',
    palette: ['#FCE6D8', '#FFF6EF', '#BD614A', '#ED9C7E', '#4F3327'], radius: 14 },
  { id: 'midnight-violet', no: 14, ad: 'Midnight Violet', kategori: 'Koyu / Mor', aciklama: 'Gece moru, zengin eflatun vurgular, odaklı kontrol paneli.', mode: 'dark',
    palette: ['#171226', '#231E34', '#BE95FF', '#7448D9', '#F6EFFF'], radius: 10 },
  { id: 'mint-workspace', no: 15, ad: 'Mint Workspace', kategori: 'Minimal / Mint', aciklama: 'Temiz beyaz kartlar, açık mint ve orman yeşili aksan.', mode: 'light',
    palette: ['#E4F3EC', '#FFFFFF', '#19785A', '#8CD7B9', '#193F34'], radius: 10 },
  { id: 'neo-brutal', no: 16, ad: 'Neo Brutal', kategori: 'Grafik / Geometrik', aciklama: 'Kalın çerçeveler, sert gölgeler, güçlü limon sarısı.', mode: 'light',
    palette: ['#F1EFE0', '#FFFCF3', '#EBDE42', '#F29C81', '#1C1C1C'], brutal: true, radius: 4, accentInk: '#1C1C1C' },
  { id: 'sandstone', no: 17, ad: 'Sandstone', kategori: 'Doğal / Toprak', aciklama: 'Kum beji ve terracotta, sıcak ve takvim odaklı görünüm.', mode: 'light',
    palette: ['#EADED0', '#F7F1E5', '#A75436', '#CB9378', '#48372D'], font: 'serif-head', radius: 10 },
  { id: 'terminal-focus', no: 18, ad: 'Terminal Focus', kategori: 'Teknik / Terminal', aciklama: 'Monospace yazı, keskin köşeler, fosforlu yeşil odak.', mode: 'dark',
    palette: ['#0B1612', '#131F1B', '#83F7A4', '#448D62', '#E1F6E7'], font: 'mono', radius: 3 },
  { id: 'bubble-gum', no: 19, ad: 'Bubble Gum', kategori: 'Pastel / Pop', aciklama: 'Pembe ve mavi oyunlu vurgular, renkli görev etiketleri.', mode: 'light',
    palette: ['#FCEAF6', '#FFF9FD', '#CD4A96', '#847AEA', '#49335A'], glass: true, radius: 16 },
  { id: 'graphite', no: 20, ad: 'Graphite', kategori: 'Minimal / Koyu Gri', aciklama: 'Nötr koyu gri, tamamen sade ve dengeli hiyerarşi.', mode: 'dark',
    palette: ['#26272B', '#35363A', '#D7DCE2', '#9298A4', '#F2F2F2'], radius: 8 },
  { id: 'cyan-pulse', no: 21, ad: 'Cyan Pulse', kategori: 'Teknolojik / Neon', aciklama: 'Cyan ve koyu petrol, keskin çizgiler, yoğun bilgi düzeni.', mode: 'dark',
    palette: ['#061A21', '#102B32', '#36F0E3', '#1BAFBD', '#E6FAF9'], radius: 6 },
  { id: 'bordeaux-atelier', no: 22, ad: 'Bordeaux Atelier', kategori: 'Premium / Bordo', aciklama: 'Şarap kırmızısı, krem tipografi ve altın vurgular.', mode: 'dark',
    palette: ['#371923', '#4B2532', '#E7BC85', '#A95869', '#FEF0E3'], font: 'serif-head', radius: 10 },
  { id: 'nordic-slate', no: 23, ad: 'Nordic Slate', kategori: 'Minimal / İskandinav', aciklama: 'Açık gri-mavi yüzeyler, net ve işlevsel çizgiler.', mode: 'light',
    palette: ['#E5EDF0', '#F7FBFC', '#44768D', '#98B5C5', '#273B46'], radius: 8 },
  { id: 'retro-grid', no: 24, ad: 'Retro Grid', kategori: 'Retro / Oyun', aciklama: 'Kobalt, pudra ve krem tonlarıyla köşeli, ritmik grid.', mode: 'light',
    palette: ['#E1DEF3', '#FAF4E6', '#5548BE', '#F3A17B', '#25245D'], brutal: true, radius: 3 },
  { id: 'forest-night', no: 25, ad: 'Forest Night', kategori: 'Doğal / Koyu Yeşil', aciklama: 'Gece ormanı, adaçayı vurgusu, sakin çalışma köşeleri.', mode: 'dark',
    palette: ['#13241E', '#223C2F', '#A7D896', '#508569', '#ECF7E9'], radius: 12 },
  { id: 'electric-lilac', no: 26, ad: 'Electric Lilac', kategori: 'Grafik / Lila', aciklama: 'Koyu mürekkep, lila ve canlı sarı ile cesur afiş estetiği.', mode: 'dark',
    palette: ['#292540', '#39304D', '#E3C4FF', '#F2EB76', '#FFF5FE'], radius: 6 },
  { id: 'porcelain', no: 27, ad: 'Porcelain', kategori: 'Premium / Seramik', aciklama: 'Bembeyaz porselen, ince kobalt çizgiler, zarif başlıklar.', mode: 'light',
    palette: ['#F0F1F3', '#FFFFFF', '#24559A', '#90B1D0', '#1C395B'], font: 'serif-head', radius: 8 },
  { id: 'amber-journal', no: 28, ad: 'Amber Journal', kategori: 'Sıcak / Kehribar', aciklama: 'Bal rengi, kahverengi ve krem; günlük not defteri yaklaşımı.', mode: 'light',
    palette: ['#F4E2BE', '#FFF2D7', '#AB681A', '#E0A94C', '#503719'], font: 'serif-head', radius: 10 },
  { id: 'prism-glass', no: 29, ad: 'Prism Glass', kategori: 'Cam / Çok Renkli', aciklama: 'Yarı saydam açık kartlar; mavi, pembe ve lila yansımalar.', mode: 'light',
    palette: ['#E7E8FC', '#FAF4FF', '#6255BE', '#E499C4', '#313453'], glass: true, radius: 16 },
  { id: 'zihinex-signature', no: 30, ad: 'Zihinex Signature', kategori: 'Marka / Yeni Nesil', aciklama: 'Mavi kimliği koruyan özgün, rafine ve responsive tasarım.', mode: 'dark',
    palette: ['#13182B', '#232E44', '#8FABFF', '#75E3CA', '#F3F6FF'], glass: true, radius: 14 },
];

export const KLASIK_THEMES: ZihinexTheme[] = [
  { id: 'klasik-acik', no: 0, ad: 'Klasik Açık', kategori: 'Varsayılan', aciklama: 'Notion esintili orijinal Zihinex görünümü.', mode: 'light',
    palette: ['#FBFBFA', '#FFFFFF', '#2383E2', '#E7F3F8', '#37352F'], radius: 6 },
  { id: 'klasik-koyu', no: 0, ad: 'Klasik Koyu', kategori: 'Varsayılan', aciklama: 'Orijinal Zihinex koyu modu.', mode: 'dark',
    palette: ['#191919', '#262625', '#6EB5FF', '#1E3240', '#EDEDEC'], radius: 6 },
];

export function getThemeById(id?: string | null): ZihinexTheme | undefined {
  if (!id) return undefined;
  return THEMES.find((t) => t.id === id);
}

/** Seçili temayı kullanıcıya gösterilecek şekilde çözümler (klasik dahil). */
export function resolveTheme(temaId: string | undefined, tema: 'acik' | 'koyu'): ZihinexTheme {
  // tema = o anki etkin klasik mod ("otomatik" seçiliyse saate göre çözülmüş hâli)
  const t = getThemeById(temaId);
  if (t) return t;
  return tema === 'koyu' ? KLASIK_THEMES[1] : KLASIK_THEMES[0];
}

export function isThemeDark(temaId: string | undefined, tema: 'acik' | 'koyu'): boolean {
  return resolveTheme(temaId, tema).mode === 'dark';
}

/* ------------------------------------------------------------------ */
/* Renk yardımcıları                                                   */
/* ------------------------------------------------------------------ */

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** a ile b'yi karıştırır; t = b'nin oranı (0..1) */
export function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function luminance(hex: string): number {
  const c = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrast(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Vurgu rengini, arka plan üzerinde okunur olana dek metin rengine yaklaştırır. */
function readableInk(accent: string, surface: string, text: string, min = 3.6): string {
  let ink = accent;
  for (let t = 0; t <= 1.0001 && contrast(ink, surface) < min; t += 0.1) {
    ink = mix(accent, text, t);
  }
  return ink;
}

/** Rengi, verilen tüm zeminlerde en az `min` kontrasta ulaşana dek metin rengine yaklaştırır. */
function legible(color: string, text: string, grounds: string[], min: number): string {
  let c = color;
  for (let t = 0.1; t <= 1.0001 && grounds.some((g) => contrast(c, g) < min); t += 0.1) {
    c = mix(color, text, t);
  }
  return c;
}

/* ------------------------------------------------------------------ */
/* Token üretimi & uygulama                                            */
/* ------------------------------------------------------------------ */

export function buildThemeTokens(theme: ZihinexTheme): Record<string, string> {
  const [bg, surface, accent, accent2, text] = theme.palette;
  const dark = theme.mode === 'dark';

  const panel = mix(bg, surface, dark ? 0.45 : 0.5);
  const subtle = mix(bg, surface, dark ? 0.8 : 0.55);
  const hover = mix(surface, text, dark ? 0.08 : 0.06);
  const active = mix(surface, text, dark ? 0.14 : 0.11);
  let border = mix(surface, text, dark ? 0.13 : 0.12);
  let borderStrong = mix(surface, text, dark ? 0.22 : 0.2);
  if (theme.brutal) {
    border = text;
    borderStrong = text;
  }

  const accentInk = theme.accentInk || readableInk(accent, surface, text);
  const onAccent = contrast('#FFFFFF', accent) >= contrast(text, accent) && contrast('#FFFFFF', accent) >= 3
    ? '#FFFFFF'
    : contrast(text, accent) >= contrast(bg, accent) ? text : bg;

  const tokens: Record<string, string> = {
    '--zx-bg': bg,
    '--zx-panel': panel,
    '--zx-subtle': subtle,
    '--zx-card': surface,
    '--zx-hover': hover,
    '--zx-active': active,
    '--zx-border': border,
    '--zx-border-strong': borderStrong,
    '--zx-text': text,
    '--zx-muted': legible(mix(text, bg, dark ? 0.38 : 0.4), text, [bg, surface], 4.5),
    '--zx-faint': legible(mix(text, bg, 0.55), text, [bg, surface], 3),
    '--zx-accent': accent,
    '--zx-accent-hover': mix(accent, dark ? '#FFFFFF' : '#000000', 0.1),
    '--zx-accent-ink': accentInk,
    '--zx-accent-soft': mix(surface, accent, dark ? 0.2 : 0.14),
    '--zx-accent-line': mix(surface, accent, dark ? 0.4 : 0.35),
    '--zx-accent-2': accent2,
    '--zx-on-accent': onAccent,
    '--zx-radius': `${theme.radius ?? 6}px`,
    '--zx-gradient': theme.gradient ||
      `radial-gradient(1100px 620px at 8% -12%, ${rgba(accent2, dark ? 0.28 : 0.45)}, transparent 60%),` +
      `radial-gradient(900px 560px at 105% 110%, ${rgba(accent, dark ? 0.22 : 0.22)}, transparent 60%),` +
      `linear-gradient(160deg, ${bg}, ${mix(bg, accent2, dark ? 0.12 : 0.18)})`,
  };

  if (theme.glass) {
    tokens['--zx-panel'] = rgba(panel, dark ? 0.55 : 0.5);
    tokens['--zx-subtle'] = rgba(subtle, dark ? 0.55 : 0.45);
    tokens['--zx-card'] = rgba(surface, dark ? 0.62 : 0.66);
    tokens['--zx-hover'] = rgba(text, dark ? 0.09 : 0.07);
    tokens['--zx-active'] = rgba(text, dark ? 0.15 : 0.12);
    tokens['--zx-border'] = rgba(dark ? '#FFFFFF' : '#FFFFFF', dark ? 0.1 : 0.55);
    tokens['--zx-border-strong'] = rgba(text, dark ? 0.22 : 0.18);
    // Modal/menü gibi üstte duran katmanlar için opak yedek
    tokens['--zx-panel-solid'] = panel;
  } else {
    tokens['--zx-panel-solid'] = panel;
  }
  return tokens;
}

const TOKEN_KEYS = Object.keys(buildThemeTokens(THEMES[0]));
const CACHE_KEY = 'zihinex_tema_onbellek';

/**
 * Seçili temayı <html> etiketine uygular. Klasik temada tüm ezmeleri kaldırır.
 * Uygulama açılışında yanıp sönmeyi (flash) önlemek için seçimi localStorage'a da yazar.
 */
export function applyZihinexTheme(temaId: string | undefined, tema: 'acik' | 'koyu', root: HTMLElement = document.documentElement): boolean {
  const theme = getThemeById(temaId);
  const dark = theme ? theme.mode === 'dark' : tema === 'koyu';

  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';

  if (!theme) {
    root.removeAttribute('data-zx-theme');
    root.removeAttribute('data-zx-style');
    root.removeAttribute('data-zx-font');
    TOKEN_KEYS.forEach((k) => root.style.removeProperty(k));
  } else {
    root.setAttribute('data-zx-theme', theme.id);
    const styles = [theme.glass ? 'glass' : '', theme.brutal ? 'brutal' : ''].filter(Boolean).join(' ');
    if (styles) root.setAttribute('data-zx-style', styles);
    else root.removeAttribute('data-zx-style');
    root.setAttribute('data-zx-font', theme.font || 'sans');
    const tokens = buildThemeTokens(theme);
    Object.entries(tokens).forEach(([k, v]) => root.style.setProperty(k, v));
  }

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ temaId: temaId || KLASIK_ID, tema }));
  } catch {
    /* gizli sekme vb. */
  }
  return dark;
}

/** main.tsx içinde, React render'ından önce çağrılır (ilk karede doğru tema). */
export function applyCachedTheme(): void {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const { temaId, tema } = JSON.parse(raw);
    applyZihinexTheme(temaId, tema === 'koyu' ? 'koyu' : 'acik');
  } catch {
    /* yok say */
  }
}
