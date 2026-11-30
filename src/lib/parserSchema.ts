import { Schema, Type } from '@google/genai';

/**
 * Gemini model constant used for natural language Turkish command parsing and handwritten notebook scanning.
 * Verified against the official AI Studio @google/genai model catalog.
 */
export const GEMINI_PARSER_MODEL = 'gemini-3.8-flash';

/**
 * Fixed structured output JSON schema for Gemini natural language parsing.
 */
export const PARSER_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    tip: {
      type: Type.STRING,
      description:
        "Kaydın türü: 'gorev' (yapılacak iş, ödev, teslim, hatırlatma), 'toplanti' (biriyle buluşma, görüşme, toplantı, etkinlik, ders, sınav) veya 'mekan' (gidilecek yer, kafe, restoran, kütüphane, mekan notu).",
    },
    baslik: {
      type: Type.STRING,
      description:
        'Tarih, saat, tekrar ifadesi ("her salı" vb.), #etiket ve !öncelik işaretlerinden arındırılmış temiz, kısa ve anlamlı Türkçe başlık.',
    },
    baslangic: {
      type: Type.STRING,
      nullable: true,
      description:
        'Başlangıç tarih ve saati (ISO 8601, Europe/Istanbul +03:00 ofsetli, ör. "2026-10-26T14:30:00+03:00"). Tekrarlayan kayıtlarda ilk tekrarın tarihi ve saati. Tarih belirtilmemişse null.',
    },
    bitis: {
      type: Type.STRING,
      nullable: true,
      description:
        'Bitiş tarih ve saati (ISO 8601, Europe/Istanbul +03:00 ofsetli). Belirtilmemişse null.',
    },
    tum_gun: {
      type: Type.BOOLEAN,
      description:
        'Sadece gün belirtilmiş ancak spesifik saat belirtilmemişse true, saat varsa veya tarih hiç yoksa false.',
    },
    konum_metni: {
      type: Type.STRING,
      description:
        'Cümlede geçen fiziksel mekan veya semt adı (ör. "Beşiktaş Meydanı", "Moda"). Türkçe bulunma/yönelme ekleri (-da, -de, -nda, -ye) çıkarılmış yalın hali. Yoksa boş string "".',
    },
    konum_turu: {
      type: Type.STRING,
      description:
        "Konum türü: 'fiziksel' (gerçek bir yer/adres/mekan varsa), 'cevrimici' (Zoom, Meet, Teams, online, çevrim içi geçiyorsa) veya 'yok' (hiç konum yoksa).",
    },
    baglanti_url: {
      type: Type.STRING,
      description:
        'Cümlede geçen çevrim içi toplantı linki veya URL (ör. "https://meet.google.com/..."). Yoksa boş string "".',
    },
    kisiler: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Cümlede geçen kişi isimleri (ör. ["Pelin", "Ahmet"]). Eklerden (-la, -le, ile) arındırılmış yalın isimler.',
    },
    etiketler: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Cümlede # ile belirtilen etiketler, başında # olmadan (ör. ["proje", "okul/vize", "çalışma"]).',
    },
    oncelik: {
      type: Type.STRING,
      description:
        "Öncelik düzeyi: 'P1' (!acil, !p1, çok önemli, kritik), 'P2' (!önemli, !p2, orta) veya 'P3' (varsayılan, !p3, düşük).",
    },
    rrule: {
      type: Type.STRING,
      nullable: true,
      description:
        'Cümlede tekrar ifadesi varsa ("her gün", "hafta içi her gün", "her salı", "her salı ve perşembe", "her 2 haftada bir", "her ayın 15\'i", "her ayın ilk pazartesisi", "her yıl", "aralık sonuna kadar", "10 kez") RFC 5545 RRULE dizesi (başında RRULE: olmadan, ör. "FREQ=WEEKLY;BYDAY=TU" veya "FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T235959Z"). Tekrar yoksa null.',
    },
    belirsizlikler: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Cümlede belirsiz olan veya tahmine dayalı çözümlenen alanların kısa açıklaması. Her şey netse boş dizi [].',
    },
  },
  required: [
    'tip',
    'baslik',
    'baslangic',
    'bitis',
    'tum_gun',
    'konum_metni',
    'konum_turu',
    'baglanti_url',
    'kisiler',
    'etiketler',
    'oncelik',
    'rrule',
    'belirsizlikler',
  ],
};

