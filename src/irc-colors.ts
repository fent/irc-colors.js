export type ForegroundColor =
  | 'white'
  | 'black'
  | 'navy'
  | 'green'
  | 'red'
  | 'brown'
  | 'maroon'
  | 'purple'
  | 'violet'
  | 'olive'
  | 'yellow'
  | 'lightgreen'
  | 'lime'
  | 'teal'
  | 'bluecyan'
  | 'cyan'
  | 'aqua'
  | 'blue'
  | 'royal'
  | 'pink'
  | 'lightpurple'
  | 'fuchsia'
  | 'gray'
  | 'grey'
  | 'lightgray'
  | 'lightgrey'
  | 'silver';

export type BackgroundColor = `bg${ForegroundColor}`;

export type StyleName =
  | 'normal'
  | 'underline'
  | 'bold'
  | 'italic'
  | 'inverse'
  | 'strikethrough'
  | 'monospace';

export type ExtraName = 'stripColors' | 'stripStyle' | 'stripColorsAndStyle';

export type Category = 'fg' | 'bg' | 'styles' | 'custom' | 'extras';

export type CategoryColorMap = {
  fg: ForegroundColor;
  bg: BackgroundColor;
  styles: StyleName;
  custom: 'rainbow';
  extras: ExtraName;
};

export type ChainedColorFunction<Remaining extends Category = Category> = ((
  str: string,
) => string) & {
  [C in Remaining as CategoryColorMap[C]]: ChainedColorFunction<
    Exclude<Remaining, C>
  >;
};

export type RainbowFunction = ((str: string, colorArr?: string[]) => string) & {
  [C in Exclude<
    Category,
    'custom'
  > as CategoryColorMap[C]]: ChainedColorFunction<
    Exclude<Category, 'custom' | C>
  >;
};

export type ColorFunction = ChainedColorFunction;

export type ChainedGlobalFunction<Remaining extends Category = Category> =
  (() => string) & {
    [C in Remaining as CategoryColorMap[C]]: ChainedGlobalFunction<
      Exclude<Remaining, C>
    >;
  };

export type GlobalColorFunction = ChainedGlobalFunction;

export type GlobalIrcColors = {
  [C in Category as CategoryColorMap[C]]: ChainedGlobalFunction<
    Exclude<Category, C>
  >;
};

export type IrcColors = {
  [C in Exclude<
    Category,
    'custom'
  > as CategoryColorMap[C]]: ChainedColorFunction<Exclude<Category, C>>;
} & {
  rainbow: RainbowFunction;
  global(): void;
};

declare global {
  interface String {
    irc: GlobalIrcColors;
  }
}

interface StylePosition {
  char: string;
  pos: number;
  effectivePos: number;
}

const colors: Record<string, ForegroundColor[]> = {
  '00': ['white'],
  '01': ['black'],
  '02': ['navy'],
  '03': ['green'],
  '04': ['red'],
  '05': ['brown', 'maroon'],
  '06': ['purple', 'violet'],
  '07': ['olive'],
  '08': ['yellow'],
  '09': ['lightgreen', 'lime'],
  '10': ['teal', 'bluecyan'],
  '11': ['cyan', 'aqua'],
  '12': ['blue', 'royal'],
  '13': ['pink', 'lightpurple', 'fuchsia'],
  '14': ['gray', 'grey'],
  '15': ['lightgray', 'lightgrey', 'silver'],
};

const styles: Record<StyleName, string> = {
  normal: '\x0F',
  underline: '\x1F',
  bold: '\x02',
  italic: '\x1D',
  inverse: '\x16',
  strikethrough: '\x1E',
  monospace: '\x11',
};

const styleNames = Object.keys(styles) as StyleName[];
const styleChars: Record<string, boolean> = {};
for (const key of styleNames) {
  styleChars[styles[key]] = true;
}

// Coloring character.
const colorChar = '\x03';
const zeroWidthBold = styles.bold + styles.bold;
const leadingCommaDigitPattern = /^,\d/;

const isDigit = (char: string) => char >= '0' && char <= '9';

// A color code is `\x03<fg>,<bg>` where each of fg and bg is 1-2 digits.
// The optional zero-width bold pair protects a literal leading ",\d".
const colorCodePattern = /\x03(?:(\d{1,2})(?:,\d{1,2})?)?(?:\x02\x02)?/g;

// An internal reset clears both colors. Restore the background for
// plain text and keep the foreground of each explicit color span.
const colorSpans = (str: string, code: string) => {
  const colored = str.replace(colorCodePattern, (token, fg, offset) => {
    if (fg) return `${colorChar}${fg},${code}`;
    const after = offset + token.length;
    if (after === str.length) return colorChar;
    return str[after] === colorChar ? '' : `${colorChar}01,${code}`;
  });
  return str.endsWith(colorChar) ? colored : colored + colorChar;
};

