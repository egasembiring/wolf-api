README.md

# ⚡ sbyuxD — Modular REST API Engine

<p align="center">
  <img src="src/media/ZEPH.jpg" alt="Logo" width="120" style="border-radius: 16px;" />
</p>

<p align="center">
  <strong>Engine REST API modern, ultra-ringan, hemat RAM, full native ESM, dilengkapi Hot-Reload Chokidar, Auto-Router, dan UI Playground interaktif.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Bun-v1.1%2B-ea580c?style=flat-square&logo=bun" alt="Bun Version" />
  <img src="https://img.shields.io/badge/Module-ESM-1a1816?style=flat-square" alt="ESM" />
  <img src="https://img.shields.io/badge/Deployment-Vercel%20Ready-black?style=flat-square&logo=vercel" alt="Vercel" />
  <img src="https://img.shields.io/badge/Author-sbyuxD-ea580c?style=flat-square" alt="Author" />
</p>

---

## 🌟 Fitur Utama

- 🧩 **Modular Plugin Architecture**: Cukup buat 1 file di dalam folder kategori, endpoint otomatis terdaftar menjadi `/<kategori>/<nama-file>`.
- 🔥 **Plugin Hot-Reload**: Perubahan plugin dimuat ulang otomatis saat server berjalan.
- ⚡ **On-Demand Route Loader**: Rute baru langsung dikenali secara instan bahkan di environment serverless seperti Vercel.
- 🛡️ **Auto Parameter Validator**: Validasi query & body otomatis berdasarkan schema tanpa perlu menulis `if (!param)` berulang kali.
- 🚦 **Rate Limit**: Batas request per IP dengan Upstash Redis opsional dan fallback memori lokal.
- 🧯 **Central Error Handler**: Error dari plugin async ditangani konsisten tanpa membocorkan detail internal.
- 💾 **Built-in TTL Cache**: Cache memori sementara per-plugin untuk menghemat kuota dan memangkas waktu response hingga 0–5ms.
- 🌐 **Anti-Crash Safe Fetch**: Fetcher bawaan dengan rotasi browser User-Agent dan timeout otomatis agar server tidak hang saat scraping.
- 🖥️ **Interactive 3D Terminal UI**: Tampilan web modern bertema *Warm Charcoal & Orange* lengkap dengan terminal scanner, touch ripple effect, dan live tester modal.
- ☁️ **Full Vercel Serverless Ready**: Konfigurasi siap deploy ke Vercel hanya dengan sekali push.

---

## 📁 Struktur Proyek

