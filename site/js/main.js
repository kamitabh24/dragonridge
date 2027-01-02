// DRAGON RIDGE: puts the parts together. ?bot=1 autopilot, ?m=a,b only these modules, ?s=600 start there, ?q=high|medium|low
import * as T from 'three'
import {Pipe,V3,U,SUN} from './core.js'
import {makeSky} from './sky.js'
import * as K from './track.js'
import {Ride,drawPose} from './ride.js'
import {pilot} from './pilot.js'
import {sharpen} from './tex.js'
import {makeGhost} from './ghost.js?v=26'
import {makeOverlay,exportRunCard} from './fx_overlay.js?v=26'
const Q = new URLSearchParams(location.search), cl = (x,a,b) => Math.min(b, Math.max(a, x)), mix = (a,b,k) => a+(b-a)*k,
  ez = (r,dt) => 1-Math.exp(-r*dt), sm = (a,b,x) => {
    x = cl((x-a)/(b-a), 0, 1);
    return x*x*(3-2*x)
  },
  wrap = a => {
    a = (a+Math.PI)%(2*Math.PI);
    return a < 0 ? a+Math.PI : a-Math.PI
  }
// a file that does not arrive is asked for again, three times at most
{
  const f = self.fetch.bind(self);
  self.fetch = async(...a) => {
    for (let k = 0;;k++)
      try{return await f(...a)}catch(e){
        if (k > 2) throw e;
        await new Promise(q => setTimeout(q, 300<<k))
      }
  }
}
const mod = async n => {
  for (let k = 0;;k++)
    try{return await import(k ? `./${n}.js?r=${k}` : `./${n}.js`)}catch(e){
      if (k > 2 || !/fetch|load|import/i.test(e.message)) throw e;
      await new Promise(q => setTimeout(q, 300<<k))
    }
}
const TEST = Q.has('man') || Q.has('bot')
// ------------------------------------------------------------------ interface (a silent stand-in when it is absent)
const none = () => {},
  stub = () => ({settings:{},on:{},load:none,ready:none,show:none,hud:none,fps:none,jump:none,hint:none,did:none,zone:none,split:none,combo:none,score:none,toast:none,badge:none,setPractice:none,stub:1,touch:{},touchMode:false,charge:none,finish:none,error:console.error})
let ui = stub(), snd = null;
if (!Q.has('noui') && document.querySelector('#ui'))
  try{
    const span = K.FINISH - K.START, twFracs = K.TOWERS.map(w => cl((w.sm - K.START) / span, 0, 1));
    const mapPts = [], mapTw = [];
    for (let s = 0; s <= K.LEN; s += 16) { const o = K.at(Math.min(s, K.LEN - .1), 0); mapPts.push([o.x, o.z]) }
    for (const w of K.TOWERS) { const o = K.at(w.sm, 0); mapTw.push({id:w.id, x:o.x, z:o.z, p:cl((w.sm - K.START) / span, 0, 1)}) }
    ui = (await import('./ui.js?v=26')).makeUI({towers:twFracs, totalKm:+(span / 1000).toFixed(2), map:{pts:mapPts, towers:mapTw, bounds:K.BOUNDS}})
  }catch(e){console.warn('ui', e.message)}
const REAL = !ui.stub;
if (TEST) ui.autoPause = false
const SET = ui.settings, opt = (k,d) => SET[k] === undefined ? d : SET[k]
// ------------------------------------------------------------------ renderer
const cv = document.querySelector('#gl') || document.querySelector('canvas')
let R;
try{
  R = new T.WebGLRenderer({canvas:cv,antialias:false,depth:false,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:TEST})
}catch(e){
  ui.error('This browser cannot draw the scene. Please open the page in an up to date Chrome, Edge or Firefox on a computer.');
  throw e
}
const DIAG = Q.has('diag');
R.debug.checkShaderErrors = TEST || DIAG;
const diagErrs = [];
if (DIAG) {
  const box = document.createElement('pre');
  box.id = 'gpu-diag';
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;max-width:92vw;max-height:46vh;overflow:auto;margin:0;padding:8px 10px;border-radius:8px;background:rgba(6,10,18,.92);border:1px solid #ffbe6b;color:#d9f8ff;font:11px/1.35 monospace;pointer-events:auto;white-space:pre-wrap';
  document.body.appendChild(box);
  const gl = R.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const ren = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
  const extInfo = [
    'REN: ' + ren,
    'TEX_UNITS: frag=' + gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) + ' comb=' + gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS),
    'EXT: cbf=' + !!gl.getExtension('EXT_color_buffer_float') + ' cbhf=' + !!gl.getExtension('EXT_color_buffer_half_float') + ' fl=' + !!gl.getExtension('OES_texture_float_linear')
  ];
  const updDiag = () => {
    const fboOk = (rt) => {
      try {
        const p = R.properties.get(rt);
        if (!p || !p.__webglFramebuffer) return 'uninit';
        gl.bindFramebuffer(gl.FRAMEBUFFER, p.__webglFramebuffer);
        const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return st === gl.FRAMEBUFFER_COMPLETE ? 'OK' : '0x' + st.toString(16);
      } catch (e) { return 'err'; }
    };
    const fboLine = 'FBO: main=' + fboOk(P?.main) + ' geo=' + fboOk(P?.geo) + ' rC=' + fboOk(P?.rC) + ' sh0=' + fboOk(P?.sh?.[0]?.t);
    box.textContent = [...extInfo, fboLine, 'SHADER_ERRS: ' + diagErrs.length, ...diagErrs.slice(-6)].join('\n');
  };
  R.debug.onShaderError = (glCtx, prog, vs, fs) => {
    const vlog = (glCtx.getShaderInfoLog(vs) || '').trim();
    const flog = (glCtx.getShaderInfoLog(fs) || '').trim();
    const plog = (glCtx.getProgramInfoLog(prog) || '').trim();
    const msg = [vlog && 'VS:' + vlog.slice(0, 180), flog && 'FS:' + flog.slice(0, 220), plog && 'LINK:' + plog.slice(0, 160)].filter(Boolean).join(' | ');
    if (msg && !diagErrs.includes(msg)) diagErrs.push(msg);
    updDiag();
  };
  setInterval(updDiag, 1200);
}
R.toneMapping = T.NoToneMapping;
R.outputColorSpace = T.LinearSRGBColorSpace;
R.autoClear = false;
R.info.autoReset = false;
R.setPixelRatio(1)
// Pipe.render works out the places once per picture, not once per shadow map
const S = new T.Scene, C = new T.PerspectiveCamera(66,16/9,.08,3e4), P = new Pipe(R,S,C,makeSky), mods = {};
S.matrixAutoUpdate = false;
S.matrixWorldAutoUpdate = false
const ride = new Ride({event}), r = ride.r, st = {cam:C.position,s:K.START,rider:V3(0, -999, 0),mode:'menu',q:'high',r,ride}
// ------------------------------------------------------------------ size and quality
let scale = 1, W = 0, Hh = 0, vs = 1000/60

