# apnaqr.in

Official website for **Apna QR** (Android, `com.app.apnaqrscanner`). The homepage leads with a free in-browser QR generator, then promotes the scanner app and our other apps. It also hosts the privacy policy and terms linked from Play Console.

Pure static HTML, CSS and vanilla JS with no build step. GitHub Pages serves the `main` branch root as-is.

## Preview locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Use a local server rather than opening the files directly: the site uses root-relative paths (`/assets/...`), and the generator loads its library on demand.

## Structure

```
index.html              Home: all tools first, then the QR generator, the Apna QR app, guides and FAQ
create/index.html       Standalone QR generator, with a how-to, QR type table and FAQ below it
create/upi/index.html   UPI QR generator: same generator with UPI preselected, plus UPI-specific help and FAQ
scan/index.html         Web scanner: camera, image/paste/drop, single + batch mode (CSV export)
tools/index.html        Tools hub (same tools as the app's Tools tab)
tools/business-kit/     Business QR Kit: A4 shop poster (UPI, WhatsApp, review, location, Wi-Fi), PDF/PNG/print
tools/print-studio/     QR Print Studio: A4 grids, 21-up labels, round stickers, table stand; print/PDF/PNG
tools/bulk-create/      Bulk create: one QR per line, ZIP of PNGs or send to Print Studio
privacy.html            Privacy policy (link this in Play Console)
terms.html              Terms of use
about.html              About page
contact.html            Contact page
guides/index.html       Guides list
guides/<slug>/index.html  One article per folder (clean URLs like /guides/how-to-make-a-wifi-qr-code/)
404.html                Not-found page (GitHub Pages serves it automatically)
assets/css/styles.css   Design tokens (light/dark) + all components
assets/js/main.js       Theme toggle, nav, scroll reveal, magnetic buttons, confetti
assets/js/generator.js  QR generator (payloads mirror the app's QrPayloadBuilder.kt; frames mirror QrRenderer.kt)
assets/js/qr-core.js    Shared engine for the tools: styled canvas renderer (port of QrRenderer.kt), content
                        parser (QrContentParser.kt), decoder wrapper, PDF + ZIP writers, print queue
assets/js/scan.js, bulk.js, print-studio.js, business-kit.js   One script per tool page
assets/vendor/          qr-code-styling 1.9.2 (generator), qrcode-generator 1.4.4 (encoder for the tools),
                        jsQR 1.4.0 (decoder fallback when the browser has no BarcodeDetector), with licences
assets/img/             Icons, logos (SVG), OG image, app icons (apps/), Play Store screenshots used in the app promo (screens/)
assets/js/ads.js        AdSense units, hostname-based demo/production mode, loader
CNAME, .nojekyll, ads.txt, app-ads.txt, robots.txt, sitemap.xml, manifest.webmanifest
```

The tool pages share the header and footer of `create/index.html`. If you change the nav or footer, update every page (a search-and-replace across `*.html` works).

The tools grid appears in both `tools/index.html` and the "Free tools" section of `index.html`, between `<!-- TOOLS:START -->` and `<!-- TOOLS:END -->` on the tools page. Keep them in sync.

The generator markup appears in `index.html`, `create/index.html` and `create/upi/index.html`, between `<!-- GENERATOR:START -->` and `<!-- GENERATOR:END -->`. If you change one copy, change the others too. The UPI copy differs only in which type is preselected (`value="upi" checked`, and the `hidden` attribute swapped between the URL and UPI field groups).

Any page can open the generator on a given type with a hash: `/create/#wifi`, `/create/#whatsapp`, `/create/#upi` and so on (all 12 type values work). This is handled at the bottom of `assets/js/generator.js`.

## Free web exports and the app prompt

Each browser session gets **2 downloads, prints or shares** on the website (generator PNG/SVG/Share, Bulk ZIP, Print Studio Print/PDF/PNG, Business Kit PDF/PNG/Print/Share) before the app is suggested. On the 3rd one, a popup suggests the free Android app **once**; after "Continue on the web" it doesn't appear again in that session (a prompt on every click is intrusive and hurts AdSense review). The count lives in `sessionStorage` (`apnaqr-exports`, plus `apnaqr-app-prompted`), so it resets when the visitor closes the tab.

