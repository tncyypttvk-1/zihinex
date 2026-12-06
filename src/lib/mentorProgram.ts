/**
 * Mentor haftalık programı: 30 Kasım 2026 → 2 Mayıs 2027 (22 hafta).
 * Her faz bir portföy projesiyle biter; her hafta somut görevler ve
 * (varsa) o haftanın proje teslimi içerir. Saf veri + saf yardımcılar:
 * istemci, sunucu ve `mentor.test.ts` birlikte kullanır.
 */

export interface MentorWeekPlan {
  hafta: number;
  baslik: string;
  gorevler: string[];
  /** O haftanın proje adımı/teslimi (portföye giden çıktı). */
  proje?: string;
  /** Sınav, tatil vb. nedeniyle yükü hafif tutulan hafta. */
  hafif?: boolean;
}

export interface MentorProjectInfo {
  ad: string;
  repo: string;
  bitis_hafta: number;
  ozet: string;
}

export const MENTOR_PROGRAM_SURUMU = 2;

export const MENTOR_PROJELER: MentorProjectInfo[] = [
  { ad: 'Proje 1 · micrograd-tr', repo: 'micrograd-tr', bitis_hafta: 4, ozet: 'Sıfırdan autograd motoru + küçük MLP, testli ve Türkçe anlatımlı.' },
  { ad: 'Proje 2 · mini-GPT Türkçe', repo: 'minigpt-tr', bitis_hafta: 9, ozet: 'nanoGPT tarzı karakter seviyesinde Türkçe metin üreten Transformer; paketlenmiş, testli.' },
  { ad: 'Proje 3 · Prometheus v2 (production)', repo: 'prometheus-university', bitis_hafta: 14, ozet: 'RAG + agent asistanı: FastAPI, Docker, vektör DB, eval seti, AWS deploy, CI.' },
  { ad: 'Proje 4 · Zihinex Mentor agent', repo: 'zihinex', bitis_hafta: 18, ozet: 'Mentor’u tool-use agent’a çevir: takvimi okuyup yazan, eval’li, maliyet/latency ölçen.' },
  { ad: 'Proje 5 · Portföy sitesi', repo: 'portfolio', bitis_hafta: 22, ozet: 'TR/EN portföy sitesi, 4 proje vaka çalışması, demo videoları, İngilizce CV.' },
];

