Zihinex'teki MEVCUT AI programını tamamen KALDIR ve yerine aşağıdaki programı koy. Tek bir program kaynağı olsun.

## 0) Kaldırılacak eski program
- Asistan / Mentor'daki eski yol haritasını (16 haftalık fazlar: "Derin öğrenme ve matematik temeli", "Transformer ve yazılım mühendisliği", "Production ve LLMOps", "Portföy, başvuru ve mülakat" vb., `DEFAULT_MENTOR_STATE.fazlar` ve benzeri sabit listeler) koddan kaldır.
- Daha önce bir "Nisan'a kadar program" / `mentorProgram.ts` eklendiyse onu da kaldır.
- Asistan başlığındaki "Hafta N · <faz>" bilgisi, günlük plan, "Gün Gün Program Oluştur", hayat notuyla plan revizyonu ve çevrimdışı yedek plan dahil HER YER artık yalnızca aşağıdaki `userProgram` verisini kullansın. Revizyon özelliği eski fazları değil `user_program` kaydını güncellesin (önce/sonra farkı gösterip kullanıcı onaylarsa).
- IndexedDB'de eski mentor durumu varsa: hayat notları, son günlük plan ve eklenen görevler korunsun; sadece eski yol haritası alanı artık kullanılmasın. Kullanıcının mevcut görev/takvim kayıtlarına dokunma.
- Asistan, Bugün, Takvim, Harita, Google Takvim ve diğer özellikler çalışmaya devam etsin.

## 1) Program verisi (başlangıç şablonu)
`src/lib/userProgram.ts` dosyasını AŞAĞIDAKİ İÇERİKLE BİREBİR oluştur. Bu sadece ilk açılıştaki varsayılan programdır; kullanıcı her şeyi uygulama içinden değiştirebilir. Programda isimli portföy projesi YOK: her haftada sadece "Proje geliştirme" adlı bir madde (tur: 'proje') var; hangi projede çalışacağını kullanıcı kendisi not eder. Hafta 1'in pazartesisi 2026-11-30; bugünün haftasını Europe/Istanbul saatine göre hesapla (7 Aralık 2026 = Hafta 2).

```ts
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
    haftalar: VARSAYILAN_HAFTALAR.map((w) => ({ ...w, maddeler: w.maddeler.map((m) => ({ ...m })) })),
  };
}

export const yeniId = (onEk: string) => `${onEk}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/** Bugünün hafta numarası (Europe/Istanbul tarih anahtarıyla, YYYY-MM-DD). */
export function programHaftasi(p: UserProgram, tarihKey: string): number {
  const bas = Date.parse(`${p.baslangic_tarihi}T12:00:00+03:00`);
  const bugun = Date.parse(`${tarihKey}T12:00:00+03:00`);
  if (Number.isNaN(bas) || Number.isNaN(bugun)) return 1;
  return Math.max(1, Math.floor((bugun - bas) / (7 * 864e5)) + 1);
}

export function haftaBaslangici(p: UserProgram, hafta: number): string {
  return new Date(Date.parse(`${p.baslangic_tarihi}T12:00:00Z`) + (hafta - 1) * 7 * 864e5).toISOString().slice(0, 10);
}

const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const kisa = (k: string) => {
  const [, m, d] = k.split('-').map(Number);
  return `${d} ${AYLAR[m - 1]}`;
};

