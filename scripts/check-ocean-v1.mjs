import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';

const source = await fs.readFile('src/prototype/oceanMedia.ts', 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext}}).outputText;
const {oceanMedia, oceanProgress, oceanPhase, oceanFilmTime} = await import(
  'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
);

assert.equal(oceanProgress(-10, 0, 100), 0);
assert.equal(oceanProgress(200, 0, 100), 1);
assert.equal(oceanProgress(50, 0, 100), .5);
assert.deepEqual([0, .3, .9].map(oceanPhase), ['surface', 'dive', 'underwater']);
const [start, end] = oceanMedia.diveRange;
assert.deepEqual([0, .2, .8, 1].map(oceanFilmTime), [start, start, end, end]);
const forward = [.2, .35, .5, .65, .8].map(oceanFilmTime);
assert.ok(forward.every((time, i) => i === 0 || time > forward[i - 1]));
assert.deepEqual([.8, .65, .5, .35, .2].map(oceanFilmTime), forward.toReversed());
const {film, surfaceMotion, underwaterMotion, surfacePoster, underwaterPoster, referenceFilm, referencePoster} = oceanMedia;
for (const file of [film, surfaceMotion, underwaterMotion, surfacePoster, underwaterPoster, referenceFilm, referencePoster]) {
  assert.ok((await fs.stat('public' + file)).size > 0);
}
console.log('PASS: forward and reverse source timing, local clips and posters.');