export const MENTOR_HAFTALAR: MentorWeekPlan[] = [
  // Faz 1 — Derin öğrenme ve matematik temeli (Hf 1-4) → Proje 1
  { hafta: 1, baslik: 'micrograd: Value sınıfı ve geri yayılım', gorevler: ['Karpathy micrograd videosu 1. yarı, kodu kendin yaz', 'Türev ve zincir kuralı tekrarı (3Blue1Brown)', 'Her gün 20 dk LeetCode easy'], proje: 'micrograd-tr reposunu aç: Value sınıfı + backward()' },
  { hafta: 2, baslik: 'micrograd: nöron, katman, MLP', gorevler: ['Neuron / Layer / MLP sınıfları, eğitim döngüsü', 'Lineer cebir: vektör, matris çarpımı, nokta çarpımı', 'Git akışı: her özellik ayrı branch + PR'], proje: 'micrograd-tr: MLP ile küçük bir sınıflandırma örneği' },
  { hafta: 3, baslik: 'PyTorch temelleri', gorevler: ['Tensor, autograd, nn.Module, optimizer', 'micrograd sonuçlarını PyTorch ile karşılaştır', 'Olasılık: dağılımlar, Bayes, beklenen değer'], proje: 'micrograd-tr: pytest ile gradyan testleri (PyTorch’a karşı)' },
  { hafta: 4, baslik: 'Proje 1 teslim', gorevler: ['Data Engineering Bootcamp’i bitir (23 Aralık)', 'README: ne öğrendin, diyagram, nasıl çalıştırılır', 'LinkedIn’de kısa paylaşım'], proje: 'micrograd-tr v1.0 yayında' },

  // Faz 2 — Transformer ve yazılım mühendisliği (Hf 5-9) → Proje 2
  { hafta: 5, baslik: 'makemore: bigram ve MLP dil modeli', gorevler: ['makemore 1-2. bölüm, Türkçe isim veri setiyle', 'Notebook dışı Python paketi yapısı (src/, pyproject.toml)', 'Turkcell Yarının Teknoloji Liderleri başvuru taslağı'], proje: 'minigpt-tr reposunu aç, veri hazırlama scripti' },
  { hafta: 6, baslik: 'Attention ve Transformer', gorevler: ['“Let’s build GPT” videosu, self-attention’ı kendin yaz', 'Type hints + ruff/black + pytest kurulumu', 'Turkcell başvurusunu tamamla'], proje: 'minigpt-tr: tek blokluk Transformer eğitiliyor' },
  { hafta: 7, baslik: 'Turkcell başvurusu + model büyütme', gorevler: ['Turkcell son başvuru: 15 Ocak — gönder', 'Çok başlı attention, layer norm, residual', 'Kaggle/Colab GPU ile eğitim'], proje: 'minigpt-tr: Türkçe metin üretimi örnekleri' },
  { hafta: 8, baslik: 'Hafif hafta (sınav dönemi)', hafif: true, gorevler: ['Günde 45 dk: Transformer notlarını tekrar et', 'LeetCode easy devam', 'İngilizce kelime + speaking'], proje: 'minigpt-tr: küçük düzeltmeler, testleri yeşil tut' },
  { hafta: 9, baslik: 'Proje 2 teslim', gorevler: ['Tokenizer (BPE) mantığını oku, basit sürüm ekle', 'Eğitim/çıktı grafikleri, README', 'Hugging Face Space ile Gradio demo'], proje: 'minigpt-tr v1.0 + canlı demo' },

  // Faz 3 — Production ve LLMOps (Hf 10-14) → Proje 3
  { hafta: 10, baslik: 'FastAPI ile Prometheus servisi', gorevler: ['FastAPI: endpoint, Pydantic şema, hata yönetimi', 'Prometheus RAG akışını API’ye taşı', 'SQL: JOIN, GROUP BY, window fonksiyonları (günde 1 soru)'], proje: 'Prometheus v2: /ask endpoint çalışıyor' },
  { hafta: 11, baslik: 'Docker ve vektör veritabanı', gorevler: ['Dockerfile + docker-compose (API + vektör DB)', 'Chroma/pgvector’e geçiş, chunking stratejisi', 'Reranking dene'], proje: 'Prometheus v2: docker compose up ile tek komutta ayağa kalkıyor' },
  { hafta: 12, baslik: 'Sistematik eval', gorevler: ['50 soruluk Türkçe eval seti oluştur', 'Doğruluk, halüsinasyon, latency, maliyet ölç', 'Sonuçları tabloya dök'], proje: 'Prometheus v2: eval raporu README’de' },
  { hafta: 13, baslik: 'AWS deploy + CI', gorevler: ['AWS: EC2 veya ECS + S3, IAM rolleri, fatura uyarısı', 'GitHub Actions: test + docker build', 'Loglama ve basit izleme'], proje: 'Prometheus v2: canlı URL' },
  { hafta: 14, baslik: 'Proje 3 teslim', gorevler: ['Mimari diyagram + teknik yazı (TR/EN)', '2 dakikalık demo videosu', 'LinkedIn paylaşımı'], proje: 'Prometheus v2 production' },

  // Faz 4 — Agent ve uçtan uca ürün (Hf 15-18) → Proje 4
  { hafta: 15, baslik: 'Tool use ve agent temelleri', gorevler: ['Fonksiyon çağırma (Gemini/Claude), MCP kavramı', 'Mentor için araçlar: takvimi oku, görev ekle', 'Agent döngüsü ve hata durumları'], proje: 'Zihinex: Mentor takvim araçlarını kullanıyor' },
  { hafta: 16, baslik: 'Agent eval ve güvenlik', gorevler: ['Mentor planları için eval seti (20 senaryo)', 'Prompt injection ve araç yetkileri', 'Maliyet/latency ölçümü'], proje: 'Zihinex: npm run eval:mentor raporu' },
  { hafta: 17, baslik: 'Klasik ML tekrarı', gorevler: ['scikit-learn: pipeline, cross-validation, metrikler', 'Küçük bir Kaggle veri setinde model + EDA', 'ML sistem tasarımı: 2 vaka oku'], proje: 'Zihinex: Mentor için tamamlanma tahmini (basit model) dene' },
  { hafta: 18, baslik: 'Proje 4 teslim', gorevler: ['Zihinex README’ye Mentor agent bölümü', 'Demo videosu', 'Kod temizliği, testler yeşil'], proje: 'Zihinex Mentor agent' },

  // Faz 5 — Portföy, başvuru ve mülakat (Hf 19-22) → Proje 5
  { hafta: 19, baslik: 'Portföy sitesi ve İngilizce CV', gorevler: ['GitHub Pages’te TR/EN portföy sitesi', 'Her proje için 1 sayfalık vaka çalışması', 'İngilizce CV (1 sayfa) + LinkedIn güncelle'], proje: 'Portföy sitesi yayında' },
  { hafta: 20, baslik: 'Başvurular başlıyor', gorevler: ['Haftada en az 10 staj/junior başvurusu', 'Başvuru takibi için Zihinex’e #basvuru etiketi', 'DSA: medium sorulara geç'], proje: 'Portföy: demo videoları siteye gömülü' },
  { hafta: 21, baslik: 'Mülakat hazırlığı', gorevler: ['SQL + Python canlı kodlama pratiği', 'ML/LLM soruları: RAG, eval, fine-tuning ne zaman?', 'Projelerini 2 dakikada İngilizce anlat (kayıt al)'], proje: 'Portföy: “hakkımda” ve iletişim sayfası' },
  { hafta: 22, baslik: 'Deneme mülakatları', gorevler: ['2 deneme mülakatı (arkadaş veya Claude ile)', 'Eksik konuları kapat', 'Başvurulara devam, geri dönüşleri not et'], proje: 'Portföy v1.0 — Nisan hedefi tamam' },
];

