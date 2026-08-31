# Glasstech Website

Modern rebuild of [glasstech.com](https://www.glasstech.com), migrated from legacy ASP.NET WebForms to **Astro 7** + **Tailwind CSS 4** and deployed as a Cloudflare Worker.

## Quick Start

```bash
# Requires Node.js 22.12+
npm install
npm run dev      # http://localhost:4321
npm run build    # output → dist/
npm run preview  # build and preview with wrangler dev
npm test         # build + Worker smoke tests
```

To test form submissions locally, copy `.dev.vars.example` to `.dev.vars` and add a Resend API key:

```bash
cp .dev.vars.example .dev.vars
# edit .dev.vars with RESEND_API_KEY and, optionally, FROM_EMAIL
```

## Project Structure

```
glasstech-website/
├── src/
│   ├── components/     # Header, Footer, MarketCard, ContactForm, etc.
│   ├── data/           # Navigation, URL map, scraped page content
│   ├── layouts/        # BaseLayout
│   ├── lib/            # Shared Worker helpers, including Resend email delivery
│   ├── pages/          # 54 static routes (auto-generated + custom)
│   │   └── api/        # Cloudflare Worker form handlers
│   └── styles/         # Tailwind theme with Glasstech brand colors
├── public/
│   ├── downloads/      # Product literature PDFs (synced from legacy site)
│   ├── images/         # Brand assets from live site
│   └── robots.txt
├── scripts/
│   ├── scrape.mjs           # Re-scrape content from legacy site
│   ├── download-pdfs.mjs    # Sync PDFs from legacy /downloads/
│   ├── generate-pages.mjs   # Regenerate Astro page files
│   └── generate-redirects.mjs
├── test/                     # Wrangler config and Worker runtime smoke tests
├── wrangler.jsonc            # Cloudflare Worker entrypoint, assets, compatibility
├── redirects.web.config     # IIS 301 redirect map (61 rules)
└── dist/                    # Production build output
```

## Pages (54 total)

| Section | Routes |
|---------|--------|
| Home | `/` |
| About | `/about` + 5 subpages |
| Products | `/products` + Solar (7), Automotive (13), Architectural (5), Aftermarket (7) |
| Support | `/support` + 3 subpages |
| News & Events | `/news-events` + 3 subpages |
| Inspection | `/inspection` + 4 subpages |
| Contact | `/contact` |
| Privacy | `/privacy-policy` |
| 404 | `/404` |

## Cloudflare deployment

The site deploys automatically to Cloudflare Workers on every push to `main` via [`.github/workflows/deploy-cloudflare.yml`](.github/workflows/deploy-cloudflare.yml). You can also trigger a deploy manually from the GitHub Actions tab (**Deploy to Cloudflare** → **Run workflow**).

The Worker entrypoint is provided by `@astrojs/cloudflare` and configured in [`wrangler.jsonc`](wrangler.jsonc). Keep the `nodejs_compat` compatibility flag enabled; the Worker smoke tests cover the runtime failure mode where Astro's server bundle throws `process is not defined` without it.

### Required GitHub Actions secrets

Add these in the repository settings under **Settings → Secrets and variables → Actions**:

| Secret | Description |
|--------|-------------|
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token with permission to deploy Workers |
| `CLOUDFLARE_ACCOUNT_ID` | Optional. Only needed if deploy fails to resolve an account from the API token. Use the **Account ID** from the [dashboard](https://dash.cloudflare.com/) sidebar (32-character hex), not a zone ID. |

### Create a Cloudflare API token

1. Open [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens) → **Create Token**.
2. Use the **Edit Cloudflare Workers** template, or create a custom token with at least:
   - **Account → Workers Scripts → Edit**
   - **Account → Account Settings → Read**
3. Copy the token into the `CLOUDFLARE_API_TOKEN` GitHub secret.

After the first successful deploy, map your custom domain in the Cloudflare dashboard (Workers & Pages → `glasstech` → **Settings → Domains & Routes**).

### Form email configuration

The contact form and tooling questionnaire are handled by Worker API routes:

| Browser form | Worker route | Required fields |
|--------------|--------------|-----------------|
| `src/components/ContactForm.astro` | `POST /api/contact` | `name`, `company`, `country`, `email`, `phone` |
| `src/components/ToolingQuestionnaireForm.astro` | `POST /api/tooling-questionnaire` | `contact`, `partName`, `modelName`, `customer`, `phone`, `email`, `location`, `furnaceNumber` |

Both routes call `src/lib/sendEmail.ts`, which sends plain-text emails through Resend. Missing form fields return `400`, missing email configuration returns `500`, Resend failures return `502`, and successful submissions return `{ "ok": true }`.

Production email settings are Cloudflare Worker bindings, not values committed to the repository:

```bash
wrangler secret put RESEND_API_KEY
wrangler secret put FROM_EMAIL # optional; defaults to Resend's onboarding sender
```

The current route constants send contact and tooling submissions to `michael.d.christman@gmail.com` for testing. Update `CONTACT_EMAIL` in `src/pages/api/contact.ts` and `TOOLING_EMAIL` in `src/pages/api/tooling-questionnaire.ts` before production handoff if the destination inbox changes.

### GitHub Pages

If GitHub Pages is still enabled on this repo, it may run Jekyll builds that fail on Astro output. Disable Pages under **Settings → Pages** if you no longer need it.

## Testing and troubleshooting

```bash
npm test
```

The test script runs `npm run build` and then `node --test test/*.test.mjs`.

- `test/wrangler-config.test.mjs` verifies that `wrangler.jsonc` keeps `nodejs_compat` enabled.
- `test/worker-smoke.test.mjs` boots the built Worker with `wrangler dev` on port `18787`, injects test Resend bindings, and requests the home page, contact page, tooling questionnaire page, and empty API submissions.
- If the smoke test times out, check for another process already using port `18787` or for a Worker startup error before changing the timeout.

## Deployment to IIS

### 1. Build the site

```bash
npm run build
```

This produces the Cloudflare adapter output in `dist/`.

### 2. Copy files to IIS

Copy the entire contents of `dist/` to the IIS site root (e.g. `C:\inetpub\wwwroot\glasstech`).

Also copy from the legacy server if needed:
- Any additional assets not included in this build

Product literature PDFs live in `public/downloads/` and are synced from the legacy site with `node scripts/download-pdfs.mjs`.

### 3. Configure IIS redirects

Copy `redirects.web.config` to the IIS site root. This file contains 301 permanent redirects for all legacy `.aspx` URLs:

```
default.aspx          → /
Aboutus.aspx          → /about
321Automotive.aspx    → /products/automotive/db-4
Contactus.aspx        → /contact
... (61 rules total)
```

**Prerequisites:**
- Install [IIS URL Rewrite Module](https://www.iis.net/downloads/microsoft/url-rewrite)
- Ensure `web.config` (this file) is deployed alongside the static files

### 4. IIS site configuration

- **Default document:** `index.html`
- **Static content:** Enable serving of `.html`, `.css`, `.js`, `.svg`, `.webp`, `.pdf`
- **Error pages:** 404 is handled via `404.html` in the build output
- **HTTPS:** Recommended; configure SSL certificate as usual

### 5. Forms

The current contact and tooling forms post to Cloudflare Worker API routes. A static IIS copy can render the pages, but form submissions require equivalent server endpoints or a proxy to `/api/contact` and `/api/tooling-questionnaire`. Prefer the Cloudflare Worker deployment when production form handling is required.

## Re-scraping Content

If the legacy site content changes before final cutover:

```bash
node scripts/scrape.mjs
node scripts/generate-pages.mjs
node scripts/generate-redirects.mjs
npm run build
```

## Brand Colors (Tailwind theme)

| Token | Hex | Usage |
|-------|-----|-------|
| `primary` | `#4a5b73` | Headers, links |
| `chrome` | `#323d4e` | Dark text, footer |
| `body` | `#545557` | Body text |
| `accent` | `#b3282e` | CTAs, buttons only |

## Tech Stack

- [Astro 7](https://astro.build/) — site framework
- [Tailwind CSS 4](https://tailwindcss.com/) — utility-first styling
- [@astrojs/cloudflare](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) — Worker adapter for SSR/API routes and static assets
- [Inter](https://fonts.google.com/specimen/Inter) — typography
- [@astrojs/sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/) — auto-generated sitemap
- [Resend](https://resend.com/) — transactional email API used by Worker form handlers

## License

Proprietary — © Glasstech, Inc.
