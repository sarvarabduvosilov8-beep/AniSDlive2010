# AniSDlive

**AniSDlive** — o'zbek tilidagi anime sayti: anime katalogi, onlayn pleyer, Telegram bot va Telegram Mini App, admin panel va **Dilnura AI** bo'limi — hammasi bitta Next.js ilovada.

## Havolalar

| Narsa | Havola |
|---|---|
| Sayt (jonli) | https://anisdlive-duw5ds.freebuff.site |
| Sayt (preview) | https://anisdlive-duw5ds-preview.freebuff.site |
| Telegram bot | https://t.me/anisdlived_bot (@anisdlived_bot) |
| Telegram kanal | https://t.me/AniSDlive |
| Media papkasi (Google Drive) | https://drive.google.com/drive/folders/1jURvO3wBqH_06BG1NVdmR_DktU3Ne1KT |
| Repozitoriy | https://github.com/sarvarabduvosilov8-beep/AniSDlive2010 |

Sayt **Freebuff Sites**'da (Cloudflare Workers, OpenNext) joylashgan.

## Asosiy imkoniyatlar

- **Anime katalogi:** qidiruv, janrlar, anime sahifasi, qismlar ro'yxati, reyting va izohlar, sevimlilar, ko'rish tarixi, o'zbek/ingliz interfeysi.
- **Pleyer:** qismlar archive.org pleyeri yoki Google Drive preview orqali oqadi. Qism manbasi sifatida tashqi havola, Telegram fayl yoki **Google Drive ommaviy havolasi** ishlatilishi mumkin.
- **Google Drive (OAuth'siz):** admin panelda Drive faylining "havolasi bor har kim" havolasi kiritiladi (`drive.google.com/file/d/<id>/view` yoki `open?id=<id>`). Havoladan fayl ID ajratiladi. Video qism sifatida, rasm esa poster sifatida ishlatiladi. Client ID, Secret yoki refresh token kerak emas. Yopiq yoki noto'g'ri havola uchun admin tushunarli xabar oladi. Mavjud Supabase/Blob yuklash usuli ham ishlaydi.
- **Qish / qor effekti (WinterFX):** saytda qor zarralari effekti.
- **Admin panel:** anime va qismlar qo'shish, poster yuklash yoki Drive rasm havolasi, izohlar moderatsiyasi, foydalanuvchilar, so'rovlar, statistika, saqlash sozlamalari, bot sozlamalari, AI sozlamalari.
- **Dilnura AI:** admin uchun AI yordamchi bo'limi. Parol faqat server tomonida tekshiriladi — `DILNURA_AI_PASSWORD` env o'zgaruvchisi yoki ma'lumotlar bazasidagi `dilnura_ai_password_hash` kaliti orqali. Parol kodga yozilmaydi.
- **Telegram bot (@anisdlived_bot):** o'zbekcha buyruqlar, majburiy kanal obunasi (@AniSDlive), kod orqali anime qidirish (`101`, `#101`, `/code 101`), anime kartalari va qismlar paneli, video qabul qilish, Mini App (`/tg`) orqali avtomatik kirish.
- **Saqlash:** Turso BLOB (posterlar), Cloudflare R2, Vercel Blob, Backblaze B2, Tigris, UploadThing va Google Drive havolalari.

## Dasturlash tillari

- **TypeScript** (asosiy til: `.ts` va `.tsx`)
- **CSS** (uslublar)
- **SQL** (Turso / libSQL jadvallari)
- **JSON / JSONC** (sozlamalar)

## Dasturiy ta'minot va kutubxonalar

| Qism | Texnologiya |
|---|---|
| Framework | Next.js 16 (App Router), React 19, React DOM 19 |
| Til | TypeScript 5 |
| Ma'lumotlar bazasi | Turso (libSQL) — `@libsql/client/web` |
| Postgres (ixtiyoriy) | Neon — `@neondatabase/serverless` |
| Fayl saqlash | `@vercel/blob`, `uploadthing`, S3-mos xizmatlar (R2, B2, Tigris) |
| Telegram | Telegram Bot API (webhook: `/api/telegram`) |
| AI | OpenAI-mos API (Dilnura AI), Gemini-mos endpoint |
| Hosting / build | Freebuff Sites, Cloudflare Workers, OpenNext (`@opennextjs/cloudflare`), Wrangler |
| Pleyer | archive.org embed, Google Drive preview iframe |

## Loyiha tuzilmasi

```text
app/                     Next.js App Router
  page.tsx               Bosh sahifa (katalog)
  watch/[slug]/[ep]/     Anime qismini ko'rish sahifasi
  admin/                 Admin panel sahifalari (anime, settings, storage, ai, ...)
  api/                   API route'lar (poster, telegram, admin/ai, upload, ...)
components/              React komponentlar (Player, WinterFX, AdminAnimeForm, ...)
lib/                     Server logika
  db.ts, queries.ts      Ma'lumotlar bazasi va so'rovlar
  telegram.ts            Telegram bot logikasi
  bot-watch.ts           Bot orqali anime/qism kuzatuvi
  providers/google-drive.ts  Drive havolasini tekshirish va oqimlash
  storage.ts, storage-providers.ts  Saqlash xizmatlari
  actions/admin.ts       Admin server action'lari
  ai-agent.ts            Dilnura AI
  auth.ts                Admin sessiya va parol hash
public/                  Rasmlar (logo, poster fonlari, admin fonlari)
package.json             Loyiha bog'liqliklari va skriptlar
next.config.ts           Next.js sozlamalari
.env.example             Muhit o'zgaruvchilari nomlari (bo'sh qiymatlar)
```

## Lokal ishga tushirish

```bash
# 1. Bog'liqliklarni o'rnatish
npm install

# 2. Muhit o'zgaruvchilarini tayyorlash
cp .env.example .env.local
# .env.local faylini to'ldiring (qiymatlarni hech qayerda e'lon qilmang)

# 3. Dev serverni ishga tushirish
npm run dev
# Sayt: http://localhost:3000

# 4. Production build va tekshiruv
npm run build
npm run typecheck
```

Birinchi ishga tushirishda jadvallar avtomatik yaratiladi va janrlar qo'shiladi.

### Birinchi admin

1. `/setup` sahifasini oching (admin hali yo'q bo'lsagina ishlaydi).
2. Username va parolni kiriting → admin yaratiladi va `/admin` ga o'tasiz.
3. Admin parolini `/admin/settings` sahifasida o'zgartirish mumkin.

### Dilnura AI paroli

Parol serverda tekshiriladi:

- `DILNURA_AI_PASSWORD` env o'zgaruvchisi (ustuvor), yoki
- ma'lumotlar bazasidagi `settings` jadvalida `dilnura_ai_password_hash` (hash ko'rinishida).

