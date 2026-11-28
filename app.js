/* Pure static data & interactions for llm-es.github.io */

const SPEC_ADLER32 = `# Adler-32 checksum (RFC 1950, section 8.2)
spec_version: 1.0.0
domain: ZLIB_Compression
module_name: Adler32
dependencies: []

contracts:
  - name: ComputeAdler32
    inputs:
      payload: ByteArray (immutable ref)
    returns: UInt32
    computation: >
      Let MOD_ADLER = 65521.
      Let A = 1.
      Let B = 0.
      For each byte in payload, in order (byte is an unsigned value 0..255):
        Assign A = (A + byte) modulo MOD_ADLER.
        Assign B = (B + A) modulo MOD_ADLER.
      Return (B bitwise-left-shift 16) bitwise-OR A, as an unsigned 32-bit integer.
    ensures:
      - "(result & 0xFFFF) < 65521 && ((result >> 16) & 0xFFFF) < 65521"

assertions:
  - test_name: Adler32_Wikipedia_Example
    setup: "Let data = ASCII(\\"Wikipedia\\");"
    invoke: "ComputeAdler32(data)"
    expect: "Returns exactly 0x11E60398"
  - test_name: Adler32_Modulo_Wraparound
    setup: "Let data = 1024 bytes, every byte 0xFF;"
    invoke: "ComputeAdler32(data)"
    expect: "Returns exactly 0x79A6FC2E."`;

const TARGET_SNIPPETS = {
  ts: {
    file: 'out_mod_zlib/src/rfc1950_zlib/adler32/impl.ts',
    meta: 'Strict TypeScript · 0 repairs · 45/45 suite tests',
    lang: 'ts',
    code: `// Module rfc1950_zlib/adler32 (spec file rfc1950_zlib/01_zlib_adler32.yaml)

/**
 * Computes the Adler-32 checksum (RFC 1950 section 8.2) of a byte sequence.
 * The payload is never mutated.
 */
export function ComputeAdler32(payload: Uint8Array): number {
  const MOD_ADLER = 65521;
  let A = 1;
  let B = 0;
  for (let i = 0; i < payload.length; i++) {
    const byte = payload[i] & 0xff;
    A = (A + byte) % MOD_ADLER;
    B = (B + A) % MOD_ADLER;
  }
  // A and B are each < 65521 < 2^16; \`>>> 0\` keeps the result an unsigned 32-bit integer.
  return ((B << 16) | A) >>> 0;
}`,
  },
  rust: {
    file: 'out_mod_zlib_rust/src/rfc1950_zlib/adler32/implementation.rs',
    meta: 'Rust 2021 · 0 repairs · 45/45 cargo tests',
    lang: 'rust',
    code: `// Implementation of module rfc1950_zlib/adler32 (spec file rfc1950_zlib/01_zlib_adler32.yaml).
use super::types::*;
use crate::llm_es_runtime::*;

const MOD_ADLER: u32 = 65521;

pub fn ComputeAdler32(payload: &Vec<u8>) -> Result<u32, SpecError> {
    let mut a: u32 = 1;
    let mut b: u32 = 0;

    for &byte in payload.iter() {
        a = a.wrapping_add(byte as u32) % MOD_ADLER;
        b = b.wrapping_add(a) % MOD_ADLER;
    }

    let result: u32 = (b << 16) | a;
    debug_assert!((result & 0xFFFF) < MOD_ADLER && ((result >> 16) & 0xFFFF) < MOD_ADLER);
    Ok(result)
}`,
  },
  python: {
    file: 'out_mod_zlib_python/rfc1950_zlib/adler32/implementation.py',
    meta: 'Python 3 · 0 repairs · 45/45 pytest tests',
    lang: 'python',
    code: `from __future__ import annotations

MOD_ADLER = 65521


def ComputeAdler32(payload: bytes) -> int:
    """Compute the Adler-32 checksum of \`payload\` as specified in RFC 1950 section 8.2."""
    a = 1
    b = 0
    for byte in payload:
        byte_value = byte & 0xFF
        a = (a + byte_value) % MOD_ADLER
        b = (b + a) % MOD_ADLER

    result = ((b << 16) | a) & 0xFFFFFFFF
    assert (result & 0xFFFF) < MOD_ADLER and ((result >> 16) & 0xFFFF) < MOD_ADLER
    return result`,
  },
};

