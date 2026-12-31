import assert from 'node:assert/strict';
import c, {
  bold,
  global as enableGlobal,
  rainbow,
  red,
  stripColors,
  stripColorsAndStyle,
  stripStyle,
} from '../src/irc-colors';

// Activate global syntax.
// Modifies the String prototype for a sugary syntax.
enableGlobal();

const txt = 'test me';
const badtxt = ',1 hi';
const zero = bold('');
const tests: Record<string, [string, string]> = {
  blue: [txt, `\x0312${txt}\x03`],
  white: [txt, `\x0300${txt}\x03`],
  red: [badtxt, `\x0304${zero}${badtxt}\x03`],
  bold: [txt, `\x02${txt}\x02`],
  'bold.grey': [txt, `\x0314\x02${txt}\x02\x03`],
  underline: [txt, `\x1F${txt}\x1F`],
  'green.underline': [txt, `\x1F\x0303${txt}\x03\x1F`],
  'bold.white': [txt, `\x0300\x02${txt}\x02\x03`],
  'white.italic': [txt, `\x1D\x0300${txt}\x03\x1D`],
  bggray: [txt, `\x0301,14${txt}\x03`],
  'blue.bgblack': [txt, `\x0312,01${txt}\x03`],
  'red.bgblack': [badtxt, `\x0304,01${badtxt}\x03`],
  rainbow: [
    'hello u',
    '\x0304' +
      'h\x03\x0307' +
      'e\x03\x0308' +
      'l\x03\x0303' +
      'l\x03\x0312' +
      'o\x03 \x0302' +
      'u\x03',
  ],
  stripColors: [
    '\x0304' +
      'h\x03\x0307' +
      'e\x03\x0308' +
      'l\x03\x0303' +
      'l\x03\x0312' +
      'o\x03',
    'hello',
  ],
  'red.stripColors': ['hello', 'hello'],
  'bgblue.stripColors': ['hello', 'hello'],
  'red.bold.stripColors': ['hello', '\x02hello\x02'],
  'bold.red.stripColors': ['hello', '\x02hello\x02'],
  stripStyle: [`\x0301\x02${txt}\x0F\x03`, `\x0301${txt}\x03`],
  'blue.stripStyle': ['hello', '\x0312hello\x03'],
  'blue.bgblack.stripStyle': ['hello', '\x0312,01hello\x03'],
  'bold.stripStyle': ['hello', 'hello'],
  'bold.blue.stripStyle': ['hello', '\x0312hello\x03'],
  'blue.bold.stripStyle': ['hello', '\x0312hello\x03'],
  'rainbow.stripStyle': [
    'hello',
    '\x0304' +
      'h\x03\x0307' +
      'e\x03\x0308' +
      'l\x03\x0303' +
      'l\x03\x0312' +
      'o\x03',
  ],
  stripColorsAndStyle: ['\x1Fone\x0F \x0312\x02hello\x03', 'one hello'],
};

const equal = (gotStr: string, expectedStr: string) => {
  const gotBuf = Buffer.from(gotStr, 'utf8');
  const expectedBuf = Buffer.from(expectedStr, 'utf8');
  assert.deepEqual(gotBuf, expectedBuf);
};

const resolveChain = (
  root: unknown,
  key: string,
): ((...args: unknown[]) => string) => {
  let current: unknown = root;
  for (const part of key.split('.')) {
    current = (current as Record<string, unknown>)[part];
  }
  return current as (...args: unknown[]) => string;
};

const runSuite = (
  suiteName: string,
  targetFn: (input: string) => {
    root: unknown;
    invoke: (fn: (...args: unknown[]) => string) => string;
  },
) => {
  describe(suiteName, () => {
    for (const [key, [input, expected]] of Object.entries(tests)) {
      it(`correctly formats ${key}`, () => {
        const { root, invoke } = targetFn(input);
        const fn = resolveChain(root, key);
        const got = invoke(fn);
        equal(got, expected);
      });
    }
  });
};

runSuite('Using regular syntax', (input) => ({
  root: c,
  invoke: (fn) => fn(input),
}));

runSuite('Using global syntax', (input) => ({
  root: input.irc,
  invoke: (fn) => fn(),
}));

describe('Rainbow with custom palette', () => {
  it('correctly uses custom palette', () => {
    const res = rainbow('abc', ['green', 'blue']);
    assert.equal(res, '\x0303a\x03\x0312b\x03\x0303c\x03');
  });

  it('keeps surrogate pairs and combining marks intact', () => {
    assert.equal(
      rainbow('a😀e\u0301b'),
      '\x0304a\x03\x0307😀\x03\x0308e\u0301\x03\x0303b\x03',
    );
  });

  it('leaves all whitespace uncolored', () => {
    assert.equal(
      rainbow('a\tb\nc\u00a0d'),
      '\x0304a\x03\t\x0307b\x03\n\x0308c\x03\u00a0\x0303d\x03',
    );
  });

  it('rejects an empty palette', () => {
    assert.throws(() => rainbow('abc', []), /palette/);
  });

  it('rejects unknown palette colors', () => {
    assert.throws(() => rainbow('abc', ['nope']), /nope/);
  });

  it('validates palette entries that the string never reaches', () => {
    assert.throws(() => rainbow('a', ['red', 'nope']), /nope/);
  });

  it('rejects palette entries that are not foreground colors', () => {
    assert.throws(() => rainbow('a', ['bgred']), /bgred/);
  });
});

