# Glasstech Website

Modern rebuild of [glasstech.com](https://www.glasstech.com), migrated from legacy ASP.NET WebForms to **Astro 7** + **Tailwind CSS 4** and served by **Cloudflare Workers**. Most pages are static content, while form submissions run through Worker API routes.

## Quick Start

```bash
# Requires Node.js 22.15+ for the current Astro/Vite dependency tree
npm install
npm run dev      # http://localhost:4321
npm run build    # output -> dist/
npm run preview  # preview production build
```

To exercise the contact or tooling questionnaire forms locally, create Worker bindings first:

```bash
cp .dev.vars.example .dev.vars
# Edit .dev.vars and set RESEND_API_KEY. FROM_EMAIL is optional.
npm run preview
```

`npm run test` builds the site and runs the Node test suite, including Worker smoke tests that boot `wrangler dev` and request key pages and API routes.

## Project Structure

```
glasstech-website/
├── src/
│   ├── components/     # Header, Footer, MarketCard, ContactForm, etc.
│   ├── data/           # Navigation, URL map, scraped page content
│   ├── lib/            # Shared Worker helpers, including Resend delivery
│   ├── layouts/        # BaseLayout
│   ├── pages/          # 55 content routes plus 2 Worker API routes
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
├── test/                    # Worker runtime and config regression tests
├── wrangler.jsonc           # Cloudflare Worker runtime configuration
├── redirects.web.config     # IIS 301 redirect map for legacy URLs
└── dist/                    # Production build output
```

## Pages and routes

| Section | Routes |
|---------|--------|
| Home | `/` |
| About | `/about` + 5 subpages |
| Products | `/products` + Solar (6 subpages), Automotive (12), Architectural (4), Aftermarket (7) |
| Support | `/support` + Technical Support |
| News & Events | `/news-events` + 3 subpages |
| Inspection | `/inspection` + 4 subpages |
| Contact | `/contact` |
| Privacy | `/privacy-policy` |
| 404 | `/404` |
| API | `POST /api/contact`, `POST /api/tooling-questionnaire` |

## Runtime architecture

- `astro.config.mjs` uses `@astrojs/cloudflare`, so production requests run through the Worker entrypoint in `wrangler.jsonc`.
- Static assets are emitted to `dist/` and bound to the Worker as `ASSETS`.
- `wrangler.jsonc` must include the `nodejs_compat` compatibility flag. Astro's server runtime depends on Node-compatible globals; without this flag, pages can fail in Workers with `process is not defined`.
- API routes that submit email set `export const prerender = false` and read Cloudflare bindings from `cloudflare:workers`.

## Forms and email delivery

The contact and tooling questionnaire forms submit `FormData` to Worker API routes and send plain-text emails with Resend through `src/lib/sendEmail.ts`.

### Required bindings

| Binding | Required | Purpose |
|---------|----------|---------|
| `RESEND_API_KEY` | Yes | Bearer token for `https://api.resend.com/emails`. Missing keys return HTTP 500. |
| `FROM_EMAIL` | No | Sender address. Defaults to `Glasstech Website <onboarding@resend.dev>`, which is useful for Resend test accounts but limited to the account's verified recipient. |

For local Worker previews, put these in `.dev.vars`. For production, set them on the Cloudflare Worker:

```bash
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put FROM_EMAIL   # optional; use a verified glasstech.com sender before cutover
```

### API contract

`POST /api/contact`

- Required fields: `name`, `company`, `country`, `email`, `phone`
- Optional fields: `product`, `message`
- Sends a subject of `Glasstech Website Inquiry from {name}`.

`POST /api/tooling-questionnaire`

- Required fields: `contact`, `partName`, `modelName`, `customer`, `phone`, `email`, `location`, `furnaceNumber`
- Optional fields include part specifications, fixture notes, and math data metadata.
- Large math data files are not uploaded through the form; the questionnaire page instructs customers to email those files separately to `tooling@glasstech.com`.

Both routes return:

| Status | Meaning |
|--------|---------|
| `200` | Email accepted by Resend and `{ "ok": true }` returned. |
| `400` | Required fields are missing. |
| `500` | `RESEND_API_KEY` is not configured. |
| `502` | Resend rejected or failed the email request. |

## Cloudflare deployment

The site deploys automatically to Cloudflare Workers on every push to `main` via [`.github/workflows/deploy-cloudflare.yml`](.github/workflows/deploy-cloudflare.yml). You can also trigger a deploy manually from the GitHub Actions tab (**Deploy to Cloudflare** -> **Run workflow**).

### Required GitHub secrets

Add these in the repository settings under **Settings → Secrets and variables → Actions**:

| Secret | Description |
|--------|-------------|
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token with permission to deploy Workers |

### Create a Cloudflare API token

1. Open [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens) → **Create Token**.
2. Use the **Edit Cloudflare Workers** template, or create a custom token with at least:
   - **Account → Workers Scripts → Edit**
   - **Account → Account Settings → Read**
3. Copy the token into the `CLOUDFLARE_API_TOKEN` GitHub secret.

After the first successful deploy, map your custom domain in the Cloudflare dashboard (Workers & Pages → `glasstech` → **Settings → Domains & Routes**).

### GitHub Pages

If GitHub Pages is still enabled on this repo, it may run Jekyll builds that fail on Astro output. Disable Pages under **Settings → Pages** if you no longer need it.

## Legacy IIS static fallback

Cloudflare Workers is the production target because it serves the API routes used by the forms. IIS can still serve static pages and legacy redirect rules for validation or fallback, but form submissions will not work from a static-only IIS deployment unless equivalent server-side handlers are provided.

### 1. Build the site

```bash
npm run build
```

This produces the Cloudflare build output in `dist/`. For IIS fallback use, only the generated static assets are applicable; Worker API routes are not served by IIS.

### 2. Copy files to IIS

Copy the generated static assets from `dist/` to the IIS site root (e.g. `C:\inetpub\wwwroot\glasstech`).

Also copy from the legacy server if needed:
- Any additional assets not included in this build

Product literature PDFs live in `public/downloads/` and are synced from the legacy site with `node scripts/download-pdfs.mjs`.

### 3. Configure IIS redirects

Copy `redirects.web.config` to the IIS site root. This file contains 301 permanent redirects for all legacy `.aspx` URLs:

```
default.aspx          -> /
Aboutus.aspx          -> /about
321Automotive.aspx    -> /products/automotive/db-4
Contactus.aspx        -> /contact
ToolQ.aspx            -> /products/aftermarket/tooling/questionnaire
```

**Prerequisites:**
- Install [IIS URL Rewrite Module](https://www.iis.net/downloads/microsoft/url-rewrite)
- Ensure `web.config` (this file) is deployed alongside the static files

### 4. IIS site configuration

- **Default document:** `index.html`
- **Static content:** Enable serving of `.html`, `.css`, `.js`, `.svg`, `.webp`, `.pdf`
- **Error pages:** 404 is handled via `404.html` in the build output
- **HTTPS:** Recommended; configure SSL certificate as usual

## Re-scraping Content

If the legacy site content changes before final cutover:

```bash
node scripts/scrape.mjs
node scripts/generate-pages.mjs
node scripts/generate-redirects.mjs
npm run build
```

`scripts/generate-pages.mjs` keeps custom pages such as `src/pages/contact.astro` and `src/pages/products/aftermarket/tooling/questionnaire.astro`; review generated diffs before committing because scraped legacy content can overwrite generated product and support pages.

## Troubleshooting

| Symptom | Check |
|---------|-------|
| `node:module` does not export `registerHooks` during `astro build` | Use Node.js 22.15 or newer. Node 22.14 and older satisfy the historical package engine but cannot load the current dependency tree. |
| `process is not defined` in Worker responses | Confirm `wrangler.jsonc` includes `nodejs_compat`; run `npm run test` to exercise the Worker runtime. |
| `dist/server not found` during tests | Run `npm run build` first, or use `npm run test` which builds before running `node --test`. |
| Worker smoke tests time out waiting for `wrangler dev` | Slow or wrapped `npx wrangler` startup can exceed the test's 30-second wait. After `npm run build`, isolate Wrangler with `node ./node_modules/wrangler/bin/wrangler.js dev --port 18787 --local-protocol http --var RESEND_API_KEY:test-key --var FROM_EMAIL:"Glasstech Website <onboarding@resend.dev>"` and wait for `Ready on http://localhost:18787`. |
| Forms return HTTP 500 | Set `RESEND_API_KEY` in `.dev.vars` locally or as a Cloudflare Worker secret in production. |
| Forms return HTTP 502 | Check the Resend response in Worker logs; common causes are invalid API keys or unverified sender/recipient constraints. |
| `wrangler dev` hangs after tests | The smoke test kills the Wrangler process group on teardown; rerun `npm run test` after confirming no older local Wrangler process is still bound to port `18787`. |

## Brand Colors (Tailwind theme)

| Token | Hex | Usage |
|-------|-----|-------|
| `primary` | `#4a5b73` | Headers, links |
| `chrome` | `#323d4e` | Dark text, footer |
| `body` | `#545557` | Body text |
| `accent` | `#b3282e` | CTAs, buttons only |

## Tech Stack

- [Astro 7](https://astro.build/) — site framework and Worker route runtime
- [@astrojs/cloudflare](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) — Cloudflare Workers adapter
- [Tailwind CSS 4](https://tailwindcss.com/) — utility-first styling
- [Inter](https://fonts.google.com/specimen/Inter) — typography
- [@astrojs/sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/) — auto-generated sitemap
- [Resend](https://resend.com/) — transactional email delivery for form submissions

## License

Proprietary — © Glasstech, Inc.
