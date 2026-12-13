// 엑셀(xlsx) 첫 시트를 문자열 표로 — 비밀번호 걸린 파일(트래블월렛 이용내역)도 기기 안에서 풂.
// 파일은 서버로 안 보냄. 라이브러리 없이 브라우저 기본 기능(WebCrypto·DecompressionStream)만 씀.
// 암호화: MS-OFFCRYPTO 'Agile' (Office 2010+ 기본, AES + SHA-512). 그 밖의 방식이면 에러.
// ponytail: 첫 시트만, 셀 서식(날짜 숫자)은 안 풂 — 트래블월렛은 날짜를 글자로 줌. 다른 파일이 필요해지면 추가.

export class XlsxError extends Error {
  constructor(public code: "password" | "format") {
    super(code);
  }
}

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

/** 비밀번호가 걸린 파일(CFB 컨테이너)인지 — 평범한 xlsx 는 zip("PK") */
export const isEncrypted = (b: Uint8Array) => b.length > 8 && u32(b, 0) === 0xe011cfd0 && u32(b, 4) === 0xe11ab1a1;

// ── CFB (Compound File) 에서 이름으로 스트림 읽기 ──
function cfbStreams(b: Uint8Array): Map<string, Uint8Array> {
  const ss = 1 << u16(b, 0x1e);
  const mss = 1 << u16(b, 0x20);
  const cutoff = u32(b, 0x38);
  const sector = (i: number) => b.subarray((i + 1) * ss, (i + 2) * ss);
  // FAT 섹터 목록 (헤더의 DIFAT 109개 + DIFAT 섹터 체인)
  const fatSecs: number[] = [];
  for (let i = 0; i < 109; i++) fatSecs.push(u32(b, 0x4c + i * 4));
  for (let d = u32(b, 0x44), n = u32(b, 0x48); n-- > 0 && d < 0xfffffffa; d = u32(sector(d), ss - 4))
    for (let i = 0; i < ss / 4 - 1; i++) fatSecs.push(u32(sector(d), i * 4));
  const fat: number[] = [];
  for (const s of fatSecs.slice(0, u32(b, 0x2c))) for (let i = 0; i < ss / 4; i++) fat.push(u32(sector(s), i * 4));
  const chain = (start: number, next: number[]) => {
    const out: number[] = [];
    for (let s = start; s < 0xfffffffa && out.length <= next.length; s = next[s]) out.push(s);
    return out;
  };
  const read = (start: number, size: number) => concat(chain(start, fat).map(sector)).subarray(0, size);
  const dir = read(u32(b, 0x30), Infinity);
  const entries: { name: string; type: number; start: number; size: number }[] = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const len = u16(dir, o + 0x40);
    const name = String.fromCharCode(...Array.from({ length: Math.max(0, len / 2 - 1) }, (_, i) => u16(dir, o + i * 2)));
    entries.push({ name, type: dir[o + 0x42], start: u32(dir, o + 0x74), size: u32(dir, o + 0x78) });
  }
  const root = entries.find((e) => e.type === 5);
  if (!root) throw new XlsxError("format");
  const mini = read(root.start, root.size);
  const miniFat: number[] = [];
  const mf = read(u32(b, 0x3c), u32(b, 0x40) * ss);
  for (let i = 0; i + 4 <= mf.length; i += 4) miniFat.push(u32(mf, i));
  const out = new Map<string, Uint8Array>();
  for (const e of entries) {
    if (e.type !== 2) continue;
    out.set(
      e.name,
      e.size < cutoff ? concat(chain(e.start, miniFat).map((s) => mini.subarray(s * mss, (s + 1) * mss))).subarray(0, e.size) : read(e.start, e.size),
    );
  }
  return out;
}

// ── Agile 암호 풀기 ──
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const attr = (xml: string, tag: string, name: string) => new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*\\s${name}="([^"]*)"`).exec(xml)?.[1];
const sha512 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-512", b as BufferSource));
const fit = (h: Uint8Array, n: number) => {
  const out = new Uint8Array(n).fill(0x36);
  out.set(h.subarray(0, n));
  return out;
};
// WebCrypto 의 AES-CBC 는 PKCS#7 패딩을 요구 — 패딩 없는 오피스 암호문 뒤에 '빈 패딩 블록'의 암호문을 붙여 풂
async function aesCbcRaw(keyBytes: Uint8Array, iv: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, "AES-CBC", false, ["encrypt", "decrypt"]);
  const last = data.length >= 16 ? data.subarray(data.length - 16) : iv;
  const pad = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: last as BufferSource }, key, new Uint8Array(16).fill(16))).subarray(0, 16);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv: iv as BufferSource }, key, concat([data, pad]) as BufferSource));
}

