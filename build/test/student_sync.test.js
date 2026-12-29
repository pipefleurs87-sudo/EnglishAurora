import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sync = require('../../js/ea-student-sync.js');

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

describe('EAStudentSync — token resolution', () => {
  it('resolves legacy aliases while preserving valid 22-char tokens starting with T', () => {
    assert.equal(sync.resolveTokenAlias('TUAFxr6SWGQBN5SYBarq3td2'), 'UAFxr6SWGQBN5SYBarq3td');
    assert.equal(sync.resolveTokenAlias('ThDvw4pjkFyrCS6jQYPf7pY'), 'hDvw4pjkFyrCS6jQYPf7pY');
    // Valid 22-char student token starting with T must NEVER be stripped
    assert.equal(sync.resolveTokenAlias('T9xK2mP7qR4vW8nL3cB5yZ'), 'T9xK2mP7qR4vW8nL3cB5yZ');
  });

  it('prefers URL ?t= and persists to session/local storage; falls back when URL omits ?t=', () => {
    const ss = makeStorage();
    const ls = makeStorage();
    const res1 = sync.getStudentToken({ search: '?t=T9xK2mP7qR4vW8nL3cB5yZ', sessionStorage: ss, localStorage: ls });
    assert.equal(res1.token, 'T9xK2mP7qR4vW8nL3cB5yZ');
    assert.equal(res1.source, 'url');
    assert.equal(ls.getItem('ea_student_token'), 'T9xK2mP7qR4vW8nL3cB5yZ');

    // Simulates navigating to preview/a1-greetings-and-farewells-01.html after URL ?t= was dropped
    const res2 = sync.getStudentToken({ search: '', sessionStorage: makeStorage(), localStorage: ls });
    assert.equal(res2.token, 'T9xK2mP7qR4vW8nL3cB5yZ');
    assert.equal(res2.source, 'local');
  });
});

describe('EAStudentSync — score parsing', () => {
  it('parses English and Spanish preview practice score strings', () => {
    assert.deepEqual(
      sync.parsePracticeScoreText('Score: 18/20 answered · 24 total'),
      { ok: 18, ans: 20, total: 24, score: 90 }
    );
    assert.deepEqual(
      sync.parsePracticeScoreText('Puntuación: 15/16 respondidas'),
      { ok: 15, ans: 16, total: 16, score: 94 }
    );
    assert.equal(sync.parsePracticeScoreText('Nothing answered yet — try a few first.'), null);
  });

  it('parses evaluacion exam score strings', () => {
    assert.deepEqual(
      sync.parseExamScoreText('Score: 19/20 · 95% · ✦ star lit on the 3D map'),
      { ok: 19, ans: 20, total: 20, score: 95 }
    );
  });
});

