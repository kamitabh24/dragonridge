// THE INTERFACE. Plain DOM over the canvas, no three.js. Page skeleton, first paint and the loading animation are in index.html (window.__L), the look is in css/ui.css
//
//   import {makeUI} from './ui.js'
//   const ui=makeUI({towers:[...]})              towers (optional): their places on the way down, 0 = start, 1 = gate
//   ui.load(.3,'Growing the forest')             how much of the WORK is done, 0..1. What the player sees is time: the line in index.html counts the bytes of every fetch by itself, guesses how long the rest takes and rides evenly. The words may be left out
//   ui.ready()                                   the bike rolls to the end of the line, then the menu opens. Returns a promise
//   ui.show('load'|'menu'|'play'|'pause'|'end')  ui.screen = the current one. Safe to repeat
//   ui.hud({t:seconds, v:metres per second, p:0..1 of the way})        every frame; touches the page only when a shown value changes
//   ui.jump(38,{x,y,note})                       "38 m" that rises and fades beside the rider; x,y = css pixels of the rider's shoulders (optional). "Longest yet" is added by itself; note = another second line
//   ui.hint('pedal')  ui.hint('my','Hold [F] to fly')  ui.hint(null)   one hint at a time, texts in HINTS; false when the player has already learnt it (kept between visits)
//   ui.did('pedal')                              learnt: the hint goes and never comes back
//   ui.charge(0..1)                              the arc while Space is held, 0 hides it
//   ui.finish({time,jump,falls,medals:{gold,silver,bronze}})           fills and opens the end screen, keeps the records (ui.records={time,jump}). best and record may be passed to override
//   ui.on.medal=(name)=>{}                       called at the moment the medal lights up (1.3 s after finish()), for a sound: 'gold'|'silver'|'bronze'
//   ui.error('text',{title,buttons:[[label,fn]]})
//   ui.settings                                  live values (see DEFAULTS), saved by themselves. ui.set(key,value) changes one from code
//   ui.on.{play,resume,restart,menu,pause}=()=>{}   ui.on.setting=(key,value)=>{}   ui.on.fullscreen=()=>{} (without it the page goes full screen by itself)
// After play/resume/restart the screen turns to 'play', after menu to 'menu', by itself: return false from the handler to do it later with ui.show().
// play, restart and menu change the place, so the picture dips to dark first: the handler is called .2 s after the key, at the dark moment, and the picture comes back over .45 s after two drawn frames. Browsers still accept pointer lock and sound then (the key press counts for seconds).
// If the game flies its camera over instead of cutting, set ui.dip=false: only the words fade and the handler is called at once, inside the key press. resume is always called at once.
// In 'play' the interface listens only for pause: Esc, P, Start on the gamepad, lost pointer lock, hidden or blurred window (ui.autoPause=false switches the last three off).
// Browser facts: Esc takes the pointer lock away without telling the page (handled: it pauses); after that Chrome refuses a new lock for about 1.3 s, so when requestPointerLock() fails on resume, ask again on the next click.
export const HINTS = {                              // [X] is drawn as a key; [1] gamepad, [2] mobile touch
  pedal:['Hold [W] to pedal','Hold [RT] to pedal','Hold PEDAL to ride'],
  lean:['Steer with [A] [D]','Steer with the left stick','Tap ◀ ▶ or swipe left to steer'],
  brake:['Hold [S] to brake','Hold [LT] to brake','Hold BRAKE to slow down'],
  jump:['Hold [Space] and let go at the edge','Hold [A] and let go at the edge','Hold JUMP and release at the edge'],
  whip:['[A] [D] in the air to whip','Left stick in the air to whip','Tap NO HANDS or SUPERMAN in air'],
  back:['[R] takes you back to the last tower','[Y] takes you back to the last tower','Tap ↺ to retry from last tower']
}
export const CONTROLS = [                           // keys by their code, so other keyboard layouts show their own letters
  [
    'On the ridge',
    [
      [['KeyW','ArrowUp'],'Pedal'],[['KeyS','ArrowDown'],'Brake'],
      [['KeyA','KeyD','ArrowLeft','ArrowRight'],'Lean and turn'],
      [['Space'],'Hold, let go to jump','Longer hold, higher jump']
    ]
  ],
  ['In the air',[[['KeyA','KeyD','KeyQ'],'Whip'],[['KeyW','KeyS'],'Nose down, nose up'],[['ShiftLeft'],'No hands'],[['KeyE'],'Superman']]],
  ['Any time',[[['KeyC'],'Camera view'],[['KeyV'],'Photo mode'],[['Mouse'],'Look around'],[['KeyR'],'Retry / Last tower'],[['KeyF'],'Full screen'],[['KeyM'],'Mute audio'],[['Escape'],'Pause']]]
]
export const PAD = [
  ['RT','Pedal'],['LT','Brake'],['Left stick','Lean'],['A','Jump'],['X','No hands'],['B','Superman'],
  ['LB','Camera view'],['Right stick','Look'],['Y','Last tower'],['Start','Pause']
]
export const DEFAULTS = {graphics:'auto',mood:'sunrise',weather:'clear',livery:'red',grade:'hyperreal',cam:'chase',controls:'auto',mobSteer:'buttons',autogas:true,scale:1,volume:.8,sens:1,invertY:false,fov:72,shake:true,slowmo:true,speedfx:true,ghost:true,speed:true,fps:true}
const pct = v => Math.round(v*100)+'%'
export const SETTINGS = [                           // o = choice, r = [min,max,step], nothing = on/off
  {k:'graphics',t:'Graphics quality',cat:'graphics',o:[['low','Low'],['medium','Med'],['high','High'],['auto','Auto']]},
  {k:'mood',t:'Time of day',cat:'graphics',o:[['sunrise','Sunrise'],['sunset','Sunset'],['dawn','Dawn'],['noon','Noon']]},
  {k:'weather',t:'Weather',cat:'graphics',o:[['clear','Clear'],['gusts','Gusts'],['rain','Rain']]},
  {k:'livery',t:'Bike & rider livery',cat:'graphics',o:[['red','Red'],['carbon','Carbon'],['white','White'],['gold','Gold'],['cobalt','Cobalt']]},
  {k:'grade',t:'Color grade',cat:'graphics',o:[['hyperreal','Hyperreal'],['cinema','Cinema'],['original','Original']]},
  {k:'scale',t:'Resolution scale',cat:'graphics',r:[.5,1,.05],f:pct,late:1},
  {k:'full',t:'Full screen',cat:'graphics'},
  {k:'cam',t:'Camera view (C)',cat:'controls',o:[['chase','Chase'],['close','Action'],['fpv','Helmet']]},
  {k:'controls',t:'Control mode',cat:'controls',o:[['auto','Auto'],['keyboard','Keyboard'],['touch','Touch']]},
  {k:'mobSteer',t:'Mobile steering',cat:'controls',o:[['buttons','Buttons'],['stick','Joystick'],['tilt','Tilt Gyro']]},
  {k:'autogas',t:'Mobile auto-gas',cat:'controls'},
  {k:'sens',t:'Mouse sensitivity',cat:'controls',r:[.2,3,.1],f:v => v.toFixed(1)},
  {k:'invertY',t:'Invert Y axis',cat:'controls'},
  {k:'fov',t:'Field of view',cat:'controls',r:[60,95,1],f:v => v+'°'},
  {k:'shake',t:'Camera shake',cat:'controls'},
  {k:'slowmo',t:'Big air slow-mo',cat:'controls'},
  {k:'speedfx',t:'Speed wind lines',cat:'audio'},
  {k:'volume',t:'Master volume',cat:'audio',r:[0,1,.05],f:pct},
  {k:'ghost',t:'Ghost rider',cat:'audio'},
  {k:'speed',t:'Speedometer HUD',cat:'audio'},
  {k:'fps',t:'FPS & quality badge',cat:'audio'}
]
const GFX_INFO = {
  low:    'Max FPS · Light 1024px shadows & streamlined foliage',
  medium: 'Balanced 60 FPS · Crisp detail, mist & smooth draw distance',
  high:   'Ultra visuals · 2048px shadows, full forest & volumetric clouds',
  auto:   'Smart real-time GPU/CPU tuning for smooth framerate'
}
const SETTING_SECS = [
  ['graphics', 'Graphics & Display'],
  ['controls', 'Controls & Camera'],
  ['audio',    'Audio & HUD']
]
export const MEDALS = {gold:175,silver:215,bronze:280}
const TOWERS = [0,.1387,.3423,.5354,.8104,1]        // (sm-START)/(FINISH-START) of track.js (3.4 KM)

const D = document, H = D.documentElement, L = window.__L
const store = {
  get(k) {
    try{return JSON.parse(localStorage.getItem('wall.'+k))}catch(e){return null}
  },
  set(k,v) {
    try{localStorage.setItem('wall.'+k, JSON.stringify(v))}catch(e){}
  }
}
export const clock = (t,d=2) => {
  const k = 10**d, c = Math.floor(Math.max(0, t)*k+1e-4), s = Math.floor(c/k);
  return Math.floor(s/60)+':'+String(s%60).padStart(2, '0')+(d ? '.'+String(c%k).padStart(d, '0') : '')
}
const el = (tag,cls,...kids) => {
  const e = D.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e
}
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches
// ---- drawings of keys
const ARROW = {ArrowUp:0,ArrowRight:90,ArrowDown:180,ArrowLeft:270}, NAME = {ShiftLeft:'Shift',Escape:'Esc'}
let layout = null
const letter = c => {
  if (c.length == 4 && c.startsWith('Key')) {
    const g = layout?.get(c);
    return(g && /^[a-z]$/i.test(g) ? g : c[3]).toUpperCase()
  }
  return NAME[c] || c
}
function key(c) {
  const e = el('kbd', 'k'+(c == 'Space' ? ' wide' : ''));
  e.dataset.c = c
  if (c in ARROW)
    e.innerHTML = `<svg viewBox="0 0 16 16" style="transform:rotate(${ARROW[c]}deg)"><path d="M8 13V3.4M3.9 7.4 8 3.2l4.1 4.2"/></svg>`
  else if (c == 'Mouse') {
    e.className = 'mouse';
    e.innerHTML = '<svg viewBox="0 0 22 32"><rect x="1.2" y="1.2" width="19.6" height="29.6" rx="9.8"/><path d="M11 7v5.4"/></svg>'
  }
  else e.textContent = letter(c)
  return e
}
const PADS = /^(RT|LT|A|B|X|Y|Start)$/, SAME = {Space:'A',W:'RT',S:'LT',Shift:'X',E:'B',R:'Y',Esc:'Start'}
const rich = (s,pad) => s.split(/(\[[^\]]+\])/).filter(Boolean).map(x => {
  if (x[0] != '[') return x;
  x = x.slice(1, -1);
  if (pad && !PADS.test(x)) x = SAME[x] || x;
  if (pad && PADS.test(x)) return el('kbd', 'k pad', x);
  return key(/^[A-Z]$/.test(x) ? 'Key'+x : x)
})

