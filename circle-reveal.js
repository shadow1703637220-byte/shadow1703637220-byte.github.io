/* ================================================================
   圆形扩张转场（2026-12-03 上站）：从文章区滑向页脚时，深色 Contact
   章以视口中心为圆心、被一个随滚动扩张的圆揭开；上一章（名字档案）
   同步缩小淡出。映射函数移植自圆形扩张真交互版，原始配方
   Motion Prompt #1-087（Hannah / kit uxmotion by Seokwoooo）：
   R = p × 视口半对角线、第一章 scale 1→0.8 / alpha 1→0、
   第二章 scale 1.2→1 无淡入、焦点阈值 p≥0.98 / p>0.6、显示进度以
   60ms 时间常数平滑追赶滚动。
   与 Demo 的差异：Demo 是独立双页舞台；真站为流式长页，故第二章即
   页脚本体（clip-path 圆心按页脚矩形换算到元素坐标）、第一章为其
   上方的名字档案节，页面流与锚点导航保持原样。
   ================================================================ */
const clamp01 = v => Math.min(1, Math.max(0, v));
const radiusFor = (p, w, h) => p * Math.hypot(w / 2, h / 2);
const ch1Scale = p => 1 - 0.2 * p;
const ch1Alpha = p => 1 - p;
const ch2Scale = p => 1.2 - 0.2 * p;
const ch2Inert = p => p < 0.98;
const ch1Inert = p => p > 0.6;

export function initCircleReveal() {
  const footer = document.querySelector('footer#contact');
  const archive = document.querySelector('.photo-archive');
  if (!footer) return;
  const footerInner = footer.querySelector('.footer-inner');
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = 60;

  let rawP = 0, dispP = -1, chaseP = 0;
  let rafId = 0, lastT = 0;
  let ch1Off = false, ch2Off = true;

  function setInert(el, off) {
    if (!el) return;
    el.toggleAttribute('inert', off);
    el.setAttribute('aria-hidden', off ? 'true' : 'false');
  }
  setInert(footer, true);

  function render(p) {
    dispP = p;
    const w = innerWidth, h = innerHeight;
    const rect = footer.getBoundingClientRect();
    if (REDUCED) {
      footer.style.clipPath = 'none';
      footer.style.opacity = String(p);
      footer.style.visibility = p <= 0 ? 'hidden' : 'visible';
    } else {
      footer.style.opacity = '';
      footer.style.visibility = p <= 0.001 ? 'hidden' : 'visible';
      const cx = w / 2 - rect.left;
      const cy = h / 2 - rect.top;
      footer.style.clipPath = 'circle(' + radiusFor(p, w, h).toFixed(1) + 'px at ' + cx.toFixed(1) + 'px ' + cy.toFixed(1) + 'px)';
    }
    if (archive) {
      archive.style.transform = 'scale(' + ch1Scale(p).toFixed(4) + ')';
      archive.style.opacity = String(ch1Alpha(p));
    }
    if (footerInner) footerInner.style.scale = String(ch2Scale(p).toFixed(4));
    const off2 = ch2Inert(p);
    if (off2 !== ch2Off) { ch2Off = off2; setInert(footer, off2); footer.classList.toggle('cr-live', !off2); }
    const off1 = ch1Inert(p);
    if (off1 !== ch1Off) {
      ch1Off = off1; setInert(archive, off1);
      if (archive) archive.style.pointerEvents = off1 ? 'none' : '';
    }
  }

  function tick(now) {
    rafId = 0;
    const dt = Math.min(100, now - lastT); lastT = now;
    if (REDUCED) {
      chaseP = rawP;
    } else {
      const k = 1 - Math.exp(-dt / TAU);
      chaseP += (rawP - chaseP) * k;
      if (Math.abs(rawP - chaseP) < 0.0004) chaseP = rawP;
    }
    if (chaseP !== dispP) render(chaseP);
    if (chaseP !== rawP) { lastT = performance.now(); rafId = requestAnimationFrame(tick); }
  }
  function wake() {
    if (!rafId) { lastT = performance.now(); rafId = requestAnimationFrame(tick); }
  }
  function onScroll() {
    const rect = footer.getBoundingClientRect();
    rawP = clamp01((innerHeight - rect.top) / innerHeight);
    wake();
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { onScroll(); if (dispP >= 0) render(dispP); });

  onScroll();
  render(rawP);
}
