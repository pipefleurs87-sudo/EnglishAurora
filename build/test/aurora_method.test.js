'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const AM = require('../../js/ea-aurora-method.js');

function createMemStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

test('Aurora Method defines exact 5-step order: Entiende -> Practica -> Pronuncia -> Juega -> Aprueba', () => {
  assert.deepEqual(
    AM.STEPS.map(s => s.key),
    ['entiende', 'practica', 'pronuncia', 'juega', 'aprueba']
  );
  assert.deepEqual(
    AM.STEPS.map(s => s.labelEs),
    ['Entiende', 'Practica', 'Pronuncia', 'Juega', 'Aprueba']
  );
});

test('markStep progresses star states apagada -> tenue -> brillante -> supernova and awards Essence once per step', () => {
  const st = createMemStorage();
  const id = 'b1-conditionals-0-1-2-01';

  assert.equal(AM.getStarVisualState(id, st), 'apagada');
  assert.equal(AM.getNextStep(id, 'entiende', st).key, 'practica');

  AM.markStep(id, 'entiende', {}, st);
  assert.equal(AM.getStarVisualState(id, st), 'tenue');
  assert.equal(st.getItem('esenciaAurora'), '10');

  // Re-marking same step must NOT double-award Essence
  AM.markStep(id, 'entiende', {}, st);
  assert.equal(st.getItem('esenciaAurora'), '10');

  AM.markStep(id, 'practica', {}, st);
  AM.markStep(id, 'pronuncia', {}, st);
  assert.equal(AM.getStarVisualState(id, st), 'brillante');
  assert.equal(AM.getNextStep(id, 'pronuncia', st).key, 'juega');

  AM.markStep(id, 'juega', {}, st);
  AM.markStep(id, 'aprueba', { score: 92 }, st);
  assert.equal(AM.getStarVisualState(id, st), 'supernova');
  assert.equal(AM.getNextStep(id, 'aprueba', st), null);
  assert.equal(st.getItem('esenciaAurora'), '70'); // 10+10+10+10+30
});

test('getSummary aggregates lit and supernova stars accurately', () => {
  const st = createMemStorage();
  AM.markStep('a1-to-be-nationalities-01', 'aprueba', { score: 90 }, st);
  AM.markStep('b1-conditionals-0-1-2-01', 'entiende', {}, st);
  AM.markStep('b1-conditionals-0-1-2-01', 'practica', {}, st);
  AM.markStep('b1-conditionals-0-1-2-01', 'pronuncia', {}, st);
  AM.markStep('c1-inversion-01', 'entiende', {}, st);

  const sum = AM.getSummary(
    ['a1-to-be-nationalities-01', 'b1-conditionals-0-1-2-01', 'c1-inversion-01', 'a1-articles-01'],
    st
  );
  assert.equal(sum.total, 4);
  assert.equal(sum.lit, 2);
  assert.equal(sum.supernova, 1);
  assert.equal(sum.started, 3);
  assert.equal(sum.stepsDone, 5);
});

test('detectCurrentStep maps URL pathnames accurately', () => {
  assert.equal(AM.detectCurrentStep('/leccion/a1-articles-01.html'), 'entiende');
  assert.equal(AM.detectCurrentStep('/preview/a1-articles-01.html'), 'practica');
  assert.equal(AM.detectCurrentStep('/pronunciacion.html'), 'pronuncia');
  assert.equal(AM.detectCurrentStep('/juegos/a1-articles-01.html'), 'juega');
  assert.equal(AM.detectCurrentStep('/evaluacion/a1-articles-01.html'), 'aprueba');
});