Settings are at the "App prompt" block in `assets/js/main.js`:

- `FREE_PER_SESSION` (default `2`): how many free exports before the popup.
- `HARD_LIMIT` (default `false`): `false` shows a "Continue on the web" button and asks only once per session; `true` blocks further web exports and asks every time. Leave it `false`.
- `PLAY_URL`: the Play Store link (tagged with `utm_medium=export_limit` so installs from the popup show up in Play Console).

Clicks that fail validation (empty form, no codes added) never use up a free export.

## Guides

Articles live in `guides/<slug>/index.html` (13 at the moment). Each has a breadcrumb, an author line linking to the editorial policy (`about.html#editorial`), published and updated dates, an FAQ where useful, sources, related links and an "About this guide" note. Head metadata: title, description, canonical, Open Graph incl. `article:published_time`/`article:modified_time`, and two JSON-LD blocks (`Article` and `BreadcrumbList`).

To add one, copy an existing article folder (for example `guides/qr-code-not-scanning/`) and change the `<title>`, description, canonical URL, Open Graph tags, both JSON-LD blocks, breadcrumb, heading, dates and body. Then:

1. Add a card in the right group on `guides/index.html`, and to its `ItemList` JSON-LD.
2. Add a `<url>` to `sitemap.xml`.
3. Link to it from at least one related guide or tool page.

When you edit a guide's content, update the visible "Updated" date, `dateModified` and `article:modified_time`, and the `<lastmod>` in `sitemap.xml`.

Write original, useful text that helps someone finish a task; cite official sources for facts about UPI, Google, WhatsApp or government services; don't publish numbers you can't source. Images for guides go in `assets/img/guides/`.

## Replace the placeholders

| What | Where | How |
| --- | --- | --- |
| AdMob publisher ID | `app-ads.txt` | Replace `pub-XXXXXXXXXXXXXXXX` with your real ID from AdMob → Settings → Account information. |
| Support email | all `*.html` files | Currently `gtech10926@gmail.com`. To change it, search the HTML files for that address. |
| App screenshots | `assets/img/screens/` | `apnaqr-1.webp` to `apnaqr-3.webp` are Play Store screenshots (480×853) shown in the app promo card. If the listing changes, overwrite them with the same names and a 9:16 ratio, keeping each under 150 KB. Example: `cwebp -q 76 -resize 480 0 shot.png -o apnaqr-1.webp`. |

## Google AdSense (website ads)

Publisher ID `ca-pub-2294761279203706` is set in `assets/js/ads.js`, the `google-adsense-account` meta tag in `index.html`, and `ads.txt`. The site uses only two horizontal Display units:

| Unit | Slot ID | Where | Sizes (mobile / desktop) |
| --- | --- | --- | --- |
| Horizontal ad 1 | `1993165487` | Below the QR generator (home and `/create/`), and at the bottom of `/scan/`, `/tools/` and each tool page | 320×100 / 728×90 |
| Horizontal ad 2 | `1076678798` | Below the app promo, before Guides and FAQ (home only) | 320×100 / 728×90 |

`ads.js` picks the mode from the hostname, so nothing needs toggling before you deploy:

- **Production:** `https://apnaqr.in` and `https://www.apnaqr.in`. Fills the real units and loads `adsbygoogle.js` once per page, after page load.
- **Demo:** `localhost`, `127.0.0.1` and private LAN IPs (e.g. `192.168.x.x`). Shows the house ads (or, with `?ads=placeholder`, dashed "Demo Ad — Not a real advertisement" boxes with the same size and placement). Nothing is requested from Google.
- **Anything else:** `*.github.io`, `file://`, plain `http://`. House ads only, no requests to Google.

