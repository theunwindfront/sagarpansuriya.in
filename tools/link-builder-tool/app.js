(function () {
    'use strict';

    const PRESETS = {
        hubspot: {
            label: 'HubSpot Demo (USA)',
            linkFrom: 'https://blog.hubspot.com/sales/sales-process-guide',
            anchorText: 'CRM software',
            linkTo: 'https://www.hubspot.com/products/crm',
            targetQuery: 'best CRM software for growing sales teams',
            targetTitle: 'HubSpot CRM — Free CRM Software for Sales & Marketing',
            targetMeta: 'Track leads, automate follow-ups, manage pipelines, and close deals faster with free CRM software built for growing US and global teams.',
            sourceHtml: `
<article>
  <h1>How to Build a Repeatable Sales Process That Actually Scales</h1>
  <p class="lead">A repeatable sales process gives every rep a clear playbook from first touch to closed deal. In this guide, we break down the core stages high-performing revenue teams use to forecast accurately.</p>

  <h2>Introduction</h2>
  <p>Many startups close their earliest deals through founder-led hustle. As team headcount expands, inconsistent notes, missed follow-ups, and scattered spreadsheets make revenue unpredictable.</p>

  <h2>Defining Qualification Stages and Exit Criteria</h2>
  <p>Clear exit criteria stop deals from stalling silently inside the pipeline. Revenue leaders should define the exact buyer actions required to advance from discovery to proposal so pipeline reviews focus on real risk instead of guesswork.</p>

  <h2>How CRM Software Keeps Every Pipeline Stage Accountable</h2>
  <p>When reps juggle hundreds of active conversations across email and calls, adopting modern CRM software enables teams to centralize contact history, automate follow-up reminders, and measure conversion rates at every stage. Because managers gain real-time visibility into stalled deals, coaching becomes faster and quarterly forecasts stay grounded in real activity.</p>

  <h2>Tracking Velocity and Win-Rate Benchmarks</h2>
  <p>Reviewing average deal cycle length and stage-to-stage drop-off each month helps teams spot bottlenecks early. Small improvements in discovery-to-demo conversion typically compound into meaningful quarterly revenue gains.</p>

  <h2>Conclusion</h2>
  <p>Building a disciplined sales process takes iteration, not perfection. Review your pipeline stages quarterly with frontline reps and update your playbook as buyer expectations evolve.</p>
</article>`.trim(),
        },
        stripe: {
            label: 'Stripe Demo (USA)',
            linkFrom: 'https://stripe.com/resources/more/saas-billing-architecture',
            anchorText: 'subscription billing platform',
            linkTo: 'https://stripe.com/billing',
            targetQuery: 'how to choose a subscription billing platform for SaaS',
            targetTitle: 'Stripe Billing — Subscription Billing Platform for Recurring Revenue',
            targetMeta: 'Launch recurring plans, usage-based pricing, automated invoicing, and smart revenue recovery with a scalable subscription billing platform.',
            sourceHtml: `
<article>
  <h1>Designing Flexible Billing Architecture for Modern SaaS Products</h1>
  <p class="intro">Pricing models rarely stay static after a SaaS product finds traction. Here is a practical overview of how finance and engineering teams design billing systems that adapt without constant rewrites.</p>

  <h2>Overview</h2>
  <p>Early subscriptions often start with a single flat monthly tier. Once enterprise contracts, usage meters, and annual discounts arrive, ad-hoc billing scripts quickly create reconciliation errors.</p>

  <h2>Handling Prorations, Upgrades, and Failed Payments</h2>
  <p>Mid-cycle seat additions, plan downgrades, and expired cards generate edge cases that frustrate both customers and finance teams. Automated dunning retries and clear webhook event logs keep subscription states synchronized across your application database.</p>

  <h2>When Growing SaaS Teams Need a Subscription Billing Platform</h2>
  <p>Rather than maintaining fragile tax calculation and invoicing logic in-house, integrating a dedicated subscription billing platform helps teams launch tiered, seat-based, and usage-metered plans in days. It also supports automated revenue recovery, real-time MRR reporting, and global compliance so engineering stays focused on core product features.</p>

  <h2>Reconciling Revenue Metrics for Finance and Audits</h2>
  <p>Maintaining an immutable ledger of invoices, refunds, and credit notes simplifies monthly close and audit preparation. Accurate separation between booked contracts and recognized revenue gives leadership a clearer picture of net retention.</p>

  <h2>Final Thoughts</h2>
  <p>Flexible billing turns pricing experiments into a growth advantage rather than an engineering bottleneck. Start with clear event webhooks and clean customer identifiers before scaling into complex enterprise plans.</p>
</article>`.trim(),
        },
    };

    const AI_PREF_KEY = 'lb_free_ai_enabled_v2';

    const state = {
        result: null,
        selectedParagraphIndex: null,
        paraFilter: 'all',
        fetchModeLabel: 'Manual / Engine',
        activePreset: null,
        variantIndex: 0,
        batchResults: [],
        activeBatchIdx: 0,
        aiEnabled: localStorage.getItem(AI_PREF_KEY) === '1', // default OFF — engine.min.js only unless turned on
        chromeAi: {
            supported: false,
            apiType: null,
            availability: 'unavailable',
            session: null,
        },
        aiEnhancement: null,
    };

    const $ = (id) => document.getElementById(id);

    const els = {
        form: $('lbForm'),
        linkFromInput: $('linkFromInput'),
        anchorTextInput: $('anchorTextInput'),
        linkToInput: $('linkToInput'),
        targetQueryInput: $('targetQueryInput'),
        targetTitleInput: $('targetTitleInput'),
        analyzeBtn: $('analyzeBtn'),
        resetBtn: $('resetBtn'),
        seoTuningDetails: $('seoTuningDetails'),
        manualPasteDetails: $('manualPasteDetails'),
        manualSourceInput: $('manualSourceInput'),
        manualTargetMetaInput: $('manualTargetMetaInput'),
        errorBanner: $('errorBanner'),
        loadingSection: $('loadingSection'),
        loadingTitle: $('loadingTitle'),
        loadingStep: $('loadingStep'),
        resultsSection: $('resultsSection'),
        batchSwitcher: $('batchSwitcher'),
        existingLinksNotice: $('existingLinksNotice'),
        fetchModeBadge: $('fetchModeBadge'),
        rulesGrid: $('rulesGrid'),
        bestSubtitle: $('bestSubtitle'),
        placementModeBadge: $('placementModeBadge'),
        bestCard: $('bestCard'),
        auditSubtitle: $('auditSubtitle'),
        paraFilterTabs: $('paraFilterTabs'),
        paraCountLabel: $('paraCountLabel'),
        paraList: $('paraList'),
        exportCsvBtn: $('exportCsvBtn'),
        exportJsonBtn: $('exportJsonBtn'),
        chromeAiBar: $('chromeAiBar'),
        chromeAiStatus: $('chromeAiStatus'),
        chromeAiAllowBtn: $('chromeAiAllowBtn'),
        chromeAiDisableBtn: $('chromeAiDisableBtn'),
        chromeAiNote: $('chromeAiNote'),
    };

    function escapeHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function normalizeUrl(raw) {
        let v = String(raw || '').trim();
        if (!v) return '';
        if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
        return new URL(v).toString();
    }

    async function fetchWithTimeout(url, timeoutMs = 10000) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch(url, { signal: ctrl.signal });
            if (!res.ok) return { ok: false, status: res.status, text: '' };
            const text = await res.text();
            return { ok: true, status: res.status, text };
        } catch (err) {
            return { ok: false, status: 0, text: '', error: err.message };
        } finally {
            clearTimeout(timer);
        }
    }

    /**
     * Converts r.jina.ai clean reader Markdown into semantic HTML for LinkBuilderEngine.
     * Preserves H1-H6 headings, paragraphs, and existing [anchor](url) links.
     */
    function jinaMarkdownToHtml(raw) {
        let body = String(raw || '');
        let title = '';

        const titleMatch = body.match(/^Title:\s*(.+)$/m);
        if (titleMatch) title = titleMatch[1].trim();

        const marker = 'Markdown Content:';
        const markerIdx = body.indexOf(marker);
        if (markerIdx !== -1) {
            body = body.slice(markerIdx + marker.length).trim();
        }

        const lines = body.split(/\r?\n/);
        const htmlParts = [];
        if (title) htmlParts.push(`<h1>${escapeHtml(title)}</h1>`);

        let paraBuf = [];
        let tableBuf = [];
        const inlineLabelRe = /^(?:quick\s*summary|short\s*summary|article\s*summary|executive\s*summary|summary|overview|introduction|intro|at\s*a\s*glance|in\s*brief|tl\s*;?\s*dr|key\s*takeaways|key\s*points|highlights|table\s*of\s*contents|toc|conclusion|final\s*thoughts|wrapping\s*up|wrap\s*up|faq|faqs|frequently\s*asked\s*questions)\s*[:\-–—]?$/i;

        function renderInlineMd(s) {
            return escapeHtml(s)
                .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, href) =>
                    `<a href="${href}">${label}</a>`
                )
                .replace(/\*\*([^*]+)\*\*/g, '$1')
                .replace(/__([^_]+)__/g, '$1')
                .replace(/(^|\s)_([^_]+)_(?=\s|$|[.,!?;:])/g, '$1$2')
                .replace(/\*([^*]+)\*/g, '$1')
                .replace(/`([^`]+)`/g, '$1');
        }

        function flushTable() {
            if (!tableBuf.length) return;
            const rows = tableBuf
                .filter((line) => !/^\|?[\s:\-|]+\|?$/.test(line.trim()))
                .map((line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()));
            tableBuf = [];
            if (!rows.length) return;
            const thead = `<thead><tr>${rows[0].map((c) => `<th>${renderInlineMd(c)}</th>`).join('')}</tr></thead>`;
            const tbody = rows.length > 1
                ? `<tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${renderInlineMd(c)}</td>`).join('')}</tr>`).join('')}</tbody>`
                : '';
            htmlParts.push(`<table>${thead}${tbody}</table>`);
        }

        function flushPara() {
            if (!paraBuf.length) return;
            let text = paraBuf.join(' ').replace(/\s+/g, ' ').trim();
            paraBuf = [];
            if (!text) return;
            // Remove standalone markdown images & stray outer emphasis underscores
            text = text.replace(/!\[[^\]]*\]\([^)]+\)/g, '').trim();
            text = text.replace(/^[_*]+\s*/, '').replace(/\s*[_*]+$/, '').trim();
            if (!text) return;
            // Promote inline section labels like "Quick Summary:" / "TL;DR:" to headings so engine skips their content
            if (text.split(/\s+/).length <= 8 && inlineLabelRe.test(text)) {
                htmlParts.push(`<h2>${escapeHtml(text.replace(/[:\-–—]+$/, '').trim())}</h2>`);
                return;
            }
            if (text.length < 20) return;
            htmlParts.push(`<p>${renderInlineMd(text)}</p>`);
        }

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) {
                flushTable();
                flushPara();
                continue;
            }
            // Markdown pipe table row
            if (/^\|.+\|$/.test(line) || (line.includes('|') && line.split('|').length >= 3 && !/^https?:/.test(line))) {
                flushPara();
                tableBuf.push(line);
                continue;
            }
            flushTable();
            // Skip horizontal rules or pure image lines
            if (/^(-{3,}|={3,}|\*{3,})$/.test(line) || /^!\[[^\]]*\]\([^)]+\)$/.test(line)) {
                flushPara();
                continue;
            }
            // Setext headings (=== / ---)
            if (i + 1 < lines.length && /^(={3,}|-{3,})$/.test(lines[i + 1].trim()) && line.length < 140) {
                flushPara();
                const lvl = lines[i + 1].trim().startsWith('=') ? 1 : 2;
                htmlParts.push(`<h${lvl}>${escapeHtml(line)}</h${lvl}>`);
                i++;
                continue;
            }
            // ATX headings (# Heading)
            const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
            if (hMatch) {
                flushPara();
                const lvl = hMatch[1].length;
                const hText = hMatch[2].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '').replace(/^[_]+|[_]+$/g, '').trim();
                htmlParts.push(`<h${lvl}>${escapeHtml(hText)}</h${lvl}>`);
                continue;
            }
            // Skip bulleted nav lists starting with * [link](url)
            if (/^[-*+]\s+\[[^\]]+\]\([^)]+\)\s*$/.test(line)) {
                flushPara();
                continue;
            }
            // Skip numbered/bulleted short menu items
            if (/^[-*+]\s+/.test(line) && line.length < 45) {
                continue;
            }
            paraBuf.push(line.replace(/^>\s?/, ''));
        }
        flushTable();
        flushPara();

        return `<article>${htmlParts.join('\n')}</article>`;
    }

    /**
     * Multi-strategy browser fetcher that works on virtually any public website
     * without requiring a custom backend server.
     */
    async function smartFetch(targetUrl) {
        // 1. Same-origin direct fetch
        try {
            const t = new URL(targetUrl);
            if (t.origin === window.location.origin) {
                const res = await fetchWithTimeout(targetUrl, 6000);
                if (res.ok && res.text) return { ...res, mode: 'Direct', isJina: false };
            }
        } catch { /* ignore */ }

        // 2. r.jina.ai clean article reader (CORS-enabled, works on most WordPress/SaaS sites)
        const jinaUrl = `https://r.jina.ai/${targetUrl}`;
        const jinaRes = await fetchWithTimeout(jinaUrl, 12000);
        const isChallengePage = jinaRes.text && /\b(one moment, please|just a moment\.\.\.|please wait while your request is being verified|checking your browser|enable javascript and cookies to continue)\b/i.test(jinaRes.text.slice(0, 600));
        if (jinaRes.ok && jinaRes.text && jinaRes.text.length > 200 && !isChallengePage) {
            return {
                ok: true,
                status: 200,
                text: jinaMarkdownToHtml(jinaRes.text),
                mode: 'Live Reader',
                isJina: true,
            };
        }

        // 3. Direct cross-origin fetch (works on CORS-open sites)
        const direct = await fetchWithTimeout(targetUrl, 5000);
        if (direct.ok && direct.text && direct.text.length > 150) {
            return { ...direct, mode: 'Direct', isJina: false };
        }

        // 4. Public CORS proxy fallbacks
        const rawProxies = [
            { name: 'Proxy (AllOrigins)', url: `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}` },
            { name: 'Proxy (CorsProxy)', url: `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}` },
        ];
        for (const p of rawProxies) {
            const res = await fetchWithTimeout(p.url, 9000);
            if (res.ok && res.text && res.text.length > 150) {
                return { ...res, mode: p.name, isJina: false };
            }
        }

        // 5. AllOrigins JSON wrapper fallback
        const jsonProxy = await fetchWithTimeout(`https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`, 9000);
        if (jsonProxy.ok && jsonProxy.text) {
            try {
                const parsed = JSON.parse(jsonProxy.text);
                if (parsed.contents && parsed.contents.length > 150) {
                    return { ok: true, status: 200, text: parsed.contents, mode: 'Proxy (JSON)', isJina: false };
                }
            } catch { /* ignore */ }
        }

        return { ok: false, status: 0, text: '', mode: 'Blocked', isJina: false };
    }

    function extractPageMeta(html) {
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        const metaMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
            || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
        const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        return {
            title: strip(h1Match ? h1Match[1] : (titleMatch ? titleMatch[1] : '')),
            meta: strip(metaMatch ? metaMatch[1] : ''),
        };
    }

    function setLoading(isLoading, title, step) {
        els.analyzeBtn.disabled = isLoading;
        els.analyzeBtn.querySelector('.lb-spinner').classList.toggle('hidden', !isLoading);
        els.analyzeBtn.querySelector('.lb-btn-label').textContent = isLoading ? 'Analyzing…' : 'Find Best Link Placement →';
        els.loadingSection.classList.toggle('hidden', !isLoading);
        if (title) els.loadingTitle.textContent = title;
        if (step) els.loadingStep.textContent = step;
    }

    function showError(msg) {
        els.errorBanner.textContent = msg;
        els.errorBanner.classList.remove('hidden');
    }

    function clearError() {
        els.errorBanner.classList.add('hidden');
        els.errorBanner.textContent = '';
    }

    function copyText(text, btn) {
        navigator.clipboard.writeText(text).then(() => {
            const orig = btn.textContent;
            btn.textContent = 'Copied ✓';
            setTimeout(() => { btn.textContent = orig; }, 1400);
        }).catch(() => {
            showError('Could not copy automatically. Please copy from the code box manually.');
        });
    }

    function loadPreset(key) {
        const p = PRESETS[key];
        if (!p) return;
        state.activePreset = key;
        els.linkFromInput.value = p.linkFrom;
        els.anchorTextInput.value = p.anchorText;
        els.linkToInput.value = p.linkTo;
        els.targetQueryInput.value = p.targetQuery;
        els.targetTitleInput.value = p.targetTitle;
        els.manualSourceInput.value = p.sourceHtml;
        els.manualTargetMetaInput.value = p.targetMeta;
        els.seoTuningDetails.open = true;
        clearError();
        document.querySelectorAll('[data-preset]').forEach((b) => {
            b.classList.toggle('active', b.dataset.preset === key);
        });
        runAnalysis({ usePresetLabel: p.label });
    }

    /* ---------------- Free AI Enhancement (Pollinations + Optional Chrome Nano) ---------------- */

    const AI_SYSTEM_PROMPT = 'You are an expert SEO editor and LLM-visibility strategist. Always return valid JSON only, with no markdown fences or extra commentary.';

    function renderAiBar() {
        if (!state.aiEnabled) {
            els.chromeAiStatus.className = 'lb-rule-pill warn';
            els.chromeAiStatus.textContent = 'Off';
            els.chromeAiBar.classList.remove('ready');
            els.chromeAiAllowBtn.classList.remove('hidden');
            els.chromeAiDisableBtn.classList.add('hidden');
            return;
        }
        els.chromeAiStatus.className = 'lb-rule-pill pass';
        els.chromeAiStatus.textContent = 'Active';
        els.chromeAiBar.classList.add('ready');
        els.chromeAiAllowBtn.classList.add('hidden');
        els.chromeAiDisableBtn.classList.remove('hidden');
    }

    function getChromeAiApi() {
        if (typeof globalThis.LanguageModel === 'object' || typeof globalThis.LanguageModel === 'function') {
            return { type: 'standard', api: globalThis.LanguageModel };
        }
        if (window.ai && window.ai.languageModel) {
            return { type: 'legacy', api: window.ai.languageModel };
        }
        return null;
    }

    async function detectChromeAi() {
        const found = getChromeAiApi();
        if (found) {
            state.chromeAi.apiType = found.type;
            try {
                let status = 'unavailable';
                if (found.type === 'standard' && typeof found.api.availability === 'function') {
                    status = await found.api.availability({
                        expectedInputs: [{ type: 'text', languages: ['en'] }],
                        expectedOutputs: [{ type: 'text', languages: ['en'] }],
                    }).catch(() => found.api.availability());
                } else if (found.type === 'legacy' && typeof found.api.capabilities === 'function') {
                    const cap = await found.api.capabilities();
                    status = cap && cap.available === 'readily' ? 'available' : 'unavailable';
                }
                state.chromeAi.availability = status;
                state.chromeAi.supported = status === 'available';
            } catch {
                state.chromeAi.availability = 'unavailable';
            }
        }
        renderAiBar();
    }

    async function callPollinationsAi(promptText, timeoutMs = 20000) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch('https://text.pollinations.ai/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: ctrl.signal,
                body: JSON.stringify({
                    model: 'openai',
                    jsonMode: true,
                    messages: [
                        { role: 'system', content: AI_SYSTEM_PROMPT },
                        { role: 'user', content: promptText },
                    ],
                }),
            });
            if (!res.ok) throw new Error(`Pollinations HTTP ${res.status}`);
            return await res.text();
        } finally {
            clearTimeout(timer);
        }
    }

    async function callChromeNanoIfReady(promptText) {
        const found = getChromeAiApi();
        if (!found || state.chromeAi.availability !== 'available') return null;
        if (!state.chromeAi.session) {
            state.chromeAi.session = found.type === 'standard'
                ? await found.api.create({
                    initialPrompts: [{ role: 'system', content: AI_SYSTEM_PROMPT }],
                    expectedInputs: [{ type: 'text', languages: ['en'] }],
                    expectedOutputs: [{ type: 'text', languages: ['en'] }],
                }).catch(() => found.api.create())
                : await found.api.create({ systemPrompt: AI_SYSTEM_PROMPT });
        }
        return await state.chromeAi.session.prompt(promptText);
    }

    function extractJsonObject(raw) {
        const str = String(raw || '').trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/i, '');
        const start = str.indexOf('{');
        const end = str.lastIndexOf('}');
        if (start === -1 || end === -1 || end <= start) return null;
        try {
            return JSON.parse(str.slice(start, end + 1));
        } catch {
            return null;
        }
    }

    function buildAiPlacementHtml(rewrittenText, anchorText, linkTo) {
        const safeHref = escapeHtml(linkTo || '#');
        const escAnchor = anchorText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(\\b)(${escAnchor})(\\b)`, 'i');
        const m = rewrittenText.match(re);
        if (!m) return null;

        const matched = m[2];
        const before = rewrittenText.slice(0, m.index);
        const after = rewrittenText.slice(m.index + m[0].length);
        return {
            previewHtml: escapeHtml(before) + `<mark class="lb-link-mark"><a href="${safeHref}">${escapeHtml(matched)}</a></mark>` + escapeHtml(after),
            outputHtml: `<p>${escapeHtml(before)}<a href="${safeHref}">${escapeHtml(matched)}</a>${escapeHtml(after)}</p>`,
            outputMarkdown: `${before}[${matched}](${linkTo})${after}`,
            snippetHtml: `<a href="${safeHref}">${escapeHtml(matched)}</a>`,
        };
    }

    async function runFreeAiEnhancement(result) {
        if (!result || !result.rankedEligible || !result.rankedEligible.length) return null;

        const topCandidates = result.rankedEligible.slice(0, 5).map((p) => ({
            paragraphIndex: p.index,
            heading: p.heading,
            deterministicScore: p.score.totalScore,
            text: p.text.slice(0, 750),
        }));

        const prompt = [
            'Choose the single BEST candidate paragraph from the list below to place the target link.',
            'Enforce ALL 3 core rules strictly and verify each one in criteriaCheck:',
            '1. Selects the MOST relevant body paragraph for the target link (highest semantic match to anchor text, target URL, and query).',
            '2. Strictly avoids the first paragraph and any intro, hero, overview, summary, or conclusion/CTA sections.',
            '3. Ensures natural content + keyword fit and query-based LLM rankability (smooth editorial phrasing, zero keyword stuffing, self-contained answer-style context, exact anchor text used once without HTML tags).',
            '',
            'STRICT EDITORIAL RULES:',
            '- NEVER replace, remove, or overwrite any existing company name, brand name, author name, or proper noun in the original paragraph.',
            '- Preserve the original paragraph wording completely; if the anchor text is absent, append a natural contextual sentence rather than replacing existing words or brands.',
            '- You MUST pick a paragraphIndex from the provided candidates (never invent or pick an excluded intro/conclusion paragraph).',
            '- If the anchor text is weak or generic, suggest a stronger descriptive phrase in anchorSuggestion, otherwise empty string.',
            '',
            `Anchor text: "${result.meta.anchorText}"`,
            `Link to URL: "${result.meta.linkTo}"`,
            `Target search query: "${result.meta.targetQuery || result.meta.anchorText}"`,
            `Target page title: "${result.meta.targetTitle || ''}"`,
            '',
            'Eligible Candidates JSON:',
            JSON.stringify(topCandidates),
            '',
            'Respond ONLY with a JSON object matching this exact schema:',
            '{"bestParagraphIndex": number, "criteriaCheck": {"mostRelevantBodyParagraph": boolean, "avoidsFirstAndIntroConclusion": boolean, "naturalFitAndLlmRankable": boolean}, "reason": string, "rewrittenParagraph": string, "anchorSuggestion": string, "llmScore": number}',
        ].join('\n');

        let raw = null;
        let providerName = 'AI';

        if (state.chromeAi.availability === 'available') {
            try {
                raw = await callChromeNanoIfReady(prompt);
                if (raw) providerName = 'AI';
            } catch (err) {
                raw = null;
            }
        }

        if (!raw) {
            providerName = 'AI';
            raw = await callPollinationsAi(prompt);
        }

        const parsed = extractJsonObject(raw);
        if (!parsed) return null;

        const chosenIndex = Number(parsed.bestParagraphIndex);
        const validCandidate = result.rankedEligible.find((p) => p.index === chosenIndex);
        if (!validCandidate) return null;

        // Enforce all 3 core rules defensively on the AI output
        const cc = parsed.criteriaCheck && typeof parsed.criteriaCheck === 'object' ? parsed.criteriaCheck : null;
        if (cc && (cc.mostRelevantBodyParagraph === false || cc.avoidsFirstAndIntroConclusion === false || cc.naturalFitAndLlmRankable === false)) {
            return null;
        }
        if (chosenIndex === 1) return null;

        const rewritten = String(parsed.rewrittenParagraph || '').trim();
        let aiPlacement = null;
        if (rewritten) {
            // Protect original text & company/brand names: reject rewrites that drop original sentences/proper nouns
            const origNorm = validCandidate.text.toLowerCase();
            const rewNorm = rewritten.toLowerCase();
            const origProperNouns = Array.from(new Set(
                (validCandidate.text.match(/\b[A-Z][A-Za-z0-9&-]{2,}\b/g) || [])
                    .filter((w) => !/^(The|This|That|These|Those|When|With|From|For|And|But|Our|Your|Their|Here|There|Because|However|While|After|Before|Using|Every|Many|Most|Some|Such|More|Also|Even|Just|Only|Very|Into|Over|Under|Through|During|Between)$/.test(w))
            ));
            const droppedBrand = origProperNouns.some((name) => !rewNorm.includes(name.toLowerCase()));
            const preservedBase = !droppedBrand && (rewNorm.includes(origNorm.slice(0, Math.min(40, origNorm.length))) || rewritten.length >= validCandidate.text.length * 0.9);
            if (preservedBase) {
                aiPlacement = buildAiPlacementHtml(rewritten, result.meta.anchorText, result.meta.linkTo);
            }
        }

        return {
            provider: providerName,
            bestParagraphIndex: chosenIndex,
            criteriaCheck: {
                mostRelevantBodyParagraph: true,
                avoidsFirstAndIntroConclusion: true,
                naturalFitAndLlmRankable: true,
            },
            reason: String(parsed.reason || '').trim(),
            anchorSuggestion: String(parsed.anchorSuggestion || '').trim(),
            llmScore: Math.max(0, Math.min(100, Math.round(Number(parsed.llmScore) || validCandidate.score.fitScore))),
            placement: aiPlacement,
        };
    }

    function parseMultipleUrls(rawText) {
        const parts = String(rawText || '')
            .split(/[\r\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        const seen = new Set();
        const valid = [];
        for (const p of parts) {
            const norm = normalizeUrl(p);
            if (!seen.has(norm)) {
                seen.add(norm);
                valid.push(norm);
            }
        }
        return valid;
    }

    function shortUrlLabel(u) {
        try {
            const parsed = new URL(u);
            const host = parsed.hostname.replace(/^www\./, '');
            const seg = parsed.pathname.replace(/\/+$/, '').split('/').filter(Boolean).pop() || '';
            return seg ? `${host}/${seg.slice(0, 22)}${seg.length > 22 ? '…' : ''}` : host;
        } catch {
            return String(u).slice(0, 32);
        }
    }

    function activateBatchItem(idx) {
        const item = state.batchResults[idx];
        if (!item) return;
        state.activeBatchIdx = idx;
        state.result = item.result;
        state.selectedParagraphIndex = item.selectedParagraphIndex;
        state.variantIndex = item.variantIndex || 0;
        state.fetchModeLabel = item.fetchModeLabel;
        state.aiEnhancement = item.aiEnhancement;
        if (item.error) {
            showError(item.error);
        } else {
            clearError();
        }
        renderBatchSwitcher();
        const rulesSec = els.rulesGrid ? els.rulesGrid.closest('section') : null;
        const bestSec = $('bestPickSection');
        if (item.result) {
            els.fetchModeBadge.textContent = item.fetchModeLabel;
            if (rulesSec) rulesSec.classList.remove('hidden');
            if (bestSec) bestSec.classList.remove('hidden');
            renderRuleChecks(item.result);
            renderExistingLinksNotice(item.result);
            renderSelectedPlacement();
            renderParagraphList();
        } else {
            if (rulesSec) rulesSec.classList.add('hidden');
            if (bestSec) bestSec.classList.add('hidden');
            renderExistingLinksNotice(null);
        }
        els.resultsSection.classList.remove('hidden');
    }

    function renderBatchSwitcher() {
        if (!els.batchSwitcher) return;
        const list = state.batchResults || [];
        if (list.length <= 1) {
            els.batchSwitcher.classList.add('hidden');
            els.batchSwitcher.innerHTML = '';
            return;
        }
        els.batchSwitcher.classList.remove('hidden');
        els.batchSwitcher.innerHTML = `<span class="lb-muted-sm" style="margin-right:0.25rem;">Sources (${list.length}):</span>`
            + list.map((item, i) => {
                const isActive = i === state.activeBatchIdx;
                const badge = item.error ? ' ⚠' : ' ✓';
                return `<button type="button" class="lb-chip${isActive ? ' active' : ''}" data-batch-idx="${i}">#${i + 1} ${escapeHtml(shortUrlLabel(item.url))}${badge}</button>`;
            }).join('');
        els.batchSwitcher.querySelectorAll('[data-batch-idx]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const cur = state.batchResults[state.activeBatchIdx];
                if (cur) {
                    cur.selectedParagraphIndex = state.selectedParagraphIndex;
                    cur.variantIndex = state.variantIndex;
                }
                activateBatchItem(Number(btn.dataset.batchIdx));
            });
        });
    }

    async function runAnalysis(options) {
        clearError();
        let linkFromList = [];
        let linkTo = '';
        try {
            linkFromList = parseMultipleUrls(els.linkFromInput.value);
            linkTo = normalizeUrl(els.linkToInput.value);
            if (!linkFromList.length) throw new Error('empty');
        } catch {
            showError('Please enter valid URLs for both "Link from" (one per line) and "Link to".');
            return;
        }

        const anchorText = els.anchorTextInput.value.trim();
        if (!anchorText) {
            showError('Please enter an anchor text phrase.');
            return;
        }

        const manualSource = els.manualSourceInput.value.trim();
        let targetTitle = els.targetTitleInput.value.trim();
        let targetMeta = els.manualTargetMetaInput.value.trim();
        const presetLabel = options && options.usePresetLabel ? options.usePresetLabel : null;

        els.resultsSection.classList.add('hidden');
        state.batchResults = [];
        state.activeBatchIdx = 0;

        try {
            if (!targetTitle && !targetMeta && !presetLabel) {
                setLoading(true, 'Checking target page context…', `Extracting title & description from ${linkTo}…`);
                const tgtRes = await smartFetch(linkTo);
                if (tgtRes.ok && tgtRes.text) {
                    const meta = extractPageMeta(tgtRes.text);
                    targetTitle = targetTitle || meta.title;
                    targetMeta = targetMeta || meta.meta;
                }
            }

            const total = linkFromList.length;
            for (let i = 0; i < total; i++) {
                const linkFrom = linkFromList[i];
                const stepPrefix = total > 1 ? `(${i + 1}/${total}) ` : '';
                let sourceContent = (i === 0 && manualSource) ? manualSource : '';
                let fetchModeLabel = presetLabel ? presetLabel : 'Pasted Content';

                if (!sourceContent) {
                    setLoading(true, `${stepPrefix}Fetching source page…`, `Reading ${linkFrom} automatically…`);
                    const srcRes = await smartFetch(linkFrom);
                    if (!srcRes.ok || !srcRes.text) {
                        state.batchResults.push({
                            url: linkFrom,
                            result: null,
                            selectedParagraphIndex: null,
                            variantIndex: 0,
                            fetchModeLabel: 'Blocked',
                            aiEnhancement: null,
                            error: `Automatic fetch was blocked (anti-bot verification / firewall) for ${linkFrom}. Paste its article HTML or text manually in the optional box above.`,
                        });
                        continue;
                    }
                    sourceContent = srcRes.text;
                    fetchModeLabel = `Live Fetch (${srcRes.mode})`;
                }

                setLoading(true, `${stepPrefix}Analyzing placement…`, `Evaluating ${linkFrom} against all 3 core rules…`);

                let result;
                try {
                    result = window.LinkBuilderEngine.analyze({
                        linkFrom,
                        linkTo,
                        anchorText,
                        targetQuery: els.targetQueryInput.value.trim(),
                        targetTitle,
                        targetMeta,
                        sourceContent,
                    });
                } catch (err) {
                    state.batchResults.push({
                        url: linkFrom,
                        result: null,
                        selectedParagraphIndex: null,
                        variantIndex: 0,
                        fetchModeLabel,
                        aiEnhancement: null,
                        error: `${linkFrom}: ${err.message || 'Analysis failed.'}`,
                    });
                    continue;
                }

                let aiEnhancement = null;
                if (state.aiEnabled && result.bestPick) {
                    try {
                        setLoading(true, `${stepPrefix}Enhancing with AI…`, 'Ranking eligible paragraphs & refining natural anchor flow…');
                        const aiOut = await runFreeAiEnhancement(result);
                        if (aiOut) {
                            aiEnhancement = aiOut;
                            fetchModeLabel = `${fetchModeLabel} + AI`;
                            const picked = result.paragraphs.find((p) => p.index === aiOut.bestParagraphIndex);
                            if (picked) {
                                result.bestPick = picked;
                                if (aiOut.placement) {
                                    picked.placement = {
                                        ...picked.placement,
                                        mode: 'FREE_AI',
                                        modeLabel: 'AI Placement',
                                        ...aiOut.placement,
                                        explanation: aiOut.reason || picked.placement.explanation,
                                    };
                                } else if (aiOut.reason) {
                                    picked.placement.explanation = aiOut.reason;
                                }
                                if (aiOut.llmScore) {
                                    picked.score.fitScore = Math.round((picked.score.fitScore + aiOut.llmScore) / 2);
                                    picked.score.totalScore = Math.round(picked.score.relevanceScore * 0.55 + picked.score.fitScore * 0.45);
                                }
                            }
                        }
                    } catch (aiErr) {
                        console.warn('AI enhancement skipped:', aiErr);
                    }
                }

                state.batchResults.push({
                    url: linkFrom,
                    result,
                    selectedParagraphIndex: result.bestPick ? result.bestPick.index : null,
                    variantIndex: 0,
                    fetchModeLabel,
                    aiEnhancement,
                    error: null,
                });
            }

            const firstOk = state.batchResults.findIndex((b) => Boolean(b.result));
            if (firstOk === -1) {
                const firstErr = state.batchResults[0] ? state.batchResults[0].error : 'No source pages could be analyzed.';
                if (linkFromList.length === 1) els.manualPasteDetails.open = true;
                showError(firstErr);
                return;
            }

            activateBatchItem(firstOk);
            els.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (err) {
            showError(err.message || 'Analysis failed.');
        } finally {
            setLoading(false);
        }
    }

    function renderExistingLinksNotice(r) {
        if (!els.existingLinksNotice) return;
        const list = (r && Array.isArray(r.existingTargetLinks)) ? r.existingTargetLinks : [];
        if (!list.length) {
            els.existingLinksNotice.classList.add('hidden');
            els.existingLinksNotice.innerHTML = '';
            return;
        }
        els.existingLinksNotice.classList.remove('hidden');
        els.existingLinksNotice.innerHTML = `
            <div class="lb-existing-head">
                <strong>⚠ Already Linked on This Page (${list.length} existing ${list.length === 1 ? 'link' : 'links'} found)</strong>
                <span class="lb-rule-pill warn">Review before adding another</span>
            </div>
            <div class="lb-existing-list">
                ${list.map((item) => `
                    <div class="lb-existing-item">
                        <div class="lb-existing-item-meta">
                            <span>${item.isTable ? 'Table' : 'P'}${item.paragraphIndex}</span>
                            <span>·</span>
                            <span>§ ${escapeHtml(item.heading)}</span>
                            <span>·</span>
                            <span>Anchor: <span class="lb-existing-anchor">"${escapeHtml(item.anchorText)}"</span></span>
                        </div>
                        <div>${escapeHtml(item.snippet)}</div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function renderResults() {
        const r = state.result;
        if (!r) return;

        els.fetchModeBadge.textContent = state.fetchModeLabel;
        renderRuleChecks(r);
        renderExistingLinksNotice(r);
        renderSelectedPlacement();
        renderParagraphList();

        els.resultsSection.classList.remove('hidden');
        els.resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function renderRuleChecks(r) {
        const best = r.bestPick;
        const rule1Pass = r.rules.mostRelevantSelected;
        const rule2Pass = r.rules.avoidedFirstAndIntro;
        const rule3Pass = r.rules.naturalAndLlmFitPass;

        const cards = [
            {
                title: 'Rule 1 · Relevance',
                status: rule1Pass ? 'pass' : 'fail',
                pill: rule1Pass ? 'PASS' : 'NO MATCH',
                val: best ? `Para #${best.index} · ${best.score.relevanceScore}/100` : 'No eligible para',
                desc: best
                    ? `Highest semantic score among ${r.meta.eligibleCount} eligible body paragraphs under "${best.heading}".`
                    : 'Every paragraph was excluded or too short to place a link safely.',
            },
            {
                title: 'Rule 2 · No First / Intro',
                status: rule2Pass ? 'pass' : 'warn',
                pill: rule2Pass ? 'PASS' : 'CHECK',
                val: `${r.meta.introSkippedCount} intro para${r.meta.introSkippedCount === 1 ? '' : 's'} skipped`,
                desc: `Strictly avoided first paragraph & intro/overview sections (${r.meta.excludedCount} total excluded of ${r.meta.totalParagraphs}).`,
            },
            {
                title: 'Rule 3 · Natural & LLM Fit',
                status: rule3Pass ? 'pass' : (best ? 'warn' : 'fail'),
                pill: rule3Pass ? 'PASS' : (best ? 'IMPROVE' : 'FAIL'),
                val: best ? `${best.score.fitScore}/100 fit score` : '—',
                desc: best
                    ? (best.score.hasExactAnchor
                        ? 'Exact anchor fits naturally with query-based context for LLMs.'
                        : 'No verbatim anchor found; engine drafted a natural query-aligned sentence.')
                    : 'Add richer body paragraphs to satisfy LLM chunk quality checks.',
            },
        ];

        els.rulesGrid.innerHTML = cards.map((c) => `
            <div class="lb-rule-card ${c.status}">
                <div class="lb-rule-top">
                    <span class="lb-rule-title">${escapeHtml(c.title)}</span>
                    <span class="lb-rule-pill ${c.status}">${escapeHtml(c.pill)}</span>
                </div>
                <div class="lb-rule-val">${escapeHtml(c.val)}</div>
                <div class="lb-rule-desc">${escapeHtml(c.desc)}</div>
            </div>
        `).join('');
    }

    function buildContextualVariant(target, meta, idx) {
        const safeHref = escapeHtml(meta.linkTo || '#');
        const safeAnchor = escapeHtml(meta.anchorText);
        const anchorTag = `<a href="${safeHref}">${safeAnchor}</a>`;
        const headingCue = String(target.heading || '').replace(/^\d+[.)]\s*/, '').replace(/[?.!:]+$/, '').trim().toLowerCase();
        const topic = headingCue && headingCue.split(/\s+/).length <= 7 ? headingCue : 'this topic';
        const query = meta.targetQuery ? escapeHtml(meta.targetQuery) : '';

        const templates = [
            {
                before: `When putting this into practice, `,
                after: ` offers deeper context tailored to ${escapeHtml(topic)}.`,
            },
            {
                before: query ? `For teams exploring ${query}, ` : `To explore this step in more detail, `,
                after: ` provides practical guidance and actionable examples.`,
            },
            {
                before: `Many product teams also reference `,
                after: ` when planning their approach to ${escapeHtml(topic)}.`,
            },
            {
                before: `If you want a clearer breakdown of ${escapeHtml(topic)}, see `,
                after: ` for key best practices and recommendations.`,
            },
            {
                before: `For a structured comparison and real-world insights, check `,
                after: ` as you refine this workflow.`,
            },
            {
                before: `Pairing these steps with insights from `,
                after: ` helps keep implementation aligned with long-term goals.`,
            },
        ];

        const chosen = templates[idx % templates.length];
        const origText = target.text.trim();
        const sep = /[.!?]["'”’)]*$/.test(origText) ? ' ' : '. ';
        const plainBefore = chosen.before.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
        const plainAfter = chosen.after.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

        return {
            mode: 'CONTEXTUAL_INSERT',
            modeLabel: `Natural Contextual Suggestion (${(idx % templates.length) + 1}/${templates.length})`,
            beforeText: origText,
            previewHtml: escapeHtml(origText) + sep + `<mark class="lb-link-mark">${chosen.before}${anchorTag}${chosen.after}</mark>`,
            outputHtml: `<p>${escapeHtml(origText)}${sep}${chosen.before}${anchorTag}${chosen.after}</p>`,
            outputMarkdown: `${origText}${sep}${plainBefore}[${meta.anchorText}](${meta.linkTo})${plainAfter}`,
            snippetHtml: `${chosen.before}${anchorTag}${chosen.after}`,
            explanation: `Generated natural phrasing option ${(idx % templates.length) + 1} of ${templates.length} at the end of paragraph #${target.index} without changing your original text.`,
        };
    }

    function renderSelectedPlacement() {
        const r = state.result;
        if (!r) return;

        const target = r.paragraphs.find((p) => p.index === state.selectedParagraphIndex && !p.exclusion.excluded)
            || r.bestPick;

        if (!target) {
            els.placementModeBadge.textContent = 'NO ELIGIBLE SPOT';
            els.placementModeBadge.className = 'badge warn';
            els.bestCard.innerHTML = `<p class="lb-why-line" style="margin:0;">All ${r.meta.totalParagraphs} paragraphs were excluded (first paragraph, intro section, conclusion/CTA, or too short). Try another article or add a body paragraph.</p>`;
            return;
        }

        const top3 = r.rankedEligible.slice(0, 3);
        // Ensure AI-selected bestPick is always included first if it was outside default top 3
        if (r.bestPick && !top3.some((p) => p.index === r.bestPick.index)) {
            top3.unshift(r.bestPick);
            top3.length = Math.min(3, top3.length);
        }
        const curTopIdx = Math.max(0, top3.findIndex((p) => p.index === target.index));
        const nextTopIdx = (curTopIdx + 1) % top3.length;

        const isTopPick = r.bestPick && target.index === r.bestPick.index;
        const pl = target.placement;
        els.placementModeBadge.textContent = `BEST ${curTopIdx + 1}/${top3.length} · ${pl.modeLabel}`;
        els.placementModeBadge.className = 'badge high';
        els.bestSubtitle.textContent = `Showing top ${top3.length} best paragraph${top3.length === 1 ? '' : 's'} (skipping ${r.meta.introSkippedCount} intro/first paragraph${r.meta.introSkippedCount === 1 ? '' : 's'}).`;

        const top3TabsHtml = top3.length > 1
            ? `<div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.9rem;">`
                + top3.map((p, i) => `<button type="button" class="lb-chip${p.index === target.index ? ' active' : ''}" data-top3-idx="${p.index}">Best #${i + 1} · P${p.index} (${p.score.totalScore})</button>`).join('')
                + `</div>`
            : '';

        const signalsHtml = target.score.signals.map((s) => `
            <div class="lb-signal-item">
                <span class="lb-signal-dot ${s.status}" aria-hidden="true"></span>
                <div>
                    <strong>${escapeHtml(s.label)}</strong>
                    <span>${escapeHtml(s.detail)}</span>
                </div>
            </div>
        `).join('');

        const termsLine = target.score.matchedTerms.length
            ? `Matched concepts: <code>${target.score.matchedTerms.slice(0, 8).map(escapeHtml).join(', ')}</code>`
            : 'Matched via contextual topic & query alignment.';

        const aiSuggestionHtml = (isTopPick && state.aiEnhancement && state.aiEnhancement.anchorSuggestion && state.aiEnhancement.anchorSuggestion.toLowerCase() !== r.meta.anchorText.toLowerCase())
            ? `<div class="lb-ai-suggestion"><strong>AI Anchor Idea:</strong> Consider testing <code>${escapeHtml(state.aiEnhancement.anchorSuggestion)}</code> for stronger query relevance.</div>`
            : '';

        const isTableBlock = Boolean(target.isTable && Array.isArray(target.tableRows) && target.tableRows.length);
        function renderTablePreviewHtml(rows, withCaptionHtml) {
            const thead = `<thead><tr>${rows[0].map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>`;
            const tbody = rows.length > 1
                ? `<tbody>${rows.slice(1).map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody>`
                : '';
            const caption = withCaptionHtml ? `<p class="lb-preview-text" style="margin-top:0.65rem;">${withCaptionHtml}</p>` : '';
            return `<div class="lb-table-scroll"><table class="lb-table-preview">${thead}${tbody}</table></div>${caption}`;
        }
        const tableCaptionHtml = isTableBlock
            ? `<mark class="lb-link-mark">When putting this into practice, <a href="${escapeHtml(r.meta.linkTo)}">${escapeHtml(r.meta.anchorText)}</a> provides deeper guidance tailored to this comparison.</mark>`
            : '';
        const beforeContentHtml = isTableBlock
            ? renderTablePreviewHtml(target.tableRows, '')
            : `<p class="lb-preview-text">${escapeHtml(pl.beforeText)}</p>`;
        const afterContentHtml = isTableBlock
            ? renderTablePreviewHtml(target.tableRows, tableCaptionHtml)
            : `<p class="lb-preview-text">${pl.previewHtml}</p>`;
        const tableNoteHtml = isTableBlock
            ? `<div class="lb-table-note"><strong>Note (Table View):</strong> This match comes from a <strong>table</strong> on the source page. Keep the table structure intact and place the link inside the most relevant row/cell or as a short caption note right below the table.</div>`
            : '';

        els.bestCard.innerHTML = `
            ${top3TabsHtml}
            <div class="lb-best-head">
                <div>
                    <div class="lb-best-kicker">
                        <span class="badge ${isTopPick ? 'high' : 'accent'}">${isTableBlock ? 'Table' : 'Paragraph'} #${target.index} of ${r.meta.totalParagraphs}</span>
                        <span class="badge">${escapeHtml(pl.modeLabel)}</span>
                        ${isTableBlock ? '<span class="badge warn">TABLE VIEW</span>' : ''}
                        ${isTopPick && state.aiEnhancement ? '<span class="lb-ai-badge-inline">✦ AI Enhanced</span>' : ''}
                    </div>
                    <h3 class="lb-best-heading">${escapeHtml(target.heading)}</h3>
                </div>
                <div class="lb-score-cluster">
                    <div class="lb-score-box primary">
                        <div class="num">${target.score.totalScore}</div>
                        <div class="lbl">Total</div>
                    </div>
                    <div class="lb-score-box">
                        <div class="num">${target.score.relevanceScore}</div>
                        <div class="lbl">Relevance</div>
                    </div>
                    <div class="lb-score-box">
                        <div class="num">${target.score.fitScore}</div>
                        <div class="lbl">LLM Fit</div>
                    </div>
                </div>
            </div>

            ${tableNoteHtml}

            <div class="lb-compare-grid">
                <div class="lb-preview-box">
                    <div class="lb-preview-label"><span>Before (Original${isTableBlock ? ' Table' : ''})</span><span>${isTableBlock ? `${target.tableRows.length} rows` : `${target.wordCount} words`}</span></div>
                    ${beforeContentHtml}
                </div>
                <div class="lb-preview-box after">
                    <div class="lb-preview-label"><span>After (Recommended Placement)</span><span>${escapeHtml(r.meta.anchorText)}</span></div>
                    ${afterContentHtml}
                </div>
            </div>

            <p class="lb-why-line"><strong>Why this spot:</strong> ${escapeHtml(pl.explanation)} ${termsLine}</p>
            ${aiSuggestionHtml}

            <div class="lb-action-row">
                <button type="button" class="btn primary" id="copyHtmlParaBtn">Copy Updated HTML &lt;p&gt;</button>
                <button type="button" class="lb-chip" id="copyMdBtn">Copy Markdown</button>
                <button type="button" class="lb-chip" id="copySnippetBtn">Copy Anchor Snippet</button>
                <button type="button" class="lb-chip" id="regenerateBtn">↻ Regenerate</button>
                ${top3.length > 1 ? `<button type="button" class="lb-chip" id="nextParaBtn">Next Best (${nextTopIdx + 1}/${top3.length}) →</button>` : ''}
            </div>

            <pre class="lb-code-block" id="outputCodePreview">${escapeHtml(pl.outputHtml)}</pre>

            <div class="lb-signals-grid">${signalsHtml}</div>
        `;

        els.bestCard.querySelectorAll('[data-top3-idx]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.selectedParagraphIndex = Number(btn.dataset.top3Idx);
                state.variantIndex = 0;
                renderSelectedPlacement();
                renderParagraphList();
            });
        });

        $('copyHtmlParaBtn').addEventListener('click', (e) => copyText(pl.outputHtml, e.currentTarget));
        $('copyMdBtn').addEventListener('click', (e) => copyText(pl.outputMarkdown, e.currentTarget));
        $('copySnippetBtn').addEventListener('click', (e) => copyText(pl.snippetHtml, e.currentTarget));
        $('regenerateBtn').addEventListener('click', () => {
            state.variantIndex += 1;
            target.placement = buildContextualVariant(target, r.meta, state.variantIndex);
            renderSelectedPlacement();
        });
        const nextParaBtn = $('nextParaBtn');
        if (nextParaBtn) {
            nextParaBtn.addEventListener('click', () => {
                state.selectedParagraphIndex = top3[nextTopIdx].index;
                state.variantIndex = 0;
                renderSelectedPlacement();
                renderParagraphList();
            });
        }
    }

    function renderParagraphList() {
        if (!els.paraList) return;
        const r = state.result;
        if (!r) return;

        let list = r.paragraphs.slice();
        if (state.paraFilter === 'eligible') list = list.filter((p) => !p.exclusion.excluded);
        if (state.paraFilter === 'excluded') list = list.filter((p) => p.exclusion.excluded);

        els.paraCountLabel.textContent = `${list.length} of ${r.paragraphs.length} paragraphs`;
        els.auditSubtitle.textContent = `${r.meta.eligibleCount} eligible candidate${r.meta.eligibleCount === 1 ? '' : 's'} · ${r.meta.introSkippedCount} intro/first paragraph${r.meta.introSkippedCount === 1 ? '' : 's'} skipped · ${r.meta.excludedCount} total excluded.`;

        if (!list.length) {
            els.paraList.innerHTML = '<div class="lb-para-card"><p class="lb-para-body">No paragraphs match this filter.</p></div>';
            return;
        }

        els.paraList.innerHTML = list.map((p) => {
            const isBest = r.bestPick && p.index === r.bestPick.index;
            const isSelected = state.selectedParagraphIndex === p.index && !p.exclusion.excluded;
            const cls = [
                'lb-para-card',
                isBest ? 'best' : '',
                isSelected ? 'selected' : '',
                p.exclusion.excluded ? 'excluded' : '',
            ].filter(Boolean).join(' ');

            const statusPillClass = isBest ? 'pass' : (p.exclusion.excluded ? 'warn' : 'pass');
            const previewSnippet = p.text.length > 260 ? p.text.slice(0, 260) + '…' : p.text;

            return `
                <article class="${cls}" data-para-index="${p.index}">
                    <div class="lb-para-head">
                        <div class="lb-para-meta">
                            <span class="lb-para-idx">P${p.index}</span>
                            <span class="lb-rule-pill ${statusPillClass}">${escapeHtml(p.exclusion.label)}</span>
                            <span class="lb-para-sec">§ ${escapeHtml(p.heading)}</span>
                        </div>
                        <div class="lb-para-scores">
                            <span>Rel <strong>${p.score.relevanceScore}</strong></span>
                            <span>Fit <strong>${p.score.fitScore}</strong></span>
                            <span>Total <strong>${p.score.totalScore}</strong></span>
                            <span class="lb-bar" aria-hidden="true"><i style="width:${p.score.totalScore}%"></i></span>
                        </div>
                    </div>
                    <p class="lb-para-body">${escapeHtml(previewSnippet)}</p>
                    <div class="lb-para-foot">
                        <span>${p.exclusion.excluded
                            ? escapeHtml(p.exclusion.reason)
                            : `${p.wordCount} words · ${p.score.hasExactAnchor ? 'Exact anchor match' : (p.placement.mode === 'PARTIAL_IN_PLACE' ? 'Partial phrase match' : 'Contextual bridge option')}`
                        }</span>
                        ${p.exclusion.excluded
                            ? ''
                            : `<button type="button" class="lb-chip" data-select-para="${p.index}">${isSelected ? 'Previewing' : 'Preview Here'}</button>`
                        }
                    </div>
                </article>
            `;
        }).join('');

        els.paraList.querySelectorAll('[data-select-para]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.selectedParagraphIndex = Number(btn.dataset.selectPara);
                renderSelectedPlacement();
                renderParagraphList();
                $('bestPickSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });
    }

    function exportCsv() {
        const r = state.result;
        if (!r) return;
        const header = ['Paragraph', 'Status', 'Section', 'Words', 'Relevance', 'LLM Fit', 'Total Score', 'Placement Mode', 'Reason / Note'];
        const rows = r.paragraphs.map((p) => [
            `P${p.index}`,
            p.exclusion.label,
            p.heading,
            p.wordCount,
            p.score.relevanceScore,
            p.score.fitScore,
            p.score.totalScore,
            p.placement ? p.placement.modeLabel : 'Excluded',
            p.exclusion.excluded ? p.exclusion.reason : p.placement.explanation,
        ]);
        const csv = [header, ...rows]
            .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
            .join('\n');
        downloadFile(csv, 'link-builder-audit.csv', 'text/csv;charset=utf-8');
    }

    function exportJson() {
        const r = state.result;
        if (!r) return;
        downloadFile(JSON.stringify(r, null, 2), 'link-builder-audit.json', 'application/json');
    }

    function downloadFile(content, filename, type) {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    /* ---------------- Event Bindings ---------------- */

    els.form.addEventListener('submit', (e) => {
        e.preventDefault();
        runAnalysis();
    });

    els.resetBtn.addEventListener('click', () => {
        els.form.reset();
        els.manualSourceInput.value = '';
        els.manualTargetMetaInput.value = '';
        els.seoTuningDetails.open = false;
        els.manualPasteDetails.open = false;
        els.resultsSection.classList.add('hidden');
        clearError();
        state.result = null;
        state.selectedParagraphIndex = null;
        state.activePreset = null;
        document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active'));
    });

    document.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
    });

    if (els.paraFilterTabs) {
        els.paraFilterTabs.querySelectorAll('[data-filter]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.paraFilter = btn.dataset.filter;
                els.paraFilterTabs.querySelectorAll('[data-filter]').forEach((b) => {
                    b.classList.toggle('active', b === btn);
                });
                renderParagraphList();
            });
        });
    }

    if (els.exportCsvBtn) els.exportCsvBtn.addEventListener('click', exportCsv);
    if (els.exportJsonBtn) els.exportJsonBtn.addEventListener('click', exportJson);

    els.chromeAiAllowBtn.addEventListener('click', () => {
        state.aiEnabled = true;
        localStorage.setItem(AI_PREF_KEY, '1');
        renderAiBar();
    });

    els.chromeAiDisableBtn.addEventListener('click', () => {
        state.aiEnabled = false;
        localStorage.setItem(AI_PREF_KEY, '0');
        renderAiBar();
    });

    const chromeAiInfoBtn = $('chromeAiInfoBtn');
    if (chromeAiInfoBtn) {
        chromeAiInfoBtn.addEventListener('click', () => {
            const isHidden = els.chromeAiNote.classList.toggle('hidden');
            chromeAiInfoBtn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
            chromeAiInfoBtn.textContent = isHidden ? '▸ Info' : '▾ Info';
        });
    }

    // Extension screenshot lightbox popup
    const shotLightbox = $('shotLightbox');
    const shotLightboxImg = $('shotLightboxImg');
    const shotLightboxTitle = $('shotLightboxTitle');
    const shotLightboxClose = $('shotLightboxClose');

    function closeLightbox() {
        if (!shotLightbox) return;
        shotLightbox.classList.add('hidden');
        shotLightboxImg.src = '';
    }

    document.querySelectorAll('[data-shot-src]').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (!shotLightbox) return;
            shotLightboxImg.src = btn.dataset.shotSrc;
            shotLightboxTitle.textContent = btn.dataset.shotTitle || 'Preview';
            shotLightbox.classList.remove('hidden');
        });
    });

    if (shotLightboxClose) shotLightboxClose.addEventListener('click', closeLightbox);
    if (shotLightbox) {
        shotLightbox.addEventListener('click', (e) => {
            if (e.target === shotLightbox) closeLightbox();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeLightbox();
    });

    const copyChromeExtUrlBtn = $('copyChromeExtUrlBtn');
    if (copyChromeExtUrlBtn) {
        copyChromeExtUrlBtn.addEventListener('click', (e) => {
            copyText('chrome://extensions/', e.currentTarget);
        });
    }

    // Detect Chrome built-in AI (Gemini Nano) on page load
    detectChromeAi();

    // Preload URL query params if linked directly
    const params = new URLSearchParams(window.location.search);
    if (params.get('from')) els.linkFromInput.value = params.get('from');
    if (params.get('anchor')) els.anchorTextInput.value = params.get('anchor');
    if (params.get('to')) els.linkToInput.value = params.get('to');
})();
