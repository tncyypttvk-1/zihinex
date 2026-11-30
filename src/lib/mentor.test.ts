import assert from 'node:assert/strict';
import {
  DEFAULT_MENTOR_STATE,
  computeBusySlots,
  deterministicMentorPlan,
  getCurrentPhase,
  getMentorWeek,
  mentorTaskToPin,
  sanitizeMentorPlan,
  scheduleMentorTasks,
} from './mentor';
import { PinItem } from '../types/zihinex';

console.log('--- Running Mentor Tests (node:assert) ---');

const bootcampPin = {
  baslik: 'Data Engineering Bootcamp',
  durum: 'aktif',
  zaman: { baslangic: '2026-11-30T16:00:00+03:00', bitis: '2026-11-30T20:00:00+03:00', tum_gun: false },
} as unknown as PinItem;

// Test 1: hafta ve faz hesabı
{
  assert.equal(getMentorWeek(DEFAULT_MENTOR_STATE, '2026-11-30'), 1);
  assert.equal(getMentorWeek(DEFAULT_MENTOR_STATE, '2026-12-07'), 2);
  assert.equal(getMentorWeek(DEFAULT_MENTOR_STATE, '2027-01-04'), 6);
  assert.equal(getCurrentPhase(DEFAULT_MENTOR_STATE, '2027-01-04')?.baslik, 'Transformer ve yazılım mühendisliği');
  console.log('✓ Test 1: hafta ve faz hesabı passed');
}

// Test 2: dolu saatler yalnızca bugünün saatli kayıtlarından çıkar
{
  const allDay = { ...bootcampPin, baslik: 'Tüm gün', zaman: { baslangic: '2026-11-30T00:00:00+03:00', bitis: null, tum_gun: true } } as PinItem;
  const yesterday = { ...bootcampPin, baslik: 'Dün', zaman: { baslangic: '2026-11-29T10:00:00+03:00', bitis: '2026-11-29T11:00:00+03:00', tum_gun: false } } as PinItem;
  const busy = computeBusySlots([bootcampPin, allDay, yesterday], '2026-11-30');
  assert.deepEqual(busy, [{ baslik: 'Data Engineering Bootcamp', bas: 960, bit: 1200 }]);
  console.log('✓ Test 2: dolu saat hesabı passed');
}

// Test 3: görevler dersle çakışmadan yerleşir, sığmayan saatsiz kalır
{
  const busy = [{ baslik: 'Bootcamp', bas: 960, bit: 1200 }];
  const tasks = scheduleMentorTasks(
    [
      { baslik: 'A', kategori: 'teknik', dakika: 90, aciklama: '' },
      { baslik: 'B', kategori: 'teknik', dakika: 60, aciklama: '' },
      { baslik: 'C', kategori: 'ingilizce', dakika: 120, aciklama: '' },
      { baslik: 'D', kategori: 'ingilizce', dakika: 60, aciklama: '' },
    ],
    busy,
    13 * 60
  );
  assert.equal(tasks[0].saat, '13:00'); // 13:00-14:30
  assert.equal(tasks[1].saat, '14:40'); // 10 dk ara, biter 15:40 < 15:50
  assert.equal(tasks[2].saat, '20:15'); // dersten sonra (20:10 → 20:15)
  assert.equal(tasks[3].saat, null); // 22:25 + 60 dk gün sonunu (23:00) aşar
  const late = scheduleMentorTasks([{ baslik: 'X', kategori: 'teknik', dakika: 90, aciklama: '' }], [], 22 * 60);
  assert.equal(late[0].saat, null);
  console.log('✓ Test 3: boşluklara yerleştirme passed');
}

// Test 4: yerel plan bootcamp gününde yükü azaltır ve tekrar görevi ekler
{
  const busy = computeBusySlots([bootcampPin], '2026-11-30');
  const plan = deterministicMentorPlan(DEFAULT_MENTOR_STATE, '2026-11-30', busy, 9 * 60);
  assert.equal(plan.kaynak, 'yerel');
  assert.equal(plan.gorevler[0].dakika, 45);
  assert.ok(plan.gorevler.some((g) => g.baslik.includes('Bootcamp')));
  assert.ok(plan.gorevler.some((g) => g.kategori === 'ingilizce'));
  for (const g of plan.gorevler) {
    if (!g.saat) continue;
    const [h, m] = g.saat.split(':').map(Number);
    const s = h * 60 + m;
    assert.ok(s + g.dakika <= 950 || s >= 1210, `${g.baslik} dersle çakışıyor`);
  }
  console.log('✓ Test 4: bootcamp günü yerel plan passed');
}

// Test 5: Gemini cevabı temizlenir
{
  const clean = sanitizeMentorPlan(
    {
      odak: 'micrograd',
      mesaj: 'Hadi',
      gorevler: [{ baslik: 'micrograd', kategori: 'bilinmeyen', dakika: '45', aciklama: 'x' }, { baslik: '' }],
      speaking_konusu: 'Why AI?',
      kelimeler: [{ kelime: 'gradient', anlam: 'gradyan', ornek: 'The gradient flows back.' }, 5],
    },
    '2026-11-30'
  );
  assert.ok(clean);
  assert.equal(clean!.gorevler.length, 1);
  assert.equal(clean!.gorevler[0].kategori, 'teknik');
  assert.equal(clean!.gorevler[0].dakika, 45);
  assert.equal(clean!.kelimeler.length, 1);
  assert.equal(sanitizeMentorPlan({ gorevler: [] }, '2026-11-30'), null);
  console.log('✓ Test 5: Gemini cevabı doğrulama passed');
}

// Test 6: mentor görevi Zihinex kaydına dönüşür
{
  const pin = mentorTaskToPin({ baslik: 'micrograd', kategori: 'teknik', dakika: 90, aciklama: 'Video 1', saat: '10:00' }, '2026-11-30');
  assert.equal(pin.tip, 'gorev');
  assert.equal(pin.zaman.baslangic, '2026-11-30T10:00:00+03:00');
  assert.equal(pin.zaman.bitis, '2026-11-30T11:30:00+03:00');
  assert.deepEqual(pin.etiketler, ['mentor/teknik']);
  assert.equal(pin.durum, 'aktif');
  const allDay = mentorTaskToPin({ baslik: 'Kelime', kategori: 'ingilizce', dakika: 15, aciklama: '', saat: null }, '2026-11-30');
  assert.equal(allDay.zaman.tum_gun, true);
  assert.equal(allDay.zaman.bitis, '2026-12-01T00:00:00+03:00');
  console.log('✓ Test 6: görev → kayıt dönüşümü passed');
}

console.log('--- All 6 Mentor Tests Passed Successfully! ---');
