// Ember Isles Grand Prix — tuning, palette, car roster and the Ashfall Circuit.
// Every number here is the game's own: speeds are px/s on a 2400x1600 island,
// the speedometer shows km/h (px/s * 0.55) so the numbers feel like a real car.
export const WORLD = { width: 2400, height: 1600 };

// The Ashfall Circuit: a closed loop with a long start straight along the
// bottom, a tight hairpin at the right, S-curves across the top and a fast
// sweeper back down the left. Control points are Catmull-Rom knots.
export const TRACK_POINTS = [
  [420, 1330], [420, 900], [480, 520], [760, 300], [1180, 280],
  [1480, 420], [1450, 650], [1620, 720], [1980, 560], [2120, 880],
  [2000, 1180], [1640, 1330], [1180, 1400], [760, 1400],
];
export const TRACK_HALF_WIDTH = 72;
export const TRACK_SAMPLES = 720;

export const RACE = {
  laps: 3,
  cars: 6, // player + 5 rivals
  countdownMs: 3000,
  // Rubber-band: rivals gain/lose this much target speed by their gap to the player.
  rubberBandMax: 0.18,
  rubberBandRange: 700, // px of gap that earns the full band
  // Off the asphalt the car bogs down in ash and sand.
  offTrackDrag: 0.55,
  offTrackGrip: 0.45,
};

// Three cars that genuinely play differently — pick by feel, not by colour.
export const CARS = [
  {
    id: 'falcon', name: 'Ember Falcon', tagline: 'Top speed. Loose tail.',
    color: '#ff5a3c', accent: '#ffd23c', topSpeed: 525, accel: 265,
    brake: 620, grip: 0.92, steer: 2.55, drift: 1.35,
    blurb: 'The fastest car on the straight. Its tail steps out if you stay on the power through a corner — brake early, catch the slide, and it rewards you.',
  },
  {
    id: 'dart', name: 'Coral Dart', tagline: 'Quick off the line.',
    color: '#2fd4c4', accent: '#ffffff', topSpeed: 462, accel: 395,
    brake: 660, grip: 1.18, steer: 2.9, drift: 1.0,
    blurb: 'Launches hardest out of every corner. A touch slower flat-out, but it is back on the power while the others are still braking.',
  },
  {
    id: 'bull', name: 'Basalt Bull', tagline: 'Grips. Turns. Wins corners.',
    color: '#ffb03c', accent: '#3c2a10', topSpeed: 435, accel: 305,
    brake: 700, grip: 1.55, steer: 3.15, drift: 0.7,
    blurb: 'Planted. It holds the racing line where the others slide, so it brakes latest and carries the most speed through the hairpin.',
  },
];

// The five rivals: fixed names, colours and a spread of skill so the field
// has a personality — the fast one up front, the scrapper in the midfield.
export const RIVALS = [
  { name: 'Mara Voss', color: '#c86bff', skill: 0.97, offset: -34 },
  { name: 'Juno Park', color: '#7ddc5a', skill: 0.93, offset: 30 },
  { name: 'Ilya Sorin', color: '#5a9dff', skill: 0.90, offset: -12 },
  { name: 'Tess Marlowe', color: '#ff7ab8', skill: 0.86, offset: 38 },
  { name: 'Oka Rendra', color: '#e8e8e8', skill: 0.82, offset: 8 },
];

export const PALETTE = {
  sea: '#123a5c', deepSea: '#0b2740', sand: '#d9b380', grass: '#3f7a4a',
  darkGrass: '#2c5a36', rock: '#5a4a42', asphalt: '#33363d', asphaltEdge: '#23262b',
  kerbRed: '#d23c2e', kerbWhite: '#f2ead8', centreLine: '#e8d44d',
  startWhite: '#f5f2ea', startBlack: '#1c1c22', hudBg: 'rgba(10, 14, 24, 0.78)',
  hudText: '#f5f2ea', hudDim: '#9fb3c8', accent: '#ffb03c',
};

export const AUDIO = { engineBase: 55, engineTop: 190, skidCutoff: 900 };
