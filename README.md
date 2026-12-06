# Zihinex — Konumsal Görev, Takvim, Canlı Geri Sayım ve Not Uygulaması

**Zihinex**; görevlerinizi, toplantılarınızı, mekân notlarınızı ve takvim olaylarınızı İstanbul odaklı sade bir harita, etkileşimli takvim ve canlı geri sayım paneli üzerinde birleştiren, Notion estetiğinde sakin ve profesyonel bir Türkçe çalışma alanıdır.

---

## Temel Özellikler

- **Komut Paleti (`Ctrl+K` / `⌘K` ve `Alt+Z` / `⌥Z`)**: Doğal Türkçe cümleleri (*"Yarın 14:30 Beşiktaş Meydanı'nda Pelin ile toplantı #proje !acil"*) yapay zekâ (`gemini-3.8-flash`) ve Google Maps Platform Places API (New) ile ayrıştırır. Kaydetmeden önce interaktif rozetlerle düzenleme veya `Shift+Enter` ile Gelen Kutusu'na gönderme imkânı sunar.
- **Konumsal Harita Görünümü**: Google Maps JavaScript API (`@vis.gl/react-google-maps`) üzerinde özel SVG işaretçiler, `[[pin:<id>]]` not bağlantıları için kesikli `Polyline` çizgileri ve İstanbul mekân araması.
- **Bugün & Gelen Kutusu Görünümleri**: Saat sıralı görev listesi, liste satırı üzerine gelindiğinde haritada ilgili pine yumuşak kamera geçişi (`panTo`), işlenme durumu (`gelen_kutusu` → `aktif`) yönetimi.
- **Side Peek Detay Paneli**: Notion tarzı özellik satırları (Tip, Durum, Tarih/Saat, Süre, Öncelik, Konum, Kişiler, Etiketler, Canlı Geri Sayım), `/` komut menülü blok editörü ve `[[` ile kayıtlar arası bağlantı.
- **Takvim Görünümü (Gün / Hafta / Ay)**: Saat ızgarası üzerinde çakışan olayları yan yana sütunlarda gösteren, boş saate tıklayarak hızlı olay ekleyen ve `.ics` (iCalendar) dışa aktarımı sunan takvim.
- **Canlı Geri Sayım Penceresi & Document Picture-in-Picture**: Kalan süreyi saniye bazında gösteren, geciken görevleri kırmızı vurguyla en üste sabitleyen, masaüstünde ayrı her-zaman-üstte mini pencere (PiP) olarak açılabilen sayaç.
- **Veri Güvenliği (IndexedDB + JSON Yedekleme)**: `zihinex_db` (`sema_surumu: 3`) üzerinde çevrimdışı kalıcılık, JSON yedek indirme ve geri yükleme.

---

## Mentor (Bugün ekranı)

Bugün ekranının üstündeki **Mentor** paneli, kişisel AI engineer koçudur:

- **Haftalık program (30 Kasım 2026 → 2 Mayıs 2027, 22 hafta):** Her hafta işaretlenebilir görevler ve bir proje adımı; 5 faz, her biri bir portföy projesiyle biter (micrograd-tr, minigpt-tr, Prometheus v2, Zihinex Mentor agent, portföy sitesi). Önceki/sonraki hafta gezinme, ilerleme çubuğu ve maddeyi takvimdeki ilk boşluğa "Bugün"e ekleme. Veri: `src/lib/mentorProgram.ts`.
- **Bugünü planla:** Takvimdeki dolu saatleri, 22 haftalık yol haritasındaki mevcut fazı ve bu haftanın yapılmamış maddelerini, son hayat notlarını ve dünkü mentor görevlerini Gemini'ye (`/api/mentor/daily-plan`) gönderir. Gelen 3-6 görev, `scheduleMentorTasks` ile takvimdeki boşluklara (dolu kayıtların ±10 dk çevresi hariç) yerleştirilir.
- **Ekle / Tümünü ekle:** Görevler `#mentor/<kategori>` etiketiyle normal Zihinex kayıtlarına dönüşür; Bugün, Takvim ve Geri Sayım'da görünür.
- **Hayatında bir değişiklik var mı?** Not, `/api/mentor/revise-plan` ile yol haritasını revize eder ve sonraki planlarda bağlam olarak kullanılır.
- **İngilizce:** Günün speaking sorusu ve 8 B1-B2 kelime; tarayıcının `speechSynthesis` API'si ile sesli okuma.
- **Çevrimdışı yedek:** Gemini yoksa uç nokta `204` döner, istemci haftalık ritme dayalı yerel plan üretir (`deterministicMentorPlan`).
- Durum IndexedDB `meta` deposunda `mentor_state` anahtarıyla saklanır (şema sürümü değişmez). `plan_surumu` eski olan kayıtlar `normalizeMentorState` ile yeni programa taşınır; hayat notları ve eklenen görevler korunur. Testler: `src/lib/mentor.test.ts`.

## Doğal Dil Ayrıştırma Değerlendirme Raporu (`npm run eval`)

> **Not:** Bu değerlendirme ölçümü Gemini yapay zekâ modelini değil, çevrimdışı çalışan yerel yedek ayrıştırıcıyı (`deterministicParseTurkishCommand`) test eder.

Sabit zaman bağlamı (`simdi = 2026-10-25T14:00:00+03:00`, Pazar, `Europe/Istanbul`) kullanılarak `/eval/ayristirma_ornekleri.json` içerisindeki **46 Türkçe test cümlesi** üzerinde yapılan gerçek doğruluk ölçümü:

| Alan | Başarılı / Toplam | Doğruluk Oranı |
| :--- | :---: | :---: |
| **Tip Doğruluğu** (`gorev` / `toplanti` / `etkinlik` / `sinav` / `mekan`) | 41 / 46 | **%89.1** |
| **Tarih Doğruluğu** (`YYYY-AA-GG`) | 46 / 46 | **%100.0** |
| **Saat Doğruluğu** (`SS:DD`) | 46 / 46 | **%100.0** |
| **Konum Türü Doğruluğu** (`fiziksel` / `cevrimici` / `yok`) | 46 / 46 | **%100.0** |
| **Kişiler Doğruluğu** | 46 / 46 | **%100.0** |
| **Etiketler Doğruluğu** (`#etiket/alt-etiket`) | 46 / 46 | **%100.0** |
| **Öncelik Doğruluğu** (`P1` / `P2` / `P3`) | 46 / 46 | **%100.0** |
| **Tekrar (rrule) Doğruluğu** (`RRULE` / `null`) | 46 / 46 | **%100.0** |

---

## Komutlar

```bash
npm run dev     # Express + Vite geliştirme sunucusunu başlatır (Port 3000)
npm test        # Geri sayım, migrasyon ve ayrıştırıcı birim testlerini çalıştırır
npm run eval    # 46 Türkçe test cümlesi ile ayrıştırıcı doğruluk raporunu çalıştırır
npm run build   # Üretim derlemesini oluşturur
npm run lint    # TypeScript tip kontrolünü çalıştırır
```