const FACADE_SNIPPETS = {
  default: {
    cli: 'llm-es-compiler --mode module -s ../specs/pdf_iso_32000/deps/rfc1950_zlib -l TypeScript -o out_mod_zlib',
    meta: 'src/api.ts (8,591 B) · 67/67 facade tests passed',
    stats: '5/5 core modules cached · 0 core LLM calls',
    note: 'Default target audience: another coding agent. Includes a self-documenting entry header, typed SpecError code unions, BytesLike input normalization, and zero re-implementation of core math.',
    code: `/**
 * zlib / DEFLATE facade (RFC 1950 + RFC 1951) over the verified core engine.
 *
 * ENTRY POINTS
 *   - zlibCompress(bytes)            -> Uint8Array
 *   - zlibDecompress(bytes)          -> Uint8Array
 *   - zlibDecompressDetailed(bytes)  -> { data, bytesConsumed }
 *   - deflateRawStore(bytes)         -> Uint8Array
 *   - inflateRaw(bytes, offset?)     -> { data, bytesConsumed }
 *   - adler32(bytes)                 -> number
 */
import { SpecError, specErrorCode } from './llm_es_runtime';
import { ComputeAdler32 } from './rfc1950_zlib/adler32/impl';
import { WriteDeflateUncompressedBlocks } from './rfc1950_zlib/deflate_blocks/impl';
import { WriteZlibStream } from './rfc1950_zlib/zlib_framing/impl';
import { InflateDeflateStream } from './rfc1950_zlib/inflate/impl';
import { ReadZlibStream } from './rfc1950_zlib/zlib_decoding/impl';
import type { InflateResult } from './rfc1950_zlib/inflate/types';

export { SpecError, specErrorCode };
export type ZlibErrorCode =
  | 'ZlibError::InvalidHeader'
  | 'ZlibError::PresetDictionaryNotSupported'
  | 'ZlibError::ChecksumMismatch';

export function isSpecError(e: unknown, code?: ZlibErrorCode | InflateErrorCode): e is SpecError {
  if (!(e instanceof SpecError)) return false;
  return code === undefined || e.code === code;
}

export type BytesLike = Uint8Array | ArrayBuffer | readonly number[];

export function zlibCompress(data: BytesLike): Uint8Array {
  return WriteZlibStream(toBytes(data, 'data'));
}

export function zlibDecompress(data: BytesLike): Uint8Array {
  return ReadZlibStream(toBytes(data, 'data')).data;
}

export function inflateRaw(data: BytesLike, offset: number = 0): DecodeResult {
  const bytes = toBytes(data, 'data');
  if (!Number.isInteger(offset) || offset < 0 || offset > bytes.length) {
    throw new RangeError(\`offset must be an integer in 0..\${bytes.length}\`);
  }
  return toDecodeResult(InflateDeflateStream(bytes, offset));
}`,
  },
  fluent: {
    cli: 'llm-es-compiler --mode module -s ../specs/pdf_iso_32000/deps/rfc1950_zlib -l TypeScript -o out_mod_zlib --api-prompt "Implement a Fluent Builder API with a ZlibPipeline class..."',
    meta: 'src/api.ts (5,765 B) · 0 repairs · facade tests passed',
    stats: '5/5 core modules cached · 0 core LLM calls',
    note: 'Changing --api-prompt only invalidated manifest.facade. All 5 core modules stayed cached on disk; only src/api.ts and src/api.test.ts were regenerated and verified.',
    code: `import type { InflateResult } from './rfc1950_zlib/inflate/types';
import { InflateDeflateStream } from './rfc1950_zlib/inflate/impl';
import { ReadZlibStream } from './rfc1950_zlib/zlib_decoding/impl';
import { WriteZlibStream } from './rfc1950_zlib/zlib_framing/impl';
import { WriteDeflateUncompressedBlocks } from './rfc1950_zlib/deflate_blocks/impl';
import { ComputeAdler32 } from './rfc1950_zlib/adler32/impl';

/**
 * Fluent builder for compressing and decompressing data with the verified
 * RFC 1950 / RFC 1951 core.
 *
 * @example
 *   const packed = new ZlibPipeline().input('hello').compress();
 *   const text = ZlibPipeline.from(packed).decompressToString();
 */
export class ZlibPipeline {
  private chunks: Uint8Array[] = [];
  private selectedFormat: ZlibFormat = 'zlib';
  private startOffset = 0;

  static from(data: ZlibInput): ZlibPipeline { return new ZlibPipeline().input(data); }
  input(data: ZlibInput): this { this.chunks = [toBytes(data)]; return this; }
  append(data: ZlibInput): this { this.chunks.push(toBytes(data)); return this; }
  zlib(): this { this.selectedFormat = 'zlib'; return this; }
  rawDeflate(): this { this.selectedFormat = 'deflate'; return this; }
  offset(startOffset: number): this { this.startOffset = startOffset; return this; }
  checksum(): number { return ComputeAdler32(this.bytes()); }

  compress(): Uint8Array {
    const payload = this.bytes();
    return this.selectedFormat === 'zlib'
      ? WriteZlibStream(payload)
      : WriteDeflateUncompressedBlocks(payload);
  }

  decompress(): Uint8Array { return this.decompressDetailed().data; }
  decompressToString(): string { return new TextDecoder().decode(this.decompress()); }
}`,
  },
  pdf: {
    cli: 'llm-es-compiler --mode module -s ../specs/pdf_iso_32000 -l TypeScript -o out_mod_pdf',
    meta: 'src/api.ts (56,402 B · 1,541 lines) · 66/66 facade tests · 0 repairs',
    stats: '48/48 core modules cached · 0 core LLM calls',
    note: 'Synthesized from the 39 root PDF modules (hiding the 9 nested crypto/zlib dep modules). Exposes PdfDocument, openPdf, createPdf, AcroForm filling, outlines, annotations, Standard 14 fonts, codecs, and encrypted incremental updates.',
    code: `/**
 * # PDF facade (ISO 32000-1:2008)
 *
 * A task-oriented API over a verified PDF core engine. Every operation here
 * delegates to the core modules. This facade only converts between native
 * JavaScript values (strings, numbers, \`Date\`, page indices) and the core's
 * PDF object model.
 *
 * ## Workflows
 *   // Read & inspect
 *   const doc = openPdf(bytes);                 // or openPdf(bytes, { password: 'secret' })
 *   doc.pageCount;                              // number of pages
 *   doc.getPages()[0].width;                    // visible (crop box) width in user units
 *   doc.getOutline();                           // [{ title, level, pageIndex, ... }]
 *
 *   // Fill a form and save
 *   doc.fillForm({ 'name': 'Ada', 'agree': true, 'color': 'Red' });
 *   const out = doc.save();                     // Uint8Array, complete PDF 1.7 file
 *
 *   // Create from scratch
 *   const d = createPdf();
 *   const p = d.addBlankPage(612, 792);
 *   const f = d.addStandardFont(p, 'Helvetica');
 *   d.setPageContent(p, buildContentStream([
 *     \`BT /\${f} 24 Tf 72 700 Td \`,
 *     pdfLiteralString(encodeStandard14Text('Helvetica', 'Hello')),
 *     ' Tj ET',
 *   ]));
 *   d.addLink(p, { llx: 72, lly: 690, urx: 200, ury: 720 }, { uri: 'https://example.com' });
 *   const pdfBytes = d.save();
 */
export { SpecError, specErrorCode } from './llm_es_runtime';
// Delegates to 39 root pdf_iso_32000 modules via openPdf(), createPdf(), PdfDocument,
// pdf / pdfRead, codecs, decodeTextString / encodeTextString, parsePdfDate / formatPdfDate,
// encodeStandard14Text / measureStandard14Text, appendIncrementalUpdate, and
// appendEncryptedIncrementalUpdate.`,
  },
};

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightYaml(src) {
  return src
    .split('\n')
    .map(line => {
      if (/^\s*#/.test(line)) return `<span class="tok-com">${escapeHtml(line)}</span>`;
      const m = /^(\s*-?\s*)([a-zA-Z0-9_]+)(:)(.*)$/.exec(line);
      if (m) {
        return `${escapeHtml(m[1])}<span class="tok-kw">${escapeHtml(m[2])}</span>${escapeHtml(m[3])}${escapeHtml(m[4])}`;
      }
      return escapeHtml(line);
    })
    .join('\n');
}

function highlightCode(src, lang) {
  const kwByLang = {
    ts: /\b(import|from|export|type|interface|class|function|return|const|let|private|static|for|if|throw|new|typeof|instanceof|readonly|this)\b/,
    rust: /\b(use|crate|super|pub|fn|let|mut|const|for|in|if|return|Ok|Err|Result|debug_assert!)\b/,
    python: /\b(from|import|def|for|in|return|assert|and|or|not|class|None|True|False)\b/,
  };
  const tyRe = /\b(Uint8Array|ArrayBuffer|ArrayLike|RangeError|SpecError|InflateResult|DecodeResult|BytesLike|ZlibPipeline|ZlibFormat|ZlibInput|ZlibErrorCode|InflateErrorCode|TextEncoder|TextDecoder|Number|number|string|boolean|unknown|void|u32|u8|Vec|bytes|int|str)\b/;
  const kwRe = kwByLang[lang] || kwByLang.ts;

  const tokenRe = new RegExp(
    [
      '(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/.*$|#.*$|"""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\')',
      '("(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'|`(?:\\\\.|[^`\\\\])*`)',
      '(0x[0-9a-fA-F_]+|\\b\\d+(?:_\\d+)*\\b)',
      `(${kwRe.source})`,
      `(${tyRe.source})`,
    ].join('|'),
    'gm',
  );

  let out = '';
  let last = 0;
  for (const m of src.matchAll(tokenRe)) {
    out += escapeHtml(src.slice(last, m.index));
    const tok = m[0];
    if (m[1]) out += `<span class="tok-com">${escapeHtml(tok)}</span>`;
    else if (m[2]) out += `<span class="tok-str">${escapeHtml(tok)}</span>`;
    else if (m[3]) out += `<span class="tok-num">${escapeHtml(tok)}</span>`;
    else if (m[4]) out += `<span class="tok-kw">${escapeHtml(tok)}</span>`;
    else if (m[5]) out += `<span class="tok-ty">${escapeHtml(tok)}</span>`;
    else out += escapeHtml(tok);
    last = m.index + tok.length;
  }
  out += escapeHtml(src.slice(last));
  return out;
}

function initSpecimen() {
  const specEl = document.getElementById('spec-source');
  const codeEl = document.getElementById('target-code');
  const fileEl = document.getElementById('target-file');
  const metaEl = document.getElementById('target-meta');
  if (!specEl || !codeEl) return;

  specEl.innerHTML = highlightYaml(SPEC_ADLER32);

  const renderTarget = langKey => {
    const item = TARGET_SNIPPETS[langKey] || TARGET_SNIPPETS.ts;
    fileEl.textContent = item.file;
    metaEl.textContent = item.meta;
    codeEl.innerHTML = highlightCode(item.code, item.lang);
  };

  renderTarget('ts');

  const buttons = document.querySelectorAll('[data-lang]');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      buttons.forEach(b => {
        b.classList.remove('is-active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-selected', 'true');
      renderTarget(btn.dataset.lang);
    });
  });
}

function initFacadeSwitcher() {
  const cliEl = document.getElementById('facade-cli');
  const metaEl = document.getElementById('facade-meta');
  const statsEl = document.getElementById('facade-stats');
  const codeEl = document.getElementById('facade-code');
  const noteEl = document.getElementById('facade-note');
  if (!cliEl || !codeEl) return;

  const render = key => {
    const item = FACADE_SNIPPETS[key] || FACADE_SNIPPETS.default;
    cliEl.textContent = item.cli;
    metaEl.textContent = item.meta;
    statsEl.textContent = item.stats;
    noteEl.textContent = item.note;
    codeEl.innerHTML = highlightCode(item.code, 'ts');
  };

  render('default');

  const buttons = document.querySelectorAll('[data-facade]');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      buttons.forEach(b => {
        b.classList.remove('is-active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-selected', 'true');
      render(btn.dataset.facade);
    });
  });
}

function initCopyButtons() {
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent.trim());
        const prev = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => {
          btn.textContent = prev;
        }, 1200);
      } catch {
        btn.textContent = 'Select manually';
      }
    });
  });
}

initSpecimen();
initFacadeSwitcher();
initCopyButtons();
