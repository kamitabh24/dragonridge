// SCREEN FX OVERLAY & SHAREABLE RUN CARD EXPORTER (Zero WebGL cost!)
// 1) Dynamic 2D Canvas overlay for 68+ km/h radial wind speed-lines, Autumn Gusts leaves & Light Rain streaks
// 2) 1200x630 Studio Shareable Run Card PNG generator with sunrise art, medal, telemetry & unlocked badges

const IS_MOB = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches)
export function makeOverlay() {
  const cv = document.createElement('canvas')
  cv.id = 'fx2d'
  cv.setAttribute('aria-hidden', 'true')
  cv.style.display = 'none'
  document.body.insertBefore(cv, document.getElementById('ui'))
  const g = cv.getContext('2d', { alpha: true })

  let W = 0, H = 0, DPR = 1
  const resize = () => {
    DPR = 1
    W = innerWidth
    H = innerHeight
    cv.width = Math.max(1, Math.round(W * DPR))
    cv.height = Math.max(1, Math.round(H * DPR))
    g.setTransform(DPR, 0, 0, DPR, 0, 0)
  }
  resize()
  addEventListener('resize', resize)

  // Speed-line pool (42 radial edge streaks)
  const N_LINES = IS_MOB ? 22 : 42
  const LINES = Array.from({ length: N_LINES }, (_, i) => ({
    a: (i / N_LINES) * Math.PI * 2 + (Math.random() - .5) * .12,
    ph: Math.random(),
    sp: .75 + Math.random() * .9,
    len: .14 + Math.random() * .16,
    w: 1 + Math.random() * 1.4
  }))

  // Rain streaks pool (150 streaks)
  const RAIN = Array.from({ length: IS_MOB ? 70 : 150 }, () => ({
    x: Math.random(), y: Math.random(),
    z: .45 + Math.random() * .85,
    len: 16 + Math.random() * 24
  }))

  // Autumn Gusts tumbling leaves pool (56 leaves)
  const LEAF_COLS = ['#ff7b38', '#ffb84d', '#d93829', '#e8602c', '#ffd166', '#c44528']
  const LEAVES = Array.from({ length: IS_MOB ? 26 : 56 }, () => ({
    x: Math.random(), y: Math.random(),
    vx: -.26 - Math.random() * .28,
    vy: .12 + Math.random() * .18,
    sz: 4.5 + Math.random() * 5.5,
    rot: Math.random() * 6.28,
    vr: (Math.random() - .5) * 6.5,
    ph: Math.random() * 6.28,
    col: LEAF_COLS[(Math.random() * LEAF_COLS.length) | 0]
  }))

  let wasClear = true

  return {
    update(dt, { mode, speedKmh = 0, weather = 'clear', speedFx = true, slow = 0 }) {
      const activePlay = mode === 'play'
      const wantLines = activePlay && speedFx && speedKmh > 64
      const wantWeather = (activePlay || mode === 'menu') && (weather === 'rain' || weather === 'gusts')
      const wantSlow = activePlay && slow > .02
      if (!wantLines && !wantWeather && !wantSlow) {
        if (!wasClear) { g.clearRect(0, 0, W, H); cv.style.display = 'none'; wasClear = true }
        return
      }
      if (wasClear) { cv.style.display = 'block'; wasClear = false }
      g.clearRect(0, 0, W, H)

      // 1) Cinematic Big Air Slow-Mo subtle golden radial vignette
      if (wantSlow) {
        const grd = g.createRadialGradient(W * .5, H * .5, Math.min(W, H) * .28, W * .5, H * .5, Math.max(W, H) * .72)
        grd.addColorStop(0, 'rgba(0,0,0,0)')
        grd.addColorStop(1, `rgba(12,18,32,${(.32 * slow).toFixed(3)})`)
        g.fillStyle = grd
        g.fillRect(0, 0, W, H)
      }

      // 2) 64+ km/h Radial Edge Wind Speed-Lines
      if (wantLines) {
        const k = Math.min(1, (speedKmh - 64) / 30)
        const cx = W * .5, cy = H * .48, maxR = Math.hypot(cx, cy)
        g.save()
        g.lineCap = 'round'
        for (const l of LINES) {
          l.ph = (l.ph + dt * (1.8 + 2.4 * k) * l.sp) % 1
          const r0 = maxR * (.56 + l.ph * .46)
          const r1 = r0 + maxR * l.len * (.55 + .55 * k)
          const al = Math.sin(l.ph * Math.PI) * (.18 + .32 * k)
          if (al < .02) continue
          const c = Math.cos(l.a), s = Math.sin(l.a)
          g.strokeStyle = speedKmh >= 84
            ? `rgba(255,205,148,${al.toFixed(3)})`
            : `rgba(232,244,255,${al.toFixed(3)})`
          g.lineWidth = l.w * (.85 + .45 * k)
          g.beginPath()
          g.moveTo(cx + c * r0, cy + s * r0)
          g.lineTo(cx + c * r1, cy + s * r1)
          g.stroke()
        }
        g.restore()
      }

      // 3) Dynamic Weather: Light Rain
      if (wantWeather && weather === 'rain') {
        const spd = 1 + Math.min(1.4, speedKmh / 65)
        const slant = -.18 - Math.min(.22, speedKmh / 240)
        g.save()
        g.lineCap = 'round'
        for (const r of RAIN) {
          r.y += dt * (1.45 * r.z * spd)
          r.x += dt * (slant * r.z * spd)
          if (r.y > 1.05) { r.y = -.05; r.x = Math.random() }
          if (r.x < -.05) r.x += 1.1
          if (r.x > 1.05) r.x -= 1.1
          const px = r.x * W, py = r.y * H, L = r.len * r.z * (.85 + .4 * spd)
          g.strokeStyle = `rgba(210,232,255,${(.16 + .24 * r.z).toFixed(3)})`
          g.lineWidth = .7 + .65 * r.z
          g.beginPath()
          g.moveTo(px, py)
          g.lineTo(px + slant * L * 1.1, py + L)
          g.stroke()
        }
        g.restore()
      }

      // 4) Dynamic Weather: Autumn Gusts (swirling crimson & gold mountain leaves)
      if (wantWeather && weather === 'gusts') {
        const spd = 1 + Math.min(1.5, speedKmh / 55)
        g.save()
        for (const lf of LEAVES) {
          lf.ph += dt * 4.2
          lf.x += dt * lf.vx * spd
          lf.y += dt * (lf.vy * spd + Math.sin(lf.ph) * .05)
          lf.rot += dt * lf.vr
          if (lf.x < -.06) { lf.x = 1.05; lf.y = Math.random() * .9 }
          if (lf.y > 1.06) { lf.y = -.05; lf.x = .2 + Math.random() * .9 }
          const px = lf.x * W, py = lf.y * H
          g.save()
          g.translate(px, py)
          g.rotate(lf.rot)
          g.scale(1, .45 + .4 * Math.abs(Math.sin(lf.ph * .8)))
          g.fillStyle = lf.col
          g.globalAlpha = .82
          g.beginPath()
          g.ellipse(0, 0, lf.sz, lf.sz * .48, 0, 0, Math.PI * 2)
          g.fill()
          g.restore()
        }
        g.restore()
      }
    }
  }
}

