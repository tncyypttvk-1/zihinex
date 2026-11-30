import assert from 'node:assert/strict';
import {
  buildReminderHistoryKey,
  computeItemCountdown,
  createDefaultCountdownConfig,
  formatCountdownTitleWithLabel,
  formatYaklasanlarSummary,
  getActiveCountdowns,
  getCountdown,
  getCountdownProgress,
  getStrictlyActiveCountdowns,
  groupCountdownsForYaklasanlar,
  isCountdownVisibleInStrip,
  parseReminderHistoryKey,
  updateCountdownState,
} from './countdown';
import { PinItem } from '../types/zihinex';

// Reference time from Aşama A Madde 5: now = 25 Eki 2026 17:30 (Europe/Istanbul, +03:00)
const NOW_ISO = '2026-10-25T17:30:00+03:00';

function createMockRecurringPin(overrides?: Partial<PinItem>): PinItem {
  return {
    id: 'pin-rec-1',
    tip: 'gorev',
    emoji: '🏃',
    baslik: 'Salı Koşusu',
    durum: 'aktif',
    olusturma: '2026-10-20T10:00:00+03:00',
    guncelleme: '2026-10-20T10:00:00+03:00',
    tamamlanma: null,
    zaman: {
      baslangic: '2026-10-20T18:00:00+03:00',
      bitis: '2026-10-20T19:00:00+03:00',
      tum_gun: false,
    },
    konum: {
      tur: 'fiziksel',
      metin: 'Moda Sahili',
      koordinat: { lat: 40.98, lng: 29.02 },
    },
    kisiler: [],
    etiketler: ['spor'],
    oncelik: 'P2',
    not: '',
    not_bloklari: [],
    fotograflar: [],
    geri_sayim: {
      goster: true,
      baslangic: '2026-10-20T10:00:00+03:00',
    },
    countdown: createDefaultCountdownConfig(
      true,
      '2026-10-20T10:00:00+03:00'
    ),
    hatirlatma_dk: 15,
    tekrar: {
      siklik: 'haftalik',
      rrule: 'FREQ=WEEKLY;BYDAY=TU',
    },
    rrule: 'FREQ=WEEKLY;BYDAY=TU',
    tekrar_istisnalari: {},
    ham_metin: null,
    kaynak: 'palet',
    ...overrides,
  } as PinItem;
}

interface TestCase {
  name: string;
  fn: () => void;
}

