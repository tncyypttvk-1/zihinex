import assert from 'node:assert/strict';
import {
  VARSAYILAN_ANTRENMAN,
  WorkoutProgram,
  bugunkuAntrenman,
  programiDogrula,
  siradakiAntrenman,
  sonKayit,
  workoutDaysToVirtualPins,
} from './workoutProgram';
import {
  calendarDisplayDescription,
  calendarDisplayTitle,
  isWorkoutPin,
} from './formatters';
import {
  acikMaddeler,
  aktifHaftaBul,
  findFirstFreeSlotForProgramItem,
  haftaIlerlemesi,
  maddeSuresiDk,
  programHaftasi,
  programItemToPin,
  programiDogrula as dogrulaUserProgram,
  varsayilanProgram,
  yenidenNumarala,
} from './userProgram';
import {
  YETKINLIKLER,
  varsayilanYetkinlikDurumu,
  yetkinlikGenelIlerleme,
} from './yetkinlikler';
import { computeBusySlots, scheduleProgramDays } from './mentor';
import { PinItem } from '../types/zihinex';

console.log('--- Running Workout & AI Eng Program Tests (node:assert) ---');

// 1. bugunkuAntrenman belirli tarihlerde doğru günü döner
{
  assert.equal(bugunkuAntrenman(VARSAYILAN_ANTRENMAN, '2026-12-07'), null); // Pazartesi off
  assert.equal(bugunkuAntrenman(VARSAYILAN_ANTRENMAN, '2026-12-08')?.ad, 'Pull'); // Salı
  assert.equal(bugunkuAntrenman(VARSAYILAN_ANTRENMAN, '2026-12-10')?.ad, 'Legs'); // Perşembe
  assert.equal(bugunkuAntrenman(VARSAYILAN_ANTRENMAN, '2026-12-11')?.ad, 'Push'); // Cuma
  assert.equal(bugunkuAntrenman(VARSAYILAN_ANTRENMAN, '2026-12-12')?.ad, 'Upper'); // Cumartesi
  assert.equal(
    bugunkuAntrenman({ ...VARSAYILAN_ANTRENMAN, aktif: false }, '2026-12-08'),
    null
  );
  console.log('✓ Test 1: bugunkuAntrenman tarih eşleşmeleri passed');
}

// 2. siradakiAntrenman off gününde yarını doğru gösterir
{
  const next = siradakiAntrenman(VARSAYILAN_ANTRENMAN, '2026-12-07');
  assert.ok(next);
  assert.equal(next!.gun.ad, 'Pull');
  assert.equal(next!.etiket, 'Pull · yarın 19:00');
  console.log('✓ Test 2: siradakiAntrenman off günü önerisi passed');
}

// 3. sonKayit en güncel ağırlık/tekrarı bulur
{
  const prog: WorkoutProgram = {
    ...VARSAYILAN_ANTRENMAN,
    kayitlar: [
      {
        tarih: '2026-12-04',
        gun_id: 'push',
        setler: {
          'push-1': [
            { agirlik: 60, tekrar: 8, tamamlandi: true },
            { agirlik: 65, tekrar: 6, tamamlandi: true },
          ],
        },
        bitti: true,
      },
      {
        tarih: '2026-11-27',
        gun_id: 'push',
        setler: {
          'push-1': [{ agirlik: 55, tekrar: 8, tamamlandi: true }],
        },
        bitti: true,
      },
    ],
  };

  assert.deepEqual(sonKayit(prog, 'push', 'push-1'), {
    tarih: '2026-12-04',
    agirlik: 65,
    tekrar: 6,
  });
  assert.deepEqual(sonKayit(prog, 'push', 'push-1', '2026-12-04'), {
    tarih: '2026-11-27',
    agirlik: 55,
    tekrar: 8,
  });
  assert.equal(sonKayit(prog, 'pull', 'pull-1'), null);
  console.log('✓ Test 3: sonKayit geçmiş performans arama passed');
}

// 4. programiDogrula bozuk veriyi varsayılana döndürür, geçerli veriyi korur
{
  const bad1 = programiDogrula(null);
  assert.equal(bad1.gunler.length, VARSAYILAN_ANTRENMAN.gunler.length);
  const bad2 = programiDogrula({ gunler: 'bozuk', aktif: 'evet' });
  assert.equal(bad2.gunler[0].ad, 'Push');

  const custom = programiDogrula({
    surum: 1,
    aktif: true,
    gunler: [
      {
        id: 'arms',
        key: 'arms',
        ad: 'Arms',
        gunler: [3],
        saat: '20:30',
        sure_dk: 50,
        egzersizler: [{ id: 'arms-1', ad: 'Preacher Curl', set: 3, tekrar: '10' }],
      },
    ],
    kayitlar: [],
  });
  assert.equal(custom.gunler.length, 1);
  assert.equal(custom.gunler[0].ad, 'Arms');
  assert.equal(custom.gunler[0].saat, '20:30');
  console.log('✓ Test 4: programiDogrula doğrulama ve fallback passed');
}

