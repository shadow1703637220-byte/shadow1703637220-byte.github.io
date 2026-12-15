/* ================================================================
   弹跳扇形卡（2026-12-03 上站）：文章区两摞扇形卡。滚动进入本节
   时逐张 backOut 弹入；悬停时目标卡经二阶弹簧（K=130、C=15）弹正
   放大、邻卡按 PUSH/|i−j| 被推开；层序与弹簧解耦（固定基础序 +
   主卡按目标权重 + 0.08 滞回换届），杜绝相邻卡层序闪烁。移植自
   弹跳扇形卡真交互版 v4，原始配方 Motion Prompt #1-222（元素本体
   easeOutBack c1=1.7、BC_COLS 五组渐变逐字沿用）。
   卡面沿革：初版两摞都是具体文章卡；2026-12-04 第三/四轮反馈曾
   改为「内容卡＋悬停原地展开平台/版本选择卡」；第六轮反馈用户
   拍板方案A——两摞只做跳板、不再展示具体文章（避免只露几篇对
   其他文章不公平）：两摞各 3 张平台卡，点卡直达平台，选择层整
   套下线。站内卡（本站博客/本节本站）不带 target=_blank，点
   击走 public/page-wipe.js 的 #1-082 页面转场；外链新标签打开。
   与 Demo 的差异：舞台改为按组等比缩放（组宽 <660 时整体缩小），
   组标题与提示行不参与缩放；其余动画与交互零改动。
   ================================================================ */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const backOut = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const BC_COLS = [['#FF7A59', '#FFC15E'], ['#7A5CFF', '#C77DFF'], ['#2EC4B6', '#9BF6FF'], ['#FF5D8F', '#FFB3C6'], ['#3A86FF', '#8EC5FF']];

function sceneSVG() {
  return '<svg viewBox="0 0 160 110" preserveAspectRatio="none" aria-hidden="true">' +
    '<circle cx="114" cy="25" r="13" fill="rgba(255,255,255,0.75)"/>' +
    '<path d="M0 110 L57.6 55 L92.8 82.5 L121.6 64.8 L160 110 Z" fill="rgba(0,0,0,0.16)"/>' +
    '</svg>';
}

const CARD_W = 170, CARD_H = 218;
const STAGE_W = 660, STAGE_H = 340;
const SX = CARD_W / 96, SY = CARD_H / 124;
const P = {
  GAP: 58 * SX, SIGMA: 26 * SX, PUSH: 30 * SX,
  SINK: 6 * SY, LIFT: 12 * SY,
  BAND: 50 * SY, FADE: 30 * SY, GATE: -6 * SY,
  ROT: 14 * Math.PI / 180,
};
const SPRING_K = 130, SPRING_C = 15;
const TOP_EPS = 0.02, TOP_HYST = 0.08;

/* 跨域站内页提前连接（2026-12-15）：博客页在另一个域名上，新建安全连接很慢
   （实测占首字节时间的一半以上）。鼠标移到、键盘聚焦或按下卡片时，立刻向目标
   域名预建连接并取一次页面，点击时不必再等。同一地址只做一次；失败不影响跳转。 */
const warmed = new Set();
function warmTarget(url) {
  if (warmed.has(url)) return;
  warmed.add(url);
  try {
    const target = new URL(url, location.href);
    if (target.origin === location.origin) return;
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = target.origin;
    document.head.append(link);
    fetch(target.href, { mode: 'no-cors', priority: 'low' }).catch(() => {});
  } catch (error) { /* 地址无效时按普通链接处理 */ }
}

/* 平台卡数据：col 为 BC_COLS 色号，沿用既有平台卡配色（本站博客
   1 紫 / Substack 2 青 / Medium 3 粉；教程摞 Blogger 2 青、本节
   本站 1 紫与博客摞本站同色，X 4 蓝）。internal 的卡同标签页打开
   并走页面转场，其余外链新标签打开。 */
const GROUPS = [
  {
    key: 'blog',
    cards: [
      { title: '本站博客', plat: 'MY BLOG', url: 'https://notes.nixinhai.top/', col: 1, internal: true },
      { title: 'Substack', plat: 'SUBSTACK', url: 'https://substack.com/@fugitsuscipit286398', col: 2 },
      { title: 'Medium', plat: 'MEDIUM', url: 'https://medium.com/@shadow1703637220', col: 3 },
    ],
  },
  {
    key: 'tutorial',
    cards: [
      { title: 'X', plat: '@NIxinhai0', url: 'https://x.com/NIxinhai0', col: 4 },
      { title: 'Blogger', plat: 'BLOGGER', url: 'https://nixinhai.blogspot.com/', col: 2 },
      { title: '本站', plat: 'MY BLOG', url: 'https://notes.nixinhai.top/', col: 1, internal: true },
    ],
  },
];