```text
rest-api/
├── api/
│   └── index.js             # Entry point untuk Vercel Serverless
├── public/
│   ├── index.html           # Katalog publik & interactive tester
│   ├── dashboard.html       # Console akun dan API key
│   ├── dashboard.css
│   ├── dashboard.js
│   └── fallback.css         # Layout lokal jika CDN Tailwind tidak tersedia
├── src/
│   ├── media/
│   │   └── ZEPH.jpg         # Asset logo & thumbnail OpenGraph
│   ├── middleware/
│   │   ├── async-handler.js # Forward error dari handler async Express
│   │   ├── error-handler.js # Format respons error terpusat
│   │   └── rate-limit.js    # Upstash REST + fallback limiter memori
│   ├── services/
│   │   ├── auth.js          # Akun, sesi, API key dan kuota
│   │   └── auth-store.js    # Upstash REST + fallback memori development
│   ├── plugins/             # Direktori semua endpoint API
│   │   ├── anime/
│   │   │   └── waifu.js
│   │   ├── bypass/
│   │   │   └── skiplink.js
│   │   ├── downloader/
│   │   │   ├── capcut.js
│   │   │   ├── instagram.js
│   │   │   └── youtube.js
│   │   ├── info/
│   │   │   ├── catfact.js
│   │   │   ├── country.js
│   │   │   ├── dog.js
│   │   │   ├── exchange.js
│   │   │   ├── gempa.js
│   │   │   ├── holidays.js
│   │   │   ├── iss.js
│   │   │   ├── joke.js
│   │   │   ├── ping.js
│   │   │   ├── quote.js
│   │   │   ├── sunrise.js
│   │   │   └── weather.js
│   │   ├── maker/
│   │   │   ├── badge.js
│   │   │   ├── brat.js
│   │   │   ├── gradient.js
│   │   │   ├── placeholder.js
│   │   │   └── qrcode.js
│   │   ├── search/
│   │   │   ├── github.js
│   │   │   ├── openlibrary.js
│   │   │   ├── pokemon.js
│   │   │   ├── pinterest.js
│   │   │   ├── quotes.js
│   │   │   ├── soundcloud.js
│   │   │   ├── wikipedia.js
│   │   │   └── ytsearch.js
│   │   ├── shared/
│   │   │   └── provider.js
│   │   └── tools/
│   │       ├── base64.js
│   │       ├── calculator.js
│   │       ├── color.js
│   │       ├── email-check.js
│   │       ├── hash.js
│   │       ├── html-escape.js
│   │       ├── json-format.js
│   │       ├── json-minify.js
│   │       ├── password.js
│   │       ├── random-number.js
│   │       ├── shorturl.js
│   │       ├── slugify.js
│   │       ├── tempmail.js
│   │       ├── text-transform.js
│   │       ├── timestamp.js
│   │       ├── url-decode.js
│   │       ├── url-encode.js
│   │       ├── uuid.js
│   │       ├── web2apk.js
│   │       └── word-count.js
│   ├── app.js               # Express application & dynamic route dispatcher
│   └── function.js          # Core engine (Loader, Watcher, Cache, Validator, Response)
├── .gitignore
├── index.js                 # Runner lokal (VPS / Dev Server)
├── package.json
└── vercel.json              # Konfigurasi bundling & routing Vercel
```

Plugin lama yang menggunakan `category` dan `execute` tetap didukung. Bentuk `run` dan `categories` digunakan untuk plugin baru.

🚀 Panduan Memulai

1. Prasyarat

  - Bun versi 1.1.0 atau lebih baru (direkomendasikan).
  - Node.js versi 18.0.0 atau lebih baru (mode kompatibilitas).

2. Instalasi

Clone repository dan install dependensi:

git clone https://github.com/username/rest-api.git
cd rest-api
bun install

3. Menjalankan di Lokal (Development)

Jalankan server lokal dengan fitur Hot-Reload aktif:

bun run dev

Untuk memakai Node.js, jalankan `npm install` lalu `npm run start:node`.

Server akan aktif di:

http://localhost:3000

Jalankan tes regresi lokal dengan `npm test`.

### Rate Limit dan Proxy

Semua endpoint dinamis dibatasi secara default hingga 60 request per IP per menit;
pelanggaran memicu blokir selama 60 detik. Tanpa konfigurasi Redis, limiter memakai
memori proses lokal (jadi hitungan tidak dibagi antar-instance serverless).
Untuk limit terdistribusi, isi kedua kredensial Upstash REST berikut:

```env
UPSTASH_REDIS_REST_URL=https://your-database.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-token
RATE_LIMIT_MAX_REQUESTS=60
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_BAN_MS=60000
API_FREE_MONTHLY_QUOTA=10000
REQUIRE_API_KEY=false
AUTH_REDIS_PREFIX=wolf:auth
```

Jika Redis gagal atau timeout, request tetap dilindungi limiter memori lokal.
`TRUST_PROXY_HOPS` mengatur jumlah hop proxy tepercaya; default-nya nonaktif,
kecuali di Vercel (`VERCEL=1`) yang memakai satu hop. Atur nilainya hanya sesuai
topologi proxy deployment agar alamat IP dari header yang tidak tepercaya tidak
bisa dipalsukan.

