const express = require('express');
const cors = require('cors');

// These must come from your antardasha.js (based on the PDF tables)
const {
  generateMahadashas,
  computeAntardashas,
} = require('./antardasha');

const app = express();
app.use(cors());
app.use(express.json());

// ---------- Planet & weekday maps ----------

const N2P = {
  1: 'Sun',
  2: 'Moon',
  3: 'Jupiter',
  4: 'Rahu',
  5: 'Mercury',
  6: 'Venus',
  7: 'Ketu',
  8: 'Saturn',
  9: 'Mars',
};

const P2N = Object.fromEntries(
  Object.entries(N2P).map(([n, p]) => [p.toLowerCase(), Number(n)])
);

// Sun..Sat
const WD_VAL = [1, 2, 9, 5, 3, 6, 8];

// ---------- Helpers ----------

function reduce1to9(n) {
  let s = Math.abs(Number(n)) || 0;
  if (s === 0) return 9;
  while (s > 9) {
    s = String(s)
      .split('')
      .reduce((a, d) => a + Number(d), 0);
  }
  return s;
}

// parse DOB: DD/MM/YYYY or DD-MM-YYYY or YYYY-MM-DD
function parseDob(dob) {
  if (!dob || typeof dob !== 'string') {
    throw new Error('DOB must be a string');
  }

  if (dob.includes('/')) {
    const [dd, mm, yyyy] = dob.split('/').map(Number);
    return { dd, mm, yyyy };
  }

  const parts = dob.split('-').map(Number);
  if (parts.length !== 3) throw new Error('Invalid DOB format');

  // If first part > 31, assume YYYY-MM-DD
  if (parts[0] > 31) {
    return { dd: parts[2], mm: parts[1], yyyy: parts[0] };
  }
  // Else assume DD-MM-YYYY
  return { dd: parts[0], mm: parts[1], yyyy: parts[2] };
}

function mkUTC(y, m, d) {
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
}