const GRADES = {
  hyperreal: { g: [.085, 1.18, 1.24, 1.07], sh: [.93, .985, 1.06], hi: [1.045, 1.002, .955], clarity: .26, vib: .14, shp: .62 },
  cinema:    { g: [.125, 1.32, 1.38, 1.04], sh: [.88, .97, 1.09],  hi: [1.065, .995, .92],  clarity: .18, vib: .18, shp: .54 },
  original:  { g: [.100, 1.30, 1.36, 1.05], sh: [.90, .985, 1.075],hi: [1.045, 1.00, .945], clarity: .00, vib: .00, shp: .50 },
};
const MOODS = {
  sunrise: { e: 5.2, fog: [.00011, 115, 95, .012], cl: [2.6, 4.3, .47, .80], sh: [1, 1, 1],       hi: [1, 1, 1],       bl: 0,    sat: 1,   ex: 1.00 },
  sunset:  { e: 4.7, fog: [.00015, 130, 108,.015], cl: [2.4, 4.2, .56, .92], sh: [1.05, .90, 1.12],hi: [1.14, .92, .74], bl: .035, sat: 1.08,ex: 0.96 },
  dawn:    { e: 3.9, fog: [.00024, 155, 132,.024], cl: [2.1, 3.9, .62, .86], sh: [.88, .96, 1.16], hi: [.90, .98, 1.14], bl: .02,  sat: .90, ex: 0.94 },
  noon:    { e: 5.9, fog: [.00006, 95,  80, .005], cl: [3.0, 4.6, .34, .65], sh: [.98, 1.01, 1.02],hi: [1.00, 1.02, 1.05],bl: -.02, sat: 1.04,ex: 1.05 }
};
const LIVERIES = {
  red:    { paint: [.235, .0052, .0040], jersey: [.72, .06, .05], custom: 0 },
  carbon: { paint: [.022, .024,  .028 ], jersey: [.95, .48, .08], custom: 1 },
  white:  { paint: [.68,  .72,   .76  ], jersey: [.08, .76, .94], custom: 1 },
  gold:   { paint: [.64,  .38,   .045 ], jersey: [.95, .68, .12], custom: 1 },
  cobalt: { paint: [.018, .095,  .46  ], jersey: [.10, .48, .98], custom: 1 }
};
let moodExp = 1;
function applyGrade() {
  const mode = opt('grade', 'hyperreal'), md = MOODS[opt('mood', 'sunrise')] || MOODS.sunrise;
  const p = GRADES[mode] || GRADES.hyperreal;
  const u = P.fin.uniforms;
  const blAmt = P.lite > 1 ? 0 : Math.max(.02, p.g[0] + md.bl);
  const mobPop = P.mob ? 1.05 : 1;
  u.uG.value.set(blAmt, p.g[1], p.g[2] * md.sat * mobPop, p.g[3]);
  u.uSh.value.set(p.sh[0] * md.sh[0], p.sh[1] * md.sh[1], p.sh[2] * md.sh[2], 1);
  u.uHi.value.set(p.hi[0] * md.hi[0], p.hi[1] * md.hi[1], p.hi[2] * md.hi[2], 1);
  u.uClarity.value = P.lite > 1 ? 0 : p.clarity;
  u.uVib.value = p.vib + (P.mob ? .06 : 0);
  u.uShp.value = p.shp + (P.mob ? .08 : 0);
  U.uE.value = md.e;
  U.uFog.value.set(md.fog[0], md.fog[1], md.fog[2], md.fog[3]);
  const wx = opt('weather', 'clear');
  if (wx == 'rain') {
    U.uE.value = md.e * .82;
    U.uFog.value.set(md.fog[0] * 1.9, md.fog[1] + 22, md.fog[2] + 18, md.fog[3] * 1.65);
    u.uSh.value.set(u.uSh.value.x * .92, u.uSh.value.y * .97, u.uSh.value.z * 1.12, 1);
    u.uHi.value.set(u.uHi.value.x * .92, u.uHi.value.y * .97, u.uHi.value.z * 1.08, 1);
    if (P.sky?.uni?.uCl) P.sky.uni.uCl.value.set(md.cl[0] - .35, md.cl[1] - .2, Math.min(.82, md.cl[2] + .24), Math.min(1.05, md.cl[3] + .18));
    U.uWind.value.set(1.25, -.75, 1.55, 0);
  } else if (wx == 'gusts') {
    if (P.sky?.uni?.uCl) P.sky.uni.uCl.value.set(md.cl[0], md.cl[1], md.cl[2], md.cl[3]);
    U.uWind.value.set(1.65, -.95, 2.25, 0);
  } else {
    if (P.sky?.uni?.uCl) P.sky.uni.uCl.value.set(md.cl[0], md.cl[1], md.cl[2], md.cl[3]);
    U.uWind.value.set(.86, -.5, 1, 0);
  }
  moodExp = wx == 'rain' ? md.ex * .93 : md.ex;
}
function applyLivery() {
  const liv = LIVERIES[opt('livery', 'red')] || LIVERIES.red;
  mods.rider?.setLivery?.(liv.paint, liv.jersey, liv.custom);
}

const IS_MOB = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches);
const LEVEL = {
  high:   { s:.92, v:16, c:40, osc:1.00, maxP:1920*1080, dpr:1.25, sh:[1536,1024,1024], pn:6, ao:8  },
  medium: { s:.78, v:10, c:26, osc:1.00, maxP:1920*1080, dpr:1.00, sh:[1024,768,512],   pn:4, ao:5  },
  low:    { s:.68, v:6,  c:16, osc:.94,  maxP:1600*900,  dpr:1.00, sh:[768,512,512],    pn:2, ao:0  },
  tiny:   { s:.58, v:5,  c:12, osc:.82,  maxP:1280*720,  dpr:1.00, sh:[512,512,512],    pn:1, ao:0  }
}, LEVEL_MOB = {
  high:   { s:.84, v:10, c:26, osc:1.00, maxP:1440*810,  dpr:1.25, sh:[1024,512,512],   pn:3, ao:5  },
  medium: { s:.76, v:7,  c:18, osc:.96,  maxP:1280*720,  dpr:1.15, sh:[768,512,512],    pn:2, ao:0  },
  low:    { s:.66, v:5,  c:12, osc:.88,  maxP:960*540,   dpr:1.00, sh:[512,512,512],    pn:1, ao:0  },
  tiny:   { s:.56, v:4,  c:10, osc:.78,  maxP:854*480,   dpr:1.00, sh:[512,512,512],    pn:1, ao:0  }
}, getCfg = q => ((IS_MOB || ui.touchMode) ? LEVEL_MOB : LEVEL)[q] || LEVEL.high, QI = ['high','medium','low','tiny']   // v: steps through the mist, c: through the clouds
// steps of the automatic quality: [share of the full sharpness that is drawn, amount of detail, size of the finished picture, cost for the graphics card]. The picture is always rebuilt to its finished size
// det: least index in QI, raised when the processor is the slow part
const STEPS = [
  [.92,'high',1.00,1.00],
  [.84,'high',1.00,.88],
  [.76,'high',1.00,.76],
  [.82,'medium',1.00,.60],
  [.74,'medium',1.00,.50],
  [.66,'medium',.96,.42],
  [.74,'low',.96,.30],
  [.68,'low',.94,.24],
  [.60,'low',.90,.19],
  [.54,'low',.86,.15],
  [.56,'tiny',.82,.12],
  [.50,'tiny',.76,.09]
];
let lv = -1, top = 0, det = 0, osc = 1
const first = () => {
  const k = Math.sqrt(1920*1080/(W*Hh));
  const base = Math.max(0, STEPS.findIndex(a => a[0] <= k+.03));
  return (IS_MOB || ui.touchMode) ? Math.max(base, 5) : base
}
function quality() {
  const g = Q.get('q') || opt('graphics', 'auto');
  st.auto = g == 'auto';
  if (st.auto) {
    if (lv < 0) {
      osc = 1;
      size(1);
      lv = first()
    }
    [scale,st.q,osc] = STEPS[lv];
    if (det > QI.indexOf(st.q)) st.q = QI[det]
  } else {
    st.q = LEVEL[g] ? g : 'high';
    const c0 = getCfg(st.q);
    scale = c0.s;
    osc = c0.osc;
    lv = -1
  }
  P.mob = (IS_MOB || ui.touchMode) ? 1 : 0;
  const lvCfg = getCfg(st.q);
  scale = cl(scale*cl(+opt('scale', 1) || 1, .4, 1), .4, 1);
  if (Q.has('rs')) scale = +Q.get('rs');
  P.lite = QI.indexOf(st.q);
  P.vol.uniforms.uVN.value = lvCfg.v;
  P.sky.uni.uCW.value = lvCfg.c;
  P.shadowSize(lvCfg.sh[0], lvCfg.sh[1], lvCfg.sh[2]);
  U.uPN.value = lvCfg.pn;
  P.ao.uniforms.uAOn.value = lvCfg.ao;
  P.comp.uniforms.uAO.value = lvCfg.ao >= 7 ? 1 : lvCfg.ao > 0 ? .65 : 0;
  const fastPost = (P.lite > 1 || (P.mob && P.lite > 1)) ? 2 : (P.lite == 1 || P.mob) ? 1 : 0;
  P.taa.uniforms.uFast.value = fastPost;
  P.fin.uniforms.uFast.value = fastPost;
  applyGrade();
  size();
  ui.fps?.(null, st.q, st.auto);
  if (shm > 0) sharp()
}
function size(only) {
  const lvCfg = getCfg(st.q);
  const maxDpr = lvCfg.dpr;
  const px = Math.min(devicePixelRatio || 1, maxDpr)*osc, w = innerWidth*px, h = innerHeight*px;
  const k = Math.min(1, Math.sqrt(lvCfg.maxP/(w*h)));
  W = Math.max(320, Math.round(w*k/2)*2);
  Hh = Math.max(180, Math.round(h*k/2)*2);
  const c = R.domElement;
  if (c.width != W || c.height != Hh) R.setSize(W, Hh, false);
  if (only === 1) return;
  C.aspect = innerWidth/innerHeight;
  P.size(Math.round(W*scale/2)*2, Math.round(Hh*scale/2)*2, W, Hh);
  still = 0
}
cv.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  ui.error('The graphics card was reset. Load the page again to ride on.')
})
let still = 0;
addEventListener('resize', () => {
  clearTimeout(size.t);
  size.t = setTimeout(() => {
    lv = -1;
    top = 0;
    quality();
    if (gms) pick(gms)
  }, 120)
})
// ------------------------------------------------------------------ input: keyboard, mouse, gamepad
const key = {},
  look = {
    yaw:0,pitch:0,ty:0,tp:0,py:0,pp:0,gx:0,gy:0,idle:9,back:0,raw:0,
    zero() {this.yaw = this.pitch = this.ty = this.tp = this.py = this.pp = this.gx = this.gy = this.back = 0}
  },
  A = (...k) => k.some(x => key[x]) ? 1 : 0
