(function () {
    const page = document.querySelector('meta[name="current-page"]')?.content || '';

    
    
    
    (function injectTwitterCards() {
        const mapping = [
            { twitter: 'twitter:card',        fallback: 'summary_large_image' },
            { twitter: 'twitter:title',       og: 'og:title' },
            { twitter: 'twitter:description', og: 'og:description' },
            { twitter: 'twitter:image',       og: 'og:image' },
        ];
        mapping.forEach(function (entry) {
            if (document.querySelector('meta[name="' + entry.twitter + '"]')) return; 
            var meta = document.createElement('meta');
            meta.setAttribute('name', entry.twitter);
            if (entry.og) {
                var ogTag = document.querySelector('meta[property="' + entry.og + '"]');
                meta.setAttribute('content', ogTag ? ogTag.content : '');
            } else {
                meta.setAttribute('content', entry.fallback);
            }
            document.head.appendChild(meta);
        });
    })();

    
    
    
    const sharedCSS = document.createElement('style');
    sharedCSS.textContent = `
        html { scroll-behavior: smooth; }
        a:focus-visible, button:focus-visible, [tabindex]:focus-visible, input:focus-visible, select:focus-visible {
            outline: 2px solid #60a5fa;
            outline-offset: 2px;
        }
        #site-search-input:focus-visible {
            outline: 2px solid #60a5fa;
            outline-offset: -2px;
        }
        .animate-fade-in { animation: fadeIn 0.6s ease-out forwards; opacity: 0; }
        .animate-fade-in.loaded { opacity: 1; }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .glow-text { text-shadow: 0 0 8px rgba(34, 197, 94, 0.4); }
        @keyframes justEnoughGlow {
            0%, 100% { text-shadow: 0 0 6px rgba(250, 204, 21, 0.5), 0 0 12px rgba(250, 204, 21, 0.3); opacity: 1; }
            50% { text-shadow: 0 0 14px rgba(250, 204, 21, 0.9), 0 0 28px rgba(250, 204, 21, 0.5), 0 0 40px rgba(250, 204, 21, 0.2); opacity: 0.88; }
        }
        .just-enough-glow { color: #fde68a; font-weight: 700; animation: justEnoughGlow 2.8s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .just-enough-glow { animation: none; } }

        
        #back-to-top {
            position: fixed;
            bottom: 2rem;
            right: 2rem;
            z-index: 40;
            width: 2.75rem;
            height: 2.75rem;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 9999px;
            background: rgba(30, 41, 59, 0.9);
            border: 1px solid rgba(71, 85, 105, 0.5);
            color: #94a3b8;
            cursor: pointer;
            opacity: 0;
            transform: translateY(1rem);
            transition: opacity 0.3s, transform 0.3s, background 0.2s, color 0.2s;
            pointer-events: none;
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
        }
        #back-to-top.visible {
            opacity: 1;
            transform: translateY(0);
            pointer-events: auto;
        }
        #back-to-top:hover {
            background: rgba(37, 99, 235, 0.9);
            color: #fff;
            border-color: rgba(59, 130, 246, 0.5);
        }

        
        #site-search-overlay {
            position: fixed;
            inset: 0;
            z-index: 100;
            background: rgba(2, 6, 23, 0.8);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            display: none;
            align-items: flex-start;
            justify-content: center;
            padding-top: 12vh;
        }
        #site-search-overlay.open { display: flex; }
        #site-search-box {
            background: #1e293b;
            border: 1px solid #334155;
            border-radius: 1rem;
            width: 90%;
            max-width: 560px;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
            overflow: hidden;
            animation: searchSlideIn 0.2s ease-out;
        }
        @keyframes searchSlideIn {
            from { opacity: 0; transform: translateY(-10px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .site-search-header {
            display: flex;
            align-items: center;
            border-bottom: 1px solid #334155;
        }
        #site-search-input {
            flex: 1;
            min-width: 0;
            padding: 1rem 1.25rem;
            background: transparent;
            border: none;
            outline: none;
            color: #f1f5f9;
            font-size: 1rem;
        }
        #site-search-close {
            padding: 0.75rem 1rem;
            background: transparent;
            border: none;
            color: #94a3b8;
            font-size: 1.5rem;
            line-height: 1;
            cursor: pointer;
        }
        #site-search-close:hover { color: #f1f5f9; }
        #site-search-input::placeholder { color: #94a3b8; }
        #site-search-results {
            max-height: 50vh;
            overflow-y: auto;
            padding: 0.5rem;
        }
        #site-search-results:empty::after {
            content: 'Start typing to search...';
            display: block;
            padding: 1rem;
            color: #94a3b8;
            text-align: center;
            font-size: 0.875rem;
        }
        .search-result-item {
            display: block;
            padding: 0.75rem 1rem;
            border-radius: 0.5rem;
            text-decoration: none;
            transition: background 0.15s;
        }
        .search-result-item:hover, .search-result-item.active {
            background: rgba(51, 65, 85, 0.5);
        }
        .search-result-item .sr-title {
            color: #e2e8f0;
            font-weight: 600;
            font-size: 0.9375rem;
        }
        .search-result-item .sr-desc {
            color: #94a3b8;
            font-size: 0.8125rem;
            margin-top: 0.125rem;
            line-height: 1.4;
        }
        .search-hint {
            padding: 0.5rem 1rem 0.75rem;
            text-align: center;
            color: #94a3b8;
            font-size: 0.75rem;
            border-top: 1px solid #334155;
        }
    `;
    document.head.appendChild(sharedCSS);

    
    
    
    function linkClass(id) {
        if (id === 'strength') return 'just-enough-glow';
        return page === id ? 'text-white' : 'hover:text-blue-400 transition-colors';
    }
    function mobileLinkClass(id) {
        if (id === 'strength') return 'just-enough-glow hover:bg-slate-800 py-2 rounded-lg transition-colors';
        return (page === id ? 'text-white' : 'text-slate-300 hover:text-white') + ' hover:bg-slate-800 py-2 rounded-lg transition-colors';
    }

    const links = [
        { id: 'index', label: 'Home', href: '/index.html' },
        { id: 'portfolio', label: 'Portfolio', href: '/portfolio.html' },
        { id: 'media', label: 'Media', href: '/media.html' },
        { id: 'cv', label: 'CV', href: '/cv.html' },
        { id: 'jobs', label: 'Jobs', href: '/jobs.html' },
        // Hidden 12 Dec 2026 (feed and form broken): see the note at the top of live-research.html to bring it back.
        // { id: 'live-research', label: 'Research', href: '/live-research.html' },
        // The Older Adult Strength Resource is its own GitLab project, served at this path on the same domain.
        { id: 'strength', label: '<em>"Just Enough"</em>', href: '/older-adult-strength-resource/' },
    ];

    
    
    
    // Skip link for keyboard users, unless the page already has its own.
    if (document.getElementById('main') && !document.querySelector('a[href="#main"]')) {
        document.body.insertAdjacentHTML('afterbegin', '<a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-blue-600 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg">Skip to main content</a>');
    }

    const nav = document.getElementById('main-nav');
    if (nav) {
        nav.className = 'fixed w-full z-50';  // look and scrolled state: assets/css/flow.css
        nav.innerHTML = `
        <div class="max-w-7xl mx-auto px-4">
            <div class="flex justify-between items-center">
                <a href="/index.html"${page === 'index' ? ' aria-label="Home"' : ''} class="font-bold text-xl tracking-tight text-slate-100 hover:text-blue-400 transition">
                    ${page === 'index' ? '' : 'Dr. Liam T. Pearson-Noseworthy'}
                </a>
                <div class="hidden md:flex gap-6 text-sm font-medium text-slate-400 items-center">
                    ${links.map(l => `<a href="${l.href}" class="${linkClass(l.id)}"${l.id === 'live-research' ? ' data-live-nav' : ''}>${l.label}</a>`).join('\n                    ')}
                </div>
                <div class="md:hidden flex items-center gap-3">
                    <button id="mobile-search-btn" type="button" aria-label="Search site" class="text-slate-300 hover:text-white">
                        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 104.5 4.5a7.5 7.5 0 0012.15 12.15z" />
                        </svg>
                    </button>
                    <button id="mobile-menu-btn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="mobile-menu" class="text-slate-300 hover:text-white">
                        <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </button>
                </div>
            </div>
            <div id="mobile-menu" class="hidden md:hidden mt-4 pb-4 bg-slate-900/95 backdrop-blur-xl border-t border-slate-700 rounded-b-xl">
                <div class="flex flex-col space-y-4 pt-4 px-2 text-center">
                    ${links.map(l => `<a href="${l.href}" class="${mobileLinkClass(l.id)}"${l.id === 'live-research' ? ' data-live-nav' : ''}>${l.label}</a>`).join('\n                    ')}
                </div>
            </div>
        </div>`;

        
        let scrollTick = false;
        const handleScroll = () => {
            nav.classList.toggle('scrolled', window.scrollY > 50);
        };
        window.addEventListener('scroll', () => {
            if (!scrollTick) {
                requestAnimationFrame(() => {
                    handleScroll();
                    scrollTick = false;
                });
                scrollTick = true;
            }
        });
        handleScroll();

        
        const btn = document.getElementById('mobile-menu-btn');
        const menu = document.getElementById('mobile-menu');
        if (btn && menu) {
            btn.addEventListener('click', () => {
                menu.classList.toggle('hidden');
                btn.setAttribute('aria-expanded', menu.classList.contains('hidden') ? 'false' : 'true');
            });
        }
    }

    
    
    
    // Research menu item: plain "Research" by default. It turns green and pulses (as "LIVE Research")
    // only while the Research page itself reports at least one open study. The page is loaded invisibly
    // (same site, so no extra permissions) and its own "Active Studies" figure is read once it has
    // loaded its feed, so the 90-day and closing-date rules stay in one place. The answer is cached
    // for 10 minutes per tab.
    (function initLiveNav() {
        if (window.top !== window.self) return; // inside the hidden copy: do nothing
        if (!document.querySelector('[data-live-nav]')) return; // no Research link in the menu (page hidden): load nothing
        var CACHE_KEY = 'liveResearchNav';
        var CACHE_MS = 10 * 60 * 1000;

        function setLive(live) {
            document.querySelectorAll('[data-live-nav]').forEach(function (a) {
                var mobile = !!a.closest('#mobile-menu');
                if (live) {
                    a.textContent = 'LIVE Research';
                    a.className = mobile
                        ? 'text-green-500 font-bold hover:bg-slate-800 py-2 rounded-lg transition-colors'
                        : 'text-green-500 font-bold animate-pulse glow-text';
                } else {
                    a.textContent = 'Research';
                    a.className = mobile ? mobileLinkClass('live-research') : linkClass('live-research');
                }
            });
        }

        function finish(live) {
            try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), live: live })); } catch (e) { }
            setLive(live);
        }

        // Read the Research page's "Active Studies" figure; it shows "-" until its feed has loaded.
        function readCount(doc) {
            try {
                var el = doc && doc.getElementById('stat-total');
                var txt = el ? el.textContent.trim() : '';
                return /^\d+$/.test(txt) ? parseInt(txt, 10) : null;
            } catch (e) { return null; }
        }

        function watch(getDoc, cleanup) {
            var tries = 0;
            var timer = setInterval(function () {
                tries++;
                var n = readCount(getDoc());
                if (n !== null) { clearInterval(timer); cleanup(); finish(n > 0); }
                else if (tries > 40) { clearInterval(timer); cleanup(); } // about 10 seconds: give up, leave as is
            }, 250);
        }

        var cached = null;
        try { cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { cached = null; }
        if (cached && typeof cached.live === 'boolean') {
            setLive(cached.live);
            if (Date.now() - cached.t < CACHE_MS) return;
        }

        if (page === 'live-research') {
            watch(function () { return document; }, function () { });
            return;
        }

        var frame = document.createElement('iframe');
        frame.src = '/live-research.html';
        frame.setAttribute('aria-hidden', 'true');
        frame.setAttribute('tabindex', '-1');
        frame.title = '';
        frame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden;';
        document.body.appendChild(frame);
        watch(function () { return frame.contentDocument; }, function () { frame.remove(); });
    })();

    const footer = document.getElementById('main-footer');
    if (footer) {
        const year = new Date().getFullYear();
        footer.className = 'py-8 px-4 bg-slate-800 text-white mt-auto border-t border-slate-700';
        footer.innerHTML = `
        <div id="contact" class="max-w-7xl mx-auto">
            <div class="text-center mb-8">
                <h2 class="text-xl font-bold mb-2">Ready to optimise your training or research?</h2>
                <p class="text-slate-400 text-sm">Get in touch to discuss how I can help.</p>
            </div>
            <div class="flex flex-col sm:flex-row gap-4 justify-center mb-8">
                <a href="mailto:LiamTPearson@gmail.com?subject=Website%20Query" class="flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-all shadow-md hover:shadow-blue-500/20">
                    Email Me
                    <svg class="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.8 5.2a2 2 0 002.4 0L21 8"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8V6a2 2 0 012-2h14a2 2 0 012 2v2"></path></svg>
                </a>
                <a href="https://www.linkedin.com/in/liamtp-n/" target="_blank" rel="noopener" class="flex items-center justify-center bg-slate-700 hover:bg-slate-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-all shadow-md border border-slate-600">
                    Connect on LinkedIn
                    <svg class="w-4 h-4 ml-2" fill="currentColor" viewBox="0 0 24 24"><path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.75s.784-1.75 1.75-1.75 1.75.79 1.75 1.75-.783 1.75-1.75 1.75zm13.5 12.268h-3v-5.604c0-3.368-4-3.535-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.766 7 2.062v7.173z"/></svg>
                </a>
                <a href="https://scholar.google.com/citations?user=vXjhLEsAAAAJ&hl=en&oi=ao" target="_blank" rel="noopener" class="flex items-center justify-center bg-slate-700 hover:bg-slate-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-all shadow-md border border-slate-600">
                    Google Scholar
                    <svg class="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path></svg>
                </a>
            </div>
            <div class="pt-6 border-t border-slate-700/50">
                <div class="flex flex-col sm:flex-row justify-between items-center gap-4">
                    <div class="flex flex-wrap justify-center sm:justify-start gap-x-5 gap-y-1 text-xs text-slate-400">
                        ${links.map(l => `<a href="${l.href}" class="hover:text-slate-300 transition-colors">${l.label}</a>`).join('\n                        ')}
                    </div>
                    <div class="text-slate-400 text-xs">
                        &copy; ${year} Dr. Liam T. Pearson-Noseworthy. All rights reserved.
                    </div>
                </div>
            </div>
        </div>`;
    }

    
    
    
    (function initBackToTop() {
        var btt = document.createElement('button');
        btt.id = 'back-to-top';
        btt.setAttribute('aria-label', 'Back to top');
        btt.title = 'Back to top';
        btt.innerHTML = '<svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 15l7-7 7 7"/></svg>';
        document.body.appendChild(btt);

        function checkScroll() {
            if (window.scrollY > 300) {
                btt.classList.add('visible');
            } else {
                btt.classList.remove('visible');
            }
        }

        var bttTick = false;
        window.addEventListener('scroll', function () {
            if (!bttTick) {
                requestAnimationFrame(function () {
                    checkScroll();
                    bttTick = false;
                });
                bttTick = true;
            }
        });
        checkScroll();

        btt.addEventListener('click', function () {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    })();

    
    
    
    (function initSiteSearch() {
        
        var overlay = document.createElement('div');
        overlay.id = 'site-search-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Search site');
        overlay.innerHTML = `
            <div id="site-search-box">
                <div class="site-search-header">
                    <input type="text" id="site-search-input" aria-label="Search site" placeholder="Search pages..." autocomplete="off" />
                    <button type="button" id="site-search-close" aria-label="Close search">&times;</button>
                </div>
                <div id="site-search-results"></div>
                <div class="search-hint">Esc to close &middot; &uarr;&darr; to navigate &middot; Enter to open</div>
            </div>`;
        document.body.appendChild(overlay);

        var input = document.getElementById('site-search-input');
        var closeBtn = document.getElementById('site-search-close');
        var resultsDiv = document.getElementById('site-search-results');
        var searchIndex = null;
        var activeIdx = -1;
        var lastTrigger = null;

        function openSearch(trigger) {
            lastTrigger = trigger || document.activeElement;
            overlay.classList.add('open');
            input.value = '';
            resultsDiv.innerHTML = '';
            activeIdx = -1;
            setTimeout(function () { input.focus(); }, 50);
        }

        function closeSearch() {
            overlay.classList.remove('open');
            activeIdx = -1;
            if (lastTrigger && typeof lastTrigger.focus === 'function') {
                lastTrigger.focus();
            }
            lastTrigger = null;
        }

        if (closeBtn) closeBtn.addEventListener('click', closeSearch);
        var mobileSearchBtn = document.getElementById('mobile-search-btn');
        if (mobileSearchBtn) {
            mobileSearchBtn.addEventListener('click', function () {
                openSearch(mobileSearchBtn);
            });
        }

        
        overlay.addEventListener('click', function (e) {
            if (e.target === overlay) closeSearch();
        });

        
        document.addEventListener('keydown', function (e) {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                openSearch();
            }
            if (e.key === 'Escape' && overlay.classList.contains('open')) {
                closeSearch();
            }
        });

        
        function ensureIndex(cb) {
            if (searchIndex) return cb();
            fetch('/scraper/search-index.json')
                .then(function (r) { return r.json(); })
                .then(function (data) { searchIndex = data; cb(); })
                .catch(function () {
                    resultsDiv.innerHTML = '<p style="padding:1rem;color:#94a3b8;text-align:center;font-size:0.875rem;">Could not load search index.</p>';
                });
        }

        // Escape HTML-special chars before inserting self-authored search-index
        // fields into innerHTML, matching the escaping jobs.html / live-research.html
        // already apply (audit G2). includes.js had no escHtml of its own.
        function escHtml(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        }

        function doSearch(query) {
            if (!searchIndex) return;
            var q = query.toLowerCase().trim();
            if (!q) { resultsDiv.innerHTML = ''; activeIdx = -1; return; }

            var terms = q.split(/\s+/);
            var scored = searchIndex.map(function (item) {
                var haystack = (item.title + ' ' + item.description + ' ' + item.keywords).toLowerCase();
                var score = 0;
                terms.forEach(function (t) {
                    if (haystack.indexOf(t) !== -1) score++;
                    if (item.title.toLowerCase().indexOf(t) !== -1) score += 2; 
                });
                return { item: item, score: score };
            }).filter(function (s) { return s.score > 0; });

            scored.sort(function (a, b) { return b.score - a.score; });

            if (scored.length === 0) {
                resultsDiv.innerHTML = '<p style="padding:1rem;color:#94a3b8;text-align:center;font-size:0.875rem;">No results found.</p>';
                activeIdx = -1;
                return;
            }

            resultsDiv.innerHTML = scored.map(function (s, i) {
                var u = String(s.item.url || ''); if (!/^(\/|https?:|#)/.test(u)) u = '/' + u;   // root-relative, so it works from sub-folder pages too
                return '<a href="' + escHtml(u) + '" class="search-result-item" data-idx="' + i + '">' +
                    '<div class="sr-title">' + escHtml(s.item.title) + '</div>' +
                    '<div class="sr-desc">' + escHtml(s.item.description) + '</div>' +
                    '</a>';
            }).join('');
            activeIdx = -1;
        }

        function highlightResult(idx) {
            var items = resultsDiv.querySelectorAll('.search-result-item');
            items.forEach(function (el) { el.classList.remove('active'); });
            if (idx >= 0 && idx < items.length) {
                items[idx].classList.add('active');
                items[idx].scrollIntoView({ block: 'nearest' });
            }
        }

        input.addEventListener('input', function () {
            ensureIndex(function () { doSearch(input.value); });
        });

        input.addEventListener('keydown', function (e) {
            var items = resultsDiv.querySelectorAll('.search-result-item');
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                activeIdx = Math.min(activeIdx + 1, items.length - 1);
                highlightResult(activeIdx);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                activeIdx = Math.max(activeIdx - 1, 0);
                highlightResult(activeIdx);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (activeIdx >= 0 && items[activeIdx]) {
                    window.location.href = items[activeIdx].href;
                } else if (items.length > 0) {
                    window.location.href = items[0].href;
                }
            }
        });
    })();

    
    
    
    document.querySelectorAll('.animate-fade-in').forEach((el, i) => {
        setTimeout(() => el.classList.add('loaded'), 50 * (i + 1));
    });
})();
