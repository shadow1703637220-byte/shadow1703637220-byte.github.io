/* 首屏沙尘（2026-12-16 用户要求）：鼠标在首页首屏滑动时，光标后扬起灰白沙尘，
   与沙沙声（sound.js 的 initSandSound）同步。只对桌面精细指针启用；要求减弱
   动效时不生成粒子（声音仍由音效模块按手势解锁）。滚出首屏后停止。
   配方参考用户提供的录屏：拖动光标像砂纸擦过画面，扬起细小的灰白粉末。 */
import { initSandSound } from './sound.js';

export function initSandTrail() {
  const hero = document.querySelector('.hero');
  const stage = hero?.querySelector('.hero-stage');
  if (!hero || !stage) return;
  /* 只在右侧粒子人像上触发（2026-12-16 用户要求）：头与肩胸各用一个椭圆近似，
     空白处不出沙尘、也不出声；椭圆随舞台尺寸缩放。 */
  function hitPortrait(x, y) {
    const inEllipse = (cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    return inEllipse(W * 0.73, H * 0.33, W * 0.20, H * 0.30)
      || inEllipse(W * 0.78, H * 1.02, W * 0.35, H * 0.55);
  }
  function hitClient(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    return hitPortrait(clientX - rect.left, clientY - rect.top);
  }
  initSandSound(hero, hitClient);

  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'sand-trail';
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let W = 0, H = 0, raf = 0, prev = 0;
  const grains = [];
  const MAX = 550;
  const TAU = Math.PI * 2;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  const observer = new ResizeObserver(resize); observer.observe(stage);

  function spawn(x, y, k, vx, vy) {
    const count = Math.round(5 + k * 24);
    for (let i = 0; i < count && grains.length < MAX; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dust = Math.random() < 0.38;
      const burst = (0.2 + k) * (30 + Math.random() * 90);
      grains.push({
        x: x + (Math.random() - 0.5) * 22,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * burst * (dust ? 0.4 : 1) + (vx || 0) * 0.06,
        vy: Math.sin(angle) * burst * (dust ? 0.25 : 0.6) + (vy || 0) * 0.06 - (dust ? 2 : 8),
        life: dust ? 0.6 + Math.random() * 0.5 : 0.5 + Math.random() * 0.7,
        age: 0,
        size: dust ? 3 + Math.random() * 6 : 0.7 + Math.random() * 1.6,
        alpha: dust ? 0.16 : 0.52,
        dust,
        warm: Math.random() < 0.22,
      });
    }
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (prev || now)) / 1000 || 0.016); prev = now;
    ctx.clearRect(0, 0, W, H);
    let alive = false;
    for (let i = grains.length - 1; i >= 0; i--) {
      const grain = grains[i];
      grain.age += dt;
      if (grain.age >= grain.life) { grains.splice(i, 1); continue; }
      alive = true;
      grain.vx *= 0.92;
      grain.vy = grain.vy * 0.92 + 60 * dt;
      grain.x += grain.vx * dt; grain.y += grain.vy * dt;
      const fade = 1 - grain.age / grain.life;
      const alpha = fade * grain.alpha;
      const size = grain.size * (1 - fade * 0.5);
      if (grain.dust) {
        ctx.fillStyle = grain.warm ? `rgba(208,198,174,${alpha})` : `rgba(226,223,214,${alpha})`;
        ctx.beginPath(); ctx.arc(grain.x, grain.y, size, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = grain.warm ? `rgba(210,200,176,${alpha})` : `rgba(232,230,222,${alpha})`;
        ctx.fillRect(grain.x, grain.y, size, size);
      }
    }
    if (alive) wake(); else prev = 0;
  }

  let last = null;
  hero.addEventListener(window.PointerEvent ? 'pointermove' : 'mousemove', event => {
    if ((event.pointerType && event.pointerType !== 'mouse') || !fine.matches || reduced.matches || window.scrollY > 4) { last = null; return; }
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    if (x < 0 || y < 0 || x > W || y > H) { last = null; return; }
    if (!hitPortrait(x, y)) { last = null; return; }
    const t = performance.now();
    let k = 0, vx = 0, vy = 0;
    if (last) {
      const dt = Math.max(16, t - last.t);
      vx = (x - last.x) / dt * 1000; vy = (y - last.y) / dt * 1000;
      k = Math.min(1, Math.hypot(vx, vy) / 1500);
    }
    last = { x, y, t };
    if (k > 0.02) { spawn(x, y, k, vx, vy); wake(); }
  }, { passive: true });
  hero.addEventListener(window.PointerEvent ? 'pointerleave' : 'mouseleave', () => { last = null; }, { passive: true });
  addEventListener('blur', () => { last = null; });
}