const GAMEK = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyE','KeyQ','KeyR','KeyF','KeyM','KeyC','KeyV'])
// ---- Sector Select & Jump Practice Presets ----
const Z_ = t => K.zone(t) || { a: K.START, b: K.START + 20 };
const SECTORS = [
  { id:'full',    cat:'sector', name:'Full Course',       sub:'3.4 KM · Sunrise to Lake Gate',     s:K.START,                 v:0  },
  { id:'T2',      cat:'sector', name:'Sector 2 · Cliffs', sub:'Tower 2 · Twin Ruin Gaps',          s:Z_('T2').b + 2,          v:8  },
  { id:'T3',      cat:'sector', name:'Sector 3 · Sky',    sub:'Tower 3 · Sky Stairs & Spine',      s:Z_('T3').b + 2,          v:10 },
  { id:'T4',      cat:'sector', name:'Sector 4 · Leap',   sub:'Tower 4 · Great Leap & Pines',      s:Z_('T4').b + 2,          v:16 },
  { id:'T5',      cat:'sector', name:'Sector 5 · Valley', sub:'Tower 5 · Mist Ridge & Gate',       s:Z_('T5').b + 2,          v:12 },
  { id:'gap1b',   cat:'jump',   name:'Gap 1B Practice',   sub:'10 m Cliffside Jump',               s:Z_('cliffRun1b').a + 2,  v:16 },
  { id:'gap2',    cat:'jump',   name:'Gap 2 Practice',    sub:'17 m Sky Stairs Canyon Jump',       s:Z_('bottom').a + 4,      v:19 },
  { id:'leap',    cat:'jump',   name:'The Great Leap',    sub:'50 m+ Signature Hairpin Leap',      s:Z_('runup').a + 4,       v:19 },
  { id:'gap2b',   cat:'jump',   name:'Gap 2B Practice',   sub:'13 m Timber Ramp Jump',             s:Z_('pineFlat').a + 2,    v:18 },
  { id:'gap3',    cat:'jump',   name:'River Gap Practice',sub:'12 m Lake Approach Jump',           s:Z_('lakeSweep').b - 22,  v:17 }
];
let activeSector = SECTORS[0], runTopSpeed = 0, slowFactor = 1;
const fx2d = makeOverlay();
const CAM_MODES = ['chase','close','fpv'], CAM_NAMES = {chase:'CHASE CAM',close:'ACTION CAM',fpv:'HELMET POV'};
function cycleCam() {
  const cur = opt('cam', 'chase');
  const next = CAM_MODES[(CAM_MODES.indexOf(cur) + 1) % CAM_MODES.length];
  ui.set?.('cam', next);
  ui.toast?.(CAM_NAMES[next]);
  snap = 1;
}
addEventListener('keydown', e => {
  if (st.mode == 'play') {
    if (GAMEK.has(e.code)) e.preventDefault();
    if (e.code == 'Escape' && !e.repeat && !REAL) {
      e.preventDefault();
      pause();
      return
    }
    if (e.code == 'KeyR' && !e.repeat && !ride.done) {
      if (activeSector && activeSector.id !== 'full') {
        ride.reset(activeSector.s, activeSector.v);
        mods.crash?.stop?.();
        look.zero();
        ui.toast?.('RETRY · ' + activeSector.name.toUpperCase());
      } else {
        ride.respawn(1);
      }
      snap = 1
    }
    if (e.code == 'KeyV' && !e.repeat) {
      e.preventDefault();
      enterPhoto();
      return
    }
    if (e.code == 'KeyC' && !e.repeat) {
      cycleCam();
    }
    if (e.code == 'KeyF' && !e.repeat) {
      ui.set?.('full', !(document.fullscreenElement || document.webkitFullscreenElement));
    }
    if (e.code == 'KeyM' && !e.repeat) {
      const curV = +opt('volume', .8);
      if (curV > .01) {
        key._prevVol = curV;
        ui.set?.('volume', 0);
      } else {
        ui.set?.('volume', key._prevVol || .8);
      }
    }
  }
  if (!e.repeat) key[e.code] = 1
})
addEventListener('keyup', e => {key[e.code] = 0});
addEventListener('blur', () => {
  for (const k in key) key[k] = 0;
  if (st.mode == 'play' && !TEST && !REAL) pause()
})
// the hand itself: no acceleration, no cut-off flicks, nothing that catches up later
addEventListener('mousemove', e => {
  if (st.mode != 'play' || (!document.pointerLockElement && !TEST)) return;
  const k = (look.raw ? .0021 : .0019)*(+opt('sens', 1) || 1), m = look.raw ? 4000 : 600, x = e.movementX, y = e.movementY;
  if (x || y) {
    look.ty = cl(look.ty+cl(x, -m, m)*k, -3.0, 3.0);
    look.tp = cl(look.tp-cl(y, -m, m)*k*(opt('invertY', false) ? -1 : 1), -.62, .62);
    look.idle = look.back = 0
  }
})
if (!REAL)
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && st.mode == 'play' && !TEST && performance.now()-lockAt > 400) pause()
  })
cv.addEventListener('click', () => {
  if (st.mode == 'play' && !document.pointerLockElement) lock()
});
addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || ui.touchMode) return;
  if (st.mode == 'play' && !document.pointerLockElement) lock()
})
let lockAt = 0, lockN = 0, canRaw = 1, again = 0
// raw counts of the mouse (without the acceleration of the system) where the browser can give them, otherwise the plain lock. Chrome refuses any lock for about a second after Esc: then once more later
// paused while the browser was still thinking: give the mouse back
const take = () => {
  const n = ++lockN, raw = canRaw;
  let p;
  const no = e => {
    if (st.mode != 'play') return;
    if (raw && e?.name == 'NotSupportedError') {
      canRaw = 0;
      take()
    } else if (n == lockN) relock()
  };
  try{p = raw ? cv.requestPointerLock({unadjustedMovement:true}) : cv.requestPointerLock()}catch(e){return no(e)}
  if (p?.then)
    p.then(() => {
      look.raw = raw;
      if (st.mode != 'play') document.exitPointerLock?.()
    }, no)
  else look.raw = 0
}
const lock = () => {
    if (TEST || navigator.webdriver || ui.touchMode) return;
    lockAt = performance.now();
    again = 0;
    take()
  },
  relock = () => {
    clearTimeout(relock.t);
    if (again) return;
    relock.t = setTimeout(() => {
      if (st.mode == 'play' && !document.pointerLockElement && !document.hidden && !navigator.webdriver && !again) {
        again = 1;
        take()
      }
    }, 1450)
  }
