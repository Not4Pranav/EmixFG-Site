/* EmixFG — Icon Vault browser: search, category filters, pagination and icon preview */
(function () {
  'use strict';

  var UI = window.EmixUI || {
    toast: function () {},
    copyText: function () {
      return Promise.resolve(false);
    }
  };
  var $ = function (sel, root) {
    return (root || document).querySelector(sel);
  };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  var grid = $('#vault-grid');
  if (!grid) return;

  var catsEl = $('#vault-categories');
  var searchForm = $('[data-vault-search]');
  var input = $('#vault-q');
  var clearBtn = $('[data-vault-clear]');
  var countEl = $('#vault-results-title');
  var pager = $('[data-vault-pager]');
  var emptyEl = $('[data-vault-empty]');
  var emptyText = $('[data-vault-empty-text]');
  var errorEl = $('[data-vault-error]');
  var errorText = $('[data-vault-error-text]');
  var retryBtn = $('[data-vault-retry]');
  var resetBtn = $('[data-vault-reset]');
  var suggestBtns = $$('[data-vault-suggest]');
  var dialog = $('#vault-dialog');

  var PER_PAGE = 48;
  var base = new URL('./', window.location.href);
  var state = { q: '', cat: 'all', page: 1 };
  var data = null;
  var cats = [];
  var flat = [];
  var filtered = [];
  var loadingPromise = null;
  var debounceTimer = null;
  var lastTrigger = null;
  var reducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Helpers ---------------- */
  function normalize(value) {
    return String(value)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function fmt(number) {
    return Number(number).toLocaleString('en-US');
  }

  function countLabel(n, singular, plural) {
    return fmt(n) + ' ' + (n === 1 ? singular : plural || singular + 's');
  }

  function catName(slug) {
    var c = cats.find(function (item) {
      return item.slug === slug;
    });
    return c ? c.name : '';
  }

  /* ---------------- URL state ---------------- */
  function parseParams() {
    var params = new URLSearchParams(window.location.search);
    state.q = (params.get('q') || '').trim();
    state.cat = (params.get('cat') || 'all').toLowerCase();
    var page = parseInt(params.get('page') || '1', 10);
    state.page = Number.isFinite(page) && page > 1 ? page : 1;
  }

  function syncUrl() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.cat !== 'all') params.set('cat', state.cat);
    if (state.page > 1) params.set('page', String(state.page));
    var query = params.toString();
    try {
      window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : ''));
    } catch (err) {
      /* History can be restricted in embedded previews; search still works. */
    }
  }

  function updateClear() {
    if (clearBtn) clearBtn.hidden = !(input && input.value.length);
  }

  /* ---------------- Load & shape the index ---------------- */
  function shapeData(json) {
    if (!json || !Array.isArray(json.categories) || !Array.isArray(json.items) || !json.items.length) {
      throw new Error('The vault index is empty or malformed.');
    }
    cats = json.categories.map(function (c) {
      return { slug: c.slug, name: c.name, count: c.count };
    });
    if (!cats.some(function (c) { return c.slug === state.cat; })) state.cat = 'all';

    flat = json.items.map(function (row, index) {
      var cat = cats[row[1]] || { name: '', slug: '' };
      return {
        i: index,
        name: row[0],
        cat: row[1],
        catName: cat.name,
        catSlug: cat.slug,
        sub: row[2] || '',
        path: row[3],
        remote: row[4],
        w: row[5],
        h: row[6],
        search: normalize([row[0], cat.name, row[2] || ''].join(' '))
      };
    });

    data = {
      count: flat.length,
      categories: cats
    };
  }

  function loadIndex() {
    if (loadingPromise) return loadingPromise;

    errorEl.hidden = true;
    emptyEl.hidden = true;
    pager.hidden = true;
    pager.innerHTML = '';
    grid.setAttribute('aria-busy', 'true');
    grid.innerHTML = '';
    countEl.textContent = 'Loading the vault…';

    loadingPromise = fetch(new URL('vault-index.json', base))
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        shapeData(json);
        loadingPromise = null;
        grid.setAttribute('aria-busy', 'false');
        renderCats();
        apply();
      })
      .catch(function (err) {
        loadingPromise = null;
        data = null;
        grid.setAttribute('aria-busy', 'false');
        grid.innerHTML = '';
        countEl.textContent = 'Vault unavailable';
        errorText.textContent =
          'The icon index could not be loaded (' +
          (err && err.message ? err.message : 'network error') +
          '). Try again, or browse the full library on ccLeaf.';
        errorEl.hidden = false;
      });

    return loadingPromise;
  }

  /* ---------------- Search & filter ---------------- */
  function computeFiltered() {
    var tokens = normalize(state.q).split(' ').filter(Boolean);
    var catIndex = state.cat === 'all'
      ? -1
      : cats.findIndex(function (c) {
          return c.slug === state.cat;
        });

    filtered = flat.filter(function (item) {
      if (catIndex >= 0 && item.cat !== catIndex) return false;
      if (tokens.length) {
        for (var i = 0; i < tokens.length; i++) {
          if (item.search.indexOf(tokens[i]) === -1) return false;
        }
      }
      return true;
    });
  }

  function apply() {
    if (!data) return;

    computeFiltered();
    var total = filtered.length;
    var pages = Math.max(1, Math.ceil(total / PER_PAGE));
    if (state.page > pages) state.page = pages;
    if (state.page < 1) state.page = 1;

    var start = (state.page - 1) * PER_PAGE;
    var end = Math.min(start + PER_PAGE, total);

    grid.innerHTML = '';
    emptyEl.hidden = true;
    grid.setAttribute('aria-busy', 'false');

    countEl.textContent = '';
    if (!total) {
      countEl.textContent = 'No icons found';
      emptyText.textContent = state.q
        ? 'Nothing matched “' + state.q + '”' +
          (state.cat !== 'all' ? ' in ' + catName(state.cat) : '') +
          '. Try a shorter word, a different spelling, or browse a category.'
        : 'This category is empty right now. Try another category.';
      emptyEl.hidden = false;
      pager.hidden = true;
      pager.innerHTML = '';
      syncUrl();
      return;
    }

    countEl.appendChild(
      document.createTextNode(
        'Showing ' + fmt(start + 1) + '–' + fmt(end) + ' of ' + countLabel(total, 'icon') + ' '
      )
    );
    var scope = document.createElement('span');
    if (state.q && state.cat !== 'all') {
      scope.textContent = 'in ' + catName(state.cat) + ' for “' + state.q + '”';
    } else if (state.q) {
      scope.textContent = 'for “' + state.q + '”';
    } else if (state.cat !== 'all') {
      scope.textContent = 'in ' + catName(state.cat);
    } else {
      scope.textContent = 'in the library';
    }
    countEl.appendChild(scope);

    var frag = document.createDocumentFragment();
    for (var i = start; i < end; i++) {
      frag.appendChild(buildCard(filtered[i]));
    }
    grid.appendChild(frag);

    renderPager(pages);
    syncUrl();
  }

  /* ---------------- Category chips ---------------- */
  function renderCats() {
    if (!catsEl) return;
    catsEl.innerHTML = '';

    var addChip = function (slug, name, count) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vault-chip' + (state.cat === slug ? ' is-active' : '');
      btn.setAttribute('data-cat', slug);
      btn.setAttribute('aria-pressed', state.cat === slug ? 'true' : 'false');
      btn.appendChild(document.createTextNode(name + ' '));
      var span = document.createElement('span');
      span.textContent = fmt(count);
      btn.appendChild(span);
      btn.addEventListener('click', function () {
        setCategory(slug);
      });
      catsEl.appendChild(btn);
    };

    addChip('all', 'All', data.count);
    cats.forEach(function (c) {
      addChip(c.slug, c.name, c.count);
    });
  }

  function setCategory(slug) {
    state.cat = slug === 'all' || cats.some(function (c) { return c.slug === slug; }) ? slug : 'all';
    state.page = 1;
    renderCats();
    apply();
  }

  function runSearch() {
    state.q = input ? input.value.trim() : '';
    state.page = 1;
    syncUrl();
    if (data) apply();
    else if (!loadingPromise) loadIndex();
  }

  function setQuery(value) {
    if (input) input.value = value;
    updateClear();
    state.q = value.trim();
    state.page = 1;
    if (state.cat !== 'all') {
      state.cat = 'all';
      if (data) renderCats();
    }
    apply();
  }

  /* ---------------- Cards ---------------- */
  function buildCard(item) {
    var li = document.createElement('li');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vault-card';
    btn.setAttribute(
      'aria-label',
      'Open ' + item.name + ' from ' + item.catName + (item.sub ? ', ' + item.sub : '')
    );

    var art = document.createElement('span');
    art.className = 'vault-card-art';
    var img = document.createElement('img');
    img.alt = '';
    img.width = 640;
    img.height = 640;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = new URL(item.path, base).href;
    img.addEventListener('error', function () {
      if (!img.dataset.fallback) {
        img.dataset.fallback = '1';
        img.src = item.remote;
      }
    });
    art.appendChild(img);

    var name = document.createElement('span');
    name.className = 'vault-card-name';
    name.textContent = item.name;

    var sub = document.createElement('span');
    sub.className = 'vault-card-sub';
    sub.textContent = item.sub ? item.catName + ' · ' + item.sub : item.catName;

    btn.append(art, name, sub);
    btn.addEventListener('click', function () {
      openDialog(item, btn);
    });
    li.appendChild(btn);
    return li;
  }

  /* ---------------- Pagination ---------------- */
  function pageList(current, pages) {
    if (pages <= 7) {
      return Array.from({ length: pages }, function (_, i) {
        return i + 1;
      });
    }
    if (current <= 4) return [1, 2, 3, 4, 5, '…', pages];
    if (current >= pages - 3) return [1, '…', pages - 4, pages - 3, pages - 2, pages - 1, pages];
    return [1, '…', current - 1, current, current + 1, '…', pages];
  }

  function renderPager(pages) {
    if (!pager) return;
    pager.innerHTML = '';
    if (pages <= 1) {
      pager.hidden = true;
      return;
    }
    pager.hidden = false;

    var addButton = function (label, page, opts) {
      opts = opts || {};
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'page-btn' + (opts.current ? ' is-current' : '');
      btn.textContent = label;
      if (opts.ariaLabel) btn.setAttribute('aria-label', opts.ariaLabel);
      if (opts.current) btn.setAttribute('aria-current', 'page');
      if (opts.disabled) btn.disabled = true;
      btn.addEventListener('click', function () {
        goToPage(page);
      });
      pager.appendChild(btn);
    };

    addButton('← Prev', state.page - 1, {
      disabled: state.page === 1,
      ariaLabel: 'Previous page'
    });

    pageList(state.page, pages).forEach(function (p) {
      if (p === '…') {
        var gap = document.createElement('span');
        gap.className = 'page-gap';
        gap.setAttribute('aria-hidden', 'true');
        gap.textContent = '…';
        pager.appendChild(gap);
      } else {
        addButton(String(p), p, {
          current: p === state.page,
          ariaLabel: (p === state.page ? 'Current page, page ' : 'Page ') + p
        });
      }
    });

    addButton('Next →', state.page + 1, {
      disabled: state.page === pages,
      ariaLabel: 'Next page'
    });
  }

  function goToPage(page) {
    state.page = page;
    syncUrl();
    apply();
    var toolbar = $('.vault-toolbar');
    if (toolbar) {
      toolbar.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    }
    var firstCard = grid.querySelector('.vault-card');
    if (firstCard) firstCard.focus({ preventScroll: true });
  }

  /* ---------------- Icon dialog ---------------- */
  function openDialog(item, trigger) {
    if (!dialog || typeof dialog.showModal !== 'function') {
      window.open(new URL(item.path, base).href, '_blank', 'noopener');
      return;
    }
    lastTrigger = trigger;
    var localUrl = new URL(item.path, base).href;

    var img = $('[data-vd-img]', dialog);
    var download = $('[data-vd-download]', dialog);
    var remote = $('[data-vd-remote]', dialog);
    var copyBtn = $('[data-vd-copy]', dialog);

    img.dataset.fallback = '';
    img.alt = item.name + ' Minecraft icon';
    img.onerror = function () {
      if (!img.dataset.fallback) {
        img.dataset.fallback = '1';
        img.src = item.remote;
        if (download) {
          download.href = item.remote;
          download.removeAttribute('download');
        }
      }
    };
    img.src = localUrl;

    $('[data-vd-path]', dialog).textContent = item.sub
      ? item.catName + ' / ' + item.sub
      : item.catName;
    $('[data-vd-title]', dialog).textContent = item.name;

    var meta = 'Hosted WebP icon';
    if (item.w && item.h) meta += ' · source ' + item.w + ' × ' + item.h;
    $('[data-vd-meta]', dialog).textContent = meta;

    if (download) {
      download.href = localUrl;
      download.setAttribute(
        'download',
        (item.name.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'icon') +
          '.webp'
      );
    }
    if (remote) remote.href = item.remote;
    if (copyBtn) copyBtn.dataset.url = localUrl;

    dialog.showModal();
    document.documentElement.classList.add('modal-open');
    var closeBtn = $('[data-vd-close]', dialog);
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  if (dialog) {
    var closeDialog = function () {
      if (dialog.open) dialog.close();
    };
    var vdClose = $('[data-vd-close]', dialog);
    if (vdClose) vdClose.addEventListener('click', closeDialog);
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeDialog();
    });
    dialog.addEventListener('close', function () {
      if (!$('[data-mobile-menu]:not([hidden])')) {
        document.documentElement.classList.remove('modal-open');
      }
      if (lastTrigger && lastTrigger.isConnected) lastTrigger.focus({ preventScroll: true });
    });
    var vdCopy = $('[data-vd-copy]', dialog);
    if (vdCopy) {
      vdCopy.addEventListener('click', function () {
        UI.copyText(vdCopy.dataset.url || '').then(function (ok) {
          UI.toast(ok ? 'Image link copied.' : 'Could not copy the link.');
        });
      });
    }
  }

  /* ---------------- Events ---------------- */
  if (input) {
    input.addEventListener('input', function () {
      updateClear();
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(runSearch, 110);
    });
    input.addEventListener('search', function () {
      updateClear();
      runSearch();
    });
  }

  if (searchForm) {
    searchForm.addEventListener('submit', function (event) {
      event.preventDefault();
      window.clearTimeout(debounceTimer);
      runSearch();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      if (input) {
        input.value = '';
        input.focus();
      }
      updateClear();
      state.q = '';
      state.page = 1;
      syncUrl();
      if (data) apply();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      state.q = '';
      state.cat = 'all';
      state.page = 1;
      if (input) input.value = '';
      updateClear();
      if (data) {
        renderCats();
        apply();
      }
      if (input) input.focus();
    });
  }

  suggestBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var value = btn.getAttribute('data-vault-suggest') || '';
      setQuery(value);
      if (input) input.focus();
    });
  });

  if (retryBtn) {
    retryBtn.addEventListener('click', function () {
      loadIndex();
    });
  }

  document.addEventListener('keydown', function (event) {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    var target = event.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
    if (dialog && dialog.open) return;
    if (input) {
      event.preventDefault();
      input.focus();
      input.select();
    }
  });

  /* ---------------- Start ---------------- */
  parseParams();
  if (input) input.value = state.q;
  updateClear();
  loadIndex();
})();
