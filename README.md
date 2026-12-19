# Celebration & Surprise Booking Platform (Mumbai)

Monorepo (`npm` workspaces) with:

- `apps/web` — React 18, Vite, TypeScript (`strict`), Tailwind CSS, shadcn/ui, TanStack Query, React Router, React Hook Form, Zod
- `apps/api` — Node.js 20+, Express, TypeScript (`strict`), Prisma 7 (`@prisma/adapter-pg`), PostgreSQL, Zod, Helmet, Pino, Vitest
- `packages/shared` (`@celebration/shared`) — Shared Zod schemas, DTO types, role-permission map, money helpers (`formatINR`, `rupeesToPaise`)

---

## 1. Prerequisites & PostgreSQL Setup

Install **Node.js 20+** and **npm 10+**.

### Option A: Docker Compose (Recommended for quick local dev)

```bash
docker compose up -d
```

This starts PostgreSQL 16 on `localhost:5433` (mapped from container port `5432` so it won't conflict with any local PostgreSQL on `5432`) with:

- User: `celebration`
- Password: `celebration_dev_password`
- Database: `celebration_db`

Set `DATABASE_URL` in `apps/api/.env` to use port `5433`:

```env
DATABASE_URL=postgresql://celebration:celebration_dev_password@localhost:5433/celebration_db?schema=public
```

### Option B: Local PostgreSQL Installation (Without Docker)

1. **Windows**: Download the official PostgreSQL 16 installer from [postgresql.org/download/windows](https://www.postgresql.org/download/windows/) (or install via `winget install PostgreSQL.PostgreSQL.16`).
2. **macOS**: `brew install postgresql@16 && brew services start postgresql@16`
3. **Ubuntu/Debian**: `sudo apt update && sudo apt install -y postgresql postgresql-contrib`
4. Create the database and user matching `apps/api/.env.example`:

```sql
CREATE USER celebration WITH PASSWORD 'celebration_dev_password';
CREATE DATABASE celebration_db OWNER celebration;
```

Or connect as `postgres` and run:

```bash
psql -U postgres -c "CREATE USER celebration WITH PASSWORD 'celebration_dev_password';"
psql -U postgres -c "CREATE DATABASE celebration_db OWNER celebration;"
```

---

## 2. Environment Setup

Copy the example files (already created for local dev and git-ignored):

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

### Mode A: Same-Origin (Default — Vite Dev Proxy in Dev, Nginx in Production)

In this mode, `apps/web` uses relative URLs (`/api/...`) and Vite proxies `/api` and `/uploads` to `http://localhost:4000`. CORS is disabled on the API.

**`apps/web/.env`**:

```env
VITE_API_URL=
```

**`apps/api/.env`** (relevant keys):

```env
NODE_ENV=development
PORT=4000
APP_URL=http://localhost:5173
TRUST_PROXY=false
CORS_ORIGINS=
COOKIE_DOMAIN=
COOKIE_SAMESITE=lax
```

_(In production behind Nginx on a single domain, set `NODE_ENV=production`, `TRUST_PROXY=1`, `APP_URL=https://yourdomain.com`, `CORS_ORIGINS=`, `COOKIE_SAMESITE=lax`.)_

### Mode B: Separate Origins (CORS Mode)

In this mode, `apps/web` (`http://localhost:5173`) sends requests directly to `http://localhost:4000` with `credentials: 'include'`.

**`apps/web/.env`**:

```env
VITE_API_URL=http://localhost:4000
```

**`apps/api/.env`** (relevant keys):

```env
NODE_ENV=development
PORT=4000
APP_URL=http://localhost:5173
TRUST_PROXY=false
CORS_ORIGINS=http://localhost:5173
COOKIE_DOMAIN=
COOKIE_SAMESITE=lax
```

> **Note on `COOKIE_SAMESITE=none`**: Browsers require `Secure: true` (HTTPS) when `SameSite=none`. In local HTTP dev (`localhost:5173` -> `localhost:4000`), `localhost` is same-site, so `COOKIE_SAMESITE=lax` works over HTTP with `credentials: 'include'`.

---

## 3. Running & Testing

```bash
# Install all workspace dependencies
npm install

# Generate Prisma Client
npm run db:generate -w @celebration/api

# Run both apps/api (port 4000) and apps/web (port 5173)
npm run dev
```

Open `http://localhost:5173` to view the Health Check page.

### Other Workspace Scripts

```bash
npm run typecheck   # Typecheck shared, api, and web
npm run lint        # ESLint across all workspaces
npm run format      # Prettier write
npm run test        # Run Vitest suite (pure unit tests run without a database)
npm run build       # Production build: shared -> api -> web
npm start           # Start compiled API server (apps/api/dist/server.js)
npm run db:migrate  # Run Prisma migrations (requires PostgreSQL)
npm run db:seed     # Run seed script (requires PostgreSQL)
npm run db:studio   # Open Prisma Studio (requires PostgreSQL)
```

### Tests & Database Requirements

- **Pure unit tests** (`apps/api/tests/unit.test.ts`): Test `@celebration/shared` helpers, Zod env parsing, central error handling, and SEO escaping. **No database required.**
- **Integration / health DB checks**: Require PostgreSQL running (`docker compose up -d` or local Postgres). Run with `npm run test:integration -w @celebration/api`.

---

## 4. Production SEO HTML Injection & Testing (`WEB_DIST_DIR`)

In production, Express serves the built `apps/web/dist` directory (`WEB_DIST_DIR`) and injects per-page `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph / Twitter tags, and JSON-LD directly from PostgreSQL.

- **Nginx routing**: Proxy `/api`, `/uploads`, `/sitemap.xml`, `/robots.txt`, and public page routes to Express (or serve `/assets` directly from `apps/web/dist/assets` with `immutable` caching and pass all HTML routes to Express).
- **Important deploy note**: Express reads `WEB_DIST_DIR/index.html` once at startup and caches it in memory. Always reload/restart the API process (`pm2 reload api`) on every deploy.

### Testing Injected SEO Tags Locally

```bash
npm run seo:preview
```

In another terminal, inspect an experience page, `/sitemap.xml`, and `/robots.txt`:

```bash
curl -i http://localhost:4000/experience/rose-gold-sequins-birthday-backdrop
curl -i http://localhost:4000/sitemap.xml
curl -i http://localhost:4000/robots.txt
```

### Checking WhatsApp Link Previews

1. Expose your local `seo:preview` port (`4000`) over HTTPS using a tunnel (such as `cloudflared tunnel --url http://localhost:4000`), or deploy to staging.
2. Paste the URL into a WhatsApp chat or the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) to inspect `og:title`, `og:description`, and `og:image`.

---

## 5. Pre-Launch Checklist

Before going live with real traffic:

- Remove or replace all **seeded sample reviews** (fake reviews in `Product` / `AggregateRating` structured data can be penalised by search engines).
- Remove or replace the **seeded sample coupons** (`CELEBRATE10`, `FLAT300`) and **placeholder SVG images** under `apps/web/public/placeholders/`.
- Replace placeholder **CMS page copy** (`about`, `terms`, `privacy`, `refund-policy`), **`support_phone`**, **`whatsapp_number`**, **`owner_email`**, and **`social_links`** in Admin Settings.
- Remove or rotate the seeded `STAFF` demo account (`staff.demo@celebration.local`) and ensure `ADMIN_PASSWORD` is a strong unique password.

