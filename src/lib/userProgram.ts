import { PinItem } from '../types/zihinex';
import { extractTimeHHmmInIstanbul, toIstanbulDateKey } from './recurrence';
import { WorkoutProgram, workoutBusySlotsForDate } from './workoutProgram';

/**
 * Varsayılan AI Engineer programı: 30 Kasım 2026 → 2 Mayıs 2027 (22 hafta).
 * Bu sadece BAŞLANGIÇ şablonudur: kullanıcı programı uygulama içinden
 * tamamen düzenler; düzenlenmiş kopya IndexedDB'de saklanır.
 */

export type ProgramItemType = 'calisma' | 'proje';

export interface ProgramItem {
  id: string; // kalıcı kimlik: düzenleme/sıralama sonrası tamamlanma durumu kaybolmaz
  metin: string;
  tur: ProgramItemType; // 'proje' = "Proje geliştirme" zaman bloğu
  not?: string; // ör. hangi projede çalışılacağı
  tamamlandi?: boolean;
  yetkinlik_id?: string; // isteğe bağlı: "<alanId>.<konuId>"
}

export interface ProgramWeek {
  id: string;
  hafta: number; // 1'den başlar; silme/sıralama sonrası yeniden numaralanır
  baslik: string;
  hafif?: boolean;
  maddeler: ProgramItem[];
}

export interface ProgramPhase {
  baslangic_hafta: number;
  bitis_hafta: number;
  baslik: string;
}

export interface UserProgram {
  surum: number;
  baslangic_tarihi: string; // YYYY-MM-DD, 1. haftanın pazartesisi
  fazlar: ProgramPhase[];
  haftalar: ProgramWeek[];
}

export const PROGRAM_SURUMU = 1;

export const VARSAYILAN_FAZLAR: ProgramPhase[] = [
  { baslangic_hafta: 1, bitis_hafta: 4, baslik: 'Derin öğrenme ve matematik temeli' },
  { baslangic_hafta: 5, bitis_hafta: 9, baslik: 'Transformer ve yazılım mühendisliği' },
  { baslangic_hafta: 10, bitis_hafta: 14, baslik: 'Production ve LLMOps' },
  { baslangic_hafta: 15, bitis_hafta: 18, baslik: 'Agent ve uçtan uca ürün' },
  { baslangic_hafta: 19, bitis_hafta: 22, baslik: 'CV, başvuru ve mülakat' },
];

