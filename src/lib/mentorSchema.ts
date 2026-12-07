import { Schema, Type } from '@google/genai';
import type { MentorRequestPayload, MentorLifeNote } from './mentor';
import type { UserProgram } from './userProgram';

/** Sunucu tarafı: Mentor uç noktaları için Gemini şemaları ve sistem talimatları. */

export const MENTOR_DAILY_PLAN_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    odak: { type: Type.STRING, description: 'Bugünün tek cümlelik Türkçe odağı.' },
    mesaj: { type: Type.STRING, description: 'Öğrenciye 1-2 cümlelik samimi Türkçe mentor notu (dünkü ilerlemeye atıf yapabilir).' },
    gorevler: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          baslik: { type: Type.STRING, description: 'Somut, kısa Türkçe görev başlığı (ne yapılacak).' },
          kategori: { type: Type.STRING, description: "'teknik', 'proje', 'kariyer' veya 'ingilizce'." },
          dakika: { type: Type.INTEGER, description: 'Tahmini süre (dakika, 10-180).' },
          aciklama: { type: Type.STRING, description: 'Nasıl yapılacağı ve çıktısı (1-2 cümle, kaynak adı verilebilir).' },
        },
        required: ['baslik', 'kategori', 'dakika', 'aciklama'],
      },
    },
    speaking_konusu: { type: Type.STRING, description: 'B1-B2 seviyesinde İngilizce speaking sorusu (AI/kariyer/mülakat bağlamında).' },
    kelimeler: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          kelime: { type: Type.STRING },
          anlam: { type: Type.STRING, description: 'Türkçe anlamı' },
          ornek: { type: Type.STRING, description: 'B1-B2 İngilizce örnek cümle' },
        },
        required: ['kelime', 'anlam', 'ornek'],
      },
    },
  },
  required: ['odak', 'mesaj', 'gorevler', 'speaking_konusu', 'kelimeler'],
};

export const USER_PROGRAM_REVISION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    ozet: { type: Type.STRING, description: '2-3 cümle: program nasıl ve neden güncellendi (Türkçe).' },
    program: {
      type: Type.OBJECT,
      properties: {
        baslangic_tarihi: { type: Type.STRING, description: 'YYYY-MM-DD (1. haftanın pazartesisi)' },
        fazlar: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              baslangic_hafta: { type: Type.INTEGER },
              bitis_hafta: { type: Type.INTEGER },
              baslik: { type: Type.STRING },
            },
            required: ['baslangic_hafta', 'bitis_hafta', 'baslik'],
          },
        },
        haftalar: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              hafta: { type: Type.INTEGER },
              baslik: { type: Type.STRING },
              hafif: { type: Type.BOOLEAN },
              maddeler: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    metin: { type: Type.STRING },
                    tur: { type: Type.STRING, description: "'calisma' veya 'proje'" },
                    not: { type: Type.STRING },
                    tamamlandi: { type: Type.BOOLEAN },
                  },
                  required: ['id', 'metin', 'tur'],
                },
              },
            },
            required: ['id', 'hafta', 'baslik', 'maddeler'],
          },
        },
      },
      required: ['baslangic_tarihi', 'fazlar', 'haftalar'],
    },
  },
  required: ['ozet', 'program'],
};

const notMetni = (notlar: MentorLifeNote[]) =>
  notlar.map((n) => `${n.tarih}: ${n.metin}`).join('\n') || '(yok)';

