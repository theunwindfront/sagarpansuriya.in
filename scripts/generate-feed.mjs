#!/usr/bin/env node
/**
 * Generates an RSS 2.0 feed (`feed.xml`) at the repository root from the
 * published entries in `blog/index.html` (`const posts = [...]`).
 *
 * Usage:
 *   node scripts/generate-feed.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BLOG_INDEX = join(ROOT, 'blog', 'index.html');
const FEED_OUT = join(ROOT, 'feed.xml');
const SITE = 'https://sagarpansuriya.in';

function readPostsArray(html) {
    const start = html.indexOf('const posts = [');
    if (start === -1) throw new Error('Could not find `const posts = [` in blog/index.html');
    const open = html.indexOf('[', start);
    let depth = 0, end = -1, inStr = null, escaped = false;
    for (let i = open; i < html.length; i++) {
        const ch = html[i];
        if (inStr) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === inStr) inStr = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
        if (ch === '[') depth++;
        else if (ch === ']') {
            depth--;
            if (depth === 0) { end = i; break; }
        }
    }
    if (end === -1) throw new Error('Unbalanced posts array in blog/index.html');
    return new Function(`return ${html.slice(open, end + 1)};`)();
}

function escapeXml(str = '') {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function toRfc2822(dateStr) {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return new Date().toUTCString();
    return d.toUTCString();
}

const html = readFileSync(BLOG_INDEX, 'utf8');
const allPosts = readPostsArray(html);
const published = allPosts
    .filter(p => !p.scheduled && p.url && p.title)
    .slice(0, 50);

const lastBuildDate = published[0]?.date ? toRfc2822(published[0].date) : new Date().toUTCString();

const itemsXml = published.map(p => {
    const link = `${SITE}${p.url.startsWith('/') ? p.url : `/${p.url}`}`;
    const pubDate = toRfc2822(p.publishDate || p.date);
    const cat = p.category ? `\n      <category>${escapeXml(p.category)}</category>` : '';
    return `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${pubDate}</pubDate>${cat}
      <description>${escapeXml(p.excerpt || p.title)}</description>
    </item>`;
}).join('\n');

const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Sagar Pansuriya — Engineering &amp; Architecture Blog</title>
    <link>${SITE}/blog/</link>
    <description>Deep-dive technical guides on Laravel, NativePHP, WordPress (Sage/Bedrock), Tailwind CSS, Core Web Vitals, and AI workflows.</description>
    <language>en-us</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;

writeFileSync(FEED_OUT, rss, 'utf8');
console.log(`Generated feed.xml with ${published.length} published items.`);
