# Glasstech Website

Modern rebuild of [glasstech.com](https://www.glasstech.com), migrated from legacy ASP.NET WebForms to **Astro 7** + **Tailwind CSS 4** and served by Cloudflare Workers. Most routes render site content; form submissions use Worker API routes.

## Quick Start

```bash
# Requires Node.js 22.15+ for the current Astro/Vite dependency tree
npm install
cp .dev.vars.example .dev.vars  # optional, for local form email testing
npm run dev                      # Astro dev server at http://localhost:4321
npm run build                    # output -> dist/
npm run preview                  # production build served by wrangler dev
npm test                         # build + Worker runtime smoke tests
```

## Project Structure

```
glasstech-website/
├── src/
│   ├── components/     # Header, Footer, MarketCard, ContactForm, etc.
│   ├── data/           # Navigation, URL map, scraped page content
│   ├── layouts/        # BaseLayout
│   ├── lib/            # Worker helpers, including Resend email delivery
│   ├── pages/          # Site routes plus /api/contact and /api/tooling-questionnaire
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
├── wrangler.jsonc           # Cloudflare Worker config
├── redirects.web.config     # IIS 301 redirect map (61 rules)
└── dist/                    # Production build output
```

## Site routes

| Section | Routes |
|---------|--------|
| Home | `/` |
| About | `/about` + 5 subpages |
| Products | `/products`, product family pages, product detail pages, and `/products/aftermarket/tooling/questionnaire` |
| Support | `/support`, `/support/technical-support` |
| News & Events | `/news-events` + 3 subpages |
| Inspection | `/inspection` + 4 subpages |
| Contact | `/contact` |
| Privacy | `/privacy-policy` |
| 404 | `/404` |

## Cloudflare deployment

The site deploys automatically to Cloudflare Workers on every push to `main` via [`.github/workflows/deploy-cloudflare.yml`](.github/workflows/deploy-cloudflare.yml). You can also trigger a deploy manually from the GitHub Actions tab (**Deploy to Cloudflare** -> **Run workflow**).

Cloudflare serves the Astro adapter entrypoint defined in [`wrangler.jsonc`](wrangler.jsonc). Keep `nodejs_compat` in `compatibility_flags`; Astro's SSR runtime depends on Node globals in the Workers runtime.

### Required GitHub Actions secrets

Add these in the repository settings under **Settings → Secrets and variables → Actions**:

| Secret | Description |
|--------|-------------|
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token with permission to deploy Workers |
| `ANTHROPIC_API_KEY` | Required only for the Claude Code workflow in [`.github/workflows/claude.yml`](.github/workflows/claude.yml) |

### Required Worker secrets and vars

Form submissions send email through Resend from Worker API routes. Configure these in Cloudflare before relying on production forms:

| Name | Required | Description |
|------|----------|-------------|
| `RESEND_API_KEY` | Yes | Resend API key used by `/api/contact` and `/api/tooling-questionnaire` |
| `FROM_EMAIL` | No | Sender address. Defaults to `Glasstech Website <onboarding@resend.dev>`, which is useful for testing but limited by Resend's sender rules. Use a verified Glasstech sender for production. |

Set the required secret with:

```bash
wrangler secret put RESEND_API_KEY
```

Set `FROM_EMAIL` either as a Worker variable/secret in Cloudflare or in `.dev.vars` for local testing.

### Create a Cloudflare API token

1. Open [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens) → **Create Token**.
2. Use the **Edit Cloudflare Workers** template, or create a custom token with at least:
   - **Account → Workers Scripts → Edit**
   - **Account → Account Settings → Read**
3. Copy the token into the `CLOUDFLARE_API_TOKEN` GitHub secret.

After the first successful deploy, map your custom domain in the Cloudflare dashboard (Workers & Pages -> `glasstech` -> **Settings -> Domains & Routes**).

## Form submissions and email delivery

Two client-side forms submit `FormData` to Worker API routes:

| UI | API route | Required fields | Destination |
|----|-----------|-----------------|-------------|
| [`ContactForm.astro`](src/components/ContactForm.astro) on `/contact` | `POST /api/contact` | `name`, `company`, `country`, `email`, `phone` | Website contact recipient in [`src/pages/api/contact.ts`](src/pages/api/contact.ts) |
| [`ToolingQuestionnaireForm.astro`](src/components/ToolingQuestionnaireForm.astro) on `/products/aftermarket/tooling/questionnaire` | `POST /api/tooling-questionnaire` | `contact`, `partName`, `modelName`, `customer`, `phone`, `email`, `location`, `furnaceNumber` | Tooling recipient in [`src/pages/api/tooling-questionnaire.ts`](src/pages/api/tooling-questionnaire.ts) |

Both API routes:

- set `prerender = false`, so they run only in the Cloudflare Worker runtime;
- return `400` for missing required fields, `500` when `RESEND_API_KEY` is absent, and `502` when Resend rejects delivery;
- send plaintext email via [`sendEmail`](src/lib/sendEmail.ts), using the visitor's email as `reply_to`;
- do not process file uploads. The tooling questionnaire page still asks customers to email math data files separately to `tooling@glasstech.com`.

### Local form testing

1. Copy `.dev.vars.example` to `.dev.vars`.
2. Add a Resend API key and, if needed, a verified `FROM_EMAIL`.
3. Run a Worker preview:

   ```bash
   npm run preview
   ```

4. Submit the form in the browser, or send a test submission from a terminal:

   ```bash
   curl -i -X POST http://127.0.0.1:8787/api/contact \
     -H 'Content-Type: application/x-www-form-urlencoded' \
     --data 'name=Test&company=Glasstech&country=USA&email=test@example.com&phone=555-0100'
   ```

Completed submissions will send real email when `RESEND_API_KEY` is valid.

## Testing and troubleshooting

`npm test` builds the site and runs Node tests under `test/`:

- [`test/wrangler-config.test.mjs`](test/wrangler-config.test.mjs) checks that `wrangler.jsonc` keeps `nodejs_compat` enabled.
- [`test/worker-smoke.test.mjs`](test/worker-smoke.test.mjs) starts `wrangler dev` on port `18787`, requests key routes, and verifies empty form posts fail with `400` instead of crashing.

Common failures:

| Symptom | Check |
|---------|-------|
| `process is not defined` or a Worker internal server error | Confirm `nodejs_compat` remains in `wrangler.jsonc` and rerun `npm test`. |
| `node:module` does not export `registerHooks` during `astro build` | Upgrade the local runtime to Node.js 22.15 or newer. |
| Successful local page render but completed form submissions return `500` | Add `RESEND_API_KEY` to `.dev.vars` locally or as a Cloudflare Worker secret in production. |
| Resend returns `403`/`422` or form submissions return `502` | Use a sender allowed by the Resend account. For production, verify the Glasstech sending domain and set `FROM_EMAIL`. |
| Worker smoke test times out | Ensure nothing else is bound to port `18787`, then rerun `npm test`. If the `npx wrangler` wrapper is slow in a cloud shell, debug startup with the direct Wrangler entrypoint below. |

```bash
node ./node_modules/wrangler/bin/wrangler.js dev \
  --port 18787 \
  --local-protocol http \
  --var RESEND_API_KEY:test-key \
  --var FROM_EMAIL:"Glasstech Website <onboarding@resend.dev>"
```

## Claude Code workflow

[`.github/workflows/claude.yml`](.github/workflows/claude.yml) runs Anthropic's Claude Code action when an issue, PR comment, review comment, or PR review body contains `@claude`. The workflow checks out the repository with read-only repository permissions and requires the `ANTHROPIC_API_KEY` GitHub secret.

### GitHub Pages

If GitHub Pages is still enabled on this repo, it may run Jekyll builds that fail on Astro output. Disable Pages under **Settings → Pages** if you no longer need it.

## Deployment to IIS

The current production target is Cloudflare Workers. The IIS notes are legacy/static-hosting guidance: Worker API routes will not run there. Contact and tooling forms require either Cloudflare Workers or equivalent server-side endpoints on IIS.

### 1. Build the site

```bash
npm run build
```

This produces the Cloudflare Worker deployment output in `dist/`. For IIS, verify that your deployment process extracts or serves the static assets you intend to host.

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

Do not treat an IIS static copy as feature-complete unless form handling is provided. The current forms post to `/api/contact` and `/api/tooling-questionnaire`; without those endpoints, visitors will see the form error state.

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
- [@astrojs/cloudflare](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) — Cloudflare Workers adapter
- [Cloudflare Workers](https://developers.cloudflare.com/workers/) — production runtime and API routes
- [Resend](https://resend.com/) — form submission email delivery
- [Inter](https://fonts.google.com/specimen/Inter) — typography
- [@astrojs/sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/) — auto-generated sitemap

## License

Proprietary — © Glasstech, Inc.
