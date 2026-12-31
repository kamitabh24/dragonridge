// THE GROUND FOLLOWS THE ROUTE. The mountains in assets/terrain were shaped around the route that comes with the game.
// When you change PLAN in track.js, this file notices it and moves the ground while loading: a ridge under the new wall, cuts under its gaps, no trees on the walkway.
// It is good enough to ride and to judge a new route at once. For a final version bake your own height map (near.pak: 2048 x 2048 heights, 2 m apart).
import * as K from './track.js'

const ORIGINAL = -241442610                                     // number of the route the mountains were made for
const NX = -2248, NZ = -2708, N = 2048, CELL = 2     // the near height map: first sample, samples per side, metres between two samples
const REACH = 110                                    // how far from the wall the ground is touched, metres

function number() {
  let h = 0
  const add = (v) => { h = Math.imul(h, 31) + Math.round(v * 10) | 0 }
  for (let s = 0; s < K.LEN; s += 10) { const p = K.at(s, 0); add(p.x); add(p.z); add(p.y) }
  for (const g of K.GAPS) { add(g.a); add(g.b) }
  return h
}

export const NUMBER = number(), MOVED = NUMBER !== ORIGINAL

const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const bumps = (x, z) => Math.sin(x * .13 + 2 * Math.sin(z * .05)) * .9 + Math.sin(z * .19 + 1.7 * Math.sin(x * .07)) * .7 + Math.sin((x + z) * .43) * .25

// heights: metres, row by row. Every cell near the wall learns which place of the wall is closest, then slides towards a ridge of that height
export function raise(H) {
  const R2 = REACH * REACH, best = new Float32Array(N * N).fill(R2 + 1), where = new Float32Array(N * N), r = Math.ceil(REACH / CELL), o = {}
  for (let s = 0; s < K.LEN; s += 3) {
    K.at(s, 0, o)
    const px = o.x, pz = o.z, ci = Math.round((px - NX) / CELL), cj = Math.round((pz - NZ) / CELL)
    const j0 = Math.max(0, cj - r), j1 = Math.min(N - 1, cj + r)
    const i0 = Math.max(0, ci - r), i1 = Math.min(N - 1, ci + r)
    for (let j = j0; j <= j1; j++) {
      const dz = NZ + j * CELL - pz, dz2 = dz * dz
      if (dz2 > R2) continue
      const row = j * N, maxDx2 = R2 - dz2
      for (let i = i0; i <= i1; i++) {
        const dx = NX + i * CELL - px, dx2 = dx * dx
        if (dx2 > maxDx2) continue
        const d = dx2 + dz2, k = row + i
        if (d < best[k]) { best[k] = d; where[k] = s }
      }
    }
  }
  const gaps = K.GAPS
  for (let k = 0; k < H.length; k++) {
    const d2 = best[k]
    if (d2 > R2) continue
    const d = Math.sqrt(d2), s = where[k], x = NX + (k & 2047) * CELL, z = NZ + (k >> 11) * CELL
    let y = K.axisY(s) - 5.6 - .72 * Math.max(0, d - 4) + bumps(x, z) * smooth(5, 16, d)
    for (let gi = 0; gi < gaps.length; gi++) {
      const g = gaps[gi]
      if (s > g.a - 1 && s < g.b + 1) y -= 13 * smooth(g.a - 1, g.a + 2.5, s) * (1 - smooth(g.b - 2.5, g.b + 1, s))
    }
    H[k] += (y - H[k]) * (1 - smooth(12, REACH, d))
  }
}

// distance to the wall in quarter metres, 512 x 512 cells of 8 m: tells the rocks to keep clear
export function distances(W) {
  const P = [], o = {}
  let xMin = 1e9, xMax = -1e9, zMin = 1e9, zMax = -1e9
  for (let s = 0; s < K.LEN; s += 12) {
    K.at(s, 0, o)
    P.push(o.x, o.z)
    if (o.x < xMin) xMin = o.x; if (o.x > xMax) xMax = o.x
    if (o.z < zMin) zMin = o.z; if (o.z > zMax) zMax = o.z
  }
  const nP = P.length
  for (let j = 0; j < 512; j++) {
    const z = NZ + 8 * j + 4, row = j * 512
    const farZ = z < zMin - 380 || z > zMax + 380
    for (let i = 0; i < 512; i++) {
      const x = NX + 8 * i + 4
      if (farZ || x < xMin - 380 || x > xMax + 380) { W[row + i] = 2000; continue }
      let d = 1e12
      for (let q = 0; q < nP; q += 2) {
        const dx = P[q] - x, dz = P[q + 1] - z, dd = dx * dx + dz * dz
        if (dd < d) d = dd
      }
      W[row + i] = Math.min(65535, Math.sqrt(d) * 4)
    }
  }
}

const L = {}
export const onWall = (x, z) => { const l = K.locate(x, z, -1, L); return !!l && l.d < 6.5 }
