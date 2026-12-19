const INTERLACE_OFFSETS = [0, 4, 2, 1];
const INTERLACE_STEPS = [8, 8, 4, 2];

function toBytes(input) {
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new Error("Expected ArrayBuffer or TypedArray");
}

function byteToHex(value) {
  return value.toString(16).padStart(2, "0");
}

export function isGif(input) {
  const bytes = toBytes(input);
  if (bytes.length < 6) {
    return false;
  }
  const header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5]);
  return header === "GIF87a" || header === "GIF89a";
}

function readSubBlocks(bytes, offset) {
  const chunks = [];
  let total = 0;
  let pos = offset;

  while (pos < bytes.length) {
    const size = bytes[pos++];
    if (size === 0) {
      break;
    }
    if (pos + size > bytes.length) {
      throw new Error("Truncated GIF sub-block");
    }
    chunks.push(bytes.subarray(pos, pos + size));
    total += size;
    pos += size;
  }

  const out = new Uint8Array(total);
  let write = 0;
  for (const chunk of chunks) {
    out.set(chunk, write);
    write += chunk.length;
  }

  return { data: out, nextOffset: pos };
}

function skipSubBlocks(bytes, offset) {
  let pos = offset;
  while (pos < bytes.length) {
    const size = bytes[pos++];
    if (size === 0) {
      break;
    }
    pos += size;
  }
  return pos;
}

function lzwDecode(data, minCodeSize, pixelCount) {
  if (minCodeSize < 1 || minCodeSize > 11) {
    throw new Error(`Invalid GIF LZW code size: ${minCodeSize}`);
  }

  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const output = new Uint8Array(pixelCount);

  let codeSize = minCodeSize + 1;
  let codeMask = (1 << codeSize) - 1;
  let nextCode = eoiCode + 1;

  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4096);

  for (let i = 0; i < clearCode; i++) {
    suffix[i] = i;
  }

  let bitBuf = 0;
  let bitCount = 0;
  let bytePos = 0;
  let outPos = 0;
  let prevCode = -1;
  let firstChar = 0;

  while (outPos < pixelCount) {
    while (bitCount < codeSize) {
      if (bytePos >= data.length) {
        return output;
      }
      bitBuf |= data[bytePos++] << bitCount;
      bitCount += 8;
    }

    const code = bitBuf & codeMask;
    bitBuf >>= codeSize;
    bitCount -= codeSize;

    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
      nextCode = eoiCode + 1;
      prevCode = -1;
      continue;
    }

    if (code === eoiCode) {
      break;
    }

    if (prevCode === -1) {
      if (code >= clearCode) {
        throw new Error(`Invalid initial GIF LZW code: ${code}`);
      }
      output[outPos++] = suffix[code];
      prevCode = code;
      firstChar = suffix[code];
      continue;
    }

    let inCode = code;
    let stackTop = 0;

    if (code === nextCode) {
      stack[stackTop++] = firstChar;
      inCode = prevCode;
    } else if (code > nextCode) {
      throw new Error(`Invalid GIF LZW code: ${code}`);
    }

    while (inCode >= clearCode) {
      if (stackTop >= 4096) {
        throw new Error("GIF LZW stack overflow");
      }
      stack[stackTop++] = suffix[inCode];
      inCode = prefix[inCode];
    }

    firstChar = suffix[inCode];
    stack[stackTop++] = firstChar;

    while (stackTop > 0 && outPos < pixelCount) {
      output[outPos++] = stack[--stackTop];
    }

    if (nextCode < 4096) {
      prefix[nextCode] = prevCode;
      suffix[nextCode] = firstChar;
      nextCode++;
      if (nextCode > codeMask && codeSize < 12) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }

    prevCode = code;
  }

  return output;
}