describe('Global syntax string binding', () => {
  it('binds a stored color function to its own string', () => {
    const redForA = 'a'.irc.red;
    'b'.irc.red();
    assert.equal(redForA(), c.red('a'));
  });

  it('binds a stored chain to its own string', () => {
    const boldRedForA = 'a'.irc.bold.red;
    'b'.irc.bold.red();
    assert.equal(boldRedForA(), c.bold.red('a'));
  });

  it('returns undefined for non-color properties', () => {
    assert.equal(
      ('a'.irc as unknown as Record<string, unknown>).nope,
      undefined,
    );
    assert.equal(
      ('a'.irc.bold as unknown as Record<string, unknown>).nope,
      undefined,
    );
    assert.equal(
      ('a'.irc.bold as unknown as Record<string, unknown>).italic,
      undefined,
    );
  });
});

describe('Background colors', () => {
  it('keeps foreground and background in either order', () => {
    for (const text of ['hello', ',1 hi']) {
      assert.equal(c.bgblue.red(text), c.red.bgblue(text));
      assert.equal(text.irc.bgblue.red(), c.red.bgblue(text));
      assert.equal(c.stripColors(c.bgblue.red(text)), text);
    }
    assert.equal(c.red('\x0301,12x'), '\x0304\x0301,12x\x03');
  });

  it('keeps the background across foreground spans and plain text', () => {
    const text = c.bgred(`${c.blue('hello')} world`);
    assert.equal(text, '\x0312,04hello\x0301,04 world\x03');
    assert.equal(c.stripColors(text), 'hello world');
    const spans = c.bgred(`a ${c.blue('b')}${c.green('c')}`);
    assert.equal(spans, '\x0301,04a \x0312,04b\x0301,04\x0303,04c\x03');
    assert.equal(c.stripColors(spans), 'a bc');
  });

  it('replaces a background that is already applied', () => {
    assert.equal(c.bgred(c.bgblue('x')), '\x0301,04x\x03');
    assert.equal(c.stripColors(c.bgred(c.bgblue('x'))), 'x');
  });

  it('replaces an existing background in a leading color code', () => {
    assert.equal(c.bgred('\x0304,05x'), '\x0304,04x');
    assert.equal(c.stripColors(c.bgred('\x0304,05x')), 'x');
  });

  it('replaces one-digit color codes', () => {
    assert.equal(c.bgblue('\x039,5x'), '\x039,12x');
    assert.equal(c.bgred('\x039abc'), '\x039,04abc');
  });

  it('replaces the background across several applications', () => {
    assert.equal(c.bggreen(c.bgred(c.bgblue('x'))), '\x0301,03x\x03');
  });

  it('keeps a protected literal comma when replacing the background', () => {
    assert.equal(c.bgred(c.bgblue(c.red(',1 hi'))), '\x0304,04,1 hi\x03');
    assert.equal(c.stripColors(c.bgred(c.bgblue(c.red(',1 hi')))), ',1 hi');
  });
});

describe('Strip color codes with literal commas', () => {
  it('keeps a comma after a color code without a background', () => {
    assert.equal(
      stripColors(`${red('Warning')}, disk full`),
      'Warning, disk full',
    );
  });

  it('keeps a leading comma in colored text', () => {
    assert.equal(stripColors(red(', hello')), ', hello');
  });

  it('keeps a comma after a bare color reset', () => {
    assert.equal(stripColors('\x03,05x'), ',05x');
  });

  it('keeps a comma after a foreground color with zero-width bold', () => {
    assert.equal(stripColors('\x0304\x02\x02, hello\x03'), ', hello');
  });

  it('still strips a background color', () => {
    assert.equal(stripColors('\x0304,05x\x03'), 'x');
    assert.equal(stripColors('\x0312,3x\x03'), 'x');
  });

  it('keeps literal commas when stripping colors and style', () => {
    assert.equal(
      stripColorsAndStyle(`${bold(red('Warning'))}, disk full`),
      'Warning, disk full',
    );
  });
});

describe('Named and CJS exports', () => {
  it('supports direct named function calls and static chaining', () => {
    assert.equal(red('hi'), '\x0304hi\x03');
    assert.equal(bold('hi'), '\x02hi\x02');
    assert.equal(stripColors('\x0304hi\x03'), 'hi');
    assert.equal(stripStyle('\x02hi\x02'), 'hi');
    assert.equal(stripColorsAndStyle('\x0304\x02hi\x02\x03'), 'hi');
    assert.equal(c.bold.grey(txt), `\x0314\x02${txt}\x02\x03`);
    assert.equal(txt.irc.bold.grey(), `\x0314\x02${txt}\x02\x03`);
  });
});