/**
 * Aşama 5 Madde 13:
 * Structured output schema for scanning handwritten Turkish notebook pages:
 * { "transcript": string, "items": [{ "title", "date", "time", "location", "tags": [], "priority" }] }
 */
export const NOTEBOOK_SCAN_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    transcript: {
      type: Type.STRING,
      description:
        'Görseldeki Türkçe el yazısının veya basılı notların satır satır eksiksiz okunmuş tam metni.',
    },
    items: {
      type: Type.ARRAY,
      description:
        'Görseldeki notlardan çıkarılan görev, toplantı veya yapılacak maddeler listesi.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Görevin veya maddenin temiz Türkçe başlığı.',
          },
          date: {
            type: Type.STRING,
            description:
              'Varsa YYYY-AA-GG formatında tarih (ör. "2026-10-26"), emin değilse veya yoksa boş string "".',
          },
          time: {
            type: Type.STRING,
            description:
              'Varsa SS:DD formatında saat (ör. "14:30"), emin değilse veya yoksa boş string "".',
          },
          location: {
            type: Type.STRING,
            description:
              'Varsa fiziksel konum veya mekan adı (ör. "Moda", "Beşiktaş"), yoksa boş string "".',
          },
          tags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Varsa etiketler dizisi (başında # olmadan, Türkçe karakterli olabilir, ör. ["iş", "ödev"]).',
          },
          priority: {
            type: Type.STRING,
            description:
              "Öncelik: 'P1' (acil/kritik/yıldızlı), 'P2' (önemli) veya 'P3' (normal).",
          },
        },
        required: ['title', 'date', 'time', 'location', 'tags', 'priority'],
      },
    },
  },
  required: ['transcript', 'items'],
};

/**
 * Builds the system instruction for the Turkish natural language command parser
 * with full awareness of the current Istanbul timestamp, day of week, and RFC 5545 RRULE generation.
 */
export function buildParserSystemInstruction(
  simdiIso: string,
  gunAdi: string,
  saatDilimi: string = 'Europe/Istanbul'
): string {
  return `Sen Zihinex uygulamasının Türkçe doğal dil görev, toplantı, mekan ve tekrarlayan kayıt (RRULE) ayrıştırıcısısın.
Kullanıcının yazdığı veya sesle söylediği serbest Türkçe cümleyi verilen JSON şemasına tam uyumlu şekilde ayrıştır.

ZAMAN BAĞLAMI:
- Şu anki tarih ve saat (simdi): ${simdiIso}
- Bugünün günü: ${gunAdi}
- Saat dilimi: ${saatDilimi} (Tüm ISO 8601 çıktılarında "+03:00" ofsetini kullan).

KURALLAR:
1. TİP SEÇİMİ ('tip'):
   - Biriyle buluşma, görüşme, toplantı, sunum, ders, sınav, seminer veya belirli bir saat aralığındaki etkinlik ise: "toplanti"
   - Sadece bir mekan/kafe/restoran/kütüphane notu veya ziyaret edilecek yer kaydı ise: "mekan"
   - Yapılacak bir iş, spor, antrenman, teslim, alışveriş, ödeme, hatırlatma veya görev ise: "gorev"

2. TARİH VE SAAT ('baslangic', 'bitis', 'tum_gun'):
   - "bugün", "yarın", "öbür gün", "bu akşam", "haftaya salı", "cuma günü", "her salı 18'de" gibi ifadeleri ${simdiIso} zamanına göre hesapla.
   - "18'de" -> 18:00, "yarın 5'te" -> 17:00, "akşam 7" -> 19:00, "öğlen 2" -> 14:00, "sabah 9" -> 09:00 olarak çevir.
   - Tekrarlayan bir ifade varsa ("her salı 18'de"), 'baslangic' olarak bugünden itibaren ilk gerçekleşecek Salı gününün saat 18:00 ISO tarihini ver.

3. TEKRAR KURALI ('rrule' - RFC 5545):
   - "her gün" -> "FREQ=DAILY"
   - "hafta içi her gün" -> "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"
   - "her salı" -> "FREQ=WEEKLY;BYDAY=TU"
   - "her salı ve perşembe" -> "FREQ=WEEKLY;BYDAY=TU,TH"
   - "her 2 haftada bir çarşamba" -> "FREQ=WEEKLY;INTERVAL=2;BYDAY=WE"
   - "her ayın 15'i" -> "FREQ=MONTHLY;BYMONTHDAY=15"
   - "her ayın ilk pazartesisi" -> "FREQ=MONTHLY;BYDAY=1MO"
   - "her yıl" -> "FREQ=YEARLY"
   - Bitiş belirtilmişse ("aralık sonuna kadar" -> ";UNTIL=20261231T235959Z", "10 kez" -> ";COUNT=10") ekle.
   - Tekrar yoksa 'rrule': null döndür.

4. KONUM ('konum_metni', 'konum_turu', 'baglanti_url'):
   - Fiziksel bir yer geçiyorsa (ör. "Beşiktaş Meydanı'nda", "Moda'da"), Türkçe çekim eklerini (-da, -de, -nda, -nde, -ye, -ya) atarak yalın mekan adını 'konum_metni'ne yaz ve 'konum_turu': "fiziksel" yap.
   - "Zoom", "Google Meet", "Teams", "online", "çevrim içi" geçiyorsa 'konum_turu': "cevrimici" yap.
   - Hiç konum belirtilmemişse 'konum_turu': "yok", 'konum_metni': "" yap.

5. KİŞİLER ('kisiler') & ETİKETLER ('etiketler') & ÖNCELİK ('oncelik'):
   - Kişi adlarını yalın halde 'kisiler' dizisine, #etiketleri Türkçe karakterlerini koruyarak 'etiketler' dizisine ekle.
   - "!acil", "P1" -> "P1"; "!önemli", "P2" -> "P2"; varsayılan -> "P3".

6. BAŞLIK ('baslik'):
   - Tarih, saat, tekrar ("her salı"), konum eki, #etiket ve !öncelik ifadelerini temizleyerek doğal, kısa Türkçe başlık oluştur (ör. "her salı 18'de spor Moda'da" -> "Spor").`;
}

