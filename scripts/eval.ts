import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { deterministicParseTurkishCommand } from '../src/lib/parser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface EvalExpected {
  tip: string;
  tarih: string | null;
  saat: string | null;
  konum_turu: string;
  kisiler: string[];
  etiketler: string[];
  oncelik: string;
  rrule: string | null;
}

interface EvalCase {
  id: number;
  cumle: string;
  beklenen: EvalExpected;
}

interface EvalDataset {
  simdi: string;
  gun_adi: string;
  ornekler: EvalCase[];
}

function runEvaluation() {
  const datasetPath = path.resolve(
    __dirname,
    '../eval/ayristirma_ornekleri.json'
  );
  const raw = fs.readFileSync(datasetPath, 'utf-8');
  const dataset: EvalDataset = JSON.parse(raw);

  const metrics = {
    tip: 0,
    tarih: 0,
    saat: 0,
    konum_turu: 0,
    kisiler: 0,
    etiketler: 0,
    oncelik: 0,
    rrule: 0,
  };

  const failures: string[] = [];

  const total = dataset.ornekler.length;

  for (const item of dataset.ornekler) {
    const out = deterministicParseTurkishCommand(item.cumle, dataset.simdi);

    const parsedDate = out.baslangic ? out.baslangic.slice(0, 10) : null;
    const parsedTime = out.baslangic ? out.baslangic.slice(11, 16) : null;
    const parsedRrule = out.rrule || null;
    const expectedRrule = item.beklenen.rrule || null;

    if (out.tip === item.beklenen.tip) {
      metrics.tip++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> tip: beklenen="${item.beklenen.tip}", bulunan="${out.tip}"`
      );
    }

    if (parsedDate === item.beklenen.tarih) {
      metrics.tarih++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> tarih: beklenen="${item.beklenen.tarih}", bulunan="${parsedDate}"`
      );
    }

    if (parsedTime === item.beklenen.saat) {
      metrics.saat++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> saat: beklenen="${item.beklenen.saat}", bulunan="${parsedTime}"`
      );
    }

    if (out.konum_turu === item.beklenen.konum_turu) {
      metrics.konum_turu++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> konum_turu: beklenen="${item.beklenen.konum_turu}", bulunan="${out.konum_turu}"`
      );
    }

    const kisilerMatch =
      JSON.stringify(out.kisiler) === JSON.stringify(item.beklenen.kisiler);
    if (kisilerMatch) {
      metrics.kisiler++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> kisiler: beklenen="${JSON.stringify(item.beklenen.kisiler)}", bulunan="${JSON.stringify(out.kisiler)}"`
      );
    }

    const etiketlerMatch =
      JSON.stringify(out.etiketler) === JSON.stringify(item.beklenen.etiketler);
    if (etiketlerMatch) {
      metrics.etiketler++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> etiketler: beklenen="${JSON.stringify(item.beklenen.etiketler)}", bulunan="${JSON.stringify(out.etiketler)}"`
      );
    }

    if (out.oncelik === item.beklenen.oncelik) {
      metrics.oncelik++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> oncelik: beklenen="${item.beklenen.oncelik}", bulunan="${out.oncelik}"`
      );
    }

    if (parsedRrule === expectedRrule) {
      metrics.rrule++;
    } else {
      failures.push(
        `[Hata ID ${item.id}] "${item.cumle}" -> rrule: beklenen="${expectedRrule}", bulunan="${parsedRrule}"`
      );
    }
  }

  const pct = (val: number) => `${((val / total) * 100).toFixed(1)}%`;

  console.log('====================================================');
  console.log(
    `Zihinex Türkçe Doğal Dil Ayrıştırıcı Değerlendirme Raporu (${total} Cümle)`
  );
  console.log(`Sabit Zaman Bağlamı (simdi): ${dataset.simdi}`);
  console.log('====================================================');
  console.log(`• Tip Doğruluğu        : ${metrics.tip}/${total} (${pct(metrics.tip)})`);
  console.log(
    `• Tarih Doğruluğu      : ${metrics.tarih}/${total} (${pct(metrics.tarih)})`
  );
  console.log(
    `• Saat Doğruluğu       : ${metrics.saat}/${total} (${pct(metrics.saat)})`
  );
  console.log(
    `• Konum Türü Doğruluğu : ${metrics.konum_turu}/${total} (${pct(
      metrics.konum_turu
    )})`
  );
  console.log(
    `• Kişiler Doğruluğu    : ${metrics.kisiler}/${total} (${pct(
      metrics.kisiler
    )})`
  );
  console.log(
    `• Etiketler Doğruluğu  : ${metrics.etiketler}/${total} (${pct(
      metrics.etiketler
    )})`
  );
  console.log(
    `• Öncelik Doğruluğu    : ${metrics.oncelik}/${total} (${pct(
      metrics.oncelik
    )})`
  );
  console.log(
    `• Tekrar (rrule) Doğruluğu: ${metrics.rrule}/${total} (${pct(
      metrics.rrule
    )})`
  );
  console.log('====================================================');

  if (failures.length > 0) {
    console.log(`\nBaşarısız Alanlar (${failures.length}):`);
    failures.forEach((f) => console.log(`  - ${f}`));
    console.log('====================================================');
  } else {
    console.log('\nTüm test örnekleri %100 başarıyla geçti!');
  }
}

runEvaluation();