async function decrypt(file: Uint8Array, password: string): Promise<Uint8Array> {
  const s = cfbStreams(file);
  const info = s.get("EncryptionInfo");
  const pkg = s.get("EncryptedPackage");
  if (!info || !pkg || u16(info, 0) !== 4 || u16(info, 2) !== 4) throw new XlsxError("format");
  const xml = new TextDecoder().decode(info.subarray(8));
  const keySalt = b64(attr(xml, "keyData", "saltValue") ?? "");
  const blockSize = Number(attr(xml, "keyData", "blockSize") ?? 16);
  const keyBytes = Number(attr(xml, "encryptedKey", "keyBits") ?? 256) / 8;
  const spin = Number(attr(xml, "encryptedKey", "spinCount") ?? 100000);
  const pwSalt = b64(attr(xml, "encryptedKey", "saltValue") ?? "");
  const encKey = b64(attr(xml, "encryptedKey", "encryptedKeyValue") ?? "");
  if (!/SHA512/i.test(attr(xml, "encryptedKey", "hashAlgorithm") ?? "")) throw new XlsxError("format");
  const pw = new Uint8Array(password.length * 2);
  for (let i = 0; i < password.length; i++) {
    pw[i * 2] = password.charCodeAt(i) & 0xff;
    pw[i * 2 + 1] = password.charCodeAt(i) >> 8;
  }
  let h = await sha512(concat([pwSalt, pw]));
  const it = new Uint8Array(4 + 64);
  for (let i = 0; i < spin; i++) {
    new DataView(it.buffer).setUint32(0, i, true);
    it.set(h, 4);
    h = await sha512(it);
  }
  const blockKey = Uint8Array.of(0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6);
  const kek = fit(await sha512(concat([h, blockKey])), keyBytes);
  const secret = (await aesCbcRaw(kek, pwSalt.subarray(0, blockSize), encKey)).subarray(0, keyBytes);
  const size = u32(pkg, 0) + u32(pkg, 4) * 2 ** 32;
  const parts: Uint8Array[] = [];
  for (let i = 0, o = 8; o < pkg.length; i++, o += 4096) {
    const idx = new Uint8Array(4);
    new DataView(idx.buffer).setUint32(0, i, true);
    const iv = fit(await sha512(concat([keySalt, idx])), blockSize);
    parts.push(await aesCbcRaw(secret, iv, pkg.subarray(o, Math.min(o + 4096, pkg.length))));
  }
  const out = concat(parts).subarray(0, size);
  // 비밀번호가 틀리면 풀린 내용이 zip 이 아님
  if (out[0] !== 0x50 || out[1] !== 0x4b) throw new XlsxError("password");
  return out;
}

// ── zip 에서 필요한 파일만 꺼내기 ──
async function unzip(z: Uint8Array, want: (name: string) => boolean): Promise<Map<string, string>> {
  let e = z.length - 22;
  while (e >= 0 && u32(z, e) !== 0x06054b50) e--;
  if (e < 0) throw new XlsxError("format");
  const out = new Map<string, string>();
  for (let o = u32(z, e + 16), n = u16(z, e + 10); n-- > 0; o += 46 + u16(z, o + 28) + u16(z, o + 30) + u16(z, o + 32)) {
    const name = new TextDecoder().decode(z.subarray(o + 46, o + 46 + u16(z, o + 28)));
    if (!want(name)) continue;
    const method = u16(z, o + 10);
    const lo = u32(z, o + 42);
    const start = lo + 30 + u16(z, lo + 26) + u16(z, lo + 28);
    const data = z.subarray(start, start + u32(z, o + 20));
    const raw =
      method === 0
        ? data
        : new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    out.set(name, new TextDecoder().decode(raw));
  }
  return out;
}

const unescapeXml = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, n) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec) : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[n.toLowerCase()],
  );
const texts = (xml: string) => [...xml.matchAll(/<(?:\w+:)?t\b[^>]*>([^<]*)<\/(?:\w+:)?t>/g)].map((m) => unescapeXml(m[1])).join("");
const colIndex = (ref: string) => [...ref.replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** 첫 시트의 행들 (빈 칸은 ""). 비밀번호가 틀리면 XlsxError("password") */
export async function readXlsx(file: Uint8Array, password = ""): Promise<string[][]> {
  const zip = isEncrypted(file) ? await decrypt(file, password) : file;
  const parts = await unzip(zip, (n) => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const shared = [...(parts.get("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const sheetName = [...parts.keys()].filter((n) => n.includes("worksheets")).sort()[0];
  if (!sheetName) throw new XlsxError("format");
  const rows: string[][] = [];
  // 빈 줄은 파일에 없음 — 행 번호(r="13") 자리에 둬서 rows[12] 가 13번째 줄이 되게
  for (const r of parts.get(sheetName)!.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const n = Number(/\br="(\d+)"/.exec(r[1])?.[1] ?? rows.length + 1);
    while (rows.length < n - 1) rows.push([]);
    const row: string[] = [];
    for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+\d+)"/.exec(c[1])?.[1];
      const type = /\bt="(\w+)"/.exec(c[1])?.[1];
      const body = c[2] ?? "";
      const v = /<v>([^<]*)<\/v>/.exec(body)?.[1];
      const val = type === "s" ? (shared[Number(v)] ?? "") : type === "inlineStr" ? texts(body) : unescapeXml(v ?? "");
      row[ref ? colIndex(ref) : row.length] = val;
    }
    rows.push(Array.from(row, (x) => x ?? ""));
  }
  return rows;
}