let gpPrev = []
function input(dt) {
  const i = ride.inp;
  let gx = 0, gb = 0, gp = 0, gj = 0, gn = 0, gw = 0, gh = 0, gs = 0;
  const g = navigator.getGamepads ? [...navigator.getGamepads()].find(x => x && x.mapping == 'standard') : null
  if (g) {
    const d = (v,z=.14) => Math.abs(v) < z ? 0 : (v-Math.sign(v)*z)/(1-z);
    gx = d(g.axes[0]);
    gn = -d(g.axes[1], .3);
    gp = g.buttons[7].value > .1;
    gb = g.buttons[6].value > .1;
    gj = g.buttons[0].pressed;
    gh = g.buttons[2].pressed;
    gs = g.buttons[1].pressed;
    const lx = d(g.axes[2]), ly = d(g.axes[3]);
    look.gx += (lx-look.gx)*ez(16, dt);
    look.gy += (ly-look.gy)*ez(16, dt);
    if (Math.abs(look.gx)+Math.abs(look.gy) > .004) {
      look.ty = cl(look.ty+look.gx*2.4*dt, -3, 3);
      look.tp = cl(look.tp-look.gy*1.6*dt, -.62, .62);
      look.idle = look.back = 0
    }
    if (g.buttons[9].pressed && !gpPrev[9] && st.mode == 'play' && !REAL) pause();
    if (g.buttons[4]?.pressed && !gpPrev[4] && st.mode == 'play') cycleCam();
    if (g.buttons[3].pressed && !gpPrev[3] && st.mode == 'play' && !ride.done) {
      ride.respawn(1);
      snap = 1
    }
    gpPrev = g.buttons.map(b => b.pressed)
  }
  const tc = ui.touch || {};
  i.steer = cl(A('KeyD', 'ArrowRight')-A('KeyA', 'ArrowLeft')+gx+(tc.steer || 0), -1, 1);
  const dn = A('KeyS', 'ArrowDown') || gb || tc.brake;
  const autoGas = ui.touchMode && opt('autogas', true) && st.mode == 'play' && !r.crash && !ride.done;
  const up = A('KeyW', 'ArrowUp') || gp || tc.pedal || (autoGas && !dn);
  i.pedal = up ? 1 : 0;
  i.brake = dn ? 1 : 0;
  i.jump = A('Space') || gj || tc.jump ? 1 : 0;
  i.nose = r.air ? cl((A('KeyS', 'ArrowDown')-A('KeyW', 'ArrowUp'))+(tc.brake ? 1 : 0)-(tc.pedal ? 1 : 0)+(-gn), -1, 1) : 0;
  i.nohand = A('ShiftLeft', 'ShiftRight') || gh || tc.nohand ? 1 : 0;
  i.superman = A('KeyE') || gs || tc.superman ? 1 : 0;
  i.whip = A('KeyQ') || gw || tc.whip ? 1 : 0
}
// ------------------------------------------------------------------ events of the ride
let snap = 1
const TRICK_PTS = { whip: [300, 'WHIP'], nohand: [450, 'NO HANDS'], superman: [600, 'SUPERMAN'] };
const ZONE_CALLS = {
  firstStairs:  ['SUNRISE DESCENT', 'SECTOR 1 · 3.4 KM'],
  eagleSweepA:  ['EAGLE RIDGE', 'HIGH-SPEED S-CURVES'],
  kick1:        ['GAP 1', '7.5 M STONE GAP'],
  kick1b:       ['GAP 1B', '10 M CLIFF JUMP'],
  ruinA:        ['ANCIENT RUINS', 'WATCH FOR TREES'],
  skyStair:     ['SKY STAIRS', 'EXTREME DROP'],
  kick2:        ['GAP 2', '17 M CANYON JUMP'],
  dragonSpineA: ['DRAGON SPINE', 'ALPINE FLOW'],
  runup:        ['THE GREAT LEAP', 'HOLD SPACE AT THE EDGE'],
  pineChute:    ['PINE CHUTE', 'STEEP FOREST DROP'],
  kick2b:       ['GAP 2B', '13 M TIMBER JUMP'],
  valleyStairs: ['VALLEY STAIRS', 'FINAL DESCENT'],
  mistRun:      ['MIST RIDGE', 'TEMPLE CURVES'],
  kick3:        ['RIVER GAP', '12 M LAKE JUMP'],
  finalStraight:['FINAL STRAIGHT', 'FULL GAS TO THE GATE']
};
let ghost = null, runScore = 0, comboPts = 0, comboMult = 0, comboT = 0, comboLabel = '', lastZoneTag = '';
let runSplits = {}, bestSplits = (() => { try { return JSON.parse(localStorage.getItem('wall.splits')) || {} } catch (e) { return {} } })();
function addCombo(pts, label) {
  comboPts += pts;
  comboMult = Math.min(8, comboMult + 1);
  comboT = 4.2;
  comboLabel = label;
  ui.combo?.({ pts: comboPts, mult: comboMult, label, pct: 1, state: 'active' });
}
function bankCombo() {
  if (comboPts <= 0) return;
  const gained = Math.round(comboPts * Math.max(1, comboMult));
  runScore += gained;
  ui.score?.(runScore, gained);
  if (runScore >= 5000) unlockBadge('style');
  ui.combo?.({ pts: gained, mult: comboMult, label: 'BANKED +' + gained, pct: 0, state: 'bank' });
  comboPts = 0; comboMult = 0; comboT = 0; comboLabel = '';
}
function resetRunStats() {
  runScore = 0; comboPts = 0; comboMult = 0; comboT = 0; comboLabel = '';
  lastZoneTag = ''; runSplits = {}; runTopSpeed = 0; slowFactor = 1;
  ui.score?.(0, 0);
  ui.combo?.(null);
}
function event(n,f,d) {
  snd?.event?.(n, f, d);
  mods.life?.event?.(n, f, d, r);
  mods.wall?.event?.(n, f, d, r);
  mods.towers?.event?.(n, f, d, r);
  mods.loose?.event?.(n, f, d, r);
  if (n == 'jump' && d == 'pop') ui.did('jump');
  if (n == 'trick') {
    if (d == 'whip') ui.did('whip');
    const tp = TRICK_PTS[d];
    if (tp && st.mode == 'play') addCombo(tp[0], tp[1]);
  }
  if (n == 'smash' && st.mode == 'play') addCombo(150, 'SMASH');
  if (n == 'tower' && st.mode == 'play' && d && d != 'T1' && d != 'T6') {
    runSplits[d] = ride.time;
    const prev = bestSplits[d];
    const delta = prev !== undefined ? (ride.time - prev) : null;
    ui.split?.(d, ride.time, delta);
  }
  if (n == 'land' && ride.big && d.d > 50) ui.did('leap');
  if (n == 'start') mods.crash?.stop?.();
  if (n == 'land' && st.mode == 'play') {
    if (d.t > .75 && d.d > 9) {
      _a.set(r.x, r.y+2.4, r.z).project(C);
      ui.jump(d.d, _a.z < 1 ? {x:(_a.x*.5+.5)*innerWidth,y:(.5-_a.y*.5)*innerHeight-innerHeight*.06} : {});
    }
    if (d.d > 6.5 && f < .85) {
      if (d.d >= 40) unlockBadge('sky');
      const airPts = Math.round(d.d * 18) + (ride.big && d.d > 40 ? 1500 : 0);
      addCombo(airPts, ride.big && d.d > 40 ? 'GREAT LEAP' : d.d >= 18 ? 'MEGA AIR' : 'BIG AIR');
    } else if (comboPts > 0) {
      comboT = Math.max(comboT, 2.2);
    }
  }
  if (n == 'crash') {
    fade = 0;
    if (comboPts > 0) {
      ui.combo?.({ pts: 0, mult: 0, label: 'WIPED OUT', pct: 0, state: 'wipe' });
      comboPts = 0; comboMult = 0; comboT = 0; comboLabel = '';
    }
    mods.crash?.start?.(r, f, d)
  }
  if (n == 'respawn') {
    mods.crash?.stop?.();
    look.zero();
    snap = 1;
    veil = 1
  }
  if (n == 'land') kick += cl(f, 0, 1)*1.1;
  if (n == 'hit') kick += f*.5;
  if (n == 'finish') finish()
}
let kick = 0, kv = 0, veil = 0, fade = 0, endT = 0
function finish() {
  if (ride.run && !endT) {
    bankCombo();
    endT = .001;
  }
}
function ended() {
  bankCombo();
  mode('end');
  document.exitPointerLock?.();
  const isFull = !activeSector || activeSector.id === 'full';
  if (isFull && ride.falls === 0) unlockBadge('clean');
  if (isFull && ride.time <= 175) unlockBadge('gold');
  if (runScore >= 5000) unlockBadge('style');
  const res = ui.finish({
    time:ride.time,jump:ride.best,falls:ride.falls,score:runScore,
    topSpeed:runTopSpeed,practice:!isFull ? activeSector.name : '',badges:[...badges]
  });
  if (isFull) {
    if (res?.record || !Object.keys(bestSplits).length) {
      bestSplits = { ...bestSplits, ...runSplits };
      try { localStorage.setItem('wall.splits', JSON.stringify(bestSplits)) } catch (e) {}
    }
    ghost?.finish?.(ride.time, !!res?.record);
  }
}
// ------------------------------------------------------------------ Mid-Air Photo Mode (Freeze + Free Orbit + HD PNG Capture)
const photo = { on: false, yaw: 0, pitch: .18, dist: 4.4, fov: 62, roll: 0, yOff: 1.05, hud: true, drag: false, lx: 0, ly: 0 };
function applyPhotoCam() {
  const tx = r.x, ty = r.y + photo.yOff, tz = r.z;
  const cp = Math.cos(photo.pitch);
  const cx = tx - Math.sin(photo.yaw) * cp * photo.dist;
  const cy = ty + Math.sin(photo.pitch) * photo.dist;
  const cz = tz + Math.cos(photo.yaw) * cp * photo.dist;
  C.position.set(cx, cy, cz);
  C.up.set(0, 1, 0);
  C.lookAt(tx, ty, tz);
  C.rotateZ(photo.roll * Math.PI / 180);
  if (Math.abs(C.fov - photo.fov) > .01) { C.fov = photo.fov; C.updateProjectionMatrix(); }
  still = 0;
}
function enterPhoto() {
  if (st.mode !== 'play' && st.mode !== 'pause') return;
  photo.on = true;
  photo.yaw = r.h + .58;
  photo.pitch = .22;
  photo.dist = 4.6;
  photo.fov = 58;
  photo.roll = 0;
  photo.yOff = 1.05;
  photo.hud = true;
  mods.rider?.setFpv?.(false);
  document.exitPointerLock?.();
  mode('photo');
  ui.show('photo');
  ui.syncPhoto?.(photo);
  applyPhotoCam();
}
function exitPhoto() {
  if (!photo.on) return;
  photo.on = false;
  snap = 1;
  resume();
  ui.show('play');
}
function capturePhoto() {
  applyPhotoCam();
  for (const k in mods) if (k != 'life') mods[k].update?.(U.uT.value, 0, st);
  P.fresh = true;
  R.info.reset();
  P.render();
  try {
    const url = cv.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `dragon-ridge-photo-${Date.now()}.png`;
    document.body.append(a);
    a.click();
    a.remove();
    ui.toast?.('HD PHOTO SAVED');
  } catch (e) { console.warn('photo capture', e); }
}
cv.addEventListener('pointerdown', e => {
  if (!photo.on) return;
  photo.drag = true; photo.lx = e.clientX; photo.ly = e.clientY;
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
});
cv.addEventListener('pointermove', e => {
  if (!photo.on || !photo.drag) return;
  const dx = e.clientX - photo.lx, dy = e.clientY - photo.ly;
  photo.lx = e.clientX; photo.ly = e.clientY;
  photo.yaw += dx * .007;
  photo.pitch = cl(photo.pitch + dy * .006, -.45, 1.15);
  applyPhotoCam();
});
const stopPhotoDrag = () => { photo.drag = false; };
cv.addEventListener('pointerup', stopPhotoDrag);
cv.addEventListener('pointercancel', stopPhotoDrag);
cv.addEventListener('wheel', e => {
  if (!photo.on) return;
  e.preventDefault();
  photo.dist = cl(photo.dist + e.deltaY * .004, 1.6, 14);
  ui.syncPhoto?.(photo);
  applyPhotoCam();
}, { passive: false });

// ------------------------------------------------------------------ Mini-Challenges & Badges
const BADGE_DEFS = [
  ['clean', 'CLEAN DESCENT', 'Finish full 3.4 KM with 0 falls'],
  ['speed', 'SPEED DEMON',   'Hit 85+ KM/H on the ridge'],
  ['sky',   'SKY WALKER',    'Land a massive 40 m+ jump'],
  ['style', 'STYLE MASTER',  'Score 5,000+ style pts in a run'],
  ['gold',  'GOLD LEGEND',   'Beat Gold medal time (2:55)']
];
let badges = new Set((() => { try { return JSON.parse(localStorage.getItem('wall.badges')) || [] } catch (e) { return [] } })());
function unlockBadge(id) {
  if (badges.has(id)) return;
  const def = BADGE_DEFS.find(b => b[0] === id);
  if (!def) return;
  badges.add(id);
  try { localStorage.setItem('wall.badges', JSON.stringify([...badges])) } catch (e) {}
  ui.badge?.(def[1], def[2], [...badges]);
}


