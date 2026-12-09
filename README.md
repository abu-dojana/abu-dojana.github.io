# Abu Dojana — Portfolio

Personal portfolio, project showcase, ATS-friendly CV, and built-in visual **Portfolio Studio** built with Astro and deployed on GitHub Pages.

- Website: <https://abu-dojana.github.io/>
- Online Portfolio Studio: <https://abu-dojana.github.io/studio/>
- Editing Guide: [EDITING.md](EDITING.md)

## Local Studio & development

Requires Node.js 24 or newer:

```sh
npm ci
npm run studio   # Launches Astro dev server & opens Portfolio Studio at http://127.0.0.1:4321/studio/
```

Standard commands before committing or deploying:

```sh
npm run check
npm test
npm run build
```

## Content & studio structure

- `src/studio/` — Dual-mode Portfolio Studio (Local PC Vite API + Online GitHub API with atomic commits, drag-and-drop media uploads, and live preview).
- `src/lib/blocks.ts` & `src/components/BlockRenderer.astro` — Universal 9-type freeform content block system (`documents`/certificates, `gallery`, `text`, `cards`, `facts`, `callout`, `links`, `embed`, `divider`) usable on any entry, section overview, or About page.
- `content/site.json` — Public profile, contact links, skill groups, homepage copy, and SEO visibility.
- `content/about.md` — About page content and blocks.
- `content/sections/` — Navigation sections and their types (`projects`, `experience`, `education`, `skills`, or custom `general`).
- `content/projects/`, `content/experience/`, `content/education/`, `content/research/`, `content/items/` — Markdown entries with YAML frontmatter and optional `blocks`.
- `public/images/` & `public/files/` — Uploaded photos, certificate scans, PDFs, and media assets.
- `.pages.yml` — Legacy Pages CMS schema kept compatible as an optional fallback.

## Architecture & deployment

- `src/lib/content.ts` — Zod-validated content loader, Markdown sanitizer, and navigation builder.
- `src/lib/cv.ts` — Deterministic, single-column ATS CV model built from portfolio entries and CV-enabled credential blocks.
- `.github/workflows/deploy.yml` — Runs `npm run check`, `npm test`, `npm run build`, and deploys `dist/` to GitHub Pages on `main`.
- Legacy AcademicPages starter history is preserved under tag `legacy-academicpages-2026-10-29`.
