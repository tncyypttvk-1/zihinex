import assert from 'node:assert/strict';
import { deterministicParseTurkishCommand } from './parser';

const SIMDI_ISO = '2026-10-25T14:00:00+03:00'; // Sunday

console.log('--- Running Turkish Parser Tests (node:assert) ---');

// Test 1: "Her salı 18'de spor Moda'da #spor"
{
  const out = deterministicParseTurkishCommand(
    "Her salı 18'de spor Moda'da #spor",
    SIMDI_ISO
  );
  assert.equal(out.rrule, 'FREQ=WEEKLY;BYDAY=TU');
  assert.equal(out.baslangic, '2026-10-27T18:00:00+03:00');
  assert.equal(out.baslik, 'Spor');
  assert.equal(out.konum_turu, 'fiziksel');
  assert.deepEqual(out.etiketler, ['spor']);
  console.log('✓ Test 1: Her salı 18\'de spor Moda\'da #spor passed');
}

// Test 2: "Her salı ve perşembe 18:00 Kadıköy Moda'da koşu, aralık sonuna kadar #sağlık"
{
  const out = deterministicParseTurkishCommand(
    "Her salı ve perşembe 18:00 Kadıköy Moda'da koşu, aralık sonuna kadar #sağlık",
    SIMDI_ISO
  );
  assert.equal(out.rrule, 'FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T235959Z');
  assert.equal(out.baslangic, '2026-10-27T18:00:00+03:00');
  console.log('✓ Test 2: Her salı ve perşembe aralık sonuna kadar passed');
}

// Test 3: "Hafta içi her gün 09:00 standup #iş"
{
  const out = deterministicParseTurkishCommand(
    'Hafta içi her gün 09:00 standup #iş',
    SIMDI_ISO
  );
  assert.equal(out.rrule, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
  console.log('✓ Test 3: Hafta içi her gün 09:00 standup #iş passed');
}

// Test 4: "Her ayın ilk pazartesisi 10:00 aylık değerlendirme"
{
  const out = deterministicParseTurkishCommand(
    'Her ayın ilk pazartesisi 10:00 aylık değerlendirme',
    SIMDI_ISO
  );
  assert.equal(out.rrule, 'FREQ=MONTHLY;BYDAY=1MO');
  console.log('✓ Test 4: Her ayın ilk pazartesisi 10:00 aylık değerlendirme passed');
}

// Test 5: "Öbür gün 10:00 Boğaziçi Üniversitesi'nde vize sınavı"
{
  const out = deterministicParseTurkishCommand(
    "Öbür gün 10:00 Boğaziçi Üniversitesi'nde vize sınavı",
    SIMDI_ISO
  );
  assert.equal(out.baslangic, '2026-10-27T10:00:00+03:00');
  assert.equal(out.tip, 'sinav');
  console.log('✓ Test 5: Öbür gün 10:00 vize sınavı passed');
}

// Test 6: "Çarşamba 14:00-15:30 Zoom üzerinden müşteri sunumu"
{
  const out = deterministicParseTurkishCommand(
    'Çarşamba 14:00-15:30 Zoom üzerinden müşteri sunumu',
    SIMDI_ISO
  );
  assert.equal(out.baslangic, '2026-10-28T14:00:00+03:00');
  assert.equal(out.bitis, '2026-10-28T15:30:00+03:00');
  assert.equal(out.konum_turu, 'cevrimici');
  console.log('✓ Test 6: Çarşamba 14:00-15:30 Zoom üzerinden müşteri sunumu passed');
}

// Test 7: "Yarın 14:30 Beşiktaş Meydanı'nda Pelin ile toplantı #proje !acil"
{
  const out = deterministicParseTurkishCommand(
    "Yarın 14:30 Beşiktaş Meydanı'nda Pelin ile toplantı #proje !acil",
    SIMDI_ISO
  );
  assert.equal(out.rrule, null);
  assert.deepEqual(out.kisiler, ['Pelin']);
  assert.equal(out.oncelik, 'P1');
  console.log('✓ Test 7: Yarın 14:30 Beşiktaş Meydanı Pelin ile toplantı passed');
}

// Test 8: "3 ay boyunca her salı A dersi"
{
  const out = deterministicParseTurkishCommand(
    '3 ay boyunca her salı A dersi',
    SIMDI_ISO
  );
  assert.equal(out.rrule, 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270125T235959Z');
  assert.equal(out.baslangic, '2026-10-27T09:00:00+03:00');
  assert.equal(out.baslik, 'A dersi');
  console.log('✓ Test 8: 3 ay boyunca her salı A dersi passed');
}

// Test 9: AI Schedule Assistant fallback
{
  const { deterministicScheduleFallback } = await import('./aiAssistant.ts');
  const res = deterministicScheduleFallback(
    '3 ay boyunca her salı 10:00-12:00 A dersi',
    SIMDI_ISO
  );
  assert.ok(res.items.length >= 1);
  const it = res.items[0];
  assert.equal(it.baslik, 'A dersi');
  assert.ok(it.rrule?.includes('FREQ=WEEKLY;BYDAY=TU'));
  assert.ok(it.rrule?.includes('UNTIL='));
  assert.ok(it.ozet.includes('Gri Çip'));
  console.log('✓ Test 9: AI Schedule Assistant fallback passed');
}

console.log('--- All 9 Parser & AI Assistant Tests Passed Successfully! ---');