export function buildMentorDailyInstruction(p: MentorRequestPayload): string {
  const dolu = p.dolu_saatler
    .map((b) => `${String(Math.floor(b.bas / 60)).padStart(2, '0')}:${String(b.bas % 60).padStart(2, '0')}-${String(Math.floor(b.bit / 60)).padStart(2, '0')}:${String(b.bit % 60).padStart(2, '0')} ${b.baslik}`)
    .join('\n');
  const dun = p.dunku_gorevler.map((g) => `${g.tamamlandi ? '✓' : '✗'} ${g.baslik}`).join('\n');
  const acik = (p.acik_maddeler || [])
    .map((m) => `- [${m.tur === 'proje' ? 'Proje geliştirme' : 'Çalışma'}] ${m.metin}${m.not ? ` (${m.not})` : ''}`)
    .join('\n');

  return `Sen Zihinex uygulamasının içindeki kişisel AI engineer mentorusun. Öğrenciyi AI engineer olarak yetiştiriyorsun. Türkçe yaz.

Bugün: ${p.tarih} ${p.gun_adi}, saat ${p.simdi_saat}.
Programda Hafta ${p.hafta}${p.hafta_baslik ? ` (${p.hafta_baslik})` : ''}${p.aktif_faz_baslik ? ` · Faz: ${p.aktif_faz_baslik}` : ''}.
Öğrencinin günlük çalışma bütçesi yaklaşık ${p.state.gunluk_dakika} dakika.

PROFİL:
${p.state.profil}

BU HAFTANIN YAPILMAMIŞ PROGRAM MADDELERİ:
${acik || '(Bu haftanın tüm maddeleri tamamlanmış veya program dışı)'}

SON HAYAT NOTLARI (kısıtlara uy):
${notMetni(p.state.hayat_notlari)}

BUGÜN TAKVİMDE DOLU SAATLER:
${dolu || '(boş)'}

DÜN MENTOR GÖREVLERİ:
${dun || '(yok)'}

KURALLAR:
- 3-6 görev üret; toplam süre günlük bütçeyi ve takvimdeki boşluğu aşmasın. Gün çok doluysa (ör. 4 saatlik ders) yükü azalt.
- Görevler bu haftanın yapılmamış program maddeleriyle uyumlu ve somut olsun (ne yapılacak, çıktı ne). Dün yapılmamış önemli görevi taşı.
- Takvimde ders/bootcamp varsa o dersin konusuyla ilgili kısa bir ön hazırlık veya tekrar görevi ekle.
- Mutlaka bir İngilizce görevi (kelime tekrarı veya speaking) olsun.
- Saat atama: saatleri sen verme, uygulama boşluklara yerleştirecek.
- 8 yeni B1-B2 İngilizce kelime ver (AI/iş/mülakat bağlamında).`;
}

export function buildUserProgramRevisionInstruction(body: {
  istek: string;
  tarih: string;
  hafta: number;
  program: UserProgram;
  profil?: string;
  hayat_notlari?: MentorLifeNote[];
}): string {
  return `Sen Zihinex uygulamasındaki AI Engineer program editörüsün. Türkçe yaz.
Bugün ${body.tarih}, öğrenci programının ${body.hafta}. haftasında.

PROFİL:
${body.profil || 'AI Engineer adayı'}

ÖNCEKİ HAYAT NOTLARI:
${notMetni(body.hayat_notlari || [])}

MEVCUT KULLANICI PROGRAMI (JSON):
${JSON.stringify(body.program)}

KULLANICININ GÜNCELLEME İSTEĞİ:
"${body.istek}"

KURALLAR:
- Mevcut programın yapısını koru ve sadece kullanıcının isteğine göre haftaları, maddeleri, fazları veya tarihleri güncelle.
- Tamamlanmış ('tamamlandi: true') maddeleri ve geçmiş haftaları mümkün olduğunca koru, mevcut maddelerin 'id' ve 'tamamlandi' alanlarını silme.
- Yeni madde eklersen benzersiz kısa bir 'id' ver (ör. "m-yeni-1"), türünü 'calisma' veya 'proje' olarak ayarla.
- Haftaları siler veya eklersen hafta numaralarını 1..N olarak sıralı tut ve fazların hafta aralıklarını uyumlu bırak.
- 'ozet' alanında neyi nasıl değiştirdiğini 1-2 net Türkçe cümleyle açıkla.`;
}

export const MENTOR_PROGRAM_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    baslik: { type: Type.STRING, description: 'Programın kısa ve net Türkçe adı.' },
    ozet: { type: Type.STRING, description: 'Kullanıcıya planın nasıl kurgulandığını açıklayan 1-2 cümlelik Türkçe özet.' },
    gunler: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tarih: { type: Type.STRING, description: 'YYYY-MM-DD formatında gün tarihi.' },
          odak: { type: Type.STRING, description: 'O günün ana odağı.' },
          gorevler: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                baslik: { type: Type.STRING, description: 'Somut Türkçe görev başlığı.' },
                kategori: { type: Type.STRING, description: "'teknik', 'proje', 'kariyer' veya 'ingilizce'." },
                dakika: { type: Type.INTEGER, description: 'Tahmini süre (15-240 dk).' },
                aciklama: { type: Type.STRING, description: 'Ne yapılacağı (1 cümle).' },
                durum: { type: Type.STRING, description: "'bekliyor', 'tamamlandi' veya 'calisilamadi'." },
              },
              required: ['baslik', 'kategori', 'dakika', 'aciklama'],
            },
          },
        },
        required: ['tarih', 'odak', 'gorevler'],
      },
    },
  },
  required: ['baslik', 'ozet', 'gunler'],
};