// ------------------------------------------------------------------ modes
function mode(m) {
  st.mode = r.mode = m;
  still = 0;
  document.documentElement.dataset.mode = m;
  if (m != 'play') document.documentElement.classList.remove('in-air');
  if (m == 'play') snd?.resume?.(); else if (m == 'pause') snd?.pause?.()
}
function play(sectorId) {
  if (sectorId !== undefined) {
    activeSector = SECTORS.find(s => s.id === sectorId) || SECTORS[0];
  }
  try{snd?.start?.()}catch(e){
    snd = null;
    console.warn('sound', e.message)
  }
  ride.start();
  if (activeSector && activeSector.id !== 'full') {
    ride.reset(activeSector.s, activeSector.v);
    ui.setPractice?.(activeSector.name);
  } else {
    ui.setPractice?.('');
  }
  resetRunStats();
  ghost?.start?.();
  endT = 0;
  hintId = null;
  kick = 0;
  look.zero();
  snap = 1;
  mode('play');
  lock()
}
function pause() {
  if (st.mode != 'play') return;
  mode('pause');
  if (!REAL) {
    ui.show('pause');
    document.exitPointerLock?.()
  }
}
function resume() {
  for (const k in key) key[k] = 0;
  mode('play');
  lock();
  last = 0
}
function menu() {
  mode('menu');
  mods.crash?.stop?.();
  endT = 0;
  ride.reset(K.START, 0);
  ride.run = 0;
  snap = 1;
  snd?.resume?.()
}
Object.assign(ui.on, {
  play:() => play('full'),
  resume,
  restart:() => play(),
  sector:(id) => play(id),
  menu:() => { activeSector = SECTORS[0]; ui.setPractice?.(''); menu(); },
  pause,
  photo:() => enterPhoto(),
  photoExit:() => exitPhoto(),
  photoCapture:() => capturePhoto(),
  photoParam:(k,v) => { photo[k] = v; applyPhotoCam(); },
  runCard:(d) => exportRunCard(d),
  medal:k => snd?.ui?.(k),
  respawn:() => {
    if (st.mode == 'play' && !ride.done) {
      ride.respawn(1);
      snap = 1
    }
  },
  touchLook:(dx,dy) => {
    if (st.mode != 'play') return;
    const k = .0048*(+opt('sens', 1) || 1);
    look.ty = cl(look.ty+dx*k, -3.0, 3.0);
    look.tp = cl(look.tp-dy*k*(opt('invertY', false) ? -1 : 1), -.62, .62);
    look.idle = look.back = 0
  },
  camCycle:() => cycleCam(),
  setting:(k,v) => {
    if (k == 'volume') snd?.volume?.(+v);
    else if (k == 'grade' || k == 'mood' || k == 'weather') applyGrade();
    else if (k == 'livery') applyLivery();
    else if (k == 'cam') { snap = 1; }
    else if (k == 'graphics' || k == 'scale') {
      if (k == 'graphics') {
        lv = -1;
        top = det = 0
      }
      quality()
    }
    still = 0
  }
})
// ------------------------------------------------------------------ camera: yours. The mouse turns it round the rider; after a pause it drifts back behind him
const cam = {p:V3(),q:V3(),h:0,g:0,y:0,d:4.6,f:66,roll:0,sh:0}, _a = V3(), _b = V3(), LO = {}
const _fpvP = V3(), _fpvF = V3();
function camera(dt) {
  if (st.mode == 'menu') {
    mods.rider?.setFpv?.(false);
    menuCam();
    return
  }
  const camMode = (r.crash || st.mode == 'end') ? 'chase' : opt('cam', 'chase');
  const isFpv = camMode == 'fpv';
  mods.rider?.setFpv?.(isFpv);
  const vel = r.crash ? cam.h : r.air ? Math.atan2(r.vx, -r.vz) : r.h, on = r.crash ? 0 : 1;
  look.idle += dt
  // the view stays exactly where the hand put it. Only after a long look aside, with the mouse left alone, it swings back behind the rider; any touch stops that
  if (ride.done) look.back = 0;
  else if (!look.back && look.idle > 2.4 && r.v > 3 && on && (Math.abs(look.ty) > .45 || Math.abs(look.tp) > .34)) look.back = .001;
  if (look.back) {
    look.back += dt;
    const k = ez(1.7*sm(0, 1, look.back), dt);
    look.ty -= look.ty*k;
    look.tp -= look.tp*k;
    if (Math.abs(look.ty)+Math.abs(look.tp) < .006) look.back = 0
  }
  // 1:1. Half of a movement in this picture, half in the next (4-8 ms), so a mouse that reports seldom does not stutter; then it is complete, there is no tail
  const wy = look.yaw;
  look.yaw = (look.ty+look.py)*.5;
  look.pitch = (look.tp+look.pp)*.5;
  look.py = look.ty;
  look.pp = look.tp;
  const turn = Math.abs(look.yaw-wy)/dt
  const sl = r.air ? Math.atan2(r.vy, Math.max(6, Math.hypot(r.vx, r.vz))) : Math.atan(K.slope(cl(r.s, 0, K.LEN-1)));
  if (snap) {
    cam.h = r.h;
    cam.g = sl;
    cam.y = r.y;
    cam.d = 4.4;
    cam.f = 66;
    cam.ox = 0
  }
  cam.h += wrap(vel-cam.h)*ez(on ? 4.6 : .6, dt);
  cam.g += (cl(sl, -.75, .3)-cam.g)*ez(on ? 2.4 : .5, dt);
  cam.y += (r.y-cam.y)*ez(r.air ? 26 : 20, dt)
  const sp = sm(4, 26, r.v);
  const isClose = camMode == 'close';
  const dTarget = isClose ? (2.65+.78*sp+(r.air ? .35 : 0)) : (4.15+1.15*sp+(r.air ? .5 : 0));
  cam.d += (dTarget-cam.d)*ez(2.6, dt);
  const fv = (+opt('fov', 72) || 72) + (C.aspect < 1 ? Math.min(14, (1 - C.aspect) * 26) : 0);
  const fTarget = Math.min(106, isFpv ? (fv+6+12*sp) : isClose ? (fv-2+14*sp) : (fv-6+13*sp));
  cam.f += (fTarget-cam.f)*ez(3.0, dt);
  if (isFpv && mods.rider?.headWorld) {
    kv += (-210*cam.sh-21*kv)*dt;
    if (kick) { kv -= kick; kick = 0; }
    cam.sh += kv*dt;
    const sk = opt('shake', true) ? 1 : 0, t = U.uT.value, rb = sk*r.rough*sm(4, 18, r.v)*.004*(r.air ? 0 : 1);
    mods.rider.headWorld(_fpvP);
    _fpvP.y += cam.sh*.22*sk;
    const fyaw = r.h + cl(look.yaw, -1.35, 1.35);
    const fpit = cl(-.12 + cam.g*.78*Math.cos(look.yaw) + cl(look.pitch, -.45, .48), -1.05, .55);
    const cp = Math.cos(fpit);
    _fpvF.set(Math.sin(fyaw)*cp, Math.sin(fpit), -Math.cos(fyaw)*cp);
    C.position.copy(_fpvP);
    _a.set(_fpvP.x+_fpvF.x*10+Math.sin(t*61)*rb, _fpvP.y+_fpvF.y*10+Math.sin(t*73+1)*rb*1.3, _fpvP.z+_fpvF.z*10);
    C.up.set(0, 1, 0);
    C.lookAt(_a);
    cam.roll += (-r.lean*.28*Math.cos(look.yaw)-cam.roll)*ez(8, dt);
    C.rotateZ(cam.roll);
    if (Math.abs(C.fov-cam.f) > .01) { C.fov = cam.f; C.updateProjectionMatrix(); }
    r.look = cl(look.yaw, -1.35, 1.35);
    if (snap) { P.fresh = true; snap = 0; }
    return;
  }
  const yaw = cam.h+look.yaw, pit = cl(-.235+cam.g*.50*Math.cos(look.yaw)+look.pitch, -1.25, .62), cp = Math.cos(pit),
    fx = Math.sin(yaw)*cp, fy = Math.sin(pit), fz = -Math.cos(yaw)*cp
  // aim over the rider's shoulder; the frame leaves room for the view
  const tx = r.x, ty = cam.y+(isClose ? 1.20 : 1.38), tz = r.z;
  let d = cam.d, x = tx-fx*d, y = ty-fy*d+.12, z = tz-fz*d
  // stay out of floor, parapets, towers: every limit fades in over some metres and the push is eased, so the eye never jumps
  const ix = x, iy = y, iz = z, up = r.y > K.axisY(cl(r.s, 0, K.LEN-.2))-3   // up: the rider is on the wall, not beside it far below. Measured where he is: on steep stairs the wall behind him is metres higher
  for (let n = 0;n < 2;n++) {
    const L = K.locate(x, z, r.s, LO);
    if (L && Math.abs(L.t) < 9 && L.s > 0 && L.s < K.LEN-.2) {
      const s = L.s, ay = K.axisY(s), sd = L.t < 0 ? -1 : 1, hw = K.half(s, sd);
      let k = 0;
      for (const w of K.TOWERS) k = Math.max(k, sm(w.s0-9, w.s0-1.6, s)*(1-sm(w.s1+1, w.s1+8, s)))
      let at = Math.abs(L.t);
      if (k > 0 && r.y < ay+6) {
        const m = mix(5.6, 1.05, k);
        if (at > m) {
          const p = K.at(s, sd*m);
          x = p.x;
          z = p.z;
          at = m
        }
        y = mix(y, Math.min(y, ay+Math.min(3.15, 2+Math.sqrt(2.25-Math.min(at, 1.4)**2))), k)
      }
      if (up) {
        const m = mix(.62, 2.3, sm(hw-1.6, hw+.1, at)*(1-k));
        y = mix(Math.max(y, ay+m), y, r.air ? sm(hw+.3, hw+1.8, at) : 0)
      }
    }
    const gy = K.terrain(x, z);
    if (gy > -900 && !(L && Math.abs(L.t) < 4 && up)) y = Math.max(y, gy+.7)
  }
  for (const o of K.OBST)
    if (o.kind == 'tree') {
      const a = x-o.x, b = z-o.z, e = Math.hypot(a, b) || 1, m = o.r+.75;
      if (e < m) {
        x += a/e*(m-e);
        z += b/e*(m-e)
      }
    }
  {
    const e = snap ? 1 : ez(16+22*turn, dt);
    cam.px = mix(cam.px || 0, x-ix, e);
    cam.py = mix(cam.py || 0, y-iy, e);
    cam.pz = mix(cam.pz || 0, z-iz, e);
    x = ix+cam.px;
    y = iy+cam.py;
    z = iz+cam.pz
  }
  // and never through the paving, however fast the look
  if (up) {
    const L = K.locate(x, z, r.s, LO);
    if (L && L.s > 0 && L.s < K.LEN-.2) {
      const at = Math.abs(L.t), hw = K.half(L.s, L.t < 0 ? -1 : 1);
      if (at < hw+.2) y = mix(Math.max(y, K.axisY(L.s)+.34), y, sm(hw-.2, hw+.2, at))
    }
  }
  // damped spring for bumps and landings, small by design
  kv += (-210*cam.sh-21*kv)*dt;
  if (kick) {
    kv -= kick;
    kick = 0
  }
  cam.sh += kv*dt;
  const sk = opt('shake', true) ? 1 : 0;
  y += cam.sh*.55*sk
  const t = U.uT.value, rb = sk*r.rough*sm(4, 18, r.v)*.0045*(r.air ? 0 : 1);
  C.position.set(x, y, z);
  _b.set(tx+(x-tx)*0, ty+.05, tz);
  _a.set(tx+fx*8+Math.sin(t*61)*rb, ty+fy*8+Math.sin(t*73+1)*rb*1.4, tz+fz*8);
  C.up.set(0, 1, 0);
  C.lookAt(_a);
  cam.roll += (-r.lean*(isClose ? .16 : .10)*Math.cos(look.yaw)-cam.roll)*ez(5, dt);
  C.rotateZ(cam.roll);
  if (Math.abs(C.fov-cam.f) > .01) {
    C.fov = cam.f;
    C.updateProjectionMatrix()
  }
  r.look = look.yaw;
  if (snap) {
    P.fresh = true;
    snap = 0
  }
}
// menu: a calm hand-held view past the rider along Dragon Ridge, the same view as the picture behind the loading line (assets/ui/menu.webp)
export const MENU = {s:21.6,t:-.9,y:1.9,yaw:-3,pitch:-8,fov:52}
function menuCam() {
  const a = U.uT.value-8, w = 1-Math.exp(-a*.4), o = K.at(MENU.s, MENU.t+.16*Math.sin(a*.21)*w), d = Math.PI/180;
  C.position.set(o.x, K.axisY(MENU.s)+MENU.y+.05*Math.sin(a*.33)*w, o.z);
  C.rotation.set(MENU.pitch*d+.006*Math.sin(a*.27)*w, -(o.h+MENU.yaw*d+.014*Math.sin(a*.17)*w), 0, 'YXZ');
  const f = C.aspect < 1.5 ? MENU.fov*1.5/C.aspect : MENU.fov;
  if (Math.abs(C.fov-f) > .01) {
    C.fov = f;
    C.updateProjectionMatrix()
  }
  if (snap) {
    P.fresh = true;
    snap = 0
  }
}
// ------------------------------------------------------------------ rider placement
const D = {}, qa = new T.Quaternion, qb = new T.Quaternion, AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1), PIV = .55
function place(dt) {
  const o = mods.rider?.root;
  st.rider.set(r.x, r.y, r.z);
  if (!o) return;
  drawPose(ride, D);
  qa.setFromAxisAngle(AY, -D.h);
  qb.setFromAxisAngle(AX, D.pitch);
  qa.multiply(qb);
  qb.setFromAxisAngle(AZ, -D.lean);
  if (!r.crash || !mods.crash) {
    o.quaternion.copy(qa).multiply(qb);
    o.position.set(D.x, D.y, D.z);
    if (r.air) {
      const k = PIV;
      _a.set(0, k, 0).applyQuaternion(o.quaternion);
      o.position.y += k-_a.y;
      o.position.x -= _a.x*.9;
      o.position.z -= _a.z*.9
    }
    mods.rider.pose(r, dt)
  }
  o.updateMatrixWorld(true)
}
// ------------------------------------------------------------------ frame
let last = 0
function sim(dt) {
  if (st.mode == 'play') {
    if (Q.has('bot'))
      pilot(ride, dt, {leap:Q.get('leap') !== '0',tricks:Q.has('tricks')});
    else input(dt);
    if (ride.done) ride.inp.jump = 0;
    if (ride.done && ride.r.s > K.FINISH+14) ride.inp.brake = 1;
    ride.update(dt);
    if (endT) {
      endT += dt;
      look.ty += dt*.16;
      if (endT > (TEST && !Q.has('fin') ? 0 : 2.6)) ended()
    }
  } else if (st.mode == 'end') {
    Object.assign(ride.inp, {pedal:0,steer:0,jump:0,brake:1});
    ride.update(dt);
    look.ty += dt*.10
  }
  st.s = r.s;
  st.mode = r.mode;
  U.uRd.value.set(r.x, r.y, r.z, st.mode == 'menu' ? .2 : cl(.35+r.v*.05, 0, 1.4));
  place(dt);
  camera(dt);
  for (const k in mods) mods[k].update?.(U.uT.value, dt, st);
  snd?.update?.(dt, st)
  let ex = 1, tw = 0;
  for (const w of K.TOWERS)
    if (st.s > w.s0 && st.s < w.s1) tw = Math.min(sm(w.s0-1, w.s0+4, st.s), 1-sm(w.s1-6, w.s1, st.s));
  ex = 1+.55*tw;
  expo += (ex-expo)*ez(3.2, dt);
  veil *= Math.exp(-5*dt);
  const dark = r.crash ? 1-sm(.95, 1.22, r.crashT) : 1;
  P.exp = BASE*expo*moodExp;
  P.fin.uniforms.uFade.value = Math.min(dark, 1-veil*.9);
  ghost?.update?.(ride.time, r, st.mode, opt('ghost', true) && (!activeSector || activeSector.id === 'full'));
  if (st.mode == 'play') {
    if (comboPts > 0 && !r.air) {
      comboT -= dt;
      if (comboT <= 0) bankCombo();
      else ui.combo?.({ pts: comboPts, mult: comboMult, label: comboLabel, pct: cl(comboT / 4.2, 0, 1), state: 'active' });
    }
    const zNow = K.zoneAt(cl(st.s, 0, K.LEN - .1));
    if (zNow?.tag && zNow.tag !== lastZoneTag) {
      lastZoneTag = zNow.tag;
      const call = ZONE_CALLS[zNow.tag];
      if (call) ui.zone?.(call[0], call[1]);
    }
    const gp = ghost?.pos;
    ui.hud({
      t:ride.time,v:r.v,p:(st.s-K.START)/(K.FINISH-K.START),x:r.x,z:r.z,h:r.h,
      gx:gp?.active ? gp.x : undefined, gz:gp?.active ? gp.z : undefined, gPers:!!gp?.personal,
      air:!!r.air,airT:r.air?r.airT:0,lean:r.lean,ch:ride.ch,brk:ride.inp.brake>.2,ped:ride.inp.pedal>.2
    });
    ui.charge(ride.ch);
    document.documentElement.classList.toggle('in-air', !!r.air);
    hints(dt)
  }
}
let expo = 1;
const BASE = 1
function hints() {
  if (Q.has('bot') && !Q.has('hints')) return;
  const n = x => K.zone(x);
  let h = null
  if (r.s < K.START+16 && r.v < 5 && !(ui.touchMode && opt('autogas', true))) h = 'pedal';
  else {
    if (r.v > 6) ui.did('pedal');
    if (Math.abs(r.lean) > .12) {
      ui.leant = (ui.leant || 0)+1;
      if (ui.leant > 50) ui.did('lean')
    }
    if (r.brake > .4 && r.v > 4) ui.did('brake')
    const g = K.GAPS.find(g => r.s > g.a-62 && r.s < g.a);
    if (g) h = 'jump';
    else if (r.s < K.START+75) h = 'lean'; else if (r.s > n('sweep1').a-46 && r.s < n('sweep1').a+20 && r.v > 13) h = 'brake'
    if (r.s > n('runup').a-8 && r.s < K.LEAP.s0+6) h = 'leap';
    if (r.air && r.hgt > 5 && r.airT > .5 && h != 'leap') h = 'whip'
  }
  if (h != hintId) {
    hintId = h;
    if (h == 'leap')
      ui.hint('leap', ui.touchMode ? 'Straight on for the great leap. Hold JUMP' : 'Straight on for the great leap. Hold [Space]');
    else ui.hint(h)
  }
}
let hintId = null
function step(dt) {
  U.uT.value += dt;
  sim(dt);
  R.info.reset();
  P.render()
}
let fpsAcc = 0, fpsCnt = 0;
function loop(n) {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  const raw = last ? (n-last)/1000 : 1/60;
  last = n;
  if (raw > 0 && raw < .5) {
    fpsAcc += raw;
    fpsCnt++;
    if (fpsAcc >= .35) {
      ui.fps?.(fpsCnt / fpsAcc, st.q, st.auto);
      fpsAcc = 0;
      fpsCnt = 0;
    }
  }
  const dt = cl(raw, 1/240, .05);
  if (st.mode == 'pause' || st.mode == 'photo') {
    if (st.mode == 'photo') {
      const mSpd = 1.8 * dt;
      if (key.KeyA || key.ArrowLeft)  { photo.yaw -= mSpd; applyPhotoCam(); }
      if (key.KeyD || key.ArrowRight) { photo.yaw += mSpd; applyPhotoCam(); }
      if (key.KeyW || key.ArrowUp)    { photo.dist = cl(photo.dist - 4 * dt, 1.6, 14); applyPhotoCam(); }
      if (key.KeyS || key.ArrowDown)  { photo.dist = cl(photo.dist + 4 * dt, 1.6, 14); applyPhotoCam(); }
      if (key.KeyQ)                   { photo.yOff = cl(photo.yOff - 1.4 * dt, .3, 2.5); applyPhotoCam(); }
      if (key.KeyE)                   { photo.yOff = cl(photo.yOff + 1.4 * dt, .3, 2.5); applyPhotoCam(); }
    }
    fx2d.update(dt, { mode: st.mode });
    if (++still > 40) return;
    for (const k in mods)
      if (k != 'life') mods[k].update?.(U.uT.value, 0, st);
    R.info.reset();
    P.render();
    return
  }
  // Smooth Big Air Cinematic Slow-Mo (0.55x at peak of huge jumps/tricks when enabled)
  const wantSlow = st.mode == 'play' && opt('slowmo', true) && r.air && !r.crash && r.hgt > 5.0 && r.airT > .32 && (ride.big || r.trick > .35 || r.hgt > 8.5);
  slowFactor += ((wantSlow ? .55 : 1) - slowFactor) * ez(wantSlow ? 7 : 10, dt);
  const simDt = dt * slowFactor;
  if (st.mode == 'play') {
    const kmh = Math.abs(r.v) * 3.6;
    if (kmh > runTopSpeed) {
      runTopSpeed = kmh;
      if (kmh >= 85) unlockBadge('speed');
    }
  }
  const t = performance.now();
  timer(() => step(simDt));
  fx2d.update(dt, {
    mode: st.mode,
    speedKmh: Math.abs(r.v) * 3.6,
    weather: opt('weather', 'clear'),
    speedFx: opt('speedfx', true),
    slow: cl((1 - slowFactor) / .45, 0, 1)
  });
  jms += (performance.now()-t-jms)*.08;
  tune(raw)
}
// automatic quality. While loading the card is timed once (pick), so a slow computer starts at its own step and not at the top. Then real frame times are watched second by second.
// Two different brakes: the graphics card (then fewer pixels help) and the processor (then only fewer things help). gms = ms the card needs for a picture, where the browser tells it; jms = ms of our own code
const F = {t:0,n:0,bad:0,ok:0,up:-1e9,wait:0}, X = R.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
let gms = 0, jms = 0, tq = null, ts = 0, tn = 0
function timer(f) {
  const g = R.getContext();
  if (tq && ts == 2 && g.getQueryParameter(tq, g.QUERY_RESULT_AVAILABLE)) {
    if (!g.getParameter(X.GPU_DISJOINT_EXT)) {
      const v = g.getQueryParameter(tq, g.QUERY_RESULT)/1e6;
      gms = gms ? gms+(v-gms)*.3 : v
    }
    g.deleteQuery(tq);
    tq = null
  }
  if (!X || !st.auto || tq || ++tn%7) return f();
  tq = g.createQuery();
  ts = 1;
  g.beginQuery(X.TIME_ELAPSED_EXT, tq);
  f();
  g.endQuery(X.TIME_ELAPSED_EXT);
  ts = 2
}
// the first step whose cost fits into the time of one picture
const want = () => vs > 12 ? vs*.86 : 14   // ms a picture may take: a little less than one beat of the screen; a faster screen gets at least 70 pictures a second
function pick(ms) {
  const c = ms/STEPS[lv][3];
  let i = STEPS.findIndex((a,k) => k >= first() && c*a[3] <= want());
  if (i < 0) i = STEPS.length-1;
  if (i == lv) return 0;
  gms *= STEPS[i][3]/STEPS[lv][3];
  lv = i;
  quality();
  return 1
}
async function bench() {
  if (!st.auto || (TEST && !Q.has('bench'))) return;
  const o = K.at(K.START+6, 0), m = st.mode;
  C.position.set(o.x, K.axisY(K.START+6)+2, o.z);
  C.rotation.set(-.2, -o.h, 0, 'YXZ');
  C.fov = 72;
  C.updateProjectionMatrix();
  C.updateMatrixWorld();
  const w0 = want(), g = R.getContext();
  let A = null, no = 0;
  for (let k = 0;k < 5;k++) {
    for (let i = 0;i < 2;i++) P.render();
    await P.idle();
    let j = 1e9, v = 1e9, c = 0;
    for (let q = 0;q < 2;q++) {
      const n = 4, t = performance.now();
      for (let i = 0;i < n;i++) P.render();
      j = Math.min(j, (performance.now()-t)/n);
      await P.idle();
      v = Math.min(v, (performance.now()-t)/n)
    }
    if (X) {
      const q = g.createQuery();
      g.beginQuery(X.TIME_ELAPSED_EXT, q);
      P.render();
      g.endQuery(X.TIME_ELAPSED_EXT);
      await P.idle();
      for (let i = 0;i < 60 && !g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE);i++) await new Promise(r => setTimeout(r, 5));
      if (g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) c = g.getQueryParameter(q, g.QUERY_RESULT)/1e6;
      g.deleteQuery(q)
    }
    // only clear evidence lowers anything: when neither the card nor our code is slow, the computer was busy with something else
    c = Math.min(c || v, v);
    gms = c;
    jms = j;
    console.log('bench', STEPS[lv].join(' '), st.q, 'picture', v.toFixed(1), 'ms, card', c.toFixed(1), 'ms, code', j.toFixed(1), 'ms');
    if (v < w0*1.15 || (X && c < w0 && j < w0*.5)) break
    const w = v > w0*2 ? 3 : 2, cut = () => {
        if (QI.indexOf(st.q) >= w) return 0;
        det = w;
        quality();
        return 1
      },
      less = () => {
        const l = lv;
        if (no || !pick(c)) return 0;
        A = {l,v,k:STEPS[lv][3]/STEPS[l][3]};
        return 1
      }
    // fewer pixels have not made it faster: back to the sharp picture
    if (A && v > A.v*(.4+.6*A.k)) {
      lv = A.l;
      A = null;
      no = 1;
      quality();
      if (cut()) continue;
      break
    }
    A = null
    if (v < j*1.5 ? cut() || less() : less() || cut()) continue;
    break
  }