export function makeUI({towers=TOWERS,totalKm=3.4,map=null}={}) {
  const UI = D.getElementById('ui'), home = D.getElementById('home'), on = {}
  let S = 'load', P = '', busy = 0, tPause = 0, opener = null, pad = false, going = 0
  // ---- settings
  const settings = {...DEFAULTS}, saved = store.get('settings') || {}
  if (saved.graphics === 'tiny') saved.graphics = 'low';
  for (const q of SETTINGS) {
    const v = saved[q.k];
    if (q.k == 'full' || v === undefined) continue;
    if (q.o ? q.o.some(o => o[0] === v) : q.r ? (typeof v == 'number' && v >= q.r[0] && v <= q.r[1]) : typeof v == 'boolean') settings[q.k] = v
  }
  const isFull = () => !!(D.fullscreenElement || D.webkitFullscreenElement)
  const full = () => {
    if (on.fullscreen) return on.fullscreen(!isFull());
    try{
      if (isFull()) (D.exitFullscreen || D.webkitExitFullscreen).call(D)
      else {
        const r = (H.requestFullscreen || H.webkitRequestFullscreen)?.call(H, {navigationUI:'hide'});
        r?.then?.(() => navigator.keyboard?.lock?.(['Escape'])).catch(() => {})
      }
    }catch(e){}
  // with the key lock Esc pauses instead of leaving full screen
  }
  const lateT = {}
  const set = (k,v,q=SETTINGS.find(x => x.k == k)) => {
    if (k == 'full') {
      if (v != isFull()) full();
      return
    }
    if (settings[k] === v) return;
    settings[k] = v;
    store.set('settings', settings);
    paint(k)
    if (k == 'speed') H.classList.toggle('nospeed', !v)
    if (k == 'fps') H.classList.toggle('nofps', !v)
    if (k == 'controls' || k == 'mobSteer' || k == 'autogas') syncTouchMode()
    if (q?.late) {
      clearTimeout(lateT[k]);
      lateT[k] = setTimeout(() => on.setting?.(k, settings[k]), 180)
    } else on.setting?.(k, v)
  }
  H.classList.toggle('nospeed', !settings.speed)
  // ---- building blocks
  const item = (t,f,cls='') => {
    const b = el('button', 'it '+cls, el('span', '', t));
    b.type = 'button';
    b.dataset.f = '';
    b.onclick = () => {
      if (performance.now() > busy) f(b)
    };
    return b
  }
  const panel = (id,t,...kids) => {
    const e = el('section', 'pn', ...(t ? [el('h2', '', t)] : []), ...kids);
    e.id = id;
    e.setAttribute('aria-label', t || id);
    e.inert = true;
    UI.append(e);
    return e
  }
  const act = (name,to) => () => {
    if (on[name]?.() !== false) show(to)
  }
  // to another place of the game: words out, dark, change, two drawn frames, picture back
  const enterMobFull = () => {
    if (!touchMode) return;
    try {
      const elR = D.documentElement;
      if (!D.fullscreenElement && !D.webkitFullscreenElement) {
        const req = elR.requestFullscreen || elR.webkitRequestFullscreen;
        if (req) Promise.resolve(req.call(elR, { navigationUI: 'hide' })).then(() => {
          try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch (_) {}
        }).catch(() => {});
      } else {
        try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch (_) {}
      }
    } catch (_) {}
  };
  const go = (name,to) => () => {
    if (going) return;
    if (to == 'play') enterMobFull();
    const f = act(name, to);
    if (to == 'play') {
      far0 = records.jump;
      far1 = 0
    }
    if (!ui.dip) return f();
    going = 1;
    H.dataset.cut = '';
    setTimeout(() => {
      try{f()}finally{
        const t = performance.now();
        let n = 0;
        const back = () => {
          if (!going) return;
          going = 0;
          delete H.dataset.cut
        };
        const w = () => {
          if (++n > 3 || performance.now()-t > 700) back(); else requestAnimationFrame(w)
        };
        requestAnimationFrame(w);
        setTimeout(back, 900)
      }
    }, 205)
  }
  const open = p => b => {
    opener = b;
    P = p;
    if (p == 'controls') drawControls();
    sync()
  }
  const close = () => {
    P = '';
    sync(opener)
  }
  // ---- main menu (in the slot under the title) and the two lines at the right
  const mn = el('nav', '', item('Play', go('play', 'play'), 'big'), item('Sectors & Practice', open('sectors')), item('Settings', open('settings')), item('Controls', open('controls')));
  mn.id = 'mn';
  mn.setAttribute('aria-label', 'Main menu');
  mn.inert = true;
  home.querySelector('.sl').append(mn)
  const ft = el('div');
  ft.id = 'ft';
  UI.append(ft)
  const pair = (a,b) => el('p', '', el('b', '', a), ' '+b)
  // the longest jump before this run and in it
  const sb = store.get('best') || {}, records = {time:+sb.time > 45 ? +sb.time : 0,jump:+sb.jump || 0,score:+sb.score || 0};
  let far0 = records.jump, far1 = 0
  let badgeList = [], badgeDefsList = [];
  const foot = () => ft.replaceChildren(...(records.time ? [pair(clock(records.time), 'best run')] : []), ...(records.score ? [pair(records.score.toLocaleString(), 'best style')] : []), ...(records.jump ? [pair(Math.round(records.jump)+' m', 'longest jump')] : []), ...(badgeDefsList.length ? [pair(badgeList.length + '/' + badgeDefsList.length, 'badges')] : []), el('p', 'dim', 'DRAGON RIDGE · 3.4 KM · PC · Mobile · Gamepad'))
  // ---- pause
  const pz = panel('pause', 'Paused', item('Resume', () => resume(), 'big'), item('Photo mode', () => on.photo?.()), item('Sectors & Practice', open('sectors')), item('Restart', go('restart', 'play')), item('Settings', open('settings')), item('Controls', open('controls')), item('Main menu', go('menu', 'menu')))
  // ---- settings (Studio Glass Panel with Categories, Filter Tabs & Live Preset Info)
  const rows = {}, paint = k => rows[k]?.()
  const list = el('div', 'st')
  const secEls = {}
  let activeTab = 'all', liveAutoTier = ''
  const gfxNote = el('p', 'gfx-note', GFX_INFO[settings.graphics] || '')
  const updateGfxNote = () => {
    const g = settings.graphics
    const base = GFX_INFO[g] || ''
    gfxNote.textContent = (g === 'auto' && liveAutoTier) ? `${base} · Active: ${liveAutoTier}` : base
  }
  for (const [ck, title] of SETTING_SECS) {
    const body = el('div', 'st-sec-body')
    const sec = el('div', 'st-sec', el('div', 'st-sec-hd', title), body)
    sec.dataset.cat = ck
    secEls[ck] = body
    list.append(sec)
  }
  for (const q of SETTINGS) {
    const lb = el('span', 'lb', q.t), box = el('div', 'row'+(q.k == 'graphics' ? ' row-gfx' : ''));
    lb.id = 'l-'+q.k;
    box.append(lb)
    if (q.o) {
      const g = el('div', 'ch'+(q.k == 'graphics' ? ' ch-gfx' : ''));
      g.setAttribute('role', 'radiogroup');
      g.setAttribute('aria-labelledby', lb.id);
      const bs = q.o.map(([v,t]) => {
        const b = el('button', '', t);
        b.type = 'button';
        b.dataset.t = t;
        b.setAttribute('role', 'radio');
        b.dataset.f = 'ch';
        b.onclick = () => {
          set(q.k, v);
          b.focus({preventScroll:true})
        };
        b._v = v;
        g.append(b);
        return b
      });
      box.append(g)
      rows[q.k] = () => {
        bs.forEach(b => {
          const s = b._v === settings[q.k];
          b.setAttribute('aria-checked', s);
          b.tabIndex = s ? 0 : -1
        })
        if (q.k === 'graphics') updateGfxNote()
      }
    }
    else if (q.r) {
      const i = el('input'), o = el('output');
      i.type = 'range';
      [i.min,i.max,i.step] = q.r;
      i.dataset.f = 'r';
      i.setAttribute('aria-labelledby', lb.id);
      i.oninput = () => set(q.k, +(+i.value).toFixed(3));
      box.append(el('div', 'rg', i, o))
      rows[q.k] = () => {
        const v = settings[q.k];
        i.value = v;
        i.style.setProperty('--v', (v-q.r[0])/(q.r[1]-q.r[0]));
        o.textContent = q.f(v);
        i.setAttribute('aria-valuetext', o.textContent)
      }
    }
    else {
      const w = el('span', '', ''), b = el('button', 'sw', w, el('i'));
      b.type = 'button';
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-labelledby', lb.id);
      b.dataset.f = 'sw';
      const val = () => q.k == 'full' ? isFull() : settings[q.k];
      b.onclick = () => set(q.k, !val());
      b._val = val;
      b._set = v => set(q.k, v);
      box.append(b);
      box.addEventListener('click', e => {
        if (e.target == lb || e.target == box) b.click()
      })
      rows[q.k] = () => {
        const v = val();
        b.setAttribute('aria-checked', v);
        w.textContent = v ? 'On' : 'Off'
      }
    }
    const targetSec = secEls[q.cat] || list
    targetSec.append(box)
    if (q.k === 'graphics') targetSec.append(gfxNote)
  }
  const tabsBar = el('div', 'st-tabs')
  const tabDefs = [['all','All'],['graphics','Graphics'],['controls','Controls'],['audio','Audio & HUD']]
  const tabBtns = tabDefs.map(([k, lbl]) => {
    const b = el('button', 'st-tab'+(k === 'all' ? ' on' : ''), lbl)
    b.type = 'button'
    b.onclick = () => {
      activeTab = k
      tabBtns.forEach(x => x.classList.toggle('on', x === b))
      for (const sec of list.querySelectorAll('.st-sec')) {
        sec.classList.toggle('off', !(k === 'all' || sec.dataset.cat === k))
      }
      fit()
    }
    tabsBar.append(b)
    return b
  })
  const paintAll = () => Object.values(rows).forEach(f => f());
  paintAll();
  H.classList.toggle('nospeed', !settings.speed);
  H.classList.toggle('nofps', !settings.fps);
  for (const e of['fullscreenchange','webkitfullscreenchange']) D.addEventListener(e, () => paint('full'))
  const stHead = el('div', 'pn-head', el('h2', '', 'Settings'), el('span', 'pn-badge', 'DRAGON RIDGE · CONFIG'))
  panel('settings', '', stHead, tabsBar, el('div', 'rl', list), el('div', 'two', item('Back', () => close(), 'btn-back'), item('Reset defaults', () => {
    for (const k in DEFAULTS) set(k, DEFAULTS[k])
  }, 'btn-reset')))
  // ---- controls: keys light up when pressed
  const ct = el('div', 'ct'), pl = el('div', 'pl')
  function drawControls() {
    ct.replaceChildren(...CONTROLS.map(([t,r]) => el('div', '', el('h3', '', t), ...r.map(([k,s,n]) => el('div', 'cr', el('div', 'ks', ...k.map(key)), el('p', '', s, ...(n ? [el('small', '', n)] : [])))))))
    const TOUCH_LEG = [['◀ ▶ / Left Swipe','Steer'],['Right Swipe','Look around'],['PEDAL / BRAKE','Speed'],['HOLD JUMP','Charge & jump'],['NO HANDS / SUPERMAN','Air tricks']];
    pl.replaceChildren(
      el('h3', '', 'Gamepad'),
      el('div', 'pr', ...PAD.map(([k,s]) => el('span', '', PADS.test(k) ? el('kbd', 'k pad', k) : el('b', '', k), ' '+s))),
      el('h3', 'tc-h3', 'Mobile / Touch'),
      el('div', 'pr', ...TOUCH_LEG.map(([k,s]) => el('span', '', el('b', '', k), ' '+s)))
    )
  }
  drawControls();
  panel('controls', 'Controls', el('div', 'rl', ct, pl), el('div', 'two', item('Back', () => close())))
  navigator.keyboard?.getLayoutMap?.().then(m => {
    layout = m;
    drawControls();
    if (hc) putHint()
  }).catch(() => {})
  // ---- Sectors & Jump Practice Modal
  const secGridS = el('div', 'sec-grid'), secGridJ = el('div', 'sec-grid'), bdGrid = el('div', 'bd-grid');
  const secBody = el('div', 'rl',
    el('div', 'st-sec', el('div', 'st-sec-hd', 'Course Sectors'), secGridS),
    el('div', 'st-sec', el('div', 'st-sec-hd', 'Jump Practice (Press R for Instant Retry)'), secGridJ),
    el('div', 'st-sec', el('div', 'st-sec-hd', 'Challenge Badges'), bdGrid)
  );
  const secHead = el('div', 'pn-head', el('h2', '', 'Sectors & Practice'), el('span', 'pn-badge', '3.4 KM · 5 GAPS'));
  panel('sectors', '', secHead, secBody, el('div', 'two', item('Back', () => close(), 'btn-back')));

  // ---- Mid-Air Photo Mode Dock
  const phFov = el('input'), phFovO = el('output', '', '58°');
  phFov.type = 'range'; phFov.min = 32; phFov.max = 105; phFov.step = 1; phFov.value = 58;
  phFov.oninput = () => { const v = +phFov.value; phFovO.textContent = v + '°'; phFov.style.setProperty('--v', (v-32)/73); on.photoParam?.('fov', v); };
  const phRoll = el('input'), phRollO = el('output', '', '0°');
  phRoll.type = 'range'; phRoll.min = -35; phRoll.max = 35; phRoll.step = 1; phRoll.value = 0;
  phRoll.oninput = () => { const v = +phRoll.value; phRollO.textContent = v + '°'; phRoll.style.setProperty('--v', (v+35)/70); on.photoParam?.('roll', v); };
  const phDist = el('input'), phDistO = el('output', '', '4.6m');
  phDist.type = 'range'; phDist.min = 1.6; phDist.max = 14; phDist.step = .2; phDist.value = 4.6;
  phDist.oninput = () => { const v = +phDist.value; phDistO.textContent = v.toFixed(1) + 'm'; phDist.style.setProperty('--v', (v-1.6)/12.4); on.photoParam?.('dist', v); };
  const phHudBtn = el('button', 'ph-btn', 'Hide UI (H)'); phHudBtn.type = 'button';
  phHudBtn.onclick = () => H.classList.toggle('photo-clean');
  const phCapBtn = el('button', 'ph-btn ph-cap', 'Save HD PNG'); phCapBtn.type = 'button';
  phCapBtn.onclick = () => on.photoCapture?.();
  const phExitBtn = el('button', 'ph-btn', 'Resume (Esc)'); phExitBtn.type = 'button';
  phExitBtn.onclick = () => { H.classList.remove('photo-clean'); on.photoExit?.(); };
  const phDock = el('div', 'ph-dock',
    el('div', 'ph-head', el('b', '', 'PHOTO MODE'), el('span', '', 'Drag to Orbit · Scroll to Zoom · WASD / Q E Move')),
    el('div', 'ph-ctls',
      el('label', 'ph-ctl', el('span', '', 'FOV'), phFov, phFovO),
      el('label', 'ph-ctl', el('span', '', 'TILT'), phRoll, phRollO),
      el('label', 'ph-ctl', el('span', '', 'ZOOM'), phDist, phDistO)
    ),
    el('div', 'ph-acts', phCapBtn, phHudBtn, phExitBtn)
  );
  const phRestore = el('button', 'ph-restore', 'Show Photo UI (H)');
  phRestore.type = 'button';
  phRestore.onclick = () => H.classList.remove('photo-clean');
  const phPanel = panel('photo', '', phDock, phRestore);

  function syncPhoto(p) {
    if (!p) return;
    phFov.value = p.fov; phFovO.textContent = Math.round(p.fov) + '°'; phFov.style.setProperty('--v', (p.fov-32)/73);
    phRoll.value = p.roll; phRollO.textContent = Math.round(p.roll) + '°'; phRoll.style.setProperty('--v', (p.roll+35)/70);
    phDist.value = p.dist; phDistO.textContent = p.dist.toFixed(1) + 'm'; phDist.style.setProperty('--v', (p.dist-1.6)/12.4);
  }

  // ---- the end (with Unlocked Badges Strip & 1-Click Shareable Run Card!)
  let lastRunCard = null;
  const eT = el('div', 'et'), eS = el('p', 'es'), eM = el('div', 'md'), eR = el('div', 'er'), eB = el('div', 'eb');
  const btnCard = item('Save Run Card (PNG)', () => { if (lastRunCard) on.runCard?.(lastRunCard); }, 'btn-card');
  panel('end', '', eS, eT, eM, eR, eB, el('div', 'end-acts', item('Ride again', go('restart', 'play'), 'big'), btnCard, item('Sectors & Practice', open('sectors')), item('Main menu', go('menu', 'menu'))));
  eT.setAttribute('role', 'status')
  function finish({time=0,jump=0,falls=0,score=0,topSpeed=0,practice='',badges:bd=badgeList,medals=MEDALS,best,record}={}) {
    const isFull = !practice;
    const old = best ?? records.time, rec = isFull && (record ?? (!old || time < old)), far = Math.round(jump) > Math.round(far0);
    const oldSc = records.score || 0, newSc = score > oldSc && score > 0;
    if (rec) records.time = time;
    if (jump > records.jump) records.jump = jump;
    if (score > records.score) records.score = score;
    store.set('best', records)
    const tiers = [['bronze','Bronze'],['silver','Silver'],['gold','Gold']].map(([k,t]) => ({k,t,s:medals[k]})),
      got = isFull ? tiers.filter(m => time <= m.s).pop() : null, next = isFull ? tiers.find(m => time > m.s) : null,
      gap = next ? (Math.ceil((time-next.s)*10-1e-6)/10).toFixed(1)+' s' : ''
    const say = isFull
      ? [...(got ? [el('b', got.k, got.t)] : next ? [el('span', '', `${gap} from ${next.t.toLowerCase()}`)] : []),...(rec && old ? [el('span', '', 'New best run')] : [])]
      : [el('b', 'gold', practice), el('span', '', 'Sector Complete')];
    say.forEach((e,i) => e.style.setProperty('--i', i));
    eS.replaceChildren(...say)
    eT.replaceChildren(clock(time, 2).slice(0, -3), el('i', '', clock(time, 2).slice(-3)))
    const w = medals.bronze-medals.gold, a = medals.bronze+w*.36, b = medals.gold-w*.2, X = t => Math.min(1, Math.max(.012, (a-t)/(a-b))), x = X(time)
    const fill = el('u'), dot = el('em', got?.k || '', ...(got ? [el('s'),el('i')] : []));
    fill.style.setProperty('--x', x);
    dot.style.setProperty('--x', x)
    eM.style.display = isFull ? '' : 'none';
    eM.replaceChildren(fill, ...tiers.map(m => {
      const e = el('span', (time <= m.s ? 'got ' : '')+(m == got ? 'won '+m.k : ''), el('b', '', m.t), ' '+clock(m.s, 0));
      e.style.left = X(m.s)*100+'%';
      return e
    }), el('div', 'dt', dot))
    eR.replaceChildren(
      ...(score ? [pair(score.toLocaleString()+' pts', newSc && oldSc ? 'style score, new best' : 'style score')] : []),
      ...(topSpeed ? [pair(Math.round(topSpeed)+' km/h', 'top speed')] : []),
      pair(Math.round(jump)+' m', far && far0 ? 'longest jump, a new best' : 'longest jump'),
      pair(falls || 'No', falls == 1 ? 'fall' : 'falls'),
      ...(isFull ? (rec ? (old ? [pair(clock(old), 'before')] : []) : [pair(clock(old), 'best run')]) : []),
      ...(got && next ? [pair(gap, 'from '+next.t.toLowerCase())] : [])
    )
    const unlockedNames = (bd || []).map(id => badgeDefsList.find(d => d[0] === id)?.[1] || id.toUpperCase());
    eB.replaceChildren(...unlockedNames.map(n => el('span', 'eb-pill', '★ ' + n)));
    lastRunCard = {
      timeStr: clock(time, 2), medal: got?.k || null, score, topSpeed, jump, falls,
      badges: unlockedNames, modeLabel: isFull ? '3.4 KM FULL RUN' : practice.toUpperCase()
    };
    if (got)
      setTimeout(() => {
        if (S == 'end') on.medal?.(got.k)
      }, calm() ? 200 : 1320)
    foot();
    show('end');
    return{record:rec,medal:got?.k || null}
  }
  // ---- HUD. Every value lives in its own small contained box
  const hud = el('div');
  hud.id = 'hud';
  hud.setAttribute('aria-hidden', 'true');
  UI.append(hud)
  const tx = (p,t) => {
    const n = D.createTextNode(t);
    p.append(n);
    return n
  }
  const tb = el('b'), ti = el('i'), tN = tx(tb, '0:00'), tF = tx(ti, '.0');
  const distSpan = el('span', 'tm-dist'), distN = tx(distSpan, totalKm.toFixed(1) + ' KM');
  const tmFill = el('i', 'tm-pf'), tmProg = el('div', 'tm-prog', tmFill, ...towers.map((p, i) => {
    const d = el('s', i == towers.length - 1 ? 'gate' : '');
    d.style.left = (p * 100).toFixed(2) + '%';
    return d;
  }));
  const tmBox = el('div', 'tm', el('div', 'tm-row', tb, ti), distSpan, tmProg);
  const tmTicks = [...tmProg.querySelectorAll('s')];

  // Superbike TFT / MotoGP Skewed Linear Speedometer (NO circle — pure motorsport digital dash!)
  const spBox = el('div', 'sp');
  // 24 slanted rising LED RPM/Speed segments (white -> sunrise amber -> redline crimson)
  const spSegs = [];
  const spBar = el('div', 'sp-bar');
  for (let i = 0; i < 24; i++) {
    const seg = el('span', 'sp-seg' + (i >= 19 ? ' red' : i >= 14 ? ' amb' : ''));
    // Rising Ducati/MotoGP tach curve height: 34% on left -> 100% on right
    const hPct = Math.round(34 + Math.pow(i / 23, 1.35) * 66);
    seg.style.height = hPct + '%';
    spSegs.push(seg);
    spBar.append(seg);
  }
  const spScale = el('div', 'sp-scale', el('span', '', '0'), el('span', '', '25'), el('span', '', '50'), el('span', '', '75'), el('span', 'red', '100'));
  const vb = el('b'), vN = tx(vb, '0');
  const spTopEl = el('span', 'sp-top'), spTopN = tx(spTopEl, 'TOP 0');
  const spMeta = el('div', 'sp-meta', el('i', '', 'KM/H'), spTopEl);
  const spSpeed = el('div', 'sp-speed', vb, spMeta);
  // Angled Parallelogram Superbike Gear Block (shifts to glowing gold AIR + airtime mid-air)
  const gearEl = el('b'), gearN = tx(gearEl, '1');
  const gearSub = el('small'), gearSubN = tx(gearSub, 'GEAR');
  const spGear = el('div', 'sp-gear', gearEl, gearSub);
  const spMain = el('div', 'sp-main', spSpeed, spGear);
  // Bottom live telemetry strip: GAS bar, BRK bar, live LEAN meter
  const spGas = el('div', 'sp-ped sp-gas', el('span', '', 'GAS'), el('u', '', el('i')));
  const spBrk = el('div', 'sp-ped sp-brk', el('span', '', 'BRK'), el('u', '', el('i')));
  const leanDot = el('i', 'sp-ln-d');
  const spLean = el('div', 'sp-lean', el('span', '', 'LEAN'), el('u', '', el('s'), leanDot));
  const spFoot = el('div', 'sp-foot', spGas, spBrk, spLean);
  spBox.append(spScale, spBar, spMain, spFoot);
    // Top FPS Counter Badge (live framerate + quality tier, color-coded dot!)
  const fpsPill = el('div', 'fps-pill');
  const fpsDot = el('i', 'fps-dot');
  const fpsValEl = el('b'), fpsValN = tx(fpsValEl, '60');
  const fpsUnit = el('span', 'fps-u', 'FPS');
  const fpsQEl = el('em', 'fps-q'), fpsQN = tx(fpsQEl, 'HIGH');
  fpsPill.append(fpsDot, fpsValEl, fpsUnit, fpsQEl);
  hud.append(fpsPill, tmBox, spBox);
  const rf = el('u'), rd = el('em'), rt = el('div', 'rt', el('b'), rf, ...towers.map((p,i) => el('s', i == towers.length-1 ? 'gate' : '')), rd);
  // Forza-style 2D Top-Down Live Route Minimap (bottom-left on PC/wide screens)
  let mmDot = null, mmGh = null, mmTrail = null, mmProj = null, mmPctN = null, mmTws = [], mmLx = -99, mmLy = -99, mmLd = 999, mmGx = -99, mmGy = -99, mmGon = 0, mmGpers = false;
  if (map && map.pts && map.pts.length > 2) {
    const [x0, z0, x1, z1] = map.bounds || [-1100, -2400, 300, 50];
    const bw = Math.max(100, x1 - x0), bh = Math.max(100, z1 - z0), pad = 18;
    const sc = Math.min((156 - pad * 2) / bw, (156 - pad * 2) / bh);
    const ox = (156 - bw * sc) / 2, oz = (156 - bh * sc) / 2;
    mmProj = (x, z) => [ox + (x - x0) * sc, oz + (z - z0) * sc];
    const dPath = map.pts.map(([x, z], i) => {
      const [px, py] = mmProj(x, z);
      return (i ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
    }).join(' ');
    const twSvg = (map.towers || []).map((tw, i) => {
      const [px, py] = mmProj(tw.x, tw.z);
      const isGate = i === map.towers.length - 1;
      return `<circle class="mm-tw${isGate ? ' mm-gate' : ''}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${isGate ? 4.2 : 2.9}"/>`;
    }).join('');
    const mmBox = el('div', 'mm');
    mmBox.innerHTML =
      '<div class="mm-hd"><span>DRAGON RIDGE</span><b class="mm-pct">0%</b></div>' +
      '<svg class="mm-svg" viewBox="0 0 156 156" aria-hidden="true">' +
        `<path class="mm-bg" d="${dPath}"/>` +
        `<path class="mm-tr" d="${dPath}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>` +
        twSvg +
        '<circle class="mm-gh" cx="-40" cy="-40" r="3.8"/>' +
        '<g class="mm-me" transform="translate(78 78)"><polygon points="0,-6.5 4.8,5.2 0,2.5 -4.8,5.2"/></g>' +
      '</svg>' +
      `<div class="mm-ft"><span>${totalKm.toFixed(1)} KM COURSE</span><em>N ↑</em></div>`;
    mmTrail = mmBox.querySelector('.mm-tr');
    mmDot = mmBox.querySelector('.mm-me');
    mmGh = mmBox.querySelector('.mm-gh');
    mmPctN = mmBox.querySelector('.mm-pct').firstChild;
    mmTws = [...mmBox.querySelectorAll('.mm-tw')];
    hud.append(mmBox);
  }
  // Top-Right Style Score Pill + Live Trick Combo Meter
  const scValEl = el('b'), scValN = tx(scValEl, '0');
  const scAddEl = el('em', 'sc-add'), scAddN = tx(scAddEl, '');
  const scBox = el('div', 'sc-hud', el('span', 'sc-lbl', 'STYLE'), scValEl, scAddEl);
  const cbLblEl = el('span', 'cb-lbl'), cbLblN = tx(cbLblEl, '');
  const cbPtsEl = el('b', 'cb-pts'), cbPtsN = tx(cbPtsEl, '');
  const cbMulEl = el('em', 'cb-mul'), cbMulN = tx(cbMulEl, '');
  const cbBarEl = el('i', 'cb-bar-f');
  const cbBox = el('div', 'cb-hud', el('div', 'cb-top', cbLblEl, cbMulEl), cbPtsEl, el('div', 'cb-bar', cbBarEl));
  // Top-Center Zone Callout & Watchtower Split Banner
  const znTitleEl = el('b'), znTitleN = tx(znTitleEl, '');
  const znSubEl = el('span'), znSubN = tx(znSubEl, '');
  const znBox = el('div', 'zn-hud', znTitleEl, znSubEl);
  const spSplitEl = el('div', 'sp-split'), spSplitT = el('b'), spSplitTN = tx(spSplitT, ''), spSplitD = el('em'), spSplitDN = tx(spSplitD, '');
  spSplitEl.append(spSplitT, spSplitD);
  // Practice Mode indicator pill + Challenge Badge Achievement banner + Camera Toast
  const prPill = el('div', 'pr-pill'), prPillN = tx(prPill, '');
  const bdToast = el('div', 'bd-toast'), bdToastT = el('b'), bdToastTN = tx(bdToastT, ''), bdToastS = el('span'), bdToastSN = tx(bdToastS, '');
  bdToast.append(el('i', 'bd-star', '★'), el('div', 'bd-txt', el('small', '', 'BADGE UNLOCKED'), bdToastT, bdToastS));
  const camToast = el('div', 'cam-toast'), camToastN = tx(camToast, '');
  hud.append(rt, scBox, cbBox, znBox, spSplitEl, prPill, bdToast, camToast);
  const ticks = [...rt.querySelectorAll('s')]
  // the line of the way down stands on whole screen pixels, so that all towers look alike
  const rule = () => {
    const d = devicePixelRatio || 1, rem = parseFloat(getComputedStyle(H).fontSize) || 16, px = (v,m=1) => Math.max(m, Math.round(v*d)),
      W = px(rem*.115), odd = v => v+(v-W&1), box = odd(px(rem*1.35)), k = odd(px(rem*.74)), h = px(innerHeight*.46),
      set = (n,v) => rt.style.setProperty(n, v/d+'px');
    set('--w', W);
    set('--rw', box);
    set('--k', k);
    set('--rh', h);
    set('--ry', px(innerHeight*.24));
    set('--rr', px(innerWidth)-Math.round((innerWidth-rem*3.05)*d));
    ticks.forEach((e,i) => e.style.top = Math.round(towers[i]*(h-W))/d+'px')
  }
  rule();
  let rz = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => {
      rule();
      fit()
    })
  })
  let hT = -1, hS = -1, hV = -1, hP = -1, hVt = -1e3, hK = 0, hTop = 0, hAir = false, hBrk = false, hPed = false, lastGear = '', lastSub = '', lastLit = -1, lastLean = 999
  const getGear = k => k < 2 ? 'N' : k < 15 ? '1' : k < 27 ? '2' : k < 40 ? '3' : k < 54 ? '4' : k < 68 ? '5' : k < 82 ? '6' : '7'
  function put({t,v,p,x,z,h,gx,gz,gPers,air,airT,lean,brk,ped}) {
    if (t !== undefined) {
      const d = Math.floor(Math.max(0, t)*10+1e-4);
      if (d !== hT) {
        hT = d;
        const s = d/10|0;
        if (s !== hS) {
          hS = s;
          tN.nodeValue = (s/60|0)+':'+(s%60 < 10 ? '0' : '')+s%60
        }
        tF.nodeValue = '.'+d%10
      }
    }
    if (v !== undefined) {
      const rawK = Math.abs(v)*3.6, k = Math.round(rawK);
      const n = performance.now();
      if (k !== hV && (n - hVt > 34 || k === 0)) {
        hVt = n;
        hV = k;
        vN.nodeValue = k;
        const lit = k === 0 ? 0 : Math.min(24, Math.max(1, Math.round((rawK / 100) * 24)));
        if (lit !== lastLit) {
          lastLit = lit;
          for (let i = 0; i < 24; i++) spSegs[i].classList.toggle('on', i < lit);
        }
        spBox.classList.toggle('hot', k >= 65);
        spBox.classList.toggle('over', k >= 82);
        if (k > hTop) {
          hTop = k;
          spTopN.nodeValue = 'TOP ' + k;
        }
      }
    }
    const isAir = !!air;
    if (isAir !== hAir) {
      hAir = isAir;
      spBox.classList.toggle('inair', hAir);
    }
    const gTxt = hAir ? 'AIR' : getGear(hV < 0 ? 0 : hV);
    const sTxt = hAir ? ((airT || 0).toFixed(1) + 'S') : 'GEAR';
    if (gTxt !== lastGear) {
      lastGear = gTxt;
      gearN.nodeValue = gTxt;
    }
    if (sTxt !== lastSub) {
      lastSub = sTxt;
      gearSubN.nodeValue = sTxt;
    }
    if (brk !== undefined && !!brk !== hBrk) {
      hBrk = !!brk;
      spBrk.classList.toggle('on', hBrk);
      spBox.classList.toggle('braking', hBrk);
    }
    if (ped !== undefined && !!ped !== hPed) {
      hPed = !!ped;
      spGas.classList.toggle('on', hPed);
    }
    if (lean !== undefined) {
      const ln = Math.max(-1, Math.min(1, lean / 0.78));
      const px = Math.round(ln * 16);
      if (px !== lastLean) {
        lastLean = px;
        leanDot.style.transform = `translateX(${px}px)`;
      }
    }
    if (p !== undefined) {
      p = p < 0 ? 0 : p > 1 ? 1 : p;
      if (Math.abs(p-hP) > .0011 || (p == 1 && hP != 1) || (p == 0 && hP != 0)) {
        hP = p;
        rd.style.transform = `translateY(${p*100}%)`;
        rf.style.transform = `scaleY(${p})`;
        tmFill.style.transform = `scaleX(${p})`;
        distN.nodeValue = Math.max(0, (1 - p) * totalKm).toFixed(1) + ' KM';
        let k = 0;
        while (k < towers.length && towers[k] <= p+.001) k++;
        if (k !== hK) {
          hK = k;
          ticks.forEach((e,i) => e.classList.toggle('by', i < k));
          tmTicks.forEach((e,i) => e.classList.toggle('by', i < k));
          if (mmTws.length) mmTws.forEach((e,i) => e.classList.toggle('by', i < k))
        }
        if (mmTrail) {
          mmTrail.setAttribute('stroke-dashoffset', ((1 - p) * 100).toFixed(1));
          mmPctN.nodeValue = Math.round(p * 100) + '%';
        }
      }
    }
    if (!touchMode && mmDot && x !== undefined && z !== undefined) {
      const [px, py] = mmProj(x, z), deg = Math.round(((h || 0) * 57.2958) * .5) * 2;
      const qx = Math.round(px * 2) * .5, qy = Math.round(py * 2) * .5;
      if (qx !== mmLx || qy !== mmLy || deg !== mmLd) {
        mmLx = qx; mmLy = qy; mmLd = deg;
        mmDot.setAttribute('transform', `translate(${qx} ${qy}) rotate(${deg})`);
      }
    }
    if (!touchMode && mmGh) {
      if (gx !== undefined && gz !== undefined) {
        const [gpx, gpy] = mmProj(gx, gz), qx = Math.round(gpx * 2) * .5, qy = Math.round(gpy * 2) * .5;
        if (qx !== mmGx || qy !== mmGy) {
          mmGx = qx; mmGy = qy;
          mmGh.setAttribute('cx', qx);
          mmGh.setAttribute('cy', qy);
        }
        if (!mmGon) { mmGon = 1; mmGh.classList.add('on'); }
        if (!!gPers !== mmGpers) { mmGpers = !!gPers; mmGh.classList.toggle('pers', mmGpers); }
      } else if (mmGon) {
        mmGon = 0;
        mmGh.classList.remove('on');
      }
    }
  }
  // jump length
  const jm = el('div', 'jm'), jN = el('b'), jn = el('small');
  jm.append(jN, jn);
  hud.append(jm);
  let jA = null
  function jump(m,{x,y,note}={}) {
    const far = Math.max(far0, far1);
    note ??= far && Math.round(m) > Math.round(far) ? 'Longest yet' : '';
    if (m > far1) far1 = m;
    if (m > records.jump) {
      records.jump = m;
      store.set('best', records)
    }
    // beside the rider, never on the road in front of him
    const W = innerWidth, h = innerHeight, rem = parseFloat(getComputedStyle(H).fontSize) || 16, X = x ?? W/2, Y = y ?? h*.42, lf = X > W*.62, d = rem*7.4;
    jN.replaceChildren(String(Math.round(m)), el('i', '', 'm'));
    jn.textContent = note;
    jm.classList.toggle('lf', lf)
    if (lf) {
      jm.style.left = 'auto';
      jm.style.right = Math.max(rem*4, W-X+d)+'px'
    } else {
      jm.style.right = 'auto';
      jm.style.left = Math.min(W-rem*16, Math.max(rem*3, X+d))+'px'
    }
    jm.style.top = Math.min(h*.7, Math.max(h*.16, Y))+'px';
    jA?.cancel()
    const q = calm(), k = (o,d,s,at) => ({opacity:o,transform:q ? 'translateY(-50%)' : `translateY(calc(-50% + ${d}rem)) scale(${s})`,offset:at});
    jA = jm.animate([
      {...k(0, .9, .95, 0),easing:'cubic-bezier(.2,.7,.2,1)'},{...k(1, 0, 1, .17),easing:'linear'},
      {...k(1, -.25, 1, .7),easing:'cubic-bezier(.4,0,.8,.6)'},k(0, -.7, 1, 1)
    ], {duration:note ? 1900 : 1550})
  }
  // hints
  const ht = el('div', 'ht');
  ht.setAttribute('role', 'status');
  UI.append(ht);
  const seen = new Set(store.get('hints') || []);
  let hc = null, hx = '', hw = 0
  const putHint = () => {
    const t = hx || HINTS[hc]?.[touchMode ? 2 : pad ? 1 : 0] || '';
    ht.replaceChildren(...rich(t, pad))
  }
  function hint(id,text='') {
    if (!id) {
      hc = null;
      clearTimeout(hw);
      ht.classList.remove('on');
      return false
    }
    if (seen.has(id)) {
      if (hc == id) hint(null);
      return false
    }
    if (hc == id && hx == text) return true
    const was = ht.classList.contains('on');
    hc = id;
    hx = text;
    clearTimeout(hw);
    ht.classList.remove('on');
    hw = setTimeout(() => {
      putHint();
      ht.classList.add('on')
    }, was ? 340 : 0);
    return true
  }
  const did = id => {
    if (seen.has(id)) return;
    seen.add(id);
    store.set('hints', [...seen]);
    if (hc == id) hint(null)
  }
  // the arc under a held jump: grows from its middle to both ends
  const ch = el('div', 'ca');
  ch.innerHTML = '<svg viewBox="0 0 160 40"><defs><linearGradient id="caGrad" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#48d5ff"/><stop offset="50%" stop-color="#ffbe6b"/><stop offset="100%" stop-color="#ff4757"/></linearGradient></defs><path d="M8 33A150 150 0 0 1 152 33"/><path d="M8 33A150 150 0 0 1 152 33"/><path d="M8 33A150 150 0 0 1 152 33" pathLength="100"/></svg>';
  hud.append(ch);
  const arc = ch.querySelectorAll('path')[2];

  // ---- Pro Multi-Touch Controller (auto on phones/tablets, switchable in Settings) ----
  const detectTouch = () => matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  let touchDevice = detectTouch();
  let touchMode = false;
  const touch = { steer: 0, pedal: 0, brake: 0, jump: 0, whip: 0, nohand: 0, superman: 0, swipeSteer: 0, stickSteer: 0, tiltSteer: 0 };
  const heldTouch = new Map(); // pointerId -> action
  const tLayer = el('div');
  tLayer.id = 'touch-ctl';
  tLayer.innerHTML =
    '<div id="tc-top">' +
      '<button type="button" class="tc-mini" data-act="pause" aria-label="Pause">&#10074;&#10074;</button>' +
      '<button type="button" class="tc-mini" data-act="respawn" aria-label="Respawn at tower">&#8634;</button>' +
      '<button type="button" class="tc-mini tc-cam" data-act="cam" aria-label="Switch camera">CAM</button>' +
      '<button type="button" class="tc-mini tc-fs" data-act="full" aria-label="Full screen">&#x26F6;</button>' +
    '</div>' +
    '<div id="tc-left">' +
      '<button type="button" class="tc-pad" data-t="left" aria-label="Steer left"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></button>' +
      '<button type="button" class="tc-pad" data-t="right" aria-label="Steer right"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg></button>' +
    '</div>' +
    '<div id="tc-stick" aria-label="Analog steering joystick"><div class="tc-st-ring"></div><div class="tc-st-knob"></div></div>' +
    '<div id="tc-tilt-hud" aria-hidden="true"><span>TILT STEER</span><u><s></s><i class="tc-td"></i></u></div>' +
    '<div id="tc-air">' +
      '<button type="button" class="tc-trick" data-t="whip">WHIP</button>' +
      '<button type="button" class="tc-trick" data-t="nohand">NO HANDS</button>' +
      '<button type="button" class="tc-trick" data-t="superman">SUPERMAN</button>' +
    '</div>' +
    '<div id="tc-right">' +
      '<button type="button" class="tc-btn tc-brake" data-t="brake">BRAKE</button>' +
      '<button type="button" class="tc-btn tc-pedal" data-t="pedal"><span>PEDAL</span></button>' +
      '<button type="button" class="tc-btn tc-jump" data-t="jump">HOLD JUMP</button>' +
    '</div>' +
    '<div id="tc-rot">&#8635; Rotate sideways for console widescreen</div>';
  hud.append(tLayer);

  const stickBox = tLayer.querySelector('#tc-stick'), stickKnob = tLayer.querySelector('.tc-st-knob');
  const tiltDot = tLayer.querySelector('.tc-td'), pedalBtnSpan = tLayer.querySelector('.tc-pedal span');
  const haptic = ms => { try { navigator.vibrate?.(ms); } catch (_) {} };
  const recomputeTouch = () => {
    let l = 0, r = 0, ped = 0, brk = 0, jmp = 0, wh = 0, nh = 0, sup = 0;
    for (const a of heldTouch.values()) {
      if (a === 'left') l = 1;
      else if (a === 'right') r = 1;
      else if (a === 'pedal') ped = 1;
      else if (a === 'brake') brk = 1;
      else if (a === 'jump') jmp = 1;
      else if (a === 'whip') wh = 1;
      else if (a === 'nohand') nh = 1;
      else if (a === 'superman') sup = 1;
    }
    const smode = settings.mobSteer || 'buttons';
    const rawSteer = smode === 'stick'
      ? touch.stickSteer
      : smode === 'tilt'
        ? (touch.tiltSteer + touch.swipeSteer)
        : (r - l + touch.swipeSteer);
    touch.steer = Math.max(-1, Math.min(1, rawSteer));
    touch.pedal = ped;
    touch.brake = brk;
    touch.jump = jmp;
    touch.whip = wh;
    touch.nohand = nh;
    touch.superman = sup;
  };
  const resetTouch = () => {
    heldTouch.clear();
    touch.swipeSteer = 0;
    touch.stickSteer = 0;
    touch.tiltSteer = 0;
    if (stickKnob) stickKnob.style.transform = 'translate(0px,0px)';
    if (stickBox) stickBox.classList.remove('dn');
    tLayer.querySelectorAll('.dn').forEach(b => b.classList.remove('dn'));
    recomputeTouch();
  };

  // Gyroscope / Tilt Steering listener (Real Racing 3 style!)
  let tiltOn = false, tiltSmooth = 0;
  const onTilt = e => {
    if (!touchMode || (settings.mobSteer || 'buttons') !== 'tilt' || S !== 'play') return;
    let deg = 0;
    const ang = screen.orientation?.angle ?? window.orientation ?? 0;
    if (ang === 90) deg = (e.beta || 0);
    else if (ang === -90 || ang === 270) deg = -(e.beta || 0);
    else deg = (e.gamma || 0);
    const dz = 4.5, maxDeg = 27;
    const mag = Math.max(0, (Math.abs(deg) - dz) / (maxDeg - dz));
    const target = Math.sign(deg) * Math.min(1, mag);
    tiltSmooth += (target - tiltSmooth) * 0.28;
    touch.tiltSteer = tiltSmooth;
    if (tiltDot) tiltDot.style.transform = `translateX(${(tiltSmooth * 34).toFixed(1)}px)`;
    recomputeTouch();
  };
  const enableTilt = () => {
    if (tiltOn) return;
    const start = () => { addEventListener('deviceorientation', onTilt, { passive: true }); tiltOn = true; };
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().then(res => { if (res === 'granted') start(); }).catch(() => {});
    } else if ('DeviceOrientationEvent' in window) {
      start();
    }
  };
  const disableTilt = () => {
    if (!tiltOn) return;
    removeEventListener('deviceorientation', onTilt);
    tiltOn = false;
    tiltSmooth = 0;
    touch.tiltSteer = 0;
    recomputeTouch();
  };

  // Virtual Analog Thumb Joystick (bottom-left when mobSteer === 'stick')
  let stId = -1, stCx = 0, stCy = 0;
  if (stickBox) {
    stickBox.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (S !== 'play') return;
      stId = e.pointerId;
      const rc = stickBox.getBoundingClientRect();
      stCx = rc.left + rc.width / 2; stCy = rc.top + rc.height / 2;
      stickBox.classList.add('dn');
      try { stickBox.setPointerCapture(e.pointerId); } catch (_) {}
      const dx = Math.max(-42, Math.min(42, e.clientX - stCx));
      const dy = Math.max(-22, Math.min(22, e.clientY - stCy));
      stickKnob.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
      touch.stickSteer = Math.abs(dx) < 5 ? 0 : Math.sign(dx) * Math.min(1, (Math.abs(dx) - 5) / 37);
      recomputeTouch();
      haptic(8);
    }, { passive: false });
    stickBox.addEventListener('pointermove', e => {
      if (e.pointerId !== stId) return;
      const dx = Math.max(-42, Math.min(42, e.clientX - stCx));
      const dy = Math.max(-22, Math.min(22, e.clientY - stCy));
      stickKnob.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
      touch.stickSteer = Math.abs(dx) < 5 ? 0 : Math.sign(dx) * Math.min(1, (Math.abs(dx) - 5) / 37);
      recomputeTouch();
    }, { passive: true });
    const endSt = e => {
      if (e.pointerId !== stId) return;
      stId = -1;
      stickBox.classList.remove('dn');
      stickKnob.style.transform = 'translate(0px,0px)';
      touch.stickSteer = 0;
      recomputeTouch();
    };
    stickBox.addEventListener('pointerup', endSt);
    stickBox.addEventListener('pointercancel', endSt);
    stickBox.addEventListener('lostpointercapture', endSt);
  }

  const syncTouchMode = () => {
    const m = settings.controls || 'auto';
    touchMode = m === 'touch' ? true : m === 'keyboard' ? false : touchDevice;
    H.classList.toggle('has-touch', touchMode);
    const smode = settings.mobSteer || 'buttons';
    H.dataset.msteer = smode;
    const ag = !!settings.autogas;
    H.classList.toggle('mob-autogas', touchMode && ag);
    if (pedalBtnSpan) pedalBtnSpan.textContent = (touchMode && ag) ? 'AUTO · GAS' : 'PEDAL';
    if (touchMode && smode === 'tilt') enableTilt();
    else disableTilt();
    if (!touchMode) resetTouch();
    checkRot();
  };
  let rotTimer = 0;
  const rotEl = tLayer.querySelector('#tc-rot');
  const checkRot = () => {
    const port = innerHeight > innerWidth;
    H.classList.toggle('portrait', port);
    if (!rotEl) return;
    if (touchMode && port && S === 'play') {
      rotEl.classList.add('show');
      clearTimeout(rotTimer);
      rotTimer = setTimeout(() => rotEl.classList.remove('show'), 4500);
    } else {
      rotEl.classList.remove('show');
    }
  };
  addEventListener('orientationchange', () => setTimeout(checkRot, 220));
  addEventListener('resize', checkRot);

  // Bind multi-touch gameplay buttons
  tLayer.querySelectorAll('[data-t]').forEach(btn => {
    const actName = btn.dataset.t;
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      if (S !== 'play') return;
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      btn.classList.add('dn');
      heldTouch.set(e.pointerId, actName);
      recomputeTouch();
      haptic(actName === 'jump' ? 14 : 8);
    }, { passive: false });
    const up = e => {
      if (!heldTouch.has(e.pointerId)) return;
      heldTouch.delete(e.pointerId);
      btn.classList.remove('dn');
      recomputeTouch();
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });
  tLayer.querySelector('[data-act="pause"]').addEventListener('click', e => {
    e.stopPropagation();
    resetTouch();
    pause();
  });
  tLayer.querySelector('[data-act="respawn"]').addEventListener('click', e => {
    e.stopPropagation();
    haptic(12);
    on.respawn?.();
  });
  tLayer.querySelector('[data-act="cam"]').addEventListener('click', e => {
    e.stopPropagation();
    haptic(10);
    on.camCycle?.();
  });
  tLayer.querySelector('[data-act="full"]').addEventListener('click', e => {
    e.stopPropagation();
    haptic(10);
    const isFs = !!(D.fullscreenElement || D.webkitFullscreenElement);
    set('full', !isFs);
    if (!isFs) { try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch (_) {} }
  });

  // Canvas swipe: left half = analog steer, right half = smooth camera look!
  const glCanvas = D.getElementById('c');
  let swId = -1, swMode = '', swX = 0, swY = 0;
  if (glCanvas) {
    glCanvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      if (settings.controls === 'auto' && !touchMode) {
        touchDevice = true;
        syncTouchMode();
      }
      if (!touchMode || S !== 'play' || swId !== -1) return;
      swId = e.pointerId;
      swX = e.clientX;
      swY = e.clientY;
      swMode = e.clientX < innerWidth * 0.45 ? 'steer' : 'look';
      try { glCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    }, { passive: true });
    glCanvas.addEventListener('pointermove', e => {
      if (e.pointerId !== swId) return;
      if (swMode === 'steer') {
        const span = Math.max(54, Math.min(innerWidth, innerHeight) * 0.16);
        const raw = (e.clientX - swX) / span;
        const dz = 0.14;
        touch.swipeSteer = Math.sign(raw) * Math.max(0, Math.min(1, (Math.abs(raw) - dz) / (1 - dz)));
        recomputeTouch();
      } else if (swMode === 'look') {
        const dx = e.clientX - swX, dy = e.clientY - swY;
        swX = e.clientX;
        swY = e.clientY;
        on.touchLook?.(dx, dy);
      }
    }, { passive: true });
    const endSw = e => {
      if (e.pointerId !== swId) return;
      swId = -1;
      swMode = '';
      if (touch.swipeSteer !== 0) {
        touch.swipeSteer = 0;
        recomputeTouch();
      }
    };
    glCanvas.addEventListener('pointerup', endSw);
    glCanvas.addEventListener('pointercancel', endSw);
    glCanvas.addEventListener('lostpointercapture', endSw);
  }
  // Auto-detect first touch anywhere on hybrid devices
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && settings.controls === 'auto' && !touchMode) {
      touchDevice = true;
      syncTouchMode();
    }
  }, { passive: true });
  syncTouchMode();

  let cK = 0
  function charge(k) {
    k = k > 1 ? 1 : k > 0 ? k : 0;
    if (k == cK) return;
    if (k && !cK) ch.classList.add('on');
    if (!k) {
      ch.classList.remove('on', 'max');
      cK = 0;
      return
    }
    if (Math.abs(k-cK) < .006 && k < 1) return;
    cK = k;
    arc.setAttribute('stroke-dasharray', `${(k*100).toFixed(1)} 200`);
    arc.setAttribute('stroke-dashoffset', (k*50-50).toFixed(1));
    ch.classList.toggle('max', k >= .995)
  }
  // samples for the first unseen painting (see [data-s=load] in ui.css): the words of the hints, the length of a jump, the medals
  if (S == 'load') {
    for (const k in HINTS) ht.append(...rich(HINTS[k][0], false), ' ');
    jN.replaceChildren('0123456789', el('i', '', 'm'));
    jn.textContent = 'Longest yet';
    ch.classList.add('on', 'max');
    eT.replaceChildren('0:12', el('i', '', '.34'));
    eS.replaceChildren(el('b', 'gold', 'Gold'));
    eM.replaceChildren(el('u'), ...['gold','silver','bronze'].map(k => el('div', 'dt', el('em', k, el('s'), el('i')))));
    eR.replaceChildren(pair('56 m', 'longest jump, a new best 789'))
  }
  // ---- which screen is on
  const pn = {settings:D.getElementById('settings'),controls:D.getElementById('controls'),sectors:D.getElementById('sectors'),photo:phPanel,pause:pz,end:D.getElementById('end')}
  const root = () => P ? pn[P] : S == 'menu' ? mn : pn[S] || null
  const stops = r => [...r.querySelectorAll('[data-f]')].filter(e => e.tabIndex >= 0 && !e.closest('.off'))
  const armed = new Set
  // a panel higher than the window: its list scrolls between the heading and Back
  const fit = () => {
    const r = P ? pn[P] : null;
    if (!r) return;
    r.classList.remove('long');
    if (r.scrollHeight > r.clientHeight+2) r.classList.add('long')
  }
  function sync(f) {
    H.dataset.s = S;
    if (P) H.dataset.p = P; else delete H.dataset.p;
    const r = root();
    mn.inert = r !== mn;
    for (const k in pn) pn[k].inert = pn[k] !== r;
    armed.clear();
    held = null
    fit();
    if (r) {
      r.scrollTop = 0;
      const l = r.querySelector('.rl');
      if (l) l.scrollTop = 0;
      (f && r.contains(f) ? f : stops(r)[0])?.focus({preventScroll:true})
    } else D.activeElement?.blur?.()
  }
  function show(s) {
    if (s == 'play') checkRot();
    if (s == 'play' && S != 'pause') {
      far0 = records.jump;
      far1 = 0;
      hTop = 0;
      spTopN.nodeValue = 'TOP 0';
      lastGear = '';
      lastSub = '';
      lastLit = -1;
    }
    if (s == S && !P) return;
    const was = S;
    if (s != 'photo') H.classList.remove('photo-clean');
    S = s;
    P = '';
    if (s == 'menu') foot();
    if (s == 'pause') {
      tPause = performance.now();
      paint('full')
    }
    if (s == 'end') busy = performance.now()+650;
    if (s != 'play') {
      charge(0);
      resetTouch();
      if (D.pointerLockElement) D.exitPointerLock?.()
    }
    if (s != 'play' && s != 'pause') hint(null);
    if (s != 'load' && was == 'load') {
      L?.done();
      ht.replaceChildren();
      ch.classList.remove('on', 'max');
      jN.replaceChildren();
      jn.textContent = ''
    }
    sync()
  }
  const pause = () => {
    if (S != 'play' || P) return;
    on.pause?.();
    show('pause')
  }, resume = () => {
    if (!going) act('resume', 'play')()
  }
  // ---- keyboard and gamepad move the same focus
  function move(d) {
    const r = root();
    if (!r) return;
    const s = stops(r), i = s.indexOf(D.activeElement);
    const e = s[i < 0 ? 0 : (i+d+s.length)%s.length];
    e.focus({preventScroll:true});
    e.scrollIntoView({block:'nearest'})
  }
  function side(d) {
    const e = D.activeElement, f = e?.dataset?.f;
    if (f == 'r') {
      const v = Math.min(+e.max, Math.max(+e.min, +e.value+d*e.step));
      if (v != +e.value) {
        e.value = v;
        e.oninput()
      }
    } else if (f == 'sw') {
      if (e._val() != d > 0) e._set(d > 0)
    } else if (f == 'ch') {
      const s = [...e.parentNode.children], n = s[s.indexOf(e)+d];
      n?.click()
    } else move(d)
  }
  const back = () => {
    if (P) close(); else if (S == 'pause' && performance.now()-tPause > 260) resume()
  }
  const lit = (c,v) => {
    for (const e of ct.querySelectorAll(`[data-c="${c=='ShiftRight'?'ShiftLeft':c}"]`)) e.classList.toggle('dn', v)
  }
  addEventListener('keydown', e => {
    const c = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (pad) {
      pad = false;
      if (hc) putHint()
    }
    if (S == 'play') {
      if (touchMode && settings.controls === 'auto' && /^(KeyW|KeyA|KeyS|KeyD|Arrow)/.test(c)) { touchDevice = false; syncTouchMode(); }
      if ((c == 'Escape' || c == 'KeyP') && !e.repeat) {
        e.preventDefault();
        pause()
      }
      return
    }
    if (S == 'photo') {
      if (c == 'KeyH' && !e.repeat) { e.preventDefault(); H.classList.toggle('photo-clean'); }
      else if ((c == 'Escape' || c == 'KeyV') && !e.repeat) { e.preventDefault(); H.classList.remove('photo-clean'); on.photoExit?.(); }
      return;
    }
    if (S == 'load' || H.classList.contains('bad')) return;
    if (going) {
      if (/^(Escape|Enter|Space|Tab|Arrow)/.test(c)) e.preventDefault();
      return
    }
    // keys still held from the ride do nothing here
    if (e.repeat && !armed.has(c)) {
      e.preventDefault();
      return
    }
    armed.add(c)
    if (P == 'controls') {
      lit(c, true);
      if (c == 'Escape' || c == 'Enter' || c == 'NumpadEnter') {
        e.preventDefault();
        if (!e.repeat) close()
      } else if (c != 'Tab') e.preventDefault();
      return
    }
    const go = {
      ArrowDown:() => move(1),KeyS:() => move(1),ArrowUp:() => move(-1),KeyW:() => move(-1),ArrowLeft:() => side(-1),
      KeyA:() => side(-1),ArrowRight:() => side(1),KeyD:() => side(1)
    }[c]
    if (go) {
      e.preventDefault();
      go()
    } else if (c == 'Escape') {
      e.preventDefault();
      if (!e.repeat) back()
    }
    else if (c == 'Enter' || c == 'NumpadEnter' || c == 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        const a = D.activeElement;
        if (a?.dataset?.f !== undefined) a.click(); else if (root()) stops(root())[0]?.focus({preventScroll:true})
      }
    }
  }, true)
  addEventListener('keyup', e => {
    armed.delete(e.code);
    if (P == 'controls') lit(e.code, false);
    if (S != 'play' && e.code == 'Space') e.preventDefault()
  }, true)
  UI.addEventListener('pointermove', e => {
    if (!e.movementX && !e.movementY) return;
    const f = e.target.closest?.('[data-f],.row');
    if (!f) return;
    const t = f.dataset.f === undefined ? f.querySelector('[data-f][tabindex="0"],[data-f]:not([tabindex])') : f.dataset.f == 'ch' ? f.parentNode.querySelector('[tabindex="0"]') : f;
    if (t && t != D.activeElement) t.focus({preventScroll:true})
  })
  // a click on the picture keeps the focus
  UI.addEventListener('pointerdown', e => {
    if (S != 'play' && !e.target.closest('button,input')) e.preventDefault()
  })
  let held = null, rep = 0, tick = 0
  function poll() {
    const g = [...navigator.getGamepads?.() || []].find(x => x && x.connected);
    if (!g) return;
    const b = i => !!g.buttons[i]?.pressed, ax = g.axes[0] || 0, ay = g.axes[1] || 0
    const n = {a:b(0),b:b(1),s:b(9),u:b(12) || ay < -.6,d:b(13) || ay > .6,l:b(14) || ax < -.6,r:b(15) || ax > .6};
    if (!pad && (n.a || n.b || n.s || n.u || n.d || n.l || n.r)) {
      pad = true;
      if (hc) putHint()
    }
    // after a change of screen wait until everything is let go
    const o = held;
    held = n;
    if (!o || S == 'load' || going) return
    const t = performance.now(), hit = k => n[k] && !o[k]
    if (S == 'play') {
      if (hit('s')) pause();
      return
    }
    if (hit('s') && S == 'pause') {
      P ? close() : resume();
      return
    }
    if (hit('b')) return back()
    // on release, so that A does not become a jump at the start
    if (o.a && !n.a && o.ok) {
      D.activeElement?.click?.();
      return
    }
    n.ok = n.a && (hit('a') || o.ok)
    for (const[k,f]of[['u',() => move(-1)],['d',() => move(1)],['l',() => side(-1)],['r',() => side(1)]])
      if (n[k]) {
        if (!o[k]) {
          rep = t+380;
          f()
        } else if (t > rep) {
          rep = t+110;
          f()
        }
        break
      }
  }
  const pads = () => {
    const any = [...navigator.getGamepads?.() || []].some(Boolean);
    if (any && !tick) tick = setInterval(poll, 33);
    else if (!any && tick) {
      clearInterval(tick);
      tick = 0;
      pad = false;
      if (S == 'play') pause()
    }
  }
  addEventListener('gamepadconnected', pads);
  addEventListener('gamepaddisconnected', pads);
  pads()
  const lost = () => {
    if (ui.autoPause) pause()
  }
  D.addEventListener('pointerlockchange', () => {
    if (!D.pointerLockElement && !touchMode) lost()
  });
  D.addEventListener('visibilitychange', () => {
    if (D.hidden) lost()
  });
  addEventListener('blur', lost)
  let lastFps = -1, lastFpsQ = '';
  const Q_LBL = {low:'LOW',tiny:'LOW',medium:'MED',high:'HIGH'};
  function fps(v, q, isAuto) {
    if (typeof v === 'number' && !Number.isNaN(v)) {
      const n = Math.max(0, Math.min(999, Math.round(v)));
      if (n !== lastFps) {
        lastFps = n;
        fpsValN.nodeValue = n;
        fpsPill.classList.toggle('mid', n >= 30 && n < 50);
        fpsPill.classList.toggle('low', n < 30);
      }
    }
    if (q) {
      const tier = Q_LBL[String(q).toLowerCase()] || String(q).toUpperCase();
      const ql = isAuto ? ('AUTO · ' + tier) : tier;
      if (ql !== lastFpsQ) {
        lastFpsQ = ql;
        fpsQN.nodeValue = ql;
      }
      if (tier !== liveAutoTier) {
        liveAutoTier = tier;
        updateGfxNote();
      }
    }
  }
  let znTimer = 0, spTimer = 0, cbTimer = 0, scAddTimer = 0, toastTimer = 0, lastSc = -1;
  function zone(title, sub='') {
    znTitleN.nodeValue = title;
    znSubN.nodeValue = sub;
    znBox.classList.remove('on');
    requestAnimationFrame(() => znBox.classList.add('on'));
    clearTimeout(znTimer);
    znTimer = setTimeout(() => znBox.classList.remove('on'), 2600);
  }
  function split(id, t, delta) {
    const names = { T2:'TOWER 2', T3:'TOWER 3', T4:'TOWER 4', T5:'TOWER 5' };
    spSplitTN.nodeValue = (names[id] || id) + ' · ' + clock(t, 1);
    if (delta === null || delta === undefined) {
      spSplitDN.nodeValue = 'SPLIT SET';
      spSplitEl.className = 'sp-split on';
    } else {
      const ahead = delta <= 0;
      spSplitDN.nodeValue = (ahead ? '' : '+') + delta.toFixed(1) + 's';
      spSplitEl.className = 'sp-split on ' + (ahead ? 'fast' : 'slow');
    }
    clearTimeout(spTimer);
    spTimer = setTimeout(() => spSplitEl.classList.remove('on'), 3200);
  }
  function combo(c) {
    clearTimeout(cbTimer);
    if (!c) { cbBox.className = 'cb-hud'; return; }
    cbLblN.nodeValue = c.label || '';
    cbPtsN.nodeValue = c.state === 'wipe' ? 'LOST' : (c.pts ? '+' + Math.round(c.pts).toLocaleString() : '');
    cbMulN.nodeValue = c.mult > 1 ? ('×' + c.mult) : '';
    cbBarEl.style.transform = `scaleX(${Math.max(0, Math.min(1, c.pct ?? 0)).toFixed(2)})`;
    cbBox.className = 'cb-hud on ' + (c.state || 'active');
    if (c.state === 'bank' || c.state === 'wipe') {
      cbTimer = setTimeout(() => cbBox.classList.remove('on'), 1350);
    }
  }
  function score(total, gained) {
    if (total !== lastSc) {
      lastSc = total;
      scValN.nodeValue = Math.round(total).toLocaleString();
      scBox.classList.toggle('has', total > 0);
    }
    if (gained > 0) {
      scAddN.nodeValue = '+' + Math.round(gained).toLocaleString();
      scAddEl.classList.remove('pop');
      requestAnimationFrame(() => scAddEl.classList.add('pop'));
      clearTimeout(scAddTimer);
      scAddTimer = setTimeout(() => scAddEl.classList.remove('pop'), 1100);
    }
  }
  function toast(msg) {
    camToastN.nodeValue = msg;
    camToast.classList.remove('on');
    requestAnimationFrame(() => camToast.classList.add('on'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => camToast.classList.remove('on'), 1500);
  }
  let bdTimer = 0;
  function renderBadges() {
    bdGrid.replaceChildren(...badgeDefsList.map(([id, title, desc]) => {
      const ok = badgeList.includes(id);
      return el('div', 'bd-card' + (ok ? ' on' : ''), el('i', '', ok ? '★' : '☆'), el('div', '', el('b', '', title), el('small', '', desc)));
    }));
  }
  function initV8({ sectors, badgeDefs, badges }={}) {
    sectors = Array.isArray(sectors) ? sectors : [];
    badgeDefs = Array.isArray(badgeDefs) ? badgeDefs : [];
    badges = Array.isArray(badges) ? badges : [];
    badgeDefsList = badgeDefs;
    badgeList = badges;
    const mkBtn = s => {
      const b = el('button', 'sec-btn', el('b', '', s.name), el('small', '', s.sub));
      b.type = 'button';
      b.dataset.f = '';
      b.onclick = () => {
        if (performance.now() <= busy) return;
        P = '';
        enterMobFull();
        if (on.sector?.(s.id) !== false) show('play');
      };
      return b;
    };
    secGridS.replaceChildren(...sectors.filter(s => s.cat === 'sector').map(mkBtn));
    secGridJ.replaceChildren(...sectors.filter(s => s.cat === 'jump').map(mkBtn));
    renderBadges();
    foot();
  }
  function badge(title, desc, all=[]) {
    badgeList = all;
    renderBadges();
    foot();
    bdToastTN.nodeValue = title;
    bdToastSN.nodeValue = desc;
    bdToast.classList.remove('on');
    requestAnimationFrame(() => bdToast.classList.add('on'));
    clearTimeout(bdTimer);
    bdTimer = setTimeout(() => bdToast.classList.remove('on'), 3800);
  }
  function setPractice(name) {
    prPillN.nodeValue = name ? ('PRACTICE · ' + name.toUpperCase() + '  [R] RETRY') : '';
    prPill.classList.toggle('on', !!name);
  }
  const ui = {
    settings,records,on,autoPause:true,dip:true,get screen() {return S},get panel() {return P},
    get gamepad() {return pad},get touchMode() {return touchMode},touch,resetTouch,root:UI,
    set,show,finish,jump,hint,did,charge,hud:put,fps,zone,split,combo,score,toast,badge,setPractice,syncPhoto,initV8,
    load(p,t) {L?.go(p, t)},ready() {return(L ? L.done() : Promise.resolve()).then(() => {
      if (S == 'load') show('menu')
    })},
    error(text,{title='The ride stopped.',buttons=[['Reload',() => location.reload()]]}={}) {
      S = 'error';
      P = '';
      going = 0;
      D.exitPointerLock?.();
      sync();
      L?.say(title, text, buttons)
    },
    forget() {
      seen.clear();
      store.set('hints', []);
      records.time = records.jump = records.score = 0;
      store.set('best', records);
      foot()
    }
  }
  foot();
  return ui
}
