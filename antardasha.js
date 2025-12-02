// backend/antardasha.js

// Planet order and simple durations (Sun..Mars = 1..9 years)
const PLANETS = ['Sun','Moon','Jupiter','Rahu','Mercury','Venus','Ketu','Saturn','Mars'];
const DUR_YEARS = {
  Sun: 1,
  Moon: 2,
  Jupiter: 3,
  Rahu: 4,
  Mercury: 5,
  Venus: 6,
  Ketu: 7,
  Saturn: 8,
  Mars: 9,
};

// ---- date utils ----
function mkUTC(y, m, d) {
  return new Date(Date.UTC(y, m - 1, d));
}

function addDMY(date, d = 0, m = 0, y = 0) {
  return new Date(
    Date.UTC(
      date.getUTCFullYear() + y,
      date.getUTCMonth() + m,
      date.getUTCDate() + d
    )
  );
}

function addYears(date, y) {
  return new Date(
    Date.UTC(
      date.getUTCFullYear() + y,
      date.getUTCMonth(),
      date.getUTCDate()
    )
  );
}

function daysBetween(a, b) {
  return Math.round((b - a) / 86400000);
}

// ---- Antardasha tables from your PDF ----
// Format per planet (Mahadasha):
//  [ "PlanetName", days, months, years ]

const ANTAR_TABLES = {
  Sun: [
    ["Sun",     8, 0, 0],
    ["Moon",    16, 0, 0],
    ["Jupiter", 24, 0, 0],
    ["Rahu",    2, 1, 0],
    ["Mercury", 10, 1, 0],
    ["Venus",   18, 1, 0],
    ["Ketu",    26, 1, 0],
    ["Saturn",  4, 2, 0],
    ["Mars",    12, 2, 0],
  ],

  Moon: [
    ["Moon",    2, 1, 0],
    ["Jupiter", 18, 1, 0],
    ["Rahu",    4, 2, 0],
    ["Mercury", 20, 2, 0],
    ["Venus",   6, 3, 0],
    ["Ketu",    22, 3, 0],
    ["Saturn",  8, 4, 0],
    ["Mars",    24, 4, 0],
    ["Sun",     16, 0, 0],
  ],

  Jupiter: [
    ["Jupiter", 12, 2, 0],
    ["Rahu",    6, 3, 0],
    ["Mercury", 0, 4, 0],
    ["Venus",   24, 4, 0],
    ["Ketu",    18, 5, 0],
    ["Saturn",  12, 6, 0],
    ["Mars",    6, 7, 0],
    ["Sun",    24, 0, 0],
    ["Moon",    18, 1, 0],
  ],

  Rahu: [
    ["Rahu",    8, 4, 0],
    ["Mercury", 10, 5, 0],
    ["Venus",   12, 6, 0],
    ["Ketu",    14, 7, 0],
    ["Saturn",  16, 8, 0],
    ["Mars",    18, 9, 0],
    ["Sun",     2, 1, 0],
    ["Moon",    4, 2, 0],
    ["Jupiter", 6, 3, 0],
  ],

  Mercury: [
    ["Mercury", 20, 6, 0],
    ["Venus",   0, 8, 0],
    ["Ketu",    10, 9, 0],
    ["Saturn",  20, 10, 0],
    ["Mars",    0, 0, 1],
    ["Sun",     10, 1, 0],
    ["Moon",    20, 2, 0],
    ["Jupiter", 0, 4, 0],
    ["Rahu",    10, 5, 0],
  ],

  Venus: [
    ["Venus",   18, 9, 0],
    ["Ketu",    6, 11, 0],
    ["Saturn",  24, 0, 1],
    ["Mars",    12, 2, 1],
    ["Sun",     18, 1, 0],
    ["Moon",    6, 3, 0],
    ["Jupiter", 24, 4, 0],
    ["Rahu",    12, 6, 0],
    ["Mercury", 0, 8, 0],
  ],

  Ketu: [
    ["Ketu",    2, 1, 1],
    ["Saturn",  28, 2, 1],
    ["Mars",    24, 4, 1],
    ["Sun",     26, 1, 0],
    ["Moon",    22, 3, 0],
    ["Jupiter", 18, 5, 0],
    ["Rahu",    14, 7, 0],
    ["Mercury", 10, 9, 0],
    ["Venus",   6,11, 0],
  ],

  Saturn: [
    ["Saturn",  2, 5, 1],
    ["Mars",    6, 7, 1],
    ["Sun",     4, 2, 0],
    ["Moon",    8, 4, 0],
    ["Jupiter", 12, 6, 0],
    ["Rahu",    16, 8, 0],
    ["Mercury", 20, 10, 0],
    ["Venus",   24, 0, 1],
    ["Ketu",    28, 2, 1],
  ],

  Mars: [
    ["Mars",    18, 9, 1],
    ["Sun",     12, 2, 0],
    ["Moon",    24, 4, 0],
    ["Jupiter", 6, 7, 0],
    ["Rahu",    18, 9, 0],
    ["Mercury", 0, 0, 1],
    ["Venus",   12, 2, 1],
    ["Ketu",    24, 4, 1],
    ["Saturn",  6, 7, 1],
  ],
};

