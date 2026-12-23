(function () {
    const STORAGE_KEYS_NAME = 'sagarpansuriya_llm_checker_keys_v1';
    const PAGE_SIZE = 25;
    const MAX_SITEMAPS = 6;
    const MAX_URLS = 250;

    const LLM_PLATFORMS = [
        {
            id: 'chatgpt',
            name: 'ChatGPT',
            vendor: 'OpenAI',
            color: '#10a37f',
            bots: [
                { token: 'OAI-SearchBot', role: 'search' },
                { token: 'GPTBot', role: 'training' },
                { token: 'ChatGPT-User', role: 'user-fetch' },
            ],
            verifyUrl: (d) => `https://chatgpt.com/?q=site%3A${encodeURIComponent(d)}`,
            apiProvider: { id: 'openai', label: 'OpenAI API Key', placeholder: 'sk-...', docsUrl: 'https://platform.openai.com/api-keys' },
        },
        {
            id: 'grok',
            name: 'Grok',
            vendor: 'xAI',
            color: '#6b7280',
            bots: [
                { token: 'GrokBot', role: 'search' },
                { token: 'xAI-Bot', role: 'training' },
                { token: 'Grok-DeepSearch', role: 'user-fetch' },
            ],
            verifyUrl: (d) => `https://grok.com/?q=site%3A${encodeURIComponent(d)}`,
            apiProvider: { id: 'xai', label: 'xAI API Key', placeholder: 'xai-...', docsUrl: 'https://console.x.ai/' },
        },
        {
            id: 'perplexity',
            name: 'Perplexity',
            vendor: 'Perplexity AI',
            color: '#0891b2',
            bots: [
                { token: 'PerplexityBot', role: 'search' },
                { token: 'Perplexity-User', role: 'user-fetch' },
            ],
            verifyUrl: (d) => `https://www.perplexity.ai/search?q=site%3A${encodeURIComponent(d)}`,
            apiProvider: { id: 'perplexity', label: 'Perplexity API Key', placeholder: 'pplx-...', docsUrl: 'https://www.perplexity.ai/settings/api' },
        },
        {
            id: 'claude',
            name: 'Claude',
            vendor: 'Anthropic',
            color: '#d97757',
            bots: [
                { token: 'Claude-SearchBot', role: 'search' },
                { token: 'ClaudeBot', role: 'training' },
                { token: 'Claude-User', role: 'user-fetch' },
                { token: 'anthropic-ai', role: 'training' },
            ],
            verifyUrl: (d) => `https://claude.ai/new?q=site%3A${encodeURIComponent(d)}`,
            apiProvider: { id: 'anthropic', label: 'Anthropic API Key', placeholder: 'sk-ant-...', docsUrl: 'https://console.anthropic.com/' },
        },
        {
            id: 'gemini',
            name: 'Gemini',
            vendor: 'Google',
            color: '#4285f4',
            bots: [
                { token: 'Googlebot', role: 'search' },
                { token: 'Google-Extended', role: 'training' },
                { token: 'GoogleOther', role: 'training' },
            ],
            verifyUrl: (d) => `https://www.google.com/search?q=site%3A${encodeURIComponent(d)}`,
            apiProvider: { id: 'gemini', label: 'Google Gemini API Key', placeholder: 'AIza...', docsUrl: 'https://aistudio.google.com/app/apikey' },
        },
    ];

    const state = {
        scan: null,
        activeTab: 'all',
        searchQuery: '',
        statusFilter: 'all',
        currentPage: 1,
        citationResults: {},
        apiKeys: loadKeys(),
    };

    const $ = (id) => document.getElementById(id);

    const els = {
        scanForm: $('scanForm'),
        urlInput: $('urlInput'),
        scanBtn: $('scanBtn'),
        errorBanner: $('errorBanner'),
        loadingSection: $('loadingSection'),
        loadingTitle: $('loadingTitle'),
        loadingStep: $('loadingStep'),
        resultsSection: $('resultsSection'),
        overallScoreValue: $('overallScoreValue'),
        gaugeProgress: $('gaugeProgress'),
        gradeBadge: $('gradeBadge'),
        scannedDomain: $('scannedDomain'),
        siteTitleLine: $('siteTitleLine'),
        metaChips: $('metaChips'),
        statTotalUrls: $('statTotalUrls'),
        statCountSource: $('statCountSource'),
        statCheckedUrls: $('statCheckedUrls'),
        statLlmsTxt: $('statLlmsTxt'),
        statFetchMode: $('statFetchMode'),
        statTiming: $('statTiming'),
        llmCardsGrid: $('llmCardsGrid'),
        llmTabs: $('llmTabs'),
        urlSearchInput: $('urlSearchInput'),
        statusFilter: $('statusFilter'),
        filteredCountLabel: $('filteredCountLabel'),
        urlTableHead: $('urlTableHead'),
        urlTableBody: $('urlTableBody'),
        paginationBar: $('paginationBar'),
        exportCsvBtn: $('exportCsvBtn'),
        checksList: $('checksList'),
        tableSubtitle: $('tableSubtitle'),
        urlListCard: $('urlListCard'),
        toggleManualBtn: $('toggleManualBtn'),
        manualBox: $('manualBox'),
        runManualBtn: $('runManualBtn'),
        openKeysBtn: $('openKeysBtn'),
        keysCountBadge: $('keysCountBadge'),
        keysModal: $('keysModal'),
        keysForm: $('keysForm'),
        closeKeysBtn: $('closeKeysBtn'),
        cancelKeysBtn: $('cancelKeysBtn'),
        saveKeysBtn: $('saveKeysBtn'),
        clearKeysBtn: $('clearKeysBtn'),
    };

    function loadKeys() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEYS_NAME) || '{}') || {};
        } catch {
            return {};
        }
    }

    function saveKeys(keys) {
        state.apiKeys = keys;
        try {
            localStorage.setItem(STORAGE_KEYS_NAME, JSON.stringify(keys));
        } catch { /* ignore */ }
        updateKeysBadge();
    }

    function updateKeysBadge() {
        const count = Object.values(state.apiKeys).filter((v) => String(v || '').trim()).length;
        els.keysCountBadge.textContent = String(count);
        els.keysCountBadge.classList.toggle('hidden', count === 0);
    }

    function escapeHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function normalizeUrl(raw) {
        let v = String(raw || '').trim();
        if (!v) throw new Error('Please enter a website URL or domain.');
        if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
        const u = new URL(v);
        if (!u.hostname || !u.hostname.includes('.')) {
            throw new Error('Please enter a valid domain (e.g. sagarpansuriya.in).');
        }
        return u;
    }

    async function fetchWithTimeout(url, timeoutMs = 8000) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch(url, { signal: ctrl.signal });
            if (!res.ok) return { ok: false, status: res.status, text: '' };
            const text = await res.text();
            return { ok: true, status: res.status, text, contentType: res.headers.get('content-type') || '' };
        } catch (err) {
            return { ok: false, status: 0, text: '', error: err.message };
        } finally {
            clearTimeout(timer);
        }
    }

    /**
     * Static-site smart fetcher:
     * 1. Same-origin direct fetch (instant & zero proxy)
     * 2. Cross-origin direct fetch (works on CORS-enabled sites)
     * 3. Public CORS proxy fallbacks (allorigins, corsproxy.io)
     */
    async function smartFetch(targetUrl) {
        try {
            const t = new URL(targetUrl);
            if (t.origin === window.location.origin) {
                const res = await fetchWithTimeout(targetUrl, 6000);
                return { ...res, mode: 'Direct' };
            }
        } catch { /* ignore */ }

        const direct = await fetchWithTimeout(targetUrl, 4500);
        if (direct.ok && direct.text) {
            return { ...direct, mode: 'Direct' };
        }

        const rawProxies = [
            { name: 'Proxy', url: `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}` },
            { name: 'Proxy', url: `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}` },
        ];
        for (const p of rawProxies) {
            const res = await fetchWithTimeout(p.url, 8500);
            if (res.ok && res.text) {
                return { ...res, mode: p.name };
            }
        }

        // JSON wrapper fallback (often succeeds when /raw is blocked or rate-limited)
        const jsonProxy = await fetchWithTimeout(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`, 8500);
        if (jsonProxy.ok && jsonProxy.text) {
            try {
                const parsed = JSON.parse(jsonProxy.text);
                if (parsed.contents) {
                    return { ok: true, status: 200, text: parsed.contents, mode: 'Proxy (JSON)' };
                }
            } catch { /* ignore */ }
        }

        // Clean reader fallback (CORS-enabled; works on strict WAF/Cloudflare sites)
        const jinaRes = await fetchWithTimeout(`https://r.jina.ai/${targetUrl}`, 11000);
        if (jinaRes.ok && jinaRes.text && jinaRes.text.length > 40) {
            return { ok: true, status: 200, text: jinaRes.text, mode: 'Reader Proxy' };
        }

        return { ok: false, status: 0, text: '', mode: 'Blocked' };
    }

    /* ---------------- robots.txt parser ---------------- */
    function parseRobotsTxt(text) {
        const lines = (text || '').split(/\r?\n/);
        const groups = [];
        const sitemaps = [];
        let current = null;
        let lastWasAgent = false;

        for (const raw of lines) {
            const hash = raw.indexOf('#');
            const line = (hash >= 0 ? raw.slice(0, hash) : raw).trim();
            if (!line) continue;
            const colon = line.indexOf(':');
            if (colon === -1) continue;
            const field = line.slice(0, colon).trim().toLowerCase();
            const value = line.slice(colon + 1).trim();

            if (field === 'sitemap') {
                if (value) sitemaps.push(value);
                continue;
            }
            if (field === 'user-agent') {
                if (!current || !lastWasAgent) {
                    current = { agents: [], rules: [] };
                    groups.push(current);
                }
                if (value) current.agents.push(value.toLowerCase());
                lastWasAgent = true;
                continue;
            }
            if (field === 'allow' || field === 'disallow') {
                if (!current) {
                    current = { agents: ['*'], rules: [] };
                    groups.push(current);
                }
                if (value !== '') current.rules.push({ type: field, pattern: value });
                else if (field === 'disallow') current.rules.push({ type: 'allow', pattern: '/' });
                lastWasAgent = false;
            }
        }
        return { groups, sitemaps: [...new Set(sitemaps)] };
    }

    function matchPattern(pattern, targetPath) {
        if (!pattern) return false;
        const esc = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
        const expr = pattern.endsWith('$') ? '^' + esc.slice(0, -2) + '$' : '^' + esc;
        try { return new RegExp(expr).test(targetPath); } catch { return targetPath.startsWith(pattern); }
    }

    function findRulesForAgent(parsed, agentToken) {
        const token = agentToken.toLowerCase();
        const specific = parsed.groups.filter((g) =>
            g.agents.some((a) => a !== '*' && (a === token || token.startsWith(a) || a.includes(token)))
        );
        if (specific.length > 0) {
            let best = specific[0];
            let bestLen = -1;
            for (const g of specific) {
                for (const a of g.agents) {
                    if (a === token) return { matchedAgent: a, isSpecific: true, rules: g.rules };
                    if (token.startsWith(a) && a.length > bestLen) {
                        best = g;
                        bestLen = a.length;
                    }
                }
            }
            return { matchedAgent: best.agents.find((a) => a !== '*') || token, isSpecific: true, rules: best.rules };
        }
        const wildcard = parsed.groups.filter((g) => g.agents.includes('*'));
        if (wildcard.length > 0) {
            return { matchedAgent: '*', isSpecific: false, rules: wildcard.flatMap((g) => g.rules) };
        }
        return { matchedAgent: null, isSpecific: false, rules: [] };
    }

    function evaluateAccess(parsed, agentToken, pathWithQuery) {
        const p = pathWithQuery.startsWith('/') ? pathWithQuery : '/' + pathWithQuery;
        const group = findRulesForAgent(parsed, agentToken);
        if (!group.rules.length) {
            return {
                allowed: true,
                matchedAgent: group.matchedAgent,
                isSpecific: group.isSpecific,
                reason: group.isSpecific ? `Explicitly allowed (${group.matchedAgent})` : 'No restrictive robots.txt rules',
            };
        }
        let best = null;
        let bestLen = -1;
        for (const r of group.rules) {
            if (matchPattern(r.pattern, p)) {
                const len = r.pattern.endsWith('$') ? r.pattern.length - 1 : r.pattern.length;
                if (len > bestLen || (len === bestLen && r.type === 'allow')) {
                    best = r;
                    bestLen = len;
                }
            }
        }
        if (!best) {
            return { allowed: true, matchedAgent: group.matchedAgent, isSpecific: group.isSpecific, reason: `No matching rule (${group.matchedAgent || '*'})` };
        }
        return {
            allowed: best.type === 'allow',
            matchedAgent: group.matchedAgent,
            isSpecific: group.isSpecific,
            reason: `${best.type === 'allow' ? 'Allow' : 'Disallow'}: ${best.pattern} (${group.matchedAgent})`,
        };
    }

    /* ---------------- sitemap.xml parser ---------------- */
    function extractTags(xml, tag) {
        const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
        const out = [];
        let m;
        while ((m = re.exec(xml)) !== null) {
            const val = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim().replace(/&amp;/g, '&');
            if (val) out.push(val);
        }
        return out;
    }

    function parseSitemapXml(xml) {
        if (/<sitemapindex[\s>]/i.test(xml)) {
            const blocks = extractTags(xml, 'sitemap');
            return { type: 'index', childSitemaps: blocks.map((b) => extractTags(b, 'loc')[0]).filter(Boolean), urls: [] };
        }
        const blocks = extractTags(xml, 'url');
        const urls = [];
        for (const b of blocks) {
            const loc = extractTags(b, 'loc')[0];
            if (!loc) continue;
            urls.push({ url: loc, lastmod: extractTags(b, 'lastmod')[0] || null, source: 'sitemap' });
        }
        return { type: 'urlset', childSitemaps: [], urls };
    }

    /* ---------------- HTML analyzer ---------------- */
    function analyzeHtml(html, origin) {
        if (!html) {
            return { title: '', description: '', wordCount: 0, jsonLdTypes: [], hasNoindex: false, hasNoai: false, internalLinks: [], h1Count: 0, hasSemantic: false, canonical: '' };
        }
        const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const title = titleM ? titleM[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 180) : '';
        const getMeta = (n) => {
            const re = new RegExp(`<meta[^>]+(?:name|property)=["']${n}["'][^>]+content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${n}["']`, 'i');
            const m = html.match(re);
            return m ? (m[1] || m[2] || '').trim() : '';
        };
        const description = getMeta('description');
        const robotsMeta = (getMeta('robots') + ' ' + getMeta('googlebot')).toLowerCase();
        const hasNoindex = /\bnoindex\b/.test(robotsMeta);
        const hasNoai = /\bnoai\b|\bnoimageai\b/.test(robotsMeta);
        const canonicalM = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
        const canonical = canonicalM ? canonicalM[1].trim() : '';

        const jsonLdTypes = new Set();
        const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
        let lm;
        while ((lm = ldRe.exec(html)) !== null) {
            try {
                const d = JSON.parse(lm[1].trim());
                const walk = (n) => {
                    if (!n || typeof n !== 'object') return;
                    if (Array.isArray(n)) return n.forEach(walk);
                    if (n['@type']) (Array.isArray(n['@type']) ? n['@type'] : [n['@type']]).forEach((t) => jsonLdTypes.add(String(t)));
                    if (n['@graph']) walk(n['@graph']);
                };
                walk(d);
            } catch { /* ignore */ }
        }

        const internalLinks = new Set();
        const hrRe = /href=["']([^"'#]+)["']/gi;
        let hm;
        while ((hm = hrRe.exec(html)) !== null && internalLinks.size < 80) {
            const raw = hm[1].trim();
            if (!raw || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) continue;
            try {
                const res = new URL(raw, origin);
                if (res.origin === origin && !/\.(css|js|png|jpg|jpeg|gif|svg|webp|ico|woff2?|pdf|zip|xml|json)$/i.test(res.pathname)) {
                    res.hash = '';
                    internalLinks.add(res.href);
                }
            } catch { /* ignore */ }
        }

        const textOnly = html
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const wordCount = textOnly ? textOnly.split(/\s+/).filter(Boolean).length : 0;

        return {
            title,
            description,
            wordCount,
            jsonLdTypes: [...jsonLdTypes],
            hasNoindex,
            hasNoai,
            internalLinks: [...internalLinks],
            h1Count: (html.match(/<h1[\s>]/gi) || []).length,
            hasSemantic: /<(main|article|nav|header|footer|section)[\s>]/i.test(html),
            canonical,
        };
    }

    function looksLikeHtml(text) {
        return /^<!doctype html|^<html[\s>]/i.test((text || '').trim());
    }

    function buildScanResult({ targetUrl, origin, domain, homeHtml, robotsText, llmsText, llmsFullText, sitemapData, fetchMode, durationMs }) {
        const robotsValid = Boolean(robotsText && !looksLikeHtml(robotsText));
        const parsedRobots = parseRobotsTxt(robotsValid ? robotsText : '');
        const llmsExists = Boolean(llmsText && !looksLikeHtml(llmsText));
        const llmsFullExists = Boolean(llmsFullText && !looksLikeHtml(llmsFullText));
        const htmlInfo = analyzeHtml(homeHtml, origin);

        let discoveredUrls = sitemapData.urls;
        let countSource = 'sitemap';
        if (discoveredUrls.length === 0) {
            countSource = htmlInfo.internalLinks.length > 0 ? 'homepage-links' : 'root-only';
            const map = new Map();
            map.set(targetUrl, { url: targetUrl, lastmod: null, source: 'homepage' });
            for (const l of htmlInfo.internalLinks) {
                if (!map.has(l)) map.set(l, { url: l, lastmod: null, source: 'homepage-link' });
            }
            discoveredUrls = [...map.values()];
        }

        const urlMatrix = discoveredUrls.map((entry) => {
            let pathWithQuery = '/';
            try { const u = new URL(entry.url); pathWithQuery = u.pathname + u.search; } catch { /* ignore */ }
            const llmAccess = {};
            for (const p of LLM_PLATFORMS) {
                const primary = p.bots[0];
                const ev = evaluateAccess(parsedRobots, primary.token, pathWithQuery);
                let status = 'allowed';
                let reason = ev.reason;
                if (!ev.allowed) status = 'blocked';
                else if (htmlInfo.hasNoindex && entry.url === targetUrl) { status = 'restricted'; reason = 'Homepage has noindex meta tag'; }
                else if (htmlInfo.hasNoai) { status = 'partial'; reason = 'Site signals noai directive'; }
                llmAccess[p.id] = { status, bot: primary.token, reason };
            }
            return { url: entry.url, path: pathWithQuery, lastmod: entry.lastmod, source: entry.source, llmAccess };
        });

        const totalDiscovered = sitemapData.totalDiscovered || urlMatrix.length;
        const sampled = sitemapData.sampledLimitReached && totalDiscovered > urlMatrix.length;

        const llms = LLM_PLATFORMS.map((p) => {
            const bots = p.bots.map((b) => {
                const ev = evaluateAccess(parsedRobots, b.token, '/');
                return { token: b.token, role: b.role, rootAllowed: ev.allowed, isSpecific: ev.isSpecific, reason: ev.reason };
            });
            const primary = bots[0];
            const allowed = urlMatrix.filter((u) => u.llmAccess[p.id].status === 'allowed').length;
            const blocked = urlMatrix.filter((u) => u.llmAccess[p.id].status === 'blocked').length;
            const partial = urlMatrix.filter((u) => u.llmAccess[p.id].status === 'partial').length;
            const ratio = (allowed + partial * 0.6) / (urlMatrix.length || 1);
            const estimatedEligible = sampled ? Math.round(totalDiscovered * ratio) : allowed;

            let score = 0;
            if (primary.rootAllowed) score += 22;
            score += Math.round(ratio * 10);
            if (bots.some((b) => b.isSpecific && b.rootAllowed)) score += 5;
            else if (robotsValid && primary.rootAllowed) score += 3;

            if (llmsExists) score += 15;
            if (llmsFullExists) score += 4;
            if (sitemapData.sitemapsFound.length > 0) score += 12;
            else if (htmlInfo.internalLinks.length > 0) score += 6;
            if (htmlInfo.title) score += 6;
            if (htmlInfo.description) score += 5;
            if (htmlInfo.wordCount >= 120) score += 6;
            else if (htmlInfo.wordCount >= 30) score += 3;
            if (htmlInfo.hasSemantic && htmlInfo.h1Count > 0) score += 3;
            if (htmlInfo.jsonLdTypes.length > 0) score += 6;
            if (htmlInfo.canonical) score += 3;

            if (htmlInfo.hasNoindex) score -= 25;
            if (htmlInfo.hasNoai) score -= 12;
            score = Math.max(0, Math.min(100, score));

            return {
                id: p.id,
                name: p.name,
                vendor: p.vendor,
                color: p.color,
                score,
                bots,
                counts: { allowed, blocked, partial, checked: urlMatrix.length, totalDiscovered, estimatedEligible, isExtrapolated: sampled },
                verifyUrl: p.verifyUrl(domain),
                apiProviderId: p.apiProvider.id,
            };
        });

        const overallScore = Math.round(llms.reduce((a, b) => a + b.score, 0) / llms.length);
        const grade = overallScore >= 90 ? 'A' : overallScore >= 80 ? 'B' : overallScore >= 65 ? 'C' : overallScore >= 50 ? 'D' : 'F';

        const checks = [
            {
                title: 'robots.txt AI Crawler Rules',
                cat: 'Access',
                status: robotsValid ? 'pass' : 'warn',
                score: robotsValid ? 100 : 60,
                summary: robotsValid ? `Parsed ${parsedRobots.groups.length} rule group(s) and ${parsedRobots.sitemaps.length} sitemap directive(s).` : 'No valid robots.txt found or blocked by CORS.',
                fix: robotsValid ? 'Keep search bots (OAI-SearchBot, PerplexityBot, Claude-SearchBot, GrokBot, Googlebot) allowed for citation visibility.' : 'Publish /robots.txt with explicit rules for LLM crawlers and a Sitemap: directive.',
            },
            {
                title: 'llms.txt Specification',
                cat: 'Discoverability',
                status: llmsExists ? 'pass' : 'fail',
                score: llmsExists ? 100 : 0,
                summary: llmsExists ? `Found /llms.txt (${llmsText.split(/\r?\n/).length} lines).` : 'No /llms.txt file detected on this site.',
                fix: llmsExists ? 'Keep /llms.txt updated with your key pages, docs, and tools.' : 'Create /llms.txt following llmstxt.org so LLMs have a curated map of your content.',
            },
            {
                title: 'XML Sitemap & Existing Page Count',
                cat: 'Discoverability',
                status: sitemapData.sitemapsFound.length > 0 ? 'pass' : 'warn',
                score: sitemapData.sitemapsFound.length > 0 ? 100 : 40,
                summary: sitemapData.sitemapsFound.length > 0 ? `Discovered ${sitemapData.sitemapsFound.length} sitemap(s) reporting ${totalDiscovered.toLocaleString()} URL(s).` : `No sitemap.xml loaded. Used ${urlMatrix.length} fallback URL(s).`,
                fix: sitemapData.sitemapsFound.length > 0 ? 'Keep <lastmod> timestamps accurate for fresh crawling.' : 'Publish /sitemap.xml and link it inside /robots.txt.',
            },
            {
                title: 'llms-full.txt Extended Guide',
                cat: 'Discoverability',
                status: llmsFullExists ? 'pass' : 'info',
                score: llmsFullExists ? 100 : 0,
                summary: llmsFullExists ? 'Found /llms-full.txt for deep single-request context.' : 'Optional /llms-full.txt not found.',
                fix: 'Optionally publish /llms-full.txt with consolidated markdown documentation.',
            },
            {
                title: 'JSON-LD Structured Data',
                cat: 'Content Quality',
                status: htmlInfo.jsonLdTypes.length > 0 ? 'pass' : 'warn',
                score: htmlInfo.jsonLdTypes.length > 0 ? 100 : 25,
                summary: htmlInfo.jsonLdTypes.length > 0 ? `Detected Schema.org types: ${htmlInfo.jsonLdTypes.join(', ')}.` : 'No JSON-LD structured data detected on the homepage.',
                fix: 'Add Schema.org JSON-LD (Person, Organization, WebSite, FAQPage) so LLMs extract verified facts.',
            },
            {
                title: 'HTML Content & Meta Directives',
                cat: 'Content Quality',
                status: htmlInfo.hasNoindex ? 'fail' : htmlInfo.title && htmlInfo.wordCount >= 100 ? 'pass' : 'warn',
                score: htmlInfo.hasNoindex ? 0 : (htmlInfo.title ? 40 : 0) + (htmlInfo.description ? 30 : 0) + (htmlInfo.wordCount >= 100 ? 30 : 15),
                summary: `Title: ${htmlInfo.title ? 'Yes' : 'No'} · Desc: ${htmlInfo.description ? 'Yes' : 'No'} · ${htmlInfo.wordCount} words · noindex: ${htmlInfo.hasNoindex ? 'YES' : 'No'}`,
                fix: htmlInfo.hasNoindex ? 'Remove noindex if you want LLM search indexing.' : 'Keep key content server-rendered and concise for crawler extraction.',
            },
        ];

        return {
            targetUrl,
            domain,
            overallScore,
            grade,
            fetchMode,
            durationMs,
            siteSummary: {
                title: htmlInfo.title,
                description: htmlInfo.description,
                wordCount: htmlInfo.wordCount,
                jsonLdTypes: htmlInfo.jsonLdTypes,
                llmsTxtExists: llmsExists,
                robotsFound: robotsValid,
                sitemapsFound: sitemapData.sitemapsFound,
                countSource,
                totalDiscoveredUrls: totalDiscovered,
                checkedUrlsCount: urlMatrix.length,
                sampledLimitReached: sampled,
            },
            llms,
            checks,
            urls: urlMatrix,
        };
    }

    async function discoverSitemaps(origin, robotsSitemaps) {
        const candidates = [...new Set([...robotsSitemaps, `${origin}/sitemap.xml`, `${origin}/sitemap_index.xml`])];
        const visited = new Set();
        const sitemapsFound = [];
        const urlsMap = new Map();
        let totalDiscovered = 0;
        const queue = candidates.slice(0, MAX_SITEMAPS);

        while (queue.length > 0 && visited.size < MAX_SITEMAPS && urlsMap.size < MAX_URLS) {
            const url = queue.shift();
            if (!url || visited.has(url)) continue;
            visited.add(url);
            const res = await smartFetch(url);
            if (!res.ok || !res.text || !/<urlset[\s>]|<sitemapindex[\s>]/i.test(res.text)) continue;

            const parsed = parseSitemapXml(res.text);
            sitemapsFound.push({ url, type: parsed.type, entryCount: parsed.type === 'index' ? parsed.childSitemaps.length : parsed.urls.length });
            if (parsed.type === 'index') {
                for (const c of parsed.childSitemaps) {
                    if (!visited.has(c) && queue.length + visited.size < MAX_SITEMAPS * 2) queue.push(c);
                }
            } else {
                totalDiscovered += parsed.urls.length;
                for (const u of parsed.urls) {
                    if (urlsMap.size >= MAX_URLS) break;
                    if (!urlsMap.has(u.url)) urlsMap.set(u.url, u);
                }
            }
        }
        return {
            sitemapsFound,
            urls: [...urlsMap.values()],
            totalDiscovered: totalDiscovered || urlsMap.size,
            sampledLimitReached: urlsMap.size >= MAX_URLS || totalDiscovered > urlsMap.size,
        };
    }

    function setLoading(on, domain) {
        els.scanBtn.disabled = on;
        els.scanBtn.querySelector('.lc-btn-label').textContent = on ? 'Scanning…' : 'Scan Site →';
        els.scanBtn.querySelector('.lc-spinner').classList.toggle('hidden', !on);
        if (on) {
            els.errorBanner.classList.add('hidden');
            els.loadingTitle.textContent = `Scanning ${domain}…`;
            els.loadingSection.classList.remove('hidden');
            els.resultsSection.classList.add('hidden');
        } else {
            els.loadingSection.classList.add('hidden');
        }
    }

    async function runScan(rawUrl) {
        let target;
        try { target = normalizeUrl(rawUrl); } catch (e) {
            els.errorBanner.textContent = e.message;
            els.errorBanner.classList.remove('hidden');
            return;
        }
        els.urlInput.value = target.hostname;
        const origin = target.origin;
        const domain = target.hostname.replace(/^www\./i, '');
        const t0 = performance.now();

        state.citationResults = {};
        state.activeTab = 'all';
        state.searchQuery = '';
        state.statusFilter = 'all';
        state.currentPage = 1;
        els.urlSearchInput.value = '';
        els.statusFilter.value = 'all';

        setLoading(true, domain);
        try {
            const [homeRes, robotsRes, llmsRes, llmsFullRes] = await Promise.all([
                smartFetch(target.href),
                smartFetch(`${origin}/robots.txt`),
                smartFetch(`${origin}/llms.txt`),
                smartFetch(`${origin}/llms-full.txt`),
            ]);

            const parsedRobots = parseRobotsTxt(robotsRes.ok && !looksLikeHtml(robotsRes.text) ? robotsRes.text : '');
            els.loadingStep.textContent = 'Parsing sitemap.xml and evaluating per-LLM crawler rules…';
            const sitemapData = await discoverSitemaps(origin, parsedRobots.sitemaps);

            const mode = [homeRes, robotsRes, llmsRes].some((r) => r.mode === 'Direct')
                ? 'Direct'
                : [homeRes, robotsRes, llmsRes].some((r) => r.mode === 'Proxy')
                    ? 'CORS Proxy'
                    : 'Limited';

            state.scan = buildScanResult({
                targetUrl: target.href,
                origin,
                domain,
                homeHtml: homeRes.ok ? homeRes.text : '',
                robotsText: robotsRes.ok ? robotsRes.text : '',
                llmsText: llmsRes.ok ? llmsRes.text : '',
                llmsFullText: llmsFullRes.ok ? llmsFullRes.text : '',
                sitemapData,
                fetchMode: mode,
                durationMs: Math.round(performance.now() - t0),
            });

            if (mode === 'Limited') {
                els.errorBanner.textContent = `${domain} blocked browser-side fetches (CORS/WAF). You can use "Paste Manual Data" above for exact robots.txt & sitemap.xml analysis.`;
                els.errorBanner.classList.remove('hidden');
            }
            renderAll();
        } catch (err) {
            els.errorBanner.textContent = err.message || 'Scan failed.';
            els.errorBanner.classList.remove('hidden');
        } finally {
            setLoading(false);
        }
    }

    function runManualScan() {
        const domainRaw = $('manualDomain').value.trim() || 'example.com';
        let target;
        try { target = normalizeUrl(domainRaw); } catch (e) {
            els.errorBanner.textContent = e.message;
            els.errorBanner.classList.remove('hidden');
            return;
        }
        const robotsText = $('manualRobots').value;
        const sitemapXml = $('manualSitemap').value;
        const llmsText = $('manualLlms').value;

        let sitemapData = { sitemapsFound: [], urls: [], totalDiscovered: 0, sampledLimitReached: false };
        if (sitemapXml.trim()) {
            const p = parseSitemapXml(sitemapXml);
            sitemapData = {
                sitemapsFound: [{ url: `${target.origin}/sitemap.xml`, type: p.type, entryCount: p.urls.length }],
                urls: p.urls.slice(0, MAX_URLS),
                totalDiscovered: p.urls.length,
                sampledLimitReached: p.urls.length > MAX_URLS,
            };
        }

        state.citationResults = {};
        state.activeTab = 'all';
        state.currentPage = 1;
        els.errorBanner.classList.add('hidden');
        state.scan = buildScanResult({
            targetUrl: target.href,
            origin: target.origin,
            domain: target.hostname.replace(/^www\./i, ''),
            homeHtml: '',
            robotsText,
            llmsText,
            llmsFullText: '',
            sitemapData,
            fetchMode: 'Manual',
            durationMs: 12,
        });
        renderAll();
    }

    function scoreTone(s) { return s >= 80 ? 'high' : s >= 55 ? 'mid' : 'low'; }
    function scoreColor(s) { return s >= 80 ? '#2f9e44' : s >= 55 ? '#d97706' : '#dc2626'; }

    function renderAll() {
        const s = state.scan;
        if (!s) return;
        els.resultsSection.classList.remove('hidden');

        const circ = 2 * Math.PI * 50;
        els.gaugeProgress.style.strokeDashoffset = String(circ - (s.overallScore / 100) * circ);
        els.gaugeProgress.style.stroke = scoreColor(s.overallScore);
        els.overallScoreValue.textContent = String(s.overallScore);
        els.gradeBadge.textContent = s.grade;
        els.gradeBadge.style.background = scoreColor(s.overallScore);
        els.scannedDomain.textContent = s.targetUrl;
        els.siteTitleLine.textContent = s.siteSummary.title || s.siteSummary.description || 'Analyzed robots.txt, sitemap.xml, and LLM discovery signals.';

        const chips = [];
        if (s.siteSummary.robotsFound) chips.push('robots.txt ✓');
        if (s.siteSummary.sitemapsFound.length) chips.push(`${s.siteSummary.sitemapsFound.length} sitemap(s)`);
        if (s.siteSummary.jsonLdTypes.length) chips.push(`Schema: ${s.siteSummary.jsonLdTypes.slice(0, 2).join(', ')}`);
        if (s.siteSummary.wordCount) chips.push(`${s.siteSummary.wordCount} words`);
        els.metaChips.innerHTML = chips.map((c) => `<span class="lc-meta-chip">${escapeHtml(c)}</span>`).join('');

        els.statTotalUrls.textContent = s.siteSummary.totalDiscoveredUrls.toLocaleString();
        els.statCountSource.textContent = s.siteSummary.countSource === 'sitemap' ? 'from sitemap.xml' : s.siteSummary.countSource === 'homepage-links' ? 'from homepage links' : 'root URL only';
        els.statCheckedUrls.textContent = s.siteSummary.checkedUrlsCount.toLocaleString();
        els.statLlmsTxt.textContent = s.siteSummary.llmsTxtExists ? 'Present' : 'Missing';
        els.statLlmsTxt.style.color = s.siteSummary.llmsTxtExists ? 'var(--ok)' : 'var(--danger)';
        els.statFetchMode.textContent = s.fetchMode;
        els.statTiming.textContent = `${(s.durationMs / 1000).toFixed(2)}s scan`;

        renderLlmCards();
        renderTabs();
        renderTable();
        renderChecks();
    }

    function renderLlmCards() {
        const s = state.scan;
        els.llmCardsGrid.innerHTML = s.llms.map((l) => {
            const hasKey = Boolean(String(state.apiKeys[l.apiProviderId] || '').trim());
            const cit = state.citationResults[l.id];
            const prefix = l.counts.isExtrapolated ? '~' : '';
            return `
                <article class="lc-llm-card ${state.activeTab === l.id ? 'active' : ''}" data-llm-id="${escapeHtml(l.id)}">
                    <div class="lc-llm-top">
                        <div>
                            <div class="lc-llm-name"><span class="lc-dot" style="background:${escapeHtml(l.color)}"></span>${escapeHtml(l.name)}</div>
                            <div class="lc-llm-vendor">${escapeHtml(l.vendor)}</div>
                        </div>
                        <span class="lc-score-pill ${scoreTone(l.score)}">${l.score}</span>
                    </div>
                    <div class="lc-bar"><div class="lc-bar-fill" style="width:${l.score}%;background:${scoreColor(l.score)}"></div></div>
                    <div class="lc-count-box">
                        <div class="lc-count-num">${prefix}${l.counts.estimatedEligible.toLocaleString()} <span>/ ${l.counts.totalDiscovered.toLocaleString()}</span></div>
                        <div class="lc-count-sub">pages allowed${l.counts.blocked ? ` · ${l.counts.blocked} blocked` : ''}</div>
                    </div>
                    <div class="lc-bot-list">
                        ${l.bots.slice(0, 3).map((b) => `<div class="lc-bot-item ${b.rootAllowed ? 'allow' : 'block'}" title="${escapeHtml(b.reason)}"><span>${escapeHtml(b.token)}</span><strong>${b.rootAllowed ? '✓' : '✕'}</strong></div>`).join('')}
                    </div>
                    ${cit ? `<div class="lc-citation-msg">${escapeHtml(cit)}</div>` : ''}
                    <div class="lc-card-foot">
                        <a class="lc-mini-link" href="${escapeHtml(l.verifyUrl)}" target="_blank" rel="noopener" data-stop="1">Verify ↗</a>
                        <button type="button" class="lc-mini-link" data-api-check="${escapeHtml(l.id)}" data-stop="1">${hasKey ? 'API Check' : 'Add Key'}</button>
                    </div>
                </article>
            `;
        }).join('');

        els.llmCardsGrid.querySelectorAll('.lc-llm-card').forEach((card) => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('[data-stop="1"]')) return;
                const id = card.getAttribute('data-llm-id');
                state.activeTab = state.activeTab === id ? 'all' : id;
                state.currentPage = 1;
                renderLlmCards();
                renderTabs();
                renderTable();
                els.urlListCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
        });

        els.llmCardsGrid.querySelectorAll('[data-api-check]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const l = s.llms.find((x) => x.id === btn.getAttribute('data-api-check'));
                const key = String(state.apiKeys[l.apiProviderId] || '').trim();
                if (!key) return openKeysModal();
                runBrowserCitationCheck(l, key);
            });
        });
    }

    async function runBrowserCitationCheck(llm, apiKey) {
        state.citationResults[llm.id] = 'Checking live citations…';
        renderLlmCards();
        const domain = state.scan.domain;
        const prompt = `List up to 5 real URLs from ${domain} that exist in your index. Return a short summary.`;
        try {
            if (llm.apiProviderId === 'perplexity') {
                const res = await fetch('https://api.perplexity.ai/chat/completions', {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ model: 'sonar', messages: [{ role: 'user', content: prompt }] }),
                });
                const d = await res.json();
                if (!res.ok) throw new Error(d?.error?.message || `HTTP ${res.status}`);
                state.citationResults[llm.id] = `Live: ${(d.citations || []).length} citation(s) found`;
            } else if (llm.apiProviderId === 'gemini') {
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }),
                });
                const d = await res.json();
                if (!res.ok) throw new Error(d?.error?.message || `HTTP ${res.status}`);
                const chunks = d.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
                state.citationResults[llm.id] = `Live: ${chunks.length} grounded source(s)`;
            } else {
                state.citationResults[llm.id] = 'Direct browser calls blocked by provider CORS. Use Verify ↗ link.';
            }
        } catch (err) {
            state.citationResults[llm.id] = `Check failed: ${err.message}`;
        }
        renderLlmCards();
    }

    function renderTabs() {
        const s = state.scan;
        const tabs = [
            { id: 'all', label: 'All LLMs', count: s.urls.length },
            ...s.llms.map((l) => ({ id: l.id, label: l.name, color: l.color, count: l.counts.allowed })),
        ];
        els.llmTabs.innerHTML = tabs.map((t) => `
            <button type="button" role="tab" class="lc-tab ${state.activeTab === t.id ? 'active' : ''}" data-tab="${escapeHtml(t.id)}">
                ${t.color ? `<span class="lc-dot" style="background:${escapeHtml(t.color)}"></span>` : ''}
                ${escapeHtml(t.label)} <strong>${t.count}</strong>
            </button>
        `).join('');
        els.llmTabs.querySelectorAll('.lc-tab').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.activeTab = btn.getAttribute('data-tab');
                state.currentPage = 1;
                renderLlmCards();
                renderTabs();
                renderTable();
            });
        });
    }

    function getFiltered() {
        const s = state.scan;
        if (!s) return [];
        const q = state.searchQuery.trim().toLowerCase();
        const st = state.statusFilter;
        const tab = state.activeTab;
        return s.urls.filter((row) => {
            if (q && !row.url.toLowerCase().includes(q) && !row.path.toLowerCase().includes(q)) return false;
            if (st === 'all') return true;
            if (tab !== 'all') {
                const v = row.llmAccess[tab]?.status;
                return st === 'partial' ? (v === 'partial' || v === 'restricted') : v === st;
            }
            const vals = Object.values(row.llmAccess).map((a) => a.status);
            if (st === 'allowed') return vals.every((v) => v === 'allowed');
            if (st === 'blocked') return vals.some((v) => v === 'blocked');
            return vals.some((v) => v === 'partial' || v === 'restricted');
        });
    }

    function renderPill(st) {
        const label = st === 'allowed' ? 'Allowed' : st === 'blocked' ? 'Blocked' : st === 'restricted' ? 'Noindex' : 'Partial';
        return `<span class="lc-status ${escapeHtml(st)}">${label}</span>`;
    }

    function renderTable() {
        const s = state.scan;
        if (!s) return;
        const rows = getFiltered();
        const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
        if (state.currentPage > pages) state.currentPage = pages;
        const start = (state.currentPage - 1) * PAGE_SIZE;
        const slice = rows.slice(start, start + PAGE_SIZE);
        els.filteredCountLabel.textContent = `${rows.length.toLocaleString()} URL${rows.length === 1 ? '' : 's'}`;

        if (state.activeTab === 'all') {
            els.tableSubtitle.textContent = 'Every discovered page and its crawler status across all 5 LLMs.';
            els.urlTableHead.innerHTML = `<tr><th>URL Path</th><th>Source</th>${s.llms.map((l) => `<th>${escapeHtml(l.name)}</th>`).join('')}</tr>`;
            els.urlTableBody.innerHTML = slice.length
                ? slice.map((r) => `<tr><td><a class="lc-url-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.path || r.url)}</a></td><td><span class="lc-src-tag">${escapeHtml(r.source)}</span></td>${s.llms.map((l) => `<td title="${escapeHtml(r.llmAccess[l.id].reason)}">${renderPill(r.llmAccess[l.id].status)}</td>`).join('')}</tr>`).join('')
                : `<tr><td colspan="7" style="text-align:center;padding:1.5rem;color:var(--muted);">No URLs match this filter.</td></tr>`;
        } else {
            const llm = s.llms.find((l) => l.id === state.activeTab);
            els.tableSubtitle.textContent = `Filtered to ${llm.name} (${llm.vendor}) — showing bot token and matched robots.txt rule.`;
            els.urlTableHead.innerHTML = `<tr><th>URL Path</th><th>Bot</th><th>Status</th><th>Matched Rule / Reason</th></tr>`;
            els.urlTableBody.innerHTML = slice.length
                ? slice.map((r) => {
                    const a = r.llmAccess[llm.id];
                    return `<tr><td><a class="lc-url-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.path || r.url)}</a></td><td><span class="lc-src-tag">${escapeHtml(a.bot)}</span></td><td>${renderPill(a.status)}</td><td class="lc-muted-sm">${escapeHtml(a.reason)}</td></tr>`;
                }).join('')
                : `<tr><td colspan="4" style="text-align:center;padding:1.5rem;color:var(--muted);">No URLs match this filter.</td></tr>`;
        }

        if (rows.length <= PAGE_SIZE) {
            els.paginationBar.innerHTML = `<span>Showing ${rows.length} of ${rows.length}</span>`;
        } else {
            els.paginationBar.innerHTML = `
                <span>Showing ${start + 1}–${Math.min(start + PAGE_SIZE, rows.length)} of ${rows.length}</span>
                <div style="display:flex;gap:0.4rem;">
                    <button type="button" class="lc-chip" id="prevPg" ${state.currentPage === 1 ? 'disabled' : ''}>Prev</button>
                    <button type="button" class="lc-chip" id="nextPg" ${state.currentPage === pages ? 'disabled' : ''}>Next</button>
                </div>
            `;
            $('prevPg')?.addEventListener('click', () => { state.currentPage -= 1; renderTable(); });
            $('nextPg')?.addEventListener('click', () => { state.currentPage += 1; renderTable(); });
        }
    }

    function renderChecks() {
        els.checksList.innerHTML = state.scan.checks.map((c, i) => {
            const sym = c.status === 'pass' ? '✓' : c.status === 'warn' ? '!' : c.status === 'fail' ? '✕' : 'i';
            return `
                <div class="lc-check">
                    <button type="button" class="lc-check-btn" data-ci="${i}" aria-expanded="${i < 2 ? 'true' : 'false'}">
                        <span class="lc-check-icon ${c.status}">${sym}</span>
                        <div style="flex:1;min-width:0;">
                            <div style="font-weight:600;font-size:0.93rem;">${escapeHtml(c.title)} <span class="lc-src-tag" style="margin-left:0.35rem;">${escapeHtml(c.cat)}</span></div>
                            <div class="lc-muted-sm">${escapeHtml(c.summary)}</div>
                        </div>
                        <span class="mono" style="font-weight:700;font-size:0.84rem;">${c.score}%</span>
                    </button>
                    <div class="lc-check-body ${i < 2 ? '' : 'hidden'}"><strong>Fix / Next step:</strong> ${escapeHtml(c.fix)}</div>
                </div>
            `;
        }).join('');
        els.checksList.querySelectorAll('.lc-check-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const body = btn.nextElementSibling;
                const open = btn.getAttribute('aria-expanded') === 'true';
                btn.setAttribute('aria-expanded', open ? 'false' : 'true');
                body.classList.toggle('hidden', open);
            });
        });
    }

    function exportCsv() {
        const s = state.scan;
        if (!s) return;
        const rows = getFiltered();
        const lines = [['url', 'source', ...s.llms.map((l) => `${l.name}_status`)].join(',')];
        for (const r of rows) {
            lines.push([`"${r.url.replace(/"/g, '""')}"`, r.source, ...s.llms.map((l) => r.llmAccess[l.id].status)].join(','));
        }
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${s.domain}-llm-pages.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
    }

    function openKeysModal() {
        els.keysForm.innerHTML = LLM_PLATFORMS.map((p) => `
            <div class="field">
                <label style="display:flex;justify-content:space-between;">
                    <span>${escapeHtml(p.name)} — ${escapeHtml(p.apiProvider.label)}</span>
                    <a href="${escapeHtml(p.apiProvider.docsUrl)}" target="_blank" rel="noopener" style="font-size:0.75rem;color:var(--accent);">Get key ↗</a>
                </label>
                <input type="password" data-provider="${escapeHtml(p.apiProvider.id)}" placeholder="${escapeHtml(p.apiProvider.placeholder)}" value="${escapeHtml(state.apiKeys[p.apiProvider.id] || '')}" autocomplete="off">
            </div>
        `).join('');
        els.keysModal.classList.remove('hidden');
    }

    function closeKeysModal() { els.keysModal.classList.add('hidden'); }

    // Wire events
    els.scanForm.addEventListener('submit', (e) => { e.preventDefault(); runScan(els.urlInput.value); });
    document.querySelectorAll('.lc-chip[data-url]').forEach((b) => b.addEventListener('click', () => runScan(b.getAttribute('data-url'))));
    els.toggleManualBtn.addEventListener('click', () => els.manualBox.classList.toggle('hidden'));
    els.runManualBtn.addEventListener('click', runManualScan);
    els.urlSearchInput.addEventListener('input', () => { state.searchQuery = els.urlSearchInput.value; state.currentPage = 1; renderTable(); });
    els.statusFilter.addEventListener('change', () => { state.statusFilter = els.statusFilter.value; state.currentPage = 1; renderTable(); });
    els.exportCsvBtn.addEventListener('click', exportCsv);
    els.openKeysBtn.addEventListener('click', openKeysModal);
    els.closeKeysBtn.addEventListener('click', closeKeysModal);
    els.cancelKeysBtn.addEventListener('click', closeKeysModal);
    els.keysModal.addEventListener('click', (e) => { if (e.target === els.keysModal) closeKeysModal(); });
    els.saveKeysBtn.addEventListener('click', () => {
        const next = {};
        els.keysForm.querySelectorAll('input[data-provider]').forEach((inp) => {
            if (inp.value.trim()) next[inp.getAttribute('data-provider')] = inp.value.trim();
        });
        saveKeys(next);
        closeKeysModal();
        if (state.scan) renderLlmCards();
    });
    els.clearKeysBtn.addEventListener('click', () => { saveKeys({}); closeKeysModal(); if (state.scan) renderLlmCards(); });

    if (typeof window.bindToolLeadForm === 'function') {
        window.bindToolLeadForm('lcLeadForm', 'lcLeadMsg', () => {
            if (!state.scan) return 'Submitted from /tools/llm-site-checker/';
            const summary = state.scan.llms.map((l) => `${l.name}:${l.score}(${l.counts.allowed}/${l.counts.totalDiscovered})`).join(', ');
            return `Domain=${state.scan.domain} | Overall=${state.scan.overallScore}/100 (${state.scan.grade}) | ${summary}`;
        });
    }

    updateKeysBadge();
})();
