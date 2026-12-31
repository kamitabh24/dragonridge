// GHOST RIDER: Records your fastest 3.4 KM run to localStorage and renders a translucent
// holographic Ghost Bike + Rider + light trail in P.fx (with exact depth occlusion against walls/terrain).
// Before your first finished run, runs a built-in Pro Pace Ghost so you can race immediately!
import * as T from 'three'
import {U,V3,COMMON} from './core.js'

const STORE_KEY = 'wall.ghost_v7', STEP = .25

function buildGhostGeo() {
  const pos = [], nrm = []
  const pushGeo = (g, m) => {
    g.applyMatrix4(m)
    const ng = g.index ? g.toNonIndexed() : g
    ng.computeVertexNormals()
    const p = ng.attributes.position.array, n = ng.attributes.normal.array
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nrm.push(n[i]) }
    g.dispose()
    if (ng !== g) ng.dispose()
  }
  const M = () => new T.Matrix4()
  const tube = (a, b, r, seg=8) => {
    const va = V3(...a), vb = V3(...b), d = vb.clone().sub(va), len = d.length()
    if (len < 1e-4) return
    const mid = va.clone().add(vb).multiplyScalar(.5)
    const q = new T.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())
    const g = new T.CylinderGeometry(r, r, len, seg, 1)
    pushGeo(g, M().compose(mid, q, V3(1, 1, 1)))
  }
  const wheel = (z) => {
    const g = new T.TorusGeometry(.34, .036, 8, 22)
    pushGeo(g, M().makeRotationY(Math.PI / 2).setPosition(0, .37, z))
    const hub = new T.CylinderGeometry(.032, .032, .11, 8)
    pushGeo(hub, M().makeRotationZ(Math.PI / 2).setPosition(0, .37, z))
  }
  wheel(-.64)
  wheel(.62)
  tube([0, .37, .62], [0, .34, .04], .022)
  tube([0, .37, .62], [0, .77, .26], .022)
  tube([0, .34, .04], [0, .79, .26], .026)
  tube([0, .34, .04], [0, .86, -.36], .030)
  tube([0, .79, .26], [0, .90, -.35], .025)
  tube([-.04, .37, -.64], [-.04, .97, -.35], .022)
  tube([.04, .37, -.64], [.04, .97, -.35], .022)
  tube([-.36, 1.01, -.34], [.36, 1.01, -.34], .018)
  tube([-.12, .38, .08], [-.14, .74, .00], .055)
  tube([.12, .38, -.02], [.14, .74, -.06], .055)
  tube([-.14, .74, .00], [-.10, 1.04, .28], .068)
  tube([.14, .74, -.06], [.10, 1.04, .28], .068)
  const torso = new T.CapsuleGeometry(.16, .34, 6, 10)
  pushGeo(torso, M().makeRotationX(-.62).setPosition(0, 1.24, .11))
  const pack = new T.BoxGeometry(.22, .32, .12)
  pushGeo(pack, M().makeRotationX(-.62).setPosition(0, 1.32, .22))
  tube([-.17, 1.36, -.02], [-.24, 1.18, -.18], .044)
  tube([-.24, 1.18, -.18], [-.34, 1.01, -.34], .038)
  tube([.17, 1.36, -.02], [.24, 1.18, -.18], .044)
  tube([.24, 1.18, -.18], [.34, 1.01, -.34], .038)
  const helm = new T.SphereGeometry(.125, 12, 10)
  pushGeo(helm, M().makeScale(.92, 1.05, 1.18).setPosition(0, 1.54, -.10))

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3))
  geo.boundingSphere = new T.Sphere(V3(0, .9, 0), 1.8)
  return geo
}

function makePaceGhost(K) {
  const frames = []
  let s = K.START, t = 0
  while (s < K.FINISH + 6 && t < 360) {
    const p = K.at(s, 0), sl = K.slope(s), cv = K.curv(s)
    const speed = Math.max(12.5, Math.min(23.5, 18.8 - Math.abs(cv) * 90 + Math.max(0, -sl) * 9.5))
    const lean = Math.max(-.68, Math.min(.68, cv * speed * speed * .045))
    let y = K.axisY(s)
    for (const g of K.GAPS) {
      if (s > g.a && s < g.b) {
        const u = (s - g.a) / (g.b - g.a)
        y += Math.sin(u * Math.PI) * Math.min(3.8, (g.b - g.a) * .22)
      }
    }
    frames.push([t, p.x, y, p.z, p.h, Math.atan(sl), lean])
    s += speed * STEP
    t += STEP
  }
  return { personal: false, time: t, frames }
}

