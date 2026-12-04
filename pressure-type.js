/* ================================================================
   压感文字（2026-12-03 上站）：指针靠近时，标题逐字横向撑开、增粗、
   颜色饱和，离开后平滑复原。配方移植自压感文字真交互版，
   原始来源 Motion Prompt #1-202（MIT © 2026 sadjjk）：
   权重永远按「中性布局」（全体字母取静止缩放时的排版）中心计算，
   切断「变宽 → 中心漂移 → 权重再变」的反馈环；颜色比几何快 1.4 倍
   饱和；描边按缩放反比补偿。
   应用于 5 个标题：页脚 Let's work together. / 名字档案 / 足迹 /
   创作桌面（带随字移动的手绘下划线，替代原静态 swoosh）/ 关于三行版。
   标题原文从 DOM 读取，拆字后以 aria-label 保留完整文本。
   ================================================================ */
const PT = {
  SX0: 0.92, SX1: 1.30, SY1: 1.06,
  STROKE_MAX: 2.2, GAIN: 1.4, GRAY_MIX: 0.55,
  SIGMA_X: 60, SIGMA_Y: 70, REF_SIZE: 76,
  GAP_RATIO: 4 / 76, TAU: 80,
  clamp: (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  mix: (a, b, t) => a + (b - a) * t,
  gauss(dx, dy, sx, sy) { const a = dx / sx, b = dy / sy; return Math.exp(-a * a) * Math.exp(-b * b); },
  sxFor(q) { return PT.mix(PT.SX0, PT.SX1, q); },
  syFor(q) { return PT.mix(1, PT.SY1, q); },
  strokeFor(q, sx) { return PT.STROKE_MAX * q / sx; },
  grayMix(q) { return PT.GRAY_MIX * (1 - PT.clamp(q * PT.GAIN)); },
  hexRGB(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); },
  mixColor(base, gray, t) {
    const r = Math.round(PT.mix(base[0], gray[0], t));
    const g = Math.round(PT.mix(base[1], gray[1], t));
    const b = Math.round(PT.mix(base[2], gray[2], t));
    return `rgb(${r},${g},${b})`;
  },
  neutralCenters(gws, gap, W, lead = 0) {
    const total = gws.reduce((s, v) => s + v * PT.SX0, 0) + gap * (gws.length - 1);
    let x = (W - total) / 2 + lead / 2;
    const centers = gws.map(v => { const c = x + v * PT.SX0 / 2; x += v * PT.SX0 + gap; return c; });
    return { centers, total, startX: (W - total) / 2 + lead / 2 };
  },
  lineLayout(gws, sxs, gap, W, lead = 0) {
    const total = gws.reduce((s, v, i) => s + v * sxs[i], 0) + gap * (gws.length - 1);
    let x = (W - total) / 2 + lead / 2;
    const starts = gws.map((v, i) => { const s = x; x += v * sxs[i] + gap; return s; });
    return { starts, total, startX: starts.length ? starts[0] : x };
  },
  smooth(q, target, dtMs) { return q + (target - q) * (1 - Math.exp(-dtMs / PT.TAU)); },
};
const PT_BLUE = '#4D5BFF';

/* accents 的键为「行-字序」，与定版 Demo 的对应关系一致 */
const PT_TARGETS = [
  { sel: '.contact-heading h2', base: '#FFFFFF', gray: '#8E8A97', accents: { '1-8': 1 }, avatar: true },
  { sel: '.photo-archive .archive-copy h2', base: '#14233F', gray: '#9A97A3', accents: {} },
  { sel: '.footprints-heading h2', base: '#14233F', gray: '#9A97A3', accents: { '0-4': 1 } },
  { sel: '#desk-title', base: '#14233F', gray: '#9A97A3', accents: {}, underline: { line: 0, from: 5, to: 9 } },
  { sel: '#about .intro-main h2', base: '#191920', gray: '#9A97A3', accents: {} },
];

/* 从标题现有 DOM 拆出行：文本节点累积、BR 换行、IMG 记为头像、其余元素递归取文本 */
function extractLines(h2) {
  const lines = [[]];
  const walk = node => {
    node.childNodes.forEach(child => {
      if (child.nodeType === 3) {
        [...child.textContent].forEach(ch => lines[lines.length - 1].push({ ch }));
      } else if (child.nodeName === 'BR') lines.push([]);
      else if (child.nodeName === 'IMG') lines[lines.length - 1].push({ img: child });
      else if (child.nodeName === 'SVG') { /* 静态 swoosh 由追随下划线替代，跳过 */ }
      else walk(child);
    });
  };
  walk(h2);
  return lines.filter(line => line.length);
}