const tests: TestCase[] = [
  {
    name: '1. hedef 6 Kas 10:00 -> "12 gün", neutral',
    fn: () => {
      const res = getCountdown(NOW_ISO, '2026-11-06T10:00:00+03:00');
      assert.equal(res.label, '12 gün');
      assert.equal(res.tone, 'neutral');
      assert.equal(res.state, 'upcoming');
    },
  },
  {
    name: '2. hedef 2 Kas 10:00 -> "8 gün", neutral',
    fn: () => {
      const res = getCountdown(NOW_ISO, '2026-11-02T10:00:00+03:00');
      assert.equal(res.label, '8 gün');
      assert.equal(res.tone, 'neutral');
      assert.equal(res.state, 'upcoming');
    },
  },
  {
    name: '3. hedef 1 Kas 10:00 -> "7 gün", warning',
    fn: () => {
      const res = getCountdown(NOW_ISO, '2026-11-01T10:00:00+03:00');
      assert.equal(res.label, '7 gün');
      assert.equal(res.tone, 'warning');
      assert.equal(res.state, 'upcoming');
    },
  },
  {
    name: '4. hedef 26 Eki 17:30 (tam 24 saat) -> "1 gün", warning',
    fn: () => {
      const res = getCountdown(NOW_ISO, '2026-10-26T17:30:00+03:00');
      assert.equal(res.label, '1 gün');
      assert.equal(res.tone, 'warning');
      assert.equal(res.state, 'upcoming');
    },
  },
  {
    name: '5. hedef 26 Eki 07:30 -> "14 saat", critical',
    fn: () => {
      const res = getCountdown(NOW_ISO, '2026-10-26T07:30:00+03:00');
      assert.equal(res.label, '14 saat');
      assert.equal(res.tone, 'critical');
      assert.equal(res.state, 'upcoming');
    },
  },
  {
    name: '6. hedef 25 Eki 18:15 -> "45 dk", critical',
    fn: () => {
      const res = getCountdown(NOW_ISO, '2026-10-25T18:15:00+03:00');
      assert.equal(res.label, '45 dk');
      assert.equal(res.tone, 'critical');
      assert.equal(res.state, 'upcoming');
    },
  },
  {
    name: '6b. kalan < 1 dk -> "<1 dk", critical',
    fn: () => {
      const res = getCountdown(NOW_ISO, '2026-10-25T17:30:30+03:00');
      assert.equal(res.label, '<1 dk');
      assert.equal(res.tone, 'critical');
      assert.equal(res.state, 'upcoming');
    },
  },
  {
    name: '7. etkinlik 17:00–19:00 -> "Şu an", critical',
    fn: () => {
      const res = getCountdown(
        NOW_ISO,
        '2026-10-25T17:00:00+03:00',
        '2026-10-25T19:00:00+03:00'
      );
      assert.equal(res.label, 'Şu an');
      assert.equal(res.tone, 'critical');
      assert.equal(res.state, 'ongoing');
    },
  },
  {
    name: '8. tekrarsız, bitişi 23 Eki 18:00 -> "Geçti" ve şeritte görünür (47,5 saat)',
    fn: () => {
      const startIso = '2026-10-23T16:00:00+03:00';
      const endIso = '2026-10-23T18:00:00+03:00';
      const res = getCountdown(NOW_ISO, startIso, endIso);
      assert.equal(res.label, 'Geçti');
      assert.equal(res.tone, 'past');
      assert.equal(res.state, 'past');
      assert.equal(
        isCountdownVisibleInStrip(NOW_ISO, startIso, endIso, false),
        true
      );
    },
  },
  {
    name: '9. tekrarsız, bitişi 23 Eki 17:00 -> şeritte görünmez (48,5 saat)',
    fn: () => {
      const startIso = '2026-10-23T15:00:00+03:00';
      const endIso = '2026-10-23T17:00:00+03:00';
      const res = getCountdown(NOW_ISO, startIso, endIso);
      assert.equal(res.label, 'Geçti');
      assert.equal(res.tone, 'past');
      assert.equal(
        isCountdownVisibleInStrip(NOW_ISO, startIso, endIso, false),
        false
      );
    },
  },
  {
    name: '10. İlerleme çubuğu: (now - startedAt) / (startAt - startedAt) 0–100 arasında ve hedef değişince startedAt korunur',
    fn: () => {
      const startedAt = '2026-10-20T17:30:00+03:00';
      const startAt1 = '2026-10-30T17:30:00+03:00'; // 10 days total, 5 days elapsed -> 50%
      assert.equal(getCountdownProgress(NOW_ISO, startedAt, startAt1), 50);

      const updatedCfg = updateCountdownState(
        {
          enabled: true,
          startedAt,
          reminders: {
            week: true,
            threeDays: true,
            oneDay: true,
            morning: true,
            oneHour: true,
            dailyLast7: false,
          },
          morningTime: '08:00',
        },
        true,
        '2026-10-25T17:30:00+03:00'
      );
      assert.equal(updatedCfg.startedAt, startedAt);
      const startAt2 = '2026-11-09T17:30:00+03:00'; // 20 days total, 5 days elapsed -> 25%
      assert.equal(
        getCountdownProgress(NOW_ISO, updatedCfg.startedAt, startAt2),
        25
      );
    },
  },
  {
    name: '11. Başlık formatı Türkçe ek kullanmadan "İstatistik Vizesi: 12 gün" üretir',
    fn: () => {
      assert.equal(
        formatCountdownTitleWithLabel('İstatistik Vizesi', '12 gün'),
        'İstatistik Vizesi: 12 gün'
      );
    },
  },
  {
    name: '12. Aşama B (Madde 6): Tekrarlayan kayıtta bir tekrar sürerken "Şu an", biter bitmez ("Geçti" olmadan) hemen sonraki tekrara geçer',
    fn: () => {
      const pin = createMockRecurringPin();
      const duringMs = new Date('2026-10-27T18:30:00+03:00').getTime();
      const cDuring = computeItemCountdown(pin, duringMs);
      assert.ok(cDuring);
      assert.equal(cDuring.label, 'Şu an');
      assert.equal(cDuring.tone, 'critical');
      assert.equal(cDuring.pureState, 'ongoing');
      assert.equal(cDuring.targetStartIso, '2026-10-27T18:00:00+03:00');

      const justEndedMs = new Date('2026-10-27T19:00:00+03:00').getTime();
      const cAfter = computeItemCountdown(pin, justEndedMs);
      assert.ok(cAfter);
      assert.equal(cAfter.targetStartIso, '2026-11-03T18:00:00+03:00');
      assert.equal(cAfter.label, '7 gün');
      assert.equal(cAfter.tone, 'warning');
      assert.notEqual(cAfter.pureState, 'past');
    },
  },
  {
    name: '13. Aşama B (Madde 6): Seri başına TEK sayaç döndürülür',
    fn: () => {
      const master = createMockRecurringPin();
      const virtualClone1: PinItem = {
        ...master,
        id: 'pin-rec-1-occ-1',
        _orijinal_pin_id: master.id,
        _tekrar_tarihi: '2026-10-27',
      };
      const virtualClone2: PinItem = {
        ...master,
        id: 'pin-rec-1-occ-2',
        _orijinal_pin_id: master.id,
        _tekrar_tarihi: '2026-11-03',
      };
      const active = getActiveCountdowns(
        [master, virtualClone1, virtualClone2],
        new Date(NOW_ISO).getTime()
      );
      assert.equal(active.length, 1);
      assert.equal(active[0].targetStartIso, '2026-10-27T18:00:00+03:00');
      assert.equal(active[0].label, '2 gün');
    },
  },
  {
    name: '14. Aşama B (Madde 7): "Bu seferlik atla" (durum: "atlandı") ile atlanan tekrar sayaçta da atlanır',
    fn: () => {
      const pinWithSkippedTuesday = createMockRecurringPin({
        tekrar_istisnalari: {
          '2026-10-27': { durum: 'atlandı' },
        },
      });
      const c = computeItemCountdown(
        pinWithSkippedTuesday,
        new Date(NOW_ISO).getTime()
      );
      assert.ok(c);
      assert.equal(c.targetStartIso, '2026-11-03T18:00:00+03:00');
      assert.equal(c.label, '9 gün');
      assert.equal(c.tone, 'neutral');
    },
  },
  {
    name: '15. Aşama B (Madde 8): Hatırlatma geçmişi anahtarı "${kayıtId} | ${tekrarBaşlangıçISO} | ${hatırlatmaTürü}" formatındadır',
    fn: () => {
      const key = buildReminderHistoryKey(
        'pin-rec-1',
        '2026-10-27T18:00:00+03:00',
        'oneDay'
      );
      assert.equal(key, 'pin-rec-1 | 2026-10-27T18:00:00+03:00 | oneDay');
      const parsed = parseReminderHistoryKey(key);
      assert.deepEqual(parsed, {
        recordId: 'pin-rec-1',
        occurrenceStartAtIso: '2026-10-27T18:00:00+03:00',
        reminderType: 'oneDay',
      });
    },
  },
  {
    name: '16. Tüm gün tek günlük (start 26 Eki, endExclusive 27 Eki): 25 Eki -> "Yarın", 26 Eki -> "Bugün", 27 Eki 00:00 -> "Geçti"',
    fn: () => {
      const startIso = '2026-10-26T00:00:00+03:00';
      const endExclusiveIso = '2026-10-27T00:00:00+03:00';

      // 25 Eki 17:30 (1 takvim günü önce) -> "Yarın", warning
      const resDayBefore = getCountdown(
        '2026-10-25T17:30:00+03:00',
        startIso,
        endExclusiveIso,
        true
      );
      assert.equal(resDayBefore.label, 'Yarın');
      assert.equal(resDayBefore.tone, 'warning');
      assert.equal(resDayBefore.state, 'upcoming');

      // 26 Eki 14:00 (etkinlik günü) -> "Bugün", critical, ongoing
      const resDuring = getCountdown(
        '2026-10-26T14:00:00+03:00',
        startIso,
        endExclusiveIso,
        true
      );
      assert.equal(resDuring.label, 'Bugün');
      assert.equal(resDuring.tone, 'critical');
      assert.equal(resDuring.state, 'ongoing');

      // 27 Eki 00:00 (endExclusive anı) -> "Geçti", past
      const resAtEnd = getCountdown(
        '2026-10-27T00:00:00+03:00',
        startIso,
        endExclusiveIso,
        true
      );
      assert.equal(resAtEnd.label, 'Geçti');
      assert.equal(resAtEnd.tone, 'past');
      assert.equal(resAtEnd.state, 'past');

      // 48 saat görünürlük: 28 Eki 23:59'da görünür, 29 Eki 00:01'de görünmez
      assert.equal(
        isCountdownVisibleInStrip(
          '2026-10-28T23:59:00+03:00',
          startIso,
          endExclusiveIso,
          false,
          true
        ),
        true
      );
      assert.equal(
        isCountdownVisibleInStrip(
          '2026-10-29T00:01:00+03:00',
          startIso,
          endExclusiveIso,
          false,
          true
        ),
        false
      );
    },
  },
  {
    name: '17. Tüm gün çok günlü (start 25 Eki, endExclusive 28 Eki): 25–27 Eki "Bugün", 28 Eki 00:00 "Geçti"',
    fn: () => {
      const startIso = '2026-10-25T00:00:00+03:00';
      const endExclusiveIso = '2026-10-28T00:00:00+03:00';

      for (const d of [
        '2026-10-25T09:00:00+03:00',
        '2026-10-26T12:00:00+03:00',
        '2026-10-27T23:59:00+03:00',
      ]) {
        const r = getCountdown(d, startIso, endExclusiveIso, true);
        assert.equal(r.label, 'Bugün');
        assert.equal(r.tone, 'critical');
        assert.equal(r.state, 'ongoing');
      }

      const rEnd = getCountdown(
        '2026-10-28T00:00:00+03:00',
        startIso,
        endExclusiveIso,
        true
      );
      assert.equal(rEnd.label, 'Geçti');
      assert.equal(rEnd.tone, 'past');
      assert.equal(rEnd.state, 'past');
    },
  },
  {
    name: '18. Göreli gruplar ("7 gün içinde", "30 gün içinde", "Daha sonra", "Yeni geçenler") ve "Geçti" olanların aktif sayıya dahil edilmemesi',
    fn: () => {
      const nowMs = new Date(NOW_ISO).getTime();
      const makePin = (
        id: string,
        baslik: string,
        startIso: string,
        endIso: string | null = null,
        tumGun = false
      ): PinItem => ({
        ...createMockRecurringPin({
          id,
          baslik,
          tekrar: null,
          rrule: null,
          zaman: {
            baslangic: startIso,
            bitis: endIso,
            tum_gun: tumGun,
          },
        }),
      });

      const pins: PinItem[] = [
        // Ongoing today -> "7 gün içinde"
        makePin(
          'p-ongoing',
          'Devam Eden Etkinlik',
          '2026-10-25T17:00:00+03:00',
          '2026-10-25T19:00:00+03:00'
        ),
        // 4 Nov (10 days) -> "30 gün içinde"
        makePin('p-10d', 'Bootcamp', '2026-11-04T00:00:00+03:00', '2026-11-05T00:00:00+03:00', true),
        // 5 Dec (41 days) -> "Daha sonra"
        makePin('p-41d', 'Final Sınavı', '2026-12-05T10:00:00+03:00'),
        // Past within 48h -> "Yeni geçenler"
        makePin(
          'p-past',
          'Dünkü Toplantı',
          '2026-10-24T10:00:00+03:00',
          '2026-10-24T11:00:00+03:00'
        ),
      ];

      const allVisible = getActiveCountdowns(pins, nowMs);
      assert.equal(allVisible.length, 4);

      // Strictly active excludes "Geçti"
      const strictlyActive = getStrictlyActiveCountdowns(allVisible);
      assert.equal(strictlyActive.length, 3);
      assert.equal(
        strictlyActive.some((c) => c.pureState === 'past'),
        false
      );

      // Summary text uses strictly active count (3)
      const summary = formatYaklasanlarSummary(allVisible);
      assert.equal(summary, '3 aktif sayaç · en yakını şu an');

      const groups = groupCountdownsForYaklasanlar(allVisible, nowMs);
      assert.deepEqual(
        groups.map((g) => g.title),
        ['7 gün içinde', '30 gün içinde', 'Daha sonra', 'Yeni geçenler']
      );
      assert.equal(groups[0].items[0].pin.id, 'p-ongoing');
      assert.equal(groups[1].items[0].pin.id, 'p-10d');
      assert.equal(groups[2].items[0].pin.id, 'p-41d');
      assert.equal(groups[3].items[0].pin.id, 'p-past');
    },
  },
];

let passed = 0;
for (const t of tests) {
  t.fn();
  passed += 1;
  console.log(`✓ ${t.name}`);
}
console.log(`\nTüm countdown.test.ts testleri başarıyla geçti (${passed}/${tests.length}).`);


