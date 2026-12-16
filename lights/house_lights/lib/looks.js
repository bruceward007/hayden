// Built-in looks. Colors are [r,g,b]. A look with `fx` animates on the controller;
// otherwise multi-color looks are laid out as a fixed repeating pattern.
const BLACK = [0, 0, 0];
const K = {
  red: [255, 0, 0], green: [0, 180, 30], white: [255, 235, 210], gold: [255, 160, 0],
  orange: [255, 75, 0], purple: [120, 0, 255], blue: [0, 50, 255], ice: [90, 190, 255],
  pink: [255, 40, 120], blush: [255, 120, 170], mint: [60, 255, 150], lav: [170, 110, 255],
  butter: [255, 210, 60], coral: [255, 70, 40], aqua: [0, 220, 200], amber: [255, 110, 0],
  crimson: [200, 0, 20], lime: [100, 255, 0], teal: [0, 160, 140]
};

// White tones. rgb = RGB-only strips, w = RGBW strips, cct = 0 (warm) .. 255 (cool)
const WHITES = {
  warm: { rgb: [255, 140, 40], w: [40, 12, 0, 255], cct: 0 },
  soft: { rgb: [255, 175, 95], w: [15, 5, 0, 255], cct: 90 },
  day:  { rgb: [255, 232, 210], w: [0, 0, 0, 255], cct: 255 }
};

const LOOKS = [
  // Everyday white
  { id: 'w-warm', g: 'white', n: 'Warm White', wh: 'warm', d: 'Cozy, like incandescent' },
  { id: 'w-soft', g: 'white', n: 'Soft White', wh: 'soft', d: 'A little brighter' },
  { id: 'w-day', g: 'white', n: 'Daylight', wh: 'day', d: 'Crisp and clean' },
  { id: 'w-porch', g: 'white', n: 'Porch Glow', wh: 'warm', bri: 50, d: 'Dim, late-night' },
  { id: 'w-bright', g: 'white', n: 'Bright & Secure', wh: 'day', bri: 255, d: 'Full brightness' },

  // Seasons
  { id: 's-winter', g: 'seasons', n: 'Winter Frost', c: [K.ice, K.white, K.blue] },
  { id: 's-snow', g: 'seasons', n: 'Snowfall', c: [K.white, K.ice], fx: 'Twinklefox', pal: '* Colors Only', col: [K.white, BLACK, K.ice], sx: 90, ix: 150, m: 'twinkle' },
  { id: 's-spring', g: 'seasons', n: 'Spring Pastels', c: [K.blush, K.mint, K.butter, K.lav] },
  { id: 's-summer', g: 'seasons', n: 'Summer Brights', c: [K.aqua, K.coral, K.butter] },
  { id: 's-ocean', g: 'seasons', n: 'Ocean Waves', c: [K.aqua, K.blue, K.teal], fx: 'Pacifica', m: 'waves' },
  { id: 's-fall', g: 'seasons', n: 'Autumn Harvest', c: [K.orange, K.gold, K.crimson] },
  { id: 's-embers', g: 'seasons', n: 'Fall Embers', c: [K.orange, K.amber, K.crimson], fx: 'Candle Multi', pal: 'Autumn', m: 'flicker' },

  // Holidays (calendar order)
  { id: 'h-ny', g: 'holidays', n: "New Year's Sparkle", c: [K.gold, K.white], fx: 'Twinklefox', pal: '* Colors Only', col: [K.gold, BLACK, K.white], sx: 110, ix: 170, m: 'twinkle' },
  { id: 'h-val', g: 'holidays', n: "Valentine's", c: [K.crimson, K.pink, K.blush] },
  { id: 'h-heart', g: 'holidays', n: 'Heartbeat', c: [K.pink], fx: 'Breathe', col: [K.pink, BLACK, BLACK], sx: 60, m: 'breathe' },
  { id: 'h-stpat', g: 'holidays', n: "St. Patrick's", c: [K.green, K.lime, K.gold] },
  { id: 'h-easter', g: 'holidays', n: 'Easter Pastels', c: [K.blush, K.mint, K.lav, K.butter] },
  { id: 'h-rwb', g: 'holidays', n: 'Red, White & Blue', c: [K.red, K.white, K.blue], d: 'Memorial · July 4th · Veterans' },
  { id: 'h-fire', g: 'holidays', n: 'Fireworks', c: [K.red, K.white, K.blue], fx: 'Fireworks', pal: '* Colors Only', col: [K.red, BLACK, K.blue], m: 'twinkle' },
  { id: 'h-hall', g: 'holidays', n: 'Halloween', c: [K.orange, K.purple] },
  { id: 'h-spooky', g: 'holidays', n: 'Spooky Flicker', c: [K.orange, K.purple, K.lime], fx: 'Candle Multi', pal: '* Colors Only', col: [K.orange, K.purple, K.lime], m: 'flicker' },
  { id: 'h-thanks', g: 'holidays', n: 'Thanksgiving', c: [K.orange, K.gold, K.crimson, K.amber] },
  { id: 'h-xmas', g: 'holidays', n: 'Christmas Classic', c: [K.red, K.green] },
  { id: 'h-xmas3', g: 'holidays', n: 'Red, Green & White', c: [K.red, K.green, K.white] },
  { id: 'h-cane', g: 'holidays', n: 'Candy Cane', c: [K.red, K.white] },
  { id: 'h-c9', g: 'holidays', n: 'Retro Bulbs', c: [K.red, K.amber, K.green, K.blue, K.gold], d: 'Old-fashioned C9 colors' },
  { id: 'h-twinkle', g: 'holidays', n: 'Christmas Twinkle', c: [K.red, K.green, K.gold, K.blue], fx: 'Twinklefox', pal: 'C9', col: [K.red, BLACK, K.green], m: 'twinkle' },
  { id: 'h-drift', g: 'holidays', n: 'Candy Cane Drift', c: [K.red, K.white], fx: 'Palette', pal: '* Colors Only', col: [K.red, K.white, K.red], sx: 40, m: 'drift' }
];

