/* ============================================================================
   EnglishAngel / English Aurora — Vector PDF Generator (js/ea-pdf.js)
   Generates crisp, selectable-text editorial worksheets directly from
   window.SEQUENCE_DATA (all CEFR A1-C1 English & Spanish lessons).
   Zero page-load overhead: loads jsPDF on demand on first click.
   Compatible with Browser (window.EAPdf) and Node (module.exports) for tests.
   ============================================================================ */
(function (root) {
  'use strict';

  var JSPDF_CDNS = [
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
    'https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js'
  ];

  var PALETTE = {
    ink:   [27, 42, 65],    // #1B2A41
    red:   [178, 58, 46],   // #B23A2E
    gold:  [201, 150, 47],  // #C9962F
    green: [47, 125, 79],   // #2F7D4F
    muted: [107, 112, 121], // #6B7079
    line:  [216, 218, 209], // #D8DAD1
    paper: [244, 246, 242], // #F4F6F2 subtle tint for print
    soft:  [250, 246, 238], // warm tint for callouts
    white: [255, 255, 255]
  };

  /**
   * Sanitizes text for standard WinAnsi PDF fonts (Helvetica / Times / Courier).
   * Preserves Latin-1 / Spanish accents (á é í ó ú ñ ü ¿ ¡) while replacing
   * unsupported arrows, dashes, smart quotes, and stripping emojis/surrogates.
   */
  function cleanText(raw) {
    if (raw === null || raw === undefined) return '';
    var s = String(raw);
    // Strip markdown bold markers **word** -> word
    s = s.replace(/\*\*([^*]+)\*\*/g, '$1');
    // Normalize typography outside safe Latin-1 range
    s = s
      .replace(/[\u2018\u2019\u2032]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2014/g, ' - ')
      .replace(/\u2013/g, '-')
      .replace(/\u2026/g, '...')
      .replace(/\u2192/g, '->')
      .replace(/\u2190/g, '<-')
      .replace(/\u2194/g, '<->')
      .replace(/\u2197/g, '^')
      .replace(/\u2198/g, 'v')
      .replace(/\u2260/g, '!=')
      .replace(/\u2022|\u00B7/g, '·')
      .replace(/\u2713|\u2714|\u2705/g, '[OK]')
      .replace(/\u2717|\u2718|\u274C/g, '[X]')
      .replace(/\u00A0/g, ' ');
    // Strip surrogate pairs (emojis, flags, pictographs) and control/non-Latin1 glyphs
    s = s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '');
    s = s.replace(/[\u2600-\u27BF\uFE00-\uFE0F\u200D]/g, '');
    s = s.replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '');
    // Collapse accidental double spaces left by stripped emojis
    s = s.replace(/[ \t]{2,}/g, ' ').trim();
    return s;
  }

  function isSpanishSequence(D) {
    return !!(D && (D.idioma === 'es' || (D.id && String(D.id).indexOf('es-') === 0)));
  }

  function inferLevelFromId(id) {
    var m = String(id || '').match(/^(?:es-)?(a1|a2|b1|b2|c1|c2)-/i);
    return m ? m[1].toUpperCase() : 'A1';
  }

  function formatAnswerValue(val) {
    if (Array.isArray(val)) return val.map(cleanText).join(' / ');
    return cleanText(val);
  }

  /**
   * Transforms a SEQUENCE_DATA object into a normalized worksheet model.
   * Pure function — easy to unit-test against all 117+ JSON files.
   */
  function extractWorksheetModel(D, opts) {
    opts = opts || {};
    var isEs = isSpanishSequence(D);
    var fases = D.fases || {};
    var inicio = fases.inicio || {};
    var practica = fases.practica || {};
    var reading = fases.reading || null;
    var listening = fases.listening || null;

    var model = {
      id: cleanText(D.id || 'worksheet'),
      nivel: cleanText((D.nivel || inferLevelFromId(D.id)).toUpperCase()),
      tema: cleanText(D.tema || D.nombre || D.id || 'Lesson Worksheet'),
      isEs: isEs,
      brand: isEs ? 'SPANISH AURORA' : 'ENGLISH AURORA',
      habilidades: Array.isArray(D.habilidades) ? D.habilidades.map(cleanText) : [],
      includeAnswers: opts.includeAnswers !== false,
      diagnostico: null,
      definicion: cleanText(inicio.definicion_pragmatica || ''),
      interaccion: Array.isArray(inicio.interaccion)
        ? inicio.interaccion.map(cleanText).filter(Boolean)
        : [],
      tabla: null,
      vocabulario: [],
      ejemplos: [],
      ejercicios: [],
      reading: null,
      listening: null,
      answers: {
        diagnostico: null,
        practica: [],
        reading: []
      }
    };

    // Diagnostic contrast
    var diag = inicio.banner_diagnostico || D.banner_diagnostico;
    if (diag && (diag.opcion_a || diag.opcion_b)) {
      model.diagnostico = {
        a: cleanText(diag.opcion_a),
        b: cleanText(diag.opcion_b),
        correcta: String(diag.correcta || '').toLowerCase()
      };
      if (model.diagnostico.correcta) {
        var corrTxt = model.diagnostico.correcta === 'a' ? model.diagnostico.a : model.diagnostico.b;
        model.answers.diagnostico = model.diagnostico.correcta.toUpperCase() + ' - ' + corrTxt;
      }
    }

    // Reference table
    if (inicio.tabla && Array.isArray(inicio.tabla.encabezados) && Array.isArray(inicio.tabla.filas)) {
      model.tabla = {
        titulo: cleanText(inicio.tabla.titulo || (isEs ? 'Tabla de referencia' : 'Reference Table')),
        encabezados: inicio.tabla.encabezados.map(cleanText),
        filas: inicio.tabla.filas.map(function (row) {
          return Array.isArray(row) ? row.map(cleanText) : [cleanText(row)];
        })
      };
    }

    // Vocabulary (supports both {pais, nacionalidad} and {palabra, traduccion, ejemplo})
    if (Array.isArray(D.vocabulario) && D.vocabulario.length) {
      model.vocabulario = D.vocabulario.map(function (v) {
        if (v.pais || v.nacionalidad) {
          return {
            term: cleanText(v.pais),
            detail: cleanText(v.nacionalidad),
            extra: ''
          };
        }
        return {
          term: cleanText(v.palabra || ''),
          detail: cleanText(v.traduccion || v.categoria || ''),
          extra: cleanText(v.ejemplo || '')
        };
      }).filter(function (v) { return v.term || v.detail; });
    }

    // Representative model sentences (pick up to 8 balanced across forms)
    if (Array.isArray(D.banco_oraciones) && D.banco_oraciones.length) {
      var byForm = {};
      D.banco_oraciones.forEach(function (s) {
        var f = cleanText(s.forma || 'example');
        if (!byForm[f]) byForm[f] = [];
        if (s.oracion) byForm[f].push(cleanText(s.oracion));
      });
      var forms = Object.keys(byForm);
      var maxPerForm = forms.length <= 2 ? 4 : 2;
      forms.forEach(function (f) {
        byForm[f].slice(0, maxPerForm).forEach(function (txt) {
          model.ejemplos.push({ forma: f, texto: txt });
        });
      });
      model.ejemplos = model.ejemplos.slice(0, 8);
    }

    // Exercises — normalize all 12 supported types
    var rawEjercicios = Array.isArray(practica.ejercicios)
      ? practica.ejercicios
      : (Array.isArray(D.ejercicios) ? D.ejercicios : []);

    var qNum = 0;
    rawEjercicios.forEach(function (ej) {
      if (!ej || !ej.tipo) return;
      var tipo = ej.tipo;

      if (tipo === 'banked_choice' && Array.isArray(ej.items)) {
        var optsList = (ej.options || []).map(function (o, idx) {
          var code = cleanText(o.id || String.fromCharCode(65 + idx));
          return { id: code, label: cleanText(o.label || '') };
        });
        var subItems = ej.items.map(function (it) {
          qNum++;
          var ans = cleanText(it.answer || '');
          model.answers.practica.push({ num: qNum, answer: ans });
          return { num: qNum, prompt: cleanText(it.prompt || '') };
        });
        model.ejercicios.push({
          tipo: 'banked_choice',
          prompt: cleanText(ej.prompt || (isEs ? 'Empareja cada enunciado con el banco:' : 'Match each item using the option bank:')),
          options: optsList,
          items: subItems
        });
        return;
      }

      if (tipo === 'conjugation_table' && Array.isArray(ej.filas)) {
        qNum++;
        var rows = ej.filas.map(function (f) {
          return { pronombre: cleanText(f.pronombre), respuesta: cleanText(f.respuesta) };
        });
        model.ejercicios.push({
          num: qNum,
          tipo: 'conjugation_table',
          verbo: cleanText(ej.verbo || ''),
          tiempo: cleanText(ej.tiempo || ''),
          instruccion: cleanText(ej.instruccion || ''),
          filas: rows
        });
        model.answers.practica.push({
          num: qNum,
          answer: rows.map(function (r) { return r.pronombre + ': ' + r.respuesta; }).join(' | ')
        });
        return;
      }

      qNum++;
      var item = { num: qNum, tipo: tipo };
      var ansStr = '';

      if (tipo === 'multiple_choice') {
        item.prompt = cleanText(ej.pregunta || '');
        item.options = Array.isArray(ej.opciones) ? ej.opciones.map(cleanText) : [];
        ansStr = formatAnswerValue(ej.respuesta);
      } else if (tipo === 'true_false') {
        item.prompt = cleanText(ej.afirmacion || '');
        var tf = String(ej.respuesta || '').toLowerCase();
        ansStr = tf === 'true' ? (isEs ? 'Verdadero (T)' : 'True (T)') : (isEs ? 'Falso (F)' : 'False (F)');
      } else if (tipo === 'gap_fill') {
        item.prompt = cleanText(ej.texto || '').replace(/___/g, '______________');
        ansStr = formatAnswerValue(ej.respuesta);
      } else if (tipo === 'unscramble') {
        var words = Array.isArray(ej.palabras) ? ej.palabras.map(cleanText) : [];
        item.prompt = words.join('  /  ');
        ansStr = formatAnswerValue(ej.respuesta);
      } else if (tipo === 'correct_mistake') {
        item.prompt = cleanText(ej.texto_con_error || '');
        ansStr = formatAnswerValue(ej.respuesta);
      } else if (tipo === 'transformation' || tipo === 'write_opposite') {
        item.prompt = cleanText(ej.oracion_base || '');
        item.instruccion = cleanText(ej.instruccion || '');
        ansStr = formatAnswerValue(ej.respuesta);
      } else if (tipo === 'short_answer_production') {
        item.prompt = cleanText(ej.pregunta || '');
        ansStr = formatAnswerValue(ej.respuesta);
      } else if (tipo === 'ser_estar_haber' || tipo === 'accent_choice') {
        item.instruccion = cleanText(ej.instruccion || '');
        var huecos = Array.isArray(ej.huecos) ? ej.huecos : [];
        var idxH = 0;
        item.prompt = cleanText(ej.oracion || '').replace(/___/g, function () {
          var h = huecos[idxH++];
          var choices = h && Array.isArray(h.opciones) ? ' (' + h.opciones.map(cleanText).join(' / ') + ')' : '';
          return '________' + choices;
        });
        ansStr = huecos.map(function (h) { return cleanText(h.respuesta); }).join(' / ');
      } else {
        item.prompt = cleanText(ej.pregunta || ej.texto || ej.afirmacion || ej.oracion_base || '');
        ansStr = formatAnswerValue(ej.respuesta || '');
      }

      if (ej.tambien_valido && Array.isArray(ej.tambien_valido) && ej.tambien_valido.length) {
        ansStr += ' (' + (isEs ? 'también: ' : 'also: ') + ej.tambien_valido.map(cleanText).join(', ') + ')';
      }

      model.ejercicios.push(item);
      if (ansStr) {
        model.answers.practica.push({ num: qNum, answer: ansStr });
      }
    });

    // Reading section
    if (reading && reading.texto) {
      var rPregs = Array.isArray(reading.preguntas) ? reading.preguntas.map(function (p, i) {
        var rNum = i + 1;
        var rTf = String(p.respuesta || '').toLowerCase();
        model.answers.reading.push({
          num: rNum,
          answer: rTf === 'true' ? (isEs ? 'Verdadero (T)' : 'True (T)') : (isEs ? 'Falso (F)' : 'False (F)')
        });
        return { num: rNum, afirmacion: cleanText(p.afirmacion || '') };
      }) : [];
      model.reading = {
        texto: cleanText(reading.texto),
        preguntas: rPregs
      };
    }

    // Listening & Phonetics Lab bridge
    if (listening && (Array.isArray(listening.gaps) || Array.isArray(listening.guion))) {
      model.listening = {
        gaps: Array.isArray(listening.gaps) ? listening.gaps.map(cleanText).filter(Boolean) : [],
        lineCount: Array.isArray(listening.guion) ? listening.guion.length : 0
      };
    }

    return model;
  }

  /**
   * Builds a vector jsPDF document from a SEQUENCE_DATA object.
   */
  function buildPdfDoc(jsPDFCtor, D, opts) {
    opts = opts || {};
    var M = extractWorksheetModel(D, opts);
    var isEs = M.isEs;

    var doc = new jsPDFCtor({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    var PAGE_W = doc.internal.pageSize.getWidth();
    var PAGE_H = doc.internal.pageSize.getHeight();
    var ML = 16; // left margin
    var MR = 16; // right margin
    var MT = 16; // top margin
    var MB = 18; // bottom margin (leaves room for running footer)
    var CW = PAGE_W - ML - MR; // content width (178mm on A4)
    var y = MT;

    function setRgb(fn, rgb) {
      doc[fn](rgb[0], rgb[1], rgb[2]);
    }

    function ensureSpace(needed) {
      if (y + needed > PAGE_H - MB) {
        doc.addPage();
        y = MT;
        return true;
      }
      return false;
    }

    function drawSectionTitle(kicker, title) {
      ensureSpace(14);
      y += 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      setRgb('setTextColor', PALETTE.red);
      doc.text(kicker.toUpperCase(), ML, y);
      y += 4.5;

      doc.setFont('times', 'bold');
      doc.setFontSize(13);
      setRgb('setTextColor', PALETTE.ink);
      doc.text(title, ML, y);
      y += 2;

      setRgb('setDrawColor', PALETTE.line);
      doc.setLineWidth(0.35);
      doc.line(ML, y, ML + CW, y);
      y += 4.5;
    }

    function writeWrapped(text, x, maxW, font, style, size, rgb, lineH) {
      doc.setFont(font, style);
      doc.setFontSize(size);
      setRgb('setTextColor', rgb);
      var lines = doc.splitTextToSize(text, maxW);
      lines.forEach(function (line) {
        ensureSpace(lineH);
        doc.text(line, x, y);
        y += lineH;
      });
      return lines.length;
    }

    // ==================== PAGE 1 MASTHEAD ====================
    // Top editorial gold accent rule
    setRgb('setFillColor', PALETTE.gold);
    doc.rect(ML, y, CW, 1.2, 'F');
    y += 5;

    // Brand + CEFR badge row
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    setRgb('setTextColor', PALETTE.muted);
    doc.text(M.brand + '  ·  ' + (isEs ? 'FICHA DE ESTUDIO Y PRÁCTICA' : 'STUDY & PRACTICE WORKSHEET'), ML, y);

    // CEFR pill on right
    var badgeTxt = M.nivel + ' CEFR';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    var badgeW = doc.getTextWidth(badgeTxt) + 7;
    setRgb('setFillColor', PALETTE.red);
    doc.roundedRect(ML + CW - badgeW, y - 4, badgeW, 5.5, 1.2, 1.2, 'F');
    setRgb('setTextColor', PALETTE.white);
    doc.text(badgeTxt, ML + CW - badgeW + 3.5, y - 0.3);
    y += 6.5;

    // Main title
    doc.setFont('times', 'bold');
    doc.setFontSize(19);
    setRgb('setTextColor', PALETTE.ink);
    var titleLines = doc.splitTextToSize(M.tema, CW);
    titleLines.forEach(function (ln) {
      doc.text(ln, ML, y);
      y += 7.2;
    });

    // Skills meta line
    if (M.habilidades.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      setRgb('setTextColor', PALETTE.muted);
      doc.text((isEs ? 'Habilidades: ' : 'Skills: ') + M.habilidades.join('  ·  '), ML, y);
      y += 4.5;
    }

    // Student Name / Date / Score strip
    setRgb('setFillColor', PALETTE.paper);
    setRgb('setDrawColor', PALETTE.line);
    doc.setLineWidth(0.3);
    doc.roundedRect(ML, y, CW, 9, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    setRgb('setTextColor', PALETTE.ink);
    var stripY = y + 5.7;
    doc.text(isEs ? 'Nombre:' : 'Name:', ML + 3.5, stripY);
    doc.text(isEs ? 'Fecha:' : 'Date:', ML + 106, stripY);
    doc.text(isEs ? 'Nota:' : 'Score:', ML + 148, stripY);
    setRgb('setDrawColor', PALETTE.muted);
    doc.setLineWidth(0.2);
    doc.line(ML + 17, stripY + 0.5, ML + 102, stripY + 0.5);
    doc.line(ML + 117, stripY + 0.5, ML + 144, stripY + 0.5);
    doc.line(ML + 159, stripY + 0.5, ML + CW - 3.5, stripY + 0.5);
    y += 13;

    // ==================== 1. DIAGNOSTIC CONTRAST ====================
    if (M.diagnostico) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      var diagALines = doc.splitTextToSize('A)  ' + M.diagnostico.a, CW - 14);
      var diagBLines = doc.splitTextToSize('B)  ' + M.diagnostico.b, CW - 14);
      var boxH = 10 + (diagALines.length + diagBLines.length) * 4.6 + 4;
      ensureSpace(boxH + 3);

      setRgb('setFillColor', PALETTE.soft);
      setRgb('setDrawColor', PALETTE.line);
      doc.setLineWidth(0.25);
      doc.roundedRect(ML, y, CW, boxH, 1.5, 1.5, 'FD');
      setRgb('setFillColor', PALETTE.red);
      doc.rect(ML, y, 1.8, boxH, 'F');

      var dy = y + 5.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      setRgb('setTextColor', PALETTE.red);
      doc.text(
        isEs ? 'DIAGNÓSTICO RÁPIDO · ¿CUÁL ES LA FORMA CORRECTA? (MARCA UNA)' : 'WARM-UP DIAGNOSTIC · WHICH SENTENCE IS CORRECT? (CHECK ONE)',
        ML + 5, dy
      );
      dy += 5.2;

      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      setRgb('setTextColor', PALETTE.ink);
      // Checkbox A
      setRgb('setDrawColor', PALETTE.ink);
      doc.setLineWidth(0.3);
      doc.rect(ML + 5, dy - 3.1, 3.2, 3.2);
      diagALines.forEach(function (ln, idx) {
        doc.text(ln, ML + 10.5, dy + idx * 4.6);
      });
      dy += diagALines.length * 4.6 + 1.5;

      // Checkbox B
      doc.rect(ML + 5, dy - 3.1, 3.2, 3.2);
      diagBLines.forEach(function (ln, idx) {
        doc.text(ln, ML + 10.5, dy + idx * 4.6);
      });

      y += boxH + 4;
    }

    // ==================== 2. PRAGMATIC RULE & CONTEXT ====================
    if (M.definicion || M.interaccion.length || M.tabla) {
      drawSectionTitle(
        isEs ? 'Fase 1 · Fundamento' : 'Phase 1 · Core Concept',
        isEs ? '¿Para qué se usa y cómo funciona?' : 'When & How to Use It'
      );

      if (M.definicion) {
        doc.setFont('times', 'italic');
        doc.setFontSize(11);
        var defLines = doc.splitTextToSize(M.definicion, CW - 10);
        var defH = defLines.length * 5.2 + 5;
        ensureSpace(defH + 2);
        setRgb('setFillColor', PALETTE.paper);
        doc.rect(ML, y, CW, defH, 'F');
        setRgb('setFillColor', PALETTE.gold);
        doc.rect(ML, y, 1.8, defH, 'F');
        setRgb('setTextColor', PALETTE.ink);
        defLines.forEach(function (ln, idx) {
          doc.text(ln, ML + 5.5, y + 4.8 + idx * 5.2);
        });
        y += defH + 4;
      }

      if (M.interaccion.length) {
        ensureSpace(12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        setRgb('setTextColor', PALETTE.muted);
        doc.text(isEs ? 'EN CONTEXTO:' : 'IN CONTEXT:', ML, y);
        y += 4.2;
        M.interaccion.forEach(function (line) {
          var colonIdx = line.indexOf(': ');
          if (colonIdx > 0 && colonIdx < 22) {
            var spk = line.slice(0, colonIdx + 1);
            var rest = line.slice(colonIdx + 2);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.2);
            var spkW = doc.getTextWidth(spk + ' ');
            var restLines = doc.splitTextToSize(rest, CW - spkW - 3);
            ensureSpace(restLines.length * 4.4 + 1.5);
            setRgb('setTextColor', PALETTE.red);
            doc.text(spk, ML + 2, y);
            doc.setFont('helvetica', 'normal');
            setRgb('setTextColor', PALETTE.ink);
            restLines.forEach(function (rl, idx) {
              doc.text(rl, idx === 0 ? ML + 2 + spkW : ML + 5, y);
              y += 4.4;
            });
            y += 0.6;
          } else {
            writeWrapped(line, ML + 2, CW - 4, 'helvetica', 'normal', 9.2, PALETTE.ink, 4.4);
          }
        });
        y += 2.5;
      }

      // Reference Table
      if (M.tabla && M.tabla.encabezados.length) {
        var cols = M.tabla.encabezados.length;
        var colW = CW / cols;
        ensureSpace(16);

        if (M.tabla.titulo) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          setRgb('setTextColor', PALETTE.ink);
          doc.text(M.tabla.titulo, ML, y);
          y += 3.5;
        }

        function drawTableHeader() {
          setRgb('setFillColor', PALETTE.ink);
          doc.rect(ML, y, CW, 6.8, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.2);
          setRgb('setTextColor', PALETTE.white);
          M.tabla.encabezados.forEach(function (h, ci) {
            var hTxt = doc.splitTextToSize(h, colW - 4)[0] || '';
            doc.text(hTxt, ML + ci * colW + 2.5, y + 4.5);
          });
          y += 6.8;
        }

        drawTableHeader();

        M.tabla.filas.forEach(function (row, ri) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          var cellWrapped = [];
          var maxLines = 1;
          for (var ci = 0; ci < cols; ci++) {
            var val = row[ci] !== undefined ? row[ci] : '';
            var wLines = doc.splitTextToSize(val, colW - 4.5);
            cellWrapped.push(wLines);
            if (wLines.length > maxLines) maxLines = wLines.length;
          }
          var rowH = Math.max(6.2, maxLines * 4.1 + 2.4);
          if (ensureSpace(rowH + 1)) {
            drawTableHeader();
          }
          if (ri % 2 === 1) {
            setRgb('setFillColor', PALETTE.paper);
            doc.rect(ML, y, CW, rowH, 'F');
          }
          setRgb('setDrawColor', PALETTE.line);
          doc.setLineWidth(0.2);
          doc.line(ML, y + rowH, ML + CW, y + rowH);

          for (var ci2 = 0; ci2 < cols; ci2++) {
            doc.setFont('helvetica', ci2 === 0 ? 'bold' : 'normal');
            doc.setFontSize(8.5);
            setRgb('setTextColor', ci2 === 1 ? PALETTE.red : PALETTE.ink);
            cellWrapped[ci2].forEach(function (cl, li) {
              doc.text(cl, ML + ci2 * colW + 2.5, y + 4.3 + li * 4.1);
            });
          }
          y += rowH;
        });
        y += 4;
      }
    }

    // ==================== 3. VOCABULARY WARM-UP ====================
    if (M.vocabulario.length) {
      drawSectionTitle(
        isEs ? 'Vocabulario clave' : 'Key Vocabulary',
        isEs ? 'Palabras esenciales de la lección' : 'Essential Words & Expressions'
      );
      var vColW = (CW - 6) / 2;
      for (var vi = 0; vi < M.vocabulario.length; vi += 2) {
        var leftV = M.vocabulario[vi];
        var rightV = M.vocabulario[vi + 1];
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        var lText = leftV.term + (leftV.detail ? '  -  ' + leftV.detail : '');
        var rText = rightV ? (rightV.term + (rightV.detail ? '  -  ' + rightV.detail : '')) : '';
        var lLines = doc.splitTextToSize(lText, vColW - 4);
        var rLines = rText ? doc.splitTextToSize(rText, vColW - 4) : [];
        var vh = Math.max(lLines.length, rLines.length, 1) * 4.3 + 2.4;
        ensureSpace(vh + 1);

        [leftV, rightV].forEach(function (item, side) {
          if (!item) return;
          var vx = ML + side * (vColW + 6);
          setRgb('setDrawColor', PALETTE.line);
          doc.setLineWidth(0.2);
          doc.line(vx, y + vh - 0.5, vx + vColW, y + vh - 0.5);

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.8);
          setRgb('setTextColor', PALETTE.ink);
          var termStr = item.term;
          var termW = doc.getTextWidth(termStr);
          if (termW < vColW * 0.55 && item.detail) {
            doc.text(termStr, vx + 1, y + 3.8);
            doc.setFont('helvetica', 'normal');
            setRgb('setTextColor', PALETTE.muted);
            var detLines = doc.splitTextToSize(' - ' + item.detail, vColW - termW - 3);
            detLines.forEach(function (dl, di) {
              doc.text(dl, di === 0 ? vx + 1 + termW : vx + 3, y + 3.8 + di * 4.2);
            });
          } else {
            var fullL = doc.splitTextToSize(item.term + (item.detail ? ' - ' + item.detail : ''), vColW - 2);
            fullL.forEach(function (fl, fi) {
              doc.text(fl, vx + 1, y + 3.8 + fi * 4.2);
            });
          }
        });
        y += vh;
      }
      y += 3;
    }

    // ==================== 4. MODEL SENTENCES ====================
    if (M.ejemplos.length) {
      ensureSpace(18);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      setRgb('setTextColor', PALETTE.muted);
      doc.text(isEs ? 'ORACIONES MODELO:' : 'MODEL SENTENCES:', ML, y);
      y += 4;
      M.ejemplos.forEach(function (ex) {
        var tag = '[' + ex.forma.slice(0, 3).toUpperCase() + '] ';
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);
        var tagW = doc.getTextWidth(tag);
        doc.setFont('times', 'normal');
        doc.setFontSize(9.8);
        var exLines = doc.splitTextToSize(ex.texto, CW - tagW - 3);
        ensureSpace(exLines.length * 4.3 + 1);
        doc.setFont('courier', 'bold');
        doc.setFontSize(7.8);
        setRgb('setTextColor', PALETTE.gold);
        doc.text(tag, ML + 1, y);
        doc.setFont('times', 'normal');
        doc.setFontSize(9.8);
        setRgb('setTextColor', PALETTE.ink);
        exLines.forEach(function (el, idx) {
          doc.text(el, idx === 0 ? ML + 1 + tagW : ML + 1 + tagW, y);
          y += 4.3;
        });
      });
      y += 3;
    }

    // ==================== 5. GUIDED PRACTICE ====================
    if (M.ejercicios.length) {
      drawSectionTitle(
        isEs ? 'Fase 2 · Práctica guiada' : 'Phase 2 · Guided Practice',
        isEs ? 'Ejercicios progresivos' : 'Progressive Exercises'
      );

      M.ejercicios.forEach(function (ex) {
        // Banked Choice (Cambridge matching)
        if (ex.tipo === 'banked_choice') {
          ensureSpace(22);
          writeWrapped(ex.prompt, ML, CW, 'helvetica', 'bold', 9.2, PALETTE.ink, 4.4);
          y += 1;
          var bankText = ex.options.map(function (o) { return o.id + '. ' + o.label; }).join('    |    ');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.6);
          var bLines = doc.splitTextToSize(bankText, CW - 8);
          var bh = bLines.length * 4.3 + 4;
          ensureSpace(bh + 2);
          setRgb('setFillColor', PALETTE.paper);
          setRgb('setDrawColor', PALETTE.line);
          doc.roundedRect(ML, y, CW, bh, 1.2, 1.2, 'FD');
          setRgb('setTextColor', PALETTE.ink);
          bLines.forEach(function (bl, bi) {
            doc.text(bl, ML + 4, y + 4.3 + bi * 4.3);
          });
          y += bh + 3;

          ex.items.forEach(function (it) {
            var lineTxt = it.num + '.  [ ___ ]  ' + it.prompt;
            writeWrapped(lineTxt, ML + 2, CW - 4, 'helvetica', 'normal', 9.2, PALETTE.ink, 4.6);
            y += 1;
          });
          y += 2;
          return;
        }

        // Conjugation table
        if (ex.tipo === 'conjugation_table') {
          var rowsH = 12 + ex.filas.length * 6.2;
          ensureSpace(Math.min(rowsH, 32));
          writeWrapped(
            ex.num + '.  ' + (ex.instruccion || (ex.verbo + ' (' + ex.tiempo + ')')),
            ML, CW, 'helvetica', 'bold', 9.4, PALETTE.ink, 4.6
          );
          y += 1;
          ex.filas.forEach(function (f) {
            ensureSpace(6.5);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            setRgb('setTextColor', PALETTE.ink);
            doc.text(f.pronombre, ML + 6, y);
            setRgb('setDrawColor', PALETTE.muted);
            doc.setLineWidth(0.25);
            doc.line(ML + 55, y + 0.6, ML + 125, y + 0.6);
            y += 5.8;
          });
          y += 2;
          return;
        }

        var numPrefix = ex.num + '.  ';

        if (ex.tipo === 'multiple_choice') {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.4);
          var pLines = doc.splitTextToSize(numPrefix + ex.prompt, CW);
          var optJoined = ex.options.map(function (o, i) {
            return String.fromCharCode(97 + i) + ') ' + o;
          }).join('      ');
          var inlineFits = doc.getTextWidth(optJoined) < CW - 8;
          var estH = pLines.length * 4.5 + (inlineFits ? 5.5 : ex.options.length * 4.6) + 2;
          ensureSpace(estH);

          writeWrapped(numPrefix + ex.prompt, ML, CW, 'helvetica', 'normal', 9.4, PALETTE.ink, 4.5);
          if (inlineFits) {
            writeWrapped(optJoined, ML + 6, CW - 6, 'helvetica', 'normal', 8.9, PALETTE.muted, 4.5);
          } else {
            ex.options.forEach(function (o, i) {
              writeWrapped(String.fromCharCode(97 + i) + ')  ' + o, ML + 6, CW - 6, 'helvetica', 'normal', 8.9, PALETTE.muted, 4.3);
            });
          }
          y += 2;
          return;
        }

        if (ex.tipo === 'true_false') {
          var tfLine = numPrefix + '[ T ]  [ F ]   ' + ex.prompt;
          ensureSpace(10);
          writeWrapped(tfLine, ML, CW, 'helvetica', 'normal', 9.4, PALETTE.ink, 4.6);
          y += 1.8;
          return;
        }

        if (ex.tipo === 'gap_fill') {
          ensureSpace(10);
          writeWrapped(numPrefix + ex.prompt, ML, CW, 'helvetica', 'normal', 9.4, PALETTE.ink, 4.8);
          y += 1.8;
          return;
        }

        if (ex.tipo === 'unscramble') {
          ensureSpace(15);
          writeWrapped(numPrefix + (isEs ? 'Ordena:  ' : 'Unscramble:  ') + ex.prompt, ML, CW, 'helvetica', 'normal', 9.2, PALETTE.ink, 4.5);
          y += 2.2;
          setRgb('setDrawColor', PALETTE.muted);
          doc.setLineWidth(0.25);
          doc.line(ML + 6, y, ML + CW, y);
          y += 4.5;
          return;
        }

        if (ex.tipo === 'correct_mistake') {
          ensureSpace(15);
          writeWrapped(numPrefix + (isEs ? 'Corrige el error:  ' : 'Correct the mistake:  ') + '"' + ex.prompt + '"', ML, CW, 'helvetica', 'normal', 9.2, PALETTE.ink, 4.5);
          y += 2.2;
          setRgb('setDrawColor', PALETTE.muted);
          doc.setLineWidth(0.25);
          doc.line(ML + 6, y, ML + CW, y);
          y += 4.5;
          return;
        }

        if (ex.tipo === 'transformation' || ex.tipo === 'write_opposite') {
          ensureSpace(17);
          writeWrapped(numPrefix + ex.prompt, ML, CW, 'helvetica', 'normal', 9.4, PALETTE.ink, 4.5);
          if (ex.instruccion) {
            writeWrapped('-> ' + ex.instruccion, ML + 6, CW - 6, 'helvetica', 'italic', 8.5, PALETTE.muted, 4.2);
          }
          y += 2.2;
          setRgb('setDrawColor', PALETTE.muted);
          doc.setLineWidth(0.25);
          doc.line(ML + 6, y, ML + CW, y);
          y += 4.5;
          return;
        }

        if (ex.tipo === 'ser_estar_haber' || ex.tipo === 'accent_choice') {
          ensureSpace(14);
          if (ex.instruccion) {
            writeWrapped(numPrefix + ex.instruccion, ML, CW, 'helvetica', 'italic', 8.5, PALETTE.muted, 4.2);
            writeWrapped(ex.prompt, ML + 6, CW - 6, 'helvetica', 'normal', 9.4, PALETTE.ink, 4.8);
          } else {
            writeWrapped(numPrefix + ex.prompt, ML, CW, 'helvetica', 'normal', 9.4, PALETTE.ink, 4.8);
          }
          y += 2;
          return;
        }

        // short_answer_production & fallback
        ensureSpace(14);
        writeWrapped(numPrefix + ex.prompt, ML, CW, 'helvetica', 'normal', 9.4, PALETTE.ink, 4.5);
        y += 2.2;
        setRgb('setDrawColor', PALETTE.muted);
        doc.setLineWidth(0.25);
        doc.line(ML + 6, y, ML + CW, y);
        y += 4.5;
      });
    }

    // ==================== 6. READING COMPREHENSION ====================
    if (M.reading) {
      drawSectionTitle(
        isEs ? 'Fase 3 · Lectura' : 'Phase 3 · Reading Comprehension',
        isEs ? 'Lee el texto y responde Verdadero (T) o Falso (F)' : 'Read the Passage & Mark True (T) or False (F)'
      );
      doc.setFont('times', 'normal');
      doc.setFontSize(10.2);
      var rLines = doc.splitTextToSize(M.reading.texto, CW - 10);
      var rH = rLines.length * 4.8 + 7;
      if (rH < PAGE_H - MT - MB) {
        ensureSpace(rH + 3);
        setRgb('setFillColor', PALETTE.paper);
        setRgb('setDrawColor', PALETTE.line);
        doc.setLineWidth(0.3);
        doc.roundedRect(ML, y, CW, rH, 1.5, 1.5, 'FD');
        setRgb('setTextColor', PALETTE.ink);
        rLines.forEach(function (rl, idx) {
          doc.text(rl, ML + 5, y + 5.5 + idx * 4.8);
        });
        y += rH + 5;
      } else {
        writeWrapped(M.reading.texto, ML + 2, CW - 4, 'times', 'normal', 10.2, PALETTE.ink, 4.8);
        y += 4;
      }

      M.reading.preguntas.forEach(function (p) {
        ensureSpace(9);
        writeWrapped(p.num + '.  [ T ]  [ F ]   ' + p.afirmacion, ML, CW, 'helvetica', 'normal', 9.3, PALETTE.ink, 4.6);
        y += 1.5;
      });
      y += 2;
    }

    // ==================== 7. LISTENING & PHONETICS LAB BRIDGE ====================
    if (M.listening) {
      var gapStr = M.listening.gaps.length
        ? (isEs ? 'Palabras foco del audio: ' : 'Target audio words: ') + M.listening.gaps.join('  ·  ')
        : '';
      var bridgeDesc = isEs
        ? 'Practica el audio humanizado de este tema y tu entonación en línea en la página interactiva de Práctica y el Laboratorio de Fonética.'
        : 'Listen to the native dialogue and practice key pronunciation online on the interactive Practice page & Phonetics Lab.';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      var bdLines = doc.splitTextToSize(bridgeDesc, CW - 10);
      var gLines = gapStr ? doc.splitTextToSize(gapStr, CW - 10) : [];
      var lBoxH = 10 + (bdLines.length + gLines.length) * 4.2 + 3;
      ensureSpace(lBoxH + 2);

      setRgb('setFillColor', PALETTE.soft);
      setRgb('setDrawColor', PALETTE.gold);
      doc.setLineWidth(0.35);
      doc.roundedRect(ML, y, CW, lBoxH, 1.5, 1.5, 'FD');

      var ly = y + 5.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      setRgb('setTextColor', PALETTE.ink);
      doc.text(isEs ? 'LISTENING & LABORATORIO DE FONÉTICA' : 'LISTENING & PHONETICS LAB', ML + 4.5, ly);
      ly += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      setRgb('setTextColor', PALETTE.muted);
      bdLines.forEach(function (bl) {
        doc.text(bl, ML + 4.5, ly);
        ly += 4.1;
      });
      if (gLines.length) {
        doc.setFont('helvetica', 'bold');
        setRgb('setTextColor', PALETTE.red);
        gLines.forEach(function (gl) {
          doc.text(gl, ML + 4.5, ly);
          ly += 4.1;
        });
      }
      y += lBoxH + 3;
    }

    // ==================== FINAL PAGE: DETACHABLE ANSWER KEY ====================
    var hasAnswers = M.includeAnswers && (
      M.answers.diagnostico || M.answers.practica.length || M.answers.reading.length
    );

    if (hasAnswers) {
      doc.addPage();
      y = MT;

      setRgb('setFillColor', PALETTE.green);
      doc.rect(ML, y, CW, 1.2, 'F');
      y += 6;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      setRgb('setTextColor', PALETTE.green);
      doc.text(isEs ? 'HOJA DESPRENDIBLE · AUTOCORRECCIÓN Y DOCENTE' : 'DETACHABLE SHEET · SELF-CHECK & TEACHER KEY', ML, y);
      y += 5.5;

      doc.setFont('times', 'bold');
      doc.setFontSize(16);
      setRgb('setTextColor', PALETTE.ink);
      doc.text((isEs ? 'Clave de respuestas - ' : 'Answer Key - ') + M.tema, ML, y);
      y += 5.5;

      setRgb('setDrawColor', PALETTE.line);
      doc.setLineWidth(0.35);
      doc.line(ML, y, ML + CW, y);
      y += 6;

      if (M.answers.diagnostico) {
        writeWrapped(
          (isEs ? 'Diagnóstico: ' : 'Diagnostic: ') + M.answers.diagnostico,
          ML, CW, 'helvetica', 'bold', 9.2, PALETTE.green, 4.6
        );
        y += 3;
      }

      if (M.answers.practica.length) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        setRgb('setTextColor', PALETTE.ink);
        doc.text(isEs ? 'Práctica guiada' : 'Guided Practice', ML, y);
        y += 4.8;

        // Compact 2-column answer key
        var aColW = (CW - 8) / 2;
        for (var ai = 0; ai < M.answers.practica.length; ai += 2) {
          var aL = M.answers.practica[ai];
          var aR = M.answers.practica[ai + 1];
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.6);
          var lAnsLines = doc.splitTextToSize(aL.num + '. ' + aL.answer, aColW);
          var rAnsLines = aR ? doc.splitTextToSize(aR.num + '. ' + aR.answer, aColW) : [];
          var rowH2 = Math.max(lAnsLines.length, rAnsLines.length) * 4.2 + 1.5;
          ensureSpace(rowH2);

          setRgb('setTextColor', PALETTE.ink);
          lAnsLines.forEach(function (ln, idx) {
            doc.text(ln, ML, y + idx * 4.2);
          });
          rAnsLines.forEach(function (ln, idx) {
            doc.text(ln, ML + aColW + 8, y + idx * 4.2);
          });
          y += rowH2;
        }
        y += 4;
      }

      if (M.answers.reading.length) {
        ensureSpace(14);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        setRgb('setTextColor', PALETTE.ink);
        doc.text(isEs ? 'Lectura (Reading)' : 'Reading Comprehension', ML, y);
        y += 4.8;
        var rKeyLine = M.answers.reading.map(function (r) { return r.num + '. ' + r.answer; }).join('     ·     ');
        writeWrapped(rKeyLine, ML, CW, 'helvetica', 'normal', 9, PALETTE.ink, 4.6);
      }
    }

    // ==================== RUNNING FOOTER ON ALL PAGES ====================
    var totalPages = doc.internal.getNumberOfPages();
    for (var p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      setRgb('setDrawColor', PALETTE.line);
      doc.setLineWidth(0.25);
      doc.line(ML, PAGE_H - 12, ML + CW, PAGE_H - 12);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      setRgb('setTextColor', PALETTE.muted);
      var footLeft = M.brand + '  ·  ' + M.nivel + '  ·  ' + M.tema;
      if (footLeft.length > 78) footLeft = footLeft.slice(0, 75) + '...';
      doc.text(footLeft, ML, PAGE_H - 8);

      var footRight = (isEs ? 'Página ' : 'Page ') + p + (isEs ? ' de ' : ' of ') + totalPages;
      doc.text(footRight, ML + CW - doc.getTextWidth(footRight), PAGE_H - 8);
    }

    return doc;
  }

  // ==================== ON-DEMAND jsPDF LOADER ====================
  var _jspdfPromise = null;

  function loadJsPDF() {
    if (root.jspdf && root.jspdf.jsPDF) return Promise.resolve(root.jspdf.jsPDF);
    if (root.jsPDF) return Promise.resolve(root.jsPDF);
    if (_jspdfPromise) return _jspdfPromise;

    _jspdfPromise = new Promise(function (resolve, reject) {
      var idx = 0;
      function tryNext() {
        if (idx >= JSPDF_CDNS.length) {
          _jspdfPromise = null;
          reject(new Error('Could not load jsPDF library'));
          return;
        }
        var s = document.createElement('script');
        s.src = JSPDF_CDNS[idx++];
        s.async = true;
        s.onload = function () {
          var ctor = (root.jspdf && root.jspdf.jsPDF) || root.jsPDF;
          if (ctor) resolve(ctor);
          else tryNext();
        };
        s.onerror = tryNext;
        document.head.appendChild(s);
      }
      tryNext();
    });
    return _jspdfPromise;
  }

  /**
   * One-click PDF download from an in-memory SEQUENCE_DATA object.
   */
  function downloadPdf(D, opts) {
    opts = opts || {};
    if (!D) return Promise.reject(new Error('No SEQUENCE_DATA available'));
    return loadJsPDF().then(function (jsPDFCtor) {
      var doc = buildPdfDoc(jsPDFCtor, D, opts);
      var slug = cleanText(D.id || 'english-aurora-worksheet').replace(/[^a-zA-Z0-9_-]/g, '');
      var suffix = opts.includeAnswers === false ? '-student' : '';
      doc.save(slug + suffix + '.pdf');
      return true;
    }).catch(function (err) {
      // Graceful fallback if offline / CDN blocked
      if (typeof root.print === 'function') {
        root.print();
        return false;
      }
      throw err;
    });
  }

  /**
   * One-click PDF download by topic ID (used from fichas-imprimibles.html or hubs).
   * Falls back to opening preview/{id}.html?pdf=1 if fetch is blocked (e.g. file://).
   */
  function downloadByTopicId(topicId, nivel, opts) {
    opts = opts || {};
    var isEs = String(topicId || '').indexOf('es-') === 0;
    var lvl = (nivel || inferLevelFromId(topicId)).toUpperCase();
    var base = opts.basePath !== undefined ? opts.basePath : '../';
    var url = base + (isEs ? 'contenido_es/' : 'contenido/') + lvl + '/' + topicId + '.json';

    return fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        return downloadPdf(data, opts);
      })
      .catch(function () {
        // file:// CORS fallback: open preview page with auto-download flag
        var keyParam = opts.includeAnswers === false ? '&key=0' : '';
        root.open(base + 'preview/' + topicId + '.html?pdf=1' + keyParam, '_blank');
        return false;
      });
  }

  var api = {
    cleanText: cleanText,
    extractWorksheetModel: extractWorksheetModel,
    buildPdfDoc: buildPdfDoc,
    downloadPdf: downloadPdf,
    downloadByTopicId: downloadByTopicId
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.EAPdf = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
