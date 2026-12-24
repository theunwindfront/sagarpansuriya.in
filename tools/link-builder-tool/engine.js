/**
 * Link Builder Engine (UMD: Browser + Node.js backend compatible)
 *
 * Pure deterministic semantic-placement & LLM-rankability engine.
 * Enforces 3 core rules:
 *  1. Selects the MOST relevant body paragraph for the target link.
 *  2. Strictly avoids the first paragraph and intro/hero/summary/conclusion sections.
 *  3. Ensures natural content + keyword fit and query-based LLM rankability.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.LinkBuilderEngine = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const STOP_WORDS = new Set([
        'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by', 'for',
        'with', 'about', 'against', 'between', 'into', 'through', 'during', 'before', 'after',
        'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under',
        'again', 'further', 'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few', 'more',
        'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than',
        'too', 'very', 's', 't', 'can', 'will', 'just', 'don', 'should', 'now', 'is', 'am', 'are',
        'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'of',
        'as', 'it', 'its', 'this', 'that', 'these', 'those', 'their', 'your', 'our', 'his', 'her',
        'we', 'you', 'they', 'he', 'she', 'i', 'me', 'my', 'them', 'us', 'who', 'which', 'what',
        'where', 'also', 'would', 'could', 'may', 'might', 'shall', 'must', 'like', 'well', 'use',
        'using', 'used', 'make', 'makes', 'made', 'get', 'gets', 'got', 'one', 'two', 'many', 'much',
        'still', 'even', 'back', 'way', 'take', 'need', 'needs', 'http', 'https', 'www', 'com', 'org',
        'net', 'html', 'htm', 'php', 'blog', 'post', 'page', 'article', 'read', 'click'
    ]);

    const INTRO_HEADING_RE = /\b(intro|introduction|overview|quick\s*summary|short\s*summary|article\s*summary|summary\s*box|executive\s*summary|summary|at\s*a\s*glance|in\s*brief|key\s*points|highlights|snapshot|table\s*of\s*contents|toc|what\s+you(?:'|’)ll\s+learn|what\s+you\s+will\s+learn|tldr|tl;dr|key\s*takeaways|abstract|preface|background|about\s+this\s+(?:guide|article|post|blog))\b/i;
    const CONCLUSION_HEADING_RE = /\b(conclusion|in\s+conclusion|final\s+thoughts|wrapping\s+up|wrap\s+up|summing\s+up|in\s+summary|to\s+summarize|to\s+sum\s+up|summary|faq|faqs|frequently\s+asked|q\s*&\s*a|questions\s+and\s+answers|references|sources|related\s+(?:posts|articles|reading|guides)|next\s+steps|get\s+in\s+touch|contact\s+us|hire\s+us|ready\s+to\s+start|call\s+to\s+action|cta|about\s+the\s+author|author\s+bio|comments|disclaimer|conclusion\s+and\s+next\s+steps)\b/i;
    const INLINE_INTRO_LABEL_RE = /^(?:quick\s*summary|short\s*summary|article\s*summary|executive\s*summary|summary|overview|introduction|intro|at\s*a\s*glance|in\s*brief|tl\s*;?\s*dr|key\s*takeaways|key\s*points|highlights|table\s*of\s*contents|toc)\s*[:\-–—]?$/i;
    const INLINE_CONCLUSION_LABEL_RE = /^(?:conclusion|final\s*thoughts|wrapping\s*up|wrap\s*up|summing\s*up|in\s*conclusion|in\s*summary|faq|faqs|frequently\s*asked\s*questions|disclaimer|references)\s*[:\-–—]?$/i;
    const EARLY_SUMMARY_START_RE = /^(?:quick\s*summary|summary|tl\s*;?\s*dr|overview|in\s*brief|at\s*a\s*glance|key\s*takeaways)\s*[:\-–—]/i;
    const META_INTRO_BODY_RE = /\b(?:this\s+(?:blog|article|post|guide)\s+(?:shows|covers|explains|walks|explores|breaks\s+down|will\s+(?:show|cover|explain))|in\s+this\s+(?:blog|article|post|guide),?\s+(?:we|you)\s+(?:will|'ll|explore|cover|learn|discuss))\b/i;

    const QUERY_INTENT_RE = /\b(how to|how|why|what is|what are|when to|when|best|top|compare|comparison|vs\.?|versus|guide|checklist|steps?|process|benefits?|cost|pricing|price|roi|budget|timeline|tips?|mistakes?|choose|choosing|select|hire|build|develop|implement|integrate|migrate|optimize|improve|reduce|increase|scale|automate|framework|architecture|strategy|solution|approach|example|case study)\b/i;
    const ANSWER_STYLE_RE = /\b(is a|is an|are the|helps?|enables?|allows?|reduces?|improves?|accelerates?|delivers?|ensures?|provides?|simplifies?|supports?|automates?|means|requires?|depends on|typically|generally|for example|specifically|in practice|such as|because|therefore|results in|leads to)\b/i;
    const WEAK_PRONOUN_START_RE = /^(it|this|that|these|those|they|them|he|she|we)\b/i;
    const GENERIC_ANCHOR_RE = /^(click here|read more|learn more|here|this link|this page|this article|more info|check this out|visit site|website|link)$/i;

    /* ---------------- Text & NLP Utilities ---------------- */

    function decodeEntities(str) {
        return String(str || '')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;|&apos;/gi, "'")
            .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
    }

    function stripTags(html) {
        return decodeEntities(String(html || '').replace(/<[^>]+>/g, ' '))
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normalizeText(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/[’‘]/g, "'")
            .replace(/[“”]/g, '"')
            .replace(/[^\w\s'-]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function stem(word) {
        let w = String(word || '').toLowerCase().replace(/^'+|'+$/g, '');
        if (w.length <= 3) return w;
        if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
        if (w.endsWith('ization') && w.length > 8) return w.slice(0, -7) + 'ize';
        if (w.endsWith('ational') && w.length > 8) return w.slice(0, -7) + 'ate';
        if (w.endsWith('ement') && w.length > 6) return w.slice(0, -5);
        if (w.endsWith('ment') && w.length > 5) return w.slice(0, -4);
        if (w.endsWith('ness') && w.length > 5) return w.slice(0, -4);
        if (w.endsWith('tion') && w.length > 5) return w.slice(0, -4) + 't';
        if (w.endsWith('ing') && w.length > 5) {
            let base = w.slice(0, -3);
            if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) base = base.slice(0, -1);
            return base;
        }
        if (w.endsWith('ers') && w.length > 5) return w.slice(0, -3);
        if (w.endsWith('er') && w.length > 4) return w.slice(0, -2);
        if (w.endsWith('ed') && w.length > 4) {
            let base = w.slice(0, -2);
            if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) base = base.slice(0, -1);
            return base;
        }
        if (w.endsWith('es') && w.length > 4 && !w.endsWith('ses')) return w.slice(0, -2);
        if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss')) return w.slice(0, -1);
        return w;
    }

    function tokenize(text, options) {
        const keepStops = options && options.keepStops;
        const raw = normalizeText(text)
            .split(/[\s\-_\/]+/)
            .filter((t) => t.length >= 2 && !/^\d+$/.test(t));
        if (keepStops) return raw;
        return raw.filter((t) => !STOP_WORDS.has(t));
    }

    function getStems(text) {
        return tokenize(text).map(stem).filter(Boolean);
    }

    function getBigrams(tokens) {
        const out = [];
        for (let i = 0; i < tokens.length - 1; i++) {
            out.push(tokens[i] + ' ' + tokens[i + 1]);
        }
        return out;
    }

    function unique(arr) {
        return Array.from(new Set(arr));
    }

    function countWords(text) {
        const s = String(text || '').trim();
        return s ? s.split(/\s+/).length : 0;
    }

    function escapeHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function escapeRegExp(s) {
        return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function slugToText(urlStr) {
        if (!urlStr) return '';
        try {
            const u = new URL(/^https?:\/\//i.test(urlStr) ? urlStr : 'https://' + urlStr);
            const segs = u.pathname
                .split('/')
                .filter(Boolean)
                .map((s) => s.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_+]+/g, ' '));
            return segs.join(' ');
        } catch {
            return String(urlStr).replace(/[-_+./:]+/g, ' ');
        }
    }

    /* ---------------- HTML / Plain-text Document Parser ---------------- */

    function parseSourceContent(rawContent, isHtmlHint) {
        const content = String(rawContent || '').trim();
        if (!content) return { title: '', metaDescription: '', blocks: [] };

        const looksLikeHtml = isHtmlHint !== false && /<\s*(p|h[1-6]|article|main|div|section|br)\b/i.test(content);

        if (!looksLikeHtml) {
            return parsePlainTextContent(content);
        }

        // Remove noise blocks (scripts, styles, nav, header, footer, aside, noscript, svg, forms)
        let cleaned = content
            .replace(/<!--[\s\S]*?-->/g, ' ')
            .replace(/<\s*(script|style|noscript|svg|canvas|iframe|form|nav|footer|aside|template)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, ' ');

        // Extract title & meta description before stripping head
        const titleMatch = cleaned.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const h1Match = cleaned.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        const metaDescMatch = cleaned.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
            || cleaned.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);

        const title = stripTags(h1Match ? h1Match[1] : (titleMatch ? titleMatch[1] : ''));
        const metaDescription = decodeEntities(metaDescMatch ? metaDescMatch[1] : '').trim();

        // Scope to <article> or <main> if present and substantial
        const bodyMatch = cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        let scope = bodyMatch ? bodyMatch[1] : cleaned;

        // Remove <header> inside body if it's small site header (keep <article> header skipped cleanly)
        scope = scope.replace(/<\s*header\b[^>]*>[\s\S]*?<\/\s*header\s*>/gi, ' ');

        const articleMatch = scope.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
        const mainMatch = scope.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
        if (articleMatch && countWords(stripTags(articleMatch[1])) >= 80) {
            scope = articleMatch[1];
        } else if (mainMatch && countWords(stripTags(mainMatch[1])) >= 80) {
            scope = mainMatch[1];
        }

        const blocks = [];
        const tagRe = /<(h[1-6]|table|p|blockquote)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
        let currentHeading = title || 'Document Start';
        let currentHeadingLevel = 1;
        let m;

        while ((m = tagRe.exec(scope)) !== null) {
            const tag = m[1].toLowerCase();
            const attrs = m[2] || '';
            const innerHtml = m[3] || '';

            if (tag === 'table') {
                const tableRows = [];
                let hasHeader = false;
                const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
                let rm;
                while ((rm = rowRe.exec(innerHtml)) !== null) {
                    const rowHtml = rm[1];
                    const cells = [];
                    const cellRe = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
                    let cm;
                    while ((cm = cellRe.exec(rowHtml)) !== null) {
                        if (cm[1].toLowerCase() === 'th') hasHeader = true;
                        const cellText = stripTags(cm[2]);
                        cells.push(cellText);
                    }
                    if (cells.some(Boolean)) tableRows.push(cells);
                }
                if (!tableRows.length) continue;

                const flatTableText = tableRows.map((row) => row.filter(Boolean).join(' | ')).join(' ; ');
                const existingLinks = [];
                const linkRe = /<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
                let lm;
                while ((lm = linkRe.exec(innerHtml)) !== null) {
                    existingLinks.push({ href: lm[1], text: stripTags(lm[2]) });
                }

                blocks.push({
                    index: blocks.length + 1,
                    tag: 'table',
                    isTable: true,
                    hasHeader,
                    tableRows,
                    heading: currentHeading,
                    headingLevel: currentHeadingLevel,
                    text: flatTableText,
                    innerHtml: innerHtml.trim(),
                    existingLinks,
                    wordCount: countWords(flatTableText),
                    hasIntroClass: false,
                    hasCtaClass: false,
                });
                continue;
            }

            const text = stripTags(innerHtml)
                .replace(/^[_*]+\s*/, '')
                .replace(/\s*[_*]+$/, '')
                .trim();
            if (!text) continue;

            if (tag.startsWith('h')) {
                const level = Number(tag.slice(1));
                currentHeading = text;
                currentHeadingLevel = level;
                continue;
            }

            if (tag === 'p' || tag === 'blockquote') {
                // Treat standalone inline labels like "Quick Summary:" / "FAQ:" as section headings
                if (countWords(text) <= 8 && (INLINE_INTRO_LABEL_RE.test(text) || INLINE_CONCLUSION_LABEL_RE.test(text))) {
                    currentHeading = text.replace(/[:\-–—]+$/, '').trim();
                    currentHeadingLevel = 2;
                    continue;
                }
                // Skip obvious author/meta/cookie snippets
                if (/^(published|updated|written by|by |author:|share this|copyright|©)/i.test(text) && countWords(text) < 22) {
                    continue;
                }
                const existingLinks = [];
                const linkRe = /<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
                let lm;
                while ((lm = linkRe.exec(innerHtml)) !== null) {
                    existingLinks.push({ href: lm[1], text: stripTags(lm[2]) });
                }

                const classMatch = attrs.match(/class=["']([^"']*)["']/i);
                const cls = classMatch ? classMatch[1].toLowerCase() : '';

                blocks.push({
                    index: blocks.length + 1,
                    tag,
                    isTable: false,
                    heading: currentHeading,
                    headingLevel: currentHeadingLevel,
                    text,
                    innerHtml: innerHtml.trim(),
                    existingLinks,
                    wordCount: countWords(text),
                    hasIntroClass: /\b(intro|lead|lede|hero|excerpt|summary|quick-summary|tldr|subtitle|eyebrow)\b/.test(cls),
                    hasCtaClass: /\b(cta|footer|copyright|author|bio|disclaimer|newsletter|cookie|faq)\b/.test(cls),
                });
            }
        }

        return { title, metaDescription, blocks };
    }

    function parsePlainTextContent(text) {
        const lines = text.split(/\r?\n\s*\r?\n/).map((s) => s.trim()).filter(Boolean);
        const blocks = [];
        let currentHeading = 'Document Start';
        let title = '';

        for (const chunk of lines) {
            const firstLine = chunk.split(/\r?\n/)[0].trim();
            // Markdown heading
            const mdHeading = chunk.match(/^(#{1,6})\s+(.+)$/);
            if (mdHeading) {
                currentHeading = mdHeading[2].trim();
                if (!title && mdHeading[1].length <= 2) title = currentHeading;
                continue;
            }
            // Short standalone heading-like line (no terminal period, <= 12 words)
            if (!chunk.includes('\n') && countWords(firstLine) <= 10 && !/[.!?]$/.test(firstLine) && blocks.length === 0 && !title) {
                title = firstLine;
                currentHeading = firstLine;
                continue;
            }
            if (!chunk.includes('\n') && countWords(firstLine) <= 9 && !/[.!?]$/.test(firstLine)) {
                currentHeading = firstLine;
                continue;
            }

            const flat = chunk.replace(/\s+/g, ' ').trim();
            if (!flat) continue;

            blocks.push({
                index: blocks.length + 1,
                tag: 'p',
                heading: currentHeading,
                headingLevel: 2,
                text: flat,
                innerHtml: escapeHtml(flat),
                existingLinks: [],
                wordCount: countWords(flat),
                hasIntroClass: false,
                hasCtaClass: false,
            });
        }

        return { title, metaDescription: '', blocks };
    }

    /* ---------------- Target Metadata & TF-IDF ---------------- */

    function buildTargetProfile(input) {
        const anchorText = String(input.anchorText || '').trim();
        const linkTo = String(input.linkTo || '').trim();
        const targetQuery = String(input.targetQuery || '').trim();
        const targetTitle = String(input.targetTitle || '').trim();
        const targetMeta = String(input.targetMeta || '').trim();

        const slugText = slugToText(linkTo);

        const anchorTokens = tokenize(anchorText);
        const anchorStems = unique(anchorTokens.map(stem));
        const anchorBigrams = getBigrams(anchorTokens);

        const queryTokens = tokenize(targetQuery);
        const queryStems = unique(queryTokens.map(stem));

        const targetTokens = tokenize([slugText, targetTitle, targetMeta].join(' '));
        const targetStems = unique(targetTokens.map(stem));

        const combinedStems = unique([...anchorStems, ...queryStems, ...targetStems]);

        return {
            anchorText,
            anchorLower: normalizeText(anchorText),
            anchorTokens,
            anchorStems,
            anchorBigrams,
            queryText: targetQuery,
            queryStems,
            targetTitle,
            targetMeta,
            slugText,
            targetStems,
            combinedStems,
            isGenericAnchor: GENERIC_ANCHOR_RE.test(anchorText),
            anchorWordCount: countWords(anchorText),
        };
    }

    function computeIdf(blocks) {
        const df = {};
        const n = Math.max(1, blocks.length);
        for (const b of blocks) {
            const seen = new Set(getStems(b.text + ' ' + b.heading));
            for (const s of seen) {
                df[s] = (df[s] || 0) + 1;
            }
        }
        const idf = {};
        for (const s of Object.keys(df)) {
            idf[s] = Math.log((n + 1) / (df[s] + 1)) + 1;
        }
        return idf;
    }

    /* ---------------- Exclusion Checks ---------------- */

    function evaluateExclusion(block, totalBlocks, profile) {
        const reasons = [];
        const isFirstPara = block.index === 1;
        const headingText = block.heading || '';
        const isIntroHeading = INTRO_HEADING_RE.test(headingText);
        const isConclusionHeading = CONCLUSION_HEADING_RE.test(headingText);
        const isEarlySummaryText = block.index <= 5 && (EARLY_SUMMARY_START_RE.test(block.text) || META_INTRO_BODY_RE.test(block.text));
        const isEarlyIntro = block.index <= 2 && totalBlocks >= 6 && (isIntroHeading || block.hasIntroClass);

        if (isFirstPara) {
            return { excluded: true, code: 'FIRST_PARA', label: 'EXCLUDED · First Para', reason: 'First paragraph is strictly avoided for link placement so intros stay clean and editorial.' };
        }
        if (block.hasIntroClass || isIntroHeading || isEarlyIntro || isEarlySummaryText) {
            return { excluded: true, code: 'INTRO_SECTION', label: 'EXCLUDED · Intro / Summary', reason: `Inside quick summary/intro/overview section ("${headingText}"). Body paragraphs further down rank better and read naturally.` };
        }
        if (block.hasCtaClass || isConclusionHeading) {
            return { excluded: true, code: 'CONCLUSION_CTA', label: 'EXCLUDED · Conclusion / CTA', reason: `Inside conclusion/FAQ/CTA section ("${headingText}"). Prefer substantive middle body paragraphs.` };
        }
        if (block.wordCount < 18) {
            return { excluded: true, code: 'TOO_SHORT', label: 'EXCLUDED · Too Short', reason: `Only ${block.wordCount} words. Too short to provide self-contained semantic context for readers or LLMs.` };
        }
        if (block.existingLinks.length >= 2) {
            return { excluded: true, code: 'LINK_CROWDED', label: 'EXCLUDED · Too Many Links', reason: `Already contains ${block.existingLinks.length} links. Adding another dilutes link equity and readability.` };
        }
        if (block.existingLinks.some((l) => normalizeUrlForCompare(l.href) === normalizeUrlForCompare(profile.linkTo))) {
            return { excluded: true, code: 'DUPLICATE_LINK', label: 'EXCLUDED · Already Linked', reason: 'This paragraph already links to the exact target URL.' };
        }
        if (block.existingLinks.some((l) => normalizeText(l.text) === profile.anchorLower && profile.anchorLower)) {
            reasons.push('Same anchor already linked in this paragraph.');
            return { excluded: true, code: 'DUPLICATE_ANCHOR', label: 'EXCLUDED · Duplicate Anchor', reason: reasons[0] };
        }
        return { excluded: false, code: 'ELIGIBLE', label: 'CANDIDATE', reason: '' };
    }

    function normalizeUrlForCompare(u) {
        return String(u || '')
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .replace(/^www\./, '')
            .replace(/\/+$/, '');
    }

    /* ---------------- Scoring Engine ---------------- */

    function scoreParagraph(block, totalBlocks, profile, idf, sourceTitle) {
        const textLower = normalizeText(block.text);
        const headingLower = normalizeText(block.heading);
        const paraTokens = tokenize(block.text);
        const paraStems = getStems(block.text);
        const paraStemSet = new Set(paraStems);
        const paraBigrams = new Set(getBigrams(paraTokens));
        const headingStemSet = new Set(getStems(block.heading));

        // 1. Exact & partial anchor presence
        const exactAnchorRegex = profile.anchorText
            ? new RegExp(`\\b${escapeRegExp(profile.anchorText)}\\b`, 'i')
            : null;
        const hasExactAnchor = exactAnchorRegex ? exactAnchorRegex.test(block.text) : false;

        let anchorStemHits = 0;
        let anchorWeightedHit = 0;
        let anchorMaxWeight = 0;
        for (const s of profile.anchorStems) {
            const w = idf[s] || 1.25;
            anchorMaxWeight += w;
            if (paraStemSet.has(s)) {
                anchorStemHits++;
                anchorWeightedHit += w;
            }
        }
        const anchorStemRatio = profile.anchorStems.length ? anchorStemHits / profile.anchorStems.length : 0;
        const anchorWeightedRatio = anchorMaxWeight ? anchorWeightedHit / anchorMaxWeight : 0;

        let bigramHits = 0;
        for (const bg of profile.anchorBigrams) {
            if (paraBigrams.has(bg) || textLower.includes(bg)) bigramHits++;
        }
        const bigramRatio = profile.anchorBigrams.length ? bigramHits / profile.anchorBigrams.length : 0;

        // 2. Target URL slug / title / meta overlap
        let targetStemHits = 0;
        for (const s of profile.targetStems) {
            if (paraStemSet.has(s)) targetStemHits++;
        }
        const targetRatio = profile.targetStems.length ? targetStemHits / profile.targetStems.length : 0;

        // 3. Query keyword overlap
        let queryStemHits = 0;
        for (const s of profile.queryStems) {
            if (paraStemSet.has(s) || headingStemSet.has(s)) queryStemHits++;
        }
        const queryRatio = profile.queryStems.length ? queryStemHits / profile.queryStems.length : anchorStemRatio;

        // 4. Heading context alignment
        let headingHits = 0;
        for (const s of profile.combinedStems) {
            if (headingStemSet.has(s)) headingHits++;
        }
        const headingAlignment = profile.combinedStems.length
            ? Math.min(1, headingHits / Math.max(1, Math.min(3, profile.combinedStems.length)))
            : 0;

        // 5. Relevance Score (0–100)
        let relevanceScore = 0;
        relevanceScore += hasExactAnchor ? 34 : 0;
        relevanceScore += anchorWeightedRatio * 28;
        relevanceScore += bigramRatio * 14;
        relevanceScore += targetRatio * 14;
        relevanceScore += headingAlignment * 10;
        if (profile.queryStems.length > 0) {
            relevanceScore = relevanceScore * 0.85 + queryRatio * 15;
        }
        relevanceScore = Math.round(Math.min(100, relevanceScore));

        // 6. Natural Content Fit & LLM / Query Rankability Score (0–100)
        const signals = [];
        let fitScore = 0;

        // Signal A: Anchor naturalness
        if (profile.isGenericAnchor) {
            signals.push({ id: 'anchor-quality', status: 'warn', label: 'Generic anchor text', detail: `"${profile.anchorText}" is too generic. Descriptive keyword-rich anchors rank better for both SEO and LLMs.` });
            fitScore += 4;
        } else if (hasExactAnchor) {
            signals.push({ id: 'anchor-quality', status: 'pass', label: 'Exact natural anchor match', detail: `Anchor phrase "${profile.anchorText}" already appears verbatim in the paragraph — zero forced edits needed.` });
            fitScore += 28;
        } else if (anchorStemRatio >= 0.5) {
            signals.push({ id: 'anchor-quality', status: 'pass', label: 'Strong partial keyword match', detail: `${anchorStemHits}/${profile.anchorStems.length} anchor concepts naturally appear here. Easy to weave in cleanly.` });
            fitScore += 21;
        } else {
            signals.push({ id: 'anchor-quality', status: 'warn', label: 'Contextual sentence recommended', detail: 'Exact anchor is absent, so the engine proposes a natural contextual bridge sentence.' });
            fitScore += 12;
        }

        // Signal B: Query-intent / Answer-style phrasing (LLM chunk extraction)
        const hasQueryCue = QUERY_INTENT_RE.test(block.heading) || QUERY_INTENT_RE.test(block.text);
        const hasAnswerCue = ANSWER_STYLE_RE.test(block.text);
        if (hasQueryCue && hasAnswerCue) {
            signals.push({ id: 'query-answer', status: 'pass', label: 'Query-based answer phrasing', detail: 'Section/paragraph uses intent cues and clear explanatory verbs that LLMs prefer to cite.' });
            fitScore += 24;
        } else if (hasQueryCue || hasAnswerCue) {
            signals.push({ id: 'query-answer', status: 'pass', label: 'Moderate answer-style phrasing', detail: hasAnswerCue ? 'Contains clear explanatory phrasing suitable for RAG snippets.' : 'Matches query intent; adding a crisp factual verb boosts citation odds.' });
            fitScore += 16;
        } else {
            signals.push({ id: 'query-answer', status: 'warn', label: 'Low query/answer signal', detail: 'Consider framing this paragraph around how/why/when to improve LLM citation visibility.' });
            fitScore += 6;
        }

        // Signal C: Chunk self-containment & ideal length (35–130 words)
        const startsWithWeakPronoun = WEAK_PRONOUN_START_RE.test(block.text);
        if (block.wordCount >= 35 && block.wordCount <= 140 && !startsWithWeakPronoun) {
            signals.push({ id: 'chunk-quality', status: 'pass', label: `Self-contained chunk (${block.wordCount} words)`, detail: 'Ideal standalone paragraph length without vague opening pronouns — great for LLM retrieval.' });
            fitScore += 20;
        } else if (block.wordCount >= 22 && block.wordCount <= 180) {
            signals.push({ id: 'chunk-quality', status: startsWithWeakPronoun ? 'warn' : 'pass', label: startsWithWeakPronoun ? 'Starts with pronoun' : `Acceptable length (${block.wordCount} words)`, detail: startsWithWeakPronoun ? 'Opens with a pronoun (It/This/They), which slightly reduces standalone RAG clarity.' : 'Readable length for contextual link placement.' });
            fitScore += startsWithWeakPronoun ? 10 : 14;
        } else {
            signals.push({ id: 'chunk-quality', status: 'warn', label: `Long/short paragraph (${block.wordCount} words)`, detail: 'Best LLM-extractable paragraphs sit between 35 and 140 words.' });
            fitScore += 7;
        }

        // Signal D: Heading & topic alignment
        if (headingAlignment >= 0.33) {
            signals.push({ id: 'heading-align', status: 'pass', label: 'Heading aligns with target topic', detail: `Section heading "${block.heading}" reinforces the anchor and target page context.` });
            fitScore += 14;
        } else {
            signals.push({ id: 'heading-align', status: 'warn', label: 'Weak heading alignment', detail: `Section heading "${block.heading}" does not directly echo target terms.` });
            fitScore += 5;
        }

        // Signal E: Link density safety & position bonus (middle sweet spot)
        const posRatio = totalBlocks > 1 ? (block.index - 1) / (totalBlocks - 1) : 0.5;
        const inMiddleSweetSpot = posRatio >= 0.18 && posRatio <= 0.85;
        if (block.existingLinks.length === 0 && inMiddleSweetSpot) {
            signals.push({ id: 'density-safety', status: 'pass', label: 'Clean link density & position', detail: `Zero competing links in this paragraph and positioned in the editorial sweet spot (#${block.index} of ${totalBlocks}).` });
            fitScore += 14;
        } else {
            signals.push({ id: 'density-safety', status: block.existingLinks.length === 0 ? 'pass' : 'warn', label: block.existingLinks.length === 0 ? 'No competing links' : '1 existing link present', detail: block.existingLinks.length === 0 ? 'Clean paragraph with zero competing outbound/internal links.' : 'Already has 1 link; keep surrounding anchor distinct.' });
            fitScore += block.existingLinks.length === 0 ? 10 : 6;
        }

        // Signal F: Keyword stuffing check
        if (exactAnchorRegex) {
            const matches = block.text.match(new RegExp(`\\b${escapeRegExp(profile.anchorText)}\\b`, 'gi')) || [];
            if (matches.length > 2) {
                fitScore = Math.max(0, fitScore - 15);
                signals.push({ id: 'stuffing', status: 'fail', label: 'Keyword repetition risk', detail: `Anchor phrase appears ${matches.length} times in one paragraph.` });
            }
        }

        fitScore = Math.round(Math.min(100, fitScore));

        // Combined score (55% semantic relevance, 45% natural & LLM/query fit)
        let totalScore = Math.round(relevanceScore * 0.55 + fitScore * 0.45);
        // Slightly prefer flowing body <p> paragraphs over tables when relevance is close
        if (block.isTable) {
            totalScore = Math.max(0, totalScore - 8);
        }

        const matchedTerms = unique([
            ...profile.combinedStems.filter((s) => paraStemSet.has(s)),
        ]);

        // Avoid exact duplicate of link already inside innerHtml
        const hasExistingLinkOnAnchor = block.existingLinks.some((l) =>
            normalizeText(l.text).includes(profile.anchorLower) && profile.anchorLower.length > 2
        );

        return {
            relevanceScore,
            fitScore,
            totalScore,
            hasExactAnchor,
            hasExistingLinkOnAnchor,
            anchorStemHits,
            anchorStemRatio,
            targetStemHits,
            queryStemHits,
            bigramHits,
            headingAlignment,
            matchedTerms,
            signals,
            sourceTitle: sourceTitle || '',
        };
    }

    /* ---------------- Link Insertion Builder ---------------- */

    function buildPlacement(block, profile, score) {
        const safeHref = escapeHtml(profile.linkTo || '#');
        const safeAnchor = escapeHtml(profile.anchorText);
        const anchorTag = `<a href="${safeHref}">${safeAnchor}</a>`;
        const text = block.text;

        // Mode 1: Exact in-place match (first occurrence, avoiding existing <a> tag if HTML provided)
        if (score.hasExactAnchor && !score.hasExistingLinkOnAnchor && profile.anchorText) {
            const re = new RegExp(`(\\b)(${escapeRegExp(profile.anchorText)})(\\b)`, 'i');
            const m = text.match(re);
            if (m) {
                const matchedOriginal = m[2];
                const updatedHtml = escapeHtml(text.slice(0, m.index))
                    + `<mark class="lb-link-mark"><a href="${safeHref}">${escapeHtml(matchedOriginal)}</a></mark>`
                    + escapeHtml(text.slice(m.index + m[0].length));
                const cleanHtml = escapeHtml(text.slice(0, m.index))
                    + `<a href="${safeHref}">${escapeHtml(matchedOriginal)}</a>`
                    + escapeHtml(text.slice(m.index + m[0].length));
                const markdown = text.slice(0, m.index)
                    + `[${matchedOriginal}](${profile.linkTo})`
                    + text.slice(m.index + m[0].length);
                return {
                    mode: 'EXACT_IN_PLACE',
                    modeLabel: 'In-Place Exact Match',
                    beforeText: text,
                    previewHtml: updatedHtml,
                    outputHtml: `<p>${cleanHtml}</p>`,
                    outputMarkdown: markdown,
                    snippetHtml: `<a href="${safeHref}">${escapeHtml(matchedOriginal)}</a>`,
                    explanation: `Linked existing verbatim phrase "${matchedOriginal}" inside paragraph #${block.index} without rewriting surrounding prose.`,
                };
            }
        }

        // Mode 2: Partial in-place phrase (when 2+ consecutive anchor tokens appear together)
        if (profile.anchorTokens.length >= 2 && !score.hasExactAnchor) {
            for (const bg of profile.anchorBigrams) {
                const re = new RegExp(`\\b(${escapeRegExp(bg)})\\b`, 'i');
                const m = text.match(re);
                if (m) {
                    const matchedOriginal = m[1];
                    const updatedHtml = escapeHtml(text.slice(0, m.index))
                        + `<mark class="lb-link-mark"><a href="${safeHref}">${escapeHtml(matchedOriginal)}</a></mark>`
                        + escapeHtml(text.slice(m.index + m[0].length));
                    const cleanHtml = escapeHtml(text.slice(0, m.index))
                        + `<a href="${safeHref}">${escapeHtml(matchedOriginal)}</a>`
                        + escapeHtml(text.slice(m.index + m[0].length));
                    const markdown = text.slice(0, m.index)
                        + `[${matchedOriginal}](${profile.linkTo})`
                        + text.slice(m.index + m[0].length);
                    return {
                        mode: 'PARTIAL_IN_PLACE',
                        modeLabel: 'In-Place Partial Match',
                        beforeText: text,
                        previewHtml: updatedHtml,
                        outputHtml: `<p>${cleanHtml}</p>`,
                        outputMarkdown: markdown,
                        snippetHtml: `<a href="${safeHref}">${escapeHtml(matchedOriginal)}</a>`,
                        explanation: `Exact anchor "${profile.anchorText}" was absent; linked the natural matching phrase "${matchedOriginal}" instead to preserve editorial flow.`,
                    };
                }
            }
        }

        // Mode 3: Natural contextual bridge sentence appended cleanly
        const bridge = buildContextualSentence(profile, block);
        const separator = /[.!?]["'”’)]*$/.test(text.trim()) ? ' ' : '. ';
        const previewHtml = escapeHtml(text.trim())
            + separator
            + `<mark class="lb-link-mark">${bridge.before}${anchorTag}${bridge.after}</mark>`;
        const cleanHtml = escapeHtml(text.trim())
            + separator
            + `${bridge.before}${anchorTag}${bridge.after}`;
        const markdown = text.trim()
            + separator
            + `${decodeEntities(bridge.before)}[${profile.anchorText}](${profile.linkTo})${decodeEntities(bridge.after)}`;

        return {
            mode: 'CONTEXTUAL_INSERT',
            modeLabel: 'Natural Contextual Suggestion',
            beforeText: text,
            previewHtml,
            outputHtml: `<p>${cleanHtml}</p>`,
            outputMarkdown: markdown,
            snippetHtml: `${bridge.before}${anchorTag}${bridge.after}`,
            explanation: `Added a single query-aligned sentence at the end of paragraph #${block.index} so "${profile.anchorText}" reads naturally and gives LLMs explicit context.`,
        };
    }

    function buildContextualSentence(profile, block) {
        const query = profile.queryText;
        const lowerAnchor = profile.anchorText.toLowerCase();
        const headingCue = (block.heading || '').replace(/[?.!:]+$/, '').trim();

        if (query) {
            return {
                before: `For teams evaluating ${escapeHtml(query)}, exploring `,
                after: ` provides practical guidance and real-world implementation context.`,
            };
        }
        if (/service|company|agenc|partner|team|consultant|expert|specialist|developer/i.test(lowerAnchor)) {
            return {
                before: `Working with a dedicated `,
                after: ` helps streamline execution while reducing avoidable technical debt.`,
            };
        }
        if (/guide|checklist|tutorial|framework|strategy|roadmap|handbook|report/i.test(lowerAnchor)) {
            return {
                before: `To dive deeper into this step, see our `,
                after: ` for structured best practices and examples.`,
            };
        }
        if (headingCue && countWords(headingCue) <= 7 && !INTRO_HEADING_RE.test(headingCue)) {
            return {
                before: `When putting this into practice, `,
                after: ` offers deeper context tailored to ${escapeHtml(headingCue.toLowerCase())}.`,
            };
        }
        return {
            before: `For a practical breakdown of this approach, explore `,
            after: ` to align implementation with measurable outcomes.`,
        };
    }

    /* ---------------- Main Public API ---------------- */

    function analyze(input) {
        if (!input || !String(input.sourceContent || '').trim()) {
            throw new Error('Source page content is required.');
        }
        if (!String(input.anchorText || '').trim()) {
            throw new Error('Anchor text is required.');
        }
        if (!String(input.linkTo || '').trim()) {
            throw new Error('Link to URL is required.');
        }

        const profile = buildTargetProfile(input);
        profile.linkTo = input.linkTo;
        const parsed = parseSourceContent(input.sourceContent, input.isHtml);

        if (!parsed.blocks.length) {
            throw new Error('No readable paragraphs found in the source content.');
        }

        const idf = computeIdf(parsed.blocks);
        const totalBlocks = parsed.blocks.length;

        const paragraphs = parsed.blocks.map((block) => {
            const exclusion = evaluateExclusion(block, totalBlocks, profile);
            const score = scoreParagraph(block, totalBlocks, profile, idf, parsed.title);
            return {
                ...block,
                exclusion,
                score,
                placement: exclusion.excluded ? null : buildPlacement(block, profile, score),
            };
        });

        const eligible = paragraphs
            .filter((p) => !p.exclusion.excluded)
            .sort((a, b) => b.score.totalScore - a.score.totalScore || b.score.relevanceScore - a.score.relevanceScore);

        const excluded = paragraphs.filter((p) => p.exclusion.excluded);
        const bestPick = eligible.length ? eligible[0] : null;

        // Mark best pick & rank
        eligible.forEach((p, idx) => {
            p.rank = idx + 1;
            if (idx === 0) {
                p.exclusion = {
                    ...p.exclusion,
                    label: 'BEST PICK',
                };
            }
        });

        const introSkipped = excluded.filter((p) =>
            p.exclusion.code === 'FIRST_PARA' || p.exclusion.code === 'INTRO_SECTION'
        ).length;

        // Collect all existing links on the page that already point to the target URL
        const targetNorm = normalizeUrlForCompare(profile.linkTo);
        const existingTargetLinks = [];
        for (const p of paragraphs) {
            if (!Array.isArray(p.existingLinks) || !p.existingLinks.length) continue;
            for (const lnk of p.existingLinks) {
                let resolvedHref = String(lnk.href || '').trim();
                try {
                    if (input.linkFrom && resolvedHref && !/^https?:\/\//i.test(resolvedHref)) {
                        resolvedHref = new URL(resolvedHref, input.linkFrom).toString();
                    }
                } catch { /* keep raw href */ }
                if (normalizeUrlForCompare(resolvedHref) === targetNorm || normalizeUrlForCompare(lnk.href) === targetNorm) {
                    existingTargetLinks.push({
                        paragraphIndex: p.index,
                        heading: p.heading,
                        isTable: Boolean(p.isTable),
                        anchorText: String(lnk.text || '').trim() || resolvedHref,
                        href: resolvedHref || lnk.href,
                        snippet: p.text.length > 220 ? p.text.slice(0, 220) + '…' : p.text,
                        fullText: p.text,
                    });
                }
            }
        }

        return {
            meta: {
                linkFrom: String(input.linkFrom || '').trim(),
                linkTo: String(input.linkTo || '').trim(),
                anchorText: profile.anchorText,
                targetQuery: profile.queryText,
                targetTitle: profile.targetTitle,
                sourceTitle: parsed.title || String(input.sourceTitle || '').trim(),
                sourceMeta: parsed.metaDescription,
                totalParagraphs: totalBlocks,
                eligibleCount: eligible.length,
                excludedCount: excluded.length,
                introSkippedCount: introSkipped,
                existingTargetLinkCount: existingTargetLinks.length,
                alreadyLinked: existingTargetLinks.length > 0,
                isGenericAnchor: profile.isGenericAnchor,
                analyzedAt: new Date().toISOString(),
            },
            rules: {
                mostRelevantSelected: Boolean(bestPick),
                avoidedFirstAndIntro: introSkipped > 0 || (bestPick ? bestPick.index > 1 : true),
                naturalAndLlmFitPass: bestPick ? bestPick.score.fitScore >= 60 : false,
            },
            existingTargetLinks,
            bestPick,
            rankedEligible: eligible,
            paragraphs,
        };
    }

    return {
        analyze,
        parseSourceContent,
        buildTargetProfile,
        buildPlacement,
        slugToText,
    };
}));
