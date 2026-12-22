#!/usr/bin/env node
/**
 * Syndicates published blog posts to Dev.to and Hashnode with canonical URLs
 * pointing back to https://sagarpansuriya.in/blog/<slug>/.
 *
 * State is tracked in `.github/syndicated.json` so posts are never duplicated.
 *
 * Environment variables (set as GitHub Actions Secrets or local env):
 *   DEVTO_API_KEY    - Dev.to API key (https://dev.to/settings/extensions)
 *   HASHNODE_TOKEN   - Hashnode Personal Access Token (https://hashnode.com/settings/developer)
 *   HASHNODE_PUB_ID  - Hashnode Publication ID
 *
 * Usage:
 *   node scripts/syndicate.mjs                  # syndicate next 1 un-syndicated post
 *   node scripts/syndicate.mjs --slug=<slug>    # syndicate a specific post
 *   node scripts/syndicate.mjs --dry-run        # preview markdown & targets without posting
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BLOG_INDEX = join(ROOT, 'blog', 'index.html');
const LEDGER_PATH = join(ROOT, '.github', 'syndicated.json');
const SITE = 'https://sagarpansuriya.in';

const DRY_RUN = process.argv.includes('--dry-run');
const slugArg = process.argv.find(a => a.startsWith('--slug='));
const TARGET_SLUG = slugArg ? slugArg.slice('--slug='.length).replace(/^\/+|\/+$/g, '') : null;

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
    return new Function(`return ${html.slice(open, end + 1)};`)();
}

function loadLedger() {
    if (!existsSync(LEDGER_PATH)) return {};
    return JSON.parse(readFileSync(LEDGER_PATH, 'utf8'));
}

function saveLedger(data) {
    writeFileSync(LEDGER_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function decodeEntities(str) {
    return str
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, ' ');
}

function stripTags(html) {
    return decodeEntities(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

function inlineToMd(html) {
    let out = html;
    out = out.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, text) => {
        const abs = href.startsWith('/') ? `${SITE}${href}` : href;
        return `[${stripTags(text)}](${abs})`;
    });
    out = out.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, c) => `\`${decodeEntities(c).trim()}\``);
    out = out.replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, (_, t) => `**${stripTags(t)}**`);
    out = out.replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, (_, t) => `*${stripTags(t)}*`);
    out = out.replace(/<br\s*\/?>/gi, '\n');
    return decodeEntities(out.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

function extractProseMarkdown(postHtml, canonicalUrl) {
    const startIdx = postHtml.indexOf('<div class="prose">');
    if (startIdx === -1) throw new Error('Could not find <div class="prose"> in post HTML');
    const endMarker = postHtml.indexOf('<aside class="panel" aria-label="Consulting services"', startIdx);
    const commentsMarker = postHtml.indexOf('<section class="comments"', startIdx);
    const endIdx = endMarker !== -1 ? endMarker : (commentsMarker !== -1 ? commentsMarker : postHtml.indexOf('</article>', startIdx));
    let raw = postHtml.slice(startIdx + '<div class="prose">'.length, endIdx);

    // Preserve code blocks first
    const codeBlocks = [];
    raw = raw.replace(/<pre\b[^>]*><code(?:\s+class=["'][^"']*language-([a-z0-9_-]+)[^"']*["'])?[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, lang, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(`\n\`\`\`${lang || ''}\n${decodeEntities(code).trim()}\n\`\`\`\n`);
        return `\n@@CODEBLOCK_${idx}@@\n`;
    });

    // Strip interactive demo widgets / form controls that Dev.to Markdown cannot run
    raw = raw.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    raw = raw.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
    raw = raw.replace(/<(?:button|input|textarea|select|label)\b[^>]*>[\s\S]*?<\/(?:button|textarea|select|label)>/gi, '');
    raw = raw.replace(/<(?:input)\b[^>]*\/?>/gi, '');

    // Convert images to absolute Markdown images
    raw = raw.replace(/<img\b[^>]*>/gi, (imgTag) => {
        const srcM = imgTag.match(/\bsrc=["']([^"']+)["']/i);
        if (!srcM) return '';
        let src = srcM[1];
        if (src.startsWith('/')) src = `${SITE}${src}`;
        else if (!src.startsWith('http')) src = `${canonicalUrl}${src}`;
        const altM = imgTag.match(/\balt=["']([^"']*)["']/i);
        const alt = altM ? decodeEntities(altM[1]) : '';
        return `\n\n![${alt}](${src})\n\n`;
    });

    // Convert ordered and unordered lists cleanly
    raw = raw.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
        let n = 0;
        return '\n\n' + inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (__, li) => {
            n += 1;
            return `${n}. ${inlineToMd(li)}\n`;
        }) + '\n';
    });
    raw = raw.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
        return '\n\n' + inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (__, li) => `- ${inlineToMd(li)}\n`) + '\n';
    });

    raw = raw.replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, (_, t) => `\n\n## ${inlineToMd(t)}\n\n`);
    raw = raw.replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, (_, t) => `\n\n### ${inlineToMd(t)}\n\n`);
    raw = raw.replace(/<h4\b[^>]*>([\s\S]*?)<\/h4>/gi, (_, t) => `\n\n#### ${inlineToMd(t)}\n\n`);
    raw = raw.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => `\n\n> ${inlineToMd(t)}\n\n`);
    raw = raw.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_, t) => `\n\n${inlineToMd(t)}\n\n`);
    raw = raw.replace(/<\/?(?:div|section|figure|figcaption|table|thead|tbody|tr|th|td|span)\b[^>]*>/gi, '\n');
    raw = raw.replace(/<[^>]+>/g, '');
    raw = decodeEntities(raw);

    // Strip HTML indentation from all non-code-block lines so Dev.to never renders indented text as code blocks
    raw = raw
        .split('\n')
        .map(line => line.trim())
        .join('\n');

    raw = raw.replace(/@@CODEBLOCK_(\d+)@@/g, (_, i) => codeBlocks[Number(i)]);
    raw = raw.replace(/\n{3,}/g, '\n\n').trim();

    const footer = `\n\n---\n\n*Originally published at [sagarpansuriya.in](${canonicalUrl}). Need architecture help with Laravel, NativePHP, or WordPress? [Explore consulting services →](${SITE}/services/)*`;
    return raw + footer;
}

function normalizeTags(category = '') {
    const map = {
        'laravel': ['laravel', 'php', 'webdev'],
        'nativephp': ['php', 'laravel', 'nativephp'],
        'wordpress': ['wordpress', 'php', 'webdev'],
        'frontend': ['frontend', 'css', 'javascript'],
        'ai': ['ai', 'llm', 'webdev'],
        'architecture': ['architecture', 'webdev', 'softwareengineering'],
    };
    const key = category.toLowerCase();
    for (const [k, tags] of Object.entries(map)) {
        if (key.includes(k)) return tags;
    }
    return ['webdev', 'programming', 'architecture'];
}

async function postToDevTo({ title, description, bodyMarkdown, canonicalUrl, tags, coverUrl }) {
    const key = process.env.DEVTO_API_KEY;
    if (!key) return { skipped: 'DEVTO_API_KEY not set' };
    const res = await fetch('https://dev.to/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': key },
        body: JSON.stringify({
            article: {
                title,
                description,
                body_markdown: bodyMarkdown,
                published: true,
                canonical_url: canonicalUrl,
                main_image: coverUrl,
                tags: tags.slice(0, 4),
            },
        }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`Dev.to ${res.status}: ${JSON.stringify(data)}`);
    return { url: data.url, id: data.id };
}

async function resolveHashnodePubId(token) {
    if (process.env.HASHNODE_PUB_ID) return process.env.HASHNODE_PUB_ID;
    const query = `{ me { publications(first: 1) { edges { node { id host } } } } }`;
    const res = await fetch('https://gql.hashnode.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: token },
        body: JSON.stringify({ query }),
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
        return { error: `Hashnode API returned non-JSON (${res.status}; Hashnode GraphQL API now requires Hashnode Pro)` };
    }
    const data = await res.json();
    const pub = data?.data?.me?.publications?.edges?.[0]?.node;
    return pub?.id ? { id: pub.id } : { error: 'No Hashnode publication found' };
}

async function postToHashnode({ title, bodyMarkdown, canonicalUrl, tags, coverUrl }) {
    const token = process.env.HASHNODE_TOKEN;
    if (!token) return { skipped: 'HASHNODE_TOKEN not set' };
    try {
        const pubRes = await resolveHashnodePubId(token);
        if (pubRes.error) return { skipped: pubRes.error };
        const query = `
          mutation PublishPost($input: PublishPostInput!) {
            publishPost(input: $input) {
              post { id url }
            }
          }`;
        const variables = {
            input: {
                publicationId: pubRes.id,
                title,
                contentMarkdown: bodyMarkdown,
                originalArticleURL: canonicalUrl,
                coverImageOptions: coverUrl ? { coverImageURL: coverUrl } : undefined,
                tags: tags.slice(0, 4).map(t => ({ slug: t, name: t })),
            },
        };
        const res = await fetch('https://gql.hashnode.com', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: token },
            body: JSON.stringify({ query, variables }),
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
            return { skipped: `Hashnode API returned non-JSON (${res.status}; Hashnode GraphQL API now requires Hashnode Pro)` };
        }
        const data = await res.json();
        if (data.errors) return { skipped: `Hashnode error: ${JSON.stringify(data.errors)}` };
        return { url: data.data?.publishPost?.post?.url, id: data.data?.publishPost?.post?.id };
    } catch (err) {
        return { skipped: `Hashnode skipped: ${err.message}` };
    }
}

async function postToWordPressCom({ title, postHtml, canonicalUrl, category, tags, coverUrl }) {
    const token = process.env.WPCOM_ACCESS_TOKEN;
    if (!token) return { skipped: 'WPCOM_ACCESS_TOKEN not set' };
    const site = process.env.WPCOM_SITE || 'sagarpansuriya.wordpress.com';

    const startIdx = postHtml.indexOf('<div class="prose">');
    const endMarker = postHtml.indexOf('<aside class="panel" aria-label="Consulting services"', startIdx);
    const commentsMarker = postHtml.indexOf('<section class="comments"', startIdx);
    const endIdx = endMarker !== -1 ? endMarker : (commentsMarker !== -1 ? commentsMarker : postHtml.indexOf('</article>', startIdx));
    let html = startIdx !== -1 && endIdx !== -1 ? postHtml.slice(startIdx + '<div class="prose">'.length, endIdx) : '';

    const preBlocks = [];
    html = html.replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, (match) => {
        const idx = preBlocks.length;
        preBlocks.push(match);
        return `@@PREBLOCK_${idx}@@`;
    });

    html = html
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<(?:button|textarea|select)\b[^>]*>[\s\S]*?<\/(?:button|textarea|select)>/gi, '')
        .replace(/<input\b[^>]*\/?>/gi, '')
        .replace(/(\b(?:src|href)=["'])([^"']+)(["'])/gi, (full, pre, val, post) => {
            if (/^(?:https?:|data:|mailto:|tel:|#)/i.test(val)) return full;
            const abs = val.startsWith('/') ? `${SITE}${val}` : `${canonicalUrl}${val}`;
            return `${pre}${abs}${post}`;
        })
        .replace(/\s+/g, ' ')
        .replace(/@@PREBLOCK_(\d+)@@/g, (_, i) => preBlocks[Number(i)])
        .trim();

    const footer = `<hr /><p><em>Originally published at <a href="${canonicalUrl}">sagarpansuriya.in</a>.</em></p><p>Need architecture help with Laravel, NativePHP, or WordPress? <a href="${SITE}/services/">Explore consulting services &rarr;</a></p>`;

    const res = await fetch(`https://public-api.wordpress.com/rest/v1.1/sites/${site}/posts/new`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            title,
            content: `${html}\n${footer}`,
            status: 'publish',
            categories: category ? [category] : ['Engineering'],
            tags: tags.slice(0, 4),
            featured_image: coverUrl,
        }),
    });
    const data = await res.json();
    if (!res.ok) return { skipped: `WP.com ${res.status}: ${JSON.stringify(data)}` };
    return { url: data.URL, id: data.ID };
}

async function main() {
    const indexHtml = readFileSync(BLOG_INDEX, 'utf8');
    const posts = readPostsArray(indexHtml).filter(p => !p.scheduled && p.url);
    const ledger = loadLedger();

    let post;
    if (TARGET_SLUG) {
        post = posts.find(p => p.url.includes(`/${TARGET_SLUG}/`));
        if (!post) throw new Error(`Post not found for slug: ${TARGET_SLUG}`);
    } else {
        post = posts.find(p => {
            const slug = p.url.replace(/^\/blog\/|\/$/g, '');
            const rec = ledger[slug];
            return !rec || (!rec.devto && !rec.wpcom);
        });
    }

    if (!post) {
        console.log('All published posts are already syndicated.');
        return;
    }

    const slug = post.url.replace(/^\/blog\/|\/$/g, '');
    const canonicalUrl = `${SITE}/blog/${slug}/`;
    const postPath = join(ROOT, 'blog', slug, 'index.html');
    const postHtml = readFileSync(postPath, 'utf8');
    const coverFile = ['cover.png', 'cover.jpg', 'cover.jpeg', 'cover.webp'].find(f => existsSync(join(ROOT, 'blog', slug, f)));
    const coverUrl = coverFile ? `${SITE}/blog/${slug}/${coverFile}` : `${SITE}/og-image.jpg`;
    const bodyMarkdown = extractProseMarkdown(postHtml, canonicalUrl);
    const tags = normalizeTags(post.category);

    console.log(`Target post: "${post.title}" (${canonicalUrl})`);
    console.log(`Tags: ${tags.join(', ')} | Markdown length: ${bodyMarkdown.length} chars`);

    if (DRY_RUN) {
        console.log('--- DRY RUN PREVIEW (first 500 chars) ---');
        console.log(bodyMarkdown.slice(0, 500));
        return;
    }

    const entry = ledger[slug] || { canonicalUrl, syndicatedAt: new Date().toISOString() };
    if (!entry.devto) {
        const res = await postToDevTo({ title: post.title, description: post.excerpt, bodyMarkdown, canonicalUrl, tags, coverUrl });
        console.log('Dev.to:', res);
        if (res.url) entry.devto = res.url;
    }
    if (!entry.hashnode) {
        const res = await postToHashnode({ title: post.title, bodyMarkdown, canonicalUrl, tags, coverUrl });
        console.log('Hashnode:', res);
        if (res.url) entry.hashnode = res.url;
    }
    if (!entry.wpcom) {
        const res = await postToWordPressCom({ title: post.title, postHtml, canonicalUrl, category: post.category, tags, coverUrl });
        console.log('WordPress.com:', res);
        if (res.url) entry.wpcom = res.url;
    }

    if (entry.devto || entry.hashnode || entry.wpcom) {
        ledger[slug] = entry;
        saveLedger(ledger);
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
