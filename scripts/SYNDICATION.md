# RSS, Auto-Syndication & Perplexity AI Search Guide

Everything is automated with zero npm dependencies (`node scripts/*.mjs`) and **zero GitHub Actions caches/artifacts** (so it uses 0 bytes of Actions storage).

---

## 1. Managing Auto-Syndication (Dev.to & Hashnode)

1. **Add GitHub Secrets** (Repo **Settings → Secrets and variables → Actions → New repository secret**):
   - `DEVTO_API_KEY` — from `https://dev.to/settings/extensions`
   - `HASHNODE_TOKEN` — from `https://hashnode.com/settings/developer`
   - `HASHNODE_PUB_ID` — your Hashnode publication ID (found in your Hashnode blog dashboard URL)
2. **How it runs:**
   - **On every `git push` to `blog/`:** Regenerates `https://sagarpansuriya.in/feed.xml`.
   - **Daily at 9:30 AM IST (`04:00 UTC`):** Picks the next un-syndicated post from `blog/index.html`, converts it to Markdown, and publishes it to Dev.to & Hashnode with `canonical_url` pointing back to `sagarpansuriya.in`.
   - **Manual Run:** Go to **Actions → Publish scheduled posts & syndicate → Run workflow** (optionally pass a specific `slug` or enable `dry_run`). Uses 0 bytes of Actions cache/artifact storage.
3. **Ledger:** `.github/syndicated.json` records every syndicated slug and its live URL so nothing is ever posted twice.

---

## 2. Connecting `feed.xml` to X & LinkedIn (Make.com / Buffer)

- Point **Make.com** (RSS module) or **Buffer** to:
  ```text
  https://sagarpansuriya.in/feed.xml
  ```
- Every new article is picked up automatically for X (`@frontendbysagar`) and LinkedIn.

---

## 3. Connecting & Optimizing for Perplexity AI (GEO)

Perplexity discovers and cites sites via **direct crawling (`PerplexityBot`)**, **Bing/search indexes**, and **structured machine-readable files** (`llms.txt`, `sitemap.xml`, `feed.xml`, JSON-LD):

1. **Allow `PerplexityBot` & `OAI-SearchBot` in `robots.txt`** (already configured).
2. **Submit your site to Bing Webmaster Tools** (`https://www.bing.com/webmasters`) — Perplexity relies heavily on Bing's index for discovery. Import directly from Google Search Console in 1 click.
3. **Keep `llms.txt` + `feed.xml` + `sitemap.xml` fresh** — `publish-scheduled.mjs` and `generate-feed.mjs` update these automatically.
4. **Add "Direct Answer" / TL;DR Summaries & Comparison Tables** to your top posts (like `nativephp-vs-nativeblade`, `laravel-rust-and-laravel-go-guide`, `notebooklm-interactive-website`), since Perplexity prioritizes concise, structured answers it can quote with attribution.
