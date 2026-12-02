const fs = require('node:fs');
const {compilePerformances, samplePerformance} = require('../src/engine/director/ActorPerformance.ts');

const file = process.argv[2] ?? 'src/engine/active_project.json';
const input = JSON.parse(fs.readFileSync(file, 'utf8'));
const project = input.project ?? input;
if (!project.scenes?.every(s => Array.isArray(s.actorEvents)) || !Array.isArray(project.characters)) {
  throw new Error('Expected a compiled FilmProject or Remotion props file, not a raw screenplay');
}
const scenes = compilePerformances(project);
let count = 0, issues = 0;
scenes.forEach((plan, i) => {
  const scene = project.scenes[i];
  const clashes = new Set();
  for (let f = Math.ceil(scene.startTime * project.fps); f < scene.endTime * project.fps; f++) {
    const actors = [...samplePerformance(plan, f / project.fps).entries()];
    for (let a = 0; a < actors.length; a++) for (let b = a + 1; b < actors.length; b++) {
      const [id, p] = actors[a], [other, q] = actors[b], pair = `${id}/${other}`;
      if (!clashes.has(pair) && Math.abs(p.position[1] - q.position[1]) < 0.5 &&
          Math.hypot(p.position[0] - q.position[0], p.position[2] - q.position[2]) < 0.14 * (p.scale + q.scale)) {
        plan.issues.push(`${scene.id}/${pair} @ ${(f / project.fps).toFixed(2)}s: actor footprints overlap; check the staging`);
        clashes.add(pair);
      }
    }
  }
  count += plan.tracks.reduce((n, t) => n + t.beats.length, 0);
  for (const issue of plan.issues) console.warn(issue);
  issues += plan.issues.length;
});
console.log(`${scenes.length} scenes, ${count} acting beats, ${issues} staging warnings.`);
process.exitCode = issues ? 1 : 0;