Katalog plugin menyediakan **258 endpoint fitur**. Seluruh route lama tetap tersedia;
route tambahan mengutamakan fitur yang lazim dipakai bot WhatsApp: downloader,
maker, game, reaksi anime SFW, utilitas pesan, pencarian, dan lookup data publik.
`GET /api/endpoints` mengembalikan katalog lengkap beserta method, deskripsi,
parameter, dan kategori setiap route. Gunakan
`GET /api/features/check?feature=audio%20convert` untuk mengecek kapabilitas
tertentu dan menemukan route terkait; pencarian mencocokkan kata pada nama,
kategori, path, dan deskripsi. `GET /api/openapi.json` menghasilkan spesifikasi
OpenAPI 3.1 mencakup 258 route plugin serta route sistem/akun, dan dapat diimpor
ke Postman atau Swagger UI; tautannya juga tersedia dari katalog web.
State game Tic-Tac-Toe, Hangman, dan Werewolf tersimpan di memori proses dan
kedaluwarsa setelah dua jam tidak aktif; gunakan satu proses server yang persisten
agar sesi game konsisten di antara request.
`/search/film-finder` meneruskan query ke layanan eksternal FilmFinder; jangan
kirim data pribadi ke endpoint tersebut.
`/games/image-quiz?query=cat` membuat kuis gambar pilihan ganda dari Wikimedia
Commons. Respons menyertakan lisensi, atribusi, dan halaman sumber untuk media.

### Akun Developer dan API Key

Console akun tersedia di `/dashboard.html`. Akun memakai password minimum 12
karakter, sesi cookie `HttpOnly` selama 7 hari, serta maksimal 10 API key per
akun. Secret API key hanya dikembalikan saat dibuat, sedangkan penyimpanan hanya
menyimpan hash-nya. Gunakan header `x-api-key` atau `Authorization: Bearer
<api-key>` pada request fitur untuk mencatat pemakaian dan memakai kuota akun
Free bulanan (default 10.000 request).

| Endpoint | Fungsi |
| :--- | :--- |
| `POST /api/auth/register` | Buat akun dengan `email` dan `password` |
| `POST /api/auth/login` | Masuk dan menerima sesi cookie aman |
| `POST /api/auth/change-password` | Ganti password dan cabut seluruh sesi lama |
| `POST /api/auth/logout`, `GET /api/auth/me` | Akhiri sesi atau lihat profil akun |
| `GET /api/plans` | Lihat batas kuota, jumlah key, dan status billing |
| `GET /api/keys`, `POST /api/keys` | Daftar metadata key atau buat key baru |
| `DELETE /api/keys/:id` | Cabut key tanpa memengaruhi key lain |
| `GET /api/usage` | Lihat hitungan bulan ini per akun dan per key |

Auth menggunakan Upstash Redis REST yang sama dengan limiter (`UPSTASH_REDIS_REST_URL`
dan `UPSTASH_REDIS_REST_TOKEN`). Di development tanpa Redis, penyimpanan akun
menggunakan memori proses dan akan hilang saat restart; di production/Vercel,
endpoint akun gagal dengan `503` sampai Redis dikonfigurasi. Untuk mewajibkan
key pada seluruh route fitur, set `REQUIRE_API_KEY=true`; default `false`
mempertahankan akses publik yang sudah ada. Saat key tidak diwajibkan, request
tanpa key tidak dihitung ke kuota. Pembayaran, upgrade paket, verifikasi email,
dan reset password belum diaktifkan; `/api/plans` menyatakan status tersebut
secara eksplisit.

