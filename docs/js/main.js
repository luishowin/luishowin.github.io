/* Luis Howin: shared page behaviour.
   Zero dependencies. Everything degrades gracefully:
   no JS => content simply renders without reveal animation,
   and the mobile nav falls back to a plain disclosure panel. */
(function () {
    'use strict';

    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ── Mobile navigation disclosure ─────────────────────────── */
    var nav = document.querySelector('.nav');
    if (nav) {
        var toggle = nav.querySelector('.nav__toggle');
        var panel = nav.querySelector('.nav__panel');

        var setOpen = function (open) {
            nav.classList.toggle('is-open', open);
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            document.body.classList.toggle('nav-open', open);
        };

        if (toggle && panel) {
            toggle.addEventListener('click', function () {
                var open = !nav.classList.contains('is-open');
                setOpen(open);
                /* Move focus into the menu on open so keyboard and
                   screen-reader users start at the first link; the
                   close path always returns focus to the trigger. */
                if (open) {
                    var first = panel.querySelector('a');
                    if (first) { first.focus({ preventScroll: true }); }
                }
            });

            /* Close when a panel link is followed */
            nav.addEventListener('click', function (e) {
                if (e.target.closest('.nav__panel a')) {
                    setOpen(false);
                    toggle.focus({ preventScroll: true });
                }
            });

            document.addEventListener('keydown', function (e) {
                if (!nav.classList.contains('is-open')) return;

                if (e.key === 'Escape') {
                    setOpen(false);
                    toggle.focus();
                    return;
                }

                /* Focus trap: cycle between the trigger and the
                   panel links while the menu is open. */
                if (e.key === 'Tab') {
                    var focusables = [toggle].concat(
                        Array.prototype.slice.call(panel.querySelectorAll('a'))
                    );
                    var first = focusables[0];
                    var last = focusables[focusables.length - 1];
                    var active = document.activeElement;

                    if (e.shiftKey && (active === first || !nav.contains(active))) {
                        e.preventDefault();
                        last.focus();
                    } else if (!e.shiftKey && active === last) {
                        e.preventDefault();
                        first.focus();
                    }
                }
            });

            /* If the viewport grows past the mobile breakpoint while
               the menu is open, close it so it can never linger as an
               invisible overlay over the desktop nav. */
            var desktop = window.matchMedia('(min-width: 641px)');
            var onDesktop = function (mq) {
                if (mq.matches) { setOpen(false); }
            };
            if (desktop.addEventListener) { desktop.addEventListener('change', onDesktop); }
            else if (desktop.addListener) { desktop.addListener(onDesktop); }
        }

        /* Keep the sticky bar honest about its own state (no shadow,
           just a hairline that appears once content scrolls under). */
        var onScroll = function () {
            nav.classList.toggle('is-scrolled', window.scrollY > 8);
        };
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
    }

    /* ── Click to copy ([data-copy]) ──────────────────────────
       Copies the attribute's value, swaps the label to "Copied"
       for a moment and announces it through a polite live region.
       Falls back to execCommand where the async Clipboard API is
       unavailable (older browsers, non-secure origins). */
    var legacyCopy = function (text) {
        return new Promise(function (resolve, reject) {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
            document.body.removeChild(ta);
            if (ok) { resolve(); } else { reject(); }
        });
    };
    var copyText = function (text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text)
                .catch(function () { return legacyCopy(text); });
        }
        return legacyCopy(text);
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function (btn) {
        var label = btn.querySelector('.copy-btn__label') || btn;
        var original = label.textContent;
        var status = document.querySelector('[data-copy-status]');
        var timer;
        btn.addEventListener('click', function () {
            var value = btn.getAttribute('data-copy');
            /* Hold the width so the shorter label doesn't jolt the row */
            btn.style.minWidth = btn.offsetWidth + 'px';
            copyText(value).then(function () {
                label.textContent = 'Copied to clipboard';
                btn.classList.add('is-copied');
                if (status) { status.textContent = value + ' copied to clipboard'; }
            }, function () {
                label.textContent = value;
                if (status) { status.textContent = 'Copy failed. The address is ' + value; }
            });
            clearTimeout(timer);
            timer = setTimeout(function () {
                label.textContent = original;
                btn.classList.remove('is-copied');
                btn.style.minWidth = '';
                if (status) { status.textContent = ''; }
            }, 2200);
        });
    });

    /* ── Reveal on enter ──────────────────────────────────────── */
    var revealed = document.querySelectorAll('[data-reveal]');
    if (!revealed.length) return;

    if (reduceMotion || !('IntersectionObserver' in window)) {
        revealed.forEach(function (el) { el.classList.add('is-revealed'); });
        return;
    }

    /* Stagger siblings that share a [data-reveal-group] parent. */
    var groups = new Map();
    revealed.forEach(function (el) {
        var g = el.closest('[data-reveal-group]');
        if (!g) return;
        var n = groups.get(g) || 0;
        el.style.setProperty('--reveal-delay', Math.min(n * 70, 420) + 'ms');
        groups.set(g, n + 1);
    });

    var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-revealed');
                io.unobserve(entry.target);
            }
        });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });

    Array.prototype.forEach.call(revealed, function (el) { io.observe(el); });

    /* ── Scroll-spy for the primary nav (index only) ──────────── */
    var sections = document.querySelectorAll('main section[id]');
    var links = document.querySelectorAll('.nav__links a[href^="#"]');
    if (!sections.length || !links.length) return;

    var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            var id = '#' + entry.target.id;
            Array.prototype.forEach.call(links, function (link) {
                var active = link.getAttribute('href') === id;
                link.classList.toggle('is-active', active);
                if (active) { link.setAttribute('aria-current', 'true'); }
                else { link.removeAttribute('aria-current'); }
            });
        });
    }, { rootMargin: '-40% 0px -55% 0px' });

    Array.prototype.forEach.call(sections, function (s) { spy.observe(s); });
})();
