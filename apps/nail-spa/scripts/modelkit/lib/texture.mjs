// CPU texture lookup for build-time decisions (cap colours, eyelid skin tone).
import sharp from 'sharp';

export async function textureSampler(jpgBuffer) {
  const { data, info } = await sharp(jpgBuffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (u, v) => {
    // glTF UV origin is top-left.
    const x = Math.min(info.width - 1, Math.max(0, Math.floor((((u % 1) + 1) % 1) * info.width)));
    const y = Math.min(info.height - 1, Math.max(0, Math.floor((((v % 1) + 1) % 1) * info.height)));
    const i = (y * info.width + x) * 3;
    return [data[i], data[i + 1], data[i + 2]];
  };
  return {
    rgb: at,
    luminance: (u, v) => {
      const [r, g, b] = at(u, v);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    },
    info,
  };
}
