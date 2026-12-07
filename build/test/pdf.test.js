'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const EAPdf = require('../../js/ea-pdf.js');
const ROOT = path.resolve(__dirname, '..', '..');

function walkJson(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJson(p));
    else if (entry.isFile() && entry.name.endsWith('.json')) out.push(p);
  }
  return out;
}

/**
 * Lightweight deterministic jsPDF double that validates coordinates, fonts,
 * colors, page counts, and captures rendered text without external dependencies.
 */
function createMockJsPDF() {
  return class MockJsPDF {
    constructor() {
      this._pages = [[]];
      this._cur = 0;
      this._fontSize = 10;
      this.internal = {
        pageSize: { getWidth: () => 210, getHeight: () => 297 },
        getNumberOfPages: () => this._pages.length
      };
    }
    addPage() {
      this._pages.push([]);
      this._cur = this._pages.length - 1;
    }
    setPage(p) {
      assert.ok(p >= 1 && p <= this._pages.length, `Invalid page ${p}`);
      this._cur = p - 1;
    }
    setFont() {}
    setFontSize(sz) {
      assert.ok(Number.isFinite(sz) && sz > 0, `Invalid font size ${sz}`);
      this._fontSize = sz;
    }
    setTextColor(r, g, b) {
      assert.ok([r, g, b].every(Number.isFinite), 'Invalid RGB text color');
    }
    setFillColor(r, g, b) {
      assert.ok([r, g, b].every(Number.isFinite), 'Invalid RGB fill color');
    }
    setDrawColor(r, g, b) {
      assert.ok([r, g, b].every(Number.isFinite), 'Invalid RGB draw color');
    }
    setLineWidth(w) {
      assert.ok(Number.isFinite(w) && w >= 0);
    }
    getTextWidth(str) {
      return String(str).length * (this._fontSize * 0.22);
    }
    splitTextToSize(str, maxW) {
      assert.ok(Number.isFinite(maxW) && maxW > 0, `Invalid maxW ${maxW}`);
      const words = String(str).split(/\s+/);
      const lines = [];
      let cur = '';
      for (const w of words) {
        const cand = cur ? cur + ' ' + w : w;
        if (this.getTextWidth(cand) > maxW && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = cand;
        }
      }
      if (cur || !lines.length) lines.push(cur);
      return lines;
    }
    text(str, x, y) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y), `Invalid text coords (${x},${y})`);
      this._pages[this._cur].push(String(str));
    }
    rect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isFinite), 'Invalid rect coords');
    }
    roundedRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isFinite), 'Invalid roundedRect coords');
    }
    line(x1, y1, x2, y2) {
      assert.ok([x1, y1, x2, y2].every(Number.isFinite), 'Invalid line coords');
    }
    save() {}
  };
}

test('cleanText preserves Spanish accents and strips emojis/unsupported symbols', () => {
  const input = '🇨🇴 Sofía **place** → ¿Dónde está niño? — “café” ✓';
  const out = EAPdf.cleanText(input);
  assert.match(out, /Sofía/);
  assert.match(out, /¿Dónde está niño\?/);
  assert.match(out, /->/);
  assert.doesNotMatch(out, /\*\*/);
  assert.doesNotMatch(out, /🇨🇴/);
  assert.doesNotMatch(out, /→/);
});

test('extractWorksheetModel succeeds across every English and Spanish lesson JSON', () => {
  const files = [
    ...walkJson(path.join(ROOT, 'contenido')),
    ...walkJson(path.join(ROOT, 'contenido_es'))
  ];
  assert.ok(files.length >= 81, `Expected >=81 JSON lessons, got ${files.length}`);

  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!data.id || !data.fases) continue; // skip non-lesson catalog files if any
    const model = EAPdf.extractWorksheetModel(data, { includeAnswers: true });
    assert.ok(model.tema.length > 0, `Empty tema in ${file}`);
    assert.ok(model.nivel.length >= 2, `Invalid nivel in ${file}`);
  }
});

test('buildPdfDoc renders A1, B1, C1 and Spanish lessons with detachable Answer Key', () => {
  const MockJsPDF = createMockJsPDF();
  const sampleFiles = [
    path.join(ROOT, 'contenido', 'A1', 'a1-to-be-nationalities-01.json'),
    path.join(ROOT, 'contenido', 'B1', 'b1-conditionals-0-1-2-01.json'),
    path.join(ROOT, 'contenido', 'C1', 'c1-inversion-01.json'),
    path.join(ROOT, 'contenido_es', 'A1', 'es-a1-genero-numero-01.json')
  ].filter(f => fs.existsSync(f));

  assert.ok(sampleFiles.length >= 3);

  for (const file of sampleFiles) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const docWithKey = EAPdf.buildPdfDoc(MockJsPDF, data, { includeAnswers: true });
    const docNoKey = EAPdf.buildPdfDoc(MockJsPDF, data, { includeAnswers: false });

    assert.ok(docWithKey.internal.getNumberOfPages() >= 2, `Expected >=2 pages with key for ${data.id}`);
    assert.ok(
      docWithKey.internal.getNumberOfPages() > docNoKey.internal.getNumberOfPages(),
      `Answer key should start on its own page for ${data.id}`
    );

    const lastPageText = docWithKey._pages[docWithKey._pages.length - 1].join(' ');
    assert.match(lastPageText, /Answer Key|Clave de respuestas/i);

    const allNoKeyText = docNoKey._pages.flat().join(' ');
    assert.doesNotMatch(allNoKeyText, /DETACHABLE SHEET|HOJA DESPRENDIBLE/i);
  }
});

test('buildPdfDoc handles banked_choice, conjugation_table, and accent_choice exercises', () => {
  const MockJsPDF = createMockJsPDF();
  const synthetic = {
    id: 'b2-synthetic-test-01',
    nivel: 'B2',
    tema: 'Synthetic Coverage Test',
    habilidades: ['grammar', 'reading'],
    fases: {
      inicio: { definicion_pragmatica: 'Covers all extended exercise types.' },
      practica: {
        ejercicios: [
          {
            tipo: 'banked_choice',
            prompt: 'Match speaker to opinion:',
            options: [{ id: 'A', label: 'Sofía' }, { id: 'B', label: 'Ben' }],
            items: [{ id: 'i1', prompt: 'Prefers morning routines.', answer: 'A' }]
          },
          {
            tipo: 'conjugation_table',
            verbo: 'tener',
            tiempo: 'Presente',
            instruccion: 'Completa:',
            filas: [{ id: 'f1', pronombre: 'yo', respuesta: 'tengo' }]
          },
          {
            tipo: 'accent_choice',
            instruccion: 'Elige tilde:',
            oracion: '¿___ tienes ___ libro?',
            huecos: [
              { id: 'h1', opciones: ['Tú', 'Tu'], respuesta: 'Tú' },
              { id: 'h2', opciones: ['tú', 'tu'], respuesta: 'tu' }
            ]
          }
        ]
      }
    }
  };

  const doc = EAPdf.buildPdfDoc(MockJsPDF, synthetic, { includeAnswers: true });
  const text = doc._pages.flat().join('\n');
  assert.match(text, /A\. Sofía/);
  assert.match(text, /tengo/);
  assert.match(text, /\(Tú \/ Tu\)/);
});