export function initPressureType() {
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const measureCtx = document.createElement('canvas').getContext('2d');
  const blocks = [];

  for (const def of PT_TARGETS) {
    const h2 = document.querySelector(def.sel);
    /* 2026-12-04 教训：About 标题的选择器曾写成 #about .section-heading h2
       （页面无此结构）而被静默跳过、整处失效。命中失败必须留痕，不许再静默。 */
    if (!h2) { console.warn('[pressure-type] 目标未命中，已跳过：', def.sel); continue; }
    const rawLines = extractLines(h2);
    if (!rawLines.length) continue;
    const originalLabel = h2.textContent.replace(/\s+/g, ' ').trim();
    const block = {
      def, h2,
      sec: h2.closest('section, footer') || h2.parentElement,
      baseRGB: PT.hexRGB(def.base), grayRGB: PT.hexRGB(def.gray),
      lines: [], present: false, hasPointer: false, px: 0, py: 0,
      fs: 0, gap: 0, sigX: 0, sigY: 0, lineH: 0, avatarEl: null, underlineEl: null, maxQ: 0, measuredW: 0,
    };
    h2.classList.add('pressure-type');
    h2.setAttribute('aria-label', originalLabel);
    h2.replaceChildren();
    rawLines.forEach((items, li) => {
      const lineEl = document.createElement('span');
      lineEl.className = 'pt-line';
      lineEl.setAttribute('aria-hidden', 'true');
      const line = { el: lineEl, chars: [], lead: 0 };
      items.forEach(item => {
        if (item.img) {
          if (def.avatar) {
            item.img.classList.add('pt-avatar');
            lineEl.append(item.img);
            block.avatarEl = item.img;
          }
          return;
        }
        const span = document.createElement('span');
        span.className = 'ch';
        span.textContent = item.ch;
        lineEl.append(span);
        const ci = line.chars.length;
        line.chars.push({ el: span, ch: item.ch, gw: 0, cx: 0, cy: 0, q: 0, accent: !!def.accents[li + '-' + ci] });
      });
      if (def.underline && def.underline.line === li) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'u-line');
        svg.setAttribute('viewBox', '0 0 100 14');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.innerHTML = '<path d="M1.5 10 Q 30 2 55 8 T 98.5 6" fill="none" stroke="#6d84b8" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>';
        lineEl.append(svg);
        block.underlineEl = svg;
      }
      h2.append(lineEl);
      block.lines.push(line);
    });
    const sec = block.sec;
    sec.addEventListener('pointermove', e => { block.px = e.clientX; block.py = e.clientY; block.hasPointer = true; block.present = true; wake(); });
    sec.addEventListener('pointerdown', e => { block.px = e.clientX; block.py = e.clientY; block.hasPointer = true; block.present = true; wake(); });
    sec.addEventListener('pointerenter', () => { block.present = true; wake(); });
    sec.addEventListener('pointerleave', () => { block.present = false; block.hasPointer = false; wake(); });
    blocks.push(block);
  }
  if (!blocks.length) return;

  function measureBlock(block) {
    const cs = getComputedStyle(block.h2);
    const fs = parseFloat(cs.fontSize);
    block.fs = fs;
    block.gap = fs * PT.GAP_RATIO;
    block.sigX = PT.SIGMA_X * fs / PT.REF_SIZE;
    block.sigY = PT.SIGMA_Y * fs / PT.REF_SIZE;
    const lh = parseFloat(cs.lineHeight);
    block.lineH = Number.isFinite(lh) ? lh : fs * 1.18;
    measureCtx.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
    const W = block.h2.clientWidth;
    block.measuredW = W;
    block.lines.forEach((line, li) => {
      line.el.style.columnGap = block.gap + 'px';
      line.chars.forEach(c => { c.gw = measureCtx.measureText(c.ch).width; });
      let lead = 0;
      if (block.avatarEl && li === 0) {
        const am = block.fs * 0.16;
        block.avatarEl.style.marginRight = am + 'px';
        lead = block.avatarEl.offsetWidth + am + block.gap;
      }
      line.lead = lead;
      const { centers } = PT.neutralCenters(line.chars.map(c => c.gw), block.gap, W, lead);
      line.chars.forEach((c, i) => { c.cx = centers[i]; c.cy = li * block.lineH + block.lineH / 2; });
    });
  }

  function applyBlock(block) {
    const W = block.h2.clientWidth;
    block.lines.forEach((line, li) => {
      const sxs = line.chars.map(c => PT.sxFor(c.q));
      const lay = PT.lineLayout(line.chars.map(c => c.gw), sxs, block.gap, W, line.lead);
      line.chars.forEach((c, i) => {
        const sx = sxs[i], q = c.q;
        c.el.style.width = (c.gw * sx).toFixed(2) + 'px';
        c.el.style.transform = `scale(${sx.toFixed(4)}, ${PT.syFor(q).toFixed(4)})`;
        const col = c.accent ? PT_BLUE : PT.mixColor(block.baseRGB, block.grayRGB, REDUCED ? 0 : PT.grayMix(q));
        c.el.style.color = col;
        const sw = PT.strokeFor(q, sx);
        c.el.style.webkitTextStroke = (!REDUCED && sw > 0.03) ? `${sw.toFixed(2)}px ${col}` : '0px rgba(0,0,0,0)';
      });
      const u = block.def.underline;
      if (block.underlineEl && u && u.line === li) {
        const el = block.underlineEl;
        /* 下划线字序（5..9）按原标题「把好奇心，留在桌面上。」定版。
           标题现由后台数据驱动、可长可短：字序先钳到本行实际字数，
           整行不足时隐藏下划线。绝不能在此抛错——2026-12-05 图块墙
           黑屏真因：标题被改短到 8 字后 chars[9] 为 undefined，
           applyBlock 抛 TypeError，initPressureType 之后 initTileWall
           等一串初始化全部未执行，墙的 canvas 从未被绘制；且下划线
           SVG 没等到尺寸设置、以默认 100%×100% 撑满整行画成粗带。 */
        const last = line.chars.length - 1;
        const fi = Math.min(u.from, last);
        const ti = Math.min(u.to, last);
        if (fi < 0 || ti < fi) {
          el.style.display = 'none';
        } else {
          el.style.display = '';
          const from = lay.starts[fi];
          const to = lay.starts[ti] + line.chars[ti].gw * sxs[ti];
          el.style.left = from.toFixed(1) + 'px';
          el.style.width = Math.max(0, to - from).toFixed(1) + 'px';
          el.style.height = Math.max(8, block.fs * 0.16) + 'px';
          el.style.top = (block.fs * 1.04) + 'px';
        }
      }
    });
  }

  let rafId = 0, lastTs = 0;
  function wake() {
    if (REDUCED || rafId) return;
    lastTs = 0;
    rafId = requestAnimationFrame(frame);
  }
  function frame(ts) {
    rafId = 0;
    const dt = lastTs ? Math.min(50, ts - lastTs) : 16.7;
    lastTs = ts;
    let alive = false;
    for (const block of blocks) {
      let px = 0, py = 0, has = false;
      if (block.present && block.hasPointer) {
        const r = block.h2.getBoundingClientRect();
        px = block.px - r.left; py = block.py - r.top; has = true;
      }
      let blockMax = 0;
      for (const line of block.lines) {
        for (const c of line.chars) {
          const target = has ? PT.gauss(px - c.cx, py - c.cy, block.sigX, block.sigY) : 0;
          c.q = PT.smooth(c.q, target, dt);
          if (c.q > blockMax) blockMax = c.q;
        }
      }
      block.maxQ = blockMax;
      applyBlock(block);
      if (block.present || blockMax > 0.002) alive = true;
    }
    if (alive) rafId = requestAnimationFrame(frame);
  }

  function measureAll() { blocks.forEach(b => { measureBlock(b); applyBlock(b); }); }
  measureAll();
  if (document.fonts?.ready) document.fonts.ready.then(measureAll);
  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measureAll, 150);
  });
  /* 尺寸自愈（2026-12-04 隐患预防，与图块墙黑屏同机理）：带着
     #project/… 哈希加载时，initPageTransitions 先给 body 加
     .project-view，main 内的标题被 display:none，measureAll 量到的
     clientWidth 为 0，逐字中性中心按 0 宽算出并缓存；退出详情视图
     后标题恢复宽度却无人重测，悬停权重中心永久偏移（恢复路径原本
     只有窗口 resize 与 fonts.ready）。ResizeObserver 在标题宽度
     变化时按新宽度重测；首报是 init 时的既有宽度，跳过；宽度未
     变或仍为 0 时不重测。 */
  if ('ResizeObserver' in window) {
    for (const block of blocks) {
      let roFirst = true;
      new ResizeObserver(() => {
        if (roFirst) { roFirst = false; return; }
        const w = block.h2.clientWidth;
        if (w && w !== block.measuredW) { measureBlock(block); applyBlock(block); }
      }).observe(block.h2);
    }
  }
}