function formatBusyMap(busyByDay: Record<string, { baslik: string; bas: number; bit: number }[]>): string {
  return Object.entries(busyByDay || {})
    .map(([d, slots]) => {
      if (!slots || slots.length === 0) return `${d}: (tamamen müsait)`;
      const s = slots
        .map(
          (b) =>
            `${String(Math.floor(b.bas / 60)).padStart(2, '0')}:${String(b.bas % 60).padStart(2, '0')}-${String(Math.floor(b.bit / 60)).padStart(2, '0')}:${String(b.bit % 60).padStart(2, '0')} ${b.baslik}`
        )
        .join(', ');
      return `${d}: ${s}`;
    })
    .join('\n');
}

export function buildMentorProgramInstruction(body: {
  planMetni: string;
  gunSayisi: number;
  gunlukDakika: number;
  baslangicTarihi: string;
  simdiSaat: string;
  busyByDay: Record<string, { baslik: string; bas: number; bit: number }[]>;
  profil?: string;
  haftaBilgisi?: string;
  acikMaddeler?: Array<{ metin: string; tur: string; not?: string }>;
}): string {
  const acik = (body.acikMaddeler || [])
    .map((m) => `- [${m.tur === 'proje' ? 'Proje geliştirme' : 'Çalışma'}] ${m.metin}${m.not ? ` (${m.not})` : ''}`)
    .join('\n');
  return `Sen Zihinex uygulamasının akıllı program asistanısın. Türkçe yaz.
Kullanıcı sana bir çalışma/hedef planı verdi. Bu planı ${body.baslangicTarihi} tarihinden başlayarak tam ${body.gunSayisi} gün boyunca GÜN GÜN somut bir çalışma programına dönüştür.

KULLANICI PROFİLİ: ${body.profil || 'Öğrenci / Geliştirici'}
BUGÜN & SAAT: ${body.baslangicTarihi} saat ${body.simdiSaat}
GÜNLÜK ÇALIŞMA BÜTÇESİ: Yaklaşık ${body.gunlukDakika} dakika/gün.
${body.haftaBilgisi ? `AKTİF PROGRAM HAFTASI: ${body.haftaBilgisi}` : ''}
${acik ? `\nBU HAFTANIN YAPILMAMIŞ PROGRAM MADDELERİ (mümkün olduğunca bağlam olarak değerlendir):\n${acik}` : ''}

TAKVİMDEKİ DOLU SAATLER (Bu saatlere çakışmayacak kadar süre ayır; yoğun günlerde çalışma dakikasını düşür):
${formatBusyMap(body.busyByDay)}

KURALLAR:
- Her gün için tarih ("YYYY-MM-DD") ver, toplam ${body.gunSayisi} gün üret.
- Her güne 1-4 adet somut, ölçülebilir görev koy; görevlerin toplam süresi o günkü boş saatlere uygun olsun.
- Saat ataması yapma; istemci görevleri takvimdeki boşluklara otomatik yerleştirecek.
- Konuları mantıklı sırayla (temelden uygulamaya ve tekrara doğru) dağıt.
- Tüm görevlerin durumunu 'bekliyor' olarak ver.`;
}

export function buildMentorProgramRevisionInstruction(body: {
  program: any;
  eventDescription: string;
  bugun: string;
  simdiSaat: string;
  busyByDay: Record<string, { baslik: string; bas: number; bit: number }[]>;
  profil?: string;
}): string {
  return `Sen Zihinex uygulamasının dinamik, anlık program revizyon asistanısın. Türkçe yaz.
Bugün ${body.bugun}, şu an saat ${body.simdiSaat}.

MEVCUT PROGRAM:
${JSON.stringify(body.program, null, 2)}

TAKVİMDEKİ DOLU SAATLER:
${formatBusyMap(body.busyByDay)}

ANLIK DURUM DEĞİŞİKLİĞİ:
${body.eventDescription}

GÖREVİN:
1. Tamamlanmış ('tamamlandi') görevleri koru ve değiştirme.
2. Eğer kullanıcı bir görevi "YAPAMADI / ÇALIŞAMADI" ise: o görevi 'calisilamadi' olarak işaretle ve kalan günlere (veya eklenen güne) telafi olarak yeniden dağıt.
3. Eğer kullanıcı bir görevi "ERKEN BİTİRDİ" ise: o görevi 'tamamlandi' yap ve sonraki günlerden uygun bir görevi bugüne/erkene çekerek programı hızlandır.
4. Eğer kullanıcı saat kısıtı veya özel durum bildirdiyse (ör. "18:00'den sonra çalışamayacağım", "yarın yokum", "süreyi azalt"), kalan günlerin görevlerini ve sürelerini buna göre dengeli biçimde yeniden planla.
5. 'ozet' alanında tam olarak neyi nasıl revize ettiğini 1-2 net cümleyle Türkçe anlat.`;
}
