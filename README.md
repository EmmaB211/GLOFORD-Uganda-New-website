# GLOFORD Uganda — React + Node.js + PostgreSQL

This repository contains a React public website, an Express/PostgreSQL API, protected administration portal, and a static GitHub Pages preview.

## Requirements

- Node.js 20 or newer
- Docker Desktop or a reachable PostgreSQL 16 server

## Local setup

```powershell
npm install
Copy-Item .env.example .env
```

Edit `.env` and set unique values for `DB_PASSWORD`, `JWT_SECRET`, and optionally `ADMIN_EMAIL` / `ADMIN_PASSWORD_HASH`.
Generate a JWT secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Start PostgreSQL 16:

```powershell
docker compose up -d
docker compose ps
npm run db:check
npm run db:setup
```

Run the frontend and API:

```powershell
npm run build
npm start
```

Open `http://localhost:3001`. For Vite hot reload on port 5173, run `npm run client` in a second terminal while the API is running. Vite proxies `/api` and uploaded `/uploads` files to the API port from `PORT` in `.env` (default 3001); set `API_PROXY_TARGET` before starting Vite to override the target. Re-running `npm run seed` preserves database edits, seeds missing content rows, and only adds new page defaults where a page field is absent.

## Administrator setup

Create or update an administrator in PostgreSQL:

```powershell
npm run admin:create
```

Alternatively, set `ADMIN_EMAIL` and a bcrypt hash in `ADMIN_PASSWORD_HASH`. Generate a hash with:

```powershell
node -e "const bcrypt=require('bcryptjs'); bcrypt.hash('USE-A-STRONG-UNIQUE-PASSWORD',12).then(console.log)"
```

Never commit passwords or hashes. Open `http://localhost:3001/admin`.

Administrators can select **Forgot password?** on the sign-in page to request a reset email. Reset links are single-use and expire after 30 minutes. Password reset email requires Microsoft Graph to be configured and `APP_URL` to point to the public site URL. The reset form can suggest a strong password; it requires at least 12 characters with uppercase and lowercase letters, a number, and a symbol. Environment-configured administrator credentials (`ADMIN_EMAIL` / `ADMIN_PASSWORD_HASH`) must be changed through deployment configuration rather than the email reset flow.

The dashboard provides form-based editors for site settings, page text and images, CoSPA 1–6, team members, partner listings, and news. Repeating sections have add/remove controls, and image fields accept direct HTTP(S) image URLs or uploaded files. The Team editor includes repeatable social-media links for each person. The Photos & reports tab accepts single or multiple JPEG, PNG, WebP, GIF, or AVIF uploads (10 MB per image) and PDF reports (25 MB maximum); uploaded PDFs are published on the public Reports page and can be removed from the dashboard. Uploads are stored under `public/uploads/`, so production deployments must use persistent storage and include that directory in backups. Changes to content are saved in PostgreSQL.

Submission management and newsletter viewing/export are also available there. Upload and report management APIs require an authenticated admin session; uploaded photos and published report PDFs are intentionally public.

## Forms and Microsoft 365 email

Contact, volunteer, partner, and suggestion submissions persist in PostgreSQL. When Microsoft Graph is configured, form submissions notify `CONTACT_EMAIL` and send a receipt to the submitter (never to an anonymous suggestion sender). New or reactivated newsletter subscribers receive a welcome message; active duplicate subscriptions do not trigger repeat emails. Newsletter addresses remain deduplicated and are available for admin export. Email failures do not discard saved submissions or subscriptions and are reported accurately in the form response.

Use a Microsoft 365 work/school tenant and register an application in Microsoft Entra:

1. Add Microsoft Graph **Application** permission `Mail.Send` and grant tenant admin consent.
2. Create a client secret and configure `MS_TENANT_ID`, `MS_CLIENT_ID`, and `MS_CLIENT_SECRET` in the server `.env`. Set `MS_SENDER_EMAIL` to the authorized mailbox; if omitted, `CONTACT_EMAIL` is used.
3. Restrict the application's send-as scope to the designated mailbox using Exchange Online Application RBAC where available. Keep all credentials on the server; never add them to frontend settings.
4. Restart the API and check `GET /api/health`. Its `email` field reports whether the Microsoft Graph settings are present. Send a test form submission and a new newsletter subscription to confirm delivery. If Microsoft denies sending, verify admin consent, the mailbox address, and the application's mailbox scope.

The application requests a Microsoft Graph client-credentials access token per token lifetime and sends plain-text messages via `/users/{mailbox}/sendMail`. This avoids storing a Microsoft account password or using Basic SMTP authentication. Newsletter welcome emails are implemented; composing and broadcasting newsletter campaigns is not part of the current dashboard.

## Tests and static preview

```powershell
npm test
npm run build
npm run audit
```

`dist/` is the static preview bundle. It includes checked-in JSON and public assets, but API-only forms, admin editing, and dashboard uploads are unavailable on GitHub Pages. To include a report in a static preview, commit its PDF under `public/uploads/reports/` and add its metadata to `public/data/reports.json`. The included GitHub Actions workflow deploys `dist/` to Pages. Configure Pages to use GitHub Actions.

## Production deployment

1. Provision Node.js and PostgreSQL 16 with private database networking and HTTPS. Mount persistent storage for `public/uploads/` and back it up.
2. Set secure production environment variables: database credentials, `JWT_SECRET`, `NODE_ENV=production`, `APP_URL`, Microsoft Entra app credentials for email, and optional `ADMIN_EMAIL`/`ADMIN_PASSWORD_HASH`.
3. Run `npm ci`, `npm run migrate`, `npm run seed`, and `npm run build`.
4. Start `npm start` with PM2/systemd/container orchestration behind a TLS reverse proxy.
5. Use secure backups, prevent public PostgreSQL exposure, and restrict admin account creation and `/admin` access.

The API uses PostgreSQL 16, initializes required tables and exposes health at `/api/health`. Legacy `.html` URLs redirect to React routes.
