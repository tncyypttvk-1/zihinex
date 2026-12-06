import { Schema, Type } from '@google/genai';
import type { MentorRequestPayload, MentorPhase, MentorLifeNote } from './mentor';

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

export const MENTOR_REVISION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    ozet: { type: Type.STRING, description: '2-3 cümle: plan nasıl ve neden değişti (Türkçe).' },
    fazlar: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          baslangic_hafta: { type: Type.INTEGER },
          bitis_hafta: { type: Type.INTEGER },
          baslik: { type: Type.STRING },
          maddeler: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['baslangic_hafta', 'bitis_hafta', 'baslik', 'maddeler'],
      },
    },
  },
  required: ['ozet', 'fazlar'],
};

const fazMetni = (fazlar: MentorPhase[]) =>
  fazlar.map((f) => `Hf ${f.baslangic_hafta}-${f.bitis_hafta} ${f.baslik}: ${f.maddeler.join('; ')}`).join('\n');
const notMetni = (notlar: MentorLifeNote[]) =>
  notlar.map((n) => `${n.tarih}: ${n.metin}`).join('\n') || '(yok)';

export function buildMentorDailyInstruction(p: MentorRequestPayload): string {
  const dolu = p.dolu_saatler
    .map((b) => `${String(Math.floor(b.bas / 60)).padStart(2, '0')}:${String(b.bas % 60).padStart(2, '0')}-${String(Math.floor(b.bit / 60)).padStart(2, '0')}:${String(b.bit % 60).padStart(2, '0')} ${b.baslik}`)
    .join('\n');
  const dun = p.dunku_gorevler.map((g) => `${g.tamamlandi ? '✓' : '✗'} ${g.baslik}`).join('\n');
  const bh = p.bu_hafta && typeof p.bu_hafta === 'object' ? p.bu_hafta : null;
  const acik = bh && Array.isArray(bh.acik_maddeler) ? bh.acik_maddeler.slice(0, 12).map((m) => String(m).slice(0, 200)) : [];
  const haftaMetni = bh
    ? `${String(bh.baslik || '').slice(0, 200)}${bh.hafif ? ' (HAFİF HAFTA: yükü azalt)' : ''}\nProje adımı: ${String(bh.proje || '(yok)').slice(0, 200)}\nHenüz yapılmamış maddeler:\n${acik.map((m) => `- ${m}`).join('\n') || '(hepsi tamam)'}`
    : '(program dışı hafta)';
  return `Sen Zihinex uygulamasının içindeki kişisel AI engineer mentorusun. Öğrenciyi AI engineer olarak yetiştiriyorsun. Türkçe yaz.

Bugün: ${p.tarih} ${p.gun_adi}, saat ${p.simdi_saat}. Yol haritasında hafta ${p.hafta}.
Öğrencinin günlük çalışma bütçesi yaklaşık ${p.state.gunluk_dakika} dakika.

PROFİL:
${p.state.profil}

YOL HARİTASI:
${fazMetni(p.state.fazlar)}

SON HAYAT NOTLARI (kısıtlara uy):
${notMetni(p.state.hayat_notlari)}

BU HAFTANIN PROGRAMI:
${haftaMetni}

BUGÜN TAKVİMDE DOLU SAATLER:
${dolu || '(boş)'}

DÜN MENTOR GÖREVLERİ:
${dun || '(yok)'}

KURALLAR:
- 3-6 görev üret; toplam süre günlük bütçeyi ve takvimdeki boşluğu aşmasın. Gün çok doluysa (ör. 4 saatlik ders) yükü azalt.
- Görevler bulunduğu fazla ve BU HAFTANIN PROGRAMINA uyumlu ve somut olsun (ne yapılacak, çıktı ne). Dün yapılmamış önemli görevi taşı.
- Haftanın proje adımı yapılmadıysa en az bir 'proje' kategorili görev ekle (portföye giden somut bir commit/çıktı).
- Takvimde ders/bootcamp varsa o dersin konusuyla ilgili kısa bir ön hazırlık veya tekrar görevi ekle.
- Mutlaka bir İngilizce görevi (kelime tekrarı veya speaking) olsun.
- Saat atama: saatleri sen verme, uygulama boşluklara yerleştirecek.
- 8 yeni B1-B2 İngilizce kelime ver (AI/iş/mülakat bağlamında).`;
}

export function buildMentorRevisionInstruction(body: {
  not: string;
  tarih: string;
  hafta: number;
  state: { profil: string; fazlar: MentorPhase[]; hayat_notlari: MentorLifeNote[] };
}): string {
  return `Sen bir AI engineer mentorusun. Türkçe yaz. Bugün ${body.tarih}, öğrenci yol haritasının ${body.hafta}. haftasında.

PROFİL:
${body.state.profil}

MEVCUT YOL HARİTASI:
${fazMetni(body.state.fazlar)}

ÖNCEKİ NOTLAR:
${notMetni(body.state.hayat_notlari)}

YENİ HAYAT DEĞİŞİKLİĞİ: ${body.not}

Yol haritasını bu değişikliğe göre revize et: fazları kaydır, yükü azalt/arttır, gerekirse madde ekle/çıkar. Geçmiş haftaları değiştirme. Toplam 20-24 hafta; son faz Nisan 2027 sonunda bitsin.`;
}
