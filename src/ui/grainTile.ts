// One 256px noise tile, drawn once on a canvas and reused everywhere as a
// repeated background. No live SVG or CSS filters (they kill the frame rate).

let tileUrl: string | null = null;

/** Draws the tile once (seeded, so it looks the same on every run). */
export function grainTile(size = 256): string {
  if (tileUrl) return tileUrl;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(size, size);
  let seed = 0x5eed;
  const rand = () => {
    // mulberry32
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    // Each speck is either graphite or paper-white, so the grain adds
    // texture without shifting the overall tone of what it covers.
    const dark = rand() < 0.5;
    const v = dark ? 0x2b : 0xff;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.round(rand() * 255);
  }
  ctx.putImageData(img, 0, 0);
  tileUrl = canvas.toDataURL("image/png");
  return tileUrl;
}

/** Puts the tile in the --grain-url custom property. Call once at start-up. */
export function installGrain(): void {
  const url = grainTile();
  if (url) document.documentElement.style.setProperty("--grain-url", `url(${url})`);
}