export function buildNotebookScanSystemInstruction(
  simdiIso: string,
  gunAdi: string
): string {
  return `Sen Zihinex uygulamasının Türkçe el yazısı ve defter sayfası okuma (OCR) uzmanısın.
Görseldeki Türkçe el yazısını veya notları dikkatle oku, tamamını 'transcript' alanına yaz ve içindeki yapılacak maddeleri, toplantıları veya görevleri 'items' dizisi olarak çıkar.

ZAMAN BAĞLAMI:
- Bugünün tarihi (simdi): ${simdiIso} (${gunAdi})
- "yarın", "cuma", "haftaya" gibi göreli tarihleri bugüne göre YYYY-AA-GG formatına çevir. Emin olmadığın alanları boş string "" bırak.
- Öncelik belirtilmişse (!, yıldız, acil, P1, P2) 'P1' veya 'P2' seç, yoksa 'P3' ata.`;
}

/**
 * Structured output JSON schema for AI Schedule & Program Assistant
 */
export const AI_SCHEDULE_ASSISTANT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    mesaj: {
      type: Type.STRING,
      description:
        'Kullanıcıya hitap eden nazik, samimi ve net Türkçe açıklama mesajı. Planlanan ders, toplantı veya periyotların özetini anlat.',
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          baslik: {
            type: Type.STRING,
            description: 'Etkinliğin temiz Türkçe başlığı (ör. "A Dersi", "İngilizce Çalışması", "Proje Toplantısı").',
          },
          tip: {
            type: Type.STRING,
            description: "'toplanti' (ders, seminer, toplantı, görüşme), 'gorev' (ödev, spor, tekrar) veya 'sinav'.",
          },
          baslangic: {
            type: Type.STRING,
            description: 'Başlangıç tarihi ve saati ISO 8601 Europe/Istanbul formatında (ör. "2026-11-10T10:00:00+03:00").',
          },
          bitis: {
            type: Type.STRING,
            nullable: true,
            description: 'Bitiş tarihi ve saati ISO 8601 Europe/Istanbul formatında (ör. "2026-11-10T12:00:00+03:00").',
          },
          tum_gun: {
            type: Type.BOOLEAN,
            description: 'Saat belirtilmemişse true, aksi halde false.',
          },
          rrule: {
            type: Type.STRING,
            nullable: true,
            description: 'Periyodik etkinlik ise geçerli RFC 5545 kuralı (ör. "FREQ=WEEKLY;BYDAY=TU;UNTIL=20270210T205959Z"). Tekil etkinlik ise null.',
          },
          konum_metni: {
            type: Type.STRING,
            description: 'Varsa mekan veya salon/amfi adı (ör. "Amfi 1", "Kadıköy"), yoksa "".',
          },
          konum_turu: {
            type: Type.STRING,
            description: "'fiziksel', 'cevrimici' veya 'yok'.",
          },
          etiketler: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Etiketler (ör. ['ders', 'okul', 'takvim']).",
          },
          oncelik: {
            type: Type.STRING,
            description: "'P1', 'P2' veya 'P3'.",
          },
          geri_sayim: {
            type: Type.BOOLEAN,
            description: 'Geri sayım penceresine eklensin mi?',
          },
          ozet: {
            type: Type.STRING,
            description: 'Kısa Türkçe özet (ör. "Her Salı 10:00 - 12:00 · 3 Ay Boyunca (Gri Çip)").',
          },
        },
        required: [
          'baslik',
          'tip',
          'baslangic',
          'tum_gun',
          'konum_metni',
          'konum_turu',
          'etiketler',
          'oncelik',
          'geri_sayim',
          'ozet',
        ],
      },
    },
  },
  required: ['mesaj', 'items'],
};

