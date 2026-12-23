(function () {
    'use strict';

    if (window.__siteNavInitialized) return;
    window.__siteNavInitialized = true;

    const TOOLS = [
        { href: '/tools/', title: 'All Interactive Tools', desc: 'Diagnostics & ROI calculators' },
        { href: '/tools/link-builder-tool/', title: 'Link Builder Tool', desc: 'Relevant, LLM-rankable link placement' },
        { href: '/tools/llm-site-checker/', title: 'LLM Site Checker', desc: 'Score & page counts across 5 LLMs' },
        { href: '/tools/ai-use-case-finder/', title: 'AI Use-Case Finder', desc: 'Ranked automation ideas + workflow diagram' },
        { href: '/tools/ai-readiness-assessment/', title: 'AI Readiness Assessment', desc: '6-pillar score & 90-day action plan' },
        { href: '/tools/ai-savings-calculator/', title: 'AI Savings Calculator', desc: 'Estimate hours & budget recovered' },
        { href: '/tools/build-vs-buy-calculator/', title: 'Build vs. Buy Calculator', desc: 'Compare SaaS sprawl vs. custom build' },
    ];

    const LINKS = [
        { href: '/blog/', label: 'Writing' },
        { href: '/showcase/', label: 'Work' },
        { type: 'tools', label: 'Tools' },
        { href: '/services/', label: 'Services' },
        { href: '/talks/', label: 'Talks' },
        { href: '/cv/', label: 'CV' },
    ];

    const CHEVRON = '<svg class="sn-acc-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    const BURGER = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>';

    function toggleTheme() {
        const meta = document.querySelector('meta[name="color-scheme"]');
        const root = document.documentElement;
        const pinned = localStorage.getItem('color-scheme');
        const isDark = pinned === 'dark' ? true : (pinned === 'light' ? false : matchMedia('(prefers-color-scheme: dark)').matches);
        const next = isDark ? 'light' : 'dark';
        localStorage.setItem('color-scheme', next);
        if (meta) meta.content = next;
        root.dataset.theme = next;
    }

    function init() {
        const topbar = document.querySelector('.topbar');
        if (!topbar) return;

        const path = window.location.pathname;
        const onToolsSection = path.startsWith('/tools/');

        // Add mobile/tablet actions (Theme + Hamburger) to topbar
        const actions = document.createElement('div');
        actions.className = 'sn-mobile-actions';
        actions.innerHTML = `
            <button type="button" class="theme-toggle sn-theme-mobile" aria-label="Toggle color theme">Theme</button>
            <button type="button" class="sn-burger" aria-label="Open navigation menu" aria-expanded="false" aria-controls="snDrawer">${BURGER}</button>
        `;
        topbar.appendChild(actions);

        // Create Backdrop + Slide-Out Sidebar Drawer
        const backdrop = document.createElement('div');
        backdrop.className = 'sn-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');

        const drawer = document.createElement('aside');
        drawer.id = 'snDrawer';
        drawer.className = 'sn-drawer';
        drawer.setAttribute('role', 'dialog');
        drawer.setAttribute('aria-modal', 'true');
        drawer.setAttribute('aria-label', 'Site navigation');

        const navItemsHtml = LINKS.map((item) => {
            if (item.type === 'tools') {
                const subLinks = TOOLS.map((t) => {
                    const isCur = path === t.href ? ' aria-current="page"' : '';
                    return `<a href="${t.href}"${isCur}><strong>${t.title}</strong><span>${t.desc}</span></a>`;
                }).join('');
                return `
                    <button type="button" class="sn-acc-btn" id="snToolsAccBtn" aria-expanded="${onToolsSection ? 'true' : 'false'}" aria-controls="snToolsAccPanel">
                        <span>Tools</span>${CHEVRON}
                    </button>
                    <div class="sn-acc-panel${onToolsSection ? ' open' : ''}" id="snToolsAccPanel">${subLinks}</div>
                `;
            }
            const isCur = path === item.href || (item.href !== '/' && path.startsWith(item.href)) ? ' aria-current="page"' : '';
            return `<a href="${item.href}" class="sn-drawer-link"${isCur}>${item.label}</a>`;
        }).join('');

        drawer.innerHTML = `
            <div class="sn-drawer-head">
                <a href="/" class="brand">/ <b>sagar</b>_pansuriya</a>
                <button type="button" class="sn-close" id="snCloseBtn" aria-label="Close navigation menu">✕</button>
            </div>
            <nav class="sn-drawer-nav" aria-label="Mobile navigation">${navItemsHtml}</nav>
            <div class="sn-drawer-foot">
                <button type="button" class="theme-toggle sn-theme-drawer" aria-label="Toggle color theme">Theme</button>
                <a href="https://github.com/sponsors/theunwindfront" target="_blank" rel="noopener" class="sponsor">❤ Sponsor</a>
            </div>
        `;

        document.body.appendChild(backdrop);
        document.body.appendChild(drawer);

        const burgerBtn = actions.querySelector('.sn-burger');
        const closeBtn = drawer.querySelector('#snCloseBtn');
        const accBtn = drawer.querySelector('#snToolsAccBtn');
        const accPanel = drawer.querySelector('#snToolsAccPanel');

        function openDrawer() {
            drawer.classList.add('open');
            backdrop.classList.add('open');
            burgerBtn.setAttribute('aria-expanded', 'true');
            document.body.style.overflow = 'hidden';
        }

        function closeDrawer() {
            drawer.classList.remove('open');
            backdrop.classList.remove('open');
            burgerBtn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        }

        burgerBtn.addEventListener('click', openDrawer);
        closeBtn.addEventListener('click', closeDrawer);
        backdrop.addEventListener('click', closeDrawer);

        if (accBtn && accPanel) {
            accBtn.addEventListener('click', () => {
                const open = accPanel.classList.toggle('open');
                accBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            });
        }

        actions.querySelector('.sn-theme-mobile').addEventListener('click', toggleTheme);
        drawer.querySelector('.sn-theme-drawer').addEventListener('click', toggleTheme);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && drawer.classList.contains('open')) {
                closeDrawer();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
