/* ============================================================================
   English Aurora — Unified Student Cloud Sync (js/ea-student-sync.js)
   Ensures EVERY exercise completion path (aula/ejercicio.html, preview/*.html,
   evaluacion/*.html, aula/refuerzo.html) reliably:
     1. Resolves the student token (?t= / ?token= / sessionStorage / localStorage)
        without ever corrupting valid 22-char tokens starting with 'T'.
     2. Persists the score to Firestore estudiantes/{token}/resultados via SDK
        (when available) with automatic timeout + REST API fallback, and never
        loses retries if update() is disallowed by security rules.
     3. Marks both the explicit tareaId (if present) AND any matching pending
        task(s) in estudiantes/{token}/tareas for the same temaId as 'hecha'.
     4. Preserves ?t={token} across modebar links and displays clear on-screen
        confirmation with a direct link back to the student's 3D/2.5D Galaxy.
   ============================================================================ */
(function (root) {
  'use strict';

  var PROJECT_ID = 'sanguine-fusion-403621';
  var FB_KEY = 'AIzaSyB3-Zld9m5cskqIj1h3Dmf4qfy52rVtEqM';
  var REST_BASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID + '/databases/(default)/documents';
  var TOKEN_STORAGE_KEY = 'ea_student_token';
  var TOKEN_ALIASES = {
    'TUAFxr6SWGQBN5SYBarq3td2': 'UAFxr6SWGQBN5SYBarq3td',
    'ThDvw4pjkFyrCS6jQYPf7pY': 'hDvw4pjkFyrCS6jQYPf7pY'
  };

  function resolveTokenAlias(tok) {
    if (!tok) return '';
    var clean = String(tok).trim();
    try { clean = decodeURIComponent(clean).trim(); } catch (_) {}
    if (TOKEN_ALIASES[clean]) return TOKEN_ALIASES[clean];
    return clean;
  }

  function getStudentToken(opts) {
    opts = opts || {};
    var search = opts.search !== undefined ? opts.search : (typeof window !== 'undefined' && window.location ? window.location.search : '');
    var fromUrl = '';
    try {
      var params = new URLSearchParams(search || '');
      fromUrl = params.get('t') || params.get('token') || params.get('student') || '';
    } catch (_) {}

    if (fromUrl) {
      var resolved = resolveTokenAlias(fromUrl);
      if (resolved) {
        persistToken(resolved, opts);
        return { token: resolved, source: 'url' };
      }
    }

    var ss = opts.sessionStorage || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    if (ss) {
      try {
        var sTok = ss.getItem(TOKEN_STORAGE_KEY);
        if (sTok) return { token: resolveTokenAlias(sTok), source: 'session' };
      } catch (_) {}
    }

    var ls = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (ls) {
      try {
        var lTok = ls.getItem(TOKEN_STORAGE_KEY);
        if (lTok) return { token: resolveTokenAlias(lTok), source: 'local' };
      } catch (_) {}
    }

    return { token: '', source: 'none' };
  }

  function persistToken(token, opts) {
    opts = opts || {};
    if (!token) return;
    var ss = opts.sessionStorage || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    var ls = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    try { if (ss) ss.setItem(TOKEN_STORAGE_KEY, token); } catch (_) {}
    try { if (ls) ls.setItem(TOKEN_STORAGE_KEY, token); } catch (_) {}
  }

  function clearStoredToken(opts) {
    opts = opts || {};
    var ss = opts.sessionStorage || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    var ls = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    try { if (ss) ss.removeItem(TOKEN_STORAGE_KEY); } catch (_) {}
    try { if (ls) ls.removeItem(TOKEN_STORAGE_KEY); } catch (_) {}
  }

  function getTareaIdFromUrl(search) {
    try {
      var s = search !== undefined ? search : (typeof window !== 'undefined' && window.location ? window.location.search : '');
      var params = new URLSearchParams(s || '');
      return (params.get('tarea') || '').trim();
    } catch (_) {
      return '';
    }
  }

  function withTimeout(promise, ms) {
    var timer = null;
    var timeoutP = new Promise(function (_, reject) {
      timer = setTimeout(function () { reject(new Error('timeout')); }, ms);
    });
    return Promise.race([promise, timeoutP]).then(
      function (val) { if (timer) clearTimeout(timer); return val; },
      function (err) { if (timer) clearTimeout(timer); throw err; }
    );
  }

  function buildRestResultFields(data) {
    var fields = {
      temaId: { stringValue: String(data.temaId || '') },
      tema: { stringValue: String(data.tema || data.temaId || 'Exercise') },
      area: { stringValue: String(data.area || '') },
      nivel: { stringValue: String(data.nivel || '') },
      tipo: { stringValue: String(data.tipo || 'practica') },
      score: { integerValue: String(Math.round(Number(data.score) || 0)) },
      origen: { stringValue: String(data.origen || 'motor') },
      comentario: { stringValue: String(data.comentario || '') },
      fecha: { timestampValue: new Date().toISOString() }
    };
    if (data.tareaId) fields.tareaId = { stringValue: String(data.tareaId) };
    if (typeof data.ok === 'number' && !isNaN(data.ok)) fields.aciertos = { integerValue: String(Math.round(data.ok)) };
    if (typeof data.ans === 'number' && !isNaN(data.ans)) fields.respondidas = { integerValue: String(Math.round(data.ans)) };
    if (typeof data.total === 'number' && !isNaN(data.total)) fields.total_items = { integerValue: String(Math.round(data.total)) };
    if (data.nivel_sugerido) fields.nivel_sugerido = { stringValue: String(data.nivel_sugerido) };
    return { fields: fields };
  }

  function taskMatchesCompletion(task, temaId, submissionTipo) {
    if (!task || task.estado === 'hecha') return false;
    if (!temaId || task.temaId !== temaId) return false;
    var tTipo = String(task.tipo || '').toLowerCase();
    var sTipo = String(submissionTipo || 'practica').toLowerCase();
    if (!tTipo) return true;
    if (sTipo === 'examen') {
      return tTipo === 'examen' || tTipo === 'practica';
    }
    if (sTipo === 'practica' || sTipo === 'tarea' || sTipo === 'libre') {
      return tTipo === 'practica';
    }
    return tTipo === sTipo;
  }

  function parseRestTaskDoc(d) {
    var f = (d && d.fields) || {};
    var nameParts = String((d && d.name) || '').split('/');
    return {
      id: nameParts[nameParts.length - 1] || '',
      temaId: (f.temaId && f.temaId.stringValue) || '',
      tipo: (f.tipo && f.tipo.stringValue) || '',
      estado: (f.estado && f.estado.stringValue) || 'pendiente'
    };
  }

  async function patchTaskDone(token, taskId, opts) {
    opts = opts || {};
    var fetchFn = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    var timeoutMs = opts.timeoutMs || 3500;
    var db = opts.db || null;

    if (db) {
      try {
        await withTimeout(
          db.collection('estudiantes').doc(token).collection('tareas').doc(taskId).update({ estado: 'hecha' }),
          timeoutMs
        );
        return true;
      } catch (_) {}
    }

    if (!fetchFn) return false;
    try {
      var url = REST_BASE + '/estudiantes/' + encodeURIComponent(token) + '/tareas/' + encodeURIComponent(taskId) + '?updateMask.fieldPaths=estado&key=' + FB_KEY;
      var resp = await fetchFn(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { estado: { stringValue: 'hecha' } } })
      });
      return !!(resp && resp.ok);
    } catch (_) {
      return false;
    }
  }

  async function listStudentTasks(token, opts) {
    opts = opts || {};
    var fetchFn = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    var timeoutMs = opts.timeoutMs || 3500;
    var db = opts.db || null;

    if (db) {
      try {
        var snap = await withTimeout(
          db.collection('estudiantes').doc(token).collection('tareas').get(),
          timeoutMs
        );
        if (snap && Array.isArray(snap.docs)) {
          return snap.docs.map(function (d) {
            var data = (typeof d.data === 'function' ? d.data() : d) || {};
            return {
              id: d.id,
              temaId: data.temaId || '',
              tipo: data.tipo || '',
              estado: data.estado || 'pendiente'
            };
          });
        }
      } catch (_) {}
    }

    if (!fetchFn) return [];
    try {
      var url = REST_BASE + '/estudiantes/' + encodeURIComponent(token) + '/tareas?pageSize=300&key=' + FB_KEY;
      var resp = await fetchFn(url);
      if (!resp || !resp.ok) return [];
      var json = await resp.json();
      return (json && Array.isArray(json.documents)) ? json.documents.map(parseRestTaskDoc) : [];
    } catch (_) {
      return [];
    }
  }

  /**
   * Saves a student exercise/exam result to Firestore (SDK with timeout + REST fallback)
   * and marks both the explicit tareaId AND any matching pending task(s) as 'hecha'.
   */
  async function saveResultAndCompleteTasks(opts) {
    opts = opts || {};
    var token = resolveTokenAlias(opts.token);
    if (!token) return { ok: false, error: 'missing_token', tasksCompleted: [] };

    var score = Math.round(Number(opts.score));
    if (isNaN(score) || score < 0) return { ok: false, error: 'invalid_score', tasksCompleted: [] };
    score = Math.min(100, Math.max(0, score));

    var temaId = String(opts.temaId || '').trim();
    var tareaId = String(opts.tareaId || '').trim();
    var tipo = String(opts.tipo || (tareaId ? 'tarea' : 'practica'));
    var taskMatchTipo = opts.taskMatchTipo || (tipo === 'examen' ? 'examen' : 'practica');
    var fetchFn = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
    var timeoutMs = opts.timeoutMs || 3500;
    var db = opts.db || null;
    var FV = opts.FV || null;

    var resultSaved = !!opts.skipResultWrite;
    var saveMethod = opts.skipResultWrite ? 'inline' : null;
    var saveErr = null;

    if (!resultSaved) {
      if (db) {
        try {
          var sdkDoc = {
            temaId: temaId,
            tema: String(opts.tema || temaId || 'Exercise'),
            area: String(opts.area || ''),
            nivel: String(opts.nivel || ''),
            tipo: tipo,
            tareaId: tareaId || null,
            score: score,
            aciertos: typeof opts.ok === 'number' ? opts.ok : null,
            respondidas: typeof opts.ans === 'number' ? opts.ans : null,
            total_items: typeof opts.total === 'number' ? opts.total : null,
            por_etapa: opts.por_etapa || {},
            origen: String(opts.origen || 'motor'),
            comentario: String(opts.comentario || ''),
            fecha: FV && typeof FV.serverTimestamp === 'function' ? FV.serverTimestamp() : new Date()
          };
          if (opts.por_area) sdkDoc.por_area = opts.por_area;
          if (opts.nivel_sugerido) sdkDoc.nivel_sugerido = opts.nivel_sugerido;

          var col = db.collection('estudiantes').doc(token).collection('resultados');
          // Always add() instead of update() on retry so strict create-only rules never reject improved attempts
          await withTimeout(col.add(sdkDoc), timeoutMs);
          resultSaved = true;
          saveMethod = 'sdk';
        } catch (err) {
          saveErr = err;
        }
      }

      if (!resultSaved && fetchFn) {
        try {
          var restUrl = REST_BASE + '/estudiantes/' + encodeURIComponent(token) + '/resultados?key=' + FB_KEY;
          var body = buildRestResultFields({
            temaId: temaId,
            tema: opts.tema,
            area: opts.area,
            nivel: opts.nivel,
            tipo: tipo,
            tareaId: tareaId,
            score: score,
            ok: opts.ok,
            ans: opts.ans,
            total: opts.total,
            origen: opts.origen,
            comentario: opts.comentario,
            nivel_sugerido: opts.nivel_sugerido
          });
          var resp = await fetchFn(restUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          if (resp && resp.ok) {
            resultSaved = true;
            saveMethod = 'rest';
            saveErr = null;
          } else {
            saveErr = new Error('rest_http_' + (resp ? resp.status : 'err'));
          }
        } catch (err2) {
          saveErr = err2;
        }
      }
    }

    // Complete explicit tareaId + any matching pending tasks for this temaId
    var taskIdsToComplete = [];
    if (tareaId) taskIdsToComplete.push(tareaId);

    if (temaId) {
      var allTasks = await listStudentTasks(token, { db: db, fetchImpl: fetchFn, timeoutMs: timeoutMs });
      for (var i = 0; i < allTasks.length; i++) {
        var tk = allTasks[i];
        if (tk.id && taskIdsToComplete.indexOf(tk.id) === -1 && taskMatchesCompletion(tk, temaId, taskMatchTipo)) {
          taskIdsToComplete.push(tk.id);
        }
      }
    }

    var tasksCompleted = [];
    for (var j = 0; j < taskIdsToComplete.length; j++) {
      var tid = taskIdsToComplete[j];
      var patched = await patchTaskDone(token, tid, { db: db, fetchImpl: fetchFn, timeoutMs: timeoutMs });
      if (patched) tasksCompleted.push(tid);
    }

    return {
      ok: resultSaved,
      method: saveMethod,
      score: score,
      tasksCompleted: tasksCompleted,
      error: saveErr ? String(saveErr.message || saveErr) : null
    };
  }

  function parsePracticeScoreText(text) {
    var s = String(text || '');
    var m = s.match(/(\d+)\s*\/\s*(\d+)/);
    if (!m) return null;
    var ok = parseInt(m[1], 10);
    var ans = parseInt(m[2], 10);
    if (isNaN(ok) || isNaN(ans) || ans <= 0) return null;
    var tm = s.match(/·\s*(\d+)\s*total/i);
    var total = tm ? parseInt(tm[1], 10) : ans;
    return {
      ok: ok,
      ans: ans,
      total: isNaN(total) ? ans : total,
      score: Math.round((100 * ok) / ans)
    };
  }

  function parseExamScoreText(text) {
    var s = String(text || '');
    var pctMatch = s.match(/(\d{1,3})\s*%/);
    var fracMatch = s.match(/(\d+)\s*\/\s*(\d+)/);
    if (!pctMatch && !fracMatch) return null;
    var ok = fracMatch ? parseInt(fracMatch[1], 10) : null;
    var total = fracMatch ? parseInt(fracMatch[2], 10) : null;
    var score = pctMatch ? Math.min(100, parseInt(pctMatch[1], 10)) : (total > 0 ? Math.round((100 * ok) / total) : null);
    if (score == null || isNaN(score)) return null;
    return { ok: ok, ans: total, total: total, score: score };
  }

  function injectSyncStyles() {
    if (typeof document === 'undefined' || document.getElementById('ea-student-sync-css')) return;
    var st = document.createElement('style');
    st.id = 'ea-student-sync-css';
    st.textContent =
      '.ea-sync-banner{margin:14px 0;padding:12px 16px;border-radius:10px;border:1px solid #BFDDE0;border-left:4px solid #0F4C5C;' +
      'background:#F2FAF9;color:#1B2A41;font-family:"IBM Plex Sans",system-ui,sans-serif;font-size:14px;line-height:1.45;' +
      'display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;box-shadow:0 3px 12px rgba(27,42,65,.08)}' +
      '.ea-sync-banner.saving{border-left-color:#C9962F;background:#FDF9F0;border-color:#E7D8B4}' +
      '.ea-sync-banner.lit{border-left-color:#2f7d4f;background:#EEF7F0;border-color:#B7DFC5}' +
      '.ea-sync-banner.err{border-left-color:#B23A2E;background:#FAEEEC;border-color:#E7B8B3}' +
      '.ea-sync-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
      '.ea-sync-link{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:11.5px;font-weight:700;text-decoration:none;' +
      'padding:6px 12px;border-radius:999px;background:#1B2A41;color:#fff;border:1px solid #1B2A41;white-space:nowrap}' +
      '.ea-sync-link:hover{background:#0F4C5C;border-color:#0F4C5C}' +
      '.ea-sync-link.gold{background:#C9962F;color:#1B2A41;border-color:#C9962F}' +
      '.ea-sync-link.gold:hover{background:#b58423;color:#fff}' +
      '.ea-sync-retry{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:11.5px;font-weight:700;cursor:pointer;' +
      'padding:6px 12px;border-radius:999px;background:#B23A2E;color:#fff;border:none}' +
      '.ea-student-pill{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:3px 10px;border-radius:999px;' +
      'font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:11px;background:#E8F4F5;color:#0F4C5C;border:1px solid #BFDDE0}' +
      '.ea-student-pill button{background:none;border:none;color:#6B7079;cursor:pointer;font-size:13px;padding:0 2px;line-height:1}' +
      '.ea-student-pill button:hover{color:#B23A2E}' +
      '@media print{.ea-sync-banner,.ea-student-pill{display:none!important}}';
    document.head.appendChild(st);
  }

  function renderSyncBanner(container, state, opts) {
    if (typeof document === 'undefined' || !container) return;
    injectSyncStyles();
    var id = 'ea-sync-banner';
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      container.parentNode.insertBefore(el, container.nextSibling);
    }
    var base = opts.basePath !== undefined ? opts.basePath : '../';
    var tok = opts.token || '';
    var temaId = opts.temaId || '';
    var galaxyUrl = base + 'index.html?t=' + encodeURIComponent(tok) + (temaId ? '&topic=' + encodeURIComponent(temaId) : '');
    var aulaUrl = base + 'aula/estudiante.html?t=' + encodeURIComponent(tok);

    if (state === 'saving') {
      el.className = 'ea-sync-banner saving';
      el.innerHTML = '<div>⏳ <b>Saving your progress</b> to your classroom &amp; Galaxy…</div>';
      return el;
    }

    if (state === 'ok') {
      var sc = Number(opts.score || 0);
      var lit = sc >= 75;
      var supern = sc >= 85;
      el.className = 'ea-sync-banner' + (lit ? ' lit' : '');
      var msg = supern
        ? '✦ <b>Supernova (' + sc + '%)!</b> Saved — your star is now shining bright gold in your Galaxy.'
        : (lit
          ? '★ <b>Star Lit (' + sc + '%)!</b> Saved to your classroom and Galaxy.'
          : '✓ <b>Saved (' + sc + '%)</b> to your classroom. Reach <b>75%+</b> to ignite this star in your Galaxy!');
      el.innerHTML =
        '<div>' + msg + '</div>' +
        '<div class="ea-sync-actions">' +
          '<a class="ea-sync-link gold" href="' + galaxyUrl + '">✨ View my Galaxy</a>' +
          '<a class="ea-sync-link" href="' + aulaUrl + '">← My Classroom</a>' +
        '</div>';
      return el;
    }

    el.className = 'ea-sync-banner err';
    el.innerHTML =
      '<div>⚠️ <b>Could not save to your classroom</b> — please check your internet connection.</div>' +
      '<div class="ea-sync-actions"><button type="button" class="ea-sync-retry">↻ Retry Save</button></div>';
    var retryBtn = el.querySelector('.ea-sync-retry');
    if (retryBtn && typeof opts.onRetry === 'function') {
      retryBtn.onclick = opts.onRetry;
    }
    return el;
  }

  function preserveStudentLinks(token, basePath, temaId, tareaId) {
    if (typeof document === 'undefined' || !token) return;
    var base = basePath !== undefined ? basePath : '../';
    var links = document.querySelectorAll('.modebar a, .modebar-fixed a, .hud-actions-box a');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var href = a.getAttribute('href') || '';
      if (!href || href.charAt(0) === '#' || /^https?:\/\/(www\.)?superprof/i.test(href)) continue;
      if (/[?&]t=/.test(href)) continue;
      if (/(leccion|preview|evaluacion|juegos|fluency|pronunciacion\.html|herramientas\/repaso\.html|index\.html)/i.test(href)) {
        var sep = href.indexOf('?') === -1 ? '?' : '&';
        var nextHref = href + sep + 't=' + encodeURIComponent(token);
        if (tareaId && temaId && href.indexOf(temaId) !== -1 && !/[?&]tarea=/.test(nextHref)) {
          nextHref += '&tarea=' + encodeURIComponent(tareaId);
        }
        a.setAttribute('href', nextHref);
      }
    }
  }

  function mountStudentPill(token, source) {
    if (typeof document === 'undefined' || !token || document.getElementById('ea-student-pill')) return;
    var mh = document.querySelector('.masthead');
    if (!mh) return;
    injectSyncStyles();
    var pill = document.createElement('div');
    pill.id = 'ea-student-pill';
    pill.className = 'ea-student-pill';
    pill.innerHTML = '<span>☁️ Classroom &amp; Galaxy sync active</span>' +
      (source !== 'url' ? '<button type="button" title="Disconnect student sync on this browser" aria-label="Disconnect student sync">×</button>' : '');
    var closeBtn = pill.querySelector('button');
    if (closeBtn) {
      closeBtn.onclick = function () {
        clearStoredToken();
        pill.remove();
      };
    }
    mh.appendChild(pill);
  }

  /**
   * Automatically attaches cloud sync + link token preservation to any
   * preview/*.html, evaluacion/*.html, or leccion/*.html page loaded via ea-nav.js.
   */
  function mountOnStudyPage(D, opts) {
    if (typeof window === 'undefined' || typeof document === 'undefined' || !D || !D.id) return;
    opts = opts || {};
    var path = String(window.location.pathname || '').toLowerCase();
    // aula/ejercicio.html & aula/refuerzo.html call saveResultAndCompleteTasks directly
    if (path.indexOf('/aula/') !== -1) return;

    var tokInfo = getStudentToken();
    var token = tokInfo.token;
    if (!token) return;

    var basePath = opts.basePath !== undefined ? opts.basePath : '../';
    var tareaId = getTareaIdFromUrl();
    preserveStudentLinks(token, basePath, D.id, tareaId);

    var isPreview = path.indexOf('/preview/') !== -1;
    var isExam = path.indexOf('/evaluacion/') !== -1;
    if (!isPreview && !isExam) return;

    mountStudentPill(token, tokInfo.source);

    if (isPreview) {
      var controls = document.querySelector('.controls');
      var checkBtn = controls && controls.querySelector('.btn.primary');
      var scoreEl = controls && controls.querySelector('.score');
      if (!checkBtn || !scoreEl || checkBtn._eaSyncBound) return;
      checkBtn._eaSyncBound = true;

      checkBtn.addEventListener('click', function () {
        setTimeout(function () {
          var liveTok = getStudentToken().token;
          if (!liveTok) return;
          var parsed = parsePracticeScoreText(scoreEl.textContent || '');
          if (!parsed) return;

          var runSync = function () {
            renderSyncBanner(controls, 'saving', { basePath: basePath, token: liveTok, temaId: D.id });
            saveResultAndCompleteTasks({
              token: liveTok,
              temaId: D.id,
              tema: D.tema || D.id,
              area: D.area || '',
              nivel: D.nivel || (D.id.split('-')[0] || '').toUpperCase(),
              tipo: tareaId ? 'tarea' : 'practica',
              taskMatchTipo: 'practica',
              tareaId: tareaId,
              score: parsed.score,
              ok: parsed.ok,
              ans: parsed.ans,
              total: parsed.total,
              origen: 'preview'
            }).then(function (res) {
              renderSyncBanner(controls, res.ok ? 'ok' : 'err', {
                basePath: basePath,
                token: liveTok,
                temaId: D.id,
                score: parsed.score,
                onRetry: runSync
              });
            });
          };
          runSync();
        }, 40);
      });
    }

    if (isExam) {
      var bar = document.getElementById('bar');
      var resEl = document.getElementById('res');
      if (!bar || !resEl || bar._eaSyncBound) return;
      bar._eaSyncBound = true;

      var handledExam = false;
      var triggerExamSync = function () {
        if (handledExam) return;
        var parsed = parseExamScoreText(resEl.textContent || '');
        if (!parsed) return;
        handledExam = true;
        var liveTokInfo = getStudentToken();
        if (!liveTokInfo.token) return;

        // evaluacion-generico.html inline Cloud Bridge only fires when ?t= was in URL
        var inlineAlreadyPosted = (liveTokInfo.source === 'url') && !window.__EA_EVAL_SKIP_INLINE_DEDUP;

        var runSync = function (forceWrite) {
          renderSyncBanner(bar, 'saving', { basePath: basePath, token: liveTokInfo.token, temaId: D.id });
          saveResultAndCompleteTasks({
            token: liveTokInfo.token,
            temaId: D.id,
            tema: D.tema || D.id,
            area: D.area || '',
            nivel: D.nivel || (D.id.split('-')[0] || '').toUpperCase(),
            tipo: 'examen',
            taskMatchTipo: 'examen',
            tareaId: tareaId,
            score: parsed.score,
            ok: parsed.ok,
            ans: parsed.ans,
            total: parsed.total,
            origen: 'evaluacion',
            skipResultWrite: inlineAlreadyPosted && !forceWrite
          }).then(function (res) {
            renderSyncBanner(bar, res.ok ? 'ok' : 'err', {
              basePath: basePath,
              token: liveTokInfo.token,
              temaId: D.id,
              score: parsed.score,
              onRetry: function () { runSync(true); }
            });
          });
        };
        runSync(false);
      };

      if (typeof MutationObserver === 'function') {
        var obs = new MutationObserver(triggerExamSync);
        obs.observe(resEl, { childList: true, subtree: true, characterData: true });
      }
      bar.addEventListener('click', function () {
        setTimeout(triggerExamSync, 80);
      });
    }
  }

  var api = {
    PROJECT_ID: PROJECT_ID,
    REST_BASE: REST_BASE,
    TOKEN_STORAGE_KEY: TOKEN_STORAGE_KEY,
    TOKEN_ALIASES: TOKEN_ALIASES,
    resolveTokenAlias: resolveTokenAlias,
    getStudentToken: getStudentToken,
    persistToken: persistToken,
    clearStoredToken: clearStoredToken,
    getTareaIdFromUrl: getTareaIdFromUrl,
    buildRestResultFields: buildRestResultFields,
    taskMatchesCompletion: taskMatchesCompletion,
    saveResultAndCompleteTasks: saveResultAndCompleteTasks,
    parsePracticeScoreText: parsePracticeScoreText,
    parseExamScoreText: parseExamScoreText,
    renderSyncBanner: renderSyncBanner,
    preserveStudentLinks: preserveStudentLinks,
    mountOnStudyPage: mountOnStudyPage
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.EAStudentSync = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