export function decodeGif(input) {
  const bytes = toBytes(input);
  if (!isGif(bytes)) {
    throw new Error("Not a valid GIF file");
  }
  if (bytes.length < 13) {
    throw new Error("GIF header too short");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const screenWidth = view.getUint16(6, true);
  const screenHeight = view.getUint16(8, true);
  const packed = bytes[10];
  const hasGct = (packed & 0x80) !== 0;
  const gctSize = hasGct ? 1 << ((packed & 0x07) + 1) : 0;

  let pos = 13;
  let globalColorTable = null;
  if (hasGct) {
    const gctBytes = gctSize * 3;
    if (pos + gctBytes > bytes.length) {
      throw new Error("Truncated GIF global color table");
    }
    globalColorTable = bytes.subarray(pos, pos + gctBytes);
    pos += gctBytes;
  }

  const screen = new Uint8ClampedArray(screenWidth * screenHeight * 4);
  const frames = [];

  let disposal = 0;
  let hasTransparency = false;
  let transparentIndex = 0;
  let delayMs = 100;

  while (pos < bytes.length) {
    const introducer = bytes[pos++];

    if (introducer === 0x3b) {
      break; // Trailer
    }

    if (introducer === 0x21) {
      if (pos >= bytes.length) {
        break;
      }
      const label = bytes[pos++];
      if (label === 0xf9) {
        const blockSize = bytes[pos++];
        if (blockSize >= 4 && pos + blockSize <= bytes.length) {
          const gcePacked = bytes[pos];
          disposal = (gcePacked >> 2) & 0x07;
          hasTransparency = (gcePacked & 0x01) !== 0;
          const delayCs = view.getUint16(pos + 1, true);
          delayMs = delayCs > 0 ? delayCs * 10 : 100;
          transparentIndex = bytes[pos + 3];
        }
        pos += blockSize;
        if (pos < bytes.length && bytes[pos] === 0) {
          pos++;
        } else {
          pos = skipSubBlocks(bytes, pos);
        }
      } else {
        pos = skipSubBlocks(bytes, pos);
      }
      continue;
    }

    if (introducer === 0x2c) {
      if (pos + 9 > bytes.length) {
        throw new Error("Truncated GIF image descriptor");
      }

      const left = view.getUint16(pos, true);
      const top = view.getUint16(pos + 2, true);
      const frameWidth = view.getUint16(pos + 4, true);
      const frameHeight = view.getUint16(pos + 6, true);
      const imgPacked = bytes[pos + 8];
      pos += 9;

      const hasLct = (imgPacked & 0x80) !== 0;
      const interlaced = (imgPacked & 0x40) !== 0;
      const lctSize = hasLct ? 1 << ((imgPacked & 0x07) + 1) : 0;

      let colorTable = globalColorTable;
      if (hasLct) {
        const lctBytes = lctSize * 3;
        if (pos + lctBytes > bytes.length) {
          throw new Error("Truncated GIF local color table");
        }
        colorTable = bytes.subarray(pos, pos + lctBytes);
        pos += lctBytes;
      }

      if (!colorTable) {
        throw new Error("GIF frame missing color table");
      }
      if (pos >= bytes.length) {
        throw new Error("Truncated GIF image data");
      }

      const minCodeSize = bytes[pos++];
      const sub = readSubBlocks(bytes, pos);
      pos = sub.nextOffset;

      const pixels = lzwDecode(sub.data, minCodeSize, frameWidth * frameHeight);
      const previousScreen = disposal === 3 ? screen.slice() : null;

      let srcRow = 0;
      const writeRow = (rowIdx) => {
        const dstY = top + rowIdx;
        if (dstY < 0 || dstY >= screenHeight) {
          srcRow++;
          return;
        }
        for (let sx = 0; sx < frameWidth; sx++) {
          const dstX = left + sx;
          const colorIdx = pixels[srcRow * frameWidth + sx];
          if (dstX < 0 || dstX >= screenWidth) {
            continue;
          }
          if (hasTransparency && colorIdx === transparentIndex) {
            continue;
          }
          const tableOffset = colorIdx * 3;
          if (tableOffset + 2 >= colorTable.length) {
            continue;
          }
          const dstOffset = (dstY * screenWidth + dstX) * 4;
          screen[dstOffset] = colorTable[tableOffset];
          screen[dstOffset + 1] = colorTable[tableOffset + 1];
          screen[dstOffset + 2] = colorTable[tableOffset + 2];
          screen[dstOffset + 3] = 255;
        }
        srcRow++;
      };

      if (interlaced) {
        for (let pass = 0; pass < 4; pass++) {
          for (let y = INTERLACE_OFFSETS[pass]; y < frameHeight; y += INTERLACE_STEPS[pass]) {
            writeRow(y);
          }
        }
      } else {
        for (let y = 0; y < frameHeight; y++) {
          writeRow(y);
        }
      }

      frames.push({
        rgba: screen.slice(),
        width: screenWidth,
        height: screenHeight,
        delayMs,
      });

      if (disposal === 2) {
        for (let sy = 0; sy < frameHeight; sy++) {
          const dstY = top + sy;
          if (dstY < 0 || dstY >= screenHeight) {
            continue;
          }
          for (let sx = 0; sx < frameWidth; sx++) {
            const dstX = left + sx;
            if (dstX < 0 || dstX >= screenWidth) {
              continue;
            }
            const dstOffset = (dstY * screenWidth + dstX) * 4;
            screen[dstOffset] = 0;
            screen[dstOffset + 1] = 0;
            screen[dstOffset + 2] = 0;
            screen[dstOffset + 3] = 0;
          }
        }
      } else if (disposal === 3 && previousScreen) {
        screen.set(previousScreen);
      }

      disposal = 0;
      hasTransparency = false;
      transparentIndex = 0;
      delayMs = 100;
      continue;
    }

    if (introducer === 0x00) {
      continue;
    }

    throw new Error(`Unexpected GIF block introducer: 0x${introducer.toString(16)}`);
  }

  if (frames.length === 0) {
    throw new Error("GIF contains no image frames");
  }

  return {
    width: screenWidth,
    height: screenHeight,
    frames,
  };
}

export function estimateGifTiming(frames) {
  if (!Array.isArray(frames) || frames.length === 0) {
    return 100;
  }
  let sum = 0;
  let count = 0;
  for (const frame of frames) {
    const delay = Number(frame && frame.delayMs);
    if (Number.isFinite(delay) && delay > 0) {
      sum += delay;
      count++;
    }
  }
  const avg = count > 0 ? Math.round(sum / count) : 100;
  return Math.min(20000, Math.max(10, avg));
}

export function sampleFrames(frames, maxFrames = 255) {
  if (!Array.isArray(frames) || frames.length === 0) {
    return { frames: [], scale: 1 };
  }
  const limit = Math.min(255, Math.max(1, Math.floor(Number(maxFrames) || 255)));
  if (frames.length <= limit) {
    return { frames: frames.slice(), scale: 1 };
  }
  const sampled = [];
  for (let i = 0; i < limit; i++) {
    const idx = Math.floor((i * frames.length) / limit);
    sampled.push(frames[idx]);
  }
  return { frames: sampled, scale: frames.length / limit };
}

export function rgbaToMatrixFrame(rgba, srcWidth, srcHeight, cols = 16, rows = 16, options = {}) {
  const frame = new Array(cols * rows).fill("#000000");
  if (srcWidth <= 0 || srcHeight <= 0) {
    return frame;
  }

  const fit = options && options.fit === "cover" ? "cover" : "contain";
  const sampling = options && options.sampling ? options.sampling : "auto";
  let cropX = 0;
  let cropY = 0;
  let cropW = srcWidth;
  let cropH = srcHeight;
  if (
    options &&
    options.crop &&
    Number(options.crop.width) > 0 &&
    Number(options.crop.height) > 0
  ) {
    cropX = Math.max(0, Math.min(srcWidth - 1, Math.floor(Number(options.crop.x) || 0)));
    cropY = Math.max(0, Math.min(srcHeight - 1, Math.floor(Number(options.crop.y) || 0)));
    cropW = Math.max(1, Math.min(srcWidth - cropX, Math.round(Number(options.crop.width))));
    cropH = Math.max(1, Math.min(srcHeight - cropY, Math.round(Number(options.crop.height))));
  }

  const scale =
    fit === "cover"
      ? Math.max(cols / cropW, rows / cropH)
      : Math.min(cols / cropW, rows / cropH);
  const drawWidth = cropW * scale;
  const drawHeight = cropH * scale;
  const offsetX = (cols - drawWidth) / 2;
  const offsetY = (rows - drawHeight) / 2;
  const useNearest =
    sampling === "nearest" || (sampling !== "smooth" && cropW <= cols && cropH <= rows);

  if (useNearest) {
    // Nearest-neighbor keeps small pixel art (e.g. 8x8 LaMetric icons) razor sharp.
    for (let y = 0; y < rows; y++) {
      const sy = Math.floor((y + 0.5 - offsetY) / scale);
      if (sy < 0 || sy >= cropH) {
        continue;
      }
      for (let x = 0; x < cols; x++) {
        const sx = Math.floor((x + 0.5 - offsetX) / scale);
        if (sx < 0 || sx >= cropW) {
          continue;
        }
        const idx = ((cropY + sy) * srcWidth + (cropX + sx)) * 4;
        const alpha = rgba[idx + 3] / 255;
        const r = Math.round(rgba[idx] * alpha);
        const g = Math.round(rgba[idx + 1] * alpha);
        const b = Math.round(rgba[idx + 2] * alpha);
        frame[y * cols + x] = `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
      }
    }
    return frame;
  }

  // Box-average downsampling for smooth scaling.
  for (let y = 0; y < rows; y++) {
    const sy0 = Math.max(0, Math.floor((y - offsetY) / scale));
    const sy1 = Math.min(cropH, Math.ceil((y + 1 - offsetY) / scale));
    if (sy0 >= sy1) {
      continue;
    }
    for (let x = 0; x < cols; x++) {
      const sx0 = Math.max(0, Math.floor((x - offsetX) / scale));
      const sx1 = Math.min(cropW, Math.ceil((x + 1 - offsetX) / scale));
      if (sx0 >= sx1) {
        continue;
      }
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const idx = ((cropY + sy) * srcWidth + (cropX + sx)) * 4;
          const alpha = rgba[idx + 3] / 255;
          rSum += rgba[idx] * alpha;
          gSum += rgba[idx + 1] * alpha;
          bSum += rgba[idx + 2] * alpha;
          count++;
        }
      }
      if (count > 0) {
        const r = Math.round(rSum / count);
        const g = Math.round(gSum / count);
        const b = Math.round(bSum / count);
        frame[y * cols + x] = `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
      }
    }
  }

  return frame;
}