function todayUTC() {
  const t = new Date();
  return mkUTC(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

function toISO(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// ---------- P.No, D.No, PD ----------

// Personality number from DD with 10/20/30 rule
function personalityNumber(dd) {
  if (dd < 10) return dd;
  if (dd === 10) return 1;
  if (dd === 20) return 2;
  if (dd === 30) return 3;
  const sum = String(dd)
    .split('')
    .reduce((a, d) => a + Number(d), 0);
  return reduce1to9(sum);
}

// Personality digits for chart only (2-digit days except 10/20/30)
function personalityDigitsForChart(dd) {
  if (dd < 10 || dd === 10 || dd === 20 || dd === 30) return [];
  return String(dd)
    .split('')
    .map(Number);
}

// Destiny number: sum of all digits of DD + MM + YYYY
function destinyNumber(dd, mm, yyyy) {
  const s =
    String(dd).padStart(2, '0') +
    String(mm).padStart(2, '0') +
    String(yyyy);
  const digits = s.split('').map(Number);
  const total = digits.reduce((a, b) => a + b, 0);
  return reduce1to9(total);
}

// Pratyantar (PDNo):
// PD base = DD + MM + sumDigits(last2(currentYear)) + weekdayValue
// then reduced to 1–9
function pratyantarNumber(dd, mm) {
  const now = new Date();

  // last 2 digits of current year, e.g. 2025 -> 25
  const last2 = now.getFullYear() % 100;

  // sum of those two digits, e.g. 25 -> 2 + 5 = 7
  const yearSum = String(last2)
    .padStart(2, '0')
    .split('')
    .map(Number)
    .reduce((a, b) => a + b, 0);

  const wdVal = WD_VAL[now.getDay()]; // Sun..Sat = 0..6

  const total = dd + mm + yearSum + wdVal;
  return reduce1to9(total);
}

function planetToNumber(name) {
  if (!name) return null;
  return P2N[String(name).trim().toLowerCase()] ?? null;
}

// ---------- MD/AD from your PDF tables ----------

function buildTimeline(dobISO) {
  // 1) Get all Mahadashas for 100 years from your MAHA table
  const mds = generateMahadashas(dobISO, 100);

  // Normalise to UTC midnight
  mds.forEach((m) => {
    m.from = mkUTC(m.from.getUTCFullYear(), m.from.getUTCMonth() + 1, m.from.getUTCDate());
    m.to = mkUTC(m.to.getUTCFullYear(), m.to.getUTCMonth() + 1, m.to.getUTCDate());
  });

  const today = todayUTC();

  // 2) Current Mahadasha at today's date
  let currentMD = mds.find((m) => today >= m.from && today < m.to);
  if (!currentMD) currentMD = mds[mds.length - 1];

  // 3) Antardashas inside that MD using your antardasha_tables (PDF)
  const adsRaw = computeAntardashas(currentMD.planet, currentMD.from, currentMD.to) || [];
  const ads = adsRaw.map((a) => ({
    planet: a.planet,
    from: mkUTC(a.from.getUTCFullYear(), a.from.getUTCMonth() + 1, a.from.getUTCDate()),
    to: mkUTC(a.to.getUTCFullYear(), a.to.getUTCMonth() + 1, a.to.getUTCDate()),
  }));

  // 4) Current Antardasha at today's date
  let currentAD = ads.find((a) => today >= a.from && today < a.to);
  if (!currentAD && ads.length > 0) currentAD = ads[ads.length - 1];

  return { mds, currentMD, ads, currentAD };
}

// ---------- Vedic chart ----------
function buildChart(dd, mm, yyyy, pDigits, dNo, mdNo, adNo, pdNo) {
  const chart = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
    8: [],
    9: [],
  };

  // (1) DOB digits (no century) – BLACK
  // DD -> 2 digits
  // MM -> 2 digits
  // YYYY -> last 2 digits only
  const yy2Digits = String(yyyy)
    .slice(-2)             // "2013" -> "13"
    .split('')             // ["1","3"]
    .map(Number);          // [1, 3]

  const dobDigits = [
    ...String(dd).padStart(2, '0').split('').map(Number), // "25" -> [2,5]
    ...String(mm).padStart(2, '0').split('').map(Number), // "07" -> [0,7]
    ...yy2Digits,                                         // [1,3]
  ];

  // For each non-zero digit, add black DOB mark to that box
  dobDigits.forEach((n) => {
    if (n >= 1 && n <= 9) {
      chart[n].push({ source: 'DOB', color: 'black' });
    }
  });

  // (2) Personality digits – BLUE (only if DD is 2-digit and NOT 10/20/30)
  pDigits.forEach((n) => {
    if (n >= 1 && n <= 9) {
      chart[n].push({ source: 'P', color: 'blue' });
    }
  });

  // (3) Destiny number – GREEN
  if (dNo >= 1 && dNo <= 9) {
    chart[dNo].push({ source: 'D', color: 'green' });
  }

  // (4) Mahadasha number – RED
  if (mdNo >= 1 && mdNo <= 9) {
    chart[mdNo].push({ source: 'MD', color: 'red' });
  }

  // (5) Antardasha number – PURPLE
  if (adNo >= 1 && adNo <= 9) {
    chart[adNo].push({ source: 'AD', color: 'purple' });
  }

  // (6) Pratiantardasha number – YELLOW
  if (pdNo >= 1 && pdNo <= 9) {
    chart[pdNo].push({ source: 'PD', color: 'yellow' });
  }

  return chart;
}

// ---------- API: /api/calculate ----------

app.post('/api/calculate', (req, res) => {
  try {
    const { dob } = req.body; // "DD/MM/YYYY"
    if (!dob) return res.status(400).json({ error: 'dob is required' });

    const { dd, mm, yyyy } = parseDob(dob);
    const dobISO = toISO(yyyy, mm, dd);

    // 1) Numerology core
    const PNo = personalityNumber(dd);
    const pDigits = personalityDigitsForChart(dd);
    const DNo = destinyNumber(dd, mm, yyyy);
    const PDNo = pratyantarNumber(dd, mm);
    const PDPlanet = N2P[PDNo];

    // 2) MD & AD from your PDF-based functions (including full timeline)
    const { mds, currentMD, ads, currentAD } = buildTimeline(dobISO);

    const MDPlanet = currentMD ? currentMD.planet : null;
    const ADPlanet = currentAD ? currentAD.planet : null;

    const MDNo = planetToNumber(MDPlanet);
    const ADNo = planetToNumber(ADPlanet);

    // 2b) Build full Pro timeline (100 years) with ADs for each MD
    const proTimeline = (mds || []).map((m) => {
      const antas = computeAntardashas(m.planet, m.from, m.to) || [];
      return {
        planet: m.planet,
        from: m.from.toISOString(),
        to: m.to.toISOString(),
        antardashas: antas.map((a) => ({
          planet: a.planet,
          from: a.from.toISOString(),
          to: a.to.toISOString(),
        })),
      };
    });

    // 3) Vedic Chart
    const chart = buildChart(dd, mm, yyyy, pDigits, DNo, MDNo, ADNo, PDNo);

    res.json({
      dobFormatted: `${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}/${yyyy}`,
      dobISO,
      PNo,
      DNo,
      MDPlanet,
      ADPlanet,
      PDPlanet,
      PDNo,
      chart,
      proTimeline, // 👈 full MD/AD data for Developer Pro Mode
    });
  } catch (e) {
    console.error('Error in /api/calculate:', e);
    res.status(500).json({ error: String(e) });
  }
});

// ---------- Start server ----------

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Mahadasha backend (PDF-based MD/AD) running on port ${PORT}`);
});