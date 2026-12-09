'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const EAPhonetics = require('../../js/ea-phonetics.js');
const EAParesMinimos = require('../../js/ea-pares-minimos.js');
const ROOT = path.resolve(__dirname, '..', '..');

test('banco-pronunciacion.json manifest covers all A1-C1 sprites and 89 English lessons', () => {
  const manifestPath = path.join(ROOT, 'datos', 'banco-pronunciacion.json');
  assert.ok(fs.existsSync(manifestPath), 'datos/banco-pronunciacion.json must exist');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const expectedSprites = ['A1', 'A2', 'B1', 'B2', 'C1', 'pares'];
  for (const spName of expectedSprites) {
    const sp = manifest.sprites && manifest.sprites[spName];
    assert.ok(sp, `Sprite '${spName}' metadata must exist`);
    const spriteFile = path.join(ROOT, sp.file);
    assert.ok(fs.existsSync(spriteFile), `Sprite file ${sp.file} must exist on disk`);
    assert.equal(fs.statSync(spriteFile).size, sp.bytes, `Byte size mismatch for ${sp.file}`);
  }

  const lessonIds = Object.keys(manifest.lessons || {});
  assert.ok(lessonIds.length >= 81, `Expected >=81 English lessons indexed, got ${lessonIds.length}`);

  for (const id of lessonIds) {
    for (const w of manifest.lessons[id].words) {
      const entry = manifest.words[w];
      assert.ok(entry, `Word '${w}' from ${id} must exist in manifest.words`);
      const sp = manifest.sprites[entry.sprite];
      assert.ok(sp, `Sprite '${entry.sprite}' for '${w}' must exist`);
      assert.ok(entry.end > entry.start, `Word '${w}' must have end > start`);
      assert.ok(entry.end <= sp.duration + 0.05, `Word '${w}' must fit inside sprite '${entry.sprite}'`);
      assert.ok(entry.tip && entry.tip.length > 5, `Word '${w}' must have a phonetic tip`);
    }
  }
});

test('all minimal-pair contrast words exist in the humanized pronunciation sprite bank', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'datos', 'banco-pronunciacion.json'), 'utf8')
  );
  assert.equal(EAParesMinimos.MINIMAL_PAIRS_DB.length, 12);

  for (const fam of EAParesMinimos.MINIMAL_PAIRS_DB) {
    assert.ok(fam.mouthA && fam.mouthA.tongue && fam.mouthB && fam.mouthB.tongue);
    assert.ok(fam.pairs.length >= 2, `Family ${fam.id} should have >=2 pairs`);
    for (const pr of fam.pairs) {
      assert.ok(manifest.words[pr.a.toLowerCase()], `Minimal pair word '${pr.a}' missing from audio bank`);
      assert.ok(manifest.words[pr.b.toLowerCase()], `Minimal pair word '${pr.b}' missing from audio bank`);
    }
  }

  assert.equal(EAParesMinimos.findMinimalPairForWord('rich').id, 'i-tense-lax');
  assert.equal(EAParesMinimos.findMinimalPairForWord('spain').id, 's-cluster');
  assert.equal(EAParesMinimos.findMinimalPairForWord('think').id, 'th-voiceless');
  assert.equal(EAParesMinimos.findMinimalPairForWord('never').id, 'v-vs-b');
});

test('extractLessonLexicon prioritizes listening gaps and vocabulary without duplicates', () => {
  const data = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'contenido', 'B1', 'b1-conditionals-0-1-2-01.json'), 'utf8')
  );
  const lex = EAPhonetics.extractLessonLexicon(data);
  assert.ok(lex.length >= 40);
  assert.equal(lex[0].word, 'lottery');
  assert.ok(lex[0].sources.includes('gap'));

  const keys = lex.map(x => x.word);
  assert.equal(new Set(keys).size, keys.length, 'Lexicon words must be unique');
  assert.ok(keys.includes('sofía'), 'Accented names like Sofía must remain intact');
  assert.ok(!keys.includes('sof'), 'Accented names must not split on non-ASCII letters');
});

test('buildLabUrl constructs clean query parameters for word and listening line links', () => {
  const wordUrl = EAPhonetics.buildLabUrl({
    basePath: '../',
    tema: 'b1-conditionals-0-1-2-01',
    palabra: 'lottery',
    texto: 'lottery'
  });
  assert.equal(
    wordUrl,
    '../pronunciacion.html?tema=b1-conditionals-0-1-2-01&palabra=lottery&texto=lottery'
  );

  const lineUrl = EAPhonetics.buildLabUrl({
    basePath: '../',
    tema: 'b1-conditionals-0-1-2-01',
    linea: 1,
    texto: 'What would you do?'
  });
  assert.match(lineUrl, /^\.\.\/pronunciacion\.html\?tema=b1-conditionals-0-1-2-01&linea=1&texto=/);

  const aulaUrl = EAPhonetics.buildLabUrl({
    basePath: 'https://pipefleurs87-sudo.github.io/EnglishAurora',
    tema: 'a1-review-identity-01',
    palabra: 'garden',
    extraParams: { from: 'aula' }
  });
  assert.equal(
    aulaUrl,
    'https://pipefleurs87-sudo.github.io/EnglishAurora/pronunciacion.html?tema=a1-review-identity-01&palabra=garden&from=aula'
  );
});

test('Aula practice pages and site navigation expose the Pronunciation Lab', () => {
  const ejercicioHtml = fs.readFileSync(path.join(ROOT, 'aula', 'ejercicio.html'), 'utf8');
  assert.match(ejercicioHtml, /ea-phonetics\.js/, 'aula/ejercicio.html must load ea-phonetics.js');
  assert.match(ejercicioHtml, /mountOnPracticePage\(/, 'aula/ejercicio.html must mount Pronunciation Bank');
  assert.match(ejercicioHtml, /pronunciacion\.html\?tema=/, 'aula/ejercicio.html modebar must link to Pronunciation Lab');

  const refuerzoHtml = fs.readFileSync(path.join(ROOT, 'aula', 'refuerzo.html'), 'utf8');
  assert.match(refuerzoHtml, /ea-phonetics\.js/, 'aula/refuerzo.html must load ea-phonetics.js');
  assert.match(refuerzoHtml, /pronunciacion\.html\?tema=/, 'aula/refuerzo.html modebar must link to Pronunciation Lab');

  const estudianteHtml = fs.readFileSync(path.join(ROOT, 'aula', 'estudiante.html'), 'utf8');
  assert.match(estudianteHtml, /pronunciacion\.html/, 'aula/estudiante.html must expose Pronunciation Lab');

  const eaNavJs = fs.readFileSync(path.join(ROOT, 'js', 'ea-nav.js'), 'utf8');
  assert.match(eaNavJs, /pronunciacion\.html\?tema=/, 'js/ea-nav.js must add Pronunciation Lab link in modebar');
});
