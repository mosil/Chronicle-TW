/**
 * 讀取環境部「歷年監測資料」的各種檔案格式，統一轉成列陣列。
 * - 2018 年起：UTF-8 CSV，小時欄為 00–23
 * - 2009–2011：Big5 CSV，小時欄為 1–24（1 時＝00:00–00:59）
 * - 2008、2012–2017：ODS 試算表（同名 .xls 內容相同，不讀取）
 * 壓縮檔須先解開（2024 年為 7z）；.exe、說明文件等其他檔案一律略過。
 */
import fs from 'node:fs';
import zlib from 'node:zlib';

export const READABLE_EXTENSIONS = new Set(['.csv', '.ods']);

export function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function decodeCsvBuffer(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('big5').decode(buffer);
  }
}

export function parseCsvRows(text) {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map(parseCsvLine);
}

/** 只取出 ZIP 內的單一檔案（ODS 就是 ZIP）；不寫入磁碟。 */
export function readZipEntry(buffer, entryName) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('不是有效的 ZIP 檔');
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i += 1) {
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (name === entryName) {
      const local = buffer.readUInt32LE(offset + 42);
      const start =
        local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      const data = buffer.subarray(start, start + compressedSize);
      return method === 0 ? data : zlib.inflateRawSync(data);
    }
    offset += 46 + nameLength + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  throw new Error(`ZIP 內沒有 ${entryName}`);
}

const CELL_RE = /<table:table-cell([^>]*?)(?:\/>|>(.*?)<\/table:table-cell>)/gs;
const MAX_REPEAT = 30;

export function parseOdsRows(buffer) {
  const xml = readZipEntry(buffer, 'content.xml').toString('utf8');
  return xml
    .split(/<table:table-row[ >]/)
    .slice(1)
    .map((row) => {
      const cells = [];
      for (const [, attrs, body = ''] of row.matchAll(CELL_RE)) {
        const repeat = Number(/number-columns-repeated="(\d+)"/.exec(attrs)?.[1] ?? 1);
        const isoDate = /office:date-value="([^"T]+)/.exec(attrs)?.[1];
        const text = isoDate ?? body.replace(/<[^>]+>/g, '').trim();
        for (let i = 0; i < Math.min(repeat, MAX_REPEAT); i += 1) cells.push(text);
      }
      return cells;
    });
}

export function readTableFile(filePath) {
  const buffer = fs.readFileSync(filePath);
  return filePath.toLowerCase().endsWith('.ods')
    ? parseOdsRows(buffer)
    : parseCsvRows(decodeCsvBuffer(buffer));
}