// 5. calendarDisplayTitle ve calendarDisplayDescription spor günlerinde detayları gizler
{
  const virtuals = workoutDaysToVirtualPins(
    VARSAYILAN_ANTRENMAN,
    '2026-12-11',
    '2026-12-11'
  );
  assert.equal(virtuals.length, 1);
  assert.equal(isWorkoutPin(virtuals[0]), true);
  assert.equal(calendarDisplayTitle(virtuals[0]), 'Push');
  assert.equal(calendarDisplayDescription(virtuals[0]), '');

  const prefixedWorkout = {
    id: 'w-1',
    baslik: '🏋️ Antrenman · Pull · 19:00',
    not: '6 egzersiz',
    etiketler: ['antrenman'],
  } as unknown as PinItem;
  assert.equal(calendarDisplayTitle(prefixedWorkout), 'Pull');
  assert.equal(calendarDisplayDescription(prefixedWorkout), '');

  const normalPin = {
    id: 'n-1',
    baslik: 'Algoritma Vizesi',
    not: 'Salon B2',
    etiketler: ['okul/vize'],
  } as unknown as PinItem;
  assert.equal(calendarDisplayTitle(normalPin), 'Algoritma Vizesi');
  assert.equal(calendarDisplayDescription(normalPin), 'Salon B2');
  console.log('✓ Test 5: calendarDisplayTitle ve açıklama filtresi passed');
}

// 6. Asistan boş saat hesabı antrenman saatlerini dolu sayar
{
  const fridayBusy = computeBusySlots([], '2026-12-11', VARSAYILAN_ANTRENMAN);
  assert.deepEqual(fridayBusy, [
    { baslik: 'Push', bas: 19 * 60, bit: 19 * 60 + 75 },
  ]);

  const nowMorningMs = Date.parse('2026-12-11T18:00:00+03:00');
  const days = scheduleProgramDays(
    [
      {
        tarih: '2026-12-11',
        gun_adi: 'Cuma',
        odak: 'Test',
        gorevler: [
          {
            id: 't1',
            baslik: 'Akşam okuma',
            kategori: 'teknik',
            dakika: 60,
            aciklama: '',
            durum: 'bekliyor',
          },
        ],
      },
    ],
    [],
    nowMorningMs,
    { workoutProgram: VARSAYILAN_ANTRENMAN }
  );
  // 18:15 + 60 = 19:15, 19:00-20:15 Push antrenmanıyla çakıştığı için 20:15 sonrası temiz slota (20:30) yerleşmeli
  assert.equal(days[0].gorevler[0].saat, '20:30');
  console.log('✓ Test 6: Asistan boş saat hesabı antrenmanı dolu sayar passed');
}

