// Static artwork with compositor-friendly scroll transitions; no canvas redraws.
// 2026-12-04：第一场→第二场改圆形扩张转场（用户点名要页脚圆扩的顺滑感，
// 替换原先第二场横滑入场＋首屏画面缩放淡出的生硬拼接）：映射与
// circle-reveal.js 同一套（Motion Prompt #1-087），细节见下方 renderCircle。
export function initHero() {
  const hero = document.querySelector('.hero');
  const scene = hero.querySelector('.hero-fallback');
  const scene2 = hero.querySelector('.hero-scene2');
  const stage = hero.querySelector('.hero-stage');
  const intro = hero.querySelector('.hero-introduction');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = n => Math.max(0, Math.min(1, n));
  const animations = [];
  const tracks = [];
  let frame = 0, lastProgress = -1;
  const timeline = typeof ViewTimeline === 'function' ? new ViewTimeline({ subject: hero, axis: 'block', inset: '0px' }) : null;

  // The galaxy is a static vector layer: rendered once instead of rebuilt on scroll.
  const ns = 'http://www.w3.org/2000/svg';
  const galaxy = document.createElementNS(ns, 'svg');
  galaxy.classList.add('hero-galaxy');
  galaxy.setAttribute('viewBox', '0 0 1000 600');
  galaxy.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 12; i++) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', `M 530 ${290 + i * 2} C 690 ${340 + i * 3}, 650 ${150 + i * 2}, 830 ${190 + i * 2} S 1000 ${160 + i * 2}, 1050 100`);
    path.setAttribute('stroke', i % 3 === 0 ? '#ddd6a6' : '#a8c8e5');
    path.setAttribute('stroke-width', i % 3 === 0 ? '1' : '.6');
    galaxy.append(path);
  }
  // 银河线属于第二场：放进圆扩层，隨圆一起被揭开（在介绍内容之下）。
  scene2.insertBefore(galaxy, intro);

  function track(element, start, end, from, to) {
    const keyframes = [
      { ...from, offset: 0 }, { ...from, offset: start },
      { ...to, offset: end }, { ...to, offset: 1 },
    ];
    const animation = element.animate(keyframes, timeline ? {
      timeline, rangeStart: 'contain 0%', rangeEnd: 'contain 100%', fill: 'both',
    } : { duration: 1000, fill: 'both' });
    animations.push(animation);
    if (!timeline) { animation.pause(); animation.currentTime = 0; tracks.push(animation); }
  }
  function setup() {
    animations.splice(0).forEach(animation => animation.cancel());
    tracks.length = 0;
    hero.classList.toggle('is-painted', !reduced.matches);
    if (!reduced.matches) {
      // 只剩三条氛围轨道：夜幕轻微变糊、字幕与滚动提示早早退场。
      // 首屏画面与第二场的进出全部交给下方圆形扩张（renderCircle），
      // 不再走 WAAPI 轨道，避免两套机制抢同一批属性。
      track(hero.querySelector('.hero-night'), 0, .58, { filter: 'blur(0px) brightness(1)' }, { filter: 'blur(12px) brightness(.72)' });
      track(hero.querySelector('.hero-caption'), .04, .34, { opacity: 1 }, { opacity: 0 });
      track(hero.querySelector('.scroll-cue'), 0, .22, { opacity: 1 }, { opacity: 0 });
    }
    lastProgress = -1; schedule();
  }

  /* ---- 第二场圆形扩张（2026-12-04）----
     映射与页脚圆扩（circle-reveal.js）逐项同源（Motion Prompt #1-087）：
     R = cp × 舞台半对角线（px 实算、圆心在舞台中心）、第一场（粒子/原图
     所在 .hero-fallback）scale 1→0.8 且 alpha 1→0、第二场内容 scale
     1.2→1 无淡入、显示进度以 τ=60ms 平滑追赶滚动、焦点阈值 cp≥0.98。
     cp 由 hero 滚动进度折算：进度 0.08 起圆、0.80 盖满（hero 总跑道
     130svh，折合约 104svh 的转场行程，与圆扩 Demo 的 160vh 同量级），
     余下跑道是第二场的停留。reduced-motion 时圆扩降级为交叉淡化
     （且 hero 在 CSS 里塌回一屏、第二场整体隐藏，与本站既有降级一致）。 */
  const clamp01 = n => Math.max(0, Math.min(1, n));
  let rawCp = 0, chaseCp = 0, dispCp = -1, crFrame = 0, crLast = 0;
  const cpFromProgress = p => clamp01((p - 0.08) / 0.72);
  function renderCircle(cp) {
    dispCp = cp;
    const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight;
    if (reduced.matches) {
      scene2.style.clipPath = 'none';
      scene2.style.opacity = String(cp);
      scene2.style.visibility = cp <= 0 ? 'hidden' : 'visible';
    } else {
      scene2.style.opacity = '';
      scene2.style.visibility = cp <= 0.001 ? 'hidden' : 'visible';
      scene2.style.clipPath = `circle(${(cp * Math.hypot(w / 2, h / 2)).toFixed(1)}px at ${(w / 2).toFixed(1)}px ${(h / 2).toFixed(1)}px)`;
    }
    intro.style.scale = String(1.2 - 0.2 * cp);
    scene.style.transform = `scale(${(1 - 0.2 * cp).toFixed(4)})`;
    scene.style.opacity = String(1 - cp);
    intro.inert = cp < 0.98;
  }
  function chaseTick(now) {
    crFrame = 0;
    const dt = Math.min(100, now - crLast); crLast = now;
    if (reduced.matches) chaseCp = rawCp;
    else {
      const k = 1 - Math.exp(-dt / 60);
      chaseCp += (rawCp - chaseCp) * k;
      if (Math.abs(rawCp - chaseCp) < 0.0004) chaseCp = rawCp;
    }
    if (chaseCp !== dispCp) renderCircle(chaseCp);
    if (chaseCp !== rawCp) { crLast = performance.now(); crFrame = requestAnimationFrame(chaseTick); }
  }
  function chase() { if (!crFrame) { crLast = performance.now(); crFrame = requestAnimationFrame(chaseTick); } }
  function update() {
    frame = 0;
    const rect = hero.getBoundingClientRect();
    const progress = reduced.matches ? 0 : clamp(-rect.top / Math.max(1, hero.offsetHeight - stage.offsetHeight));
    if (progress === lastProgress) return;
    lastProgress = progress;
    rawCp = cpFromProgress(progress);
    chase();
    // Older browsers use the same opacity/transform transitions, once per scroll frame.
    tracks.forEach(animation => { animation.currentTime = progress * 1000; });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  ['scroll', 'resize', 'page-transition-end'].forEach(type => addEventListener(type, schedule, { passive: true }));
  reduced.addEventListener('change', () => {
    [hero.querySelector('.hero-night'), hero.querySelector('.hero-portrait'), hero.querySelector('.hero-particles'), hero.querySelector('.hero-static-name'), hero.querySelector('.hero-caption'), hero.querySelector('.scroll-cue'), galaxy, ...intro.querySelectorAll('[style]')].filter(Boolean).forEach(el => {
      el.style.removeProperty('opacity'); el.style.removeProperty('transform'); el.style.removeProperty('filter');
    });
    scene.style.removeProperty('opacity'); scene.style.removeProperty('transform');
    scene2.style.removeProperty('clip-path'); scene2.style.removeProperty('visibility'); scene2.style.removeProperty('opacity');
    intro.style.removeProperty('scale');
    rawCp = 0; chaseCp = 0; dispCp = -1;
    setup();
  });
  setup();
}