// Holiday calendar. Dates are MM-DD or a floating holiday token with an offset in days.
// Where windows overlap, the shortest window wins (so Thanksgiving beats Christmas season).
const DEFAULT_CALENDAR = [
  { id: 'newyear', name: "New Year's", from: '12-31', to: '01-01', look: 'h-ny', enabled: true },
  { id: 'valentine', name: "Valentine's Day", from: '02-07', to: '02-14', look: 'h-val', enabled: true },
  { id: 'stpat', name: "St. Patrick's Day", from: '03-14', to: '03-17', look: 'h-stpat', enabled: true },
  { id: 'easter', name: 'Easter', from: 'easter-7', to: 'easter', look: 'h-easter', enabled: true },
  { id: 'memorial', name: 'Memorial Day', from: 'memorial-3', to: 'memorial', look: 'h-rwb', enabled: true },
  { id: 'july4', name: 'Independence Day', from: '07-01', to: '07-05', look: 'h-rwb', enabled: true },
  { id: 'halloween', name: 'Halloween', from: '10-15', to: '10-31', look: 'h-hall', enabled: true },
  { id: 'veterans', name: 'Veterans Day', from: '11-11', to: '11-11', look: 'h-rwb', enabled: true },
  { id: 'thanks', name: 'Thanksgiving', from: 'thanksgiving-6', to: 'thanksgiving', look: 'h-thanks', enabled: true },
  { id: 'christmas', name: 'Christmas', from: 'thanksgiving+1', to: '12-26', look: 'h-xmas3', enabled: true }
];

// Meteorological seasons, used between holidays when "season colors" is on
const SEASONS = [
  { months: [12, 1, 2], look: 's-winter' },
  { months: [3, 4, 5], look: 's-spring' },
  { months: [6, 7, 8], look: 's-summer' },
  { months: [9, 10, 11], look: 's-fall' }
];

module.exports = { LOOKS, WHITES, DEFAULT_CALENDAR, SEASONS, BLACK };
