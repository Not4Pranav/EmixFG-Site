/* EmixFG — shared UI helpers (header, mobile menu, copy buttons, toast, scroll reveal) */
(function () {
  'use strict';

  var docEl = document.documentElement;
  docEl.classList.add('js');

  var reducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Header state on scroll ---------------- */
  var header = document.querySelector('[data-header]');
  function syncHeader() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 14);
  }
  syncHeader();
  window.addEventListener('scroll', syncHeader, { passive: true });

  /* ---------------- Mobile menu ---------------- */
  var toggle = document.querySelector('[data-menu-toggle]');
  var menu = document.querySelector('[data-mobile-menu]');
  var menuOpen = false;
  var menuLabel = toggle ? toggle.querySelector('.sr-only') : null;
  var pageRegions = Array.prototype.slice.call(document.querySelectorAll('main, .site-footer'));

  function setPageInert(value) {
    pageRegions.forEach(function (el) {
      if ('inert' in el) el.inert = value;
    });
  }

  function openMenu() {
    if (!menu || !toggle) return;
    menuOpen = true;
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    if (menuLabel) menuLabel.textContent = 'Close menu';
    if (header) header.classList.add('is-menu-open');
    docEl.classList.add('modal-open');
    setPageInert(true);
    var first = menu.querySelector('a, button');
    if (first) first.focus({ preventScroll: true });
  }

  function closeMenu(returnFocus) {
    if (!menu || !toggle) return;
    menuOpen = false;
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (menuLabel) menuLabel.textContent = 'Open menu';
    if (header) header.classList.remove('is-menu-open');
    setPageInert(false);
    if (!document.querySelector('dialog[open]')) docEl.classList.remove('modal-open');
    if (returnFocus) toggle.focus({ preventScroll: true });
  }

  if (menu && toggle) {
    toggle.addEventListener('click', function () {
      if (menuOpen) closeMenu(true);
      else openMenu();
    });
    menu.addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('a')) closeMenu(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && menuOpen) closeMenu(true);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1040 && menuOpen) closeMenu(false);
    });
  }

  /* ---------------- Toast ---------------- */
  var toastEl = document.querySelector('[data-toast]');
  var toastTimer = null;
  var toastHideTimer = null;

  function toast(message) {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    toastEl.textContent = message;
    toastEl.hidden = false;
    window.requestAnimationFrame(function () {
      toastEl.classList.add('is-visible');
    });
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
      toastHideTimer = window.setTimeout(function () {
        toastEl.hidden = true;
      }, 280);
    }, 3000);
  }

  /* ---------------- Clipboard ---------------- */
  function copyText(text) {
    var value = String(text);
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(value).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(value);
        }
      );
    }
    return Promise.resolve(legacyCopy(value));
  }

  function legacyCopy(value) {
    try {
      var area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.left = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.focus();
      area.select();
      area.setSelectionRange(0, value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (err) {
      return false;
    }
  }

  document.addEventListener('click', function (event) {
    var btn = event.target.closest ? event.target.closest('[data-copy]') : null;
    if (!btn) return;
    var value = btn.getAttribute('data-copy') || '';
    if (btn.dataset.copyOriginal === undefined) btn.dataset.copyOriginal = btn.textContent;
    copyText(value).then(function (ok) {
      if (ok) {
        btn.textContent = 'Copied!';
        toast('Copied “' + value + '” to clipboard.');
        window.setTimeout(function () {
          if (btn.isConnected) btn.textContent = btn.dataset.copyOriginal;
        }, 1700);
      } else {
        toast('Could not copy automatically — select and copy it manually.');
      }
    });
  });

  /* ---------------- Scroll reveal ---------------- */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if (revealEls.length) {
    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach(function (el) {
        el.classList.add('is-visible');
      });
    } else {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: '0px 0px -7% 0px', threshold: 0.06 }
      );
      revealEls.forEach(function (el) {
        io.observe(el);
      });
    }
  }

  window.EmixUI = {
    toast: toast,
    copyText: copyText
  };
})();
