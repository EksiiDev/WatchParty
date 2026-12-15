<p align="center">
  <img src="docs/assets/banner.png" alt="WatchParty — EksiiDev tarafından geliştirilen düşük gecikmeli Chromium Manifest V3 canlı yayın oynatıcısı" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/EksiiDev/WatchParty/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/EksiiDev/WatchParty/ci.yml?branch=main&style=flat-square&label=CI&color=2EA043&labelColor=121417" alt="CI Durumu" /></a>
  <a href="https://github.com/EksiiDev/WatchParty/releases/latest"><img src="https://img.shields.io/github/v/release/EksiiDev/WatchParty?style=flat-square&label=S%C3%BCr%C3%BCm&color=E5484D&labelColor=121417" alt="Son Sürüm" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Lisans-MIT-F1F3F5?style=flat-square&labelColor=121417" alt="MIT Lisansı" /></a>
  <img src="https://img.shields.io/badge/Manifest-V3-A2AAB6?style=flat-square&labelColor=121417" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-A2AAB6?style=flat-square&labelColor=121417" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Chromium-120%2B-A2AAB6?style=flat-square&labelColor=121417" alt="Chromium 120+" />
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Türkçe</strong>
</p>

---

**WatchParty**, **[EksiiDev](https://github.com/EksiiDev)** tarafından geliştirilen açık kaynaklı bir Chromium Manifest V3 tarayıcı eklentisidir. İnternet sitelerindeki canlı yayınları (ör. spor ve TV yayınları) site içi ağır oynatıcının eklediği tampon gecikmesi olmadan doğrudan kaynak akışından (`.m3u8`, `.mpd`, MPEG-TS, doğrudan video) yeni sekmede ultra düşük gecikmeyle izlemenizi sağlar.

WatchParty, sayfadaki video oynatıcının kendi kontrol çubuğuna (ses ve tam ekran düğmelerinin hemen yanına) kendi düğmesini yerleştirir. Tek tıklamayla sayfadaki gecikmeli oynatıcıyı duraklatır; gerekli **`Referer`**, **`Origin`**, **`Authorization`**, özel HTTP başlıkları, oturum çerezleri (`Cookie`) ve **`POST` istek gövdesi (payload)** bilgilerini koruyarak yayını doğrudan kaynağından açar.

---

## Canlı Kullanım Demosu

<p align="center">
  <img src="docs/assets/watchparty-demo.gif" alt="WatchParty uçtan uca demo: canlı yayın oynatıcısındaki WatchParty düğmesine tıklama, düşük gecikmeli yayın monitörünün açılması, gerçek zamanlı uPlot gecikme grafiği ve maskelenmiş Auth/DNR denetçisi" width="900" />
</p>

*Desteklenen herhangi bir web oynatıcısındaki WatchParty düğmesine tıklayın -> eski oynatıcı duraklatılır -> yayın yeni sekmede canlı sınır senkronizasyonu, `uPlot` gecikme grafiği ve sekmeye özel MV3 DNR kurallarıyla doğrudan kaynağından açılır.*

---

## Ekran Görüntüleri

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/screenshot-inpage.png" alt="Web oynatıcısı kontrol çubuğuna yerleştirilmiş WatchParty düğmesi" width="100%" />
      <p align="center"><strong>Oynatıcı İçi Kontrol Çubuğu Entegrasyonu</strong><br /><sub>Tam ekran ve ses düğmelerinin yanına yerleşir; site düzenini bozmaz (5.9 KB gzip).</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/screenshot-player.png" alt="Media Chrome ve uPlot canlı gecikme osiloskopu ile WatchParty koyu yayın monitörü" width="100%" />
      <p align="center"><strong>Düşük Gecikmeli Yayın Monitörü</strong><br /><sub>Media Chrome kontrolleri, yerel HLS web worker, canlıya atlama ve gerçek zamanlı uPlot grafiği.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/assets/screenshot-auth.png" alt="Maskelenmiş Auth, Header, Payload ve MV3 DNR kural denetçisi" width="100%" />
      <p align="center"><strong>Auth, Payload &amp; DNR Denetçisi</strong><br /><sub>Sekmeye izole ağ kuralları, sunucu bazlı CDN ayrımı ve varsayılan olarak maskelenmiş başlıklar.</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/screenshot-popup.png" alt="Yakalanan yayınları ve gecikme modlarını gösteren WatchParty eklenti penceresi" width="100%" />
      <p align="center"><strong>Eklenti Penceresi &amp; Manuel Yayın Açıcı</strong><br /><sub>Yakalanan akışları Auth/Payload/Referer etiketleriyle listeler; gecikme modu ve manuel GET/POST sunar.</sub></p>
    </td>
  </tr>
</table>

---

## Temel Özellikler

- **Oynatıcı İçi Tek Tık Düğme:** Video.js, Shaka UI, JW Player, Plyr, Clappr, Bitmovin ve özel Türkçe/İngilizce web oynatıcı kontrol çubuklarına doğrudan yerleşir; yerel `<video controls>` veya kapalı Shadow DOM oynatıcılarında Shadow-DOM izole yüzen düğmeye geçer.
- **Tam İstek Bağlamı Koruması:** Sadece çıplak `.m3u8` bağlantısını açmakla kalmaz; `Referer`, `Origin`, `Authorization`, özel `X-*` başlıkları, tarayıcı oturum çerezleri (`credentials: 'include'`) ve `POST` istek gövdesini (JSON, form, metin, ikili veri) uzantısız MIME manifestler dahil eksiksiz korur.
- **Sekmeye İzole MV3 DNR & Sunucu Ayrımı:** Oturum kuralları yalnızca açılan WatchParty sekmesine (`tabIds: [playerTabId]`) uygulanır; sekme kapanınca veya başka sayfaya geçince otomatik temizlenir. Manifest `Authorization` başlıkları ayrı segment CDN alanlarına sızdırılmaz.
- **Optimize Düşük Gecikmeli Oynatma:** `hls.js` (yerel `vendor/hls.worker.js` ile tam MV3 CSP uyumlu), `dash.js` v5 ve `mpegts.js` motorlarını tembel yükler. **En düşük gecikme**, **Dengeli** ve **Kararlı** modları, tek tık **Canlıya dön (`L`)**, takılma kurtarma ve kalite/ses/altyazı seçimi içerir.
- **Canlı Telemetri & Dışa Aktarma:** `uPlot` ile saniyede 4 kez güncellenen canlı gecikme + arabellek grafiği, atlanan kare takibi ve tek tıkla adres kopyalama, `.m3u` indirme, VLC ve FFmpeg komut kopyalama.
- **Türkçe / İngilizce & Sıfır Telemetri:** Her şey yerel olarak tarayıcınızda çalışır; harici sunucu, izleme veya kalıcı kimlik bilgisi kaydı yoktur.

---

## Mimari Akış

```mermaid
flowchart LR
    Site["Yayın Sitesi\n(Ana Sayfa ve Iframe)"] --> Hook["MAIN Dünya Kancası\n(Pasif fetch / XHR)"]
    Site --> WebReq["MV3 webRequest\n(MIME, Başlık, Gövde)"]
    Site --> Content["İzole İçerik Betiği\n(8 Oynatıcı Adaptörü)"]

    Hook --> Content
    Content --> BG["MV3 Service Worker\n(StreamRegistry & SessionManager)"]
    WebReq --> BG

    BG --> DNR["Sekmeye Özel DNR\n(Sunucu Bazlı Başlık + CORS)"]
    BG --> Player["WatchParty Oynatıcı Sekmesi\n(player.html#launchId)"]

    Player --> Engine["Çoklu Yayın Motoru\n(hls.js + Worker / dash.js / mpegts.js)"]
    Engine --> Stage["Media Chrome Arayüzü\n+ uPlot Telemetri + Auth Denetçisi"]
```

---

## Kurulum

### 1. Yöntem — Hazır Sürümü İndir (En Hızlı)
1. [GitHub Releases](https://github.com/EksiiDev/WatchParty/releases/latest) sayfasından `watchparty-v1.0.0-chromium.zip` dosyasını indirip bir klasöre çıkarın.
2. Tarayıcınızda `chrome://extensions` (veya `edge://extensions`) adresini açın.
3. Sağ üstten **Geliştirici modu (Developer mode)** seçeneğini açın.
4. **Paketlenmemiş öğe yükle (Load unpacked)** düğmesine tıklayıp çıkardığınız klasörü seçin.

### 2. Yöntem — Kaynak Koddan Derle
Gereksinim: **Node.js 22+**

```bash
git clone https://github.com/EksiiDev/WatchParty.git
cd WatchParty
npm ci
npm run build
```

Ardından `chrome://extensions` üzerinden `dist/` klasörünü paketlenmemiş öğe olarak yükleyin.

---

## Klavye Kısayolları

| Kısayol | İşlev |
| --- | --- |
| `Space` / `K` | Oynat / Duraklat |
| `L` | Canlıya dön |
| `M` | Sesi kapat / aç |
| `F` | Tam ekran |
| `T` | Sinema modu |
| `P` | Resim içinde resim (PiP) |
| `I` | Bilgi ve telemetri panelini aç / kapat |
| `↑` / `↓` | Ses düzeyi ±%10 |

---

## Doğrulama ve Testler

```bash
npm run dev         # İzleme modunda dist/ derlemesi
npm run verify      # TypeScript + Vite/esbuild MV3 derleme + CSP kontrolü + 36 Vitest testi
npm run test:e2e    # Gerçek Chromium + FFmpeg canlı HLS/DASH ve katı auth Playwright E2E testleri
npm run check:slop  # pbakaus/impeccable deterministik tasarım ve anti-slop denetimi
```

---

## Lisans ve Geliştirici

[MIT Lisansı](LICENSE) altında açık kaynak olarak sunulmaktadır.

Geliştirici: **[EksiiDev](https://github.com/EksiiDev)**