// the picture takes as long as our own code: the processor is the brake, fewer pixels would only blur the view
}
function tune(dt) {
  if (!st.auto || (st.mode != 'play' && st.mode != 'menu') || dt > .25) return;
  if (F.wait > 0) {
    F.wait -= dt;
    return
  }
  const lim = Math.max(15.2, vs*1.22)/1000;
  F.n++;
  F.t += dt;
  if (dt > lim) F.bad++;
  if (F.t < 1) return
  // the card waits for the processor
  const avg = F.t/F.n, b = F.bad/F.n;
  F.n = F.t = F.bad = 0;
  const now = performance.now(), cpu = jms > avg*620 || (gms > 0 && gms < avg*600)
  if (b > .25 && cpu) {
    const q = QI.indexOf(st.q);
    if (q < 3) {
      det = q+1;
      F.ok = 0;
      F.wait = .5;
      quality()
    }
  }
  else if (b > .25 && lv < STEPS.length-1) {
    if (now-F.up < 45000) top = lv+1;
    F.ok = 0;
    F.wait = .5;
    if (!(gms > 0 && avg > lim*1.15 && pick(gms))) {
      lv++;
      quality()
    }
  }
  else if (b < .03 && st.mode == 'menu' && (vs > 12 || avg < lim*.74)) {
    if (++F.ok > 2 && (lv > Math.max(top, first()) || det)) {
      F.ok = 0;
      F.up = now;
      F.wait = .5;
      if (det) {
        if (jms < avg*300) det--
      } else {
        const c = gms/STEPS[lv][3];
        let i = lv-1;
        while (gms > 0 && i > Math.max(top, first()) && c*STEPS[i-1][3] < want()*.92) i--;
        lv = i
      }
      quality()
    }
  } else F.ok = 0
// upwards only in the menu: a change of size costs one long picture
}
// ------------------------------------------------------------------ loading in stages
const LIST = (Q.get('m') || 'terrain,wall,towers,forest,plants,rider,life,loose,crash').split(','),
  WORDS = {
    terrain:'Raising the mountains',wall:'Laying bricks',towers:'Lighting the lanterns',
    forest:'Growing the forest',plants:'Planting grass between the stones',rider:'Pumping up the tyres',
    life:'Waking the birds',loose:'Picking persimmons',crash:'Checking the helmet',shader:'Letting the mist in'
  }
