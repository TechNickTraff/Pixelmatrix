import {
  isGif,
  decodeGif,
  rgbaToMatrixFrame,
  estimateGifTiming,
  sampleFrames,
} from "./GifDecoder.mjs";

const DEFAULT_MAX_DECODE_DIM = 512;

export function decodeStaticBlobToRgba(blob, maxDim = DEFAULT_MAX_DECODE_DIM) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width <= 0 || height <= 0) {
          throw new Error("Invalid image dimensions");
        }
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const offCanvas = document.createElement("canvas");
        offCanvas.width = width;
        offCanvas.height = height;
        const offCtx = offCanvas.getContext("2d");
        offCtx.drawImage(img, 0, 0, width, height);
        const rgba = offCtx.getImageData(0, 0, width, height).data;
        resolve({ rgba, width, height });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to decode image"));
    };
    img.src = url;
  });
}

export async function decodeImageBytesToFrames(bytes, contentType = "image/png") {
  if (isGif(bytes)) {
    const decoded = decodeGif(bytes);
    return {
      frames: decoded.frames.map((frame) => ({
        rgba: frame.rgba,
        width: frame.width,
        height: frame.height,
        delayMs: frame.delayMs,
      })),
      hasGifTiming: true,
    };
  }
  const blob = new Blob([bytes], { type: contentType || "image/png" });
  const imgFrame = await decodeStaticBlobToRgba(blob);
  return {
    frames: [{ ...imgFrame, delayMs: 0 }],
    hasGifTiming: false,
  };
}

export function convertRgbaFramesToMatrix(
  decodedFrames,
  {
    cols = 16,
    rows = 16,
    fit = "contain",
    sampling = "auto",
    crop = null,
    maxFrames = 255,
    hasGifTiming = false,
    fallbackTiming = 100,
  } = {},
) {
  if (!Array.isArray(decodedFrames) || decodedFrames.length === 0) {
    return { frames: [], timing: fallbackTiming, originalCount: 0 };
  }
  const first = decodedFrames[0];
  const rawFrames = decodedFrames.map((frame) =>
    rgbaToMatrixFrame(frame.rgba, frame.width, frame.height, cols, rows, {
      fit,
      sampling,
      crop:
        crop && frame.width === first.width && frame.height === first.height
          ? crop
          : null,
    }),
  );
  const sampled = sampleFrames(rawFrames, maxFrames);
  const baseTiming = hasGifTiming ? estimateGifTiming(decodedFrames) : fallbackTiming;
  const timing = Math.min(20000, Math.max(10, Math.round(baseTiming * sampled.scale)));
  return {
    frames: sampled.frames,
    timing,
    originalCount: rawFrames.length,
  };
}
