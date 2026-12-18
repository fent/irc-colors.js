import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withCodSpeed } from '@codspeed/tinybench-plugin';
import { Bench } from 'tinybench';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const irc = require(path.resolve(__dirname, '..'));
irc.global();

const sampleText =
  'The quick brown fox jumps over the lazy dog in #irc-channel!';
const rainbowText =
  'The quick brown fox jumps over the lazy dog 0123456789 — café résumé!';

const styledSegments = [];
const coloredStyledSegments = [];
for (let i = 0; i < 200; i++) {
  styledSegments.push(
    irc.bold(`word${i}`),
    ' ',
    irc.underline(`item${i}`),
    ' ',
  );
  coloredStyledSegments.push(
    irc.bold.red.bgyellow(`word${i}`),
    ' ',
    irc.underline.blue(`item${i}`),
    ' ',
  );
}
const longStyled = styledSegments.join('');
const longColoredStyled = coloredStyledSegments.join('');

const useCodSpeed = process.argv.includes('--codspeed');
const bench = useCodSpeed
  ? withCodSpeed(new Bench())
  : new Bench({ time: 200 });

bench.add('chained: bold.red.bgyellow (200 calls)', () => {
  let out = '';
  for (let i = 0; i < 200; i++) {
    out = irc.bold.red.bgyellow(sampleText);
  }
  return out;
});

bench.add('simple: red + bgblue (1000 calls)', () => {
  let out = '';
  for (let i = 0; i < 1000; i++) {
    out = irc.bgblue(irc.red(sampleText));
  }
  return out;
});

bench.add('rainbow: 70-char string (100 calls)', () => {
  let out = '';
  for (let i = 0; i < 100; i++) {
    out = irc.rainbow(rainbowText);
  }
  return out;
});

bench.add('stripStyle: 400 styled spans', () => irc.stripStyle(longStyled));

bench.add('stripColorsAndStyle: 400 styled+colored spans', () =>
  irc.stripColorsAndStyle(longColoredStyled),
);

bench.add('global: str.irc.bold.red() (200 calls)', () => {
  let out = '';
  for (let i = 0; i < 200; i++) {
    out = sampleText.irc.bold.red();
  }
  return out;
});

bench.runSync();
console.table(bench.table());