export const VARSAYILAN_HAFTALAR: ProgramWeek[] = [
  { id: 'h1', hafta: 1, baslik: 'micrograd: Value sınıfı ve geri yayılım', maddeler: [
      { id: 'h1-1', metin: 'Karpathy micrograd videosu 1. yarı, kodu kendin yaz', tur: 'calisma' },
      { id: 'h1-2', metin: 'Türev ve zincir kuralı tekrarı (3Blue1Brown)', tur: 'calisma' },
      { id: 'h1-3', metin: 'Her gün 20 dk LeetCode easy', tur: 'calisma' },
      { id: 'h1-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h2', hafta: 2, baslik: 'micrograd: nöron, katman, MLP', maddeler: [
      { id: 'h2-1', metin: 'Neuron / Layer / MLP sınıfları, eğitim döngüsü', tur: 'calisma' },
      { id: 'h2-2', metin: 'Lineer cebir: vektör, matris çarpımı, nokta çarpımı', tur: 'calisma' },
      { id: 'h2-3', metin: 'Git akışı: her özellik ayrı branch + PR', tur: 'calisma' },
      { id: 'h2-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h3', hafta: 3, baslik: 'PyTorch temelleri', maddeler: [
      { id: 'h3-1', metin: 'Tensor, autograd, nn.Module, optimizer', tur: 'calisma' },
      { id: 'h3-2', metin: 'micrograd sonuçlarını PyTorch ile karşılaştır', tur: 'calisma' },
      { id: 'h3-3', metin: 'Olasılık: dağılımlar, Bayes, beklenen değer', tur: 'calisma' },
      { id: 'h3-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h4', hafta: 4, baslik: 'Faz 1 tekrarı', maddeler: [
      { id: 'h4-1', metin: 'Data Engineering Bootcamp’i bitir (23 Aralık)', tur: 'calisma' },
      { id: 'h4-2', metin: 'Haftanın notlarını özetle, eksikleri kapat', tur: 'calisma' },
      { id: 'h4-3', metin: 'pytest ile test yazma pratiği', tur: 'calisma' },
      { id: 'h4-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h5', hafta: 5, baslik: 'makemore: bigram ve MLP dil modeli', maddeler: [
      { id: 'h5-1', metin: 'makemore 1-2. bölüm, Türkçe isim veri setiyle', tur: 'calisma' },
      { id: 'h5-2', metin: 'Notebook dışı Python paketi yapısı (src/, pyproject.toml)', tur: 'calisma' },
      { id: 'h5-3', metin: 'Turkcell Yarının Teknoloji Liderleri başvuru taslağı', tur: 'calisma' },
      { id: 'h5-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h6', hafta: 6, baslik: 'Attention ve Transformer', maddeler: [
      { id: 'h6-1', metin: '“Let’s build GPT” videosu, self-attention’ı kendin yaz', tur: 'calisma' },
      { id: 'h6-2', metin: 'Type hints + ruff/black + pytest kurulumu', tur: 'calisma' },
      { id: 'h6-3', metin: 'Turkcell başvurusunu tamamla', tur: 'calisma' },
      { id: 'h6-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h7', hafta: 7, baslik: 'Transformer’ı büyütmek', maddeler: [
      { id: 'h7-1', metin: 'Turkcell son başvuru: 15 Ocak', tur: 'calisma' },
      { id: 'h7-2', metin: 'Çok başlı attention, layer norm, residual', tur: 'calisma' },
      { id: 'h7-3', metin: 'Kaggle/Colab GPU ile eğitim', tur: 'calisma' },
      { id: 'h7-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h8', hafta: 8, baslik: 'Hafif hafta (sınav dönemi)', hafif: true, maddeler: [
      { id: 'h8-1', metin: 'Günde 45 dk: Transformer notlarını tekrar et', tur: 'calisma' },
      { id: 'h8-2', metin: 'LeetCode easy devam', tur: 'calisma' },
      { id: 'h8-3', metin: 'İngilizce kelime + speaking', tur: 'calisma' },
      { id: 'h8-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h9', hafta: 9, baslik: 'Tokenizer ve demo', maddeler: [
      { id: 'h9-1', metin: 'Tokenizer (BPE) mantığını oku, basit sürüm yaz', tur: 'calisma' },
      { id: 'h9-2', metin: 'Eğitim/çıktı grafikleri', tur: 'calisma' },
      { id: 'h9-3', metin: 'Hugging Face Space ile Gradio demo dene', tur: 'calisma' },
      { id: 'h9-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h10', hafta: 10, baslik: 'FastAPI', maddeler: [
      { id: 'h10-1', metin: 'FastAPI: endpoint, Pydantic şema, hata yönetimi', tur: 'calisma' },
      { id: 'h10-2', metin: 'Bir RAG akışını API’ye taşı', tur: 'calisma' },
      { id: 'h10-3', metin: 'SQL: JOIN, GROUP BY, window fonksiyonları (günde 1 soru)', tur: 'calisma' },
      { id: 'h10-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h11', hafta: 11, baslik: 'Docker ve vektör veritabanı', maddeler: [
      { id: 'h11-1', metin: 'Dockerfile + docker-compose', tur: 'calisma' },
      { id: 'h11-2', metin: 'Chroma/pgvector, chunking stratejisi', tur: 'calisma' },
      { id: 'h11-3', metin: 'Reranking dene', tur: 'calisma' },
      { id: 'h11-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h12', hafta: 12, baslik: 'Sistematik eval', maddeler: [
      { id: 'h12-1', metin: '50 soruluk Türkçe eval seti oluştur', tur: 'calisma' },
      { id: 'h12-2', metin: 'Doğruluk, halüsinasyon, latency, maliyet ölç', tur: 'calisma' },
      { id: 'h12-3', metin: 'Sonuçları tabloya dök', tur: 'calisma' },
      { id: 'h12-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h13', hafta: 13, baslik: 'AWS deploy + CI', maddeler: [
      { id: 'h13-1', metin: 'AWS: EC2 veya ECS + S3, IAM rolleri, fatura uyarısı', tur: 'calisma' },
      { id: 'h13-2', metin: 'GitHub Actions: test + docker build', tur: 'calisma' },
      { id: 'h13-3', metin: 'Loglama ve basit izleme', tur: 'calisma' },
      { id: 'h13-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h14', hafta: 14, baslik: 'Production tekrarı', maddeler: [
      { id: 'h14-1', metin: 'Mimari diyagram çizmeyi öğren', tur: 'calisma' },
      { id: 'h14-2', metin: 'Teknik yazı (TR/EN) pratiği', tur: 'calisma' },
      { id: 'h14-3', metin: 'Eksik konuları kapat', tur: 'calisma' },
      { id: 'h14-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h15', hafta: 15, baslik: 'Tool use ve agent temelleri', maddeler: [
      { id: 'h15-1', metin: 'Fonksiyon çağırma (Gemini/Claude), MCP kavramı', tur: 'calisma' },
      { id: 'h15-2', metin: 'Agent döngüsü ve hata durumları', tur: 'calisma' },
      { id: 'h15-3', metin: 'Basit bir agent yaz', tur: 'calisma' },
      { id: 'h15-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h16', hafta: 16, baslik: 'Agent eval ve güvenlik', maddeler: [
      { id: 'h16-1', metin: 'Agent için eval seti (20 senaryo)', tur: 'calisma' },
      { id: 'h16-2', metin: 'Prompt injection ve araç yetkileri', tur: 'calisma' },
      { id: 'h16-3', metin: 'Maliyet/latency ölçümü', tur: 'calisma' },
      { id: 'h16-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h17', hafta: 17, baslik: 'Klasik ML tekrarı', maddeler: [
      { id: 'h17-1', metin: 'scikit-learn: pipeline, cross-validation, metrikler', tur: 'calisma' },
      { id: 'h17-2', metin: 'Küçük bir Kaggle veri setinde model + EDA', tur: 'calisma' },
      { id: 'h17-3', metin: 'ML sistem tasarımı: 2 vaka oku', tur: 'calisma' },
      { id: 'h17-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h18', hafta: 18, baslik: 'Agent tekrarı', maddeler: [
      { id: 'h18-1', metin: 'Agent konularını özetle', tur: 'calisma' },
      { id: 'h18-2', metin: 'Kod temizliği ve test pratiği', tur: 'calisma' },
      { id: 'h18-3', metin: 'Eksik konuları kapat', tur: 'calisma' },
      { id: 'h18-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h19', hafta: 19, baslik: 'CV ve LinkedIn', maddeler: [
      { id: 'h19-1', metin: 'İngilizce CV (1 sayfa)', tur: 'calisma' },
      { id: 'h19-2', metin: 'LinkedIn profilini güncelle', tur: 'calisma' },
      { id: 'h19-3', metin: 'GitHub profil README’si', tur: 'calisma' },
      { id: 'h19-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h20', hafta: 20, baslik: 'Başvurular başlıyor', maddeler: [
      { id: 'h20-1', metin: 'Haftada en az 10 staj/junior başvurusu', tur: 'calisma' },
      { id: 'h20-2', metin: 'Başvuruları Zihinex’te #basvuru etiketiyle takip et', tur: 'calisma' },
      { id: 'h20-3', metin: 'DSA: medium sorulara geç', tur: 'calisma' },
      { id: 'h20-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h21', hafta: 21, baslik: 'Mülakat hazırlığı', maddeler: [
      { id: 'h21-1', metin: 'SQL + Python canlı kodlama pratiği', tur: 'calisma' },
      { id: 'h21-2', metin: 'ML/LLM soruları: RAG, eval, fine-tuning ne zaman?', tur: 'calisma' },
      { id: 'h21-3', metin: 'Kendini 2 dakikada İngilizce anlat (kayıt al)', tur: 'calisma' },
      { id: 'h21-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
  { id: 'h22', hafta: 22, baslik: 'Deneme mülakatları', maddeler: [
      { id: 'h22-1', metin: '2 deneme mülakatı', tur: 'calisma' },
      { id: 'h22-2', metin: 'Eksik konuları kapat', tur: 'calisma' },
      { id: 'h22-3', metin: 'Başvurulara devam, geri dönüşleri not et', tur: 'calisma' },
      { id: 'h22-p', metin: 'Proje geliştirme', tur: 'proje' },
    ] },
];

export function varsayilanProgram(): UserProgram {
  return {
    surum: PROGRAM_SURUMU,
    baslangic_tarihi: '2026-11-30',
    fazlar: VARSAYILAN_FAZLAR.map((f) => ({ ...f })),
    haftalar: VARSAYILAN_HAFTALAR.map((w) => ({
      ...w,
      maddeler: w.maddeler.map((m) => ({ ...m })),
    })),
  };
}

export const yeniId = (onEk: string) =>
  `${onEk}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Bugünün hafta numarası (Europe/Istanbul tarih anahtarıyla, YYYY-MM-DD). */
export function programHaftasi(p: UserProgram, tarihKey: string): number {
  const bas = Date.parse(`${p.baslangic_tarihi}T12:00:00+03:00`);
  const bugun = Date.parse(`${tarihKey}T12:00:00+03:00`);
  if (Number.isNaN(bas) || Number.isNaN(bugun)) return 1;
  return Math.max(1, Math.floor((bugun - bas) / (7 * 864e5)) + 1);
}

export function haftaBaslangici(p: UserProgram, hafta: number): string {
  return new Date(
    Date.parse(`${p.baslangic_tarihi}T12:00:00Z`) + (hafta - 1) * 7 * 864e5
  )
    .toISOString()
    .slice(0, 10);
}

const AYLAR = [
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
const kisa = (k: string) => {
  const [, m, d] = k.split('-').map(Number);
  return `${d} ${AYLAR[m - 1]}`;
};

export function haftaAraligi(p: UserProgram, hafta: number): string {
  const bas = haftaBaslangici(p, hafta);
  const bit = new Date(Date.parse(`${bas}T12:00:00Z`) + 6 * 864e5)
    .toISOString()
    .slice(0, 10);
  return `${kisa(bas)} – ${kisa(bit)}`;
}

export function haftaIlerlemesi(w: ProgramWeek): {
  bitti: number;
  toplam: number;
} {
  return {
    bitti: w.maddeler.filter((m) => m.tamamlandi).length,
    toplam: w.maddeler.length,
  };
}

export function acikMaddeler(w: ProgramWeek): ProgramItem[] {
  return w.maddeler.filter((m) => !m.tamamlandi);
}

/** Silme/sıralama sonrası hafta numaralarını 1..n yapar. */
export function yenidenNumarala(haftalar: ProgramWeek[]): ProgramWeek[] {
  return haftalar.map((w, i) => ({ ...w, hafta: i + 1 }));
}

/** IndexedDB'den gelen kaydı doğrular; bozuk/eksikse varsayılan programı döndürür. */
export function programiDogrula(raw: any): UserProgram {
  if (!raw || !Array.isArray(raw.haftalar) || typeof raw.baslangic_tarihi !== 'string') {
    return varsayilanProgram();
  }
  const haftalar = yenidenNumarala(
    raw.haftalar
      .filter((w: any) => w && typeof w.baslik === 'string' && Array.isArray(w.maddeler))
      .map((w: any) => ({
        id: String(w.id || yeniId('h')),
        hafta: Number(w.hafta) || 1,
        baslik: w.baslik,
        hafif: !!w.hafif,
        maddeler: w.maddeler
          .filter((m: any) => m && typeof m.metin === 'string')
          .map((m: any) => ({
            id: String(m.id || yeniId('m')),
            metin: m.metin,
            tur: (m.tur === 'proje' ? 'proje' : 'calisma') as ProgramItemType,
            not: typeof m.not === 'string' && m.not.trim() ? m.not : undefined,
            tamamlandi: !!m.tamamlandi,
            yetkinlik_id:
              typeof m.yetkinlik_id === 'string' && m.yetkinlik_id.trim()
                ? m.yetkinlik_id.trim()
                : undefined,
          })),
      }))
  );
  if (haftalar.length === 0) return varsayilanProgram();

  const fazlar: ProgramPhase[] = Array.isArray(raw.fazlar)
    ? raw.fazlar
        .filter((f: any) => f && typeof f.baslik === 'string')
        .map((f: any) => ({
          baslangic_hafta: Math.max(1, Number(f.baslangic_hafta) || 1),
          bitis_hafta: Math.max(
            Math.max(1, Number(f.baslangic_hafta) || 1),
            Number(f.bitis_hafta) || 1
          ),
          baslik: f.baslik,
        }))
    : VARSAYILAN_FAZLAR.map((f) => ({ ...f }));

  return {
    surum: PROGRAM_SURUMU,
    baslangic_tarihi: raw.baslangic_tarihi,
    fazlar: fazlar.length > 0 ? fazlar : VARSAYILAN_FAZLAR.map((f) => ({ ...f })),
    haftalar,
  };
}

/* ── Uygulama Entegrasyon Yardımcıları ── */

export function aktifFazBul(p: UserProgram, hafta: number): ProgramPhase | null {
  return (
    p.fazlar.find(
      (f) => hafta >= f.baslangic_hafta && hafta <= f.bitis_hafta
    ) || null
  );
}

export function aktifHaftaBul(p: UserProgram, tarihKey: string): ProgramWeek | null {
  const basMs = Date.parse(`${p.baslangic_tarihi}T12:00:00+03:00`);
  const bugunMs = Date.parse(`${tarihKey}T12:00:00+03:00`);
  if (Number.isNaN(basMs) || Number.isNaN(bugunMs) || bugunMs < basMs) {
    return null;
  }
  const haftaNo = programHaftasi(p, tarihKey);
  return p.haftalar.find((h) => h.hafta === haftaNo) || null;
}

/** Verilen tarihi o haftanın Pazartesi gününe yuvarlar (YYYY-MM-DD). */
export function pazartesiyeYuvarla(dateKey: string): string {
  const ms = Date.parse(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(ms)) return '2026-11-30';
  const d = new Date(ms);
  const dow = d.getUTCDay(); // 0=Paz, 1=Pzt..6=Cmt
  const diff = dow === 0 ? -6 : 1 - dow;
  return new Date(ms + diff * 864e5).toISOString().slice(0, 10);
}

const toMinLocal = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const minToHHmmLocal = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(
    2,
    '0'
  )}`;

export function maddeSuresiDk(item: Pick<ProgramItem, 'tur'>): number {
  return item.tur === 'proje' ? 90 : 60;
}

/**
 * Takvimdeki dolu saatlerle (±10 dk tampon dahil) çakışmayan ilk boş saati bulur (08:00–23:00).
 * Çalışma = 60 dk, Proje geliştirme = 90 dk. Sığmazsa `null` döner (saatsiz tüm gün görevi).
 */
export function findFirstFreeSlotForProgramItem(
  allPins: PinItem[],
  workoutProgram: WorkoutProgram | null | undefined,
  dateKey: string,
  durationMin: number,
  nowMs: number
): string | null {
  const busy: Array<{ bas: number; bit: number }> = [];

  for (const pin of allPins) {
    if (pin.zaman.tum_gun || !pin.zaman.baslangic) continue;
    if (pin.durum === 'tamamlandi' || pin.durum === 'arsiv') continue;
    if (toIstanbulDateKey(pin.zaman.baslangic) !== dateKey) continue;
    const bas = toMinLocal(extractTimeHHmmInIstanbul(pin.zaman.baslangic));
    let bit = bas + 60;
    if (pin.zaman.bitis && toIstanbulDateKey(pin.zaman.bitis) === dateKey) {
      bit = Math.max(
        bas + 15,
        toMinLocal(extractTimeHHmmInIstanbul(pin.zaman.bitis))
      );
    }
    busy.push({ bas, bit });
  }

  if (workoutProgram) {
    for (const ws of workoutBusySlotsForDate(workoutProgram, dateKey)) {
      busy.push({ bas: ws.bas, bit: ws.bit });
    }
  }

  const todayKey = toIstanbulDateKey(nowMs);
  const nowMinutes =
    dateKey === todayKey
      ? toMinLocal(extractTimeHHmmInIstanbul(new Date(nowMs).toISOString()))
      : 8 * 60;
  let cursor = Math.max(8 * 60, nowMinutes + 10);
  cursor = Math.ceil(cursor / 15) * 15;

  const blocked = busy.map((b) => ({ bas: b.bas - 10, bit: b.bit + 10 }));
  const dur = Math.max(15, Math.min(240, durationMin));
  let start = cursor;

  for (let guard = 0; guard < 80; guard++) {
    const clash = blocked.find((b) => start < b.bit && start + dur > b.bas);
    if (!clash) break;
    start = Math.ceil(clash.bit / 15) * 15;
  }

  if (start + dur > 23 * 60) return null;
  return minToHHmmLocal(start);
}

/** Program maddesini Bugün'e eklenecek Zihinex PinItem kaydına dönüştürür. */
export function programItemToPin(
  item: ProgramItem,
  week: ProgramWeek,
  dateKey: string,
  saat: string | null
): PinItem {
  const nowIso = new Date().toISOString();
  const dur = maddeSuresiDk(item);
  const isProject = item.tur === 'proje';
  const tag = isProject ? 'ai-eng/proje' : 'ai-eng/calisma';

  const startIso = saat
    ? `${dateKey}T${saat}:00+03:00`
    : `${dateKey}T00:00:00+03:00`;

  let endIso: string;
  if (saat) {
    const endMin = toMinLocal(saat) + dur;
    const eh = String(Math.min(23, Math.floor(endMin / 60))).padStart(2, '0');
    const em = String(endMin % 60).padStart(2, '0');
    endIso = `${dateKey}T${eh}:${em}:00+03:00`;
  } else {
    const nextDay = new Date(Date.parse(`${dateKey}T12:00:00+03:00`) + 864e5);
    endIso = `${toIstanbulDateKey(nextDay.getTime())}T00:00:00+03:00`;
  }

  const noteLines = [`Hafta ${week.hafta}: ${week.baslik}`];
  if (item.not && item.not.trim()) {
    noteLines.push(item.not.trim());
  }
  const not = noteLines.join('\n');

  return {
    id: `aieng-${item.id}-${dateKey}-${Math.random().toString(36).slice(2, 6)}`,
    tip: 'gorev',
    typeSource: 'user',
    color: isProject ? 'turuncu' : 'mor',
    colorSource: 'auto',
    emoji: isProject ? '🛠️' : '🎯',
    baslik: item.metin,
    durum: 'aktif',
    olusturma: nowIso,
    guncelleme: nowIso,
    tamamlanma: null,
    zaman: {
      baslangic: startIso,
      bitis: endIso,
      tum_gun: !saat,
    },
    konum: { tur: 'yok', metin: '' },
    kisiler: [],
    etiketler: [tag],
    oncelik: isProject ? 'P1' : 'P2',
    prioritySource: 'user',
    not,
    not_bloklari: [{ id: `blk-${Date.now()}`, tip: 'paragraf', icerik: not }],
    geri_sayim: { goster: false, baslangic: null },
    hatirlatma_dk: saat ? 10 : null,
    tekrar: null,
    rrule: null,
    tekrar_istisnalari: {},
    ham_metin: item.metin,
    kaynak: 'palet',
    ai_eng_item_id: item.id,
  };
}

/** Verilen pin'in bugün bu program maddesi için eklenmiş olup olmadığını kontrol eder. */
export function isPinForProgramItemToday(
  pin: PinItem,
  item: ProgramItem,
  todayKey: string
): boolean {
  if (pin.durum === 'arsiv') return false;
  if (!pin.zaman.baslangic || toIstanbulDateKey(pin.zaman.baslangic) !== todayKey) {
    return false;
  }
  if (pin.ai_eng_item_id && pin.ai_eng_item_id === item.id) return true;
  const hasAiTag = (pin.etiketler || []).some((e) => e.startsWith('ai-eng'));
  return hasAiTag && pin.baslik.trim() === item.metin.trim();
}

export interface ProgramDiffItem {
  hafta: number;
  tip: 'eklendi' | 'silindi' | 'degisti';
  once?: string;
  sonra?: string;
}

/** İki UserProgram arasındaki okunabilir fark özetini çıkarır (onay ekranı için). */
export function diffUserPrograms(
  before: UserProgram,
  after: UserProgram
): ProgramDiffItem[] {
  const diffs: ProgramDiffItem[] = [];
  if (before.baslangic_tarihi !== after.baslangic_tarihi) {
    diffs.push({
      hafta: 0,
      tip: 'degisti',
      once: `Başlangıç: ${before.baslangic_tarihi}`,
      sonra: `Başlangıç: ${after.baslangic_tarihi}`,
    });
  }
  const maxW = Math.max(before.haftalar.length, after.haftalar.length);
  for (let i = 0; i < maxW; i++) {
    const bw = before.haftalar[i];
    const aw = after.haftalar[i];
    if (!bw && aw) {
      diffs.push({
        hafta: aw.hafta,
        tip: 'eklendi',
        sonra: `Hafta ${aw.hafta}: ${aw.baslik} (${aw.maddeler.length} madde)`,
      });
    } else if (bw && !aw) {
      diffs.push({
        hafta: bw.hafta,
        tip: 'silindi',
        once: `Hafta ${bw.hafta}: ${bw.baslik}`,
      });
    } else if (bw && aw) {
      const bSummary = `${bw.baslik}${bw.hafif ? ' [hafif]' : ''} · ${bw.maddeler
        .map((m) => `${m.metin}${m.not ? ` (${m.not})` : ''}`)
        .join(' | ')}`;
      const aSummary = `${aw.baslik}${aw.hafif ? ' [hafif]' : ''} · ${aw.maddeler
        .map((m) => `${m.metin}${m.not ? ` (${m.not})` : ''}`)
        .join(' | ')}`;
      if (bSummary !== aSummary) {
        diffs.push({
          hafta: aw.hafta,
          tip: 'degisti',
          once: `${bw.baslik}: ${bw.maddeler.map((m) => m.metin).join('; ')}`,
          sonra: `${aw.baslik}: ${aw.maddeler.map((m) => m.metin).join('; ')}`,
        });
      }
    }
  }
  return diffs;
}
