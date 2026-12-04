/* ================================================================
   弹跳扇形卡（2026-12-03 上站）：文章区两摞扇形卡。滚动进入本节
   时逐张 backOut 弹入；悬停时目标卡经二阶弹簧（K=130、C=15）弹正
   放大、邻卡按 PUSH/|i−j| 被推开；层序与弹簧解耦（固定基础序 +
   主卡按目标权重 + 0.08 滞回换届），杜绝相邻卡层序闪烁。移植自
   弹跳扇形卡真交互版 v4，原始配方 Motion Prompt #1-222（元素本体
   easeOutBack c1=1.7、BC_COLS 五组渐变逐字沿用）。
   教程摞（4 张）：2026-12-04 起众安开户教程的 X 版与 Blogger 版
   合并为一张双链接卡，单链接卡仍直达。
   选择层（2026-12-04 第四轮反馈改版，博客/教程共用）：触发后源
   卡本身渐隐（opacity .35s），选择卡从源卡弹正后的中心位置以弹
   簧展开成一排（同尺寸整卡、与源卡同垂直中心、原地替换），不
   再锚定卡顶向上溢出。博客摞悬停内容卡浮现 3 张平台整卡（本站
   博客/Substack/Medium），教程摞点按双链接卡展开 2 张版本整卡；
   离开「源卡＋选择层」整组后收回中心淡出、源卡淡入复原。打开
   期间复用 openCard 锁定（弹正置顶、余卡权重归零）。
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

const GROUPS = [
  {
    key: 'blog',
    /* 博客摞只放内容卡；platforms 为该文的阅读平台（悬停浮现，
       col 为 BC_COLS 色号——沿用旧平台卡配色：博客 1/Substack 2/Medium 3）。
       以后加文章：往 cards 里加带 platforms 的内容卡即自动成扇。 */
    cards: [
      { title: '复利思维：普通人最被低估的成长杠杆', plat: '选个平台读 →', platforms: [
        { title: '本站博客', plat: 'MY BLOG', url: 'https://aven.nixinhai.top/blog/post-1.html', col: 1 },
        { title: 'Substack', plat: 'SUBSTACK', url: 'https://substack.com/@fugitsuscipit286398', col: 2 },
        { title: 'Medium', plat: 'MEDIUM', url: 'https://medium.com/@shadow1703637220', col: 3 },
      ] },
    ],
  },
  {
    key: 'tutorial',
    cards: [
      { title: 'Muse Wallet 虚拟卡开卡全流程｜大陆身份证直接申请，支持微信和支付宝充值', plat: 'BLOGGER', url: 'https://nixinhai.blogspot.com/2026/10/muse-wallet.html' },
      { title: '香港众安银行开户教程', plat: 'X / BLOGGER', links: [
        { label: '在 X 看', plat: 'X · 帖子', url: 'https://x.com/NIxinhai0/status/2110704289240989957' },
        { label: '在 Blogger 看', plat: 'BLOGGER · 博客', url: 'https://nixinhai.blogspot.com/2026/10/blog-post.html' },
      ] },
      { title: '5 分钟搭好你的第一个个人博客', plat: '本站', url: 'https://aven.nixinhai.top/blog/post-2.html' },
      { title: '全网最全 Meta Muse 详细注册教程', plat: 'X', url: 'https://x.com/NIxinhai0/status/2107492727583887585' },
    ],
  },
];

