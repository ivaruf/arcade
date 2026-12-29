/* =============================================================================
 * fireworks.js — what a rocket turns into. rockets.js says when and where.
 *
 * HOW IT IS DRAWN. Real fireworks are remembered as streaks, not dots, so every
 * star here is a ribbon that follows where the star has just been, with a soft
 * halo at its head. A whole shell is one mesh and one draw call, and the graphics card
 * works out every place from the star's own launch speed and the shell's age:
 * thrown hard, slowed by the air, then falling. JavaScript sets one number a
 * frame however many stars there are, so a big shell costs an old tablet no
 * more thinking than a small one.
 *
 * A STAR. `v` is its speed as it leaves. `w` and `split` make it a second
 * stage: it rides along `v` unseen and breaks off along `w` at `split`, which
 * is how crackle and crossing comets are made. `born` staggers the ones that
 * stream (a rocket's tail, a fountain). It goes from colour `a` to `b`.
 *
 * Built on the first launch of each and kept, disabled whenever it is dark
 * (PERFORMANCE.md: nothing built up front, nothing moves unseen).
 * ========================================================================== */

const STEPS = 5; // pieces in a ribbon
const NEVER = 1e3;

const VERTEX = `precision highp float;
attribute vec3 position, normal, corner;
attribute vec4 when, paintA, paintB;
attribute float born;
uniform mat4 world, viewProjection;
uniform vec3 eye, lift;
uniform float age, drag, fall, loop, until, flight;
varying vec4 ink;
varying vec3 across;
vec3 at(float t) {
  float a = min(t, when.x), b = max(t - when.x, 0.);
  vec3 p = mat3(world) * (position * (1. - exp(-drag * a)) + normal * (1. - exp(-drag * b))) / drag;
  p.y -= fall * (t - (1. - exp(-drag * t)) / drag) / drag;
  return world[3].xyz + p;
}
void main() {
  float s = age - born, life = when.y, glitter = when.z, seed = when.w;
  if (loop > 0. && s > 0.) s = mod(s, loop);
  float sent = age - s;
  float start = dot(normal, normal) > 0. ? when.x : 0.;
  ink = vec4(0.); across = vec3(0.);
  if (s < start || s > life || sent < 0. || sent > until) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k = min(1., sent / flight);
  vec3 from = lift * (1. - (1. - k) * (1. - k));
  float f = (s - start) / (life - start);
  float bright = 1. - smoothstep(.6, 1., f);
  float flick = fract(sin(floor(age * 17. + seed * 50.) * 91.7 + seed * 311.) * 43758.5);
  bright *= mix(1., step(.45, flick) * 1.5, glitter * smoothstep(.15, .5, f));
  vec3 head = at(s) + from;
  float size = max(paintA.w * 1.3, distance(head, eye) * .0016);
  ink = vec4(mix(paintA.rgb, paintB.rgb, smoothstep(.12, .62, f)), bright);
  vec3 p;
  if (corner.z > 0.) {
    vec3 f0 = normalize(head - eye), r = normalize(cross(vec3(0., 1., 0.), f0));
    p = head + (r * corner.x + cross(f0, r) * corner.y) * size * 5.;
    across = vec3(corner.xy, 1.);
  } else {
    float c = corner.x, t = max(start, s - c * paintB.w);
    p = at(t) + from;
    vec3 way = at(t + .02) - at(t) + vec3(0., 1e-5, 0.);
    vec3 side = cross(normalize(way), normalize(p - eye));
    p += side / max(length(side), 1e-3) * corner.y * size * (1. - .8 * c);
    ink.a *= pow(1. - c, 1.3);
    across = vec3(c, corner.y, 0.);
  }
  gl_Position = viewProjection * vec4(p, 1.);
}`;