// ---- Studio 1200x630 Shareable Run Card PNG Exporter ----
export async function exportRunCard({ timeStr, medal, score = 0, topSpeed = 0, jump = 0, falls = 0, badges = [], modeLabel = '3.4 KM FULL RUN' }) {
  const W = 1200, H = 630
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')
  const rrect = (x,y,w,h,r) => { if (g.roundRect) rrect(x,y,w,h,r); else g.rect(x,y,w,h) }

  // Background fallback sunrise gradient
  const bgGrad = g.createLinearGradient(0, 0, W, H)
  bgGrad.addColorStop(0, '#0c1220')
  bgGrad.addColorStop(0.55, '#2b2434')
  bgGrad.addColorStop(1, '#121826')
  g.fillStyle = bgGrad
  g.fillRect(0, 0, W, H)

  // Load sunrise backdrop image if available
  try {
    const img = await new Promise((res, rej) => {
      const im = new Image()
      im.crossOrigin = 'anonymous'
      im.onload = () => res(im)
      im.onerror = rej
      im.src = 'assets/ui/rr3_01.webp?v=26'
    })
    const sc = Math.max(W / img.width, H / img.height)
    const dw = img.width * sc, dh = img.height * sc
    g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
  } catch (e) {}

  // Cinematic dark vignette overlay
  const scrim = g.createLinearGradient(0, 0, W, H)
  scrim.addColorStop(0, 'rgba(8,12,22,0.88)')
  scrim.addColorStop(0.55, 'rgba(10,15,26,0.74)')
  scrim.addColorStop(1, 'rgba(8,11,18,0.86)')
  g.fillStyle = scrim
  g.fillRect(0, 0, W, H)

  // Outer sleek gold accent frame
  g.strokeStyle = 'rgba(255,190,107,0.42)'
  g.lineWidth = 2
  g.strokeRect(26, 26, W - 52, H - 52)

  // Top Header Kicker + Brand Title
  g.fillStyle = '#ffbe6b'
  g.font = '700 18px Hanken, Segoe UI, sans-serif'
  g.fillText(`SUNRISE MOUNTAIN WALL MTB  ·  ${modeLabel}`, 64, 82)

  g.fillStyle = '#ffffff'
  g.font = '700 54px Hanken, Segoe UI, sans-serif'
  g.fillText('DRAGON', 64, 144)
  const wDrag = g.measureText('DRAGON ').width
  const titleG = g.createLinearGradient(64 + wDrag, 100, 64 + wDrag + 200, 150)
  titleG.addColorStop(0, '#ffe0a6')
  titleG.addColorStop(1, '#ff6b35')
  g.fillStyle = titleG
  g.fillText('RIDGE', 64 + wDrag, 144)

  // Medal Badge (Top-Right)
  const medalCols = {
    gold:   { bg: 'rgba(255,211,107,0.18)', bd: '#ffd36b', tx: '#ffd36b', lbl: 'GOLD MEDAL' },
    silver: { bg: 'rgba(219,231,247,0.16)', bd: '#dbe7f7', tx: '#dbe7f7', lbl: 'SILVER MEDAL' },
    bronze: { bg: 'rgba(245,173,121,0.18)', bd: '#f5ad79', tx: '#f5ad79', lbl: 'BRONZE MEDAL' }
  }[medal] || { bg: 'rgba(255,255,255,0.10)', bd: 'rgba(255,255,255,0.35)', tx: '#ffffff', lbl: 'FINISHER' }

  g.fillStyle = medalCols.bg
  g.strokeStyle = medalCols.bd
  g.lineWidth = 2
  g.beginPath()
  rrect(W - 290, 58, 226, 56, 28)
  g.fill()
  g.stroke()
  g.fillStyle = medalCols.tx
  g.font = '700 20px Hanken, Segoe UI, sans-serif'
  g.textAlign = 'center'
  g.fillText(medalCols.lbl, W - 177, 93)
  g.textAlign = 'left'

  // Huge Center-Left Finish Time
  g.fillStyle = 'rgba(210,224,242,0.72)'
  g.font = '700 16px Hanken, Segoe UI, sans-serif'
  g.fillText('FINISH TIME', 64, 214)

  g.fillStyle = '#ffffff'
  g.font = 'italic 700 116px Hanken, Segoe UI, sans-serif'
  g.fillText(timeStr, 60, 326)

  // 4 Motorsport Stat Cards
  const stats = [
    ['STYLE SCORE', score ? score.toLocaleString() + ' PTS' : '0 PTS', '#ffbe6b'],
    ['TOP SPEED', Math.round(topSpeed) + ' KM/H', '#48f5ff'],
    ['LONGEST JUMP', Math.round(jump) + ' M', '#ffffff'],
    ['FALLS', falls ? String(falls) : 'CLEAN', falls ? '#ff6b7e' : '#3be898']
  ]
  const cardW = 252, cardH = 104, gap = 21, startY = 382
  stats.forEach(([lbl, val, col], i) => {
    const cx = 64 + i * (cardW + gap)
    g.fillStyle = 'rgba(12,18,30,0.82)'
    g.strokeStyle = 'rgba(255,255,255,0.16)'
    g.lineWidth = 1.5
    g.beginPath()
    rrect(cx, startY, cardW, cardH, 14)
    g.fill()
    g.stroke()
    g.fillStyle = 'rgba(205,220,240,0.68)'
    g.font = '700 14px Hanken, Segoe UI, sans-serif'
    g.fillText(lbl, cx + 20, startY + 34)
    g.fillStyle = col
    g.font = 'italic 700 34px Hanken, Segoe UI, sans-serif'
    g.fillText(val, cx + 20, startY + 80)
  })

  // Bottom Badges & Credit Strip
  let bx = 64
  if (badges.length) {
    g.font = '700 13px Hanken, Segoe UI, sans-serif'
    for (const b of badges.slice(0, 5)) {
      const tw = g.measureText(b).width + 26
      g.fillStyle = 'rgba(255,190,107,0.16)'
      g.strokeStyle = 'rgba(255,190,107,0.52)'
      g.lineWidth = 1.2
      g.beginPath()
      rrect(bx, 524, tw, 32, 16)
      g.fill()
      g.stroke()
      g.fillStyle = '#ffe0a8'
      g.fillText(b, bx + 13, 545)
      bx += tw + 10
    }
  }
  g.fillStyle = 'rgba(210,224,242,0.62)'
  g.font = '600 15px Hanken, Segoe UI, sans-serif'
  g.textAlign = 'right'
  g.fillText('DRAGON RIDGE · Developed by Amitabh Kumar', W - 64, 546)

  const url = c.toDataURL('image/png')
  const a = document.createElement('a')
  a.href = url
  a.download = `dragon-ridge-${timeStr.replace(/[:.]/g, '-')}.png`
  document.body.append(a)
  a.click()
  a.remove()
}