| Endpoint | Fungsi |
| :--- | :--- |
| `/tools/url-encode`, `/tools/url-decode` | Encode/decode komponen URL |
| `/tools/html-escape` | Escape karakter khusus HTML |
| `/tools/json-format`, `/tools/json-minify` | Validasi dan format/minify JSON |
| `/tools/slugify` | Ubah teks menjadi slug URL |
| `/tools/word-count` | Hitung kata, karakter, baris, dan byte UTF-8 |
| `/tools/audio-convert` | Ekstrak/konversi audio media terdukung via instance Cobalt |
| `/tools/tts` | Buat audio MP3 dari teks memakai voice Sound of Text; teks dikirim ke provider tersebut |
| `/tools/whatsapp-contact` | Normalisasi nomor, buat JID konvensional dan tautan chat WhatsApp |
| `/tools/whatsapp-format` | Format pesan WhatsApp: bold, italic, quote, monospace, dan daftar |
| `/tools/whatsapp-vcard` | Buat payload vCard aman untuk dikirim sebagai kontak bot |
| `/tools/text-transform` | Uppercase, lowercase, title case, atau reverse |
| `/tools/random-number` | Integer acak kriptografis dalam rentang |
| `/tools/password` | Password acak dengan huruf, angka, dan simbol |
| `/tools/color` | Konversi hex ke RGB |
| `/tools/timestamp` | Konversi Unix timestamp ke ISO 8601 |
| `/tools/email-check` | Validasi sintaks email (bukan verifikasi inbox) |
| `/tools/calculator` | Operasi aritmetika aman tanpa `eval` |
| `/tools/hash`, `/tools/base64`, `/tools/uuid` | Hash, Base64, dan UUID v4 |
| `/maker/placeholder`, `/maker/gradient`, `/maker/badge`, `/maker/text-effect` | Buat SVG lokal dengan input tervalidasi; `text-effect` menyediakan enam style |
| `/maker/qrcode` | Buat URL gambar QR melalui goQR |
| `/info/catfact`, `/info/dog` | Fakta kucing dan gambar anjing acak |
| `/info/country`, `/info/holidays` | Metadata negara dan hari libur publik |
| `/info/exchange` | Kurs mata uang terbaru |
| `/info/iss`, `/info/sunrise` | Posisi ISS dan waktu matahari terbit/terbenam |
| `/info/joke`, `/info/quote` | JokeAPI safe-mode dan quote acak |
| `/info/weather` | Cuaca terkini dari Open-Meteo |
| `/info/translate` | Terjemahkan teks dengan kode bahasa sumber dan tujuan |
| `/anime/waifu` | URL gambar anime SFW acak |
| `/search/github`, `/search/wikipedia` | Cari repository publik dan artikel Wikipedia |
| `/search/openlibrary`, `/search/quotes`, `/search/pokemon` | Cari buku, quotes, dan data Pokémon |
| `/maker/brat`, `/tools/shorturl` | SVG Brat lokal dan short link TinyURL |

### Katalog Endpoint Tambahan

Route baru dikelompokkan per kategori; endpoint eksternal memakai host tetap,
validasi parameter, timeout, dan cache yang disesuaikan dengan jenis datanya.

