/* ============================================================================
   English Aurora — The Aurora Method (js/ea-aurora-method.js)
   5-Step Star Route:
     1. Entiende  (leccion/{id}.html)
     2. Practica  (preview/{id}.html)
     3. Pronuncia (pronunciacion.html?tema={id})
     4. Juega     (juegos/{id}.html)
     5. Aprueba   (evaluacion/{id}.html)

   - Persists per-star progress cleanly in localStorage (zero PII).
   - Mounts the compact "Ruta de la Estrella" stepper + "← Cielo Aurora" link
     and the bottom "Siguiente paso ->" CTA on every study page.
   - Powers live illuminated stars & constellation progress on index.html.
   ============================================================================ */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'ea_aurora_method_v1';
  var ESSENCE_KEY = 'esenciaAurora';

  var STEPS = [
    {
      key: 'entiende',
      num: 1,
      labelEs: 'Entiende',
      labelEn: 'Understand',
      icon: '📖',
      descEs: 'Descubre la trampa hispanohablante y la regla en contexto.',
      descEn: 'Spot the trap and understand the rule in context.',
      url: function (id, base) { return base + 'leccion/' + id + '.html'; }
    },
    {
      key: 'practica',
      num: 2,
      labelEs: 'Practica',
      labelEn: 'Practice',
      icon: '✏️',
      descEs: 'Resuelve ejercicios progresivos, listening y lectura.',
      descEn: 'Complete guided exercises, listening, and reading.',
      url: function (id, base) { return base + 'preview/' + id + '.html'; }
    },
    {
      key: 'pronuncia',
      num: 3,
      labelEs: 'Pronuncia',
      labelEn: 'Pronounce',
      icon: '🎙️',
      descEs: 'Entrena con voz humanizada, guía de boca y curva espejo.',
      descEn: 'Train with humanized voice, mouth guide, and mirror pitch.',
      url: function (id, base) { return base + 'pronunciacion.html?tema=' + encodeURIComponent(id); }
    },
    {
      key: 'juega',
      num: 4,
      labelEs: 'Juega',
      labelEn: 'Play',
      icon: '🎮',
      descEs: 'Fija el vocabulario y la velocidad mental jugando.',
      descEn: 'Lock in speed and recall with the arcade mission.',
      url: function (id, base) { return base + 'juegos/' + id + '.html'; }
    },
    {
      key: 'aprueba',
      num: 5,
      labelEs: 'Aprueba',
      labelEn: 'Pass',
      icon: '★',
      descEs: 'Supera la evaluación final para iluminar esta estrella.',
      descEn: 'Pass the final assessment to light up this star.',
      url: function (id, base) { return base + 'evaluacion/' + id + '.html'; }
    }
  ];

  function getStore(storageOverride) {
    var st = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st) return {};
    try {
      var raw = st.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveStore(data, storageOverride) {
    var st = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st) return false;
    try {
      st.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (_) {
      return false;
    }
  }

  function addEssence(delta, storageOverride) {
    var st = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!st || !delta) return;
    try {
      var cur = parseInt(st.getItem(ESSENCE_KEY) || '0', 10) || 0;
      st.setItem(ESSENCE_KEY, String(cur + delta));
    } catch (_) {}
  }

  function getTopicProgress(topicId, storageOverride) {
    var store = getStore(storageOverride);
    var rec = (topicId && store[topicId]) ? store[topicId] : {};
    var done = {};
    var count = 0;
    for (var i = 0; i < STEPS.length; i++) {
      var k = STEPS[i].key;
      var isDone = !!rec[k];
      done[k] = isDone;
      if (isDone) count++;
    }
    return {
      topicId: topicId,
      done: done,
      completedCount: count,
      totalSteps: STEPS.length,
      bestScore: typeof rec.bestScore === 'number' ? rec.bestScore : null,
      lit: !!(done.aprueba || count >= 3),
      supernova: !!(count === STEPS.length || (done.aprueba && rec.bestScore >= 85))
    };
  }

  function markStep(topicId, stepKey, opts, storageOverride) {
    if (!topicId || !stepKey) return null;
    opts = opts || {};
    var store = getStore(storageOverride);
    if (!store[topicId] || typeof store[topicId] !== 'object') store[topicId] = {};
    var wasDone = !!store[topicId][stepKey];
    store[topicId][stepKey] = Date.now();
    if (typeof opts.score === 'number' && !isNaN(opts.score)) {
      var prev = typeof store[topicId].bestScore === 'number' ? store[topicId].bestScore : -1;
      if (opts.score > prev) store[topicId].bestScore = Math.round(opts.score);
    }
    saveStore(store, storageOverride);
    if (!wasDone) {
      addEssence(stepKey === 'aprueba' ? 30 : 10, storageOverride);
    }
    return getTopicProgress(topicId, storageOverride);
  }

  /**
   * Returns visual star state for the 2.5D sky canvas ('supernova'|'brillante'|'tenue'|'apagada').
   */
  function getStarVisualState(topicId, storageOverride) {
    var p = getTopicProgress(topicId, storageOverride);
    if (p.supernova) return 'supernova';
    if (p.lit) return 'brillante';
    if (p.completedCount > 0) return 'tenue';
    return 'apagada';
  }

  /**
   * Determines the logical next step in the 5-step Aurora Method.
   */
  function getNextStep(topicId, currentStepKey, storageOverride) {
    var p = getTopicProgress(topicId, storageOverride);
    var curIdx = -1;
    for (var i = 0; i < STEPS.length; i++) {
      if (STEPS[i].key === currentStepKey) { curIdx = i; break; }
    }
    // Prefer the next sequential step after currentStepKey if not yet completed
    for (var j = curIdx + 1; j < STEPS.length; j++) {
      if (!p.done[STEPS[j].key]) return STEPS[j];
    }
    // Otherwise wrap around to any earlier incomplete step
    for (var k = 0; k <= curIdx; k++) {
      if (STEPS[k] && STEPS[k].key !== currentStepKey && !p.done[STEPS[k].key]) {
        return STEPS[k];
      }
    }
    // If current isn't the last step and all are done, still offer the sequential next step
    if (curIdx >= 0 && curIdx < STEPS.length - 1) return STEPS[curIdx + 1];
    return null; // Star completely mastered!
  }

  function getSummary(topicIds, storageOverride) {
    var ids = Array.isArray(topicIds) ? topicIds : Object.keys(getStore(storageOverride));
    var lit = 0, supernova = 0, started = 0, stepsDone = 0;
    for (var i = 0; i < ids.length; i++) {
      var p = getTopicProgress(ids[i], storageOverride);
      stepsDone += p.completedCount;
      if (p.supernova) { supernova++; lit++; started++; }
      else if (p.lit) { lit++; started++; }
      else if (p.completedCount > 0) { started++; }
    }
    return {
      total: ids.length,
      lit: lit,
      supernova: supernova,
      started: started,
      stepsDone: stepsDone
    };
  }

  function detectCurrentStep(pathname) {
    var p = String(pathname || '').toLowerCase();
    if (p.indexOf('/leccion/') !== -1) return 'entiende';
    if (p.indexOf('/preview/') !== -1) return 'practica';
    if (p.indexOf('pronunciacion.html') !== -1) return 'pronuncia';
    if (p.indexOf('/juegos/') !== -1) return 'juega';
    if (p.indexOf('/evaluacion/') !== -1) return 'aprueba';
    return null;
  }

  function injectStyles() {
    if (document.getElementById('ea-aurora-method-css')) return;
    var st = document.createElement('style');
    st.id = 'ea-aurora-method-css';
    st.textContent =
      '.ea-am-bar{position:fixed;bottom:62px;right:18px;top:auto;left:auto;z-index:85;display:flex;align-items:center;gap:7px;flex-wrap:wrap;' +
      'padding:6px 11px;margin:0;background:rgba(255,255,255,.94);backdrop-filter:blur(6px);border:1px solid #D8DAD1;border-left:4px solid #0F4C5C;' +
      'border-radius:10px;font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:11px;box-shadow:0 6px 20px rgba(27,42,65,.14);' +
      'opacity:.84;transition:opacity .25s;max-width:calc(100vw - 36px)}' +
      '.ea-am-bar:hover{opacity:1}' +
      '.ea-am-bar.in-deck{bottom:86px;right:18px;z-index:20;opacity:.72}' +
      '.ea-am-bar.in-deck:hover{opacity:1}' +
      'html.ea-exam-page .ea-am-bar,.ea-am-bar.in-exam{bottom:calc(var(--ea-bar-h,96px) + 12px)}' +
      '.ea-am-sky{display:inline-flex;align-items:center;gap:5px;text-decoration:none;color:#0F4C5C;font-weight:700;' +
      'letter-spacing:.06em;text-transform:uppercase;padding:4px 9px;border-radius:999px;background:#E8F4F5;border:1px solid #BFDDE0}' +
      '.ea-am-sky:hover{background:#0F4C5C;color:#fff;border-color:#0F4C5C}' +
      '.ea-am-sep{color:#C9962F;font-weight:700}' +
      '.ea-am-steps{display:flex;align-items:center;gap:5px;flex-wrap:wrap}' +
      '.ea-am-step{display:inline-flex;align-items:center;gap:4px;text-decoration:none;color:#6B7079;' +
      'padding:4px 9px;border-radius:999px;border:1px solid #D8DAD1;background:#EFF1EC;transition:.15s;white-space:nowrap}' +
      '.ea-am-step:hover{border-color:#1B2A41;color:#1B2A41;background:#fff}' +
      '.ea-am-step.done{border-color:#2f7d4f;color:#2f7d4f;background:#eaf6ef;font-weight:600}' +
      '.ea-am-step.current{border-color:#1B2A41;background:#1B2A41;color:#fff;font-weight:600}' +
      '.ea-am-step.current.done{border-color:#2f7d4f;background:#2f7d4f;color:#fff}' +
      '.ea-am-arrow{color:#B8BEB4;font-size:10px;user-select:none}' +
      '.ea-am-count{margin-left:auto;color:#C9962F;font-weight:700;letter-spacing:.06em}' +
      '.ea-am-next{margin:28px 0 18px;padding:18px 20px;background:linear-gradient(135deg,#1B2A41 0%,#0F4C5C 100%);' +
      'color:#F7F8F5;border-radius:12px;border:1px solid rgba(201,150,47,.45);display:flex;' +
      'justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;box-shadow:0 8px 24px rgba(27,42,65,.14)}' +
      '.ea-am-next-kicker{font-family:"IBM Plex Mono",monospace;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#F2C14E}' +
      '.ea-am-next-title{font-family:"Source Serif 4",Georgia,serif;font-size:19px;font-weight:700;margin:3px 0 4px;color:#fff}' +
      '.ea-am-next-desc{font-family:"IBM Plex Sans",sans-serif;font-size:13.5px;color:#DCE4EA;margin:0}' +
      '.ea-am-next-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
      '.ea-am-cta{font-family:"IBM Plex Mono",monospace;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;' +
      'text-decoration:none;background:#F2C14E;color:#1B2A41;padding:10px 16px;border-radius:8px;transition:.15s;white-space:nowrap}' +
      '.ea-am-cta:hover{background:#fff;transform:translateY(-1px)}' +
      '.ea-am-cta.ghost{background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.28)}' +
      '.ea-am-cta.ghost:hover{background:rgba(255,255,255,.2)}' +
      '@media print{.ea-am-bar,.ea-am-next{display:none!important}}';
    document.head.appendChild(st);
  }

  /**
   * Mounts the 5-step Aurora Method bar + automatic completion hooks + Next Step CTA.
   */
  function mount(opts) {
    opts = opts || {};
    var topicId = opts.topicId;
    if (!topicId) return;
    if (String(topicId).indexOf('es-') === 0) return; // Spanish aurora handled separately

    var currentStep = opts.currentStep || detectCurrentStep(window.location.pathname);
    var base = opts.basePath !== undefined ? opts.basePath : '../';
    var isDeck = !!document.querySelector('.deck');
    var isExam = /\/evaluacion\//i.test(window.location.pathname || '');
    var studentTok = '';
    var studentTarea = '';
    var studentQuery = '';
    try {
      var sp = new URLSearchParams(window.location.search || '');
      studentTok = sp.get('t') || sp.get('token') || sp.get('student') || '';
      studentTarea = sp.get('tarea') || '';
      if (studentTok) {
        try { sessionStorage.setItem('ea_student_token', studentTok); } catch (_) {}
        try { localStorage.setItem('ea_student_token', studentTok); } catch (_) {}
      } else {
        try { studentTok = sessionStorage.getItem('ea_student_token') || localStorage.getItem('ea_student_token') || ''; } catch (_) {}
      }
      if (studentTok) studentQuery = '?t=' + encodeURIComponent(studentTok);
    } catch (_) {}
    function withTok(u, stepKey) {
      if (!studentTok || !u) return u;
      if (stepKey === 'practica') {
        var prac = base + 'aula/ejercicio.html?t=' + encodeURIComponent(studentTok) + '&tema=' + encodeURIComponent(topicId);
        if (studentTarea) prac += '&tarea=' + encodeURIComponent(studentTarea);
        return prac;
      }
      if (/[?&]t=/.test(u)) return u;
      var next = u + (u.indexOf('?') === -1 ? '?' : '&') + 't=' + encodeURIComponent(studentTok);
      if (studentTarea && stepKey === 'aprueba' && !/[?&]tarea=/.test(next)) {
        next += '&tarea=' + encodeURIComponent(studentTarea);
      }
      return next;
    }

    injectStyles();

    var barEl = null;
    var nextEl = null;

    function renderBar() {
      var prog = getTopicProgress(topicId);
      if (!barEl) {
        barEl = document.createElement('nav');
        barEl.className = 'ea-am-bar' + (isDeck ? ' in-deck' : '') + (isExam ? ' in-exam' : '');
        barEl.setAttribute('aria-label', 'Aurora Method — Star Route');
        document.body.appendChild(barEl);
      }
      barEl.innerHTML = '';

      var skyLink = document.createElement('a');
      skyLink.className = 'ea-am-sky';
      skyLink.href = base + 'index.html' + studentQuery;
      skyLink.textContent = '← Aurora Sky';
      barEl.appendChild(skyLink);

      var stepsWrap = document.createElement('div');
      stepsWrap.className = 'ea-am-steps';

      STEPS.forEach(function (st, idx) {
        if (idx > 0) {
          var arr = document.createElement('span');
          arr.className = 'ea-am-arrow';
          arr.textContent = '→';
          stepsWrap.appendChild(arr);
        }
        var a = document.createElement('a');
        var isDone = !!prog.done[st.key];
        var isCur = st.key === currentStep;
        a.className = 'ea-am-step' + (isDone ? ' done' : '') + (isCur ? ' current' : '');
        a.href = withTok(st.url(topicId, base), st.key);
        a.textContent = (isDone ? '✓ ' : (st.num + '. ')) + st.labelEn;
        a.title = st.descEn;
        if (st.key === 'juega') {
          a.addEventListener('click', function () { markStep(topicId, 'juega'); });
        }
        stepsWrap.appendChild(a);
      });
      barEl.appendChild(stepsWrap);

      var cnt = document.createElement('span');
      cnt.className = 'ea-am-count';
      cnt.textContent = (prog.lit ? '★ ' : '☆ ') + prog.completedCount + '/5';
      barEl.appendChild(cnt);
    }

    function renderNextCard() {
      if (isDeck) return; // Slide decks keep clean fullscreen view; stepper bar is at top-left
      var prog = getTopicProgress(topicId);
      var nextStep = getNextStep(topicId, currentStep);
      var container = document.getElementById('app') || document.querySelector('.wrap') || document.body;

      if (!nextEl) {
        nextEl = document.createElement('div');
        nextEl.className = 'ea-am-next';
        container.appendChild(nextEl);
      }

      if (nextStep) {
        nextEl.innerHTML =
          '<div>' +
            '<div class="ea-am-next-kicker">AURORA METHOD · ' + prog.completedCount + '/5 STEPS COMPLETED</div>' +
            '<div class="ea-am-next-title">Next step: ' + nextStep.num + '. ' + nextStep.labelEn + '</div>' +
            '<p class="ea-am-next-desc">' + nextStep.descEn + '</p>' +
          '</div>' +
          '<div class="ea-am-next-actions">' +
            '<a class="ea-am-cta" href="' + withTok(nextStep.url(topicId, base), nextStep.key) + '">' + nextStep.icon + ' ' + nextStep.num + '. ' + nextStep.labelEn + ' →</a>' +
            '<a class="ea-am-cta ghost" href="' + withTok(base + 'herramientas/repaso.html') + '">⚡ Review mistakes</a>' +
          '</div>';
        if (nextStep.key === 'juega') {
          var cta = nextEl.querySelector('.ea-am-cta');
          if (cta) cta.addEventListener('click', function () { markStep(topicId, 'juega'); });
        }
      } else {
        nextEl.innerHTML =
          '<div>' +
            '<div class="ea-am-next-kicker">✦ STAR LIT · 5/5 AURORA METHOD</div>' +
            '<div class="ea-am-next-title">You mastered this star completely!</div>' +
            '<p class="ea-am-next-desc">Return to Aurora Sky to see it shining in your constellation, or review your tricky items.</p>' +
          '</div>' +
          '<div class="ea-am-next-actions">' +
            '<a class="ea-am-cta" href="' + base + 'index.html' + studentQuery + '">✦ Back to Aurora Sky →</a>' +
            '<a class="ea-am-cta ghost" href="' + base + 'herramientas/repaso.html">⚡ Review mistakes</a>' +
          '</div>';
      }
    }

    function refresh() {
      renderBar();
      renderNextCard();
    }

    // ---- Automatic step completion observers ----
    if (currentStep === 'entiende') {
      // Mark "Entiende" after exploring slides for a few seconds or pressing Right Arrow
      var slidesMoved = 0;
      document.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === ' ') {
          slidesMoved++;
          if (slidesMoved >= 2) { markStep(topicId, 'entiende'); refresh(); }
        }
      });
      setTimeout(function () { markStep(topicId, 'entiende'); refresh(); }, 5000);
    }

    if (currentStep === 'practica') {
      var phClicks = 0;
      document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!btn) return;
        var txt = (btn.textContent || '').toLowerCase();
        if (btn.classList.contains('ea-ph-chip') || btn.classList.contains('ea-ph-btn')) {
          phClicks++;
          if (phClicks >= 2) { markStep(topicId, 'pronuncia'); refresh(); }
        } else if (/check|calificar|revisar|comprobar|grade|enviar/i.test(txt)) {
          markStep(topicId, 'practica');
          refresh();
        }
      });
    }

    if (currentStep === 'pronuncia') {
      document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!btn) return;
        if (btn.id === 'btnBankPlay1x' || btn.id === 'btnBankPlaySlow' || btn.id === 'recStudent' || btn.classList.contains('pair-btn')) {
          markStep(topicId, 'pronuncia');
          refresh();
        }
      });
    }

    if (currentStep === 'aprueba') {
      document.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button') : null;
        if (!btn) return;
        var txt = (btn.textContent || '').toLowerCase();
        if (/check|calificar|grade|submit|enviar|evaluar/i.test(txt)) {
          setTimeout(function () {
            // Try reading latest score from Ghost Vault or score text on page
            var score = null;
            try {
              var vaultRaw = localStorage.getItem('ea_ghost_vault');
              if (vaultRaw) {
                var arr = JSON.parse(vaultRaw);
                for (var i = arr.length - 1; i >= 0; i--) {
                  if (arr[i] && arr[i].tema_id === topicId && typeof arr[i].score_pct === 'number') {
                    score = arr[i].score_pct;
                    break;
                  }
                }
              }
            } catch (_) {}
            if (score === null) {
              var m = (document.body.innerText || '').match(/(\d{1,3})\s*%/);
              if (m) score = Math.min(100, parseInt(m[1], 10));
            }
            if (score === null || score >= 75) {
              markStep(topicId, 'aprueba', { score: score !== null ? score : 80 });
            } else {
              // Still record bestScore without falsely marking passed
              var st = getStore();
              if (!st[topicId]) st[topicId] = {};
              if (typeof st[topicId].bestScore !== 'number' || score > st[topicId].bestScore) {
                st[topicId].bestScore = score;
                saveStore(st);
              }
            }
            refresh();
          }, 350);
        }
      });
    }

    refresh();
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    STEPS: STEPS,
    getTopicProgress: getTopicProgress,
    markStep: markStep,
    getStarVisualState: getStarVisualState,
    getNextStep: getNextStep,
    getSummary: getSummary,
    detectCurrentStep: detectCurrentStep,
    mount: mount
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.EAAuroraMethod = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
