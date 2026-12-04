/* ================================================================
   流动菜单（2026-12-03 上站）：侧边导航每行悬停时，一条奶油色色带按
   指针跨界方向滑入盖满整行，带内是「英文名 + 中文名 + 彩点」的横向
   跑马灯；离开时按离开边滑出。逐行色带状态机（位置连续、可中途反向）
   移植自流动菜单真交互版，原始配方 Motion Prompt #1-227。
   与 Demo 的差异：挂载点是真站抽屉菜单 .side-menu 的既有链接（不新建
   浮层、不拦截点击，站内导航仍走 transitions.js）；行数据从 DOM 读取，
   圆点配色沿 Demo 五色（前四色为原版 FM_DOTS，第五色同风格延展）。
   ================================================================ */
const FM_DOTS = ['#FF6B3D', '#3D7BFF', '#22B07D', '#B04DFF', '#FFB02E'];
const FM_DUR = 0.35;
const out3 = t => 1 - Math.pow(1 - t, 3);

/* 逐行色带状态机：pos ∈ [-1, 1]，0 = 盖满本行，-1 = 整带在本行上方，+1 = 在下方。 */
class BandSM {
  constructor(dur = FM_DUR) {
    this.dur = dur;
    this.pos = 1; this.from = 1; this.to = 1; this.t = 1;
  }
  _go(to) {
    this.from = this.pos; this.to = to;
    if (this.dur === 0) { this.pos = to; this.t = 1; } else { this.t = 0; }
  }
  enter(dir) { if (Math.abs(this.pos) >= 1) this.pos = dir; this._go(0); }
  leave(dir) { this._go(dir); }
  update(dt) {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur);
      this.pos = this.from + (this.to - this.from) * out3(this.t);
    }
    return this.pos;
  }
  get animating() { return this.t < 1; }
  get visible() { return Math.abs(this.pos) < 1; }
}
/* 方向判定用「跨界边」，不用速度符号 */
function enterDir(top, bottom, y, lastY) {
  if (lastY !== null && lastY !== undefined) {
    if (lastY <= top) return -1;
    if (lastY >= bottom) return 1;
  }
  return (y - top) <= (bottom - y) ? -1 : 1;
}
function leaveDir(top, bottom, y, lastDY) {
  if (y <= top) return -1;
  if (y >= bottom) return 1;
  if (lastDY) return lastDY > 0 ? 1 : -1;
  return (y - top) <= (bottom - y) ? -1 : 1;
}

