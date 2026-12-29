# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Agent 流程

- **流程**：照 `clarify-scope`、`write-issue`、`build-ticket`、`build-spec` 技能，這裡只寫這個專案的事。
- **Issue**：GitHub Issues，見 `docs/agents/issue-tracker.md`。`docs/superpowers/`、`docs/specs/`、`docs/research/` 是以前的紀錄，新的 spec 開成 issue。
- **Label**：`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`，意思見 `docs/agents/issue-tracker.md`。
- **詞彙與決定**：用詞照 `GLOSSARY.md`，難以回頭的決定在 `docs/adr/`。兩者都等有內容要寫時才建立。
- **檢查**：改完和 push 前跑 `pnpm check && pnpm test`，CI 也跑同樣兩項。整站建置由 Cloudflare Pages 在每個 branch 跑；改到路由、圖片處理、`astro.config.ts` 或相依套件時，push 前先在本機跑 `pnpm build`。
- **語言**：issue、PR 內文、文件用繁體中文；commit 訊息、程式碼註解用英文。程式碼、檔案路徑、函式與型別名稱、shell 指令保留英文。
- **專案的限制**：合併到 `main` 就會自動部署到 https://yurenju.blog 。文章的 `slug` 發布後不能隨意更改，否則既有網址會失效。

## 測試規則

**最不能壞的事**：既有文章的網址和 RSS 不能壞，三種語言的文章都要能正常產生。網址、語言連結和 RSS 的邏輯在單元測試測，因為都是可以直接計算的函式；整站能不能產生，靠建置確認。

其他的行為，在測得到的最低一層測一次：

| 層 | 測什麼 | 指令 | 時間 |
|---|---|---|---|
| 型別與內容檢查 | 型別、frontmatter schema | `pnpm check` | 約 10 秒 |
| 單元測試 | `src/lib/` 的判斷和計算、2020 年以後的文章格式 | `pnpm test` | 約 2 秒 |
| 建置 | 所有頁面、圖片、RSS 都產生得出來 | `pnpm build` | 約 1 分鐘 |

- 測試先行。修 bug 先寫能重現問題的測試。
- 低層測不到時，先把邏輯拆開。目前沒有瀏覽器測試，要加時先寫明低層為什麼測不到。
- 等明確的訊號，不等固定秒數。
- 不穩的測試要找出原因或往下層搬，不靠重試或加長等待。
- CI 目標 5 分鐘內。最近幾次常常超過，就先整理再加測試。

## Commands

### Development
Uses pnpm (version pinned by `packageManager` in `package.json`); do not use npm or commit a `package-lock.json`.

- `pnpm install` - Install dependencies
- `pnpm dev` - Start Astro dev server on http://localhost:4321
- `pnpm build` - Build for production (static export to dist/, ~1 min for 1500+ pages)
- `pnpm preview` - Serve the production build locally for verification
- `pnpm check` - Run `astro check` (type checking + content collection validation)
- `pnpm test` - Run vitest unit tests

### RSS Generation
- RSS feeds are produced at build time by `@astrojs/rss` endpoints in `src/pages/rss/`
- 12 feeds: 3 per-locale (`/rss/{zh,ja,en}.xml`), 6 per-locale-per-category, 3 legacy aliases (`/rss.xml`, `/rss/{tech,life}.xml`)

## Architecture Overview

This is an Astro 6 static-export blog built for Traditional Chinese (zh-Hant) content with Japanese and English translations. Content lives in `src/content/posts/` as markdown files; output is fully static HTML for Cloudflare Pages.

