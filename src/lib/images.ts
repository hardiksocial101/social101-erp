/** Identifies an image by its first bytes, ignoring whatever the browser claimed. SVG is deliberately not accepted. */
export function sniffImageType(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/gif" | "image/webp" | null {
  const starts = (sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Short video clips, identified the same way. */
export function sniffVideoType(bytes: Uint8Array) {
  const text = (at: number, length: number) => String.fromCharCode(...bytes.slice(at, at + length));
  if (text(4, 4) === "ftyp") {
    const brand = text(8, 4);
    if (brand === "qt  ") return "video/quicktime";
    return ["isom", "iso2", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "MSNV", "dash"].includes(brand) ? "video/mp4" : null;
  }
  return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3 ? "video/webm" : null;
}
