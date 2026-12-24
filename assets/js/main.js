/* EmixFG — home page: artwork lightbox, commission brief builder, home Vault mini-search */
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

  /* ======================================================================
     Artwork lightbox
     ====================================================================== */
  var dialog = $('[data-lightbox-dialog]');

  if (dialog && typeof dialog.showModal === 'function') {
    var lbImg = $('[data-lightbox-img]', dialog);
    var lbKind = $('[data-lightbox-kind]', dialog);
    var lbTitle = $('[data-lightbox-title]', dialog);
    var lbCount = $('[data-lightbox-count]', dialog);
    var lbPrev = $('[data-lightbox-prev]', dialog);
    var lbNext = $('[data-lightbox-next]', dialog);
    var lbClose = $('[data-lightbox-close]', dialog);
    var lbMedia = $('.lightbox-media', dialog);
    var lbGroup = [];
    var lbIndex = 0;
    var lbTrigger = null;
    var lbLoadToken = 0;

    var collectGroup = function (name) {
      return $$('[data-lightbox]').filter(function (el) {
        return (el.getAttribute('data-gallery') || 'default') === name;
      });
    };

    var preload = function (trigger) {
      if (!trigger) return;
      var src = trigger.getAttribute('data-full');
      if (!src) return;
      var pre = new Image();
      pre.src = src;
    };

    var renderLightbox = function () {
      var el = lbGroup[lbIndex];
      if (!el) return;
      var title = el.getAttribute('data-title') || 'Artwork';
      var kind = el.getAttribute('data-kind') || 'Artwork';
      var full = el.getAttribute('data-full') || '';
      var alt =
        el.getAttribute('data-alt') || title + ' — ' + kind + ' by EmixFG';

      lbKind.textContent = kind;
      lbTitle.textContent = title;
      lbCount.textContent = lbIndex + 1 + ' / ' + lbGroup.length;

      var multi = lbGroup.length > 1;
      lbPrev.hidden = !multi;
      lbNext.hidden = !multi;

      var token = ++lbLoadToken;
      lbImg.classList.add('is-loading');
      lbImg.alt = alt;
      lbImg.onload = function () {
        if (token === lbLoadToken) lbImg.classList.remove('is-loading');
      };
      lbImg.onerror = function () {
        if (token === lbLoadToken) lbImg.classList.remove('is-loading');
      };
      lbImg.src = full;

      if (multi) {
        preload(lbGroup[(lbIndex - 1 + lbGroup.length) % lbGroup.length]);
        preload(lbGroup[(lbIndex + 1) % lbGroup.length]);
      }
    };

    var stepLightbox = function (delta) {
      if (lbGroup.length < 2) return;
      lbIndex = (lbIndex + delta + lbGroup.length) % lbGroup.length;
      renderLightbox();
    };

    var openLightbox = function (trigger) {
      var name = trigger.getAttribute('data-gallery') || 'default';
      lbGroup = collectGroup(name);
      lbIndex = Math.max(0, lbGroup.indexOf(trigger));
      lbTrigger = trigger;
      renderLightbox();
      dialog.showModal();
      document.documentElement.classList.add('modal-open');
    };

    document.addEventListener('click', function (event) {
      var trigger = event.target.closest ? event.target.closest('[data-lightbox]') : null;
      if (trigger) openLightbox(trigger);
    });

    lbClose.addEventListener('click', function () {
      dialog.close();
    });
    lbPrev.addEventListener('click', function () {
      stepLightbox(-1);
    });
    lbNext.addEventListener('click', function () {
      stepLightbox(1);
    });

    dialog.addEventListener('click', function (event) {
      if (event.target === dialog || event.target === $('.lightbox-shell', dialog)) {
        dialog.close();
      }
    });

    dialog.addEventListener('close', function () {
      if (!$('[data-mobile-menu]:not([hidden])')) {
        document.documentElement.classList.remove('modal-open');
      }
      lbImg.classList.remove('is-loading');
      if (lbTrigger && lbTrigger.isConnected) lbTrigger.focus({ preventScroll: true });
    });

    document.addEventListener('keydown', function (event) {
      if (!dialog.open) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(1);
      }
    });

    // Swipe between artworks on touch screens
    var touchStartX = 0;
    var touchStartY = 0;
    var touching = false;
    lbMedia.addEventListener(
      'touchstart',
      function (event) {
        if (event.touches.length !== 1) return;
        touching = true;
        touchStartX = event.touches[0].clientX;
        touchStartY = event.touches[0].clientY;
      },
      { passive: true }
    );
    lbMedia.addEventListener(
      'touchend',
      function (event) {
        if (!touching) return;
        touching = false;
        var t = event.changedTouches[0];
        var dx = t.clientX - touchStartX;
        var dy = t.clientY - touchStartY;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          stepLightbox(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );
  } else if (dialog) {
    // Very old browsers: open the full-size file in a new tab instead.
    document.addEventListener('click', function (event) {
      var trigger = event.target.closest ? event.target.closest('[data-lightbox]') : null;
      if (trigger) window.open(trigger.getAttribute('data-full'), '_blank', 'noopener');
    });
  }

  /* ======================================================================
     Commission brief builder (client-side only, nothing is stored or sent)
     ====================================================================== */
  var briefForm = $('[data-brief-form]');
  var briefPreview = $('[data-brief-preview]');
  var briefCopy = $('[data-brief-copy]');

  if (briefForm && briefPreview) {
    var ideaField = $('#brief-idea', briefForm);

    var buildBrief = function () {
      var idea = ideaField.value.replace(/\s+/g, ' ').trim();
      var styleEl = briefForm.querySelector('input[name="brief-style"]:checked');
      var style = styleEl ? styleEl.value : 'Standard';
      var extras = $$('input[name="brief-extra"]:checked', briefForm).map(function (el) {
        return el.value;
      });

      var lines = ["Hey EmixFG! I'd like to commission a thumbnail.", ''];
      lines.push('Idea: ' + (idea || "I'll describe my idea in chat."));
      lines.push('Style: ' + style);
      if (extras.length) {
        lines.push('Extras: ' + extras.join(', ') + ' (quoted on Discord)');
      }
      lines.push('Base price: $30 per thumbnail');
      lines.push('');
      lines.push('Sent from emixfg.vercel.app');
      return lines.join('\n');
    };

    var updateBrief = function () {
      briefPreview.textContent = buildBrief();
    };

    briefForm.addEventListener('input', updateBrief);
    briefForm.addEventListener('change', updateBrief);
    updateBrief();

    if (briefCopy) {
      briefCopy.addEventListener('click', function () {
        UI.copyText(buildBrief()).then(function (ok) {
          UI.toast(
            ok
              ? 'Brief copied — paste it in Discord.'
              : 'Could not copy automatically — select the preview text and copy it.'
          );
        });
      });
    }
  }

  /* ======================================================================
     Home Vault mini-search (progressive: picks stay usable before JS/data)
     ====================================================================== */
  var mini = $('[data-vault-mini]');

  if (mini) {
    var miniForm = $('[data-mini-form]', mini);
    var miniInput = $('#mini-vault-q', mini);
    var miniGrid = $('[data-mini-grid]', mini);
    var miniStatus = $('[data-mini-status]', mini);
    var miniDefaultHTML = miniGrid ? miniGrid.innerHTML : '';
    var MINI_LIMIT = 12;
    var miniBase = new URL('./', window.location.href);
    var miniItems = null;
    var miniLoading = null;
    var miniDebounce = null;

    var normalize = function (value) {
      return String(value)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    };
    var fmt = function (number) {
      return Number(number).toLocaleString('en-US');
    };

    var loadMiniIndex = function () {
      if (miniItems) return Promise.resolve(miniItems);
      if (miniLoading) return miniLoading;
      miniStatus.textContent = 'Loading the vault…';
      miniLoading = fetch(new URL('vault-index.json', miniBase))
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (json) {
          var cats = (json.categories || []).map(function (c) {
            return c.name;
          });
          miniItems = (json.items || []).map(function (row) {
            var catName = cats[row[1]] || '';
            return {
              name: row[0],
              path: row[3],
              remote: row[4],
              search: normalize(row[0] + ' ' + catName + ' ' + (row[2] || ''))
            };
          });
          return miniItems;
        })
        .catch(function (err) {
          miniLoading = null;
          throw err;
        });
      return miniLoading;
    };

    var setMiniStatusDefault = function () {
      miniStatus.textContent = '12 picks from ' + (miniItems ? fmt(miniItems.length) : '3,825') + ' icons';
    };

    var renderMini = function (query) {
      if (!miniGrid) return;
      var tokens = normalize(query).split(' ').filter(Boolean);
      if (!tokens.length) {
        miniGrid.innerHTML = miniDefaultHTML;
        setMiniStatusDefault();
        return;
      }
      if (!miniItems) return;

      var matches = miniItems.filter(function (item) {
        return tokens.every(function (token) {
          return item.search.indexOf(token) !== -1;
        });
      });

      miniGrid.innerHTML = '';

      if (!matches.length) {
        var emptyLi = document.createElement('li');
        emptyLi.className = 'mini-empty';
        var strong = document.createElement('strong');
        strong.textContent = 'No matches for “' + query.trim() + '” in the vault.';
        var link = document.createElement('a');
        link.href = 'vault.html?q=' + encodeURIComponent(query.trim());
        link.textContent = 'Open the full vault search →';
        emptyLi.append(strong, link);
        miniGrid.appendChild(emptyLi);
        miniStatus.textContent = '0 matches — try another word or open the full vault.';
        return;
      }

      var shown = matches.slice(0, MINI_LIMIT);
      var frag = document.createDocumentFragment();
      shown.forEach(function (item) {
        var li = document.createElement('li');
        var link = document.createElement('a');
        link.className = 'mini-icon';
        link.href = 'vault.html?q=' + encodeURIComponent(item.name);

        var art = document.createElement('span');
        art.className = 'mini-icon-art';
        var img = document.createElement('img');
        img.alt = '';
        img.width = 64;
        img.height = 64;
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = new URL(item.path, miniBase).href;
        img.addEventListener('error', function () {
          if (!img.dataset.fallback) {
            img.dataset.fallback = '1';
            img.src = item.remote;
          }
        });
        art.appendChild(img);

        var label = document.createElement('span');
        label.textContent = item.name;
        link.append(art, label);
        li.appendChild(link);
        frag.appendChild(li);
      });
      miniGrid.appendChild(frag);
      miniStatus.textContent =
        'Showing ' + shown.length + ' of ' + fmt(matches.length) + ' matching ' +
        (matches.length === 1 ? 'icon' : 'icons');
    };

    var ensureMiniIndex = function () {
      if (miniItems) {
        renderMini(miniInput.value);
        return;
      }
      loadMiniIndex()
        .then(function () {
          renderMini(miniInput.value);
        })
        .catch(function () {
          setMiniStatusDefault();
          if (miniInput.value.trim()) {
            miniStatus.textContent = 'Search opens in the full vault.';
          }
        });
    };

    if (miniForm && miniInput) {
      miniForm.addEventListener('submit', function (event) {
        event.preventDefault();
        var q = miniInput.value.trim();
        window.location.href = 'vault.html' + (q ? '?q=' + encodeURIComponent(q) : '');
      });
      miniInput.addEventListener('focus', ensureMiniIndex, { once: true });
      miniInput.addEventListener('input', function () {
        window.clearTimeout(miniDebounce);
        miniDebounce = window.setTimeout(function () {
          if (miniItems) renderMini(miniInput.value);
        }, 90);
        if (!miniItems) ensureMiniIndex();
      });
    }
  }
})();