// Fallback: evenly divide MD into 9 segments in Sun..Mars order
function evenSplitAntar(mahaStart, mahaEnd) {
  const total = daysBetween(mahaStart, mahaEnd);
  const part = Math.floor(total / 9);
  const res = [];
  let cur = new Date(mahaStart);
  for (let i = 0; i < 9; i++) {
    const next = i === 8 ? new Date(mahaEnd) : addDMY(cur, part, 0, 0);
    res.push({ planet: PLANETS[i], from: new Date(cur), to: new Date(next) });
    cur = next;
  }
  return res;
}

function computeAntardashas(mahaPlanet, mahaStart, mahaEnd) {
  const tblRaw = ANTAR_TABLES[mahaPlanet];
  if (!tblRaw) return evenSplitAntar(mahaStart, mahaEnd);

  // Convert [name,d,m,y] into objects
  const tbl = tblRaw.map(([planet, d, m, y]) => ({ planet, d, m, y }));
  const res = [];
  let cur = new Date(mahaStart);

  for (const row of tbl) {
    const { planet, d = 0, m = 0, y = 0 } = row;
    const nxt = addDMY(cur, d, m, y);
    res.push({ planet, from: new Date(cur), to: new Date(nxt) });
    cur = nxt;
  }

  if (res.length) res[res.length - 1].to = new Date(mahaEnd);
  return res;
}

// Personality number for start MD
function reduce1to9(n) {
  let s = n;
  while (s > 9) {
    s = String(s)
      .split('')
      .reduce((a, d) => a + Number(d), 0);
  }
  return s || 9;
}

function personalityFromDay(dd) {
  if (dd === 10) return 1;
  if (dd === 20) return 2;
  if (dd === 30) return 3;
  if (dd < 10) return dd;
  return reduce1to9(dd);
}

// Mahadashas from PDF durations (using DUR_YEARS)
function generateMahadashas(dobISO, yearsAhead = 100) {
  const [Y, M, D] = dobISO.split('-').map(Number);
  const dob = mkUTC(Y, M, D);
  const startIdx = personalityFromDay(D) - 1; // 0..8
  const limit = addYears(dob, yearsAhead);

  const out = [];
  let idx = startIdx;
  let cur = new Date(dob);

  while (cur < limit) {
    const planet = PLANETS[idx];
    const yrs = DUR_YEARS[planet] || 1;
    const to = addYears(cur, yrs);
    out.push({ planet, from: new Date(cur), to: new Date(to), years: yrs });
    cur = to;
    idx = (idx + 1) % PLANETS.length;
  }

  return out;
}

module.exports = {
  PLANETS,
  DUR_YEARS,
  ANTAR_TABLES,
  mkUTC,
  addDMY,
  addYears,
  daysBetween,
  computeAntardashas,
  generateMahadashas,
};