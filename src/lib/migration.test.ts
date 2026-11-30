import assert from 'node:assert/strict';
import { migratePinItem } from './db';
import {
  getDefaultPinColorForType,
  resolvePinColorKey,
} from './formatters';
import {
  determineGoogleAutoPinType,
  mapGoogleColorIdToPinColor,
  mergeGoogleSyncedPin,
} from './googleCalendar';
import { PinItem } from '../types/zihinex';

function createBasePin(overrides: Partial<PinItem> = {}): PinItem {
  return {
    id: 'pin-test-1',
    tip: 'toplanti',
    emoji: '👥',
    baslik: 'Gpt plus aboneliği bitiyor',
    durum: 'aktif',
    olusturma: '2026-10-20T10:00:00+03:00',
    guncelleme: '2026-10-20T10:00:00+03:00',
    tamamlanma: null,
    zaman: {
      baslangic: '2026-11-11T09:00:00+03:00',
      bitis: '2026-11-11T10:00:00+03:00',
      tum_gun: true,
    },
    konum: {
      tur: 'yok',
      metin: '',
    },
    kisiler: [],
    etiketler: ['google-takvim'],
    oncelik: 'P2',
    not: '',
    not_bloklari: [],
    fotograflar: [],
    geri_sayim: {
      goster: true,
      baslangic: '2026-10-20T10:00:00+03:00',
    },
    hatirlatma_dk: 15,
    tekrar: null,
    rrule: null,
    tekrar_istisnalari: {},
    ham_metin: null,
    kaynak: 'google_calendar',
    ...overrides,
  };
}