| Kategori | Route baru |
| :--- | :--- |
| Downloader via Cobalt | `/downloader/tiktok`, `/downloader/tiktok-audio`, `/downloader/facebook`, `/downloader/twitter`, `/downloader/reddit`, `/downloader/soundcloud`, `/downloader/pinterest`, `/downloader/vimeo`, `/downloader/twitch`, `/downloader/youtube-audio`, `/downloader/youtube-video` |
| Maker SVG | `/maker/text-card`, `/maker/quote-card`, `/maker/meme-card`, `/maker/logo-card`, `/maker/banner`, `/maker/welcome-card`, `/maker/goodbye-card`, `/maker/sticker-text-svg`, `/maker/profile-card`, `/maker/thumbnail-card`, `/maker/poll-card`, `/maker/event-card`, `/maker/birthday-card`, `/maker/announcement-card`, `/maker/status-card`, `/maker/music-card`, `/maker/code-card`, `/maker/link-card`, `/maker/scoreboard-card`, `/maker/group-rules-card`, `/maker/text-effect` |
| Anime SFW | `/anime/neko`, `/anime/shinobu`, `/anime/megumin`, `/anime/cuddle`, `/anime/cry`, `/anime/hug`, `/anime/awoo`, `/anime/kiss`, `/anime/lick`, `/anime/pat`, `/anime/smug`, `/anime/blush`, `/anime/smile`, `/anime/wave`, `/anime/highfive`, `/anime/handhold`, `/anime/nom`, `/anime/glomp`, `/anime/happy`, `/anime/wink`, `/anime/poke`, `/anime/dance` |
| Games | `/games/coinflip`, `/games/dice`, `/games/rock-paper-scissors`, `/games/magic-8ball`, `/games/pick`, `/games/math-quiz`, `/games/number-quiz`, `/games/word-scramble`, `/games/word-guess`, `/games/riddle`, `/games/trivia`, `/games/capital-quiz`, `/games/flag-quiz`, `/games/chemistry-quiz`, `/games/image-quiz`, `/games/song-quiz`, `/games/tic-tac-toe-create`, `/games/tic-tac-toe-move`, `/games/tic-tac-toe-state`, `/games/hangman-create`, `/games/hangman-guess`, `/games/hangman-state`, `/games/true-false`, `/games/would-you-rather`, `/games/truth`, `/games/dare`, `/games/compliment`, `/games/fortune`, `/games/love-meter`, `/games/emoji-quiz`, `/games/color-guess`, `/games/team-split`, `/games/random-letter`, `/games/playing-card`, `/games/odd-one-out`, and 7 stateful Werewolf routes |
| Tools | `/tools/rot13`, `/tools/hex-encode`, `/tools/hex-decode`, `/tools/binary-encode`, `/tools/binary-decode`, `/tools/morse-encode`, `/tools/morse-decode`, `/tools/reverse`, `/tools/unique-lines`, `/tools/sort-lines`, `/tools/extract-links`, `/tools/extract-emails`, `/tools/extract-hashtags`, `/tools/extract-mentions`, `/tools/emoji-count`, `/tools/temperature`, `/tools/length-convert`, `/tools/weight-convert`, `/tools/volume-convert`, `/tools/time-convert`, `/tools/ip-check`, `/tools/markdown-escape`, `/tools/html-unescape`, `/tools/url-parse`, `/tools/random-string`, `/tools/shuffle-list`, `/tools/text-statistics`, `/tools/sanitize-filename`, `/tools/emoji-codepoint`, `/tools/codepoint-emoji`, `/tools/palindrome`, `/tools/vowel-count`, `/tools/initials`, `/tools/number-format`, `/tools/date-difference`, `/tools/word-frequency`, `/tools/character-frequency`, `/tools/line-number`, `/tools/bytes-format`, `/tools/percentage`, `/tools/base64url-encode`, `/tools/base64url-decode`, `/tools/markdown-strip`, `/tools/audio-convert`, `/tools/whatsapp-contact`, `/tools/whatsapp-format`, `/tools/whatsapp-vcard`, `/tools/text-style` |
| Info | `/info/prayer-times`, `/info/hijri-date`, `/info/quran-chapter`, `/info/quran-surah`, `/info/quran-random`, `/info/earthquake-latest`, `/info/earthquake-recent`, `/info/advice`, `/info/dictionary`, `/info/meal-random`, `/info/meal-search`, `/info/meal-ingredient`, `/info/meal-categories`, `/info/meal-area`, `/info/random-user`, `/info/number-fact`, `/info/chuck-norris`, `/info/fox`, `/info/duck`, `/info/ip-lookup`, `/info/timezone`, `/info/translate`, `/info/air-quality`, `/info/weather-forecast`, `/info/geocode`, `/info/weekday`, `/info/moon-phase`, `/info/date-info`, `/info/age`, `/info/random-emoji`, `/info/server-time` |
| Search | `/search/anime`, `/search/manga`, `/search/characters`, `/search/people`, `/search/tv-shows`, `/search/film-finder`, `/search/anime-top`, `/search/manga-top`, `/search/anime-season`, `/search/anime-details`, `/search/manga-details`, `/search/anime-recommendations`, `/search/products`, `/search/recipes`, `/search/users`, `/search/posts`, `/search/comments`, `/search/npm`, `/search/stackoverflow`, `/search/commons-images`, `/search/universities`, `/search/countries`, `/search/synonyms`, `/search/antonyms`, `/search/rhymes`, `/search/related-words`, `/search/sounds-like`, `/search/spelling`, `/search/triggers`, `/search/itunes-music`, `/search/itunes-podcasts`, `/search/itunes-apps` |