/** Hafta numarasının pazartesi tarihi (YYYY-MM-DD). */
export function weekStartDate(baslangicTarihi: string, hafta: number): string {
  const ms = Date.parse(`${baslangicTarihi}T12:00:00Z`) + (hafta - 1) * 7 * 864e5;
  return new Date(ms).toISOString().slice(0, 10);
}

const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const kisa = (key: string) => {
  const [, m, d] = key.split('-').map(Number);
  return `${d} ${AYLAR[m - 1]}`;
};

/** "7 Ara – 13 Ara" biçiminde hafta aralığı. */
export function weekRangeLabel(baslangicTarihi: string, hafta: number): string {
  const bas = weekStartDate(baslangicTarihi, hafta);
  const bit = new Date(Date.parse(`${bas}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
  return `${kisa(bas)} – ${kisa(bit)}`;
}

/** Tamamlanma anahtarı: "<hafta>:<sıra>"; proje adımı için sıra "p". */
export const taskKey = (hafta: number, idx: number | 'p') => `${hafta}:${idx}`;

export function weekProgress(week: MentorWeekPlan, tamamlanan: Record<string, boolean>): { bitti: number; toplam: number } {
  const keys = week.gorevler.map((_, i) => taskKey(week.hafta, i));
  if (week.proje) keys.push(taskKey(week.hafta, 'p'));
  return { bitti: keys.filter((k) => tamamlanan[k]).length, toplam: keys.length };
}

/** Haftanın henüz yapılmamış maddeleri (önce proje adımı). */
export function openItemsOfWeek(week: MentorWeekPlan, tamamlanan: Record<string, boolean>): string[] {
  const out: string[] = [];
  if (week.proje && !tamamlanan[taskKey(week.hafta, 'p')]) out.push(`Proje: ${week.proje}`);
  week.gorevler.forEach((g, i) => {
    if (!tamamlanan[taskKey(week.hafta, i)]) out.push(g);
  });
  return out;
}
