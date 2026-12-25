// Just enough of an .xlsx reader for the County's PC13B report (tools/import-pcs.ts): the first sheet's cells as text, row by row.
// An .xlsx file is a zip of XML files; Node's zlib inflates them, so no package is needed. Formulas give their saved value; dates
// come out as Excel's day numbers; formatting is ignored.
import { inflateRawSync } from 'node:zlib';

/** The files in a zip, by name. Only stored and deflated entries, which is all Excel writes; no zip64. */
export function unzip(zip: Buffer): Map<string, Buffer> {
  const EOCD = 0x06054b50;
  let end = -1;
  // The end record is the last 22 bytes, plus a comment of up to 64 KiB.
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) {
    if (zip.readUInt32LE(i) === EOCD) {
      end = i;
      break;
    }
  }
  if (end < 0) {
    // A download blocked by the site's bot check saves its "Just a moment..." page under the spreadsheet's name.
    if (/^\s*</.test(zip.toString('utf8', 0, 64))) throw new Error('this is a web page, not a spreadsheet: download it in a browser');
    throw new Error('not a zip file (is it an .xlsx?)');
  }
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('damaged zip: bad central directory');
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const extraLength = zip.readUInt16LE(at + 30);
    const commentLength = zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    if (zip.readUInt32LE(local) !== 0x04034b50) throw new Error(`damaged zip: bad entry for ${name}`);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + size);
    if (method === 0) files.set(name, data);
    else if (method === 8) files.set(name, inflateRawSync(data));
    else throw new Error(`${name} is compressed in a way this reader doesn't know (method ${method})`);
  }
  return files;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeXml = (text: string): string =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex: string, dec: string, name: string) => {
    if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
    if (dec) return String.fromCodePoint(Number(dec));
    return ENTITIES[name.toLowerCase()] ?? '';
  });

/** The text of an element's <t> children, joined: shared strings and inline strings split rich text into runs. */
const runs = (xml: string): string => [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1] ?? '')).join('');

const attribute = (attrs: string, name: string): string | undefined => new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1];

/** "C12" → 2 (columns from 0). */
const column = (ref: string): number => {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.toUpperCase().charCodeAt(0) - 64);
  return n - 1;
};

/** The first sheet of an .xlsx file: each row's cells as trimmed text, '' for an empty cell. Empty rows are kept, as []. */
export function readSheet(xlsx: Buffer): string[][] {
  const files = unzip(xlsx);
  const text = (name: string): string | undefined => files.get(name)?.toString('utf8');

  const workbook = text('xl/workbook.xml');
  if (!workbook) throw new Error('no xl/workbook.xml: not an Excel workbook');
  const firstSheet = /<sheet\b([^>]*)\/?>/.exec(workbook)?.[1] ?? '';
  const id = attribute(firstSheet, 'r:id');
  const rels = text('xl/_rels/workbook.xml.rels') ?? '';
  const rel = [...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)].map((m) => m[1] ?? '').find((r) => attribute(r, 'Id') === id);
  const target = rel ? attribute(rel, 'Target') : undefined;
  const sheetPath = target ? (target.startsWith('/') ? target.slice(1) : `xl/${target}`) : 'xl/worksheets/sheet1.xml';
  const sheet = text(sheetPath);
  if (!sheet) throw new Error(`the workbook's first sheet (${sheetPath}) is missing`);

  const shared = [...(text('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1] ?? ''));

  const rows: string[][] = [];
  for (const row of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(attribute(row[1] ?? '', 'r') ?? rows.length + 1);
    while (rows.length < r - 1) rows.push([]);
    const cells: string[] = [];
    for (const cell of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cell[1] ?? '';
      const body = cell[2] ?? '';
      const ref = attribute(attrs, 'r');
      const at = ref ? column(ref) : cells.length;
      const type = attribute(attrs, 't');
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value: string;
      if (type === 'inlineStr') value = runs(body);
      else if (type === 's') value = shared[Number(v)] ?? '';
      else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE';
      else value = decodeXml(v ?? '');
      while (cells.length < at) cells.push('');
      cells[at] = value.trim();
    }
    rows.push(cells);
  }
  return rows;
}
