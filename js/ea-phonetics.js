/* ============================================================================
   EnglishAngel / English Aurora — Pronunciation Bank & Listening-Lab Bridge
   (js/ea-phonetics.js)
   - Plays humanized word audio from compact MP3 Audio Sprites (1x & 0.75x)
     via Web Audio API with sample-accurate slicing (fallback to SpeechSynthesis).
   - Enriches section "03 · Listening" on practice pages with a clickable
     pronunciation bank for every word in the lesson (gaps, vocab, script).
   - Connects both individual words and full listening lines directly to the
     Phonetics Lab (pronunciacion.html) with the humanized model preloaded.
   ============================================================================ */
(function (root) {
  'use strict';

  var WORD_RE = /[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]+(?:'[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]+)?/g;
  var _manifestPromise = null;
  var _audioCtx = null;
  var _spriteBuffers = {};
  var _activeSource = null;

  function normalizeWord(raw) {
    return String(raw || '').toLowerCase().replace(/^'+|'+$/g, '').trim();
  }

  /**
   * Pure function: extracts ordered, deduplicated words from SEQUENCE_DATA
   * tagged by priority ('gap', 'vocab', 'listening').
   */
  function extractLessonLexicon(D) {
    var map = Object.create(null);
    var order = [];

    function addFromText(text, source) {
      if (!text) return;
      var matches = String(text).match(WORD_RE);
      if (!matches) return;
      for (var i = 0; i < matches.length; i++) {
        var display = matches[i];
        var key = normalizeWord(display);
        if (!key || (key.length === 1 && key !== 'a' && key !== 'i')) continue;
        if (!map[key]) {
          map[key] = { word: key, display: display, sources: [source] };
          order.push(key);
        } else if (map[key].sources.indexOf(source) === -1) {
          map[key].sources.push(source);
        }
      }
    }

    var F = (D && D.fases) || {};
    var L = F.listening || {};
    if (Array.isArray(L.gaps)) {
      L.gaps.forEach(function (g) { addFromText(g, 'gap'); });
    }
    if (Array.isArray(D && D.vocabulario)) {
      D.vocabulario.forEach(function (v) {
        if (!v || typeof v !== 'object') return;
        addFromText(v.pais, 'vocab');
        addFromText(v.nacionalidad, 'vocab');
        addFromText(v.palabra, 'vocab');
      });
    }
    if (Array.isArray(L.guion)) {
      L.guion.forEach(function (line) {
        var idx = String(line).indexOf(':');
        var body = idx >= 0 ? String(line).slice(idx + 1) : String(line);
        addFromText(body, 'listening');
      });
    }

    return order.map(function (k) { return map[k]; });
  }

  /**
   * Builds a deep-link to pronunciacion.html with preloaded target & humanized anchor.
   */
  function buildLabUrl(opts) {
    opts = opts || {};
    var base = opts.basePath !== undefined ? opts.basePath : '../';
    if (base && base.slice(-1) !== '/') base += '/';
    var q = [];
    if (opts.tema) q.push('tema=' + encodeURIComponent(opts.tema));
    if (opts.palabra) q.push('palabra=' + encodeURIComponent(opts.palabra));
    if (opts.linea) q.push('linea=' + encodeURIComponent(String(opts.linea)));
    if (opts.texto) q.push('texto=' + encodeURIComponent(opts.texto));
    if (opts.extraParams && typeof opts.extraParams === 'object') {
      Object.keys(opts.extraParams).forEach(function (k) {
        var v = opts.extraParams[k];
        if (v !== undefined && v !== null && v !== '') {
          q.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
        }
      });
    }
    return base + 'pronunciacion.html' + (q.length ? '?' + q.join('&') : '');
  }

  function getAudioContext() {
    if (!_audioCtx) {
      var Ctx = root.AudioContext || root.webkitAudioContext;
      if (Ctx) _audioCtx = new Ctx();
    }
    if (_audioCtx && _audioCtx.state === 'suspended') {
      _audioCtx.resume().catch(function () {});
    }
    return _audioCtx;
  }

  function loadManifest(basePath) {
    basePath = basePath !== undefined ? basePath : '../';
    if (_manifestPromise) return _manifestPromise;
    _manifestPromise = fetch(basePath + 'datos/banco-pronunciacion.json')
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .catch(function () {
        return { sprites: {}, lessons: {}, words: {} };
      });
    return _manifestPromise;
  }

  function loadSpriteBuffer(spriteName, manifest, basePath) {
    basePath = basePath !== undefined ? basePath : '../';
    if (_spriteBuffers[spriteName]) return _spriteBuffers[spriteName];
    var sp = manifest && manifest.sprites && manifest.sprites[spriteName];
    if (!sp || !sp.file) return Promise.reject(new Error('Unknown sprite: ' + spriteName));
    var ctx = getAudioContext();
    if (!ctx) return Promise.reject(new Error('Web Audio unavailable'));

    _spriteBuffers[spriteName] = fetch(basePath + sp.file)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (ab) {
        return ctx.decodeAudioData(ab);
      })
      .catch(function (err) {
        delete _spriteBuffers[spriteName];
        throw err;
      });
    return _spriteBuffers[spriteName];
  }

  function stopActivePlayback() {
    if (_activeSource) {
      try { _activeSource.stop(); } catch (_) {}
      _activeSource = null;
    }
    if (root.speechSynthesis) {
      try { root.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  /**
   * Plays a word from the humanized audio sprite at rate (1.0 or 0.75).
   * Falls back cleanly to SpeechSynthesis if the word is not yet in the sprite.
   */
  function playWord(word, opts) {
    opts = opts || {};
    var key = normalizeWord(word);
    var rate = typeof opts.rate === 'number' ? opts.rate : 1.0;
    var basePath = opts.basePath !== undefined ? opts.basePath : '../';
    stopActivePlayback();

    return loadManifest(basePath).then(function (manifest) {
      var entry = manifest && manifest.words && manifest.words[key];
      if (entry && entry.sprite && typeof entry.start === 'number' && typeof entry.end === 'number') {
        return loadSpriteBuffer(entry.sprite, manifest, basePath).then(function (audioBuf) {
          var ctx = getAudioContext();
          var src = ctx.createBufferSource();
          src.buffer = audioBuf;
          src.playbackRate.value = rate;
          src.connect(ctx.destination);
          var dur = Math.max(0.05, entry.end - entry.start);
          _activeSource = src;
          src.onended = function () {
            if (_activeSource === src) _activeSource = null;
          };
          src.start(0, entry.start, dur);
          return { mode: 'sprite', entry: entry };
        });
      }
      return playFallbackTTS(word, rate);
    }).catch(function () {
      return playFallbackTTS(word, rate);
    });
  }

  function playFallbackTTS(word, rate) {
    return new Promise(function (resolve) {
      if (!root.speechSynthesis) return resolve({ mode: 'none' });
      var u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-US';
      u.rate = rate;
      u.onend = function () { resolve({ mode: 'tts' }); };
      u.onerror = function () { resolve({ mode: 'tts' }); };
      root.speechSynthesis.speak(u);
    });
  }

  function injectStyles() {
    if (document.getElementById('ea-phonetics-css')) return;
    var st = document.createElement('style');
    st.id = 'ea-phonetics-css';
    st.textContent =
      '.ea-ph-card{margin-top:18px;background:#fff;border:1px solid #D8DAD1;border-left:4px solid #C9962F;' +
      'border-radius:10px;padding:16px 18px;font-family:"IBM Plex Sans",system-ui,sans-serif}' +
      '.ea-ph-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}' +
      '.ea-ph-kicker{font-family:"IBM Plex Mono",monospace;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#B23A2E;font-weight:600}' +
      '.ea-ph-title{font-family:"Source Serif 4",Georgia,serif;font-size:18px;font-weight:700;color:#1B2A41;margin:2px 0 0}' +
      '.ea-ph-lab-link{font-family:"IBM Plex Mono",monospace;font-size:11px;letter-spacing:.06em;text-transform:uppercase;' +
      'text-decoration:none;color:#fff;background:#1B2A41;border:1px solid #1B2A41;border-radius:999px;padding:6px 12px;transition:.15s}' +
      '.ea-ph-lab-link:hover{background:#B23A2E;border-color:#B23A2E}' +
      '.ea-ph-tabs{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}' +
      '.ea-ph-tab{font-family:"IBM Plex Mono",monospace;font-size:11px;padding:4px 10px;border-radius:999px;' +
      'border:1px solid #D8DAD1;background:#EFF1EC;color:#6B7079;cursor:pointer}' +
      '.ea-ph-tab.on{background:#1B2A41;color:#fff;border-color:#1B2A41}' +
      '.ea-ph-badge{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:#2f7d4f;background:#eaf6ef;' +
      'border:1px solid #b8e0c7;border-radius:999px;padding:3px 9px;margin-left:auto}' +
      '.ea-ph-spot{background:#FAF6EE;border:1px solid #E5D7B8;border-radius:8px;padding:12px 14px;margin-bottom:12px;' +
      'display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}' +
      '.ea-ph-spot.hidden{display:none}' +
      '.ea-ph-word{font-family:"Source Serif 4",Georgia,serif;font-size:22px;font-weight:700;color:#1B2A41}' +
      '.ea-ph-ipa{font-family:"IBM Plex Mono",monospace;font-size:13px;color:#B23A2E;margin-left:8px}' +
      '.ea-ph-tip{font-size:13px;color:#3d4654;margin-top:4px;line-height:1.45}' +
      '.ea-ph-btns{display:flex;gap:6px;flex-wrap:wrap;align-items:center}' +
      '.ea-ph-btn{font-family:"IBM Plex Mono",monospace;font-size:11px;padding:6px 11px;border-radius:7px;' +
      'border:1px solid #1B2A41;background:#fff;color:#1B2A41;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:4px}' +
      '.ea-ph-btn:hover{background:#1B2A41;color:#fff}' +
      '.ea-ph-btn.primary{background:#1B2A41;color:#fff}' +
      '.ea-ph-btn.primary:hover{background:#B23A2E;border-color:#B23A2E}' +
      '.ea-ph-chips{display:flex;flex-wrap:wrap;gap:6px}' +
      '.ea-ph-chip{font-family:"IBM Plex Sans",sans-serif;font-size:13px;padding:5px 10px;border-radius:999px;' +
      'border:1px solid #D8DAD1;background:#EFF1EC;color:#1B2A41;cursor:pointer;transition:.12s;display:inline-flex;align-items:center;gap:5px}' +
      '.ea-ph-chip:hover{border-color:#1B2A41;background:#fff;transform:translateY(-1px)}' +
      '.ea-ph-chip.key{border-color:#C9962F;background:#FFF9EC;font-weight:600}' +
      '.ea-ph-chip.active{background:#1B2A41;color:#fff;border-color:#1B2A41}' +
      '.ea-ph-chip .dot{width:6px;height:6px;border-radius:50%;background:#2f7d4f;display:inline-block}' +
      '.ea-dlg-lab-btn{margin-left:8px;font-family:"IBM Plex Mono",monospace;font-size:10.5px;text-decoration:none;' +
      'color:#6B7079;border:1px solid #D8DAD1;border-radius:999px;padding:2px 8px;background:#fff;vertical-align:middle;white-space:nowrap}' +
      '.ea-dlg-lab-btn:hover{color:#fff;background:#B23A2E;border-color:#B23A2E}' +
      '@media print{.ea-ph-card,.ea-dlg-lab-btn{display:none!important}}';
    document.head.appendChild(st);
  }

  /**
   * Mounts the Pronunciation Bank widget inside the Listening section on practice pages.
   */
  function mountOnPracticePage(D, opts) {
    if (!D || !D.id) return;
    if (D.idioma === 'es' || String(D.id).indexOf('es-') === 0) return; // English phonetics bank
    var audioBox = document.querySelector('.audio-box');
    if (!audioBox || document.querySelector('.ea-ph-card')) return;

    opts = opts || {};
    var basePath = opts.basePath !== undefined ? opts.basePath : '../';
    if (basePath && basePath.slice(-1) !== '/') basePath += '/';
    var openInNewTab = !!opts.openInNewTab;
    var extraParams = opts.extraParams || null;

    var lexicon = extractLessonLexicon(D);
    if (!lexicon.length) return;

    injectStyles();

    loadManifest(basePath).then(function (manifest) {
      var wordsMap = (manifest && manifest.words) || {};
      var spriteCount = lexicon.filter(function (it) { return !!wordsMap[it.word]; }).length;
      var priorityList = lexicon.filter(function (it) {
        return it.sources.indexOf('gap') !== -1 || it.sources.indexOf('vocab') !== -1;
      });
      if (!priorityList.length) priorityList = lexicon.slice(0, 14);

      var card = document.createElement('div');
      card.className = 'ea-ph-card';

      // First listening line for quick "Open Lab" CTA
      var guion = (D.fases && D.fases.listening && D.fases.listening.guion) || [];
      var firstLineBody = guion.length ? String(guion[0]).replace(/^[^:]+:\s*/, '') : '';
      var labLineUrl = buildLabUrl({
        basePath: basePath,
        tema: D.id,
        linea: guion.length ? 1 : '',
        texto: firstLineBody,
        extraParams: extraParams
      });
      var linkTargetAttrs = openInNewTab ? ' target="_blank" rel="noopener"' : '';

      var head = document.createElement('div');
      head.className = 'ea-ph-head';
      head.innerHTML =
        '<div>' +
          '<div class="ea-ph-kicker">Pronunciation Bank · Humanized Voice</div>' +
          '<div class="ea-ph-title">Escucha y domina cada palabra de esta lección</div>' +
        '</div>' +
        '<a class="ea-ph-lab-link" href="' + labLineUrl + '"' + linkTargetAttrs + '>🎙️ Practicar en Lab de Fonética →</a>';
      card.appendChild(head);

      // Filter tabs + humanized voice status badge
      var tabs = document.createElement('div');
      tabs.className = 'ea-ph-tabs';
      var btnKey = document.createElement('button');
      btnKey.type = 'button';
      btnKey.className = 'ea-ph-tab on';
      btnKey.textContent = 'Palabras clave (' + priorityList.length + ')';

      var btnAll = document.createElement('button');
      btnAll.type = 'button';
      btnAll.className = 'ea-ph-tab';
      btnAll.textContent = 'Todas las palabras (' + lexicon.length + ')';

      tabs.appendChild(btnKey);
      if (lexicon.length > priorityList.length) tabs.appendChild(btnAll);

      var badge = document.createElement('span');
      badge.className = 'ea-ph-badge';
      badge.textContent = spriteCount > 0
        ? '● ' + spriteCount + '/' + lexicon.length + ' con voz humanizada'
        : '🔊 Audio guía activa';
      tabs.appendChild(badge);
      card.appendChild(tabs);

      // Spotlight detail box
      var spot = document.createElement('div');
      spot.className = 'ea-ph-spot hidden';
      card.appendChild(spot);

      // Chips container
      var chipsWrap = document.createElement('div');
      chipsWrap.className = 'ea-ph-chips';
      card.appendChild(chipsWrap);

      var activeWord = null;

      function selectWord(item, autoPlay) {
        activeWord = item.word;
        var entry = wordsMap[item.word] || null;
        var ipa = entry && entry.ipa ? entry.ipa : '';
        var tip = entry && entry.tip
          ? entry.tip
          : 'Escucha el ritmo natural (1×) y la articulación lenta (0.75×), luego practica en el Lab.';

        spot.classList.remove('hidden');
        spot.innerHTML = '';

        var info = document.createElement('div');
        info.style.flex = '1 1 260px';
        var topLine = document.createElement('div');
        var wSpan = document.createElement('span');
        wSpan.className = 'ea-ph-word';
        wSpan.textContent = item.display;
        topLine.appendChild(wSpan);
        if (ipa) {
          var ipaSpan = document.createElement('span');
          ipaSpan.className = 'ea-ph-ipa';
          ipaSpan.textContent = ipa;
          topLine.appendChild(ipaSpan);
        }
        info.appendChild(topLine);

        var tipDiv = document.createElement('div');
        tipDiv.className = 'ea-ph-tip';
        tipDiv.textContent = tip;
        info.appendChild(tipDiv);
        spot.appendChild(info);

        var btns = document.createElement('div');
        btns.className = 'ea-ph-btns';

        var bNormal = document.createElement('button');
        bNormal.type = 'button';
        bNormal.className = 'ea-ph-btn primary';
        bNormal.textContent = '▶ 1× Natural';
        bNormal.onclick = function () { playWord(item.word, { rate: 1.0, basePath: basePath }); };

        var bSlow = document.createElement('button');
        bSlow.type = 'button';
        bSlow.className = 'ea-ph-btn';
        bSlow.textContent = '🐢 0.75× Lento';
        bSlow.onclick = function () { playWord(item.word, { rate: 0.75, basePath: basePath }); };

        var bLab = document.createElement('a');
        bLab.className = 'ea-ph-btn';
        bLab.href = buildLabUrl({ basePath: basePath, tema: D.id, palabra: item.word, texto: item.display, extraParams: extraParams });
        if (openInNewTab) { bLab.target = '_blank'; bLab.rel = 'noopener'; }
        bLab.textContent = '🎙️ Lab';
        bLab.title = 'Practicar esta palabra en el Laboratorio de Fonética con modelo humanizado';

        btns.appendChild(bNormal);
        btns.appendChild(bSlow);
        btns.appendChild(bLab);
        spot.appendChild(btns);

        // Update active chip state
        var allChips = chipsWrap.querySelectorAll('.ea-ph-chip');
        for (var c = 0; c < allChips.length; c++) {
          allChips[c].classList.toggle('active', allChips[c].getAttribute('data-word') === item.word);
        }

        if (autoPlay) playWord(item.word, { rate: 1.0, basePath: basePath });
      }

      function renderChips(list) {
        chipsWrap.innerHTML = '';
        list.forEach(function (item) {
          var btn = document.createElement('button');
          btn.type = 'button';
          var isKey = item.sources.indexOf('gap') !== -1 || item.sources.indexOf('vocab') !== -1;
          btn.className = 'ea-ph-chip' + (isKey ? ' key' : '') + (activeWord === item.word ? ' active' : '');
          btn.setAttribute('data-word', item.word);
          if (wordsMap[item.word]) {
            var dot = document.createElement('span');
            dot.className = 'dot';
            dot.title = 'Voz humanizada disponible';
            btn.appendChild(dot);
          }
          btn.appendChild(document.createTextNode(item.display));
          btn.onclick = function () { selectWord(item, true); };
          chipsWrap.appendChild(btn);
        });
      }

      btnKey.onclick = function () {
        btnKey.classList.add('on');
        btnAll.classList.remove('on');
        renderChips(priorityList);
      };
      btnAll.onclick = function () {
        btnAll.classList.add('on');
        btnKey.classList.remove('on');
        renderChips(lexicon);
      };

      renderChips(priorityList);

      // Attach directly after .audio-box inside the Listening section
      audioBox.parentNode.insertBefore(card, audioBox.nextSibling);

      // Also link individual listening dialogue lines to the Phonetics Lab
      var dlgLines = audioBox.querySelectorAll('.dlg-line, .line');
      if (dlgLines.length && guion.length) {
        for (var i = 0; i < dlgLines.length && i < guion.length; i++) {
          if (dlgLines[i].querySelector('.ea-dlg-lab-btn')) continue;
          var cleanBody = String(guion[i]).replace(/^[^:]+:\s*/, '');
          var link = document.createElement('a');
          link.className = 'ea-dlg-lab-btn';
          link.href = buildLabUrl({
            basePath: basePath,
            tema: D.id,
            linea: i + 1,
            texto: cleanBody,
            extraParams: extraParams
          });
          if (openInNewTab) { link.target = '_blank'; link.rel = 'noopener'; }
          link.textContent = '🎙️ Lab';
          link.title = 'Practicar entonación de esta línea en el Lab de Fonética';
          dlgLines[i].appendChild(link);
        }
      }
    });
  }

  var api = {
    normalizeWord: normalizeWord,
    extractLessonLexicon: extractLessonLexicon,
    buildLabUrl: buildLabUrl,
    loadManifest: loadManifest,
    loadSpriteBuffer: loadSpriteBuffer,
    playWord: playWord,
    mountOnPracticePage: mountOnPracticePage
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.EAPhonetics = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