Endpoint teks mendukung POST untuk menghindari memasukkan input panjang ke query
URL. Contoh body:

```json
{ "text": "hello", "algorithm": "sha256" }
```

```json
{ "text": "hello", "action": "encode" }
```

Ekstrak audio dari URL platform yang didukung dengan `/tools/audio-convert`:

```json
{ "url": "https://youtu.be/example", "format": "opus" }
```

### Game Werewolf (WW)

Semua route Werewolf hanya menerima POST JSON. Buat game dengan minimal 6 dan
maksimal 20 nama pemain yang dipisahkan koma:

```json
{ "players": "Alice,Bob,Carol,Dan,Eve,Frank" }
```

`POST /games/werewolf-create` mengembalikan `game_id`, token moderator, dan
assignment berisi role serta token privat tiap pemain. Bot harus mengirim
assignment hanya melalui DM ke pemain terkait; jangan kirim response create
atau token moderator ke grup. Pemain membaca role sendiri melalui
`/games/werewolf-role`, mengirim aksi malam lewat `/games/werewolf-action`,
dan memberikan vote siang lewat `/games/werewolf-vote`. Moderator memakai
`/games/werewolf-advance` untuk resolusi fase; `force: true` mengizinkan fase
berjalan meski beberapa aksi/vote belum masuk. `/games/werewolf-state` hanya
mengembalikan fase, status hidup, dan event tanpa role rahasia, sedangkan
`/games/werewolf-end` mengakhiri permainan.

Game memakai state memori proses, otomatis kedaluwarsa setelah 2 jam tanpa
aktivitas, dan menyimpan maksimal 1.000 game. Karena itu restart server
menghapus game dan deployment serverless/multi-instance tidak menjamin semua
request melihat state yang sama; jalankan satu proses server persisten untuk
game Werewolf sampai storage bersama ditambahkan.

Data cuaca dan kualitas udara menyertakan atribusi Open-Meteo sesuai lisensi
CC BY 4.0. Open-Meteo free API ditujukan untuk penggunaan non-komersial; periksa
ketentuan penyedia sebelum memakai endpoint tersebut secara komersial. Endpoint
hash hanya untuk checksum/integritas data, bukan penyimpanan kata sandi. Data
terjemahan dikirim ke provider MyMemory; jangan kirim teks pribadi atau sensitif.
Semua endpoint eksternal tunduk pada ketersediaan, rate limit, ketentuan provider,
dan lisensi/atribusi masing-masing.

Endpoint downloader baru memerlukan instance Cobalt yang Anda operasikan atau
memiliki izin untuk gunakan. Hosted instances publik tidak dipakai secara
default; tanpa konfigurasi endpoint mengembalikan `503`.
`/tools/audio-convert` menggunakan persyaratan yang sama dan dapat menghasilkan
MP3, OGG, WAV, atau Opus dari URL platform yang didukung; ini bukan pemrosesan
efek suara seperti nightcore, bass boost, atau reverse.

```env
COBALT_API_URL=https://your-own-cobalt-instance.example
COBALT_API_KEY=optional-instance-api-key
```

URL sumber harus HTTPS dan cocok dengan platform route-nya. Endpoint
`/maker/sticker-text-svg` menghasilkan SVG untuk diproses lebih lanjut, bukan
WebP sticker siap-kirim; WhatsApp memerlukan konversi media WebP sesuai batas
formatnya. Gunakan downloader hanya untuk media yang Anda miliki atau berhak
mengunduh, dan jangan menghindari DRM, paywall, atau pembatasan akses platform.

### Referensi dan Sumber

Fitur tambahan disesuaikan dengan pola plugin Wolf API dan referensi berikut.
Implementasinya memakai helper dan validasi proyek ini; tidak menyalin kode dari
repository yang tidak menyatakan lisensi.

