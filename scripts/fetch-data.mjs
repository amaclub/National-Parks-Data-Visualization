
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'data');

const rankingText = await fs.readFile(path.join(dataDir, 'rankings_2025.csv'), 'utf8');

const rankRows = rankingText.trim().split(/\r?\n/).slice(1).map(line => {
  const [code, park, state, year, n] = line.split(',');

  return {
    code,
    park,
    state,
    year: +year,
    visits: +n
  };
});

const selected = new Map(rankRows.map(d => [d.code, d]));
const endpoint = 'https://irmaservices.nps.gov/v3/rest/stats/visitation';
const start = 2016;
const end = 2025;

// Read the data returned by NPS
function xmlField(block, name) {
  const m = block.match(
    new RegExp(`<(?:(?:[\\w-]+):)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:(?:[\\w-]+):)?${name}\\s*>`, 'i')
  );

  return m ? m[1].trim() : null;
}

function decodeXML(xml, code) {
  const blocks = [
    ...xml.matchAll(/<(?:[\w-]+:)?VisitationData(?:\s[^>]*)?>([\s\S]*?)<\/(?:[\w-]+:)?VisitationData\s*>/gi)
  ].map(m => m[1]);

  if (!blocks.length) {
    throw new Error(`${code}: XML contained no VisitationData records`);
  }

  return blocks.map(b => ({
    UnitCode: xmlField(b, 'UnitCode'),
    Year: xmlField(b, 'Year'),
    Month: xmlField(b, 'Month'),
    RecreationVisitors: xmlField(b, 'RecreationVisitors')
  }));
}

function decodeJSON(obj, code) {
  if (Array.isArray(obj)) {
    return obj;
  }

  if (obj?.VisitationData && Array.isArray(obj.VisitationData)) {
    return obj.VisitationData;
  }

  if (obj?.data && Array.isArray(obj.data)) {
    return obj.data;
  }

  throw new Error(`${code}: unknown NPS JSON shape`);
}

async function loadPark(code) {
  const url = new URL(endpoint);

  url.search = new URLSearchParams({
    unitCodes: code,
    startMonth: '1',
    startYear: String(start),
    endMonth: '12',
    endYear: String(end)
  }).toString();

  let response;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      response = await fetch(url, {
        headers: { 'Accept': 'application/xml' },
        signal: AbortSignal.timeout(80000)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      break;
    } catch (e) {
      if (attempt === 3) {
        throw new Error(`${code}: network request failed: ${e.message}`);
      }

      await new Promise(r => setTimeout(r, attempt * 1000));
    }
  }

  const raw = await response.text();
  let records;

  if (raw.trimStart().startsWith('<')) {
    records = decodeXML(raw, code);
  } else {
    records = decodeJSON(JSON.parse(raw), code);
  }

  const seen = new Set();
  const rows = [];

  for (const x of records) {
    const c = String(x.UnitCode ?? x.unitCode ?? '').trim().toUpperCase();
    const year = Number(x.Year ?? x.year);
    const month = Number(x.Month ?? x.month);
    const visits = Number(x.RecreationVisitors ?? x.recreationVisitors);

    if (
      c !== code ||
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(visits) ||
      year < start ||
      year > end ||
      month < 1 ||
      month > 12 ||
      visits < 0
    ) {
      throw new Error(`${code}: invalid record ${JSON.stringify(x)}`);
    }

    const key = `${year}-${month}`;

    if (seen.has(key)) {
      throw new Error(`${code}: duplicate month ${key}`);
    }

    seen.add(key);

    rows.push({
      code,
      park: selected.get(code).park,
      state: selected.get(code).state,
      year,
      month,
      visits
    });
  }

  // Check that no months are missing
  const missing = [];

  for (let y = start; y <= end; y++) {
    for (let m = 1; m <= 12; m++) {
      if (!seen.has(`${y}-${m}`)) {
        missing.push(`${y}-${String(m).padStart(2, '0')}`);
      }
    }
  }

  if (missing.length) {
    throw new Error(`${code}: missing months: ${missing.join(', ')}`);
  }

  const y25 = rows
    .filter(d => d.year === 2025)
    .reduce((s, d) => s + d.visits, 0);

  if (y25 !== selected.get(code).visits) {
    throw new Error(
      `${code}: 2025 sum ${y25.toLocaleString()} != published NPS ${selected.get(code).visits.toLocaleString()}`
    );
  }

  console.log(`  ✓ ${code.padEnd(4)} — 120 months, 2025 = ${y25.toLocaleString()}`);

  return rows;
}

try {
  console.log('Fetching 2016–2025 monthly recreation visits from NPS IRMA…');

  const rows = [];

  for (const { code } of rankRows) {
    rows.push(...await loadPark(code));
  }

  rows.sort(
    (a, b) =>
      a.code.localeCompare(b.code) ||
      a.year - b.year ||
      a.month - b.month
  );

  const text = [
    'code,park,state,year,month,recreation_visits',
    ...rows.map(d =>
      `${d.code},${d.park},${d.state},${d.year},${d.month},${d.visits}`
    )
  ].join('\n') + '\n';

  await fs.writeFile(
    path.join(dataDir, 'park_monthly.csv'),
    text,
    'utf8'
  );

  const manifest = {
    source: endpoint,
    retrieved: new Date().toISOString(),
    period: `${start}-${end}`,
    parks: rankRows.map(d => d.code),
    rows: rows.length,
    checked_2025_totals: true
  };

  await fs.writeFile(
    path.join(dataDir, 'data_manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n'
  );

  console.log(
    `\nSUCCESS: wrote ${rows.length} verified observations to data/park_monthly.csv`
  );

  console.log('Next: use VS Code Live Server on index.html.');

} catch (error) {
  console.error('\nDATA FETCH FAILED:', error.message);
  console.error(
    'No unverified data have been written. Try again with internet access, or download the NPS data package.'
  );

  process.exitCode = 1;
}