Guides, about, contact, privacy, terms and the 404 page never show ads (they don't load `ads.js`). Keep it that way unless you update the "Ads on this website" section of `privacy.html`.

### House ads (our own apps)

When AdSense has no ad for a slot, the slot shows a banner for one of our own apps instead of an empty box. These are **Docora**, **BrainBuzz** and **Radio Orbit**, picked at random on each page view (two slots on the same page never show the same app). This happens:

- **Production:** when Google marks the unit `unfilled` (for example before the site is approved), when nothing has filled after 8 seconds, or when the AdSense script is blocked. If a slow paid ad arrives later, it replaces the house ad.
- **Localhost / LAN:** always. Add `?ads=placeholder` to the URL to see the grey size placeholders instead.
- **Other hosts** (github.io previews, file://): always, with no request to Google.

House ads keep the slot's normal "Advertisement" label and are styled like a display banner with a small "Ad" tag. Play links carry `utm_medium=house_ad`, so installs show up in Play Console. To add, remove or reword an app, edit `HOUSE_ADS` at the top of `assets/js/ads.js`. Icons live in `assets/img/apps/` (192×192 WebP).

### Preview ad placements locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000` and scroll below the generator for horizontal ad 1, and below the app promo for horizontal ad 2. To check other widths, use your browser's device toolbar (Ctrl+Shift+M in Chrome or Firefox): try 360px (mobile) and 1280px or wider (desktop). The size label in each box switches at 768px. To preview on your phone, open `http://<your-computer's-LAN-IP>:8000` on the same Wi-Fi.

### Before real ads can show

1. Google must approve `apnaqr.in` in AdSense. Until then the slots show the house ads.
2. Check that `https://apnaqr.in/ads.txt` is reachable after deploying.
3. In AdSense → Privacy & messaging, publish the **European regulations** (GDPR) message, and optionally the US state regulations message. Google's script shows it automatically. The footer no longer has an "Ad privacy choices" link, so also turn on the message's own **revocation link** (Privacy & messaging → European regulations → Settings), which lets EEA/UK visitors change their consent later. The footer's "More Apps" link opens our Google Play developer page.
4. To change units later, edit only the `ADSENSE` object at the top of `assets/js/ads.js`. Never use AdMob (`ca-app-pub-…`) IDs there.

## Host on GitHub Pages with apnaqr.in

1. Push this folder to the repo root on `main`. `CNAME` (containing `apnaqr.in`) and an empty `.nojekyll` are already included.
2. At your domain registrar, add these DNS records:

   | Type | Host | Value |
   | --- | --- | --- |
   | A | @ | 185.199.108.153 |
   | A | @ | 185.199.109.153 |
   | A | @ | 185.199.110.153 |
   | A | @ | 185.199.111.153 |
   | AAAA | @ | 2606:50c0:8000::153 |
   | AAAA | @ | 2606:50c0:8001::153 |
   | AAAA | @ | 2606:50c0:8002::153 |
   | AAAA | @ | 2606:50c0:8003::153 |
   | CNAME | www | YOUR_USERNAME.github.io |

3. In the repo, open **Settings → Pages**:
   - Source: **Deploy from a branch**, branch `main`, folder `/ (root)`
   - Custom domain: `apnaqr.in`, then save
   - Once the DNS check passes and the certificate is issued (this can take up to an hour), tick **Enforce HTTPS**.
4. In Play Console, set the developer website to `https://apnaqr.in` and the privacy policy URL to `https://apnaqr.in/privacy.html`. AdMob then crawls `https://apnaqr.in/app-ads.txt`.

### Check after deploying

All of these should load over HTTPS:

- https://apnaqr.in
- https://www.apnaqr.in (redirects to the apex domain)
- https://apnaqr.in/privacy.html
- https://apnaqr.in/app-ads.txt
- https://apnaqr.in/create/
- https://apnaqr.in/some-random-page (shows the custom 404)

## Notes

- **Theme:** follows the system light/dark setting. The toggle saves the visitor's choice in `localStorage` under `apnaqr-theme`.
- **Motion:** all animation is turned off under `prefers-reduced-motion`.
- **Fonts:** Poppins and Inter are the only assets loaded from a CDN (Google Fonts). Everything else is self-hosted.
- **Barcodes on the web scanner:** where the browser has `BarcodeDetector` (Chrome on Android, ChromeOS, macOS), the scanner also reads EAN-13/8, UPC-A/E, Code 128, Code 39, Data Matrix, PDF417 and Aztec; a QR code is preferred if several codes are in view. Other browsers fall back to jsQR, which reads QR codes only. See `decoderReady()` in `assets/js/qr-core.js`.
- **Payload formats** match the app exactly. For example, Wi-Fi adds `H:true;` only for hidden networks, and UPI puts `cu=INR` last.