export function initFlowingMenu() {
  const menu = document.querySelector('.side-menu');
  if (!menu) return;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const links = [...menu.querySelectorAll('nav a')];
  const rows = links.map((a, idx) => {
    const en = a.querySelector('.link-en')?.textContent || a.textContent.trim();
    const zh = a.querySelector('.link-zh')?.textContent || '';
    const band = document.createElement('span');
    band.className = 'fm-band';
    band.setAttribute('aria-hidden', 'true');
    const track = document.createElement('span');
    track.className = 'fm-track';
    const unit = document.createElement('span');
    unit.className = 'fm-unit';
    const uEn = document.createElement('span'); uEn.className = 'u-en'; uEn.textContent = en;
    const uZh = document.createElement('span'); uZh.className = 'u-zh'; uZh.textContent = zh;
    const uGap = document.createElement('span'); uGap.className = 'u-gap';
    const uDot = document.createElement('span'); uDot.className = 'u-dot';
    uDot.style.background = FM_DOTS[idx % FM_DOTS.length];
    uGap.append(uDot);
    unit.append(uEn, uZh, uGap);
    track.append(unit);
    band.append(track);
    a.append(band);
    return {
      el: a, band, track, unit,
      sm: new BandSM(REDUCED ? 0 : FM_DUR),
      unitW: 0, spd: 0, hover: false,
    };
  });

  function layoutMarquee() {
    for (const r of rows) {
      const bandFont = parseFloat(getComputedStyle(r.band).fontSize);
      r.spd = 70 * bandFont / 22;
      r.unitW = r.unit.getBoundingClientRect().width;
      if (!r.unitW) continue;
      const need = Math.ceil(r.el.clientWidth / r.unitW) + 2;
      while (r.track.children.length < need) r.track.appendChild(r.unit.cloneNode(true));
      while (r.track.children.length > need) r.track.removeChild(r.track.lastChild);
    }
  }

  let rafId = null, lastTs = 0, mqTime = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts;
    if (!REDUCED) mqTime += dt;
    let keep = false;
    for (const r of rows) {
      r.sm.update(dt);
      r.band.style.transform = 'translateY(' + (r.sm.pos * 100) + '%)';
      if (r.unitW) r.track.style.transform = 'translateX(' + (-((mqTime * r.spd) % r.unitW)) + 'px)';
      if (r.sm.animating || (!REDUCED && r.sm.visible)) keep = true;
    }
    rafId = keep ? requestAnimationFrame(frame) : null;
  }
  function kick() {
    if (rafId === null) { lastTs = performance.now(); rafId = requestAnimationFrame(frame); }
  }

  let prevY = null, lastDY = 0;
  /* 未悬停先行触发的防线（第五轮·根治）：第四轮只闸了 pointerenter
     一条路，带子照样自播——漏掉的激活路径逐条落闸：
     ① 自动聚焦（本轮实锤）：src.js 打开菜单时把焦点送到首行链接，
        旧 focus 处理未设防，带子每次打开必进场。现 focus 只认键盘
        Tab 导航（kbNav，指针按下即清零），程序性聚焦不触发。
     ② 合成 pointermove：布局/动画变化会让浏览器以「坐标不变」补
        发 pointermove，旧逻辑见 move 就武装并补触发指针正下方的
        行。现武装要求相邻两次 move 坐标确有变化，且武装瞬间只记
        基线行、绝不补触发。
     ③ 滑入合成的 pointerenter：面板与各行打开时滑入静止指针下方，
        浏览器会合成 pointerenter——不再用它激活，改由 pointermove
        逐帧命中判定：指针没动就没有带位移的 move，几何自己滑过
        来不算进入；只有武装后指针真实跨入另一行才算新鲜进入。 */
  let armed = false;    // 本次打开内出现过坐标确有变化的 pointermove
  let kbNav = false;    // 最近的输入方式是键盘 Tab（焦点导航）
  let lastMX = null, lastMY = null;
  let baseRow = -1;     // 指针当前所在行（基线，变化才触发进/出）
  let activeRow = -1;   // 已激活带子的行
  const rowAt = (x, y) => {
    for (let i = 0; i < rows.length; i++) {
      const rect = rows[i].el.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return i;
    }
    return -1;
  };
  const enterRow = (i, y, fromY) => {
    const r = rows[i], rect = r.el.getBoundingClientRect();
    r.hover = true; activeRow = i;
    r.sm.enter(enterDir(rect.top, rect.bottom, y, fromY));
    kick();
  };
  const leaveRow = (i, y) => {
    const r = rows[i], rect = r.el.getBoundingClientRect();
    r.hover = false; if (activeRow === i) activeRow = -1;
    r.sm.leave(leaveDir(rect.top, rect.bottom, y, lastDY));
    kick();
  };
  document.addEventListener('keydown', e => { if (e.key === 'Tab') kbNav = true; }, true);
  document.addEventListener('pointerdown', () => { kbNav = false; }, true);
  menu.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const moved = lastMX !== null && (e.clientX !== lastMX || e.clientY !== lastMY);
    const fromY = prevY;
    if (prevY !== null) { const d = e.clientY - prevY; if (d !== 0) lastDY = d; }
    prevY = e.clientY;
    const idx = rowAt(e.clientX, e.clientY);
    lastMX = e.clientX; lastMY = e.clientY;
    if (!armed) {
      /* 未武装（含武装瞬间）：只更新基线行，指针正下方的行不补触发 */
      baseRow = idx;
      if (moved) armed = true;
      return;
    }
    if (!moved || idx === baseRow) return;
    if (activeRow >= 0) leaveRow(activeRow, e.clientY);
    baseRow = idx;
    if (idx >= 0) enterRow(idx, e.clientY, fromY);
  }, { passive: true });

  for (const r of rows) {
    r.el.addEventListener('focus', () => {
      if (!kbNav) return;
      r.kb = true;
      r.sm.enter(-1);
      kick();
    });
    r.el.addEventListener('blur', () => {
      if (r.kb && !r.hover) { r.sm.leave(-1); kick(); }
      r.kb = false;
    });
  }
  menu.addEventListener('pointerleave', e => {
    if (activeRow >= 0) leaveRow(activeRow, e.clientY);
    baseRow = -1;
    lastMX = null; lastMY = null;
    prevY = null;
  });

  /* 菜单每次打开时重排跑马灯（字体/尺寸可能已变）并重新落闸；
     关闭时复位色带 */
  let wasOpen = false;
  new MutationObserver(() => {
    const open = document.body.classList.contains('menu-open');
    if (open) {
      if (!wasOpen) {
        armed = false; kbNav = false;
        lastMX = null; lastMY = null; prevY = null;
        baseRow = -1; activeRow = -1;
      }
      layoutMarquee(); kick();
    }
    else {
      armed = false; kbNav = false;
      lastMX = null; lastMY = null; prevY = null;
      baseRow = -1; activeRow = -1;
      for (const r of rows) {
        r.sm.pos = 1; r.sm.from = 1; r.sm.to = 1; r.sm.t = 1; r.hover = false; r.kb = false;
        r.band.style.transform = 'translateY(100%)';
      }
    }
    wasOpen = open;
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  let rzTimer = 0;
  addEventListener('resize', () => { clearTimeout(rzTimer); rzTimer = setTimeout(layoutMarquee, 200); });
  layoutMarquee();
  if (document.fonts?.ready) document.fonts.ready.then(layoutMarquee);
  for (const r of rows) r.band.style.transform = 'translateY(100%)';
}
