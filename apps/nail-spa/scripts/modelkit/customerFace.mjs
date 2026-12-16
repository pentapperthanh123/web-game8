// Eye overlays as morph targets (face_relax "︶ ︶" + blush, face_smile = smiling lower lids + blush,
// face_happy "^ ^") + head / eye anchors.
// The scan's eyes are painted in the texture, so expressions are skin-coloured lids conformed to the
// face; at weight 0 every vertex collapses to a point hidden inside the head.
import * as THREE from 'three';
import { buildRaycastBody, castOnto } from './lib/garment.mjs';

const EYES = [
  { cx: -0.062, cy: 0.835 },
  { cx: 0.062, cy: 0.835 },
];
const LID = { A: 0.043, B: 0.034, RINGS: 4, SEGMENTS: 22, OFFSET: 0.0028, HIDE_DEPTH: 0.03 };
const LASH = { SEGMENTS: 14, HALF_THICKNESS: 0.0024, OFFSET: 0.0036, SPAN: 0.95 };
const LASH_COLOR = [0.07, 0.035, 0.03];
/** Rosy cheek ovals shown by face_relax / face_smile (mixed into the sampled skin tone). */
const BLUSH = { color: [0.95, 0.42, 0.45], mix: 0.45, A: 0.022, B: 0.011, CX: 0.078, CY: 0.786, RINGS: 2, SEGMENTS: 14, OFFSET: 0.0032 };
const BLUSH_TARGETS = new Set(['face_relax', 'face_smile']);
/** face_smile: the lower lid rises to this arc (fraction of LID.B), a gentle "smiling eyes" curve. */
const SMILE_ARC = (t) => -0.3 + 0.38 * (1 - t * t);
const FACE_PROBE = { x: 0, y: 0.81 };

/** Lash centre-line height for a normalised x in [-1, 1]. */
const LASH_CURVES = {
  face_relax: (t) => -0.12 - 0.32 * (1 - t * t),
  face_happy: (t) => -0.3 + 0.55 * (1 - Math.abs(t) ** 1.4),
};

