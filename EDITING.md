# Editing Your Portfolio with Portfolio Studio

- Website: <https://abu-dojana.github.io/>
- Online Studio (any browser / phone): <https://abu-dojana.github.io/studio/>
- Local Studio (instant preview on your PC): `npm run studio` → <http://127.0.0.1:4321/studio/>
- Repository: <https://github.com/abu-dojana/abu-dojana.github.io>

Portfolio Studio replaces the rigid Pages CMS forms with a **visual, freeform block editor** and **drag-and-drop media manager** that works both locally on your PC and from your phone or any browser—100% free on GitHub Pages.

---

## Option A: Edit on Your PC (Fastest — Instant Live Preview)

1. Run:
   ```sh
   npm run studio
   ```
   Your browser opens <http://127.0.0.1:4321/studio/> automatically in **Local Mode** (no token required).
2. Click any section or entry in the sidebar—or create a new entry (`+`) or custom section under **Sections & Menu Tabs**.
3. Click **Save changes** (`Ctrl+S`) to write directly to `content/` and see the real Astro page refresh live in the side-by-side preview pane.
4. When you're happy with your edits, click **Publish** in the top bar to validate, commit, and push to GitHub in 1 click.

---

## Option B: Edit from Your Phone or Any Browser (Online Mode)

1. Open <https://abu-dojana.github.io/studio/> (bookmark it or add it to your phone's home screen; it is hidden from search engines and public menus).
2. On first visit, create a **GitHub Fine-Grained Personal Access Token** scoped *only* to `abu-dojana/abu-dojana.github.io`:
   - Open <https://github.com/settings/personal-access-tokens/new>.
   - Under **Repository access**, select **Only select repositories** → `abu-dojana/abu-dojana.github.io`.
   - Under **Repository permissions**, set **Contents: Read and write** and **Actions: Read-only**.
   - Generate the token, paste it into Studio, and optionally check **Remember token on this device**.
3. Make as many edits and media uploads as you want—they are saved safely as local browser drafts with instant visual preview (including newly selected photos/certificates before publishing!).
4. Tap **Publish** to commit all changes & uploaded files in **one single atomic commit** and watch the live GitHub Actions deploy indicator until your site updates.

> Keep private information (home addresses, private phone numbers, sensitive personal IDs) out of the site, since the repository is public.

---

## Freeform Content Blocks (Add Anything Anywhere)

Every entry (**Education**, **Experience**, **Projects**, **Research**, custom section items), every **Section overview page**, and your **About** page includes a **Freeform Content Blocks** canvas where you can add, mix, and reorder:

1. **Certificates & PDFs** — Upload scanned certificate images (`.jpg`, `.png`, `.webp`) or `.pdf` files with custom **Title**, **Issuer**, **Date**, **Short note**, **Verification URL**, and an optional **Include on ATS CV** checkbox.
   - Scanned images display as zoomable credential cards; PDFs include an expandable inline PDF reader + Download button.
   - Attached photos & certificates also show compact visual previews directly on overview timelines (like `/education/`).
2. **Photo Gallery** — Drag and drop multiple photos into a 1/2/3-column grid, carousel, or full-width stack with individual captions and click-to-zoom lightbox.
3. **Rich Text** — Formatted paragraphs, headings, lists, links, and inline images.
4. **Custom Cards** — Flexible card grids for coursework, awards, milestones, gear, anime lists, or anything else you invent.
5. **Key-Value Facts** — Clean detail grids, key-value lists, or big stat tiles (e.g., CGPA, Rank, Accuracy).
6. **Callout / Quote** — Accent highlights, award banners, notes, or editorial pull quotes.
7. **Link Cards** — Styled external/internal links with descriptions and badges.
8. **Video / Embed** — Paste any YouTube, Vimeo, Loom, Figma, CodePen, or Google Slides/Drive link (or upload local MP4/WebM/MP3 files).
9. **Section Divider** — Clean visual separator with an optional label.

### Example: Adding Certificate Copies & Photos to Education

1. Open **Education** → click your degree (e.g., **B.Sc. in Computer Science & Engineering**).
2. Drag your certificate PDFs/scans or campus photos straight onto the **Freeform Content Blocks** canvas—or click **+ Add block**:
   - Choose **Certificates & PDFs**, drop in your scanned certificate images or PDFs, fill in titles/issuer/dates, and toggle **Also link on my ATS CV** for official credentials.
   - Choose **Photo Gallery**, drop in your graduation/campus photos, add captions, and pick a 2-column grid.
3. Reorder blocks with the drag handle or `↑`/`↓` arrows, check the **Live Preview** on Desktop and Phone widths, then click **Save** and **Publish**.

---

## Creating Custom Sections & Reordering Menu Tabs

1. Open **Sections & Menu Tabs** in the sidebar.
2. Enter any title (e.g., `Certificates`, `Awards`, `Photography`, `Blog`, `Anime`) and click **Create section**.
3. Use `↑` / `↓` to reorder menu tabs, toggle **Published** or **In menu**, or click **Edit page & blocks** to build a rich overview page directly with blocks.
4. Click `+` next to your new section in the sidebar to add entries inside it.

---

## Media Library & Smart Photo Optimization

- Click **Media** in the top bar anytime to browse, search, upload, or delete files in `public/images/` and `public/files/`.
- Toggle **Optimize large photos (WebP)** on to automatically shrink huge phone photos before committing, or turn it off when uploading lossless certificate scans (PDFs are never altered).

---

## Fallback: Pages CMS

Your existing `.pages.yml` configuration remains compatible as a fallback, though **Portfolio Studio** is now the recommended editor because it supports freeform blocks, drag-and-drop media, and live previews.
