(function () {
    'use strict';

    if (window.__lbeContentLoaded) return;
    window.__lbeContentLoaded = true;

    const HIGHLIGHT_CLASS = 'lbe-highlight';
    const BADGE_CLASS = 'lbe-highlight-badge';
    const EXISTING_CLASS = 'lbe-existing-highlight';
    const EXISTING_BADGE_CLASS = 'lbe-existing-badge';

    let lastHighlightedEl = null;
    let lastOriginalHtml = null;
    let lastPreviewEl = null;
    let lastInsertedNode = null;
    let indexedElements = [];
    let existingHighlightedEls = [];

    function clearExistingHighlights() {
        existingHighlightedEls.forEach((el) => {
            el.classList.remove(EXISTING_CLASS);
            const b = el.querySelector(`.${EXISTING_BADGE_CLASS}`);
            if (b) b.remove();
        });
        existingHighlightedEls = [];
        document.querySelectorAll(`.${EXISTING_BADGE_CLASS}`).forEach((b) => b.remove());
    }

    function clearHighlight() {
        if (lastHighlightedEl) {
            lastHighlightedEl.classList.remove(HIGHLIGHT_CLASS);
            const oldBadge = lastHighlightedEl.querySelector(`.${BADGE_CLASS}`);
            if (oldBadge) oldBadge.remove();
            lastHighlightedEl = null;
        }
        document.querySelectorAll(`.${BADGE_CLASS}`).forEach((b) => b.remove());
    }

    function undoLivePreview() {
        if (lastInsertedNode) {
            lastInsertedNode.remove();
            lastInsertedNode = null;
            return true;
        }
        if (lastPreviewEl && lastOriginalHtml !== null) {
            lastPreviewEl.innerHTML = lastOriginalHtml;
            lastPreviewEl = null;
            lastOriginalHtml = null;
            return true;
        }
        return false;
    }

    function isVisible(el) {
        if (!el) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function extractPageHtml() {
        clearHighlight();
        indexedElements = [];

        const scope = document.querySelector('article')
            || document.querySelector('main')
            || document.querySelector('[role="main"]')
            || document.body;

        const titleEl = document.querySelector('h1') || document.querySelector('title');
        const metaDescEl = document.querySelector('meta[name="description"]');
        const title = titleEl ? (titleEl.textContent || '').trim() : document.title;
        const metaDescription = metaDescEl ? (metaDescEl.getAttribute('content') || '').trim() : '';

        // Walk visible headings, paragraphs, blockquotes, and tables in DOM order
        const nodes = scope.querySelectorAll('h1, h2, h3, h4, h5, h6, p, blockquote, table');
        const parts = [];
        let domCounter = 0;

        nodes.forEach((el) => {
            if (!isVisible(el)) return;
            // Skip elements inside nav, footer, aside, header, cookie/modal overlays
            if (el.closest('nav, footer, aside, script, style, noscript, form, [aria-hidden="true"]')) return;
            // Skip nested <p> inside <table> (tables are extracted as whole structured blocks)
            const tag = el.tagName.toLowerCase();
            if ((tag === 'p' || tag === 'blockquote') && el.closest('table')) return;

            const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text) return;

            if (tag.startsWith('h')) {
                parts.push(`<${tag}>${el.innerHTML}</${tag}>`);
                return;
            }

            if (tag === 'table') {
                const clone = el.cloneNode(true);
                parts.push(`<table>${clone.innerHTML}</table>`);
                domCounter++;
                el.dataset.lbeIdx = String(domCounter);
                indexedElements.push(el);
                return;
            }

            if (tag === 'p' || tag === 'blockquote') {
                parts.push(`<${tag} class="${el.className || ''}">${el.innerHTML}</${tag}>`);
                domCounter++;
                el.dataset.lbeIdx = String(domCounter);
                indexedElements.push(el);
            }
        });

        const html = `<article><h1>${escapeHtml(title)}</h1>${parts.join('\n')}</article>`;
        return {
            url: window.location.href,
            title,
            metaDescription,
            html,
            nodeCount: indexedElements.length,
        };
    }

    function escapeHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function findElementByText(targetText, isTable) {
        const needle = String(targetText || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 75);
        if (!needle) return null;

        const candidates = indexedElements.length
            ? indexedElements
            : Array.from(document.querySelectorAll(isTable ? 'table' : 'p, blockquote'));

        let best = null;
        let bestOverlap = 0;

        for (const el of candidates) {
            if (!isVisible(el)) continue;
            if (isTable && el.tagName.toLowerCase() !== 'table') continue;
            if (!isTable && el.tagName.toLowerCase() === 'table') continue;
            const hay = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
            if (hay.includes(needle)) return el;
            // Fallback word overlap match
            const words = needle.split(/\s+/).filter((w) => w.length >= 4);
            const hits = words.filter((w) => hay.includes(w)).length;
            const ratio = words.length ? hits / words.length : 0;
            if (ratio > bestOverlap && ratio >= 0.65) {
                bestOverlap = ratio;
                best = el;
            }
        }
        return best;
    }

    function highlightMatch(payload) {
        clearHighlight();
        const el = findElementByText(payload.text, Boolean(payload.isTable));
        if (!el) return { found: false };

        el.classList.add(HIGHLIGHT_CLASS);
        const badge = document.createElement('span');
        badge.className = BADGE_CLASS;
        badge.textContent = payload.label || 'Link Builder · Best Match';
        el.appendChild(badge);
        lastHighlightedEl = el;

        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return { found: true };
    }

    function previewLinkOnPage(payload) {
        undoLivePreview();
        const el = findElementByText(payload.originalText, Boolean(payload.isTable));
        if (!el) return { ok: false, error: 'Could not locate target element on the live page.' };

        lastPreviewEl = el;
        lastOriginalHtml = el.innerHTML;

        if (payload.isTable) {
            // Append a clean note right after table without destroying table layout
            const note = document.createElement('p');
            note.className = 'lbe-live-mark';
            note.innerHTML = payload.captionHtml || '';
            el.insertAdjacentElement('afterend', note);
            lastInsertedNode = note;
            note.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return { ok: true, mode: 'table-caption' };
        }

        el.innerHTML = payload.previewHtml;
        highlightMatch({ text: payload.originalText, label: 'Live Preview Active' });
        return { ok: true, mode: 'inline' };
    }

    function highlightExistingLinks(items) {
        clearExistingHighlights();
        if (!Array.isArray(items) || !items.length) return { count: 0 };
        let count = 0;
        for (const item of items) {
            const el = findElementByText(item.fullText || item.snippet, Boolean(item.isTable));
            if (!el || existingHighlightedEls.includes(el)) continue;
            el.classList.add(EXISTING_CLASS);
            const badge = document.createElement('span');
            badge.className = EXISTING_BADGE_CLASS;
            badge.textContent = `Already Linked · "${(item.anchorText || '').slice(0, 28)}"`;
            el.appendChild(badge);
            existingHighlightedEls.push(el);
            count++;
        }
        return { count };
    }

    function scrollToExistingLink(item) {
        const el = findElementByText(item.fullText || item.snippet, Boolean(item.isTable));
        if (!el) return { found: false };
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return { found: true };
    }

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || !msg.type) return;
        if (msg.type === 'LBE_EXTRACT_PAGE') {
            sendResponse(extractPageHtml());
            return true;
        }
        if (msg.type === 'LBE_HIGHLIGHT') {
            sendResponse(highlightMatch(msg));
            return true;
        }
        if (msg.type === 'LBE_HIGHLIGHT_EXISTING') {
            sendResponse(highlightExistingLinks(msg.items || []));
            return true;
        }
        if (msg.type === 'LBE_SCROLL_EXISTING') {
            sendResponse(scrollToExistingLink(msg.item || {}));
            return true;
        }
        if (msg.type === 'LBE_PREVIEW_LIVE') {
            sendResponse(previewLinkOnPage(msg));
            return true;
        }
        if (msg.type === 'LBE_UNDO_PREVIEW') {
            const didUndo = undoLivePreview();
            clearHighlight();
            sendResponse({ ok: true, undone: didUndo });
            return true;
        }
        if (msg.type === 'LBE_CLEAR') {
            undoLivePreview();
            clearHighlight();
            clearExistingHighlights();
            sendResponse({ ok: true });
            return true;
        }
    });
})();
