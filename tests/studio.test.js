const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../drumforge-core.js');
require('../drumforge-presets.js');

const html = fs.readFileSync('studio/Drumforge-1.9.1.html', 'utf8');
const context = vm.createContext({TextEncoder, TextDecoder});
vm.runInContext(html.split('<script>')[1].split('</script>')[0], context);
const studio = context.Engine;
const project = {
  version:4, title:'Test', tempo:110, seed:42, genre:'grunge', swing:12, humanize:25, fillIntensity:60,
  sections:[{type:'Verse', bars:4, energy:65, steps:{'1:45:7':117, '1:36:0':0}}]
};

test('preserves the full Arranger catalogue and renders every groove in Studio', () => {
  assert.equal(DrumforgePresets.forms.length, 27);
  assert.equal(core.styles.length, 28);
  for (const {key} of core.styles) {
    const source = {...project, genre:key};
    const copy = studio.importArrangement(source);
    assert.ok(copy.sections[0].frozen);
    assert.ok(studio.genres[copy.cfg.genre]);
    assert.equal(copy.sections[0].events.length, core.buildEvents(source).filter(e => e.type === 'on').length);
    assert.ok(studio.midi(copy.sections, copy.cfg).length > 50);
  }
});

test('keeps 64th-note timing, velocity and low tom pitch across the two engines', () => {
  const {sections,cfg} = studio.importArrangement(project);
  const note = core.buildEvents(project).find(e => e.type === 'on' && e.note === 45 && e.velocity === 117);
  const copy = studio.schedule(sections,cfg).find(e => e.note === 45 && e.velocity === 117);
  assert.equal(copy.tick, Math.round(note.tick));
  assert.equal(sections[0].events.find(e => e.voice === 'low' && e.velocity === 117).tick, 420);
});

test('keeps manual hits and rests when regenerating an unlocked copy', () => {
  const {sections:[part], cfg} = studio.importArrangement(project);
  part.frozen = false;
  studio.perform(part, cfg, 0);
  assert.ok(part.events.some(n => n.bar === 1 && n.voice === 'low' && n.velocity === 117));
  assert.ok(!part.events.some(n => n.bar === 1 && n.voice === 'kick' && studio.atTick(n) === 0));
});

test('rejects mixed meters without changing the arrangement', () => {
  const mixed = {...project, sections:[...project.sections, {...project.sections[0], meter:'7/8'}]};
  const before = JSON.stringify(mixed);
  assert.throws(() => studio.importArrangement(mixed), /4\/4/);
  assert.equal(JSON.stringify(mixed), before);
});

test('rejects sections beyond Studio limits before rendering', () => {
  assert.throws(() => studio.importArrangement({...project, sections:[{bars:65}]}), /64 bars/);
});