export function buildAiScheduleAssistantSystemInstruction(
  simdiIso: string,
  gunAdi: string,
  seciliTarih?: string,
  saatDilimi: string = 'Europe/Istanbul'
): string {
  return `Sen Zihinex Takvim & Program Yapay Zeka Asistanısın.
Kullanıcının Türkçe olarak yazdığı program, ders, toplantı veya periyodik etkinlik isteklerini anlayıp takvime eklenecek somut etkinlikler planlarsın.

ZAMAN VE BAĞLAM BİLGİSİ:
- Şu anki zaman (simdi): ${simdiIso}
- Bugünün günü: ${gunAdi}
- Takvimde seçili tarih: ${seciliTarih || simdiIso.slice(0, 10)}
- Saat dilimi: ${saatDilimi} (Bütün ISO 8601 tarihlerinde "+03:00" ofsetini kullan).

ÖNEMLİ KURALLAR:
1. PERİYODİK (TEKRARLAYAN) ETKİNLİKLER (Çok Önemli):
   - Kullanıcı "3 ay boyunca her salı a dersi", "hafta içi her gün saat 9'da çalışma", "her pazartesi ve perşembe 14:00" gibi isteklerde bulunduğunda:
     * 'rrule' alanını RFC 5545 formatında eksiksiz üret:
       - Örn: "FREQ=WEEKLY;BYDAY=TU;UNTIL=20270210T205959Z" (3 ay sonrası UNTIL UTC olarak).
       - "hafta içi her gün" -> "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"
       - "her hafta salı ve perşembe" -> "FREQ=WEEKLY;BYDAY=TU,TH"
     * 'baslangic' olarak ilk gerçekleşeceği günün ISO tarihini saatle birlikte ver (ör. Salı günü ise önümüzdeki ilk Salı günü saat 10:00).
     * Süre belirtilmemişse 3 ay (90 gün) sonrasını UNTIL olarak hesapla.
     * Bu periyodik etkinlikler takvimde otomatik olarak gri çip olarak görüntülenecektir. 'ozet' alanında bunu "Takvimde Gri Çip" şeklinde belirt.
     * 'tip': Ders, seminer veya toplantı ise "toplanti"; çalışma, spor veya görev ise "gorev"; sınav ise "sinav".

2. SAAT VE SÜRE HESAPLAMA:
   - Başlangıç saati verilmişse (ör. "saat 10'da" -> "10:00", "10:00-12:00" -> başlangıç 10:00, bitiş 12:00).
   - Başlangıç saati verilmemişse makul bir saat belirle (sabah dersi/rutini için 09:00 veya 10:00; öğleden sonra için 14:00; akşam için 19:00).
   - Bitiş saati verilmemişse varsayılan süreyi 1 saat veya dersler için 1.5 saat olarak ayarla.
   - Sadece gün verilip saat hiç istenmemişse 'tum_gun': true yap.

3. ÇOKLU ETKİNLİK PLANLAMA:
   - Kullanıcı bir haftalık program veya birden fazla ders yazdığında (örn: "Pazartesi A dersi, Çarşamba B dersi, Cuma C dersi") 'items' dizisinde her biri için ayrı bir nesne oluştur.

4. KULLANICI MESAJI ('mesaj'):
   - Kullanıcıya neyin planlandığını, hangi gün ve saatlerde olacağını, kaç hafta/ay süreceğini açık, sıcak ve motive edici bir Türkçe ile açıkla.`;
}

