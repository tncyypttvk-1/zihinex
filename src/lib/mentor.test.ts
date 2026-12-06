import assert from 'node:assert/strict';
import {
  DEFAULT_MENTOR_STATE,
  computeBusySlots,
  deterministicMentorPlan,
  getCurrentPhase,
  getMentorWeek,
  buildMentorPayload,
  getWeekPlan,
  mentorTaskToPin,
  normalizeMentorState,
  sanitizeMentorPlan,
  scheduleMentorTasks,
} from './mentor';
import { PinItem } from '../types/zihinex';
import { MENTOR_HAFTALAR, MENTOR_PROJELER, openItemsOfWeek, taskKey, weekProgress, weekRangeLabel, weekStartDate } from './mentorProgram';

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

// Test 7: haftalık program Nisan sonuna kadar kesintisiz, her proje bir teslim haftasına bağlı
{
  assert.equal(MENTOR_HAFTALAR.length, 22);
  MENTOR_HAFTALAR.forEach((h, i) => assert.equal(h.hafta, i + 1));
  assert.equal(weekStartDate('2026-11-30', 2), '2026-12-07');
  assert.equal(weekStartDate('2026-11-30', 22), '2027-04-26');
  assert.equal(weekRangeLabel('2026-11-30', 22), '26 Nis – 2 May');
  for (const p of MENTOR_PROJELER) assert.ok(MENTOR_HAFTALAR[p.bitis_hafta - 1].proje, `${p.ad} teslim haftasında proje adımı yok`);
  const last = DEFAULT_MENTOR_STATE.fazlar[DEFAULT_MENTOR_STATE.fazlar.length - 1];
  assert.equal(last.bitis_hafta, 22);
  assert.equal(getWeekPlan(DEFAULT_MENTOR_STATE, '2026-12-09')?.hafta, 2);
  console.log('✓ Test 7: haftalık program yapısı passed');
}

// Test 8: tamamlanma, açık maddeler ve eski durumun taşınması
{
  const w = MENTOR_HAFTALAR[1];
  const done = { [taskKey(2, 'p')]: true, [taskKey(2, 0)]: true };
  assert.deepEqual(weekProgress(w, done), { bitti: 2, toplam: w.gorevler.length + 1 });
  const open = openItemsOfWeek(w, done);
  assert.equal(open.length, w.gorevler.length - 1);
  assert.ok(!open.some((m) => m.startsWith('Proje:')));
  assert.ok(openItemsOfWeek(w, {})[0].startsWith('Proje:'));

  const old = { ...DEFAULT_MENTOR_STATE, fazlar: [DEFAULT_MENTOR_STATE.fazlar[0]], hayat_notlari: [{ tarih: '2026-12-01', metin: 'vize' }] } as any;
  delete old.plan_surumu;
  delete old.haftalar;
  delete old.tamamlanan;
  const migrated = normalizeMentorState(old);
  assert.equal(migrated.fazlar.length, 5);
  assert.equal(migrated.haftalar.length, 22);
  assert.deepEqual(migrated.tamamlanan, {});
  assert.equal(migrated.hayat_notlari.length, 1);
  const kept = normalizeMentorState({ ...DEFAULT_MENTOR_STATE, tamamlanan: { '2:0': true } });
  assert.equal(kept.tamamlanan['2:0'], true);
  assert.equal(normalizeMentorState(null).haftalar.length, 22);
  console.log('✓ Test 8: tamamlanma ve taşıma passed');
}

// Test 9: istek ve yerel plan bu haftanın programını kullanır
{
  const st = { ...DEFAULT_MENTOR_STATE, tamamlanan: { [taskKey(2, 'p')]: true } };
  const nowMs = Date.parse('2026-12-08T09:00:00+03:00');
  const payload = buildMentorPayload(st, [], [], nowMs);
  assert.equal(payload.hafta, 2);
  assert.equal(payload.bu_hafta?.baslik, MENTOR_HAFTALAR[1].baslik);
  assert.equal(payload.bu_hafta?.acik_maddeler[0], MENTOR_HAFTALAR[1].gorevler[0]);
  const plan = deterministicMentorPlan(DEFAULT_MENTOR_STATE, '2026-12-08', [], 9 * 60);
  assert.ok(plan.gorevler[0].baslik.startsWith('Proje:'));
  assert.equal(plan.gorevler[0].kategori, 'proje');
  const hafif = deterministicMentorPlan(DEFAULT_MENTOR_STATE, '2027-01-19', [], 9 * 60);
  assert.ok(hafif.gorevler[0].dakika <= 45);
  console.log('✓ Test 9: haftalık program plana yansıyor passed');
}

console.log('--- All 9 Mentor Tests Passed Successfully! ---');
