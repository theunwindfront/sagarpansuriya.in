(function () {
    'use strict';

    const AI_SYSTEM_PROMPT = 'You are an expert SEO editor and LLM-visibility strategist. Always return valid JSON only, with no markdown fences or extra commentary.';

    const state = {
        tabId: null,
        pageUrl: '',
        result: null,
        top3: [],
        activeIdx: 0,
        variantIndex: 0,
        previewActive: false,
        aiEnabled: false,
    };

    const $ = (id) => document.getElementById(id);
    const els = {
        pagePill: $('pagePill'),
        aiBar: $('aiBar'),
        aiStatus: $('aiStatus'),
        aiInfoBtn: $('aiInfoBtn'),
        aiOnBtn: $('aiOnBtn'),
        aiOffBtn: $('aiOffBtn'),
        aiInfo: $('aiInfo'),
        scanForm: $('scanForm'),
        anchorInput: $('anchorInput'),
        linkToInput: $('linkToInput'),
        queryInput: $('queryInput'),
        scanBtn: $('scanBtn'),
        clearBtn: $('clearBtn'),
        errBox: $('errBox'),
        resultWrap: $('resultWrap'),
        rulesRow: $('rulesRow'),
        existingBox: $('existingBox'),
        top3Row: $('top3Row'),
        resultCard: $('resultCard'),
    };

    function escapeHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function showError(msg) {
        els.errBox.textContent = msg;
        els.errBox.classList.remove('hidden');
    }

    function clearError() {
        els.errBox.classList.add('hidden');
        els.errBox.textContent = '';
    }

    function renderAiBar() {
        els.aiBar.classList.toggle('ready', state.aiEnabled);
        els.aiStatus.className = `pill ${state.aiEnabled ? 'pass' : 'warn'}`;
        els.aiStatus.textContent = state.aiEnabled ? 'Active' : 'Off';
        els.aiOnBtn.classList.toggle('hidden', state.aiEnabled);
        els.aiOffBtn.classList.toggle('hidden', !state.aiEnabled);
    }

    async function sendToTab(tabId, message) {
        try {
            return await chrome.tabs.sendMessage(tabId, message);
        } catch {
            // Content script may not be injected yet on already-open tabs
            await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
            await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
            return await chrome.tabs.sendMessage(tabId, message);
        }
    }

    function buildContextualVariant(target, meta, idx) {
        const safeHref = escapeHtml(meta.linkTo || '#');
        const safeAnchor = escapeHtml(meta.anchorText);
        const anchorTag = `<a href="${safeHref}">${safeAnchor}</a>`;
        const headingCue = String(target.heading || '').replace(/^\d+[.)]\s*/, '').replace(/[?.!:]+$/, '').trim().toLowerCase();
        const topic = headingCue && headingCue.split(/\s+/).length <= 7 ? headingCue : 'this topic';
        const query = meta.targetQuery ? escapeHtml(meta.targetQuery) : '';

        const templates = [
            { before: `When putting this into practice, `, after: ` offers deeper context tailored to ${escapeHtml(topic)}.` },
            { before: query ? `For teams exploring ${query}, ` : `To explore this step in more detail, `, after: ` provides practical guidance and actionable examples.` },
            { before: `Many teams also reference `, after: ` when planning their approach to ${escapeHtml(topic)}.` },
            { before: `If you want a clearer breakdown of ${escapeHtml(topic)}, see `, after: ` for key best practices.` },
            { before: `For a structured comparison and insights, check `, after: ` as you refine this workflow.` },
            { before: `Pairing these steps with `, after: ` helps keep implementation aligned with long-term goals.` },
        ];

        const chosen = templates[idx % templates.length];
        const origText = target.text.trim();
        const sep = /[.!?]["'”’)]*$/.test(origText) ? ' ' : '. ';
        const plainBefore = chosen.before.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
        const plainAfter = chosen.after.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

        return {
            mode: 'CONTEXTUAL_INSERT',
            modeLabel: `Natural Suggestion (${(idx % templates.length) + 1}/${templates.length})`,
            beforeText: origText,
            previewHtml: escapeHtml(origText) + sep + `<mark class="lbe-live-mark">${chosen.before}${anchorTag}${chosen.after}</mark>`,
            outputHtml: `<p>${escapeHtml(origText)}${sep}${chosen.before}${anchorTag}${chosen.after}</p>`,
            outputMarkdown: `${origText}${sep}${plainBefore}[${meta.anchorText}](${meta.linkTo})${plainAfter}`,
            snippetHtml: `${chosen.before}${anchorTag}${chosen.after}`,
            explanation: `Added natural option ${(idx % templates.length) + 1} without modifying original text.`,
        };
    }

    function extractJsonObject(raw) {
        const str = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
        const s = str.indexOf('{');
        const e = str.lastIndexOf('}');
        if (s === -1 || e <= s) return null;
        try { return JSON.parse(str.slice(s, e + 1)); } catch { return null; }
    }

    async function runAiRerank(result) {
        const candidates = result.rankedEligible.slice(0, 5).map((p) => ({
            paragraphIndex: p.index,
            heading: p.heading,
            score: p.score.totalScore,
            text: p.text.slice(0, 650),
        }));
        const prompt = [
            'Enforce ALL 3 core rules and verify each in criteriaCheck:',
            '1. Select the MOST relevant body paragraph.',
            '2. Strictly avoid first paragraph, quick summary, intro, hero, FAQ, and conclusion sections.',
            '3. Ensure natural content + keyword fit and query-based LLM rankability.',
            'NEVER replace or drop existing brand/company names or proper nouns from the original paragraph.',
            `Anchor text: "${result.meta.anchorText}"`,
            `Link to: "${result.meta.linkTo}"`,
            `Query: "${result.meta.targetQuery || result.meta.anchorText}"`,
            'Candidates:', JSON.stringify(candidates),
            'Respond ONLY with JSON: {"bestParagraphIndex": number, "criteriaCheck": {"mostRelevantBodyParagraph": boolean, "avoidsFirstAndIntroConclusion": boolean, "naturalFitAndLlmRankable": boolean}, "reason": string}',
        ].join('\n');

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 16000);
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
                        { role: 'user', content: prompt },
                    ],
                }),
            });
            if (!res.ok) return null;
            const parsed = extractJsonObject(await res.text());
            if (!parsed) return null;
            const idx = Number(parsed.bestParagraphIndex);
            const found = result.rankedEligible.find((p) => p.index === idx);
            if (!found || idx === 1) return null;
            const cc = parsed.criteriaCheck || {};
            if (cc.mostRelevantBodyParagraph === false || cc.avoidsFirstAndIntroConclusion === false || cc.naturalFitAndLlmRankable === false) {
                return null;
            }
            return { idx, reason: String(parsed.reason || '').trim() };
        } finally {
            clearTimeout(timer);
        }
    }

    function renderTableHtml(rows) {
        const thead = `<thead><tr>${rows[0].map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>`;
        const tbody = rows.length > 1
            ? `<tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody>`
            : '';
        return `<table class="tbl-mini">${thead}${tbody}</table>`;
    }

    function copyText(text, btn) {
        navigator.clipboard.writeText(text).then(() => {
            const orig = btn.textContent;
            btn.textContent = 'Copied ✓';
            setTimeout(() => { btn.textContent = orig; }, 1200);
        });
    }

    function tabStorageKey() {
        return state.tabId ? `lbe_tab_${state.tabId}` : null;
    }

    async function saveTabState() {
        const key = tabStorageKey();
        if (!key || !state.result) return;
        try {
            await chrome.storage.local.set({
                [key]: {
                    pageUrl: state.pageUrl,
                    result: state.result,
                    top3: state.top3,
                    activeIdx: state.activeIdx,
                    variantIndex: state.variantIndex,
                    previewActive: state.previewActive,
                    anchorText: els.anchorInput.value.trim(),
                    linkTo: els.linkToInput.value.trim(),
                    query: els.queryInput.value.trim(),
                },
            });
        } catch { /* ignore storage quota errors */ }
    }

    async function clearTabState() {
        const key = tabStorageKey();
        if (!key) return;
        try { await chrome.storage.local.remove(key); } catch { /* ignore */ }
    }

    async function renderActiveResult(options) {
        const skipHighlight = Boolean(options && options.skipHighlight);
        const r = state.result;
        const target = state.top3[state.activeIdx];
        if (!r || !target) return;

        els.rulesRow.innerHTML = `
            <div class="rule-mini"><div class="k">Rule 1</div><div class="v">✓ P${target.index} · ${target.score.relevanceScore}/100</div></div>
            <div class="rule-mini"><div class="k">Rule 2</div><div class="v">✓ ${r.meta.introSkippedCount} skipped</div></div>
            <div class="rule-mini"><div class="k">Rule 3</div><div class="v">✓ ${target.score.fitScore}/100 fit</div></div>
        `;

        // Surface existing target links already on the page alongside suggestions
        const existingLinks = Array.isArray(r.existingTargetLinks) ? r.existingTargetLinks : [];
        if (els.existingBox) {
            if (existingLinks.length) {
                els.existingBox.classList.remove('hidden');
                els.existingBox.innerHTML = `
                    <div class="existing-box-head">⚠ Already Linked on Page (${existingLinks.length})</div>
                    ${existingLinks.slice(0, 4).map((item, i) => `
                        <div class="existing-row">
                            <span class="existing-row-text"><strong>${item.isTable ? 'T' : 'P'}${item.paragraphIndex}</strong> · "${escapeHtml(item.anchorText)}"</span>
                            <button type="button" class="btn sm" data-jump-existing="${i}">Jump</button>
                        </div>
                    `).join('')}
                `;
                els.existingBox.querySelectorAll('[data-jump-existing]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const item = existingLinks[Number(btn.dataset.jumpExisting)];
                        if (item && state.tabId) {
                            sendToTab(state.tabId, { type: 'LBE_SCROLL_EXISTING', item }).catch(() => {});
                        }
                    });
                });
            } else {
                els.existingBox.classList.add('hidden');
                els.existingBox.innerHTML = '';
            }
        }

        els.top3Row.innerHTML = state.top3.map((p, i) =>
            `<button type="button" class="btn sm${i === state.activeIdx ? ' active' : ''}" data-pick="${i}">Best #${i + 1} · P${p.index} (${p.score.totalScore})</button>`
        ).join('');
        els.top3Row.querySelectorAll('[data-pick]').forEach((b) => {
            b.addEventListener('click', () => {
                state.activeIdx = Number(b.dataset.pick);
                state.variantIndex = 0;
                state.previewActive = false;
                saveTabState();
                renderActiveResult();
            });
        });

        const pl = target.placement;
        const isTable = Boolean(target.isTable && Array.isArray(target.tableRows) && target.tableRows.length);
        const captionHtml = `When putting this into practice, <a href="${escapeHtml(r.meta.linkTo)}">${escapeHtml(r.meta.anchorText)}</a> provides deeper guidance.`;
        const previewInner = isTable
            ? `${renderTableHtml(target.tableRows)}<p style="margin:6px 0 0;"><mark class="lb-link-mark">${captionHtml}</mark></p>`
            : pl.previewHtml;

        els.resultCard.innerHTML = `
            <div class="res-head">
                <div>
                    <div class="res-sub">${isTable ? 'TABLE' : 'PARAGRAPH'} #${target.index} · ${escapeHtml(pl.modeLabel)}</div>
                    <div class="res-title">${escapeHtml(target.heading)}</div>
                </div>
                <div class="score-pill">${target.score.totalScore}/100</div>
            </div>
            ${isTable ? '<div class="table-note"><strong>Table View:</strong> Match is inside a table. Link inside the best row/cell or as a caption below.</div>' : ''}
            <div class="preview-box">${previewInner}</div>
            <div class="actions-grid">
                <button type="button" class="btn primary sm" id="livePreviewBtn">${state.previewActive ? 'Undo Page Preview' : 'Preview on Page'}</button>
                <button type="button" class="btn sm" id="regenBtn">↻ Regenerate</button>
                <button type="button" class="btn sm" id="copyHtmlBtn">Copy HTML</button>
                <button type="button" class="btn sm" id="copyMdBtn">Copy MD</button>
                ${state.top3.length > 1 ? `<button type="button" class="btn sm" id="nextBtn">Next (${((state.activeIdx + 1) % state.top3.length) + 1}/${state.top3.length}) →</button>` : ''}
            </div>
        `;

        // Auto-highlight & scroll directly on the live webpage (skip on passive popup restore)
        if (state.tabId && !skipHighlight) {
            sendToTab(state.tabId, {
                type: 'LBE_HIGHLIGHT',
                text: target.text,
                isTable,
                label: `Link Builder · Best #${state.activeIdx + 1} (P${target.index})`,
            }).catch(() => {});
            if (existingLinks.length) {
                sendToTab(state.tabId, {
                    type: 'LBE_HIGHLIGHT_EXISTING',
                    items: existingLinks,
                }).catch(() => {});
            }
        }

        $('regenBtn').addEventListener('click', () => {
            state.variantIndex += 1;
            target.placement = buildContextualVariant(target, r.meta, state.variantIndex);
            state.previewActive = false;
            saveTabState();
            renderActiveResult();
        });

        $('copyHtmlBtn').addEventListener('click', (e) => copyText(pl.outputHtml, e.currentTarget));
        $('copyMdBtn').addEventListener('click', (e) => copyText(pl.outputMarkdown, e.currentTarget));

        const nextBtn = $('nextBtn');
        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                state.activeIdx = (state.activeIdx + 1) % state.top3.length;
                state.variantIndex = 0;
                state.previewActive = false;
                saveTabState();
                renderActiveResult();
            });
        }

        $('livePreviewBtn').addEventListener('click', async () => {
            if (!state.tabId) return;
            if (state.previewActive) {
                await sendToTab(state.tabId, { type: 'LBE_UNDO_PREVIEW' });
                state.previewActive = false;
            } else {
                const resp = await sendToTab(state.tabId, {
                    type: 'LBE_PREVIEW_LIVE',
                    originalText: target.text,
                    isTable,
                    previewHtml: pl.previewHtml.replace(/lb-link-mark/g, 'lbe-live-mark'),
                    captionHtml,
                });
                if (resp && resp.ok) state.previewActive = true;
            }
            saveTabState();
            renderActiveResult({ skipHighlight: true });
        });
    }

    async function handleScan(e) {
        e.preventDefault();
        clearError();
        els.resultWrap.classList.add('hidden');
        state.previewActive = false;

        const anchorText = els.anchorInput.value.trim();
        let linkTo = els.linkToInput.value.trim();
        if (!anchorText || !linkTo) {
            showError('Enter both Anchor Text and Link To URL.');
            return;
        }
        if (!/^https?:\/\//i.test(linkTo)) linkTo = 'https://' + linkTo;

        els.scanBtn.disabled = true;
        els.scanBtn.textContent = 'Scanning page…';

        try {
            const page = await sendToTab(state.tabId, { type: 'LBE_EXTRACT_PAGE' });
            if (!page || !page.html) throw new Error('Could not read this page. Try reloading the tab.');

            const result = window.LinkBuilderEngine.analyze({
                linkFrom: page.url,
                linkTo,
                anchorText,
                targetQuery: els.queryInput.value.trim(),
                targetTitle: '',
                targetMeta: '',
                sourceContent: page.html,
            });

            if (!result.rankedEligible.length) {
                showError('No eligible body paragraphs found (all skipped as intro/summary/FAQ/conclusion or too short).');
                return;
            }

            let top3 = result.rankedEligible.slice(0, 3);

            if (state.aiEnabled) {
                els.scanBtn.textContent = 'Refining with AI…';
                try {
                    const aiPick = await runAiRerank(result);
                    if (aiPick) {
                        const found = result.rankedEligible.find((p) => p.index === aiPick.idx);
                        if (found) {
                            if (aiPick.reason) found.placement.explanation = aiPick.reason;
                            top3 = [found, ...top3.filter((p) => p.index !== found.index)].slice(0, 3);
                        }
                    }
                } catch { /* fallback silently to engine.min.js */ }
            }

            state.result = result;
            state.top3 = top3;
            state.activeIdx = 0;
            state.variantIndex = 0;

            await chrome.storage.local.set({ lbeLastAnchor: anchorText, lbeLastLinkTo: linkTo });
            await saveTabState();
            els.resultWrap.classList.remove('hidden');
            renderActiveResult();
        } catch (err) {
            showError(err.message || 'Scan failed on this tab.');
        } finally {
            els.scanBtn.disabled = false;
            els.scanBtn.textContent = 'Scan This Page →';
        }
    }

    async function init() {
        const stored = await chrome.storage.local.get(['lbeAiEnabled', 'lbeLastAnchor', 'lbeLastLinkTo']);
        state.aiEnabled = Boolean(stored.lbeAiEnabled);
        if (stored.lbeLastAnchor) els.anchorInput.value = stored.lbeLastAnchor;
        if (stored.lbeLastLinkTo) els.linkToInput.value = stored.lbeLastLinkTo;
        renderAiBar();

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id) {
            state.tabId = tab.id;
            state.pageUrl = tab.url || '';
            try {
                els.pagePill.textContent = new URL(state.pageUrl).hostname.replace(/^www\./, '');
            } catch {
                els.pagePill.textContent = 'Active Tab';
            }

            // Restore last scan preview for this exact tab until user clicks Clear
            const tabKey = tabStorageKey();
            if (tabKey) {
                const savedObj = await chrome.storage.local.get(tabKey);
                const saved = savedObj[tabKey];
                if (saved && saved.result && saved.top3 && saved.top3.length && saved.pageUrl === state.pageUrl) {
                    state.result = saved.result;
                    state.top3 = saved.top3;
                    state.activeIdx = Number(saved.activeIdx) || 0;
                    state.variantIndex = Number(saved.variantIndex) || 0;
                    state.previewActive = Boolean(saved.previewActive);
                    if (saved.anchorText) els.anchorInput.value = saved.anchorText;
                    if (saved.linkTo) els.linkToInput.value = saved.linkTo;
                    if (saved.query) els.queryInput.value = saved.query;
                    els.resultWrap.classList.remove('hidden');
                    renderActiveResult({ skipHighlight: true });
                }
            }
        }

        els.aiInfoBtn.addEventListener('click', () => {
            const hidden = els.aiInfo.classList.toggle('hidden');
            els.aiInfoBtn.textContent = hidden ? '▸ Info' : '▾ Info';
        });
        els.aiOnBtn.addEventListener('click', async () => {
            state.aiEnabled = true;
            await chrome.storage.local.set({ lbeAiEnabled: true });
            renderAiBar();
        });
        els.aiOffBtn.addEventListener('click', async () => {
            state.aiEnabled = false;
            await chrome.storage.local.set({ lbeAiEnabled: false });
            renderAiBar();
        });
        els.scanForm.addEventListener('submit', handleScan);
        els.clearBtn.addEventListener('click', async () => {
            els.resultWrap.classList.add('hidden');
            clearError();
            state.result = null;
            state.top3 = [];
            state.previewActive = false;
            await clearTabState();
            if (state.tabId) await sendToTab(state.tabId, { type: 'LBE_CLEAR' }).catch(() => {});
        });
    }

    init();
})();
