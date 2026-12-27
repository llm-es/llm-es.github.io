/* Static data and interactions for llm-es.github.io */

// Excerpts copied from the spec files.
const EXAMPLES = {
  adler32: {
    file: 'rfc1950_zlib/01_zlib_adler32.yaml',
    standard: 'RFC 1950',
    steps: `- name: ComputeAdler32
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
    (A and B are each < 65521 < 2^16, so the result fits in 32 bits; the empty payload yields 0x00000001.)
  ensures:
    - "(result & 0xFFFF) < 65521 && ((result >> 16) & 0xFFFF) < 65521"`,
    tests: `- test_name: Adler32_Wikipedia_Example
  setup: "Let data = ASCII(\\"Wikipedia\\");"
  invoke: "ComputeAdler32(data)"
  expect: "Returns exactly 0x11E60398"

- test_name: Adler32_Empty
  setup: "Let data = [];"
  invoke: "ComputeAdler32(data)"
  expect: "Returns exactly 0x00000001"

- test_name: Adler32_Modulo_Wraparound
  setup: "Let data = 1024 bytes, every byte 0xFF;"
  invoke: "ComputeAdler32(data)"
  expect: >
    Returns exactly 0x79A6FC2E. (Without any reduction A would reach 1 + 1024 * 255 = 261121; with the per-byte
    modulo 65521, A = 261121 - 3 * 65521 = 64558 = 0xFC2E and B = 0x79A6 = 31142. An implementation that omits the
    reductions, or reduces modulo 65536, produces a different value.)`,
  },
  checksum: {
    file: 'rfc1071_checksum/01_internet_checksum.yaml',
    standard: 'RFC 1071',
    steps: `- name: ComputeInternetChecksum
  inputs:
    data: ByteArray (immutable ref)
  returns: UInt16
  computation: >
    1. Let sum = 0 (32-bit unsigned integer).
    2. Let len = data.length.
    3. Let i = 0.
    4. While i + 1 < len:
         Let word = ((data[i] bitwise-left-shift 8) bitwise-OR data[i + 1]) bitwise-AND 0xFFFF.
         Assign sum = sum + word.
         Assign i = i + 2.
    5. If i < len (odd number of bytes):
         Let last_word = (data[i] bitwise-left-shift 8) bitwise-AND 0xFFFF.
         Assign sum = sum + last_word.
    6. While (sum bitwise-right-shift 16) != 0:
         Assign sum = (sum bitwise-AND 0xFFFF) + (sum bitwise-right-shift 16).
    7. Return (bitwise-NOT sum) bitwise-AND 0xFFFF.
  ensures:
    - "0 <= result <= 65535"`,
    tests: `- test_name: Checksum_RFC1071_Example
  # RFC 1071 Section 3 numerical example:
  # 0001 + f203 + f4f5 + f6f7 = 2ddf0 -> folded = ddf2 -> one's complement = 220d
  setup: "Let data = [0x00, 0x01, 0xF2, 0x03, 0xF4, 0xF5, 0xF6, 0xF7];"
  invoke: "ComputeInternetChecksum(data)"
  expect: "Returns 0x220D"

- test_name: Checksum_Odd_Length_Padding
  # [0x01, 0x02, 0x03] -> padded to [0x01, 0x02, 0x03, 0x00] -> 0x0102 + 0x0300 = 0x0402 -> ~0x0402 & 0xFFFF = 0xFBFD
  setup: "Let data = [0x01, 0x02, 0x03];"
  invoke: "ComputeInternetChecksum(data)"
  expect: "Returns 0xFBFD"

- test_name: Checksum_All_Ones_Carry_Fold
  # 0xFFFF + 0xFFFF = 0x1FFFE -> fold -> 0xFFFF -> ~0xFFFF & 0xFFFF = 0x0000
  setup: "Let data = [0xFF, 0xFF, 0xFF, 0xFF];"
  invoke: "ComputeInternetChecksum(data)"
  expect: "Returns 0x0000"`,
  },
  padding: {
    file: 'sp800_38a_cbc/01_cbc_aes128.yaml',
    standard: 'RFC 5652',
    steps: `- name: PKCS7_Unpad
  inputs:
    data: ByteArray (immutable ref)
  returns: ByteArray
  computation: >
    1. If data.length == 0 or data.length modulo 16 != 0, throw PaddingError::InvalidPadding.
    2. Let k = data[data.length - 1].
    3. If k < 1 or k > 16, throw PaddingError::InvalidPadding.
    4. For i from data.length - k to data.length - 1 (inclusive): if data[i] != k, throw PaddingError::InvalidPadding.
    5. Return data[0 .. data.length - k).
  ensures:
    - "PKCS7_Pad(result) == data"
  errors_thrown:
    - PaddingError::InvalidPadding`,
    tests: `- test_name: PKCS7_Unpad_Valid
  setup: "Let data = [0x48, 0x65, 0x6C, 0x6C, 0x6F] ++ 11 bytes of 0x0B;"
  invoke: "PKCS7_Unpad(data)"
  expect: "Returns ASCII(\\"Hello\\")"

- test_name: PKCS7_Unpad_Pad_Byte_Too_Large
  setup: "Let data = 16 bytes of 0x11;"
  invoke: "PKCS7_Unpad(data)"
  expect: "Throws PaddingError::InvalidPadding (17 > 16)"

- test_name: PKCS7_Unpad_Inconsistent_Bytes
  setup: "Let data = 13 bytes of 0x41 ++ [0x02, 0x03, 0x03];"
  invoke: "PKCS7_Unpad(data)"
  expect: "Throws PaddingError::InvalidPadding (the last 3 bytes are not all 0x03)"`,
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
      const m = /^(\s*-?\s*)([a-zA-Z0-9_]+)(:)(?!:)(.*)$/.exec(line);
      if (m) {
        return `${escapeHtml(m[1])}<span class="tok-kw">${escapeHtml(m[2])}</span>${escapeHtml(m[3])}${escapeHtml(m[4])}`;
      }
      return escapeHtml(line);
    })
    .join('\n');
}

function initExamples() {
  const fileEl = document.getElementById('example-file');
  const standardEl = document.getElementById('example-standard');
  const stepsEl = document.getElementById('example-steps');
  const testsEl = document.getElementById('example-tests');
  const buttons = document.querySelectorAll('[data-example]');

  const render = key => {
    const item = EXAMPLES[key];
    fileEl.textContent = item.file;
    standardEl.textContent = item.standard;
    stepsEl.innerHTML = highlightYaml(item.steps);
    testsEl.innerHTML = highlightYaml(item.tests);
    stepsEl.scrollTop = 0;
    testsEl.scrollTop = 0;
    buttons.forEach(b => {
      const active = b.dataset.example === key;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  };

  buttons.forEach(btn => btn.addEventListener('click', () => render(btn.dataset.example)));
  render('adler32');
}

initExamples();
