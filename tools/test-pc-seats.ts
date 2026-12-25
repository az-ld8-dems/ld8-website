// Checks the PC seat import (tools/import-pcs.ts): the .xlsx reader (tools/lib/xlsx.ts) on workbooks made here, the PC13B parser and
// the LD8 checks (tools/lib/pc13b.ts) on made-up rows, and the committed src/data/pc-seats.json, if there is one, against LD8's
// precincts.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';
import { contactPcHref, openSeats, type PcSeatData, pcView } from '../src/lib/pc-seats.ts';
import type { Precinct, PrecinctData } from '../src/lib/precincts.ts';
import { ld8Seats, readPc13b, seatChanges } from './lib/pc13b.ts';
import { readSheet, unzip } from './lib/xlsx.ts';

// ---- a minimal zip writer, to make workbooks the reader must read
function zip(files: Record<string, string>, deflate: boolean): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, 'utf8');
    const data = deflate ? deflateRawSync(raw) : raw;
    const nameBytes = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc32(raw), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc32(raw), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

const workbook = (sheetXml: string, shared: string[], deflate = true): Buffer =>
  zip(
    {
      '[Content_Types].xml': '<?xml version="1.0"?><Types/>',
      'xl/workbook.xml':
        '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        '<sheet name="PC13B" sheetId="1" r:id="rId3"/><sheet name="Other" sheetId="2" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId3" Target="worksheets/sheet2.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>',
      'xl/worksheets/sheet2.xml': `<worksheet><sheetData>${sheetXml}</sheetData></worksheet>`,
      'xl/sharedStrings.xml': `<sst>${shared.map((s) => `<si>${s}</si>`).join('')}</sst>`,
    },
    deflate,
  );

// ---- the reader
assert.deepEqual(
  [...unzip(zip({ a: 'hello', b: '' }, false)).entries()].map(([k, v]) => [k, v.toString()]),
  [
    ['a', 'hello'],
    ['b', ''],
  ],
);
assert.throws(() => unzip(Buffer.from('<!DOCTYPE html><title>Just a moment...</title>')), /a web page, not a spreadsheet/);
assert.throws(() => unzip(Buffer.from('PK nothing here')), /not a zip/);

const sheetXml =
  '<row r="1"><c r="A1" t="s"><v>0</v></c></row>' + // a title row
  '<row r="3"><c r="B3" t="s"><v>1</v></c><c r="D3" t="inlineStr"><is><t>R&amp;D</t></is></c>' +
  '<c r="E3"><v>12</v></c><c r="F3" t="b"><v>1</v></c><c r="G3" t="str"><f>A1</f><v> formula </v></c><c r="H3"/></row>' +
  '<row r="4"/>';
for (const deflate of [true, false]) {
  const rows = readSheet(
    workbook(sheetXml, ['<t>PC13B report</t>', '<r><t>rich </t></r><r><t xml:space="preserve">text</t></r>'], deflate),
  );
  assert.deepEqual(rows, [['PC13B report'], [], ['', 'rich text', '', 'R&D', '12', 'TRUE', 'formula', ''], []], `deflate ${deflate}`);
}

// ---- the PC13B parser, on the report's layout (made-up names): one row per PC, the precinct's counts repeated on each
const HEAD = [
  'Party',
  'Precinct',
  'Precinct Name',
  'Full Name',
  'Effective Date',
  'PC Quota',
  'PC Filled',
  'PC Vacancy',
  'Con',
  'Leg',
  'Sup',
];
const report: string[][] = [
  HEAD,
  ['DEM', '0014', 'ALMA', 'DOE, JANE', '07/21/2026', '3', '2', '1', '1', '8', '2'],
  ['DEM', '0014', 'ALMA', 'ROE, RICHARD', '07/21/2026', '3', '2', '1', '1', '8', '2'],
  ['GRN', '0014', 'ALMA', 'NO PC ON FILE', '', '1', '0', '1', '1', '8', '2'],
  ['REP', '0014', 'ALMA', 'POE, PAT', '07/21/2026', '5', '1', '4', '1', '8', '2'],
  ['DEM', '0030', 'ARCADIA', 'NO PC ON FILE', '', '4', '0', '4', '1', '8', '2'],
  ['DEM', '0999', 'ELSEWHERE', 'LOE, LEE', '07/21/2026', '2', '1', '1', '4', '9', '5'],
  ['REP', '', '', 'UNPLACED, SAM', '', '0', '0', '0', '', '', ''], // the report ends with PCs not placed in a precinct
];
const rows = readPc13b(report);
assert.equal(rows.length, 6, 'the rows with no precinct are skipped');
assert.deepEqual(rows[0], { party: 'DEM', precinct: 14, ld: 8, quota: 3, filled: 2, named: true });
assert.equal(rows[4]?.named, false, 'NO PC ON FILE names no one');
assert.ok(
  rows.every((r) => !Object.values(r).some((v) => typeof v === 'string' && v.includes(','))),
  'no names are kept',
);