export function initFanCards() {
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
      this.openCard = -1;
      this.cards = def.cards.map((c, i) => {
        const dual = Array.isArray(c.links);
        const platCard = Array.isArray(c.platforms);
        let a;
        if (dual || platCard) {
          /* 带选择层的卡用 div+button 语义，点击只开/关选择层 */
          a = document.createElement('div');
          a.className = 'bfan-card' + (dual ? ' bfan-card-dual' : ' bfan-card-plat');
          a.tabIndex = 0;
          a.setAttribute('role', 'button');
          a.setAttribute('aria-haspopup', 'true');
          a.setAttribute('aria-expanded', 'false');
          a.setAttribute('aria-label', c.title + (dual ? '（有两个版本，点击选择）' : '（选择阅读平台）'));
        } else {
          a = document.createElement('a');
          a.className = 'bfan-card';
          a.href = c.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        }
        const scene = document.createElement('span');
        scene.className = 'bfan-scene';
        const [c1, c2] = BC_COLS[i % BC_COLS.length];
        scene.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`;
        scene.innerHTML = sceneSVG();
        const body = document.createElement('span'); body.className = 'bfan-body';
        const ttl = document.createElement('span'); ttl.className = 'bfan-title'; ttl.textContent = c.title;
        const plt = document.createElement('span'); plt.className = 'bfan-plat'; plt.textContent = c.plat;
        body.append(ttl, plt);
        a.append(scene, body);
        /* 选择层（博客平台卡/教程版本卡共用）：与源卡同尺寸同款式
           的整卡（色面+标题+副标），挂在舞台内层而非卡内——源卡渐
           隐时不连带子层；打开时各选择卡先叠在源卡中心，靠 --dx
           槽位偏移以弹簧展开成一排，收起时回中心淡出。 */
        let layerEl = null;
        const makeLayer = items => {
          const layer = document.createElement('div');
          layer.className = 'bfan-layer';
          layer.hidden = true;
          const midJ = (items.length - 1) / 2;
          items.forEach((p, j) => {
            const pc = document.createElement('a');
            pc.className = 'bfan-pcard';
            pc.href = p.url; pc.target = '_blank'; pc.rel = 'noopener noreferrer';
            pc.style.setProperty('--dx', ((j - midJ) * (CARD_W + 12)) + 'px');
            pc.style.transitionDelay = (Math.abs(j - midJ) * 35) + 'ms';
            const pScene = document.createElement('span');
            pScene.className = 'bfan-scene';
            const [pc1, pc2] = BC_COLS[p.col % BC_COLS.length];
            pScene.style.background = `linear-gradient(180deg, ${pc1} 0%, ${pc2} 100%)`;
            pScene.innerHTML = sceneSVG();
            const pBody = document.createElement('span'); pBody.className = 'bfan-body';
            const pTtl = document.createElement('span'); pTtl.className = 'bfan-title'; pTtl.textContent = p.title;
            const pPlt = document.createElement('span'); pPlt.className = 'bfan-plat'; pPlt.textContent = p.plat;
            pBody.append(pTtl, pPlt);
            pc.append(pScene, pBody);
            pc.addEventListener('click', () => this.closeChoose());
            layer.append(pc);
          });
          return layer;
        };
        if (dual) {
          layerEl = makeLayer(c.links.map((l, j) => ({ title: l.label, plat: l.plat, url: l.url, col: i + j })));
          a.addEventListener('click', ev => {
            ev.preventDefault();
            this.toggleChoose(i, ev.detail === 0);
          });
          a.addEventListener('keydown', ev => {
            if (ev.target !== a) return;
            if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); this.toggleChoose(i, true); }
          });
        }
        if (platCard) {
          layerEl = makeLayer(c.platforms);
          /* 过桥：源卡与选择层合为一个悬停区，指针在区内（包括跨
             卡间 12px 缝隙的 300ms 宽限）不关闭，离开整组才收起 */
          let closeTimer = 0;
          const zoneEnter = () => {
            clearTimeout(closeTimer);
            if (this.openCard !== i) this.openChoose(i, false);
          };
          const zoneLeave = ev => {
            const rt = ev.relatedTarget;
            if (rt instanceof Node && (a.contains(rt) || layerEl.contains(rt))) return;
            clearTimeout(closeTimer);
            closeTimer = setTimeout(() => { if (this.openCard === i) this.closeChoose(); }, 300);
          };
          for (const zone of [a, layerEl]) {
            zone.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') zoneEnter(); });
            zone.addEventListener('pointerout', ev => { if (ev.pointerType === 'mouse') zoneLeave(ev); });
          }
          a.addEventListener('click', ev => {
            ev.preventDefault();
            this.toggleChoose(i, ev.detail === 0);
          });
          a.addEventListener('keydown', ev => {
            if (ev.target !== a) return;
            if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); this.toggleChoose(i, true); }
          });
        }
        this.inner.appendChild(a);
        if (layerEl) this.inner.appendChild(layerEl);
        return { el: a, layerEl, e: 0, hv: 0, hvV: 0, hvT: 0, zCur: -1, hideTimer: 0 };
      });
      const distOrder = [...Array(this.n).keys()].sort((a, b) =>
        (Math.abs(b - this.mid) - Math.abs(a - this.mid)) || (a - b));
      this.baseZ = new Array(this.n);
      distOrder.forEach((idx, rank) => { this.baseZ[idx] = 10 + rank; });
      this.top = -1;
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
    /* ---- 选择层（教程版本卡 / 博客平台卡共用）：打开期间源卡被
       强制弹正（hvT=1）并置顶、其余卡权重归零（弹簧与层序逻辑只
       多读一个 openCard 状态）；源卡本身渐隐，选择层以源卡弹正后
       的中心为锚在打开瞬间定格（卡片弹簧微动不逐帧追随，防抖） ---- */
    toggleChoose(i, fromKeyboard) {
      if (this.openCard === i) this.closeChoose();
      else this.openChoose(i, fromKeyboard);
    }
    openChoose(i, fromKeyboard) {
      if (this.openCard >= 0) this.closeChoose(false, true);
      this.openCard = i;
      const c = this.cards[i];
      if (c.layerEl) {
        clearTimeout(c.hideTimer);
        const cx = STAGE_W / 2 + (i - this.mid) * P.GAP;
        const cy = STAGE_H / 2 + Math.abs(i - this.mid) * P.SINK - P.LIFT;
        for (const pc of c.layerEl.children) { pc.style.left = cx + 'px'; pc.style.top = cy + 'px'; }
        c.layerEl.hidden = false;
        void c.layerEl.offsetWidth;
        c.layerEl.classList.add('on');
      }
      c.el.classList.add('bfan-src-off');
      c.el.setAttribute('aria-expanded', 'true');
      if (fromKeyboard && c.layerEl) {
        const first = c.layerEl.querySelector('a');
        if (first) first.focus();
      }
      wake();
    }
    closeChoose(restoreFocus = false, instant = false) {
      if (this.openCard < 0) return;
      const c = this.cards[this.openCard];
      if (c.layerEl) {
        c.layerEl.classList.remove('on');
        clearTimeout(c.hideTimer);
        if (instant || REDUCED) c.layerEl.hidden = true;
        else c.hideTimer = setTimeout(() => { c.layerEl.hidden = true; }, 340);
      }
      c.el.classList.remove('bfan-src-off');
      c.el.setAttribute('aria-expanded', 'false');
      this.openCard = -1;
      if (restoreFocus) c.el.focus();
      wake();
    }
    trigger(now) {
      if (this.entered) return;
      this.entered = true;
      this.entryT0 = now;
      if (REDUCED) { this.entryDone = true; for (const c of this.cards) c.e = 1; }
      wake();
    }
    computeTargets() {
      if (this.openCard >= 0) {
        for (let i = 0; i < this.n; i++) this.cards[i].hvT = i === this.openCard ? 1 : 0;
        return;
      }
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
      if (this.openCard >= 0) { this.top = this.openCard; return; }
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
      const s = Math.min(1, w / STAGE_W);
      this.inner.style.transform = `translateX(-50%) scale(${s})`;
      this.stage.style.height = (STAGE_H * s) + 'px';
    }
  }

  const groups = GROUPS.map(def => {
    const root = document.querySelector(`[data-fan-group="${def.key}"]`);
    return root ? new FanGroup(def, root) : null;
  }).filter(Boolean);
  if (!groups.length) return;

  /* 选择层关闭手势：点卡外任意处关闭；Esc 关闭并把焦点送回卡片 */
  document.addEventListener('pointerdown', ev => {
    for (const g of groups) {
      if (g.openCard < 0) continue;
      const c = g.cards[g.openCard];
      if (!c.el.contains(ev.target) && !(c.layerEl && c.layerEl.contains(ev.target))) g.closeChoose();
    }
  });
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    for (const g of groups) if (g.openCard >= 0) g.closeChoose(true);
  });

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
  fitAll();
  if (document.fonts?.ready) document.fonts.ready.then(fitAll);
  for (const g of groups) g.render(performance.now(), 1 / 60);
}
