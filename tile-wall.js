/* ================================================================
   倾斜图块墙（2026-12-03 上站）：#desk 下滚时，一面 −12° 倾斜的项目
   卡墙以羽化溶解的方式整屏升起盖入，停驻一屏后让位于 #work。
   移植自倾斜图块墙真交互版 v3，原始配方 Motion Prompt #1-214
   （MIT © 2026 sadjjk）：GM_* 常量、奇偶行速/行向、调色与卡面分配
   公式逐项沿用；漂移/指针平滑/presence 走 1/60 固定步长，卡面与
   高亮描边全部离屏预渲染；转场端点写死锁定、静止零样式写入。
   与 Demo 的差异：第一页是真站 #desk 本节（不复制 DOM），覆盖进度
   按真站结构换算 p = (vh − stack.top) / 1.35vh；卡面可点击——命中
   测试与绘制共用同一套逆旋转数学，前四张跳对应项目页、其余跳 #work。
   ================================================================ */
import { site as siteData } from './site.config.js';
const TW_CYC = 6.4;
const TW_ROT = -12 * Math.PI / 180;
const GM_W = 92, GM_H = 58, GM_ST = 104;
const GM_ROWSTEP = GM_H + 14;
const GM_PAL = [
  ['#FF8A5B', '#FF4D6D'], ['#5B8CFF', '#7A5CFF'], ['#32D5A4', '#11998E'],
  ['#FFD166', '#F4A261'], ['#E0E0E8', '#A0A4B8'], ['#C77DFF', '#7B2CBF'],
];
function gmSpd(r) { return r % 2 ? 3 : 2; }
function gmDir(r) { return r % 2 ? 1 : -1; }
function gmPalIdx(r, j) { const s = gmSpd(r); return (r * 2 + ((j % s) + s) % s) % 6; }
function gmFaceIdx(r, j) { const n = TW_FACES.length; return (((r * 3 + j) % n) + n) % n; }
function wallInvRot(dx, dy) { const cr = Math.cos(-TW_ROT), sr = Math.sin(-TW_ROT); return [dx * cr - dy * sr, dx * sr + dy * cr]; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function seg(u, a, b) { return clamp01((u - a) / (b - a)); }
function inOut3(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
/* 卡面：前 4 个为真站 projects，后 4 个为已知项目补充（同定版 Demo）；
   target 为站内哈希，前四张对应项目详情页，其余回 #work 列表。
   2026-12-04 数据化：优先读 content/site.json 的 tiles（/admin/ 可改
   名称、副行、跳转目标），缺失时回退到下方定版数据，显示一致。 */
const TW_FACES_DEFAULT = [
  { name: 'Token 管理器', line: '开源工具 · 已发布', target: '#project/token-manager' },
  { name: '多啦百宝工具', line: '微信小程序 · 31 个日常小工具', target: '#project/dora-tools' },
  { name: '内容工场 + X 工具站', line: '创作者自动化工具 · 内测打磨中', target: '#project/content-studio' },
  { name: 'Aven 个人站', line: '个人主页 · 就是这个网站本身', target: '#project/aven' },
  { name: 'Token AI', line: '四合一 AI 桌面助手', target: '#work' },
  { name: 'JP 代理中枢', line: '日本链路代理面板 · 分流中枢', target: '#work' },
  { name: '备忘清单', line: '任务与订阅管理桌面应用', target: '#work' },
  { name: '小游戏系列', line: 'H5 小游戏合集 · 合成与堆叠', target: '#work' },
];
const TW_FACES = siteData.tiles?.length ? siteData.tiles : TW_FACES_DEFAULT;

export function initTileWall() {
  const stackEl = document.getElementById('twStack');
  const wallEl = document.getElementById('twWall');
  if (!stackEl || !wallEl) return;
  const deskMain = document.querySelector('#desk .section-width');
  const wallTitle = document.getElementById('twTitle');
  const canvas = document.getElementById('twCanvas');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let W = 0, H = 0, DPR = 1, S = 1;
  let CWd = GM_W, CHd = GM_H, STX = GM_ST, STY = GM_ROWSTEP, ROWS = 5, HALF_X = 420, HALF_Y = 200;

  const spriteCache = new Map();
  let borderSprite = null;
  let vigGrad = null;

  function computeLayout() {
    W = wallEl.clientWidth; H = wallEl.clientHeight;
    DPR = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    S = Math.min(Math.max(Math.min(W / 960, H / 600), 1.15), 2.3);
    CWd = GM_W * S; CHd = GM_H * S; STX = GM_ST * S; STY = GM_ROWSTEP * S;
    const c = Math.abs(Math.cos(TW_ROT)), s = Math.abs(Math.sin(TW_ROT));
    HALF_X = (W * c + H * s) / 2 + STX;
    HALF_Y = (W * s + H * c) / 2 + STY;
    ROWS = Math.max(5, Math.ceil((HALF_Y * 2) / STY) + 1);
    spriteCache.clear();
    borderSprite = null;
    buildVignette();
  }
  function fitFont(c, text, weight, basePx, maxW, family) {
    let px = basePx;
    while (px > 8) {
      c.font = weight + ' ' + px + 'px ' + family;
      if (c.measureText(text).width <= maxW) break;
      px -= 1;
    }
    return px;
  }
  function makeSprite(faceIdx, palIdx) {
    const key = faceIdx * 6 + palIdx;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const face = TW_FACES[faceIdx], pal = GM_PAL[palIdx];
    const cv = document.createElement('canvas');
    cv.width = Math.round(CWd * DPR); cv.height = Math.round(CHd * DPR);
    const c = cv.getContext('2d');
    c.scale(DPR, DPR);
    const rad = CWd * 0.098;
    const g = c.createLinearGradient(0, 0, CWd, CHd);
    g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
    rr(c, 0, 0, CWd, CHd, rad); c.fillStyle = g; c.fill();
    const FAM = '-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    c.globalAlpha = 0.75; c.fillStyle = '#FFFFFF';
    c.beginPath(); c.arc(18 * S, 18 * S, 8 * S, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
    c.fillStyle = '#FFFFFF'; c.textBaseline = 'alphabetic';
    fitFont(c, face.name, '700', CHd * 0.235, CWd - 24 * S, FAM);
    c.fillText(face.name, 12 * S, CHd * 0.60);
    c.globalAlpha = 0.88;
    fitFont(c, face.line, '400', CHd * 0.148, CWd - 24 * S, FAM);
    c.fillText(face.line, 12 * S, CHd * 0.83);
    c.globalAlpha = 0.45; c.fillStyle = '#FFFFFF';
    rr(c, 12 * S, CHd - 10 * S, 34 * S, 3.4 * S, 1.7 * S); c.fill();
    c.globalAlpha = 1;
    spriteCache.set(key, cv);
    return cv;
  }
  function makeBorderSprite() {
    if (borderSprite) return borderSprite;
    const pad = 3;
    const cv = document.createElement('canvas');
    cv.width = Math.round((CWd + pad * 2) * DPR); cv.height = Math.round((CHd + pad * 2) * DPR);
    const c = cv.getContext('2d');
    c.scale(DPR, DPR);
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 2;
    rr(c, pad, pad, CWd, CHd, CWd * 0.098); c.stroke();
    borderSprite = { cv, pad };
    return borderSprite;
  }
  function buildVignette() {
    vigGrad = ctx.createLinearGradient(0, 0, W, 0);
    vigGrad.addColorStop(0, 'rgba(18,18,24,.9)'); vigGrad.addColorStop(0.12, 'rgba(18,18,24,0)');
    vigGrad.addColorStop(0.88, 'rgba(18,18,24,0)'); vigGrad.addColorStop(1, 'rgba(18,18,24,.9)');
  }

  /* presence 状态机：目标切换时从当前值 inOut3 续接 */
  const PRES_DUR = 0.6;
  const pres = { from: 0, to: 0, t0: 0 };
  let presCur = 0;
  function presSet(target) {
    if (pres.to === target) return;
    pres.from = presCur; pres.to = target; pres.t0 = simNow();
  }
  function presStep() {
    presCur = pres.from + (pres.to - pres.from) * inOut3(seg(simNow() - pres.t0, 0, PRES_DUR));
  }

  const SMOOTH_TAU = 0.07;
  const ptr = { cx: 0, cy: 0, tx: 0, ty: 0, x: 0, y: 0, seen: false, has: false };
  function bindPointer(el) {
    function store(e) { ptr.cx = e.clientX; ptr.cy = e.clientY; ptr.has = true; }
    el.addEventListener('pointermove', e => { store(e); if (e.pointerType !== 'mouse') presSet(1); }, { passive: true });
    el.addEventListener('pointerenter', e => { store(e); if (e.pointerType === 'mouse') presSet(1); }, { passive: true });
    el.addEventListener('pointerdown', e => { store(e); if (e.pointerType !== 'mouse') presSet(1); }, { passive: true });
    el.addEventListener('pointerleave', () => { presSet(0); }, { passive: true });
    el.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') presSet(0); }, { passive: true });
    el.addEventListener('pointercancel', () => { presSet(0); }, { passive: true });
  }

  let lastU = 0, lastP = 0, lastDx = 0, lastDy = 0;
  function drawWall(u, p, dx, dy) {
    lastU = u; lastP = p; lastDx = dx; lastDy = dy;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#121218'; ctx.fillRect(0, 0, W, H);
    const inv = wallInvRot(dx, dy), lx = inv[0], ly = inv[1];
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.rotate(TW_ROT);
    for (let r = 0; r < ROWS; r++) {
      const y = (r - (ROWS - 1) / 2) * STY - CHd / 2;
      const off = gmDir(r) * gmSpd(r) * STX * u / TW_CYC + p * dx * (0.12 + 0.07 * r);
      const j0 = Math.floor((-HALF_X - off) / STX), j1 = Math.ceil((HALF_X - off) / STX);
      for (let j = j0; j <= j1; j++) {
        const x = j * STX + off - CWd / 2;
        const hov = p * clamp01(1 - Math.hypot((lx - (x + CWd / 2)) / (60 * S), (ly - (y + CHd / 2)) / (40 * S)));
        const sc = 1 + 0.08 * hov;
        ctx.save();
        ctx.translate(x + CWd / 2, y + CHd / 2); ctx.scale(sc, sc);
        ctx.globalAlpha = 0.55 + 0.45 * hov;
        ctx.drawImage(makeSprite(gmFaceIdx(r, j), gmPalIdx(r, j)), -CWd / 2, -CHd / 2, CWd, CHd);
        if (hov > 0.02) {
          const bs = makeBorderSprite();
          ctx.globalAlpha = hov;
          ctx.drawImage(bs.cv, -CWd / 2 - bs.pad, -CHd / 2 - bs.pad, CWd + bs.pad * 2, CHd + bs.pad * 2);
        }
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.fillStyle = vigGrad; ctx.fillRect(0, 0, W, H);
  }

  /* 点击命中：与绘制同一套数学（逆旋转 + 同一行偏移公式，
     视差偏移取最近一帧的 lastDx），命中卡面 → 跳对应哈希 */
  canvas.addEventListener('click', e => {
    if (trShown < 0.85) return;
    const rect = canvas.getBoundingClientRect();
    const inv = wallInvRot(e.clientX - rect.left - W / 2, e.clientY - rect.top - H / 2);
    const lx = inv[0], ly = inv[1];
    for (let r = 0; r < ROWS; r++) {
      const y = (r - (ROWS - 1) / 2) * STY - CHd / 2;
      if (ly < y || ly > y + CHd) continue;
      const off = gmDir(r) * gmSpd(r) * STX * lastU / TW_CYC + lastP * lastDx * (0.12 + 0.07 * r);
      const j = Math.round((lx + CWd / 2 - off) / STX);
      const x = j * STX + off - CWd / 2;
      if (lx >= x && lx <= x + CWd) {
        const face = TW_FACES[gmFaceIdx(r, j)];
        if (face) location.hash = face.target;
        return;
      }
    }
  });

  /* 固定步长模拟主循环：墙可见才跑 */
  const SIM_STEP = 1 / 60, SIM_MAX_SUB = 3;
  let simSteps = 0;
  function simNow() { return simSteps * SIM_STEP; }
  function makeStepper(stepFn) {
    let acc = 0;
    return function (dt) {
      acc += dt;
      let n = 0;
      while (acc >= SIM_STEP && n < SIM_MAX_SUB) { stepFn(); acc -= SIM_STEP; n++; }
      if (acc >= SIM_STEP) acc = 0;
      return n;
    };
  }
  let frameRect = null;
  function stepSim() {
    simSteps++;
    if (ptr.has && frameRect) {
      ptr.tx = ptr.cx - frameRect.left; ptr.ty = ptr.cy - frameRect.top;
      if (!ptr.seen) { ptr.x = ptr.tx; ptr.y = ptr.ty; ptr.seen = true; }
    }
    const k = 1 - Math.exp(-SIM_STEP / SMOOTH_TAU);
    ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k;
    presStep();
  }
  const stepFrame = makeStepper(stepSim);
  let rafId = 0, running = false, wallVisible = false;
  let lastTs = 0;
  function frame(ts) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    const dt = Math.min((ts - lastTs) / 1000, 0.25); lastTs = ts;
    frameRect = wallEl.getBoundingClientRect();
    stepFrame(dt);
    drawWall(simNow() % TW_CYC, presCur, ptr.x - W / 2, ptr.y - H / 2);
  }
  function startLoop() {
    if (running || reduceMotion.matches) return;
    running = true; lastTs = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function drawStatic() { drawWall(0, 0, 0, 0); }

  /* 覆盖转场：羽化溶解（带高 38vh→0、0.85 摘 mask）；端点写死锁定 */
  const RUNWAY_VH = 1.35, FEATHER_MAX = 38, FEATHER_END = 0.85, TR_TAU = 0.09;
  function featherVh(prog) { return prog >= FEATHER_END ? 0 : FEATHER_MAX * (1 - prog / FEATHER_END); }
  function maskForProg(prog) {
    if (prog >= FEATHER_END) return 'none';
    return 'linear-gradient(to bottom, rgba(0,0,0,0) 0, rgba(0,0,0,1) ' + featherVh(prog).toFixed(2) + 'vh)';
  }
  function smoothStep(shown, target, dt) {
    const v = shown + (target - shown) * (1 - Math.exp(-dt / TR_TAU));
    return Math.abs(target - v) < 0.001 ? target : v;
  }
  let trShown = 0, trTarget = 0, trRunning = false, trRaf = 0, trLast = 0;
  let trLatched = -1;
  function applyTransition(prog) {
    const mask = reduceMotion.matches ? 'none' : maskForProg(prog);
    wallEl.style.webkitMaskImage = mask;
    wallEl.style.maskImage = mask;
    if (deskMain) deskMain.style.opacity = String(1 - seg(prog, 0, 0.55));
    if (wallTitle) wallTitle.style.opacity = String(seg(prog, 0.7, 1));
  }
  function trFrame(ts) {
    if (!trRunning) return;
    const dt = Math.min((ts - trLast) / 1000, 0.05); trLast = ts;
    trShown = smoothStep(trShown, trTarget, dt);
    applyTransition(trShown);
    if (trShown === trTarget) {
      trRunning = false; trRaf = 0;
      if (trTarget === 0 || trTarget === 1) trLatched = trTarget;
      return;
    }
    trRaf = requestAnimationFrame(trFrame);
  }
  function onScroll() {
    const rect = stackEl.getBoundingClientRect();
    /* 墙顶到达视口底 = 0；墙顶到达视口顶 = 1/1.35；再滚完 35vh 跑道 = 1 */
    const t = clamp01((innerHeight - rect.top) / (RUNWAY_VH * innerHeight));
    if (t === trLatched && trShown === t) return;
    if (t !== trLatched) trLatched = -1;
    trTarget = t;
    if (reduceMotion.matches) {
      trShown = trTarget; applyTransition(trShown);
      if (trTarget === 0 || trTarget === 1) trLatched = trTarget;
      return;
    }
    if (!trRunning) {
      trRunning = true; trLast = performance.now();
      trRaf = requestAnimationFrame(trFrame);
    }
  }

  let resizeTimer = 0;
  function relayout() {
    computeLayout();
    if (reduceMotion.matches) drawStatic();
    onScroll();
  }
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 200); }, { passive: true });
  /* 尺寸自愈（2026-12-04 黑屏修复）：带着 #project/… 哈希加载时，
     initPageTransitions 会先给 body 加 .project-view，main 子元素
     （含 .tw-stack）被 display:none，本 init 量到的墙尺寸为 0、
     画布位图被定成 0×0；退出详情视图后墙恢复尺寸，但旧代码只有
     窗口 resize 才重新布局，于是墙永久黑屏（底色与羽化转场照常、
     图块永不出现）。ResizeObserver 在墙尺寸变化时重新布局，
     0→真实尺寸这一步即被接住；首报是 init 时的既有尺寸，跳过。 */
  if ('ResizeObserver' in window) {
    let roFirst = true;
    new ResizeObserver(() => {
      if (roFirst) { roFirst = false; return; }
      relayout();
    }).observe(wallEl);
  }
  addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (wallVisible) startLoop();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      wallVisible = entries[0].isIntersecting;
      if (wallVisible && !document.hidden) startLoop(); else stopLoop();
    }, { threshold: 0.04 }).observe(wallEl);
  } else {
    wallVisible = true; startLoop();
  }
  reduceMotion.addEventListener?.('change', () => {
    if (reduceMotion.matches) { stopLoop(); drawStatic(); } else if (wallVisible) startLoop();
    onScroll();
  });
  bindPointer(wallEl);
  computeLayout();
  if (reduceMotion.matches) drawStatic();
  onScroll();
}