Parolni repo'ga yoki kodga yozmang.

### Telegram botni ulash

1. BotFather'da bot yaratib, tokenni env'ga qo'ying (`TELEGRAM_BOT_TOKEN`).
2. Botni **@AniSDlive** kanaliga admin qilib qo'shing ("Post messages" huquqi bilan).
3. `/admin/settings` sahifasida: **Webhook ulash**, **Buyruqlarni yangilash**, **Mini App menyusi**.
4. Mini App'ni BotFather'da `/newapp` orqali ro'yxatdan o'tkazing (URL: `SITE_URL/tg`).

## Kerakli muhit o'zgaruvchilari (faqat nomlar)

To'liq ro'yxat `.env.example` faylida. Asosiylari:

| Nomi | Nima uchun |
|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Turso ma'lumotlar bazasi (asosiy) |
| `TELEGRAM_BOT_TOKEN` | Telegram bot tokeni (@anisdlived_bot) |
| `TELEGRAM_WEBHOOK_SECRET` | Webhook maxfiy kaliti (ixtiyoriy) |
| `TELEGRAM_INGEST_BOT_TOKEN`, `TELEGRAM_INGEST_SECRET` | Bot orqali kontent qabul qilish |
| `TELEGRAM_IMPORT_BOT_TOKEN` | Kontent import boti |
| `SITE_URL` | Saytning to'liq manzili |
| `DILNURA_AI_PASSWORD` | Dilnura AI kirish paroli |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | Dilnura AI uchun AI xizmati |
| `OPENAI_API_KEY`, `GEMINI_BASE_URL`, `GEMINI_MODEL` | Alternativ AI provayderlar |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob |
| `R2_*`, `B2_*`, `TIGRIS_*` | S3-mos saqlash xizmatlari |
| `UPLOADTHING_TOKEN`, `UPLOADTHING_SECRET` | UploadThing |
| `NEON_DATABASE_URL`, `DATABASE_URL` | Neon Postgres (ixtiyoriy) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID` | Google Drive OAuth (ixtiyoriy; havola usuli uchun kerak emas) |
| `SERVER_ACTION_ORIGINS` | Qo'shimcha ruxsat etilgan origin'lar |

## Xavfsizlik

- Parollar, API kalitlari, tokenlar va admin/Dilnura paroli repo'ga qo'yilmaydi.
- `.env` va `.env.local` fayllari `.gitignore` orqali chiqarib tashlanadi.
- Repo'da faqat `.env.example` fayli bor — u faqat nomlarni ko'rsatadi, qiymatlari bo'sh.
- Google Drive havola usuli OAuth kalitlarini talab qilmaydi.
