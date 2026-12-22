/* EnglishAngel — navegacion compartida (2026-07-26)
   UN solo archivo controla los enlaces de modo de TODAS las paginas de tema.
   build.py lo genera desde /contenido (lista de temas con fluidez incrustada abajo),
   igual que hace con los demas artefactos: contenido = datos.

   Por que hace falta la lista: las paginas ya publicadas llevan incrustado el
   window.SEQUENCE_DATA de cuando se generaron, anterior al bloque fases.fluency.
   Por eso no se puede deducir de la propia pagina. Igual se comprueba SEQUENCE_DATA
   para que las paginas nuevas funcionen aunque la lista se quede corta.

   Idempotente: no duplica un enlace que ya exista. Si este archivo faltara,
   la pagina sigue funcionando exactamente igual que antes.

   Para añadir un modo nuevo (ej. Games) en TODO el sitio: se edita SOLO este archivo. */
(function () {
  var CON_FLUIDEZ = ["b1-adverbs-01", "b1-conditionals-0-1-2-01", "b1-gerund-vs-infinitive-01", "b1-passive-voice-01", "b1-present-perfect-bucket-list-01", "b1-present-perfect-continuous-01", "b1-present-perfect-ever-experiences-01", "b1-present-perfect-vs-past-simple-01", "b1-review-grand-01", "b1-used-to-01", "b1-will-vs-going-to-01", "b2-causative-01", "b2-idioms-money-01", "b2-idioms-time-effort-01", "b2-linkers-01", "b2-mixed-conditionals-01", "b2-modals-deduction-past-01", "b2-modals-deduction-present-01", "b2-modals-obligation-past-01", "b2-phrasal-verbs-down-01", "b2-phrasal-verbs-get-01", "b2-phrasal-verbs-on-off-01", "b2-phrasal-verbs-out-01", "b2-phrasal-verbs-up-01", "b2-relative-clauses-01", "b2-reported-speech-01", "b2-third-conditional-01", "b2-wish-if-only-01", "c1-advanced-passive-01", "c1-cleft-sentences-01", "c1-ellipsis-substitution-01", "c1-emphatic-structures-01", "c1-future-in-the-past-01", "c1-gerund-clauses-subject-01", "c1-inversion-01", "c1-participle-clauses-01", "c1-register-style-01", "c1-subjunctive-01", "c1-would-rather-prefer-01"];

  function init() {
    var D = window.SEQUENCE_DATA;
    if (!D || !D.id) return;
    var mb = document.querySelector('.modebar') || document.querySelector('.modebar-fixed');
    if (!mb) return;

    var isEs = (D.id && D.id.indexOf('es-') === 0) || D.idioma === 'es';
    var tieneFluidez = (D.fases && D.fases.fluency) ||
      CON_FLUIDEZ.indexOf(D.id) !== -1;
    var modos = [];
    if (tieneFluidez) modos.push([isEs ? '🗣 Fluidez' : '🗣 Fluency', '../fluency/']);
    var yaTieneJuegos = false;
    var links = mb.querySelectorAll('a');
    for (var j = 0; j < links.length; j++) {
      var txt = links[j].textContent || '';
      var hr = links[j].getAttribute('href') || '';
      if (/juegos|games/i.test(txt) || /ludoteca|juegos/i.test(hr)) {
        yaTieneJuegos = true;
        break;
      }
    }
    if (!yaTieneJuegos) {
      modos.push([isEs ? '🎮 Juegos' : '🎮 Games', '../juegos/']);
    }

    var urlTok = '';
    try {
      var qp = new URLSearchParams(window.location.search || '');
      urlTok = qp.get('t') || qp.get('token') || '';
    } catch (_) {}
    function withTok(u) {
      if (!urlTok || !u || u.charAt(0) === '#') return u;
      if (/[?&]t=/.test(u)) return u;
      return u + (u.indexOf('?') === -1 ? '?' : '&') + 't=' + encodeURIComponent(urlTok);
    }

    modos.forEach(function (m) {
      var destino = m[1] + D.id + '.html';
      if (mb.querySelector('a[href^="' + destino + '"]')) return;
      var a = document.createElement('a');
      a.textContent = m[0];
      a.href = withTok(destino);
      mb.appendChild(a);
    });

    if (!isEs && !mb.querySelector('a[href*="pronunciacion.html"]')) {
      var labA = document.createElement('a');
      labA.textContent = '🎙️ Pronunciation Lab';
      labA.href = withTok('../pronunciacion.html?tema=' + encodeURIComponent(D.id));
      labA.className = 'ea-pdf-mode';
      mb.appendChild(labA);
    }

    if (urlTok) {
      var allLinks = mb.querySelectorAll('a[href]');
      for (var k = 0; k < allLinks.length; k++) {
        var curHref = allLinks[k].getAttribute('href');
        if (curHref && curHref.charAt(0) !== '#') {
          allLinks[k].setAttribute('href', withTok(curHref));
        }
      }
    }

    wirePdfDownload(D, mb, isEs);
    wirePhoneticsBank(D, isEs);
    wireAuroraMethod(D, isEs);
  }

  function wireAuroraMethod(D, isEs) {
    if (isEs || !D || !D.id) return;
    if (window.EAAuroraMethod) {
      window.EAAuroraMethod.mount({ topicId: D.id, basePath: '../' });
      return;
    }
    var s = document.createElement('script');
    s.src = '../js/ea-aurora-method.js?v=20261222b';
    s.async = true;
    s.onload = function () {
      if (window.EAAuroraMethod) window.EAAuroraMethod.mount({ topicId: D.id, basePath: '../' });
    };
    document.head.appendChild(s);
  }

  function wirePhoneticsBank(D, isEs) {
    if (isEs) return;
    if (!document.querySelector('.audio-box')) return;
    if (window.EAPhonetics) {
      window.EAPhonetics.mountOnPracticePage(D);
      return;
    }
    var s = document.createElement('script');
    s.src = '../js/ea-phonetics.js';
    s.async = true;
    s.onload = function () {
      if (window.EAPhonetics) window.EAPhonetics.mountOnPracticePage(D);
    };
    document.head.appendChild(s);
  }

  var _pdfScriptPromise = null;
  function loadEaPdf() {
    if (window.EAPdf) return Promise.resolve(window.EAPdf);
    if (_pdfScriptPromise) return _pdfScriptPromise;
    _pdfScriptPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = '../js/ea-pdf.js';
      s.async = true;
      s.onload = function () {
        if (window.EAPdf) resolve(window.EAPdf);
        else reject(new Error('EAPdf not found'));
      };
      s.onerror = function () {
        _pdfScriptPromise = null;
        reject(new Error('Failed to load ea-pdf.js'));
      };
      document.head.appendChild(s);
    });
    return _pdfScriptPromise;
  }

  function injectPdfStyles() {
    if (document.getElementById('ea-pdf-nav-style')) return;
    var st = document.createElement('style');
    st.id = 'ea-pdf-nav-style';
    st.textContent =
      '.modebar,.modebar-fixed{flex-wrap:wrap}' +
      '.modebar{gap:6px}' +
      '.modebar a{padding:4px 9px;letter-spacing:.04em;font-size:10.5px;white-space:nowrap}' +
      '@media (pointer:coarse){.modebar a{display:inline-flex;align-items:center;min-block-size:36px}}' +
      '.modebar a.ea-pdf-mode,.modebar-fixed a.ea-pdf-mode{border-color:#C9962F;color:#1B2A41;font-weight:600;background:#FAF6EE}' +
      '.modebar a.ea-pdf-mode:hover,.modebar-fixed a.ea-pdf-mode:hover{background:#1B2A41;color:#fff;border-color:#1B2A41}' +
      'html.ea-exam-page{scroll-padding-bottom:calc(var(--ea-bar-h,180px) + 16px)}' +
      'html.ea-exam-page .wrap{padding-bottom:calc(var(--ea-bar-h,180px) + 28px)}' +
      'html.ea-exam-page .bar{z-index:40;padding-bottom:max(14px,env(safe-area-inset-bottom,0px))}' +
      'html.ea-exam-page #app > .base{background:#fff;border:1px solid var(--line,#DCE0D9);border-left:4px solid var(--teal,#0F4C5C);border-radius:8px;padding:16px 18px;margin:12px 0 16px;line-height:1.65}' +
      '.ea-pdf-fab{position:fixed;right:18px;bottom:18px;z-index:90;display:inline-flex;align-items:center;gap:6px;' +
      'font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:11.5px;font-weight:600;letter-spacing:.08em;' +
      'text-transform:uppercase;color:#fff;background:#1B2A41;border:1.5px solid #C9962F;border-radius:999px;' +
      'padding:9px 15px;cursor:pointer;box-shadow:0 6px 18px rgba(27,42,65,.22);transition:transform .15s,background .15s,opacity .2s}' +
      '.ea-pdf-fab:hover{background:#B23A2E;border-color:#B23A2E;transform:translateY(-2px)}' +
      '.ea-pdf-fab:disabled{opacity:.7;cursor:wait;transform:none}' +
      '.ea-pdf-fab.in-deck{bottom:44px;opacity:.65}' +
      '.ea-pdf-fab.in-deck:hover{opacity:1}' +
      '@media print{.ea-pdf-fab,.ea-pdf-mode{display:none!important}}';
    document.head.appendChild(st);
  }

  function syncExamBarClearance() {
    var root = document.documentElement;
    root.classList.add('ea-exam-page');
    var bar = document.getElementById('bar');
    if (!bar) return;
    function update() {
      var h = Math.ceil(bar.getBoundingClientRect().height || bar.offsetHeight || 80);
      root.style.setProperty('--ea-bar-h', h + 'px');
    }
    update();
    if (typeof ResizeObserver === 'function') {
      try { new ResizeObserver(update).observe(bar); } catch (_) {}
    }
    window.addEventListener('resize', update);
    bar.addEventListener('click', function () { setTimeout(update, 60); });
  }

  function wirePdfDownload(D, mb, isEs) {
    injectPdfStyles();
    var isExam = /\/evaluacion\//i.test(window.location.pathname || '');
    var isDeck = !!document.querySelector('.deck');
    if (isExam) syncExamBarClearance();
    var defaultLabel = isEs ? '⬇ Descargar PDF' : '⬇ Download PDF';
    var shortLabel = '⬇ PDF';
    var busyLabel = isEs ? '⏳ Generando...' : '⏳ Building...';
    var doneLabel = isEs ? '✓ PDF listo' : '✓ PDF saved';

    var triggers = [];
    var busy = false;

    function triggerDownload(overrideIncludeAnswers) {
      if (busy) return;
      busy = true;
      triggers.forEach(function (el) {
        el.setAttribute('data-orig', el.textContent);
        el.textContent = el.classList.contains('ea-pdf-fab') ? busyLabel : '⏳ PDF';
        if (el.tagName === 'BUTTON') el.disabled = true;
      });
      var includeAnswers = typeof overrideIncludeAnswers === 'boolean'
        ? overrideIncludeAnswers
        : !isExam;

      loadEaPdf()
        .then(function (api) { return api.downloadPdf(D, { includeAnswers: includeAnswers }); })
        .then(function () {
          triggers.forEach(function (el) {
            el.textContent = el.classList.contains('ea-pdf-fab') ? doneLabel : '✓ PDF';
          });
          setTimeout(restore, 1800);
        })
        .catch(function () {
          restore();
        });
    }

    function restore() {
      busy = false;
      triggers.forEach(function (el) {
        var orig = el.getAttribute('data-orig');
        if (orig) el.textContent = orig;
        if (el.tagName === 'BUTTON') el.disabled = false;
      });
    }

    // 1. Pill inside modebar
    if (!mb.querySelector('.ea-pdf-mode')) {
      var a = document.createElement('a');
      a.href = '#download-pdf';
      a.className = 'ea-pdf-mode';
      a.textContent = shortLabel;
      a.title = isExam
        ? (isEs ? 'Descargar evaluación en PDF (sin respuestas)' : 'Download test as PDF (without answers)')
        : (isEs ? 'Descargar esta lección en PDF (1 clic)' : 'Download this lesson as PDF (1 click)');
      a.addEventListener('click', function (e) {
        e.preventDefault();
        triggerDownload();
      });
      mb.appendChild(a);
      triggers.push(a);
    }

    // 2. Floating Download PDF button (skip on exams where the fixed bottom .bar owns the bottom strip)
    if (!isExam && !document.querySelector('.ea-pdf-fab')) {
      var fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'ea-pdf-fab' + (isDeck ? ' in-deck' : '');
      fab.textContent = defaultLabel;
      fab.title = isEs ? 'Descargar ficha completa en PDF' : 'Download complete worksheet PDF';
      fab.addEventListener('click', function () {
        triggerDownload();
      });
      document.body.appendChild(fab);
      triggers.push(fab);
    }

    // 3. Auto-download support via ?pdf=1 (used as file:// fallback or direct PDF links)
    try {
      var params = new URLSearchParams(window.location.search || '');
      if (params.get('pdf') === '1') {
        var wantKey = params.get('key') !== '0';
        setTimeout(function () { triggerDownload(isExam ? false : wantKey); }, 250);
      }
    } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
