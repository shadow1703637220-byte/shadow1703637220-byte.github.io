/* ================================================================
   反色混合光标（2026-12-04 上站）：白色实心圆以 difference 混合叠加，
   经过之处文字与背景反色；移到大标题上半径放大、离开缩回。
   配方移植自 Motion Prompt #1-133「反色混合光标」
   （MIT License (c) 2026 Hannah · KittenJam #252；
    kit uxmotion © Seokwoooo）：
   - 圆 = 纯白 + difference（真代码为 Canvas globalCompositeOperation
     'difference' + #FFFFFF，真站以 CSS mix-blend-mode: difference 等价实现）
   - 位置滞后 0.08s：真代码取轨迹在 t−0.08 的位置；真站以指针历史
     缓冲采样 now−80ms 的位置（线性插值）等价实现
   - 半径 24→72px（2026-12-04 第三轮反馈加大：原 12→46 基础太小；
     真代码为 UXB_ramp 语义——每次状态切换从当前值出发、0.45s 内
     以 inOut3 缓到目标；真站照此实现可打断的 ramp）
   - 标题判定：真代码为指针落入标题包围盒；真站以指针位于作用域内
     h2/h3 标题元素上等价判定
   与规格摘要的出入（以真代码为准）：摘要的「0.3 秒进场、4.1–4.8 秒
   移出画面」是演示里预录指针轨迹的编排，元素代码本身没有淡入淡出，
   圆的存在与否是二值的；真站以「指针进/出作用域」二值显隐对应。
   作用域：仅 #about 与 #desk 两节。节内原生光标隐藏（圆即光标本体），
   但文本输入处（终端输入框等）例外：圆隐藏、保留 I-beam 输入光标。
   仅 (hover:hover) and (pointer:fine) 且非 reduced-motion 时启用。
   与压感文字共用 pointermove 监听、互不拦截；圆 pointer-events:none。
   ================================================================ */
const LAG_MS = 80;
const R_SMALL = 24, R_BIG = 72, RAMP_MS = 450;
const inOut3 = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = v => Math.min(1, Math.max(0, v));

export function initBlendCursor() {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sections = ['#about', '#desk'].map(s => document.querySelector(s)).filter(Boolean);
  if (!sections.length) return;

  const dot = document.createElement('div');
  dot.className = 'blend-cursor';
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);

  let enabled = false;
  let visible = false;
  let samples = [];            // {t, x, y} 指针历史（滞后采样用）
  let big = false;             // 当前是否悬停大标题
  let rampFrom = R_SMALL, rampTo = R_SMALL, rampT0 = -1e9;
  let rafId = 0;

  function radiusAt(now) {
    const k = inOut3(clamp01((now - rampT0) / RAMP_MS));
    return rampFrom + (rampTo - rampFrom) * k;
  }
  function setBig(next, now) {
    if (next === big) return;
    rampFrom = radiusAt(now);
    rampTo = next ? R_BIG : R_SMALL;
    rampT0 = now;
    big = next;
  }
  function posAt(t) {
    if (!samples.length) return null;
    if (t <= samples[0].t) return samples[0];
    for (let i = samples.length - 1; i > 0; i--) {
      const a = samples[i - 1], b = samples[i];
      if (a.t <= t && t <= b.t) {
        const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
    }
    return samples[samples.length - 1];
  }
  function frame(now) {
    rafId = 0;
    if (!visible) { dot.style.opacity = '0'; return; }
    const p = posAt(now - LAG_MS);
    if (!p) { dot.style.opacity = '0'; return; }
    const r = radiusAt(now);
    dot.style.opacity = '1';
    dot.style.width = dot.style.height = (r * 2).toFixed(1) + 'px';
    dot.style.transform = 'translate3d(' + (p.x - r).toFixed(1) + 'px,' + (p.y - r).toFixed(1) + 'px,0)';
    const settled = radiusAt(now) === rampTo;
    const last = samples[samples.length - 1];
    const catching = !!last && now - LAG_MS < last.t;
    if (!settled || catching) rafId = requestAnimationFrame(frame);
  }
  function wake() { if (!rafId) rafId = requestAnimationFrame(frame); }

  function onMove(event) {
    if (!enabled) return;
    const target = event.target;
    const inScope = target instanceof Element && !!target.closest('#about, #desk');
    const overField = inScope && !!target.closest('input, textarea, select, [contenteditable]');
    visible = inScope && !overField;
    if (!visible) {
      samples = [];
      setBig(false, performance.now());
      wake();
      return;
    }
    const now = performance.now();
    samples.push({ t: now, x: event.clientX, y: event.clientY });
    while (samples.length > 2 && samples[1].t < now - LAG_MS - 50) samples.shift();
    setBig(!!target.closest('#about h2, #about h3, #desk h2, #desk h3'), now);
    wake();
  }
  function onLeave() {
    visible = false;
    samples = [];
    setBig(false, performance.now());
    wake();
  }
  function apply() {
    enabled = fine.matches && !reduced.matches;
    sections.forEach(sec => sec.classList.toggle('bc-scope', enabled));
    dot.style.display = enabled ? '' : 'none';
    if (!enabled) onLeave();
  }
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  document.addEventListener('pointercancel', onLeave);
  fine.addEventListener('change', apply);
  reduced.addEventListener('change', apply);
  apply();
}
