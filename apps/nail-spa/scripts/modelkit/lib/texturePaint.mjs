// Paint flat colour into UV triangles of a JPEG texture (used to erase scan artefacts).
import sharp from 'sharp';

export async function paintUvTriangles(jpgBuffer, triangles, rgb, { dilatePx = 2, quality = 88 } = {}) {
  const { data, info } = await sharp(jpgBuffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const put = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 3;
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
  };
  for (const tri of triangles) {
    const pts = tri.map(([u, v]) => [u * width, v * height]);
    const minX = Math.floor(Math.min(...pts.map((p) => p[0]))) - dilatePx;
    const maxX = Math.ceil(Math.max(...pts.map((p) => p[0]))) + dilatePx;
    const minY = Math.floor(Math.min(...pts.map((p) => p[1]))) - dilatePx;
    const maxY = Math.ceil(Math.max(...pts.map((p) => p[1]))) + dilatePx;
    const [a, b, c] = pts;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area;
        const w2 = 1 - w0 - w1;
        const tol = dilatePx / Math.max(1, Math.sqrt(Math.abs(area)));
        if (w0 >= -tol && w1 >= -tol && w2 >= -tol) put(x, y);
      }
    }
  }
  return sharp(data, { raw: { width, height, channels: 3 } }).jpeg({ quality }).toBuffer();
}