export function haftaAraligi(p: UserProgram, hafta: number): string {
  const bas = haftaBaslangici(p, hafta);
  const bit = new Date(Date.parse(`${bas}T12:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
  return `${kisa(bas)} – ${kisa(bit)}`;
}

export function haftaIlerlemesi(w: ProgramWeek): { bitti: number; toplam: number } {
  return { bitti: w.maddeler.filter((m) => m.tamamlandi).length, toplam: w.maddeler.length };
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
  if (!raw || !Array.isArray(raw.haftalar) || typeof raw.baslangic_tarihi !== 'string') return varsayilanProgram();
  return {
    surum: PROGRAM_SURUMU,
    baslangic_tarihi: raw.baslangic_tarihi,
    fazlar: Array.isArray(raw.fazlar) ? raw.fazlar : VARSAYILAN_FAZLAR.map((f) => ({ ...f })),
    haftalar: yenidenNumarala(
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
              tur: m.tur === 'proje' ? 'proje' : 'calisma',
              not: typeof m.not === 'string' ? m.not : undefined,
              tamamlandi: !!m.tamamlandi,
            })),
        }))
    ),
  };
}
```

Kullanıcının programı IndexedDB'nin `meta` deposunda `user_program` anahtarıyla saklansın. İlk açılışta kayıt yoksa `varsayilanProgram()` kaydedilsin; okurken `programiDogrula()` kullanılsın. Şema sürümünü değiştirme. JSON yedekleme/geri yükleme bu kaydı da içersin.

## 2) Asistan sekmesi: "Programım" kartı
Görünüm modu:
- Bu haftanın başlığı, tarih aralığı (haftaAraligi), ilerleme çubuğu (haftaIlerlemesi), "hafif" rozeti, önceki/sonraki hafta okları, "Bu haftaya dön".
- Maddeler işaretlenebilir liste. `tur: 'proje'` olanlar "Proje geliştirme" rozetiyle görünsün; notu varsa (ör. "Prometheus deploy") altında küçük gri yazıyla.
- Her yapılmamış maddenin yanında "Bugün'e ekle" (aşağıdaki 3. madde).

Düzenleme modu ("Düzenle" düğmesi, kalem simgesi) — kullanıcı programı TAMAMEN değiştirebilsin:
- Hafta başlığını değiştir, hafif haftayı aç/kapat.
- Madde ekle, metnini değiştir, sil, yukarı/aşağı taşı (sürükle-bırak veya oklar), türünü "Çalışma" / "Proje geliştirme" arasında değiştir, maddeye not yaz.
- Hafta ekle (sona veya araya), hafta sil, haftaları taşı; sonra `yenidenNumarala` çağır.
- Programın başlangıç tarihini değiştir (tarih seçici, pazartesiye yuvarla).
- Fazları düzenle: başlık ve hafta aralığı.
- "Varsayılana sıfırla" (önce uygulama içi onay penceresi; tarayıcı confirm() kullanma).
- Değişiklikler anında IndexedDB'ye kaydedilsin; son değişiklik için "Geri al" sunulsun (mevcut UndoAction sistemini kullan).
- Madde id'leri kalıcı; düzenleme/sıralama tamamlanma durumunu bozmasın.

Asistan'ın Gemini ile yaptığı "Gün Gün Program Oluştur" ve günlük planlama, bu haftanın yapılmamış maddelerini (acikMaddeler) bağlam olarak göndersin. Ayrıca Asistan'a "Programımı güncelle" gibi doğal dil isteği yazılırsa (ör. "8. haftayı sınav haftası yap", "her haftaya SQL ekle") Gemini önerilen yeni programı JSON olarak döndürsün, kullanıcıya önce/sonra farkı gösterilsin ve ONAYLARSA kaydedilsin. Gemini yoksa bu özellik "şu an kullanılamıyor" desin, elle düzenleme çalışmaya devam etsin.

## 3) Bugün'e ekleme ve Bugün ekranı
- "Bugün'e ekle": takvimdeki dolu saatlerle çakışmayan ilk boş saate (dolu kayıtların ±10 dk çevresi hariç, 08:00-23:00 arası) görev oluşturur. Çalışma maddesi 60 dk, proje geliştirme 90 dk. Sığmazsa saatsiz (tüm gün) bugün görevi olsun. Aynı madde aynı gün iki kez eklenmesin ("Eklendi" göster).
- Etiketler: çalışma maddesi → `ai-eng/calisma`, proje geliştirme → `ai-eng/proje`. Kaydın notuna "Hafta N: <hafta başlığı>" ve maddenin notu yazılsın.
- Bu görevler Bugün listesinde TAM başlık ve açıklamalarıyla normal görev gibi görünsün. Bugün'de tamamlanınca programdaki madde de işaretlensin (ve tersi).
- Bugün ekranının üstünde küçük "Bu hafta: <başlık> · x/y" satırı; tıklayınca Asistan'daki Programım kartına gitsin.

## 4) Takvim: detay yok
- Takvim görünümünde (Gün / Hafta / Ay ızgarası, olay kutuları, hover/tooltip dahil):
  - `ai-eng/proje` etiketli kayıtlar sadece **"Proje geliştirme"** yazsın.
  - Diğer `ai-eng` veya `mentor` ile başlayan etiketli kayıtlar sadece **"AI Eng."** yazsın.
  - Açıklama, not, alt satır, etiket, konum görünmesin. "AI Eng." için tek bir renk (ör. mor), "Proje geliştirme" için başka tek bir renk (ör. turuncu).
- Bu sadece GÖRÜNTÜDE maskeleme: kaydın gerçek başlığı ve notu veritabanında değişmesin. Takvimde kutuya tıklayınca açılan detay paneli tam bilgiyi gösterebilir.
- Aynı kural .ics dışa aktarımında ve Google Takvim'e gönderilen olaylarda da geçerli: başlık "AI Eng." veya "Proje geliştirme", açıklama boş.
- Maskelemeyi tek bir yardımcıda yap: `calendarDisplayTitle(pin)`; Takvim, .ics ve Google Takvim kodu bunu kullansın.

## 5) Yetkinlik haritası (Programım'ın ikinci sekmesi)
`src/lib/yetkinlikler.ts` dosyasını aşağıdaki içerikle BİREBİR oluştur. Programım kartına "Program" ve "Yetkinlik haritası" sekmeleri ekle.
- Yetkinlik haritası: 11 alan, her alanda konular. Her konunun durumu: başlanmadı → öğreniyorum → tamam (yuvarlağa dokununca sırayla değişir). "Temel" konular sarı rozetle işaretli. Her konuya not yazılabilsin; kullanıcı her alana kendi konusunu ekleyip silebilsin.
- Üstte genel ilerleme yüzdesi (tamam = 1, öğreniyorum = 0,5), her alanın kendi ilerleme çubuğu, arama kutusu ve filtreler (Hepsi / Başlanmadı / Öğreniyorum / Tamam / Sadece temel).
- Durumlar ve notlar IndexedDB `meta` deposunda `yetkinlik_durumu` anahtarıyla saklansın ({ durumlar: Record<konuId, 0|1|2>, notlar: Record<konuId, string>, ozel: Record<alanId, {id, t}[]> }; konuId = "<alanId>.<konuId>"). JSON yedeğe dahil olsun.
- Program maddesini düzenlerken isteğe bağlı olarak bir yetkinlik konusuna bağlanabilsin; bağlı madde tamamlanınca o konu "öğreniyorum" değilse "öğreniyorum"a geçsin (otomatik "tamam" yapma).

```ts
export interface YetkinlikAlani {
  id: string;
  t: string; // alan adı
  w: string; // neden önemli
  i: [string, string, 0 | 1, string][]; // [id, konu, temel mi (1), açıklama]
}

export const YETKINLIKLER: YetkinlikAlani[] = [
 {id:'code',t:'Programlama temelleri',w:'Her şeyin üstüne kurulduğu zemin.',i:[
  ['py','Python',1,'Değişkenler, döngüler, fonksiyonlar, OOP, list/dict comprehension'],
  ['pyadv','İleri Python',0,'Decorator, generator, async/await, type hints, sanal ortam (venv, pip)'],
  ['dsa','Veri yapıları ve algoritmalar',1,'Liste, sözlük, ağaç, graf; Big-O; arama ve sıralama'],
  ['git','Git & GitHub',1,'commit, branch, merge, pull request, README yazmak'],
  ['linux','Linux & terminal',1,'bash komutları, dosya sistemi, ssh, izinler'],
  ['sql','SQL',1,'SELECT, JOIN, GROUP BY, alt sorgu, window fonksiyonları'],
  ['r','R',0,'İstatistiksel analiz, tidyverse, ggplot2'],
  ['test','Temiz kod & test',0,'pytest, hata yakalama, logging, kod okunabilirliği']]},
 {id:'math',t:'Matematik & istatistik',w:'Modellerin neden çalıştığını anlamak için.',i:[
  ['la','Lineer cebir',1,'Vektör, matris çarpımı, özdeğer, nokta çarpımı (embedding’lerin temeli)'],
  ['calc','Kalkülüs',1,'Türev, kısmi türev, zincir kuralı, gradyan'],
  ['prob','Olasılık',1,'Koşullu olasılık, Bayes, dağılımlar'],
  ['stat','İstatistik',1,'Ortalama/varyans, hipotez testi, güven aralığı, korelasyon'],
  ['opt','Optimizasyon',0,'Gradient descent, öğrenme oranı, kayıp fonksiyonları']]},
 {id:'ds',t:'Veri bilimi araçları',w:'Veriyi okuma, temizleme ve görselleştirme.',i:[
  ['np','NumPy',1,'Diziler, vektörel işlemler, broadcasting'],
  ['pd','Pandas',1,'DataFrame, filtreleme, groupby, merge, eksik veri'],
  ['viz','Matplotlib / Seaborn',1,'Grafik çizme, veri keşfi'],
  ['jup','Jupyter Notebook / Colab',1,'Deney ortamı'],
  ['eda','Keşifsel veri analizi (EDA)',1,'Veriyi anlamak, aykırı değerler, dağılımlar']]},
 {id:'ml',t:'Makine öğrenmesi',w:'Klasik modeller ve değerlendirme.',i:[
  ['skl','scikit-learn',1,'fit/predict, pipeline, train/test ayırma'],
  ['sup','Denetimli öğrenme',1,'Lineer/lojistik regresyon, karar ağacı, KNN, SVM'],
  ['unsup','Denetimsiz öğrenme',0,'K-means, PCA, kümeleme'],
  ['eval','Model değerlendirme',1,'Accuracy, precision/recall, F1, ROC-AUC, cross-validation'],
  ['fe','Feature engineering',1,'Ölçekleme, encoding, özellik seçimi'],
  ['ovf','Overfitting & regularization',1,'Bias-variance, L1/L2'],
  ['ens','Ensemble modeller',0,'Random Forest, XGBoost, LightGBM']]},
 {id:'dl',t:'Derin öğrenme',w:'Sinir ağları ve modern mimariler.',i:[
  ['nn','Sinir ağı temelleri',1,'Nöron, aktivasyon, backpropagation'],
  ['torch','PyTorch',1,'Tensor, model yazma, eğitim döngüsü'],
  ['cnn','CNN (görüntü)',0,'Konvolüsyon, görüntü sınıflandırma'],
  ['tr','Transformer mimarisi',1,'Attention, encoder/decoder, tokenizasyon'],
  ['tl','Transfer learning',0,'Hazır modeli kendi verine uyarlama'],
  ['gpu','GPU ile eğitim',0,'CUDA mantığı, Colab/Kaggle GPU']]},
 {id:'llm',t:'LLM & üretken AI',w:'Bugün AI Engineer ilanlarının merkezinde.',i:[
  ['prompt','Prompt engineering',1,'Sistem promptu, few-shot, yapılandırılmış çıktı (JSON)'],
  ['api','LLM API kullanımı',1,'Claude / OpenAI / Gemini API, token, maliyet, streaming'],
  ['emb','Embeddings & vektör veritabanı',1,'Benzerlik araması, FAISS, Chroma, pgvector'],
  ['rag','RAG',1,'Doküman bölme (chunking), retrieval, yeniden sıralama'],
  ['agent','Agent’lar & tool use',1,'Fonksiyon çağırma, MCP, çok adımlı görevler'],
  ['fw','LangChain / LlamaIndex',0,'Orkestrasyon kütüphaneleri'],
  ['hf','Hugging Face',0,'Transformers kütüphanesi, model hub'],
  ['ft','Fine-tuning',0,'LoRA / QLoRA, veri seti hazırlama'],
  ['evals','LLM değerlendirme (evals)',1,'Çıktı kalitesini ölçme, halüsinasyon kontrolü']]},
 {id:'de',t:'Veri mühendisliği',w:'Modelin beslendiği veri akışını kurmak.',i:[
  ['etl','ETL / ELT süreçleri',1,'Veri çekme, dönüştürme, yükleme'],
  ['model','Veri modelleme',0,'Normalizasyon, star schema'],
  ['wh','Data lake & data warehouse',1,'S3, BigQuery, Snowflake mantığı'],
  ['spark','Apache Spark',0,'Büyük veri işleme, PySpark'],
  ['air','Airflow',0,'İş akışı zamanlama (DAG)'],
  ['kafka','Kafka / streaming',0,'Gerçek zamanlı veri'],
  ['dbt','dbt',0,'SQL ile dönüşüm katmanı'],
  ['dq','Veri kalitesi',0,'Doğrulama, şema kontrolü']]},
 {id:'cloud',t:'Bulut',w:'Modeli ve veriyi gerçek ortamda çalıştırmak.',i:[
  ['aws','AWS temelleri',1,'EC2, S3, IAM, VPC'],
  ['srv','Serverless',0,'Lambda, API Gateway'],
  ['mlc','Bulut ML servisleri',0,'SageMaker, Bedrock, Vertex AI, Azure AI'],
  ['oth','Azure veya GCP',0,'İkinci bir bulutu tanımak'],
  ['cost','Maliyet & güvenlik',1,'Faturalandırma uyarıları, gizli anahtar yönetimi']]},
 {id:'ops',t:'MLOps & DevOps',w:'Modeli canlıya almak ve ayakta tutmak.',i:[
  ['docker','Docker',1,'Image, container, Dockerfile, docker-compose'],
  ['api2','FastAPI ile model servisleme',1,'Modeli REST API olarak sunmak'],
  ['ci','CI/CD',1,'GitHub Actions ile test ve dağıtım'],
  ['mlflow','MLflow / deney takibi',0,'Model versiyonlama, metrik kaydı'],
  ['k8s','Kubernetes',0,'Pod, deployment, ölçekleme'],
  ['iac','Terraform (IaC)',0,'Altyapıyı kodla kurmak'],
  ['mon','İzleme',0,'Loglama, drift tespiti, Prometheus/Grafana']]},
 {id:'sw',t:'Yazılım & sistem tasarımı',w:'AI’ı gerçek bir ürüne dönüştürmek.',i:[
  ['rest','REST API & HTTP',1,'GET/POST, JSON, durum kodları'],
  ['db','Veritabanları',1,'PostgreSQL, MongoDB, Redis'],
  ['fe2','Temel frontend',0,'HTML/CSS/JS veya Streamlit/Gradio ile demo'],
  ['sd','Sistem tasarımı',0,'Ölçeklenebilirlik, önbellek, kuyruk'],
  ['sec','Güvenlik temelleri',0,'Kimlik doğrulama, prompt injection']]},
 {id:'soft',t:'Portföy & yumuşak beceriler',w:'İşe alınmanı sağlayan kısım.',i:[
  ['gh','GitHub portföyü',1,'3–5 uçtan uca proje, iyi README'],
  ['kag','Kaggle',0,'Yarışmalar ve notebook’lar'],
  ['en','Teknik İngilizce',1,'Dokümantasyon okuma, mülakat'],
  ['blog','Teknik yazı / LinkedIn',0,'Öğrendiğini paylaşmak'],
  ['eth','AI etiği & sorumlu AI',0,'Önyargı, gizlilik, KVKK/GDPR'],
  ['int','Mülakat hazırlığı',0,'Kodlama soruları, ML soruları, proje anlatımı']]}
];

export type YetkinlikDurumu = 0 | 1 | 2; // 0 başlanmadı, 1 öğreniyorum, 2 tamam
```

## 6) Test
- Mevcut testler geçmeye devam etsin. Şunları test et: programHaftasi (2026-12-07 → 2, 2027-04-26 → 22), haftaIlerlemesi/acikMaddeler, yenidenNumarala, programiDogrula (bozuk veri → varsayılan; düzenlenmiş veri korunur), calendarDisplayTitle (ai-eng/proje → "Proje geliştirme", ai-eng/calisma ve mentor/* → "AI Eng.", diğerleri gerçek başlık).
- Eski 16 haftalık fazların koddan kalktığını kontrol et ("Portföy, başvuru ve mülakat" gibi eski başlıklar hiçbir yerde kalmasın).
- Yetkinlik ilerleme hesabını test et.
- Bitince değişiklikleri kısaca özetle.
