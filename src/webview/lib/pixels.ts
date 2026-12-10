// Pixel art drawn with squares, like the retrospective's digits: each
// drawing is rows of "0" and "1". No imports: `node --test` loads this file.

/**
 * The action icons drawn on an 8 x 8 grid (2 px a square at 16 px), under
 * the name of the Phosphor icon each one replaces. <Icon> draws these at
 * sizes the grid divides (16, 24, 32) and Phosphor's at any other.
 */
export const PIXEL_ICONS: Record<string, readonly string[]> = {
  play: [
    "01100000",
    "01111000",
    "01111110",
    "01111111",
    "01111111",
    "01111110",
    "01111000",
    "01100000",
  ],
  // Stop.
  square: [
    "00000000",
    "01111110",
    "01111110",
    "01111110",
    "01111110",
    "01111110",
    "01111110",
    "00000000",
  ],
  pause: [
    "00000000",
    "01100110",
    "01100110",
    "01100110",
    "01100110",
    "01100110",
    "01100110",
    "00000000",
  ],
  // Restart, refresh.
  "arrow-clockwise": [
    "00111011",
    "01000011",
    "10001111",
    "10000000",
    "10000001",
    "10000001",
    "01000010",
    "00111100",
  ],
  "dots-three": [
    "00000000",
    "00000000",
    "00000000",
    "11011011",
    "11011011",
    "00000000",
    "00000000",
    "00000000",
  ],
  check: [
    "00000000",
    "00000001",
    "00000011",
    "10000110",
    "11001100",
    "01111000",
    "00110000",
    "00000000",
  ],
  x: [
    "00000000",
    "01000010",
    "00100100",
    "00011000",
    "00011000",
    "00100100",
    "01000010",
    "00000000",
  ],
  "caret-down": [
    "00000000",
    "00000000",
    "11000011",
    "01100110",
    "00111100",
    "00011000",
    "00000000",
    "00000000",
  ],
  "caret-right": [
    "00110000",
    "00011000",
    "00001100",
    "00000110",
    "00000110",
    "00001100",
    "00011000",
    "00110000",
  ],
  plus: [
    "00000000",
    "00011000",
    "00011000",
    "01111110",
    "01111110",
    "00011000",
    "00011000",
    "00000000",
  ],
  // Open outside VS Code.
  "arrow-square-out": [
    "00111110",
    "00000110",
    "00001010",
    "00010010",
    "00100010",
    "01000000",
    "00000000",
    "00000000",
  ],
};

/** The art of an empty state or a drop area (<PixelGlyph>). */
export const GLYPHS = {
  // The Square Cloud mark: two squares, one over the other.
  mark: [
    "001111111",
    "001000001",
    "111111101",
    "100000101",
    "100000101",
    "100000101",
    "100000111",
    "100000100",
    "111111100",
  ],
  upload: [
    "000010000",
    "000111000",
    "001111100",
    "000010000",
    "000010000",
    "000010000",
    "100000001",
    "100000001",
    "111111111",
  ],
  terminal: [
    "11111111111",
    "10000000001",
    "10100000001",
    "10010000001",
    "10100000001",
    "10000111001",
    "10000000001",
    "10000000001",
    "11111111111",
  ],
  braces: [
    "0011001100",
    "0100000010",
    "0100000010",
    "1000000001",
    "0100000010",
    "0100000010",
    "0011001100",
  ],
  folder: [
    "0111100000",
    "1000010000",
    "1111111111",
    "1000000001",
    "1000000001",
    "1000000001",
    "1000000001",
    "1111111111",
  ],
  database: [
    "001111100",
    "010000010",
    "010000010",
    "011111110",
    "010000010",
    "011111110",
    "010000010",
    "010000010",
    "001111100",
  ],
  // Snapshots, history.
  clock: [
    "001111100",
    "010000010",
    "100010001",
    "100010001",
    "100011101",
    "100000001",
    "100000001",
    "010000010",
    "001111100",
  ],
  cloud: [
    "00001111000",
    "00010000100",
    "01110000010",
    "10000000001",
    "10000000001",
    "10000000001",
    "01111111110",
  ],
  // Nothing matches a search.
  search: [
    "011110000",
    "100001000",
    "100001000",
    "100001000",
    "100001000",
    "011110000",
    "000001100",
    "000000110",
    "000000011",
  ],
  // Something failed.
  cross: [
    "1000001",
    "0100010",
    "0010100",
    "0001000",
    "0010100",
    "0100010",
    "1000001",
  ],
} as const satisfies Record<string, readonly string[]>;

export type GlyphName = keyof typeof GLYPHS;

/**
 * The SVG path of a drawing: one `side` square every `pitch` units for each
 * "1". With no gap (`side` = `pitch`) a row's run is a single rectangle.
 */
export function pixelPath(
  rows: readonly string[],
  pitch: number,
  side = pitch,
): string {
  let d = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== "1") continue;
      let run = 1;
      if (side === pitch) while (row[x + run] === "1") run++;
      const width = (run - 1) * pitch + side;
      d += `M${x * pitch},${y * pitch}h${width}v${side}h${-width}z`;
      x += run - 1;
    }
  });
  return d;
}