const FRAGMENT = `precision highp float;
varying vec4 ink;
varying vec3 across;
void main() {
  float a, hot;
  if (across.z > .5) {
    float d = max(0., 1. - length(across.xy));
    a = d * d * d * .55; hot = d * d * .5;
  } else {
    float e = 1. - abs(across.y);
    a = smoothstep(0., .5, e); hot = smoothstep(.3, 1., e) * (1. - across.x) * .75;
  }
  a *= ink.a;
  // Half laid over the sky and half added to it: bright by dusk, and still a colour against a cloud.
  gl_FragColor = vec4(mix(ink.rgb, vec3(1.), hot) * a, min(1., a * .55));
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const rand = (a, b) => a + Math.random() * (b - a);
const scaled = (d, k) => d.map((x) => x * k);

/** n directions spread evenly over a ball, a little off so no lattice shows. */
function ball(n) {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    const d = [r * Math.cos(a) + rand(-.06, .06), y + rand(-.06, .06), r * Math.sin(a) + rand(-.06, .06)];
    return scaled(d, 1 / Math.hypot(...d));
  });
}

/** The white crack of the burst itself. */
const FLASH = { v: [0, 0, 0], life: .22, size: .55, trail: 0, a: '#fff6dc', b: '#ffd98a' };
/** Little pops where the big stars end. */
const crackle = (from, share, at, colour) => from.filter(() => Math.random() < share).flatMap((d) =>
  ball(4).map((w) => ({ v: d, w: scaled(w, rand(1.2, 2.6)), split: at + rand(-.12, .35), more: rand(.35, .8), size: .03, trail: .05, a: '#ffffff', b: colour, glitter: 1 })));

/** The gopher's face as [x, y, colour], a unit high and seen from the front. */
function face() {
  const P = [];
  const oval = (cx, cy, rx, ry, n, colour, from = 0, to = Math.PI * 2) => {
    for (let i = 0; i < n; i++) {
      const a = from + (to - from) * i / n;
      P.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, colour]);
    }
  };
  const BLUE = '#35d3ff';
  const line = (x0, y0, x1, y1, n, colour) => { for (let i = 0; i < n; i++) { const k = i / (n - 1); P.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, colour]); } };
  oval(0, 0, .8, .98, 60, BLUE);
  for (const s of [-1, 1]) {
    oval(s * .74, .82, .2, .2, 15, BLUE);
    oval(s * .35, .34, .25, .25, 22, '#ffffff');
    oval(s * .28, .34, .05, .05, 4, BLUE);
    line(s * .3, -.12, s * .62, -.04, 5, '#ffd9a0');
    line(s * .3, -.2, s * .62, -.24, 5, '#ffd9a0');
  }
  oval(0, -.08, .13, .08, 11, '#ff7a4a');
  for (const x of [-.14, 0, .14]) line(x, -.3, x, -.6, 6, '#ffffff');
  line(-.14, -.6, .14, -.6, 5, '#ffffff');
  return P;
}

/** What each shell is made of. `spin` turns it a new way every time; the gopher always faces the hub. */
const SHELLS = {
  peony: () => {
    const outer = ball(170).map((d) => scaled(d, rand(9, 10)));
    return { drag: 2.2, fall: 1.5, spin: true, stars: [
      ...outer.map((v) => ({ v, life: rand(1.5, 1.9), size: .055, trail: .3, a: '#ff3b30', b: '#ffb52e' })),
      ...ball(56).map((d) => ({ v: scaled(d, rand(4, 4.8)), life: rand(1.2, 1.6), size: .05, trail: .2, a: '#ffe9a8', b: '#38e1f0' })),
      ...crackle(outer, .45, 1.5, '#ffd76a')] };
  },
  saturn: () => {
    const ring = Array.from({ length: 96 }, (_, i) => { const a = i / 96 * Math.PI * 2; return [Math.cos(a) * 11, rand(-.15, .15), Math.sin(a) * 11]; });
    return { drag: 2.2, fall: 1.1, spin: true, stars: [
      ...ball(120).map((d) => ({ v: scaled(d, rand(5.4, 5.9)), life: rand(1.5, 1.9), size: .05, trail: .22, a: '#2ee6f5', b: '#3f7bff' })),
      ...ring.map((v) => ({ v, life: rand(1.6, 1.9), size: .06, trail: .26, a: '#ff4fa8', b: '#ff9ad0' })),
      ...ring.map((v) => ({ v: scaled(v, 1.12), life: rand(1.7, 2.3), size: .035, trail: .1, a: '#ffffff', b: '#ffd0ea', glitter: 1 }))] };
  },
  willow: () => ({ drag: 1.7, fall: 2.7, spin: true, stars: [
    ...ball(130).map((d) => ({ v: [d[0] * 7.4, d[1] * 6.2 + 1.6, d[2] * 7.4], life: rand(2.7, 3.5), size: .05, trail: rand(.8, 1.1), a: '#fff0b0', b: '#ffab2e', glitter: .5 })),
    ...ball(60).map((d) => ({ v: [d[0] * 7.6, d[1] * 6.4 + 1.6, d[2] * 7.6], life: rand(2.8, 3.6), size: .06, trail: .12, a: '#fff0b0', b: '#63e04f', glitter: 1 }))] }),
  crossette: () => {
    const comets = ball(16).map((d) => scaled(d, rand(8, 9)));
    return { drag: 1.9, fall: 1.4, spin: true, stars: [
      ...comets.map((v) => ({ v, life: .85, size: .06, trail: .5, a: '#ffffff', b: '#c58bff' })),
      ...comets.flatMap((v) => ball(12).map((w) => ({ v, w: scaled(w, rand(3.6, 4.2)), split: .8, more: rand(.9, 1.4), size: .05, trail: .24, a: '#b46bff', b: '#35d3ff' }))),
      ...crackle(comets, 1, 1.7, '#e6c8ff')] };
  },
  gopher: () => ({ drag: 2.4, fall: .35, spin: false, stars: [
    ...face().map(([x, y, c]) => ({ v: [x * 8.3, y * 8.3, 0], life: rand(3.2, 3.5), size: .052, trail: .1, a: c, b: c })),
    ...ball(110).map((d) => ({ v: scaled(d, rand(13, 14.5)), life: rand(1.4, 2.2), size: .04, trail: .16, a: '#fff3c4', b: '#ffc42e', glitter: 1 }))] }),
  tail: (flight) => ({ drag: 1.5, fall: 3, until: flight, stars:
    Array.from({ length: 130 }, (_, i) => ({ born: i / 130 * flight, v: [rand(-.5, .5), rand(-1.6, -.2), rand(-.5, .5)], life: rand(.35, .8), size: rand(.03, .06), trail: .1, a: '#fff3b0', b: '#ff7a2c', glitter: .4 })) }),
  fountain: () => ({ drag: 1.1, fall: 6.5, loop: 1.15, stars:
    Array.from({ length: 90 }, (_, i) => ({ born: i / 90 * 1.15, v: [rand(-1, 1), rand(4.6, 6.4), rand(-1, 1)], life: rand(.7, 1.12), size: rand(.025, .04), trail: .13, a: '#ffd98a', b: '#ff8a2a', glitter: .7 })) }),
};

/** One shell: a mesh, dark until burst(). */
export function createShell(scene, kind, { flight = 1, layerMask } = {}) {
  const B = BABYLON;
  B.Effect.ShadersStore.fireworkVertexShader ||= VERTEX;
  B.Effect.ShadersStore.fireworkFragmentShader ||= FRAGMENT;
  const { stars, drag, fall, loop = 0, until = NEVER, spin } = SHELLS[kind](flight);
  if (kind !== 'tail' && kind !== 'fountain') stars.push(FLASH);

  const data = { position: [], normal: [], corner: [], when: [], paintA: [], paintB: [], born: [] };
  const indices = [];
  const corners = [];
  for (let i = 0; i <= STEPS; i++) corners.push([i / STEPS, -1, 0], [i / STEPS, 1, 0]);
  corners.push([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]);
  const H = STEPS * 2 + 2;
  let longest = 0;
  for (const star of stars) {
    const at = data.born.length, split = star.split ?? NEVER, life = star.life ?? split + star.more;
    longest = Math.max(longest, life);
    const seed = Math.random(), a = [...rgb(star.a), star.size], b = [...rgb(star.b), star.trail];
    for (const corner of corners) {
      data.position.push(...star.v); data.normal.push(...(star.w ?? [0, 0, 0])); data.corner.push(...corner);
      data.when.push(split, life, star.glitter ?? 0, seed); data.paintA.push(...a); data.paintB.push(...b); data.born.push(star.born ?? 0);
    }
    for (let i = 0; i < STEPS; i++) { const q = at + i * 2; indices.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    indices.push(at + H, at + H + 1, at + H + 2, at + H, at + H + 2, at + H + 3);
  }

  const mesh = new B.Mesh(`Firework ${kind}`, scene);
  const stride = { position: 3, normal: 3, corner: 3, when: 4, paintA: 4, paintB: 4, born: 1 };
  for (const [name, values] of Object.entries(data)) mesh.setVerticesData(name, new Float32Array(values), false, stride[name]);
  mesh.setIndices(indices);
  // The speeds are in `position`, so the box Babylon worked out is not where the stars go.
  mesh.setBoundingInfo(new B.BoundingInfo(new B.Vector3(-6, -10, -6), new B.Vector3(6, 12, 10)));
  mesh.isPickable = false;
  if (layerMask) mesh.layerMask = layerMask;
  for (const layer of scene.effectLayers ?? []) layer.addExcludedMesh?.(mesh);

  const mat = new B.ShaderMaterial(`Firework ${kind}`, scene, 'firework', {
    attributes: Object.keys(data),
    uniforms: ['world', 'viewProjection', 'eye', 'lift', 'age', 'drag', 'fall', 'loop', 'until', 'flight'],
    needAlphaBlending: true,
  });
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.alphaMode = B.Constants.ALPHA_PREMULTIPLIED;
  const lift = new B.Vector3();
  mat.setFloat('drag', drag); mat.setFloat('fall', fall); mat.setFloat('loop', loop);
  mat.setFloat('until', until); mat.setFloat('flight', flight); mat.setFloat('age', 0);
  mat.setVector3('lift', lift); mat.setVector3('eye', lift);
  mesh.material = mat;
  mat.forceCompilation(mesh); // on the way up, so the burst itself does not wait for it
  mesh.setEnabled(false);

  let age = NEVER, end = loop ? NEVER : longest;
  return {
    /** Light it at `at`; a tail is also told how far its rocket will climb. */
    burst(at, climb) {
      age = 0;
      mesh.position.copyFrom(at);
      if (climb) lift.copyFrom(climb);
      if (spin) mesh.rotation.set(rand(-.5, .5), rand(0, 6.28), rand(-.5, .5));
      if (loop) { end = NEVER; mat.setFloat('until', NEVER); }
      mesh.setEnabled(true);
    },
    /** Let a fountain burn out. */
    stop() { if (end === NEVER) { end = age + loop; mat.setFloat('until', age); } },
    animate(dt) {
      if (!mesh.isEnabled()) return;
      age += dt;
      if (age > end + (kind === 'tail' ? flight : 0)) { mesh.setEnabled(false); return; }
      mat.setFloat('age', age);
      mat.setVector3('eye', scene.activeCamera.globalPosition);
    },
  };
}