describe('EAStudentSync — task matching & Firestore cloud sync', () => {
  it('matches pending practice and exam tasks accurately without prematurely closing exam tasks on practice', () => {
    const pracTask = { id: 't1', temaId: 'a1-greetings-and-farewells-01', tipo: 'practica', estado: 'pendiente' };
    const examTask = { id: 't2', temaId: 'a1-greetings-and-farewells-01', tipo: 'examen', estado: 'pendiente' };
    const doneTask = { id: 't3', temaId: 'a1-greetings-and-farewells-01', tipo: 'practica', estado: 'hecha' };

    assert.equal(sync.taskMatchesCompletion(pracTask, 'a1-greetings-and-farewells-01', 'practica'), true);
    assert.equal(sync.taskMatchesCompletion(examTask, 'a1-greetings-and-farewells-01', 'practica'), false);
    assert.equal(sync.taskMatchesCompletion(examTask, 'a1-greetings-and-farewells-01', 'examen'), true);
    assert.equal(sync.taskMatchesCompletion(pracTask, 'a1-greetings-and-farewells-01', 'examen'), true);
    assert.equal(sync.taskMatchesCompletion(doneTask, 'a1-greetings-and-farewells-01', 'practica'), false);
  });

  it('falls back to Firestore REST when SDK fails and auto-completes pending tasks even without tareaId in URL', async () => {
    const calls = [];
    const failingDb = {
      collection: () => ({
        doc: () => ({
          collection: () => ({
            add: () => Promise.reject(new Error('sdk_offline')),
            get: () => Promise.reject(new Error('sdk_offline')),
            doc: () => ({ update: () => Promise.reject(new Error('sdk_offline')) })
          })
        })
      })
    };

    const fakeFetch = async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
      if ((init.method || 'GET') === 'POST' && url.includes('/resultados?')) {
        return { ok: true, status: 200, json: async () => ({ name: 'ok' }) };
      }
      if ((init.method || 'GET') === 'GET' && url.includes('/tareas?pageSize=300')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            documents: [
              {
                name: 'projects/p/databases/(default)/documents/estudiantes/DORITA_TOK/tareas/task_greet_01',
                fields: {
                  temaId: { stringValue: 'a1-greetings-and-farewells-01' },
                  tipo: { stringValue: 'practica' },
                  estado: { stringValue: 'pendiente' }
                }
              },
              {
                name: 'projects/p/databases/(default)/documents/estudiantes/DORITA_TOK/tareas/task_art_01',
                fields: {
                  temaId: { stringValue: 'a1-articles-01' },
                  tipo: { stringValue: 'practica' },
                  estado: { stringValue: 'pendiente' }
                }
              }
            ]
          })
        };
      }
      if (init.method === 'PATCH' && url.includes('/tareas/task_greet_01')) {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const res = await sync.saveResultAndCompleteTasks({
      token: 'DORITA_TOK',
      temaId: 'a1-greetings-and-farewells-01',
      tema: 'Greetings — Open Social Interactions',
      nivel: 'A1',
      tipo: 'practica',
      taskMatchTipo: 'practica',
      tareaId: '', // opened from Galaxy or preview/ without &tarea=
      score: 92,
      ok: 23,
      ans: 25,
      total: 25,
      origen: 'preview',
      db: failingDb,
      fetchImpl: fakeFetch
    });

    assert.equal(res.ok, true);
    assert.equal(res.method, 'rest');
    assert.equal(res.score, 92);
    assert.deepEqual(res.tasksCompleted, ['task_greet_01']);

    const postCall = calls.find((c) => c.method === 'POST');
    assert.ok(postCall, 'must POST result via REST fallback');
    assert.equal(postCall.body.fields.temaId.stringValue, 'a1-greetings-and-farewells-01');
    assert.equal(postCall.body.fields.score.integerValue, '92');

    const patchCalls = calls.filter((c) => c.method === 'PATCH');
    assert.equal(patchCalls.length, 1);
    assert.ok(patchCalls[0].url.includes('/tareas/task_greet_01'));
    assert.equal(patchCalls[0].body.fields.estado.stringValue, 'hecha');
  });

  it('always uses add() on retries via SDK so create-only Firestore rules never reject improved scores', async () => {
    const added = [];
    const updatedTasks = [];
    const fakeDb = {
      collection: () => ({
        doc: () => ({
          collection: (sub) => {
            if (sub === 'resultados') {
              return {
                add: async (doc) => {
                  added.push(doc);
                  return {
                    id: 'res_' + added.length,
                    update: async () => { throw new Error('PERMISSION_DENIED: update not allowed'); }
                  };
                }
              };
            }
            return {
              get: async () => ({
                docs: [
                  {
                    id: 'task_art_01',
                    data: () => ({ temaId: 'a1-articles-01', tipo: 'practica', estado: 'pendiente' })
                  }
                ]
              }),
              doc: (id) => ({
                update: async (patch) => { updatedTasks.push({ id, patch }); }
              })
            };
          }
        })
      })
    };

    const r1 = await sync.saveResultAndCompleteTasks({
      token: 'DORITA_TOK',
      temaId: 'a1-articles-01',
      tema: 'Articles — a / an / the',
      nivel: 'A1',
      score: 60,
      db: fakeDb
    });
    const r2 = await sync.saveResultAndCompleteTasks({
      token: 'DORITA_TOK',
      temaId: 'a1-articles-01',
      tema: 'Articles — a / an / the',
      nivel: 'A1',
      score: 95,
      db: fakeDb
    });

    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(added.length, 2);
    assert.equal(added[1].score, 95);
    assert.ok(updatedTasks.some((u) => u.id === 'task_art_01' && u.patch.estado === 'hecha'));
  });
});
