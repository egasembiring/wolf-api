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
│   └── index.html           # Single Page UI & Interactive Tester
├── src/
│   ├── media/
│   │   └── ZEPH.jpg         # Asset logo & thumbnail OpenGraph
│   ├── middleware/
│   │   ├── async-handler.js # Forward error dari handler async Express
│   │   ├── error-handler.js # Format respons error terpusat
│   │   └── rate-limit.js    # Upstash REST + fallback limiter memori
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
│   │   │   ├── gempa.js
│   │   │   ├── ping.js
│   │   │   └── weather.js
│   │   ├── maker/
│   │   │   └── brat.js
│   │   ├── search/
│   │   │   ├── pinterest.js
│   │   │   ├── soundcloud.js
│   │   │   └── ytsearch.js
│   │   └── tools/
│   │       ├── base64.js
│   │       ├── hash.js
│   │       ├── shorturl.js
│   │       ├── tempmail.js
│   │       ├── uuid.js
│   │       └── web2apk.js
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
```

Jika Redis gagal atau timeout, request tetap dilindungi limiter memori lokal.
`TRUST_PROXY_HOPS` mengatur jumlah hop proxy tepercaya; default-nya nonaktif,
kecuali di Vercel (`VERCEL=1`) yang memakai satu hop. Atur nilainya hanya sesuai
topologi proxy deployment agar alamat IP dari header yang tidak tepercaya tidak
bisa dipalsukan.

Endpoint tambahan: `GET /maker/brat?text=hello` menghasilkan SVG secara lokal,
sedangkan `GET /tools/shorturl?url=https%3A%2F%2Fexample.com` memakai layanan
TinyURL eksternal.

Endpoint baru lainnya:

| Endpoint | Fungsi |
| :--- | :--- |
| `POST /tools/hash` | SHA-256/SHA-512 untuk teks, maksimum 64 KiB |
| `POST /tools/base64` | Encode/decode Base64 untuk teks UTF-8 |
| `GET /tools/uuid?count=3` | Membuat hingga 20 UUID v4 |
| `GET /info/weather?latitude=-6.2&longitude=106.8` | Cuaca terkini dari Open-Meteo |
| `GET /anime/waifu` | URL gambar anime SFW acak dari Waifu.pics |

Contoh body untuk endpoint POST:

```json
{ "text": "hello", "algorithm": "sha256" }
```

```json
{ "text": "hello", "action": "encode" }
```

Data cuaca menyertakan atribusi Open-Meteo sesuai lisensi CC BY 4.0. Open-Meteo
Free API ditujukan untuk penggunaan non-komersial; periksa ketentuan penyedia
sebelum memakai endpoint ini secara komersial. Endpoint hash hanya untuk
checksum/integritas data, bukan penyimpanan kata sandi.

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
| [`sbyuxD/kuroneko-base-api`](https://github.com/sbyuxD/kuroneko-base-api) dan [`DanzzAraAra/kuroneko-base-api`](https://github.com/DanzzAraAra/kuroneko-base-api) | Referensi fitur/docs; tidak ada lisensi yang dinyatakan, jadi kodenya tidak disalin |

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