const tests: Array<{ name: string; fn: () => void }> = [
  {
    name: '1. Eski Google + toplanti + P2 (!p etiketi yok): oncelik null, kaynaklar "auto", katılımcı/link yoksa tür "etkinlik" olarak yeniden belirlenir ve tüm gün sınırları normalize edilir',
    fn: () => {
      const legacyGooglePin = createBasePin({
        dataVersion: undefined,
      });

      const migrated = migratePinItem(legacyGooglePin);
      assert.equal(migrated.dataVersion, 4);
      assert.equal(migrated.typeSource, 'auto');
      assert.equal(migrated.prioritySource, 'auto');
      assert.equal(migrated.oncelik, null);
      // Kayıtlı kisiler: [] ve konum: { tur: 'yok' } bilgisine göre 3. madde uygulanır -> "etkinlik"
      assert.equal(migrated.tip, 'etkinlik');
      // Tüm gün bitişi endExclusive (00:00+03:00, +1 gün) olarak normalize edilir
      assert.equal(migrated.zaman.baslangic, '2026-11-11T00:00:00+03:00');
      assert.equal(migrated.zaman.bitis, '2026-11-12T00:00:00+03:00');
    },
  },
  {
    name: '1b. Eski Google + toplanti + P2 ve katılımcı/link bilgisi hiç kayıtlı değilse: tür değiştirilmez ("toplanti" kalır), bir sonraki Google senkronizasyonunda taze veriyle belirlenir',
    fn: () => {
      const rawWithoutParticipantInfo = {
        ...createBasePin({ dataVersion: undefined }),
        kisiler: undefined,
        konum: undefined,
      };

      const migrated = migratePinItem(rawWithoutParticipantInfo);
      assert.equal(migrated.typeSource, 'auto');
      assert.equal(migrated.prioritySource, 'auto');
      assert.equal(migrated.oncelik, null);
      assert.equal(migrated.tip, 'toplanti');

      // Bir sonraki Google senkronizasyonunda taze veri (katılımcısız, linksiz) geldiğinde:
      const freshFromGoogle: PinItem = {
        ...migrated,
        tip: determineGoogleAutoPinType({ nonSelfAttendeeCount: 0 }),
        emoji: '🗓️',
        oncelik: null,
        typeSource: 'auto',
        prioritySource: 'auto',
      };
      const merged = mergeGoogleSyncedPin(migrated, freshFromGoogle);
      assert.equal(merged.tip, 'etkinlik');
      assert.equal(merged.oncelik, null);
    },
  },
  {
    name: '1c. Eski Google + toplanti + P2 ancak kayıtlı katılımcı veya toplantı linki varsa tür "toplanti" kalır (tüm gün olsa bile)',
    fn: () => {
      const legacyMeetingWithLink = createBasePin({
        dataVersion: undefined,
        konum: {
          tur: 'cevrimici',
          metin: 'Google Meet',
          baglanti_url: 'https://meet.google.com/abc-defg-hij',
        },
      });
      const migrated = migratePinItem(legacyMeetingWithLink);
      assert.equal(migrated.typeSource, 'auto');
      assert.equal(migrated.tip, 'toplanti');
      assert.equal(migrated.oncelik, null);
    },
  },
  {
    name: '2. Google + kullanıcının "sinav" yaptığı kayıt -> "sinav" korunur (typeSource: "user") ve Google re-sync asla ezmez',
    fn: () => {
      const userEditedGooglePin = createBasePin({
        tip: 'sinav',
        emoji: '🎓',
        oncelik: 'P1',
        dataVersion: undefined,
      });

      const migrated = migratePinItem(userEditedGooglePin);
      assert.equal(migrated.tip, 'sinav');
      assert.equal(migrated.oncelik, 'P1');
      assert.equal(migrated.typeSource, 'user');
      assert.equal(migrated.prioritySource, 'user');

      // Google re-sync'te taze veri "etkinlik" ve oncelik: null gelse bile kullanıcı tercihi ezilmez:
      const freshFromGoogle: PinItem = {
        ...migrated,
        tip: 'etkinlik',
        emoji: '🗓️',
        oncelik: null,
        typeSource: 'auto',
        prioritySource: 'auto',
      };
      const merged = mergeGoogleSyncedPin(migrated, freshFromGoogle);
      assert.equal(merged.tip, 'sinav');
      assert.equal(merged.emoji, '🎓');
      assert.equal(merged.oncelik, 'P1');
      assert.equal(merged.typeSource, 'user');
      assert.equal(merged.prioritySource, 'user');
    },
  },
  {
    name: '3. Google + başlıkta "!p1" olan kayıt -> P1 korunur (prioritySource: "tag")',
    fn: () => {
      const taggedGooglePin = createBasePin({
        baslik: 'Proje Teslimi !p1',
        tip: 'toplanti',
        oncelik: 'P1',
        dataVersion: undefined,
      });

      const migrated = migratePinItem(taggedGooglePin);
      assert.equal(migrated.oncelik, 'P1');
      assert.equal(migrated.prioritySource, 'tag');
    },
  },
  {
    name: '4. Google dışı (Zihinex) kayıt -> dokunulmaz (typeSource: "user", prioritySource: "user")',
    fn: () => {
      const localPin = createBasePin({
        kaynak: 'palet',
        etiketler: ['is'],
        tip: 'toplanti',
        oncelik: 'P2',
        dataVersion: undefined,
      });

      const migrated = migratePinItem(localPin);
      assert.equal(migrated.tip, 'toplanti');
      assert.equal(migrated.oncelik, 'P2');
      assert.equal(migrated.typeSource, 'user');
      assert.equal(migrated.prioritySource, 'user');
    },
  },
  {
    name: '5. Varsayılan renk türe göre gelir: Görev → Gri, Toplantı → Mor, Etkinlik → Mavi, Sınav → Yeşil, Mekân → Kahverengi',
    fn: () => {
      assert.equal(getDefaultPinColorForType('gorev'), 'gri');
      assert.equal(getDefaultPinColorForType('toplanti'), 'mor');
      assert.equal(getDefaultPinColorForType('etkinlik'), 'mavi');
      assert.equal(getDefaultPinColorForType('sinav'), 'yesil');
      assert.equal(getDefaultPinColorForType('mekan'), 'kahverengi');

      assert.equal(resolvePinColorKey({ tip: 'sinav', color: null, colorSource: 'auto' }), 'yesil');
      assert.equal(resolvePinColorKey({ tip: 'sinav', color: 'kirmizi', colorSource: 'user' }), 'kirmizi');
    },
  },
  {
    name: '6. Google Calendar colorId eşlemesi ve colorSource: "user" korunumu (migration ve re-sync sırasında asla değişmez)',
    fn: () => {
      assert.equal(mapGoogleColorIdToPinColor('11'), 'kirmizi');
      assert.equal(mapGoogleColorIdToPinColor('5'), 'sari');
      assert.equal(mapGoogleColorIdToPinColor('2'), 'yesil');
      assert.equal(mapGoogleColorIdToPinColor('7'), 'mavi');
      assert.equal(mapGoogleColorIdToPinColor(undefined), null);

      const userColoredGooglePin = migratePinItem(
        createBasePin({
          color: 'pembe',
          colorSource: 'user',
          dataVersion: undefined,
        })
      );
      assert.equal(userColoredGooglePin.color, 'pembe');
      assert.equal(userColoredGooglePin.colorSource, 'user');

      // Google re-sync farklı bir colorId ("mavi") getirse bile kullanıcının seçtiği "pembe" korunur:
      const freshFromGoogle: PinItem = {
        ...userColoredGooglePin,
        color: 'mavi',
        colorSource: 'auto',
      };
      const merged = mergeGoogleSyncedPin(userColoredGooglePin, freshFromGoogle);
      assert.equal(merged.color, 'pembe');
      assert.equal(merged.colorSource, 'user');
    },
  },
];

let passed = 0;
for (const t of tests) {
  t.fn();
  passed += 1;
  console.log(`✓ ${t.name}`);
}
console.log(`\nTüm migration.test.ts testleri başarıyla geçti (${passed}/${tests.length}).`);

