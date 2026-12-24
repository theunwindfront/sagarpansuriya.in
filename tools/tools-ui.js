(function () {
    // Theme toggle
    const meta = document.querySelector('meta[name="color-scheme"]');
    const btn = document.getElementById('themeToggle');
    const root = document.documentElement;
    function systemDark() { return matchMedia('(prefers-color-scheme: dark)').matches; }
    function currentDark() {
        const pinned = localStorage.getItem('color-scheme');
        if (pinned === 'dark') return true;
        if (pinned === 'light') return false;
        return systemDark();
    }
    if (btn) {
        btn.addEventListener('click', function () {
            const next = currentDark() ? 'light' : 'dark';
            localStorage.setItem('color-scheme', next);
            if (meta) meta.content = next;
            root.dataset.theme = next;
        });
    }

    // Header Tools dropdown (click + keyboard Escape support)
    document.querySelectorAll('.nav-drop').forEach(function (drop) {
        const trigger = drop.querySelector('.nav-drop-btn');
        if (!trigger) return;
        trigger.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            const isOpen = drop.classList.toggle('open');
            trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
    });

    document.addEventListener('click', function (e) {
        document.querySelectorAll('.nav-drop.open').forEach(function (drop) {
            if (!drop.contains(e.target)) {
                drop.classList.remove('open');
                const t = drop.querySelector('.nav-drop-btn');
                if (t) t.setAttribute('aria-expanded', 'false');
            }
        });
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            document.querySelectorAll('.nav-drop.open').forEach(function (drop) {
                drop.classList.remove('open');
                const t = drop.querySelector('.nav-drop-btn');
                if (t) t.setAttribute('aria-expanded', 'false');
            });
        }
    });

    // Shared Lead Capture Formspree integration
    window.bindToolLeadForm = function (formId, msgId, getSummaryFn) {
        const form = document.getElementById(formId);
        const msg = document.getElementById(msgId);
        if (!form || !msg) return;

        if (!form.querySelector('.topmate-inline')) {
            const tm = document.createElement('p');
            tm.className = 'topmate-inline';
            tm.style.cssText = 'margin:0.75rem 0 0;font-family:var(--mono);font-size:0.76rem;color:var(--muted);';
            tm.innerHTML = 'Prefer a live 1:1 architecture or career call? <a href="https://topmate.io/sagarpansuriya" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:none;border-bottom:1px solid currentColor;">Book directly on Topmate &rarr;</a>';
            form.appendChild(tm);
        }

        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            msg.hidden = false;
            msg.className = 'form-msg';
            msg.textContent = 'Sending your results & request…';

            try {
                const payload = Object.fromEntries(new FormData(form));
                payload.tool_summary = typeof getSummaryFn === 'function' ? getSummaryFn() : '';
                payload.source_page = window.location.href;

                const res = await fetch('https://formspree.io/f/xeepjpoz', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (res.ok) {
                    msg.className = 'form-msg ok';
                    msg.textContent = 'Received! I\'ll review your diagnostic results and reply by email within 24 hours.';
                    form.reset();
                } else {
                    msg.className = 'form-msg err';
                    msg.textContent = 'Could not submit right now. Please email pansuriya.sagar94@gmail.com directly.';
                }
            } catch (err) {
                msg.className = 'form-msg err';
                msg.textContent = 'Network error. Please email pansuriya.sagar94@gmail.com directly.';
            }
        });
    };
})();