// A title row above the header, columns in another order, only vacancies: filled is quota minus vacant.
assert.deepEqual(readPc13b([['PC13B'], ['QUOTA', 'PARTY', 'PCT#', 'VACANCIES'], ['9.0', 'DEM', '0014', '5']]), [
  { party: 'DEM', precinct: 14, quota: 9, filled: 4 },
]);
assert.deepEqual(readPc13b([['PC13B report'], ['Party', 'Precinct', 'PC Quota', 'PC Filled'], ['DEM', '14', '9', '4']]), [
  { party: 'DEM', precinct: 14, quota: 9, filled: 4 },
]);
assert.throws(
  () =>
    readPc13b([
      ['Party', 'Precinct Name', 'PC Quota', 'PC Filled'],
      ['DEM', 'ALMA', '9', '4'],
    ]),
  /header row has: Party \| Precinct Name \| PC Quota \| PC Filled/,
);
assert.throws(() => readPc13b([['Just a moment...']]), /no row with a quota column/);

// ---- picking out LD8's Democratic seats
const precinct = (id: string, name: string, voters = true): Precinct => ({
  id,
  number: Number(id),
  name,
  cd: 1,
  supervisor: 2,
  voters,
  geometry: { type: 'Polygon', coordinates: [] },
});
const ld8 = [precinct('0014', 'Alma'), precinct('0030', 'Arcadia'), precinct('0568', 'Nvp 21', false)];
assert.deepEqual(ld8Seats(rows, ld8), { '0014': { quota: 3, filled: 2 }, '0030': { quota: 4, filled: 0 } });

const dem = (p: number, quota: number, filled: number, more: { ld?: number; named?: boolean } = {}) => ({
  party: 'DEM',
  precinct: p,
  quota,
  filled,
  ...more,
});
assert.throws(() => ld8Seats([dem(14, 9, 4)], ld8), /0030 Arcadia has no Democratic row/);
assert.throws(() => ld8Seats([dem(14, 9, 4), dem(14, 9, 5), dem(30, 1, 0)], ld8), /0014 Alma's rows disagree/);
assert.throws(() => ld8Seats([dem(14, 9, 4, { ld: 9 }), dem(30, 1, 0)], ld8), /0014 Alma is listed under LD9/);
assert.throws(() => ld8Seats([dem(14, 3, 4), dem(30, 1, 0)], ld8), /0014 Alma has 4 filled of 3 seats/);
assert.throws(
  () => ld8Seats([dem(14, 3, 2, { named: true }), dem(30, 1, 0, { named: false })], ld8),
  /0014 Alma names 1 PCs but counts 2 filled/,
);

const names = new Map(ld8.map((p) => [p.id, p.name]));
assert.deepEqual(
  seatChanges(
    { '0014': { quota: 9, filled: 3 }, '0030': { quota: 12, filled: 12 } },
    { '0014': { quota: 9, filled: 4 }, '0030': { quota: 12, filled: 12 } },
    names,
  ),
  ['0014 Alma: 3 of 9 filled → 4 of 9 filled'],
);
assert.equal(openSeats({ quota: 9, filled: 4 }), 5);

// What the finder shows: nothing without data or voters; the standout call only with no PCs; the quiet note when every seat is filled.
assert.deepEqual(pcView({ quota: 9, filled: 4 }, true), { shown: true, filled: 4, quota: 9, none: false, full: false });
assert.deepEqual(pcView({ quota: 3, filled: 0 }, true), { shown: true, filled: 0, quota: 3, none: true, full: false });
assert.deepEqual(pcView({ quota: 5, filled: 5 }, true), { shown: true, filled: 5, quota: 5, none: false, full: true });
assert.deepEqual(pcView({ quota: 1, filled: 0 }, false), { shown: false });
assert.deepEqual(pcView(undefined, true), { shown: false });
assert.equal(contactPcHref('0014'), '/contact?precinct=0014');

// ---- the committed data, once there is some
const data = new URL('../src/data/pc-seats.json', import.meta.url);
if (existsSync(data)) {
  const seats: PcSeatData = JSON.parse(readFileSync(data, 'utf8'));
  const precincts: PrecinctData = JSON.parse(readFileSync(new URL('../src/data/precincts.json', import.meta.url), 'utf8'));
  assert.match(seats.asOf, /^\d{4}-\d{2}-\d{2}$/);
  for (const p of precincts.precincts) {
    const s = seats.precincts[p.id];
    if (!p.voters) continue;
    assert.ok(s, `pc-seats.json has ${p.id} ${p.name}`);
    assert.ok(Number.isInteger(s.quota) && s.quota >= 1, `${p.id}: at least one seat`);
    assert.ok(Number.isInteger(s.filled) && s.filled >= 0 && s.filled <= s.quota, `${p.id}: filled within the quota`);
  }
  const known = new Set(precincts.precincts.map((p) => p.id));
  for (const id of Object.keys(seats.precincts)) assert.ok(known.has(id), `pc-seats.json's ${id} is an LD8 precinct`);
}

console.log('pc seats: ok');
