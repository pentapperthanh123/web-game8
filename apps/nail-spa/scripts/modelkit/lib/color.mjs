// sRGB hex -> linear RGBA for glTF baseColorFactor.
export function linear(hex, alpha = 1) {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = (v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255), alpha];
}
