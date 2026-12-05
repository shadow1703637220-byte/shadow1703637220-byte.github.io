/* ================================================================
   粒子首屏（2026-12-03 上站）：星空原图逐像素采样成背景粒子层 +
   aven 字形前景粒子层，指针靠近推开、松开弹回。
   物理与渲染移植自粒子避让回弹真交互版 v5（用户确认保留版）：
   固定步长 / 指针插值 / 分层绘制 / 静止停摆 / resize 迁移重建。
   原始配方：Motion Prompt #1-233（MIT © 2026 Lorenzo Cabra）。
   与 Demo 的差异：画布限定在 .hero-stage 内（坐标按画布矩形换算）、
   图源用本站 /assets/hero-starry-wide.png（与 .hero-portrait 同一张）、
   无换形按钮（只保留 aven 字形）、hero 滚出视口时整层停摆。
   图片加载失败或 prefers-reduced-motion 时不启用，原静态图与站名照旧。
   2026-12-04 修复「名字看不清」：字形点改纯白、点径 2→2.6、采样
   1150→1600 点加密，且字形包围区内的背景星点压暗到 0.40 倍，
   字形层仍最后绘制；物理与防闪措施不变。
   ================================================================ */
import starryUrl from './assets/hero-starry-wide.png';

const TAU = Math.PI * 2;

/* ---- 原作物理常量（两层共用，原样保留） ---- */
const FORCE = 6.6;    // 推力系数：原作 PT_FORCE=60 -> 60/100*11 = 6.6
const SPRING = 0.05;  // 弹簧
const DAMP = 0.84;    // 阻尼（每 1/60 秒一帧的指数衰减）
const SHOCK_R = 200;  // 冲击波半径（两层同吃）
const SHOCK_V = 30 * 1.12;
const STRETCH_MAX = 2.6;
const VMAX = 40;
const FG_ELLIPSE_BUDGET = 400;

/* ---- 两层参数 ---- */
const FG_REACH = 80;
const BG_REACH = 90;
const FG_TARGET_N = 1600;
const BG_MIN = 8000, BG_MAX = 12000;
const BG_BRIGHT = 1.08;
/* 字形包围区内的背景点压暗系数（2026-12-04 修复：名字看不清——
   字形层改纯白高密度后，再把字底下的星点压暗，拉开对比） */
const BG_DIM_IN_GLYPH = 0.40;
const GLYPH_BOX_PAD = 16;

/* ---- 静止停摆参数（v5） ---- */
const IDLE_MAX_DISP2 = 3 * 3;
const IDLE_MAX_SPD2 = 0.45 * 0.45;
const IDLE_STEPS = 90;

