import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';

const source = await fs.readFile('src/prototype/oceanMedia.ts', 'utf8');
const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext}}).outputText;
const {oceanMedia, oceanProgress, oceanPhase, oceanFilmTime, oceanSeekTime, oceanClips} = await import(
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
assert.equal(oceanSeekTime(.2), 0);
assert.ok(Math.abs(oceanSeekTime(.5) - 3.35) < 1e-6);
assert.ok(Math.abs(oceanSeekTime(.8) - 6.7) < 1e-6);
const {surfacePoster, underwaterPoster, referenceFilm, referencePoster} = oceanMedia;
for (const file of [surfacePoster, underwaterPoster, referenceFilm, referencePoster, '/media/about/glass-orb.webp']) {
  assert.ok((await fs.stat('public' + file)).size > 0);
}
for (const portrait of [false, true]) {
  const clips = oceanClips(portrait);
  for (const phase of ['surface', 'dive', 'underwater']) {
    const file = clips[phase];
    assert.equal(file, '/media/ocean/web/' + (portrait ? 'portrait-' : 'wide-') + phase + '.mp4');
    const bytes = await fs.readFile('public' + file);
    assert.ok(bytes.indexOf('moov') > 0 && bytes.indexOf('moov') < bytes.indexOf('mdat'), file + ' requires faststart');
    if (phase === 'surface') assert.ok(bytes.length < (portrait ? 2 : 4) * 1024 * 1024, 'opening clip too large');
  }
}
console.log('PASS: timeline, portrait and wide faststart clips, opening budgets and fallback posters.');