const allColors: Record<Category, string[]> = {
  fg: [],
  bg: [],
  styles: styleNames,
  custom: [],
  extras: [],
};

const categoryKeys = Object.keys(allColors) as Category[];

const colorsModule = {} as IrcColors;

// Make color functions for both foreground and background.
for (const code of Object.keys(colors)) {
  // Foreground.
  // If the string begins with /,\d/,
  // it can undesirably apply a background color.
  const fg = ((str: string) =>
    colorChar +
    code +
    (leadingCommaDigitPattern.test(str) ? zeroWidthBold : '') +
    str +
    colorChar) as ColorFunction;

  // Background.
  const bg = ((str: string) => {
    if (!str.startsWith(colorChar) || !isDigit(str[1])) {
      return `${colorChar}01,${code}${str}${colorChar}`;
    }

    const next = str.indexOf(colorChar, 1);
    if (next !== -1 && next < str.length - 1) {
      return colorSpans(str, code);
    }

    // Keep the foreground and skip any existing background.
    const fgEnd = isDigit(str[2]) ? 3 : 2;
    let textStart = fgEnd;
    if (str[fgEnd] === ',' && isDigit(str[fgEnd + 1])) {
      textStart += isDigit(str[fgEnd + 2]) ? 3 : 2;
    }
    if (str.startsWith(zeroWidthBold, textStart)) {
      textStart += zeroWidthBold.length;
    }
    return `${str.slice(0, fgEnd)},${code}${str.slice(textStart)}`;
  }) as ColorFunction;

  for (const color of colors[code]) {
    const bgColor: BackgroundColor = `bg${color}`;
    allColors.fg.push(color);
    allColors.bg.push(bgColor);
    colorsModule[color] = fg;
    colorsModule[bgColor] = bg;
  }
}

// Style functions.
for (const style of styleNames) {
  const code = styles[style];
  colorsModule[style] = ((str: string) => code + str + code) as ColorFunction;
}

// Some custom helpers.
const defaultRainbowPalette: ForegroundColor[] = [
  'red',
  'olive',
  'yellow',
  'green',
  'blue',
  'navy',
  'violet',
];

// Split by grapheme so surrogate pairs, emoji sequences, and combining marks
// are colored as one unit instead of being broken apart.
const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: 'grapheme',
});

const fgColorSet = new Set<string>(allColors.fg);
const defaultRainbowFns = defaultRainbowPalette.map(
  (color) => colorsModule[color],
);
const whitespacePattern = /\s/;

const custom = {
  rainbow: ((str: string, colorArr?: string[]) => {
    let paletteFns: ((s: string) => string)[];
    if (colorArr) {
      if (colorArr.length === 0) {
        throw new Error('Rainbow palette must contain at least one color');
      }

      // Validate the whole palette up front so an invalid entry fails even when
      // the string is too short to reach its index.
      paletteFns = colorArr.map((color) => {
        if (!fgColorSet.has(color)) {
          throw new Error(`Unknown rainbow palette color: ${color}`);
        }
        return colorsModule[color as ForegroundColor];
      });
    } else {
      paletteFns = defaultRainbowFns;
    }

    let i = 0;
    let out = '';
    for (const { segment } of graphemeSegmenter.segment(str)) {
      out += whitespacePattern.test(segment)
        ? segment
        : paletteFns[i++ % paletteFns.length](segment);
    }
    return out;
  }) as RainbowFunction,
};

for (const extra of Object.keys(custom) as (keyof typeof custom)[]) {
  allColors.custom.push(extra);
  colorsModule[extra] = custom[extra];
}

// Extras.
const extras: Record<ExtraName, ColorFunction> = {
  stripColors: ((str: string) =>
    str.replace(colorCodePattern, '')) as ColorFunction,

  stripStyle: ((str: string) => {
    const len = str.length;
    const delimiterStack: StylePosition[] = [];
    const remove = new Uint8Array(len);
    let removedCount = 0;

    for (let i = 0; i < len; i++) {
      const char = str[i];
      if (styleChars[char] || char === colorChar) {
        const lastEntry = delimiterStack[delimiterStack.length - 1];
        if (lastEntry && lastEntry.char === char) {
          // Don't strip out styles with no characters inbetween.
          // And don't strip out color codes.
          if (
            i - removedCount - lastEntry.effectivePos > 1 &&
            char !== colorChar
          ) {
            remove[lastEntry.pos] = 1;
            remove[i] = 1;
            removedCount += 2;
          }
          delimiterStack.pop();
        } else {
          delimiterStack.push({ char, pos: i, effectivePos: i - removedCount });
        }
      }
    }

    // Remove any unmatching style characters.
    for (let i = 0; i < delimiterStack.length; i++) {
      const entry = delimiterStack[i];
      if (entry.char !== colorChar) {
        remove[entry.pos] = 1;
        removedCount++;
      }
    }

    if (removedCount === 0) {
      return str;
    }

    let out = '';
    let segStart = 0;
    for (let i = 0; i < len; i++) {
      if (remove[i]) {
        if (i > segStart) {
          out += str.slice(segStart, i);
        }
        segStart = i + 1;
      }
    }
    if (segStart < len) {
      out += str.slice(segStart);
    }
    return out;
  }) as ColorFunction,

  stripColorsAndStyle: ((str: string) =>
    extras.stripColors(extras.stripStyle(str))) as ColorFunction,
};