export function initHeroParticles() {
  const canvas = document.getElementById('heroParticles');
  const fallback = document.querySelector('.hero-fallback');
  if (!canvas || !fallback) return;
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedQuery.matches) return;
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, DPR = 1;
  let hand = null;
  const ptrT = { x: 0, y: 0 }, ptrF = { x: 0, y: 0 }, ptrC = { x: 0, y: 0 };
  let ptrOn = false;
  let bgAwake = true;
  let breathAmp = 1;
  let FG = null, BG = null;
  let glyphPts = null, glyphBox = null;
  let centerX = 0, centerY = 0;
  let starryCache = null;
  let built = false;
  let running = false;
  let heroVisible = true;
  let idleFrames = 0;
  const fgStats = { maxDisp2: 0, maxSpd2: 0 };
  let rect = null; // 画布在视口中的矩形，每帧刷新一次（事件回调不读布局）

  function makeLayer(n, reach, force, breath) {
    return {
      n, reach, force, breath,
      px: new Float64Array(n), py: new Float64Array(n),
      vx: new Float64Array(n), vy: new Float64Array(n),
      hx: new Float64Array(n), hy: new Float64Array(n),
      rad: new Float64Array(n),
      groups: new Map(),
    };
  }
  function groupLayer(L, colors) {
    L.groups = new Map();
    for (let i = 0; i < L.n; i++) {
      if (!L.groups.has(colors[i])) L.groups.set(colors[i], []);
      L.groups.get(colors[i]).push(i);
    }
  }

  /* ---------------- 前景形状采样 ---------------- */
  function hexGrid(bbox, inside, targetN) {
    let hit = 0, tot = 0;
    for (let y = bbox.y0; y < bbox.y1; y += 3) for (let x = bbox.x0; x < bbox.x1; x += 3) { tot++; if (inside(x, y)) hit++; }
    const area = tot ? hit / tot * (bbox.x1 - bbox.x0) * (bbox.y1 - bbox.y0) : 0;
    const sp = Math.sqrt(Math.max(area, 1) / targetN * (2 / Math.sqrt(3)));
    const rowH = sp * Math.sqrt(3) / 2, pts = [];
    for (let y = bbox.y0 + rowH / 2, row = 0; y < bbox.y1; y += rowH, row++)
      for (let x = bbox.x0 + sp / 2 + (row % 2) * sp / 2; x < bbox.x1; x += sp)
        if (inside(x, y)) pts.push([x, y]);
    return pts;
  }
  function fitCount(pts, n) {
    const out = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) { const q = pts[Math.floor(i * pts.length / n)]; out[i * 2] = q[0]; out[i * 2 + 1] = q[1]; }
    return out;
  }
  function sampleTextHomes() {
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const g = off.getContext('2d', { willReadFrequently: true });
    const word = 'aven';
    let size = H * 0.44;
    const setFont = s => { g.font = '900 ' + s + 'px "Arial Rounded MT Bold","Helvetica Rounded",Arial,"Liberation Sans",sans-serif'; };
    setFont(size);
    const targetW = Math.min(W * 0.86, 1050);
    const w0 = g.measureText(word).width;
    if (w0 > 0) { size *= targetW / w0; setFont(size); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.fillText(word, W / 2, H / 2);
    const img = g.getImageData(0, 0, W, H).data;
    const inside = (x, y) => img[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 128;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4)
      if (img[(y * W + x) * 4 + 3] > 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0) { x0 = W * 0.2; x1 = W * 0.8; y0 = H * 0.3; y1 = H * 0.7; }
    glyphBox = { x0, y0, x1, y1 };
    return hexGrid({ x0, y0, x1, y1 }, inside, FG_TARGET_N);
  }
  /* 字形采样只做一次：前景取点、背景层取包围盒压暗，共用同一份结果 */
  function computeGlyph() {
    glyphPts = sampleTextHomes();
  }

  /* 字形点一律纯白（2026-12-04 修复：旧版混金/蓝调色板，蓝点落在蓝色
     星空上直接融掉，名字读不出来）；仅留极轻的近白层次防死板。 */
  const FG_PALETTE = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#F6F9FF', '#EDF3FF'];
  function buildForeground() {
    const textPts = glyphPts || sampleTextHomes();
    const n = textPts.length;
    const homes = fitCount(textPts, n);
    const L = makeLayer(n, FG_REACH, FORCE, 1.1);
    const r = Math.min(W, H) < 500 ? 2.0 : 2.6;
    const colors = new Array(n);
    for (let i = 0; i < n; i++) {
      L.hx[i] = homes[i * 2]; L.hy[i] = homes[i * 2 + 1];
      L.px[i] = L.hx[i]; L.py[i] = L.hy[i];
      L.rad[i] = r;
      const jitter = ((i * 2654435761) >>> 0) % 100 / 100;
      colors[i] = FG_PALETTE[Math.floor(jitter * FG_PALETTE.length)];
    }
    groupLayer(L, colors);
    return L;
  }

  /* ---------------- 背景层：原图逐像素采样（只解码一次） ---------------- */
  function buildStarryCache(img) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const off = document.createElement('canvas'); off.width = iw; off.height = ih;
    const g = off.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    starryCache = { data: g.getImageData(0, 0, iw, ih).data, w: iw, h: ih };
  }
  function buildBackgroundLayer() {
    const iw = starryCache.w, ih = starryCache.h, data = starryCache.data;
    const scale = Math.max(W / iw, H / ih);
    const ox = (W - iw * scale) / 2, oy = (H - ih * scale) / 2;
    const target = Math.max(BG_MIN, Math.min(BG_MAX, Math.round(W * H / 170)));
    const sp = Math.sqrt(W * H / target);
    const rad = sp * 0.45;
    const q = (v, m) => Math.round(Math.round(Math.min(255, v * BG_BRIGHT * m) / 255 * 7) / 7 * 255);
    const gb = glyphBox;
    const inGlyph = (x, y) => gb &&
      x >= gb.x0 - GLYPH_BOX_PAD && x <= gb.x1 + GLYPH_BOX_PAD &&
      y >= gb.y0 - GLYPH_BOX_PAD && y <= gb.y1 + GLYPH_BOX_PAD;
    const homes = [], colorsArr = [];
    for (let y = sp / 2; y < H; y += sp) {
      for (let x = sp / 2; x < W; x += sp) {
        let sx = Math.floor((x - ox) / scale), sy = Math.floor((y - oy) / scale);
        if (sx < 0) sx = 0; else if (sx >= iw) sx = iw - 1;
        if (sy < 0) sy = 0; else if (sy >= ih) sy = ih - 1;
        const idx = (sy * iw + sx) * 4;
        const m = inGlyph(x, y) ? BG_DIM_IN_GLYPH : 1;
        homes.push(x, y);
        colorsArr.push('rgb(' + q(data[idx], m) + ',' + q(data[idx + 1], m) + ',' + q(data[idx + 2], m) + ')');
      }
    }
    const n = homes.length / 2;
    const L = makeLayer(n, BG_REACH, FORCE, 0);
    for (let i = 0; i < n; i++) {
      L.hx[i] = homes[i * 2]; L.hy[i] = homes[i * 2 + 1];
      L.px[i] = L.hx[i]; L.py[i] = L.hy[i];
      L.rad[i] = rad;
    }
    groupLayer(L, colorsArr);
    return L;
  }

  /* ---------------- 物理（固定步长） ---------------- */
  function stepLayer(L, simT, stats) {
    const R = L.reach, F = L.force, R2 = R * R;
    const bAmp = L.breath * breathAmp;
    const doBreath = bAmp > 0.01;
    let active = false;
    for (let i = 0; i < L.n; i++) {
      let vxi = L.vx[i], vyi = L.vy[i];
      if (hand) {
        const dx = L.px[i] - hand.x, dy = L.py[i] - hand.y, d2 = dx * dx + dy * dy;
        if (d2 < R2 && d2 > 0.0001) {
          const dd = Math.sqrt(d2), f = (1 - dd / R) ** 2 * F;
          vxi += dx / dd * f; vyi += dy / dd * f;
          active = true;
        }
      }
      let tx = L.hx[i], ty = L.hy[i];
      if (doBreath) {
        tx += Math.sin(simT * 0.9 + i * 0.37) * bAmp;
        ty += Math.cos(simT * 0.7 + i * 0.53) * bAmp;
      }
      vxi = (vxi + (tx - L.px[i]) * SPRING) * DAMP;
      vyi = (vyi + (ty - L.py[i]) * SPRING) * DAMP;
      const sp2 = vxi * vxi + vyi * vyi;
      if (sp2 > VMAX * VMAX) { const sc = VMAX / Math.sqrt(sp2); vxi *= sc; vyi *= sc; }
      let x = L.px[i] + vxi, y = L.py[i] + vyi;
      if (Math.abs(tx - x) < 0.05 && Math.abs(ty - y) < 0.05 && Math.abs(vxi) < 0.02 && Math.abs(vyi) < 0.02) { x = tx; y = ty; vxi = vyi = 0; }
      else active = true;
      L.px[i] = x; L.py[i] = y; L.vx[i] = vxi; L.vy[i] = vyi;
      if (stats) {
        const dxh = x - L.hx[i], dyh = y - L.hy[i], d2h = dxh * dxh + dyh * dyh;
        if (d2h > stats.maxDisp2) stats.maxDisp2 = d2h;
        const sv2 = vxi * vxi + vyi * vyi;
        if (sv2 > stats.maxSpd2) stats.maxSpd2 = sv2;
      }
    }
    return active;
  }
  function shockLayer(L, sx, sy) {
    for (let i = 0; i < L.n; i++) {
      const dx = L.px[i] - sx, dy = L.py[i] - sy, dd = Math.hypot(dx, dy);
      if (dd > SHOCK_R || dd < 0.01) continue;
      const g = (1 - dd / SHOCK_R) * SHOCK_V;
      let nvx = L.vx[i] + dx / dd * g, nvy = L.vy[i] + dy / dd * g;
      const sp2 = nvx * nvx + nvy * nvy;
      if (sp2 > VMAX * VMAX) { const sc = VMAX / Math.sqrt(sp2); nvx *= sc; nvy *= sc; }
      L.vx[i] = nvx; L.vy[i] = nvy;
    }
  }

  /* ---------------- 绘制 ---------------- */
  function drawDots(L) {
    for (const [color, idxs] of L.groups) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let k = 0; k < idxs.length; k++) {
        const i = idxs[k], x = L.px[i], y = L.py[i], r = L.rad[i];
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fill();
    }
  }
  function drawFG(L) {
    let budget = FG_ELLIPSE_BUDGET;
    for (const [color, idxs] of L.groups) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let k = 0; k < idxs.length; k++) {
        const i = idxs[k], x = L.px[i], y = L.py[i], r = L.rad[i];
        const sp = Math.hypot(L.vx[i], L.vy[i]);
        if (sp >= 0.3 && budget > 0) {
          budget--;
          const sc = Math.min(STRETCH_MAX, 1 + sp * 0.12), rot = Math.atan2(L.vy[i], L.vx[i]);
          ctx.moveTo(x + Math.cos(rot) * r * sc, y + Math.sin(rot) * r * sc);
          ctx.ellipse(x, y, r * sc, r / Math.sqrt(sc), rot, 0, TAU);
        } else { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
      }
      ctx.fill();
    }
  }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#0B0A33'; ctx.fillRect(0, 0, W, H);
    if (BG) drawDots(BG);
    if (FG) drawFG(FG);
  }

  /* ---------------- 主循环（固定步长累加器 + 静止停摆） ---------------- */
  const STEP_MS = 1000 / 60;
  let lastTs = 0, simT = 0, acc = 0;
  function toLocal(cx, cy) {
    if (!rect) return null;
    const x = cx - rect.left, y = cy - rect.top;
    return (x >= -20 && y >= -20 && x <= W + 20 && y <= H + 20) ? { x, y } : null;
  }
  function runSteps(k) {
    fgStats.maxDisp2 = 0; fgStats.maxSpd2 = 0;
    for (let j = 0; j < k; j++) {
      if (ptrOn) {
        const a = (j + 1) / k;
        ptrC.x = ptrF.x + (ptrT.x - ptrF.x) * a;
        ptrC.y = ptrF.y + (ptrT.y - ptrF.y) * a;
        hand = ptrC;
      } else hand = null;
      breathAmp += ((ptrOn ? 0 : 1) - breathAmp) * 0.04;
      if (BG && (bgAwake || hand)) bgAwake = stepLayer(BG, simT);
      if (FG) stepLayer(FG, simT, fgStats);
      simT += 1 / 60;
    }
    if (ptrOn) { ptrF.x = ptrT.x; ptrF.y = ptrT.y; }
  }
  function frame(ts) {
    if (!heroVisible) { running = false; return; }
    rect = canvas.getBoundingClientRect();
    if (!lastTs) lastTs = ts;
    acc += ts - lastTs; lastTs = ts;
    let k = Math.floor(acc / STEP_MS);
    if (k > 3) { k = 3; acc = 0; } else acc -= k * STEP_MS;
    if (k > 0) {
      runSteps(k); draw();
      const calm = !ptrOn && BG && !bgAwake && fgStats.maxDisp2 < IDLE_MAX_DISP2 && fgStats.maxSpd2 < IDLE_MAX_SPD2;
      idleFrames = calm ? idleFrames + k : 0;
      if (idleFrames >= IDLE_STEPS) { running = false; return; }
    }
    requestAnimationFrame(frame);
  }
  function wake() {
    if (running || !built || reducedQuery.matches || !heroVisible) return;
    running = true; lastTs = 0; acc = 0; idleFrames = 0;
    requestAnimationFrame(frame);
  }

  /* ---------------- 交互（坐标换算到画布内） ---------------- */
  addEventListener('pointermove', e => {
    if (!built) return;
    if (!rect) rect = canvas.getBoundingClientRect();
    const p = toLocal(e.clientX, e.clientY);
    if (!p) { if (ptrOn) { ptrOn = false; wake(); } return; }
    if (!ptrOn) { ptrOn = true; ptrF.x = ptrT.x = p.x; ptrF.y = ptrT.y = p.y; }
    else { ptrT.x = p.x; ptrT.y = p.y; }
    wake();
  }, { passive: true });
  addEventListener('pointerdown', e => {
    if (!built) return;
    if (!rect) rect = canvas.getBoundingClientRect();
    const p = toLocal(e.clientX, e.clientY);
    if (!p) return;
    ptrOn = true;
    ptrF.x = ptrT.x = p.x; ptrF.y = ptrT.y = p.y;
    bgAwake = true;
    if (BG) shockLayer(BG, p.x, p.y);
    if (FG) shockLayer(FG, p.x, p.y);
    wake();
  });
  document.addEventListener('pointerleave', () => { ptrOn = false; });
  addEventListener('blur', () => { ptrOn = false; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  addEventListener('scroll', wake, { passive: true });

  /* ---------------- 尺寸 / 启动 ---------------- */
  let resizeTimer = 0;
  function applySize() {
    DPR = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth || innerWidth;
    H = canvas.clientHeight || innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    centerX = W / 2; centerY = H / 2;
  }
  function migrateInto(NL, OL, sx, sy) {
    if (!OL) return;
    for (let j = 0; j < NL.n; j++) {
      const i = Math.min(OL.n - 1, Math.floor(j * OL.n / NL.n));
      NL.px[j] = NL.hx[j] + (OL.px[i] - OL.hx[i]) * sx;
      NL.py[j] = NL.hy[j] + (OL.py[i] - OL.hy[i]) * sy;
      NL.vx[j] = OL.vx[i] * sx;
      NL.vy[j] = OL.vy[i] * sy;
    }
  }
  function rebuildAll(oldBG, oldFG, oldW, oldH) {
    const sx = oldW ? W / oldW : 1, sy = oldH ? H / oldH : 1;
    computeGlyph();
    BG = buildBackgroundLayer();
    FG = buildForeground();
    migrateInto(BG, oldBG, sx, sy);
    migrateInto(FG, oldFG, sx, sy);
    bgAwake = true; idleFrames = 0;
  }
  function handleResize() {
    const nw = canvas.clientWidth || innerWidth, nh = canvas.clientHeight || innerHeight;
    if (built && Math.abs(nw - W) <= 4 && Math.abs(nh - H) <= 4) return;
    const oldW = W, oldH = H, oldBG = BG, oldFG = FG;
    applySize();
    if (!built) return;
    rebuildAll(oldBG, oldFG, oldW, oldH);
    draw();
    wake();
  }
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(handleResize, 400); });

  new IntersectionObserver(entries => {
    heroVisible = entries[0].isIntersecting;
    if (heroVisible) wake();
  }, { threshold: 0.02 }).observe(canvas);

  /* 首帧就绪信号（2026-12-06）：effects.js 的问候帘等此信号才退场，
     避免帘子按固定时间先退、粒子还没画出时露出静态首屏（原图＋
     静态站名）。成功在首帧 draw() 后发 ready；图片失败/采样失败
     发 unavailable，同样算 settled（帘子另有硬上限兜底，不会挂死）。 */
  function signalParticles(ready) {
    window.__heroParticlesSettled = true;
    dispatchEvent(new Event(ready ? 'hero-particles-ready' : 'hero-particles-unavailable'));
  }

  const bootImg = new Image();
  bootImg.onload = () => {
    if (built) return;
    try {
      buildStarryCache(bootImg);
    } catch (err) { signalParticles(false); return; } // 采样失败：保持静态图回退
    built = true;
    applySize();
    computeGlyph();
    BG = buildBackgroundLayer();
    FG = buildForeground();
    fallback.classList.add('particles-on');
    bgAwake = true;
    draw();
    signalParticles(true);
    running = true; lastTs = 0;
    requestAnimationFrame(frame);
  };
  bootImg.onerror = () => signalParticles(false);
  bootImg.src = starryUrl;
  applySize();
}