export function buildEyelids(mesh, skel, texture) {
  const head = skel.byName.get('Head');
  const headBody = buildRaycastBody(mesh, (v) => mesh.label[v] === head.index);
  const cast = (x, y) => castOnto(headBody, mesh, [x, y, 1], [0, 0, -1]);
  const uvOfHit = (hit) => {
    const [a, b, c] = hit.verts;
    const u = mesh.uv[a * 2] * hit.bary[0] + mesh.uv[b * 2] * hit.bary[1] + mesh.uv[c * 2] * hit.bary[2];
    const v = mesh.uv[a * 2 + 1] * hit.bary[0] + mesh.uv[b * 2 + 1] * hit.bary[1] + mesh.uv[c * 2 + 1] * hit.bary[2];
    return [u, v];
  };
  // Skin tone: average of cheek texels just below each eye (sRGB -> linear for COLOR_0).
  const skinSamples = EYES.flatMap((e) => [-1, 0, 1].map((k) => cast(e.cx + k * 0.01, e.cy - LID.B * 1.45))).filter(Boolean);
  const avg = skinSamples.map((h) => texture.rgb(...uvOfHit(h))).reduce((a, c) => a.map((x, i) => x + c[i] / skinSamples.length), [0, 0, 0]);
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const skin = avg.map(toLinear);
  const blush = skin.map((c, i) => c * (1 - BLUSH.mix) + BLUSH.color[i] * BLUSH.mix);

  const pos = [];
  const nor = [];
  const color = [];
  const idx = [];
  const targets = { face_relax: [], face_smile: [], face_happy: [] };
  const pushVertex = (base, normal, rgb, perTarget) => {
    pos.push(...base);
    nor.push(...normal);
    color.push(...rgb);
    for (const name of Object.keys(targets)) targets[name].push(...perTarget[name].map((v, k) => v - base[k]));
    return pos.length / 3 - 1;
  };
  for (const eye of EYES) {
    const centerHit = cast(eye.cx, eye.cy);
    const hidden = centerHit.point.clone().addScaledVector(centerHit.normal, -LID.HIDE_DEPTH).toArray();
    const surface = (x, y, offset) => {
      const h = cast(x, y) ?? centerHit;
      return { p: h.point.clone().addScaledVector(h.normal, offset).toArray(), n: h.normal.toArray() };
    };
    // Lid patch: centre + rings of an ellipse.
    const c0 = surface(eye.cx, eye.cy, LID.OFFSET);
    // Smile: lid points above the arc are pulled down onto it (lower lid only).
    const smilePoint = (x, y) => {
      const t = Math.max(-1, Math.min(1, (x - eye.cx) / LID.A));
      const arcY = eye.cy + SMILE_ARC(t) * LID.B;
      return y > arcY ? surface(x, arcY, LID.OFFSET).p : surface(x, y, LID.OFFSET).p;
    };
    const centerIndex = pushVertex(hidden, c0.n, skin, { face_relax: c0.p, face_smile: smilePoint(eye.cx, eye.cy), face_happy: c0.p });
    const ring = [];
    for (let r = 1; r <= LID.RINGS; r++) {
      const row = [];
      for (let s = 0; s < LID.SEGMENTS; s++) {
        const a = (s / LID.SEGMENTS) * Math.PI * 2;
        const k = r / LID.RINGS;
        const x = eye.cx + Math.cos(a) * LID.A * k;
        const y = eye.cy + Math.sin(a) * LID.B * k;
        const sp = surface(x, y, LID.OFFSET);
        row.push(pushVertex(hidden, sp.n, skin, { face_relax: sp.p, face_smile: smilePoint(x, y), face_happy: sp.p }));
      }
      ring.push(row);
    }
    for (let s = 0; s < LID.SEGMENTS; s++) {
      const n1 = (s + 1) % LID.SEGMENTS;
      idx.push(centerIndex, ring[0][s], ring[0][n1]);
      for (let r = 0; r < LID.RINGS - 1; r++) {
        idx.push(ring[r][s], ring[r + 1][s], ring[r][n1], ring[r][n1], ring[r + 1][s], ring[r + 1][n1]);
      }
    }
    // Lash strip: two rows following the expression curve.
    const rows = [[], []];
    for (let i = 0; i <= LASH.SEGMENTS; i++) {
      const t = -LASH.SPAN + (2 * LASH.SPAN * i) / LASH.SEGMENTS;
      const x = eye.cx + t * LID.A;
      // The smile shows no lash line: those vertices stay collapsed inside the head
      const perTarget = [{ face_smile: hidden }, { face_smile: hidden }];
      let normal = c0.n;
      for (const [name, curve] of Object.entries(LASH_CURVES)) {
        const y = eye.cy + curve(t) * LID.B;
        [-1, 1].forEach((side, row) => {
          const sp = surface(x, y + side * LASH.HALF_THICKNESS, LASH.OFFSET);
          perTarget[row][name] = sp.p;
          normal = sp.n;
        });
      }
      rows[0].push(pushVertex(hidden, normal, LASH_COLOR, perTarget[0]));
      rows[1].push(pushVertex(hidden, normal, LASH_COLOR, perTarget[1]));
    }
    for (let i = 0; i < LASH.SEGMENTS; i++) idx.push(rows[0][i], rows[1][i], rows[0][i + 1], rows[0][i + 1], rows[1][i], rows[1][i + 1]);
  }
  // Blush ovals: visible only in the blush targets, collapsed otherwise.
  for (const side of [-1, 1]) {
    const cx = side * BLUSH.CX;
    const centerHit = cast(cx, BLUSH.CY);
    if (!centerHit) continue;
    const hidden = centerHit.point.clone().addScaledVector(centerHit.normal, -LID.HIDE_DEPTH).toArray();
    const onCheek = (x, y) => {
      const h = cast(x, y) ?? centerHit;
      return { p: h.point.clone().addScaledVector(h.normal, BLUSH.OFFSET).toArray(), n: h.normal.toArray() };
    };
    const perTargetAt = (point) => Object.fromEntries(Object.keys(targets).map((name) => [name, BLUSH_TARGETS.has(name) ? point : hidden]));
    const c = onCheek(cx, BLUSH.CY);
    const centerIndex = pushVertex(hidden, c.n, blush, perTargetAt(c.p));
    const ringRows = [];
    for (let r = 1; r <= BLUSH.RINGS; r++) {
      const row = [];
      for (let k = 0; k < BLUSH.SEGMENTS; k++) {
        const a = (k / BLUSH.SEGMENTS) * Math.PI * 2;
        const q = r / BLUSH.RINGS;
        const sp = onCheek(cx + Math.cos(a) * BLUSH.A * q, BLUSH.CY + Math.sin(a) * BLUSH.B * q);
        row.push(pushVertex(hidden, sp.n, blush, perTargetAt(sp.p)));
      }
      ringRows.push(row);
    }
    for (let k = 0; k < BLUSH.SEGMENTS; k++) {
      const k1 = (k + 1) % BLUSH.SEGMENTS;
      idx.push(centerIndex, ringRows[0][k], ringRows[0][k1]);
      for (let r = 0; r < BLUSH.RINGS - 1; r++) idx.push(ringRows[r][k], ringRows[r + 1][k], ringRows[r][k1], ringRows[r][k1], ringRows[r + 1][k], ringRows[r + 1][k1]);
    }
  }
  // Wind every triangle to face +Z (towards the viewer); the lid sits on the front of the face.
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    const pa = targets.face_relax.slice(a * 3, a * 3 + 3).map((d, k) => d + pos[a * 3 + k]);
    const pb = targets.face_relax.slice(b * 3, b * 3 + 3).map((d, k) => d + pos[b * 3 + k]);
    const pc = targets.face_relax.slice(c * 3, c * 3 + 3).map((d, k) => d + pos[c * 3 + k]);
    const nz = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]);
    if (nz < 0) [idx[t + 1], idx[t + 2]] = [c, b];
  }
  const n = pos.length / 3;
  const joints = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    joints[v * 4] = head.index;
    weights[v * 4] = 1;
  }
  const lidMesh = {
    pos: Float32Array.from(pos),
    nor: Float32Array.from(nor),
    color: Float32Array.from(color),
    idx: Uint32Array.from(idx),
    joints,
    weights,
    targets: Object.entries(targets).map(([name, d]) => ({ name, pos: Float32Array.from(d) })),
  };

  // Anchors on the head bone.
  let top = null;
  for (let v = 0; v < mesh.pos.length / 3; v++) {
    if (mesh.label[v] !== head.index) continue;
    if (!top || mesh.pos[v * 3 + 1] > top[1]) top = [mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]];
  }
  const face = cast(FACE_PROBE.x, FACE_PROBE.y);
  const anchors = [
    { name: 'Anchor_HeadTop', bone: 'Head', position: top },
    { name: 'Anchor_Face', bone: 'Head', position: face.point.clone().addScaledVector(face.normal, 0.004).toArray() },
    // Character left = +X (model faces +Z)
    ...EYES.map((eye) => {
      const hit = cast(eye.cx, eye.cy);
      return { name: eye.cx > 0 ? 'Anchor_Eye.L' : 'Anchor_Eye.R', bone: 'Head', position: hit.point.clone().addScaledVector(hit.normal, 0.004).toArray() };
    }),
  ];
  return { mesh: lidMesh, anchors };
}
