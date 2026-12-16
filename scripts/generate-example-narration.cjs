// Run after changing prepared examples or their hints.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'apps/student-mobile/src/data');
require.extensions['.ts'] = (module, filename) => {
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(code.outputText, filename);
};
const { getPrimaryChapters } = require(path.join(source, 'primaryMathLessons.ts'));
const { EXAMPLE_NARRATION_PARTS, exampleNarrationParagraphs, getPrimaryMathExample } =
  require(path.join(source, 'primaryMathExampleSteps.ts'));
const { RICE_WORK_REVIEW_EXAMPLE_ID, RICE_WORK_REVIEW_SPEECH } = require(path.join(source, 'riceWorkReviewSpeech.ts'));
const records = {};
for (const grade of [1, 2, 3, 4, 5]) {
  for (const { lessons } of getPrimaryChapters(grade)) {
    for (const lesson of lessons) {
      for (const level of ['easy', 'advanced']) {
        const example = getPrimaryMathExample(lesson.id, level);
        if (!example) throw new Error(`Missing example for ${lesson.id} (${level})`);
        const parts = Object.fromEntries(EXAMPLE_NARRATION_PARTS.map(part => {
          const text = exampleNarrationParagraphs(example, part).join('\n');
          if (!text.trim() || text.length > 4000) throw new Error(`Invalid narration for ${lesson.id} (${level}, ${part})`);
          return [part, text];
        }));
        if (!example.problem.trim() || example.problem.length > 4000) throw new Error(`Invalid problem for ${lesson.id} (${level})`);
        records[`${lesson.id}:${level}`] = { problem: example.problem, ...parts };
      }
    }
  }
}
// Audio-only review record: no problem field, so it cannot open a curriculum Q&A.
const reviewKey = RICE_WORK_REVIEW_EXAMPLE_ID + ':easy';
if (Object.hasOwn(records, reviewKey)) throw new Error('Reviewed speech key collides with curriculum');
records[reviewKey] = Object.fromEntries(Object.entries(RICE_WORK_REVIEW_SPEECH).map(([part, paragraphs]) => {
  const text = paragraphs.join('\n');
  if (!text.trim() || text.length > 4000) throw new Error('Invalid reviewed speech for ' + part);
  return [part, text];
}));
const target = path.join(root, 'backend/business-api/src/main/resources/tutoring/prepared-example-narration.json');
const output = JSON.stringify(records, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== output) throw new Error('Run node scripts/generate-example-narration.cjs to update prepared-example audio.');
} else {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, output);
}
console.log(`${Object.keys(records).length - 1} prepared examples, ${EXAMPLE_NARRATION_PARTS.length} audio parts each, plus reviewed work audio`);
