export const PMX_MAGIC = "PMX1";
export const PMX_HEADER_SIZE = 48;
export const PMX_NAME_MAX_BYTES = 35;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

function truncateUtf8(bytes, maxBytes) {
  if (bytes.length <= maxBytes) {
    return bytes;
  }
  let end = maxBytes;
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) {
    end -= 1;
  }
  return bytes.subarray(0, end);
}

function parseHexColor(color) {
  if (typeof color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(color)) {
    return [0, 0, 0];
  }
  return [
    parseInt(color.slice(1, 3), 16),
    parseInt(color.slice(3, 5), 16),
    parseInt(color.slice(5, 7), 16),
  ];
}

function byteToHex(value) {
  return value.toString(16).padStart(2, "0");
}

function toBytes(input) {
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  return null;
}

export function isPmx(input) {
  const bytes = toBytes(input);
  if (!bytes || bytes.byteLength < PMX_HEADER_SIZE) {
    return false;
  }
  return (
    bytes[0] === 0x50 && // 'P'
    bytes[1] === 0x4d && // 'M'
    bytes[2] === 0x58 && // 'X'
    bytes[3] === 0x31 // '1'
  );
}

export function sanitizePmxFilename(name, fallbackId = 1) {
  let clean = String(name ?? "").trim();
  clean = clean.replace(/\.pmx$/i, "");
  clean = clean.replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_");
  clean = clean.replace(/[\s_]+/g, "_").replace(/^[._]+|[._]+$/g, "");
  if (!clean) {
    clean = `preset-${fallbackId}`;
  }
  return `${clean}.pmx`;
}

export function encodePmx(preset, cols = 16, rows = 16) {
  const id = Number(preset.id);
  const timing = Number(preset.timing);
  const frames = preset.data;
  const frameAmount = Array.isArray(frames) ? frames.length : 0;
  const pixelCount = cols * rows;

  if (!Number.isInteger(id) || id < 1 || id > 0xffff) {
    throw new Error(`Invalid PMX id: ${preset.id}`);
  }
  if (!Number.isInteger(timing) || timing < 10 || timing > 0xffff) {
    throw new Error(`Invalid PMX timing: ${preset.timing}`);
  }
  if (frameAmount < 1 || frameAmount > 255) {
    throw new Error(`Invalid PMX frame count: ${frameAmount}`);
  }
  if (cols < 1 || cols > 255 || rows < 1 || rows > 255) {
    throw new Error(`Invalid PMX dimensions: ${cols}x${rows}`);
  }

  const totalSize = PMX_HEADER_SIZE + frameAmount * pixelCount * 3;
  const bytes = new Uint8Array(totalSize);
  const view = new DataView(bytes.buffer);

  for (let i = 0; i < 4; i++) {
    bytes[i] = PMX_MAGIC.charCodeAt(i);
  }
  view.setUint16(4, id, true);
  view.setUint16(6, timing, true);
  bytes[8] = frameAmount;
  bytes[9] = cols;
  bytes[10] = rows;
  bytes[11] = 0;

  const nameBytes = truncateUtf8(textEncoder.encode(String(preset.name ?? "")), PMX_NAME_MAX_BYTES);
  bytes.set(nameBytes, 12);

  let offset = PMX_HEADER_SIZE;
  for (let f = 0; f < frameAmount; f++) {
    const frame = frames[f];
    if (!Array.isArray(frame) || frame.length !== pixelCount) {
      throw new Error(`Frame ${f} must have ${pixelCount} pixels`);
    }
    for (let p = 0; p < pixelCount; p++) {
      const [r, g, b] = parseHexColor(frame[p]);
      bytes[offset++] = r;
      bytes[offset++] = g;
      bytes[offset++] = b;
    }
  }

  return bytes;
}

export function decodePmx(input, { allowPartial = false } = {}) {
  const bytes = toBytes(input);
  if (!bytes) {
    throw new Error("Expected ArrayBuffer or TypedArray");
  }

  if (bytes.byteLength < PMX_HEADER_SIZE) {
    throw new Error(`PMX file too short: ${bytes.byteLength} bytes`);
  }

  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== PMX_MAGIC) {
    throw new Error(`Invalid PMX magic: ${magic}`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const id = view.getUint16(4, true);
  const timing = view.getUint16(6, true);
  const frameAmount = bytes[8];
  const cols = bytes[9];
  const rows = bytes[10];
  const pixelCount = cols * rows;

  if (id < 1) {
    throw new Error(`Invalid PMX id: ${id}`);
  }
  if (frameAmount < 1) {
    throw new Error(`Invalid PMX frame count: ${frameAmount}`);
  }
  if (cols < 1 || rows < 1) {
    throw new Error(`Invalid PMX dimensions: ${cols}x${rows}`);
  }

  const frameBytes = pixelCount * 3;
  const payloadBytes = bytes.byteLength - PMX_HEADER_SIZE;
  const expectedSize = PMX_HEADER_SIZE + frameAmount * frameBytes;
  let decodedFrameCount = frameAmount;

  if (allowPartial) {
    if (
      bytes.byteLength < PMX_HEADER_SIZE + frameBytes ||
      bytes.byteLength > expectedSize ||
      payloadBytes % frameBytes !== 0
    ) {
      throw new Error(
        `Invalid partial PMX length: got ${bytes.byteLength} bytes for max ${expectedSize}`,
      );
    }
    decodedFrameCount = Math.min(frameAmount, payloadBytes / frameBytes);
  } else if (bytes.byteLength !== expectedSize) {
    throw new Error(`Invalid PMX length: expected ${expectedSize} bytes, got ${bytes.byteLength}`);
  }

  let nameEnd = 12;
  while (nameEnd < PMX_HEADER_SIZE && bytes[nameEnd] !== 0) {
    nameEnd += 1;
  }
  const name = textDecoder.decode(bytes.subarray(12, nameEnd));

  const data = [];
  let offset = PMX_HEADER_SIZE;
  for (let f = 0; f < decodedFrameCount; f++) {
    const frame = new Array(pixelCount);
    for (let p = 0; p < pixelCount; p++) {
      const r = bytes[offset++];
      const g = bytes[offset++];
      const b = bytes[offset++];
      frame[p] = `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
    }
    data.push(frame);
  }

  return {
    id,
    name,
    timing,
    frame_amount: frameAmount,
    cols,
    rows,
    data,
  };
}