export function initFanCards(siteData) {
  /* 平台卡数据（2026-12-04 数据化）：优先读 content/site.json 的
     fanGroups（/admin/ 可改标题、英文标、链接、色号、站内/外链），
     缺失时回退到上方 GROUPS 定版数据，显示与旧版一致。 */
  const groupsData = siteData?.fanGroups?.length ? siteData.fanGroups : GROUPS;

  /* 打开个人站时就预取博客页（2026-12-15）：本站卡指向另一个域名时，用浏览器的预取规则
     在后台把那个页面先取回来，访客点击时页面直接从缓存出现（正式站实测：点击到内容出现
     由十余秒降到约 1 秒，网络正常时更短）。只对支持预取规则的浏览器生效（Chrome、Edge），
     其余浏览器照常加载，不受影响。地址取后台配置的卡片链接，同一地址只预取一次。 */
  const prefetch = [...new Set(groupsData.flatMap(def => (def.cards || []))
    .filter(card => card.internal).map(card => card.url)
    .filter(url => { try { return new URL(url, location.href).origin !== location.origin; } catch (error) { return false; } }))];
  if (prefetch.length && HTMLScriptElement.supports?.('speculationrules')) {
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({ prefetch: [{ source: 'list', urls: prefetch }] });
    document.head.append(rules);
  }
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let rafId = null, lastTs = 0;
  function wake() { if (rafId === null) rafId = requestAnimationFrame(tick); }
  function tick(now) {
    rafId = null;
    const dt = lastTs ? Math.min(0.05, Math.max(0.0005, (now - lastTs) / 1000)) : 1 / 60;
    lastTs = now;
    let active = false;
    for (const g of groups) if (g.render(now, dt)) active = true;
    if (active) wake();
    else lastTs = 0;
  }

  class FanGroup {
    constructor(def, root) {
      this.root = root;
      this.stage = root.querySelector('.bfan-stage');
      this.inner = root.querySelector('.bfan-stage-inner');
      this.n = def.cards.length;
      this.mid = (this.n - 1) / 2;
      this.entered = false;
      this.entryT0 = 0;
      this.entryDone = false;
      this.pointer = { x: 0, y: 0, in: false };
      this.cards = def.cards.map((c, i) => {
        const a = document.createElement('a');
        a.className = 'bfan-card';
        a.href = c.url;
        if (!c.internal) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        else {
          a.addEventListener('pointerenter', () => warmTarget(c.url));
          a.addEventListener('focus', () => warmTarget(c.url));
          a.addEventListener('pointerdown', () => warmTarget(c.url));
        }
        const scene = document.createElement('span');
        scene.className = 'bfan-scene';
        const [c1, c2] = BC_COLS[(c.col ?? i) % BC_COLS.length];
        scene.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`;
        scene.innerHTML = sceneSVG();
        const body = document.createElement('span'); body.className = 'bfan-body';
        const ttl = document.createElement('span'); ttl.className = 'bfan-title'; ttl.textContent = c.title;
        const plt = document.createElement('span'); plt.className = 'bfan-plat'; plt.textContent = c.plat;
        body.append(ttl, plt);
        a.append(scene, body);
        this.inner.appendChild(a);
        return { el: a, e: 0, hv: 0, hvV: 0, hvT: 0, zCur: -1 };
      });
      const distOrder = [...Array(this.n).keys()].sort((a, b) =>
        (Math.abs(b - this.mid) - Math.abs(a - this.mid)) || (a - b));
      this.baseZ = new Array(this.n);
      distOrder.forEach((idx, rank) => { this.baseZ[idx] = 10 + rank; });
      this.top = -1;
      this.fitW = 0;
      this.stage.addEventListener('pointerenter', ev => { this.setPointer(ev); this.pointer.in = true; wake(); });
      this.stage.addEventListener('pointermove', ev => { this.setPointer(ev); this.pointer.in = true; wake(); });
      this.stage.addEventListener('pointerleave', () => { this.pointer.in = false; wake(); });
    }
    setPointer(ev) {
      const r = this.inner.getBoundingClientRect();
      const kx = STAGE_W / r.width, ky = STAGE_H / r.height;
      this.pointer.x = (ev.clientX - r.left) * kx;
      this.pointer.y = (ev.clientY - r.top) * ky;
    }
    trigger(now) {
      if (this.entered) return;
      this.entered = true;
      this.entryT0 = now;
      if (REDUCED) { this.entryDone = true; for (const c of this.cards) c.e = 1; }
      wake();
    }
    computeTargets() {
      let inY = 0, px = 0;
      if (this.pointer.in) {
        px = this.pointer.x - STAGE_W / 2;
        const py = this.pointer.y - STAGE_H / 2;
        inY = clamp(1 - Math.max(0, Math.abs(py - P.GATE) - P.BAND) / P.FADE, 0, 1);
      }
      for (let i = 0; i < this.n; i++) {
        const bx = (i - this.mid) * P.GAP;
        this.cards[i].hvT = (this.pointer.in && inY > 0)
          ? inY * Math.exp(-(((px - bx) / P.SIGMA) ** 2)) : 0;
      }
    }
    updateTop() {
      let best = -1, bestV = 0;
      for (let i = 0; i < this.n; i++) {
        const v = this.cards[i].hvT;
        if (v > bestV) { bestV = v; best = i; }
      }
      if (best < 0 || bestV <= TOP_EPS) { this.top = -1; return; }
      if (this.top < 0 || this.top === best) { this.top = best; return; }
      if (this.cards[this.top].hvT <= TOP_EPS || bestV > this.cards[this.top].hvT + TOP_HYST)
        this.top = best;
    }
    render(now, dt) {
      let active = false;
      if (this.entered && !this.entryDone) {
        const el = (now - this.entryT0) / 1000;
        const total = 0.12 * (this.n - 1) + 0.5;
        for (let i = 0; i < this.n; i++)
          this.cards[i].e = backOut(seg(el, 0.12 * i, 0.12 * i + 0.5));
        if (el >= total) { this.entryDone = true; for (const c of this.cards) c.e = 1; }
        else active = true;
      }
      this.computeTargets();
      this.updateTop();
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (const c of this.cards) {
        if (REDUCED) { c.hv = c.hvT; c.hvV = 0; continue; }
        for (let s = 0; s < steps; s++) {
          c.hvV += (SPRING_K * (c.hvT - c.hv) - SPRING_C * c.hvV) * h;
          c.hv += c.hvV * h;
        }
        if (Math.abs(c.hv - c.hvT) > 0.0015 || Math.abs(c.hvV) > 0.0015) active = true;
        else { c.hv = c.hvT; c.hvV = 0; }
      }
      const hv = this.cards.map(c => c.hv);
      for (let i = 0; i < this.n; i++) {
        const c = this.cards[i], elm = c.el;
        if (!this.entered || c.e <= 0.001) { elm.style.visibility = 'hidden'; continue; }
        let dx = 0;
        for (let j = 0; j < this.n; j++)
          if (j !== i) dx += Math.sign(i - j) * hv[j] * P.PUSH / Math.abs(i - j);
        const x = (i - this.mid) * P.GAP + dx;
        const y = Math.abs(i - this.mid) * P.SINK - P.LIFT * c.hv;
        const ang = (this.mid ? (i - this.mid) / this.mid : 0) * P.ROT * (1 - c.hv);
        const s = Math.max(c.e, 0) * (1 + 0.08 * c.hv);
        elm.style.visibility = 'visible';
        const z = (i === this.top) ? 10 + this.n : this.baseZ[i];
        if (z !== c.zCur) { c.zCur = z; elm.style.zIndex = String(z); }
        elm.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${ang.toFixed(4)}rad) scale(${s.toFixed(4)})`;
        elm.style.boxShadow = `0 ${(9 + 9 * c.hv).toFixed(1)}px ${(22 + 16 * c.hv).toFixed(1)}px rgba(40, 30, 20, ${(0.12 + 0.10 * c.hv).toFixed(3)})`;
      }
      return active;
    }
    /* 舞台等比缩放：组宽不足 660 时整体缩小（坐标经 rect 换算，命中不受影响） */
    fit() {
      const w = this.root.clientWidth;
      if (!w) return;
      this.fitW = w;
      const s = Math.min(1, w / STAGE_W);
      this.inner.style.transform = `translateX(-50%) scale(${s})`;
      this.stage.style.height = (STAGE_H * s) + 'px';
    }
  }

  const groups = groupsData.map(def => {
    const root = document.querySelector(`[data-fan-group="${def.key}"]`);
    return root ? new FanGroup(def, root) : null;
  }).filter(Boolean);
  if (!groups.length) return;

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const g = groups.find(gr => gr.root === en.target);
        if (g) { g.trigger(performance.now()); io.unobserve(en.target); }
      }
    }, { threshold: 0.3 });
    for (const g of groups) io.observe(g.root);
  } else {
    for (const g of groups) g.trigger(performance.now());
  }

  const fitAll = () => groups.forEach(g => g.fit());
  let rzTimer = 0;
  addEventListener('resize', () => { clearTimeout(rzTimer); rzTimer = setTimeout(fitAll, 150); });
  /* 尺寸自愈（2026-12-04 隐患预防，与图块墙黑屏同机理）：带着
     #project/… 哈希加载时，扇形卡所在的文章区被 .project-view 的
     display:none 隐藏，fitAll 量到的组宽为 0、直接返回，舞台高度
     与等比缩放永不设置；退出详情视图后舞台高度仍缺失（版式塌陷），
     原本只有窗口 resize 与 fonts.ready 才恢复。ResizeObserver 在
     组宽变化时重新 fit；首报是 init 时的既有宽度，跳过；宽度未
     变或仍为 0 时不重复 fit。 */
  if ('ResizeObserver' in window) {
    for (const g of groups) {
      let roFirst = true;
      new ResizeObserver(() => {
        if (roFirst) { roFirst = false; return; }
        const w = g.root.clientWidth;
        if (w && w !== g.fitW) g.fit();
      }).observe(g.root);
    }
  }
  fitAll();
  if (document.fonts?.ready) document.fonts.ready.then(fitAll);
  for (const g of groups) g.render(performance.now(), 1 / 60);
}