| Sumber | Penggunaan |
| :--- | :--- |
| [`sbyuxD/sbyu.api` (MIT), endpoint Waifu](https://github.com/sbyuxD/sbyu.api/blob/main/src/api/anime/Waifu.js) | Referensi ide endpoint gambar anime SFW; implementasi di sini ditulis ulang tanpa Axios |
| [Waifu.pics API](https://waifu.pics/docs) | Penyedia gambar SFW untuk `/anime/waifu` |
| [Open-Meteo API docs](https://open-meteo.com/en/docs) dan [lisensinya](https://open-meteo.com/en/licence) | Data cuaca untuk `/info/weather`; atribusi disertakan di respons |
| [Node.js Crypto API](https://nodejs.org/api/crypto.html) | Implementasi hash dan UUID tanpa dependency tambahan |
| [Cat Facts](https://catfact.ninja/), [Dog CEO](https://dog.ceo/dog-api/), dan [Nager.Date](https://github.com/nager/Nager.Date) | Fakta, gambar, metadata negara, dan hari libur |
| [Open ER-API](https://open.er-api.com/), [Where the ISS at?](https://docs.wheretheiss.at/w/developer), dan [Sunrise-Sunset.org](https://sunrise-sunset.org/api) | Kurs, lokasi ISS, dan waktu matahari; sumber dikembalikan dalam respons |
| [JokeAPI](https://jokeapi.dev/v2/), [DummyJSON](https://dummyjson.com/docs/quotes), dan [goQR](https://goqr.me/api/doc/create-qr-code/) | Joke safe-mode, quote, dan URL gambar QR |
| [GitHub REST API](https://docs.github.com/en/rest/search/search), [Wikipedia API](https://www.mediawiki.org/wiki/API:Search), [Open Library](https://openlibrary.org/dev/docs/api/search), dan [PokéAPI](https://pokeapi.co/docs/v2) | Endpoint pencarian/data |
| [Jikan API](https://docs.api.jikan.moe/), [DummyJSON](https://dummyjson.com/docs), [Datamuse](https://www.datamuse.com/api/), [npm Registry Search](https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md), [Stack Exchange API](https://api.stackexchange.com/docs), dan [Apple iTunes Search](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/) | Pencarian anime/manga, data contoh, kata, package, pertanyaan, musik, podcast, dan aplikasi |
| [Wikimedia Commons API](https://commons.wikimedia.org/wiki/Commons:API), [Hipo Universities](https://github.com/Hipo/university-domains-list), dan [REST Countries](https://restcountries.com/) | Pencarian gambar berlisensi, universitas, dan data negara |
| [Aladhan](https://aladhan.com/prayer-times-api), [Quran.com API](https://api-docs.quran.com/), [Al Quran Cloud](https://alquran.cloud/api), [BMKG](https://data.bmkg.go.id/), [TheMealDB](https://www.themealdb.com/api.php), [DictionaryAPI](https://dictionaryapi.dev/), dan [Open-Meteo](https://open-meteo.com/en/docs) | Waktu salat, metadata/teks Al-Qur'an, gempa, resep, definisi, cuaca, dan kualitas udara |
| [TVMaze API](https://www.tvmaze.com/api) | Pencarian serial TV tanpa API key |
| [Sound of Text API](https://soundoftext.com/docs) | Konversi teks menjadi URL audio MP3 untuk `/tools/tts`; teks dikirim ke layanan pihak ketiga |
| [MyMemory](https://mymemory.translated.net/doc/spec.php), [ipapi.co](https://ipapi.co/api/), [TimeAPI](https://timeapi.io/swagger/index.html), [Numbers API](http://numbersapi.com/), [RandomFox](https://randomfox.ca/), dan [random-d.uk](https://random-d.uk/api) | Terjemahan, lookup IP, waktu, fakta angka, dan media hewan |
| [Cobalt API docs](https://github.com/imputnet/cobalt/blob/current/docs/api.md) | Downloader lintas platform via instance milik pengguna; hosted instance dipakai hanya dengan izin |
| [`AlenVelocity/wa-sticker-formatter` (MIT)](https://github.com/AlenVelocity/wa-sticker-formatter) | Referensi persyaratan format sticker; tidak ditambahkan sebagai dependency |
| [`Alinshan/Zoro` (MIT)](https://github.com/Alinshan/Zoro) dan [`phaticusthiccy/PrimonProto` (MIT)](https://github.com/phaticusthiccy/PrimonProto) | Referensi daftar perintah downloader, music, dan sticker yang umum di bot WhatsApp; kode tidak disalin |
| [`sbyuxD/kuroneko-base-api`](https://github.com/sbyuxD/kuroneko-base-api) dan [`DanzzAraAra/kuroneko-base-api`](https://github.com/DanzzAraAra/kuroneko-base-api) | Referensi fitur/docs; tidak ada lisensi yang dinyatakan, jadi kodenya tidak disalin |
| [`FantoX/Atlas-MD` (MIT)](https://github.com/FantoX/Atlas-MD) dan [`neoxr/neoxr-bot` (MIT)](https://github.com/neoxr/neoxr-bot) | Referensi kategori fitur game, tools, converter, pencarian, dan media bot; kode tidak disalin |

📝 Format Penulisan Plugin (Endpoint)

Untuk membuat endpoint baru, buat file `.js` di dalam folder
src/plugins/<kategori>/<nama-fitur>.js.

Template Standar:

export default {
  name: "Nama Endpoint",
  categories: ["downloader"],
  description: "Penjelasan fungsi endpoint ini",
  method: ["GET", "POST"],
  cache: 60, // Opsional: cache response dalam detik (khusus GET)
  params: {
    url: {
      type: "string",
      required: true,
      description: "URL target yang ingin diproses"
    }
  },
  run: async (req, res, { input, signal }) => {
    const url = input.url;

    // Logika proses endpoint
    return {
      title: "Contoh Result",
      target_url: url
    };
  }
};

Untuk kelompok route yang saling terkait, satu modul juga boleh mengekspor
array berisi beberapa definisi plugin. Setiap definisi perlu memiliki `name`,
`category`, `description`, `params`, serta fungsi `run` atau `execute` sendiri;
loader mendaftarkan setiap entri sebagai endpoint mandiri. Lihat contoh di
`src/plugins/catalogs/`.

Mapping URL Otomatis:

| Lokasi File                        | Method     | URL Path             |
| :--------------------------------- | :--------- | :------------------- |
| `src/plugins/downloader/capcut.js` | GET / POST | `/downloader/capcut` |
| `src/plugins/search/pinterest.js`  | GET / POST | `/search/pinterest`  |
| `src/plugins/info/gempa.js`        | GET        | `/info/gempa`        |

📦 Format Output JSON Standar

Semua response distandarisasi secara otomatis:

Success Response (200 OK)

{
  "status": true,
  "creator": "sbyuxD",
  "result": {
    "title": "Sample Result Data",
    "download_url": "https://..."
  }
}

Error Response (400 / 404 / 500 / 504)

{
  "status": false,
  "creator": "sbyuxD",
  "message": "Parameter 'url' wajib diisi (URL target yang ingin diproses)"
}

☁️ Panduan Deploy ke Vercel

Project ini sudah terkonfigurasi dengan vercel.json dan folder api/index.js.

Cara 1: Menggunakan Vercel CLI

npm i -g vercel
vercel

Cara 2: Melalui Dashboard GitHub

1.  Push repository ke akun GitHub kamu.
2.  Buka dashboard Vercel dan pilih Add New Project.
3.  Import repository tersebut dan klik Deploy.
4.  Semua file di dalam src/plugins akan otomatis di-bundle oleh Vercel.

🛠️ Built-in Helper di src/function.js

Saat membuat scraper atau integrasi API luar, kamu bisa langsung memanfaatkan
utility internal:

import { safeFetch, getCache, setCache } from "../../function.js";

// Fetch dengan proteksi timeout & auto User-Agent browser
const response = await safeFetch("https://api.example.com/data", {
  headers: { "Authorization": "Bearer ..." }
}, 15000);

const json = await response.json();

👤 Author

  - Creator: sbyuxD
  - Architecture: Bun / Node.js ESM Dynamic Plugin Engine