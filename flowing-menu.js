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
  /* 未悬停先行触发的防线：菜单打开时面板与各行是滑入静止指针下方
     的，浏览器会因命中变化合成 pointerenter，带子便在用户没动鼠
     标时自己出现。打开后先落闸（armed=false），菜单内出现首次真
     实 pointermove 才放行 hover 激活，并补触发指针正落到的那一行
     （它的 pointerenter 已被落闸吞掉，不补就得移出再移入才响）。 */
  let armed = false;
  menu.addEventListener('pointermove', e => {
    if (prevY !== null) { const d = e.clientY - prevY; if (d !== 0) lastDY = d; }
    prevY = e.clientY;
    if (!armed) {
      armed = true;
      for (const r of rows) {
        const rect = r.el.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right &&
            e.clientY >= rect.top && e.clientY <= rect.bottom) {
          r.hover = true;
          r.sm.enter(enterDir(rect.top, rect.bottom, e.clientY, prevY));
          kick();
          break;
        }
      }
    }
  }, { passive: true });

  for (const r of rows) {
    r.el.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch') return;
      if (!armed) return;
      r.hover = true;
      const rect = r.el.getBoundingClientRect();
      r.sm.enter(enterDir(rect.top, rect.bottom, e.clientY, prevY));
      kick();
    });
    r.el.addEventListener('pointerleave', e => {
      if (e.pointerType === 'touch') return;
      r.hover = false;
      const rect = r.el.getBoundingClientRect();
      r.sm.leave(leaveDir(rect.top, rect.bottom, e.clientY, lastDY));
      kick();
    });
    r.el.addEventListener('focus', () => { r.sm.enter(-1); kick(); });
    r.el.addEventListener('blur', () => { if (!r.hover) { r.sm.leave(-1); kick(); } });
  }
  menu.addEventListener('pointerleave', e => {
    for (const r of rows) if (r.hover) {
      r.hover = false;
      const rect = r.el.getBoundingClientRect();
      r.sm.leave(leaveDir(rect.top, rect.bottom, e.clientY, lastDY));
    }
    prevY = null;
    kick();
  });

  /* 菜单每次打开时重排跑马灯（字体/尺寸可能已变）并重新落闸；
     关闭时复位色带 */
  let wasOpen = false;
  new MutationObserver(() => {
    const open = document.body.classList.contains('menu-open');
    if (open) { if (!wasOpen) armed = false; layoutMarquee(); kick(); }
    else {
      armed = false;
      for (const r of rows) {
        r.sm.pos = 1; r.sm.from = 1; r.sm.to = 1; r.sm.t = 1; r.hover = false;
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