for (const extra of Object.keys(extras) as ExtraName[]) {
  allColors.extras.push(extra);
  colorsModule[extra] = extras[extra];
}

type ColorTransform = (s: string) => string;

// Adds all functions to each other so they can be chained.
const addGetters = (
  fn: ColorFunction | GlobalColorFunction,
  types: Category[],
) => {
  const target = fn as unknown as Record<string, unknown>;
  for (const type of categoryKeys) {
    if (types.includes(type)) {
      continue;
    }
    for (const color of allColors[type]) {
      if (target[color] != null) {
        continue;
      }
      const colorFn = colorsModule[
        color as keyof IrcColors
      ] as unknown as ColorTransform;
      let cached: ColorFunction | undefined;
      Object.defineProperty(fn, color, {
        get: () => {
          if (!cached) {
            cached = ((str: string) =>
              colorFn((fn as ColorFunction)(str))) as unknown as ColorFunction;
            addGetters(cached, types.concat(type));
          }
          return cached;
        },
      });
    }
  }
};

for (const type of categoryKeys) {
  for (const color of allColors[type]) {
    addGetters(
      colorsModule[color as keyof IrcColors] as unknown as ColorFunction,
      [type],
    );
  }
}

// Builds a set of global functions bound to one string, so a stored function
// keeps coloring the string it was read from. Functions are materialized
// lazily as properties are read, keeping the per-access cost small.
const colorTypes = {} as Record<string, Category>;
for (const type of categoryKeys) {
  for (const color of allColors[type]) {
    colorTypes[color] = type;
  }
}

const wrapGlobal = (str: string, chainFn: ColorFunction): GlobalColorFunction =>
  new Proxy((() => chainFn(str)) as GlobalColorFunction, {
    get(_target, prop) {
      const next = colorTypes[prop as string]
        ? (chainFn as unknown as Record<string | symbol, unknown>)[prop]
        : undefined;
      return typeof next === 'function'
        ? wrapGlobal(str, next as ColorFunction)
        : undefined;
    },
  });

const createGlobalColors = (str: string): GlobalIrcColors =>
  new Proxy({} as GlobalIrcColors, {
    get(_target, prop) {
      if (!colorTypes[prop as string]) {
        return undefined;
      }
      return wrapGlobal(
        str,
        colorsModule[prop as keyof IrcColors] as unknown as ColorFunction,
      );
    },
  });

// Adds functions to global String object.
colorsModule.global = () => {
  Object.defineProperty(String.prototype, 'irc', {
    get(this: string) {
      return createGlobalColors(this);
    },
    configurable: true,
  });
};

export const {
  white,
  black,
  navy,
  green,
  red,
  brown,
  maroon,
  purple,
  violet,
  olive,
  yellow,
  lightgreen,
  lime,
  teal,
  bluecyan,
  cyan,
  aqua,
  blue,
  royal,
  pink,
  lightpurple,
  fuchsia,
  gray,
  grey,
  lightgray,
  lightgrey,
  silver,
  bgwhite,
  bgblack,
  bgnavy,
  bggreen,
  bgred,
  bgbrown,
  bgmaroon,
  bgpurple,
  bgviolet,
  bgolive,
  bgyellow,
  bglightgreen,
  bglime,
  bgteal,
  bgbluecyan,
  bgcyan,
  bgaqua,
  bgblue,
  bgroyal,
  bgpink,
  bglightpurple,
  bgfuchsia,
  bggray,
  bggrey,
  bglightgray,
  bglightgrey,
  bgsilver,
  normal,
  underline,
  bold,
  italic,
  inverse,
  strikethrough,
  monospace,
  rainbow,
  stripColors,
  stripStyle,
  stripColorsAndStyle,
  global,
} = colorsModule;

export default colorsModule;