function loadGhost(K) {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY))
    if (raw && Array.isArray(raw.f) && raw.f.length > 20) {
      const frames = []
      for (let i = 0; i < raw.f.length; i += 7) {
        frames.push([raw.f[i]/100, raw.f[i+1]/10, raw.f[i+2]/10, raw.f[i+3]/10, raw.f[i+4]/1000, raw.f[i+5]/1000, raw.f[i+6]/1000])
      }
      return { personal: true, time: raw.t || frames[frames.length - 1][0], frames }
    }
  } catch (e) {}
  return makePaceGhost(K)
}

function saveGhost(time, frames) {
  try {
    const flat = []
    for (const q of frames) {
      flat.push(
        Math.round(q[0]*100), Math.round(q[1]*10), Math.round(q[2]*10), Math.round(q[3]*10),
        Math.round(q[4]*1000), Math.round(q[5]*1000), Math.round(q[6]*1000)
      )
    }
    localStorage.setItem(STORE_KEY, JSON.stringify({ t: +time.toFixed(2), f: flat }))
  } catch (e) {}
}

export function makeGhost({ K, P }) {
  let data = loadGhost(K), rec = [], recT = -1
  const D = P.D
  const uMR = { value: new T.Matrix4() }, uCol = { value: new T.Vector3(.22, .92, 1.0) }, uOp = { value: .72 }
  const mat = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: { ...U, tV: D.tV, uR: D.uR, uMR, uCol, uOp },
    vertexShader: `precision highp float;
      uniform mat4 uMR;
      out vec3 vP, vN;
      void main() {
        vec4 w = uMR * vec4(position, 1.);
        vP = w.xyz;
        vN = normalize(mat3(uMR) * normal);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vP, 1.);
      }`,
    fragmentShader: COMMON + `uniform sampler2D tV; uniform vec2 uR; uniform vec3 uCol; uniform float uOp;
      in vec3 vP, vN;
      layout(location=0) out vec4 o0;
      void main() {
        float z = texelFetch(tV, ivec2(gl_FragCoord.xy), 0).b;
        float d = length(vP);
        if (z > 0. && d > z + .25) discard;
        vec3 V = normalize(-vP), N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
        float fres = pow(1. - sat(dot(N, V)), 2.2);
        float scan = .82 + .18 * sin((vP.y + uCamW.y) * 28. - uT * 9.);
        float fade = smoothstep(1.2, 4.5, d) * smoothstep(240., 140., d);
        float a = sat((.14 + .86 * fres) * uOp * scan * fade);
        vec3 c = mix(uCol * .85, vec3(1., .98, 1.), fres * .65) * (1.25 + .45 * fres);
        o0 = vec4(c, a);
      }`,
    transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
    blending: T.CustomBlending, blendEquation: T.AddEquation,
    blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor
  })

  const mesh = new T.Mesh(buildGhostGeo(), mat)
  mesh.name = 'ghostRider'
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.visible = false
  mesh.renderOrder = 14
  mesh.onBeforeRender = function() {
    const e = uMR.value.copy(this.matrixWorld).elements, p = U.uCamW.value
    e[12] -= p.x; e[13] -= p.y; e[14] -= p.z
  }
  P.fx.add(mesh)

  const NS = 28, tp = new Float32Array((NS + 1) * 6), tu = new Float32Array((NS + 1) * 2), tix = new Uint16Array(NS * 6)
  for (let i = 0; i < NS; i++) tix.set([i*2, i*2+1, i*2+2, i*2+1, i*2+3, i*2+2], i * 6)
  for (let i = 0; i <= NS; i++) { tu[i*2] = i / NS; tu[i*2+1] = i / NS }
  const tGeo = new T.BufferGeometry()
  const tpA = new T.BufferAttribute(tp, 3).setUsage(T.DynamicDrawUsage)
  tGeo.setAttribute('position', tpA)
  tGeo.setAttribute('aU', new T.BufferAttribute(tu, 1))
  tGeo.setIndex(new T.BufferAttribute(tix, 1))
  tGeo.boundingSphere = new T.Sphere(V3(), 1e5)
  const tMat = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms: { ...U, tV: D.tV, uCol },
    vertexShader: `precision highp float;
      in float aU; uniform vec3 uCamW; out vec3 vP; out float vA;
      void main() {
        vP = position - uCamW; vA = aU;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vP, 1.);
      }`,
    fragmentShader: COMMON + `uniform sampler2D tV; uniform vec3 uCol; in vec3 vP; in float vA; layout(location=0) out vec4 o0;
      void main() {
        float z = texelFetch(tV, ivec2(gl_FragCoord.xy), 0).b, d = length(vP);
        if (z > 0. && d > z + .25) discard;
        float a = pow(1. - vA, 1.8) * .45 * smoothstep(2., 7., d) * smoothstep(220., 120., d);
        o0 = vec4(uCol * 1.4, a);
      }`,
    transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
    blending: T.CustomBlending, blendEquation: T.AddEquation,
    blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor
  })
  const trail = new T.Mesh(tGeo, tMat)
  trail.name = 'ghostTrail'
  trail.frustumCulled = false
  trail.visible = false
  trail.renderOrder = 13
  P.fx.add(trail)

  const hist = [], qa = new T.Quaternion(), qb = new T.Quaternion(),
    AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1), ONE = V3(1, 1, 1), posV = V3()
  const pos = { x: 0, z: 0, active: false, personal: data.personal }

  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI }

  const _smp = new Float64Array(7)
  function sample(t) {
    const F = data.frames
    if (!F || F.length < 2) return null
    if (t <= F[0][0]) return F[0]
    if (t >= F[F.length - 1][0]) return F[F.length - 1]
    let lo = 0, hi = F.length - 1
    while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (F[m][0] <= t) lo = m; else hi = m }
    const a = F[lo], b = F[hi], k = (t - a[0]) / Math.max(1e-4, b[0] - a[0])
    _smp[0] = t
    _smp[1] = a[1] + (b[1] - a[1]) * k
    _smp[2] = a[2] + (b[2] - a[2]) * k
    _smp[3] = a[3] + (b[3] - a[3]) * k
    _smp[4] = a[4] + wrap(b[4] - a[4]) * k
    _smp[5] = a[5] + (b[5] - a[5]) * k
    _smp[6] = a[6] + (b[6] - a[6]) * k
    return _smp
  }

  return {
    pos,
    get personal() { return data.personal },
    start() {
      rec = []
      recT = -1
      hist.length = 0
      mesh.visible = false
      trail.visible = false
      pos.active = false
    },
    finish(time, isBest) {
      if ((isBest || !data.personal) && rec.length > 20) {
        saveGhost(time, rec)
        data = { personal: true, time, frames: rec.slice() }
        pos.personal = true
      }
    },
    update(time, r, mode, enabled) {
      if (mode === 'play' && r && !r.crash && time >= recT + STEP) {
        recT = time
        rec.push([time, r.x, r.y, r.z, r.h, r.pitch, r.lean])
      }
      if (!enabled || mode !== 'play' || !data?.frames?.length) {
        mesh.visible = false
        trail.visible = false
        pos.active = false
        return
      }
      const q = sample(time)
      if (!q) { mesh.visible = trail.visible = pos.active = false; return }
      const [, gx, gy, gz, gh, gp, gl] = q
      pos.x = gx; pos.z = gz; pos.active = true; pos.personal = data.personal
      if (data.personal) uCol.value.set(1.0, .78, .28)
      else uCol.value.set(.20, .92, 1.0)
      qa.setFromAxisAngle(AY, -gh)
      qb.setFromAxisAngle(AX, gp)
      qa.multiply(qb)
      qb.setFromAxisAngle(AZ, -gl)
      qa.multiply(qb)
      posV.set(gx, gy, gz)
      mesh.matrix.compose(posV, qa, ONE)
      mesh.matrixWorld.copy(mesh.matrix)
      mesh.visible = true

      const last = hist[0]
      if (!last || (gx - last[0]) ** 2 + (gz - last[2]) ** 2 > .45) {
        hist.unshift([gx, gy + .42, gz])
        if (hist.length > NS + 1) hist.length = NS + 1
      }
      if (hist.length >= 2) {
        for (let i = 0; i <= NS; i++) {
          const pt = hist[Math.min(i, hist.length - 1)]
          const o = i * 6
          tp[o] = pt[0]; tp[o+1] = pt[1] + .18; tp[o+2] = pt[2]
          tp[o+3] = pt[0]; tp[o+4] = pt[1] - .18; tp[o+5] = pt[2]
        }
        tpA.needsUpdate = true
        trail.visible = true
      }
    }
  }
}
