import sharp from "sharp";
import heicConvert from "heic-convert";

const MAX_EDGE = 2048;

function isHeicLikeBuffer(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (buf.toString("ascii", 4, 8) !== "ftyp") return false;
  const brand = buf.toString("ascii", 8, 12);
  // ISO BMFF brands used by Apple HEIC / HEIF
  return /^(heic|heix|hevc|hevx|heim|heis|hevm|hevs|mif1|msf1)$/i.test(brand);
}

async function heicToJpegBuffer(input: Buffer): Promise<Buffer> {
  const out = await heicConvert({
    buffer: input,
    format: "JPEG",
    quality: 0.9,
  });
  return Buffer.from(out);
}

async function sharpToAnthropicJpeg(input: Uint8Array): Promise<Buffer> {
  return sharp(input, { failOn: "none" })
    .rotate()
    .resize({
      width: MAX_EDGE,
      height: MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
}

/**
 * Anthropic vision accepts JPEG, PNG, GIF, WebP. iMessage often sends HEIC; Sharp’s
 * libvips may not include HEIF. We decode HEIC via heic-convert (libheif-js WASM),
 * then resize/re-encode with Sharp.
 */
export async function normalizeImageForVision(
  base64: string,
  mediaTypeHint?: string | null,
): Promise<{ base64: string; mediaType: "image/jpeg" }> {
  const input = Buffer.from(base64, "base64");
  if (input.length === 0) {
    throw new Error("Empty image data");
  }

  const hint = (mediaTypeHint ?? "").toLowerCase();
  const hintHeic = hint.includes("heic") || hint.includes("heif");

  let pipelineInput: Uint8Array = input;

  if (isHeicLikeBuffer(input) || hintHeic) {
    try {
      pipelineInput = await heicToJpegBuffer(input);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`HEIC/HEIF decode failed: ${msg}`);
    }
  }

  try {
    const out = await sharpToAnthropicJpeg(pipelineInput);
    return { base64: out.toString("base64"), mediaType: "image/jpeg" };
  } catch (first) {
    const msg = first instanceof Error ? first.message : String(first);
    const looksLikeHeifInSharp =
      /heif|heic|HEIC|plugin|compression format/i.test(msg) &&
      pipelineInput === input;

    if (looksLikeHeifInSharp) {
      try {
        pipelineInput = await heicToJpegBuffer(input);
        const out = await sharpToAnthropicJpeg(pipelineInput);
        return { base64: out.toString("base64"), mediaType: "image/jpeg" };
      } catch (e) {
        const msg2 = e instanceof Error ? e.message : String(e);
        throw new Error(`Image decode failed (HEIC fallback): ${msg2}`);
      }
    }

    throw first instanceof Error ? first : new Error(msg);
  }
}