// 7. 22 haftalık AI Eng programı yardımcıları ve "Saat ver" boş slot seçimi
{
  const baseProg = varsayilanProgram();
  assert.equal(baseProg.haftalar.length, 22);
  assert.equal(baseProg.haftalar.find((h) => h.hafta === 8)?.hafif, true);
  assert.equal(programHaftasi(baseProg, '2026-12-07'), 2);
  assert.equal(programHaftasi(baseProg, '2027-04-26'), 22);

  const week2 = aktifHaftaBul(baseProg, '2026-12-07');
  assert.ok(week2);
  assert.equal(week2!.hafta, 2);
  assert.ok(week2!.maddeler.some((m) => m.tur === 'proje'));

  // haftaIlerlemesi + acikMaddeler
  const partialWeek = {
    ...week2!,
    maddeler: week2!.maddeler.map((m, idx) =>
      idx === 0 ? { ...m, tamamlandi: true } : m
    ),
  };
  assert.deepEqual(haftaIlerlemesi(partialWeek), { bitti: 1, toplam: 4 });
  assert.equal(acikMaddeler(partialWeek).length, 3);

  // yenidenNumarala silme sonrası 1..n numaralar
  const renumbered = yenidenNumarala(baseProg.haftalar.slice(2, 5));
  assert.deepEqual(
    renumbered.map((w) => w.hafta),
    [1, 2, 3]
  );

  // dogrulaUserProgram bozuk -> varsayılan, geçerli düzenlenmiş -> korunur
  const corrupted = dogrulaUserProgram({ haftalar: 'bozuk' });
  assert.equal(corrupted.haftalar.length, 22);

  const editedValid = dogrulaUserProgram({
    surum: 1,
    baslangic_tarihi: '2026-12-07',
    fazlar: [{ baslangic_hafta: 1, bitis_hafta: 1, baslik: 'Özel Faz' }],
    haftalar: [
      {
        id: 'ozel-1',
        hafta: 99,
        baslik: 'Özel Hafta',
        maddeler: [
          {
            id: 'ozel-m1',
            metin: 'Özel çalışma',
            tur: 'calisma',
            tamamlandi: true,
            yetkinlik_id: 'py.temel',
          },
        ],
      },
    ],
  });
  assert.equal(editedValid.haftalar.length, 1);
  assert.equal(editedValid.haftalar[0].hafta, 1);
  assert.equal(editedValid.haftalar[0].maddeler[0].tamamlandi, true);
  assert.equal(editedValid.haftalar[0].maddeler[0].yetkinlik_id, 'py.temel');

  // Saat ver boş slot seçimi (çalışma = 60 dk, proje = 90 dk)
  const fridayEveningMs = Date.parse('2026-12-11T18:00:00+03:00');
  const studyItem = week2!.maddeler[0];
  const projectItem = week2!.maddeler.find((m) => m.tur === 'proje')!;
  assert.equal(maddeSuresiDk(studyItem), 60);
  assert.equal(maddeSuresiDk(projectItem), 90);

  const slotSaat = findFirstFreeSlotForProgramItem(
    [],
    VARSAYILAN_ANTRENMAN,
    '2026-12-11',
    maddeSuresiDk(projectItem),
    fridayEveningMs
  );
  // 18:15 + 90 dk -> 19:45, 19:00-20:15 Push ile çakıştığı için 20:30'a yerleşir
  assert.equal(slotSaat, '20:30');
  const createdStudyPin = programItemToPin(studyItem, week2!, '2026-12-11', slotSaat);
  const createdProjectPin = programItemToPin(projectItem, week2!, '2026-12-11', slotSaat);
  assert.deepEqual(createdStudyPin.etiketler, ['ai-eng/calisma']);
  assert.deepEqual(createdProjectPin.etiketler, ['ai-eng/proje']);
  assert.equal(createdStudyPin.ai_eng_item_id, studyItem.id);
  assert.equal(createdProjectPin.zaman.baslangic, '2026-12-11T20:30:00+03:00');
  console.log('✓ Test 7: 22 haftalık program, yenidenNumarala, doğrulama ve Saat ver passed');
}

// 8. Takvim maskelemesi: ai-eng/proje -> "Proje geliştirme", ai-eng/* & mentor/* -> "AI Eng."
{
  const projePin = {
    id: 'ai-p1',
    baslik: 'Kendi mikro tokenizer kodunu yaz',
    not: 'Hafta 9: Tokenizer ve demo',
    etiketler: ['ai-eng/proje'],
  } as unknown as PinItem;
  assert.equal(calendarDisplayTitle(projePin), 'Proje geliştirme');
  assert.equal(calendarDisplayDescription(projePin), '');

  const calismaPin = {
    id: 'ai-c1',
    baslik: 'Karpathy micrograd videosu 1. yarı',
    not: 'Hafta 1',
    etiketler: ['ai-eng/calisma'],
  } as unknown as PinItem;
  assert.equal(calendarDisplayTitle(calismaPin), 'AI Eng.');
  assert.equal(calendarDisplayDescription(calismaPin), '');

  const mentorPin = {
    id: 'm-c1',
    baslik: 'Attention mekanizması tekrar',
    not: 'Detaylı not',
    etiketler: ['mentor/teknik'],
  } as unknown as PinItem;
  assert.equal(calendarDisplayTitle(mentorPin), 'AI Eng.');
  assert.equal(calendarDisplayDescription(mentorPin), '');
  console.log('✓ Test 8: AI Eng & Mentor takvim başlık/açıklama maskelemesi passed');
}

// 9. Yetkinlik Haritası ilerleme yüzdesi (0=0, 1=0.5, 2=1)
{
  const yState = varsayilanYetkinlikDurumu();
  assert.equal(yetkinlikGenelIlerleme(yState).yuzde, 0);

  const totalBuiltIn = YETKINLIKLER.reduce((sum, a) => sum + a.i.length, 0);
  // 2 tamam (+2), 2 öğreniyorum (+1) => toplam puan 3
  const ids = YETKINLIKLER[0].i.map((entry) => `${YETKINLIKLER[0].id}.${entry[0]}`);
  yState.durumlar[ids[0]] = 2;
  yState.durumlar[ids[1]] = 2;
  yState.durumlar[ids[2]] = 1;
  yState.durumlar[ids[3]] = 1;

  const progress = yetkinlikGenelIlerleme(yState);
  assert.equal(progress.toplam, totalBuiltIn);
  assert.equal(progress.puan, 3);
  assert.equal(progress.tamamSayisi, 2);
  assert.equal(progress.ogreniyorumSayisi, 2);
  assert.equal(progress.yuzde, Math.round((3 / totalBuiltIn) * 100));
  console.log('✓ Test 9: Yetkinlik haritası ilerleme hesabı passed');
}

console.log('--- All 9 Workout, AI Eng Program & Yetkinlik Tests Passed! ---');