const WT = {terrain:3,wall:4,towers:3,forest:4,plants:2,rider:3,life:1,loose:.5,crash:.5,shader:5}
let lost = 0, got = 0, word = '';
const tot = LIST.reduce((a,k) => a+(WT[k] || 1), WT.shader), prog = (w,k) => {
  got += w;
  word = WORDS[k] || word;
  ui.load(Math.min(.99, got/tot), WORDS[k])
}
export const G = {T,S,C,P,R,U,K,mods,st,ride,r,step,play,pause,resume,menu,cam,look,key,pilot,quality,ui,get tune() {return{lv,det,gms,jms,vs,top}},snap() {snap = 1}};
window.G = G
const mark = n => console.log('mark', n, Math.round(performance.now())+'ms');
// the menu opens with small copies of the pictures; the full ones come afterwards, one by one (tex.js). Low graphics: half size is all a small picture can show, and it spares the card 300 MB
let SH = null, shm = -1
function sharp() {
  if (!window.READY || SH || Q.get('sharp') === '0') return;
  if (IS_MOB && P.lite > 1 && !Q.has('tmax')) return;
  const m = +Q.get('tmax') || (IS_MOB ? 1024 : (P.lite > 1 ? 1024 : 0));
  if (shm == 0 || shm > 0 && m && m <= shm) return;
  shm = m;
  SH = sharpen({R,max:m});
  G.sharp = SH;
  SH.then(n => {
    SH = null;
    mark('sharp '+(m || 'full'));
    sharp();
    return n
  })
}
// what lies on the graphics card the page need not keep a second time: decoded pictures and the points of things that never change (400 MB and more; a small computer would start to swap)
function release() {
  const E = new Set;
  let n = 0, m = 0;
  const tex = t => {
      const b = t?.isTexture && t.source.data;
      if (b instanceof ImageBitmap && b.width && R.properties?.get?.(t)?.__webglTexture && !E.has(b)) {
        E.add(b);
        m += b.width*b.height*4
      }
    },
    uni = o => {
      for (const k in o) tex(o[k]?.value)
    }
  const at = a => {
    const d = a && (a.isInterleavedBufferAttribute ? a.data : a);
    if (!d?.array || d.usage != T.StaticDrawUsage || d.array.byteLength < 65536 || !R.attrs?.get?.(a)) return;
    n += d.array.byteLength;
    d.array = new d.array.constructor(0)
  }
  S.traverse(o => {
    for (const t of[o.material,o.userData?.dm,o.customDepthMaterial].flat())
      if (t) {
        uni(t.uniforms);
        uni(t.userData?.uni);
        for (const k in t) tex(t[k])
      }
    const g = o.geometry;
    if (g && !g.userData.keep) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      for (const k in g.attributes) at(g.attributes[k]);
      at(g.index)
    }
  });
  uni(U);
  for (const b of E) b.close();
  console.log('released', Math.round(n/1e6), 'MB of points,', Math.round(m/1e6), 'MB of pictures')
}
// then every pass of the picture once, so the first real frame does not stand still
async function boot() {
  mark('boot');
  {
    const L = [];
    let l = 0;
    const f = n => {
      if (window.READY) return;
      if (l) L.push(n-l);
      l = n;
      if (L.length > 8) vs = cl([...L].sort((a,b) => a-b)[L.length*.2|0], 4, 17);
      requestAnimationFrame(f)
    };
    requestAnimationFrame(f)
  }
  quality();
  const post = P.post().then(async() => {
    const go = async f => {
      f();
      await P.idle()
    };
    await go(() => {
      for (const f of P.early) f()
    });
    for (const f of[
      () => P.sky.env(P),() => P.pass(P.res, P.geo, {tM:P.main.texture}),() => P.pass(P.ao, P.rA),() => P.pass(P.vol, P.rV),
      () => P.sky.render(P),() => P.pass(P.comp, P.rC, {tC:P.geo.textures[0],tA:P.rA.texture,tVo:P.rV.texture}),
      () => P.pass(P.taa, P.h1, {tC:P.rC.texture,tH:P.h0.textures[0],tHV:P.h0.textures[1],tSD:P.sky.dist()}),
      () => {
        P.pass(P.dn, P.B[0][0], {tC:P.h0.textures[0]});
        P.pass(P.up, P.B[0][1], {tC:P.B[0][0].texture,tL:P.B[1][0].texture})
      }
    ]) await go(f)
  });
  ui.load(.02, WORDS.terrain)
  const jobs = [];
  let seen = 0;
  const NJ = 250,
    iv = setInterval(() => {
      const d = Math.min(1, (P.done || 0)/Math.max(NJ, P.todo || 0));
      if (d > seen) {
        got += WT.shader*(d-seen);
        seen = d;
        ui.load(Math.min(.99, got/tot), parts ? WORDS.shader : word)
      }
    }, 80);
  let parts = 0;
  word = WORDS.terrain
  const ctx = {T,R,P,Q,S,C,K,mods,ride,event:(n,f,d) => snd?.event?.(n, f, d)},
    one = async n => {
      const[k,f=k] = n.split(':'), t = performance.now();
      try{
        const b = await(await mod(f)).build(ctx);
        mods[k] = b;
        if (b.root) {
          S.add(b.root);
          S.updateMatrixWorld(true);
          jobs.push(P.queue(b.root))
        }
        console.log('built', n, Math.round(performance.now()-t)+'ms')
      }catch(e){
        console.warn('module '+k+': '+(e.stack || e.message).slice(0, 400));
        if (!TEST && ['terrain','wall','rider'].includes(k)) {
          lost = 1;
          ui.error('A part of the game did not arrive. Check the connection and load the page again.', {title:'Loading stopped.'})
        }
      }
      prog(WT[k] || 1, k)
    }
  // three things start at once: the terrain (the others stand on it), the wall in its worker, the rider
  const has = k => LIST.includes(k);
  if (has('terrain') && has('wall') && !Q.has('wallpre')) import('./wall.js').then(m => m.early());
  const rd = has('rider') && one('rider');
  if (has('terrain')) await one('terrain');
  await Promise.all([rd,...LIST.filter(k => k != 'terrain' && k != 'crash' && k != 'rider').map(one)]);
  if (LIST.includes('crash')) await one('crash')
  mark('parts');
  if (mods.rider?.root) Pipe.mov.push(mods.rider.root, ...(mods.rider.moving || []))
  if (+Q.get('s')) {ride.reset(+Q.get('s'), +Q.get('v') || 8)} else ride.reset(K.START, 0);
  place(0);
  menuCam();
  C.updateMatrixWorld();
  S.updateMatrixWorld(true)
  parts = 1;
  ui.load(Math.min(.99, got/tot), WORDS.shader);
  jobs.push(P.queue(S));
  const L = (await Promise.all(jobs)).flat();
  await post;
  console.log('shader jobs', P.todo);
  clearInterval(iv);
  mark('shaders')
  {
    let t = performance.now();
    for (const o of L) {
      try{P.prime(o)}catch(e){console.warn(e.message)}
      if (performance.now()-t > 10) {
        await new Promise(q => setTimeout(q));
        t = performance.now()
      }
    }
  }
  mark('first draw');
  applyLivery();
  applyGrade();
  try { ghost = makeGhost({ K, P }); G.ghost = ghost; } catch (e) { console.warn('ghost', e.message); }
  await P.warmFx();
  await P.warm(S);
  mark('warm')
  U.uT.value = 8;
  for (const a of[1.57,3.1,-1.57]) {
    const o = K.at(K.START-4, 0);
    C.position.set(o.x, K.axisY(K.START)+2.2, o.z);
    C.rotation.set(-.2, -(o.h+a), 0, 'YXZ');
    C.fov = 70;
    C.updateProjectionMatrix();
    C.updateMatrixWorld();
    for (const k in mods) mods[k].update?.(8, 1/60, st);
    P.fresh = true;
    P.render();
    await P.idle()
  }
  await bench();
  snap = 1;
  for (let i = 0;i < 3;i++) {
    step(1/60);
    await new Promise(q => setTimeout(q))
  }
  // 1500 objects that never move
  for (const k of['terrain','wall','towers','forest'])
    if (mods[k]?.root) mods[k].root.updateMatrixWorld = () => {}
  release();
  if (lost) return;
  mark('menu');
  ui.initV8?.({ sectors: SECTORS.map(s => ({ id:s.id, cat:s.cat, name:s.name, sub:s.sub })), badgeDefs: BADGE_DEFS, badges: [...badges] });
  ui.load(1);
  mode('menu');
  window.READY = true;
  if (!Q.has('man')) requestAnimationFrame(loop);
  Promise.resolve(ui.ready()).then(() => {
    if (Q.has('bot') && !Q.has('man')) {
      play();
      ui.show('play')
    }
  })
  import('./sound.js').then(async m => {
    const s = m.makeSound(K);
    await s.load?.();
    snd = s;
    if (ride.run) s.start?.(); else s.prepare?.();
    snd.volume?.(+opt('volume', .8));
    G.snd = snd
  }).catch(e => console.warn('sound', e.message)).then(sharp)
}
boot().catch(e => {
  ui.error('Something went wrong while loading: '+e.message);
  console.error(e)
})