### Core Structure
- **src/pages/** - Astro routes
  - `[locale]/` (zh / ja / en): home, tech, life, archives, about, subscription, posts/[slug]
  - `[locale]/archives/[category]/`: per-category zh-only archives lists
  - `rss/[name].xml.ts`: 12 RSS feed endpoints
  - `index.astro`: root meta refresh to `/zh/`
- **src/content/posts/** - 1500+ markdown source files in two-level grouped layout
  - Group dirs: `archives/` (pre-2020 zh-only), `2020/`-`2026/` (year-based)
  - Post directory: `<group>/YYYY-MM-DD_<slug>/`
  - Main (zh) file: `content.md`, with `title`, `slug`, `date` and `categories` in frontmatter.
  - Translations: `content.ja.md` / `content.en.md` (optional). Only `title` is required; `slug`, `date` and the category are inherited from the zh sibling.
  - Images live under `assets/` and use standard Markdown syntax: `![alt text](./assets/image.jpg)`.
  - Posts in `archives/` keep their original structure (images in `images/`, extra frontmatter fields) and are not format-checked.
- **src/lib/** - Core helpers
  - `posts.ts`: post collection + meta + locale inheritance
  - `post-format.ts`: format checker for posts from 2020 onwards, run on the real files by `pnpm test`
  - `i18n.ts`: locale config, translation strings, language switcher links
  - `seo.ts`: canonical URL, JSON-LD article schema, OG image fallback
  - `images/`: cover resolution, custom Astro image service (preserves GIF), Obsidian wiki link remark plugin
  - `rss-feed.ts`: shared RSS item building logic
- **src/components/** - Astro components (Header, Footer, PostList, PostMeta, LanguageSwitcher, ThemeToggle, ...)
- **src/layouts/** - BaseLayout (HTML head, theme inline script, OG meta) + PostLayout (article wrapper, JSON-LD)
- **src/static-pages/** - About / Subscription markdown per locale
- **public/** - Static assets (logo.jpg, _redirects)
- **astro.config.ts** - Site config, sitemap integration, font API, image service, custom Vite plugin (Windows %2F bug workaround)

### Key Patterns
1. **Post Slugs**: From frontmatter `slug`, usually `YYYY-MM-DD_english-name`, with URL encoding/decoding
2. **Metadata**: Extracted from frontmatter. `PostMetadata` includes `group` field (directory group name). `PostData` includes `archived` boolean (true when `group === "archives"`)
3. **Categories**: Defined in frontmatter, default is "tech"
4. **Cover Images**: First image in post or explicit cover in frontmatter
5. **Static Export**: All pages pre-rendered at build time
6. **Archiving**: Posts in `src/content/posts/archives/` are excluded from main listings. Archives pages (`/[locale]/archives`) display only archived posts. Batch processing (`processInBatches()`) is used for file I/O to avoid EMFILE errors with 1,400+ posts

### Styling

The blog uses **plain CSS** (no Tailwind). All global styles live in `src/styles/global.css`; component-scoped styles go in `<style>` blocks inside `.astro` files.

#### Theming
- Light/dark mode via `:root` and `:root[data-theme="dark"]` CSS custom properties (e.g. `--color-bg`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-link`).
- Theme is applied by an inline script in `BaseLayout.astro` before paint to avoid FOUC; `ThemeToggle.astro` flips `data-theme` on `<html>`.
- Components must read CSS variables (e.g. `color: var(--color-text)`) — never hard-code colors.

#### Typography
- **Headings**: serif (Noto Serif TC → Noto Serif JP → Noto Serif). `font-family: var(--font-serif), 'Times New Roman', serif;`
- **Body**: sans-serif (Noto Sans TC → Noto Sans JP → Noto Sans). `font-family: var(--font-sans), system-ui, sans-serif;`
- **Code**: monospace (Noto Sans Mono fallback to system mono).
- Fonts are loaded via Astro's Font API in `astro.config.ts` and exposed as the `--font-sans` / `--font-serif` / `--font-mono` CSS variables.
- CJK fonts are ordered **first** in each stack so Chinese/Japanese glyphs render correctly.
- Site brand title (`.site-title`, `.brand`) uses a Latin-only system-serif stack to skip the CJK web font on the homepage.
- `[lang="ja"]` and `[lang="zh-Hant-TW"]` set `font-feature-settings: 'palt' 1` for proportional CJK punctuation; code blocks override this.

#### Layout
- Page container: `.container { max-width: 48rem; margin: 0 auto; padding: 1.5rem 1rem; }`
- Article body uses the `.prose` class (defined in `global.css`) — not `@tailwindcss/typography`.

### Content Format
Posts from 2020 onwards share one format, checked by `pnpm test` (the failure names the file and the reason). New directories should be named `YYYY-MM-DD_english-name`, the same as the `slug`.

Typical zh post (`content.md`):
```yaml
---
title: 集點卡與歸屬感
slug: 2025-02-03_point-card-belonging
date: 2025-02-03
categories:
  - life            # or `tech`
---
```

- `title`, `slug`, `date` and `categories` are required. `date` may include a time.
- `description` and `cover` (a path such as `./assets/cover.jpg`) are optional; leave them out instead of leaving them blank.
- `tags`, `author`, `lastmod`, `image`, `images` and `subtitle` are not used and fail the check. Other unknown fields are allowed.
- Images: `![alt text](./assets/image.jpg)`. The file must exist in the post's own `assets/`; write spaces in the path as `%20`. External `http(s)` images are allowed. Obsidian embeds (`![[image.jpg]]`) still render, but fail the check.

The schema (`src/content.config.ts`) is looser because it also covers archived posts. It accepts both `categories` (array, used in practice) and `category` (string enum `tech|life`, default `tech`). `resolveCategory()` in `src/lib/posts.ts` prefers `categories[0]`, then falls back to `category`.

Translation files (`content.ja.md`, `content.en.md`) only need `title`. `slug`, `date` and the category are inherited from the zh sibling; `description` is not, because it would show Chinese text on the translated page.

### Site Configuration
- Language: zh-tw (Traditional Chinese)
- Site URL: https://yurenju.blog
- Author: Yuren
- Theme: Light/Dark mode with system preference