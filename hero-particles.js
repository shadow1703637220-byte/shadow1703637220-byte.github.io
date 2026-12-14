/* ================================================================
   粒子首屏（2026-12-03 上站）：星空原图逐像素采样成背景粒子层 +
   AVEN 字形前景粒子层。
   背景层物理与渲染移植自粒子避让回弹真交互版 v5（用户确认保留版）：
   固定步长 / 指针插值 / 分层绘制 / 静止停摆 / resize 迁移重建。
   原始配方：Motion Prompt #1-233（MIT © 2026 Lorenzo Cabra）。
   2026-12-06 字形层换 Motion Prompt #1-095「粒子聚合成字」
   （MIT © 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/）：
   5×7 点阵字、每字格 5×5 点、阻尼弹簧闭式解（刚度 38、阻尼 7.5）
   聚合，指针 60px 内位置推开（最大 26px），点击给全体 ±130px/s
   随机冲量迸散后重组，速度越快色相偏移越多、越亮，'lighter'
   发光混合；不在字上的点停在外圈椭圆（不透明度 0.18）。
   本站适配：aven 用点阵字库（原字库无小写与 V，按同一 5×7 点阵
   风格补 a/v/e/n 四个小写字形）；演示的定时指针路径/自动换词
   改为真实指针与点击；字格尺寸按画布等比放大（原演示 539×208、
   字格 12px，本站字格 = 目标字宽/23），推开半径/冲量/速度归一
   同步按字格比例缩放；配色取本站星空蓝紫色系（色相 218–256，
   速度使其向青偏移并提亮），字上点不透明度 0.95 保可读性。
   2026-12-06 补点击换词（原效本有换词，本站词表 aven ⇄ 溺心海）：
   点击先结算现位现速、换目标点、再叠冲量迸散，弹簧聚成新词；
   溺心海是汉字、5×7 点阵塞不下笔画，改用真实字体渲染采样
   （离屏 canvas 画字→按 alpha 采样）生成目标点，点距/点径与
   aven 点阵同量级、总宽相当；两词点数不等时多余点停外圈、
   缺的从停靠圈补进，总点数守恒；0.4 秒内连点只换词不叠冲量。
   背景压暗区随当前词的包围盒走（换词时按新盒重算背景颜色分组）。
   2026-12-06 手感调优（用户真机反馈点太大、显简陋）：点改细、改
   碎、改密——每字格像素 3×3→5×5 点，点径 cell/3×0.65→cell/5×
   0.72，目标抖动 1.5s→0.9s 适配新点距；总数 560→1500（aven
   上字点 441→1225，溺心海采样目标 340–540→1000–1450）；字色
   混入约 20% 暖金反差点（色相 38–50，按点下标确定性分配、身份
   固定，速度只提亮不偏色），其余仍蓝紫＋速度偏青；背景层不动。
   2026-12-06 英文词改大写（用户真机看后定）：aven→AVEN，词表
   ['AVEN', '溺心海']；A/E/N 用原码字库原字形，V 原库没有、按同一
   5×7 点阵风格补画（双竖向下收拢至底行中点）；大写字格像素
   49→68 个，AVEN 上字点 1225→1700，总数 1500→1900（余 200 点
   停外圈），仍在每帧约 2000 颗红线内；其余机制全沿用调优版。
   画布限定在 .hero-stage 内、图源用本站 /assets/hero-starry-wide.webp
   （与 .hero-portrait 同一张）、hero 滚出视口时整层停摆。
   图片加载失败或 prefers-reduced-motion 时不启用粒子，
   原静态图与站名照旧。
   2026-12-07 主图提速：源图 PNG（3,443,746 B）转 WebP（同尺寸
   1672×941、quality 82、450,074 B），引用全量切换（本文件 import、
   hero.css/project-cards.css 背景、index.html 兜底 img、site.json
   heroImage→/uploads 版）；PNG 源文件保留在仓里不删。
   2026-12-07 性能优化（用户真机反馈：指针停在首屏上时帧率特别
   低）：热源三处——BG 约 6,500 点每帧全量 arc 逐点构路径重绘；
   stepLayer 每步全量扫点、慢帧时定步长累加器最多补 3 步（越卡越
   补、死亡螺旋）；FG 1,900 点每帧逐点拼 hsla 字符串＋'lighter'。
   改法（视觉与手感参数一律不动，像素平价桩逐像素比对过）：BG 静
   态部分预渲染到离屏 canvas，每帧只 drawImage＋对位移未归零的点
   做局部修复；stepLayer 对已归位且指针够不到的点跳过弹簧数学；
   FG fillStyle 走量化缓存（速度 16 档），不再逐点拼串；定步长
   补步上限 3→2 防慢帧螺旋。空闲停摆逻辑不变，卡只发生在指针停
   在首屏/换词散开时——正是本次优化覆盖的路径。
   ================================================================ */
import starryUrl from './assets/hero-starry-wide.webp';
import portraitBinUrl from './portrait.bin?url';

const TAU = Math.PI * 2;

/* ---- 背景层物理常量（#1-233 原作，两层共用过，现仅背景层用） ---- */
const FORCE = 6.6;    // 推力系数：原作 PT_FORCE=60 -> 60/100*11 = 6.6
const SPRING = 0.05;  // 弹簧
const DAMP = 0.84;    // 阻尼（每 1/60 秒一帧的指数衰减）
const SHOCK_R = 200;  // 冲击波半径（背景层）
const SHOCK_V = 30 * 1.12;
const VMAX = 40;

/* ---- 背景层参数 ---- */
const BG_REACH = 90;
const BG_MIN = 8000, BG_MAX = 12000;
const BG_BRIGHT = 1.08;
/* 字形包围区内的背景点压暗系数（2026-12-04 修复：名字看不清——
   字形层改高密度亮点后，再把字底下的星点压暗，拉开对比） */
const BG_DIM_IN_GLYPH = 0.40;
const GLYPH_BOX_PAD = 16;

/* ---- 字形层参数（#1-095 原码，缩放项注明） ---- */
const PW_N = 1900;                      // 总点数（AVEN 字格点 1700＝68 字格像素×5×5，余数停外圈）
const PW_W2 = 38, PW_C = 7.5;           // 弹簧刚度 / 阻尼（原码原值）
const PW_AL = PW_C / 2, PW_WD = Math.sqrt(PW_W2 - PW_AL * PW_AL);
const PW_PUSH_R = 60, PW_PUSH_MAX = 26; // 指针推开半径 / 最大位移（原码 px，按字格比例缩放）
const PW_IMPULSE = 260;                 // 点击冲量 ±130px/s → (hash-0.5)*260（原码，按比例缩放）
const PW_SPD_NORM = 300;                // 速度归一（原码 px/s，按比例缩放）
const PW_WARM_RATIO = 0.2;              // 暖金反差点占比（其余为蓝紫冷色，按下标确定性分配）

/* 5×7 点阵字库：A/E/N 为原码字库原字形（原库只有大写
   H/E/L/O/N/I/C/U/A）；V 原库没有，按同一 5×7 点阵风格补画
   （双竖向下收拢至底行中点，与原字库笔画风格一致）。 */
const PW_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
};
/* 词表：点击在 AVEN ⇄ 溺心海 间切换，起始 AVEN（下标 0） */
const PW_WORDS = ['AVEN', '溺心海'];
/* 采样词（溺心海）的目标点数区间：与 AVEN 的 1700 同量级 */
const PW_TXT_MIN = 1000, PW_TXT_MAX = 1450;

/* 与原码相同的确定性 hash（uxmotion 公共包） */
const pwHash = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
/* 阻尼弹簧闭式解（原码 PWORD_spr 原样）：位移 d、速度 v0 经过 t 秒后的 [位移, 速度] */
const pwSpr = (d, v0, t) => {
  const e = Math.exp(-PW_AL * t), c = Math.cos(PW_WD * t), s = Math.sin(PW_WD * t), B = (v0 + PW_AL * d) / PW_WD;
  return [e * (d * c + B * s), e * (-PW_AL * (d * c + B * s) + (-d * PW_WD * s + B * PW_WD * c))];
};

/* ---- 静止停摆参数（v5，背景层） ---- */
const IDLE_MAX_DISP2 = 3 * 3;
const IDLE_MAX_SPD2 = 0.45 * 0.45;
const IDLE_STEPS = 90;
/* 字形层停摆判据（闭式解直接读位移/速度） */
const FG_IDLE_DISP = 2, FG_IDLE_SPD = 12;

export function initHeroParticles() {
  const canvas = document.getElementById('heroParticles');
  const fallback = document.querySelector('.hero-fallback');
  if (!canvas || !fallback) return;
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedQuery.matches) return;
  const ctx = canvas.getContext('2d');
  /* 字形层段时钟（2026-12-06 故障修复）：闭式解弹簧的位置只由 performance.now
     决定，旧码不设防——个别浏览器/隐私模式下该时钟给出非有限读数（如 NaN）时，
     t 变 NaN → pwSpr 输出 NaN → fillRect 对 NaN 坐标静默不画（字形整体消失、
     无报错），且停摆判据里 NaN 比较恒为 false 被误读成「已静止」，主循环随即
     睡死、resize/点击都救不回来。nowSec 统一取时：读数有限才用并记住；非有限
     时以约一帧步长自走，保证段龄始终有限、弹簧照常聚合。 */
  let lastGoodNow = 0;
  function nowSec() {
    const t = performance.now() / 1000;
    if (Number.isFinite(t)) { lastGoodNow = t; return t; }
    lastGoodNow += 1 / 60;
    return lastGoodNow;
  }

  let W = 0, H = 0, DPR = 1;
  let hand = null;
  const ptrT = { x: 0, y: 0 }, ptrF = { x: 0, y: 0 }, ptrC = { x: 0, y: 0 };
  let ptrOn = false;
  let bgAwake = true;
  let BG = null;
  /* BG 离屏预渲染（2026-12-07 性能优化）：BG 静态帧（平色底＋全部
     home 点）预先画进一张与主画布备份同尺寸的离屏 canvas，每帧只
     drawImage 一次＋修复位移未归零的点，不再全量 arc 重绘约 6,500
     点。bgOffOK 为假（离屏不可用/渲染失败）时 draw() 回退旧的全量
     drawDots 路径，行为与旧版一致。 */
  let bgOff = null, bgOffCtx = null, bgOffOK = false;
  let glyphBox = null;
  let starryCache = null;
  let built = false;
  let running = false;
  let heroVisible = true;
  let idleFrames = 0;
  let fgIdleFrames = 0;
  let rect = null; // 画布在视口中的矩形，每帧刷新一次（事件回调不读布局）

  /* ---------------- 字形层（#1-095）：目标点阵 ---------------- */
  let FG = null; // { n, cell, s, dot, tx, ty, on, hue, warm, whue, t0, dx, dy, vx, vy }
  let clickSeed = 0;
  let wordIdx = 0;        // 当前词在 PW_WORDS 中的下标
  let lastSwitchAt = -1;  // 上次换词时刻（秒），连点防叠冲量用

  /* AVEN：5×7 点阵字库拼字（每字格像素 5×5 点），返回目标点集 */
  function dotMatrixPoints(cell) {
    const word = PW_WORDS[0];
    const cols = word.length * 6 - 1;
    const x0 = W / 2 - cols * cell / 2, y0 = H / 2 - 7 * cell / 2;
    const pts = [];
    Array.from(word).forEach((ch, li) => PW_FONT[ch].forEach((row, r) => Array.from(row).forEach((b, c) => {
      if (b !== '1') return;
      for (let a = 0; a < 5; a++) for (let bb = 0; bb < 5; bb++)
        pts.push([x0 + (li * 6 + c) * cell + cell / 10 + a * cell / 5, y0 + r * cell + cell / 10 + bb * cell / 5]);
    })));
    return pts;
  }
  /* 溺心海：真实字体渲染采样——离屏 canvas 画字后按 alpha 网格采样，
     点距与 AVEN 点阵同量级（目标空间 ≈ cell/5），墨迹盒等比映射到
     与 AVEN 相当的总宽（23 字格）、高不超过 7 字格，居中排布。
     采样失败（字体不可用等）返回 null，调用方回退点阵词，不许糊字。 */
  function sampleTextPoints(word, cell) {
    try {
      const fs = 320;
      const off = document.createElement('canvas');
      let g = off.getContext('2d', { willReadFrequently: true });
      if (!g) return null;
      const font = '700 ' + fs + 'px "PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC","Noto Sans CJK SC",sans-serif';
      g.font = font;
      const tw = Math.max(1, Math.ceil(g.measureText(word).width));
      off.width = tw + 48; off.height = Math.round(fs * 1.5);
      g = off.getContext('2d', { willReadFrequently: true });
      if (!g) return null;
      g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
      g.fillText(word, 24, off.height / 2);
      const iw = off.width, ih = off.height;
      const data = g.getImageData(0, 0, iw, ih).data;
      let bx0 = iw, by0 = ih, bx1 = -1, by1 = -1;
      for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) {
        if (data[(y * iw + x) * 4 + 3] > 128) {
          if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
          if (y < by0) by0 = y; if (y > by1) by1 = y;
        }
      }
      if (bx1 < 0) return null;
      const inkW = bx1 - bx0 + 1, inkH = by1 - by0 + 1;
      const scale = Math.min(23 * cell / inkW, 7 * cell / inkH);
      const icx = (bx0 + bx1) / 2, icy = (by0 + by1) / 2;
      /* 步长自适应：先按点距 cell/5 采样，点数越界就按 sqrt 比修正重采 */
      let step = Math.max(2, cell / 5 / scale);
      let pts = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        pts = [];
        for (let y = by0 + step / 2; y <= by1; y += step)
          for (let x = bx0 + step / 2; x <= bx1; x += step) {
            const xi = Math.round(x), yi = Math.round(y);
            if (data[(yi * iw + xi) * 4 + 3] > 128)
              pts.push([W / 2 + (x - icx) * scale, H / 2 + (y - icy) * scale]);
          }
        if (attempt < 3 && (pts.length > PW_TXT_MAX || pts.length < PW_TXT_MIN)) {
          step = Math.max(2, step * Math.sqrt(Math.max(1, pts.length) / 1250));
          continue;
        }
        break;
      }
      return pts && pts.length >= 60 ? pts : null;
    } catch (err) { return null; }
  }

  function buildGlyphTargets() {
    let cell = Math.min(W * 0.66, 1000) / 23;
    cell = Math.min(cell, H * 0.52 / 7);
    const s = cell / 12;
    let pts = wordIdx === 0 ? dotMatrixPoints(cell) : sampleTextPoints(PW_WORDS[wordIdx], cell);
    if (!pts || !pts.length) pts = dotMatrixPoints(cell);
    /* 确定性洗牌（原码同款）：点序与字形位置脱钩，聚合时满屏交错落点 */
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(pwHash(9000 + i) * (i + 1)); const t = pts[i]; pts[i] = pts[j]; pts[j] = t; }
    const n = PW_N;
    const tx = new Float64Array(n), ty = new Float64Array(n), on = new Uint8Array(n), hue = new Float64Array(n);
    const warm = new Uint8Array(n), whue = new Float64Array(n);
    let gx0 = W, gy0 = H, gx1 = 0, gy1 = 0;
    for (let i = 0; i < n; i++) {
      if (i < pts.length) {
        /* 抖动 0.9s：点距加密到 cell/5（2.4s）后按同比例收窄，防点团成糊 */
        tx[i] = pts[i][0] + (pwHash(7000 + i) - 0.5) * 0.9 * s;
        ty[i] = pts[i][1] + (pwHash(7100 + i) - 0.5) * 0.9 * s;
        on[i] = 1;
        if (tx[i] < gx0) gx0 = tx[i]; if (tx[i] > gx1) gx1 = tx[i];
        if (ty[i] < gy0) gy0 = ty[i]; if (ty[i] > gy1) gy1 = ty[i];
      } else {
        /* 不在字上的点：外圈椭圆（原码半径 200×78 @字格12 → 按字格比例） */
        const a = pwHash(7200 + i) * TAU, r = 1 + pwHash(7300 + i) * 0.4;
        tx[i] = W / 2 + Math.cos(a) * (200 / 12) * cell * r;
        ty[i] = H / 2 + Math.sin(a) * (78 / 12) * cell * r;
      }
      hue[i] = 218 + pwHash(i + 8000) * 38; // 本站星空蓝紫色系（原码 250–330 紫粉）
      warm[i] = pwHash(i + 8100) < PW_WARM_RATIO ? 1 : 0; // 暖金反差点：按下标记忆分配，身份固定不闪烁
      whue[i] = 38 + pwHash(i + 8200) * 12;               // 暖色相带 38–50（琥珀→金）
    }
    glyphBox = { x0: gx0, y0: gy0, x1: gx1, y1: gy1 };
    return {
      n, cell, s, dot: cell / 5 * 0.72,
      tx, ty, on, hue, warm, whue,
      t0: 0,
      dx: new Float64Array(n), dy: new Float64Array(n),
      vx: new Float64Array(n), vy: new Float64Array(n),
    };
  }
  /* 开场聚合：所有点从外圈大椭圆（停靠圈的 1.8 倍）出发，带原码量级冲量 */
  function scatterIntro(F) {
    F.t0 = nowSec();
    for (let i = 0; i < F.n; i++) {
      const a = pwHash(3200 + i) * TAU, r = 1 + pwHash(3300 + i) * 0.5;
      const sx = W / 2 + Math.cos(a) * (200 / 12) * F.cell * 1.8 * r;
      const sy = H / 2 + Math.sin(a) * (78 / 12) * F.cell * 1.8 * r;
      F.dx[i] = sx - F.tx[i]; F.dy[i] = sy - F.ty[i];
      F.vx[i] = (pwHash(3400 + i * 2) - 0.5) * PW_IMPULSE * F.s;
      F.vy[i] = (pwHash(3400 + i * 2 + 1) - 0.5) * PW_IMPULSE * F.s;
    }
  }
  /* 点击换词（#1-095 原效的换词冲量路径）：先用闭式解把当前段结算成
     绝对位置/速度，再把目标点换成新词的点集（位移相对新目标重算、
     速度保留），最后叠加 ±130px/s 随机冲量——点先迸散、再聚成新词。
     两词点数不等时按下标分配：新词点数内的点上字，其余停外圈，
     总数守恒、不增删点。0.4 秒内连点只换词不叠冲量，防点被打飞；
     聚合途中再点同样干净（每次都先结算现位现速再换目标）。 */
  function switchWord(now) {
    const old = FG;
    const t = Math.max(0, now - old.t0);
    const px = new Float64Array(old.n), py = new Float64Array(old.n);
    const svx = new Float64Array(old.n), svy = new Float64Array(old.n);
    for (let i = 0; i < old.n; i++) {
      const [dx, vx] = pwSpr(old.dx[i], old.vx[i], t);
      const [dy, vy] = pwSpr(old.dy[i], old.vy[i], t);
      px[i] = old.tx[i] + dx; py[i] = old.ty[i] + dy;
      svx[i] = vx; svy[i] = vy;
    }
    wordIdx = (wordIdx + 1) % PW_WORDS.length;
    FG = buildGlyphTargets(); // 内部同步更新 glyphBox 为新词包围盒
    const doImpulse = now - lastSwitchAt > 0.4;
    if (doImpulse) { clickSeed += 5000; lastSwitchAt = now; }
    for (let i = 0; i < FG.n; i++) {
      FG.dx[i] = px[i] - FG.tx[i]; FG.dy[i] = py[i] - FG.ty[i];
      FG.vx[i] = svx[i]; FG.vy[i] = svy[i];
      if (doImpulse) {
        FG.vx[i] += (pwHash(clickSeed + i * 2) - 0.5) * PW_IMPULSE * FG.s;
        FG.vy[i] += (pwHash(clickSeed + i * 2 + 1) - 0.5) * PW_IMPULSE * FG.s;
      }
    }
    FG.t0 = now;
    recolorBG(); // 背景压暗区跟新词包围盒走
    fgIdleFrames = 0;
  }

  /* ---------------- 背景层（#1-233）：采样与物理 ---------------- */
  function makeLayer(n, reach, force, breath) {
    return {
      n, reach, force, breath,
      px: new Float64Array(n), py: new Float64Array(n),
      vx: new Float64Array(n), vy: new Float64Array(n),
      hx: new Float64Array(n), hy: new Float64Array(n),
      rad: new Float64Array(n),
      groups: new Map(),
    };
  }
  function groupLayer(L, colors) {
    L.groups = new Map();
    for (let i = 0; i < L.n; i++) {
      if (!L.groups.has(colors[i])) L.groups.set(colors[i], []);
      L.groups.get(colors[i]).push(i);
    }
  }
  function buildStarryCache(img) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const off = document.createElement('canvas'); off.width = iw; off.height = ih;
    const g = off.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    starryCache = { data: g.getImageData(0, 0, iw, ih).data, w: iw, h: ih };
  }
  /* 背景颜色量化（提亮＋7 级量化）；压暗系数 m 由当前词包围盒决定 */
  const q = (v, m) => Math.round(Math.round(Math.min(255, v * BG_BRIGHT * m) / 255 * 7) / 7 * 255);
  const inGlyphBox = (x, y) => glyphBox &&
    x >= glyphBox.x0 - GLYPH_BOX_PAD && x <= glyphBox.x1 + GLYPH_BOX_PAD &&
    y >= glyphBox.y0 - GLYPH_BOX_PAD && y <= glyphBox.y1 + GLYPH_BOX_PAD;
  /* 按当前 glyphBox 从原始采样值重算每点颜色（换词时压暗区随之迁移） */
  function computeBGColors(L) {
    const out = new Array(L.n);
    for (let i = 0; i < L.n; i++) {
      const m = inGlyphBox(L.hx[i], L.hy[i]) ? BG_DIM_IN_GLYPH : 1;
      out[i] = 'rgb(' + q(L.raw[i * 3], m) + ',' + q(L.raw[i * 3 + 1], m) + ',' + q(L.raw[i * 3 + 2], m) + ')';
    }
    return out;
  }
  function recolorBG() { if (BG) { groupLayer(BG, computeBGColors(BG)); renderBGOffscreen(BG); } }
  function buildBackgroundLayer() {
    const iw = starryCache.w, ih = starryCache.h, data = starryCache.data;
    const scale = Math.max(W / iw, H / ih);
    const ox = (W - iw * scale) / 2, oy = (H - ih * scale) / 2;
    const target = Math.max(BG_MIN, Math.min(BG_MAX, Math.round(W * H / 170)));
    const sp = Math.sqrt(W * H / target);
    const rad = sp * 0.45;
    const homes = [], rawArr = [];
    for (let y = sp / 2; y < H; y += sp) {
      for (let x = sp / 2; x < W; x += sp) {
        let sx = Math.floor((x - ox) / scale), sy = Math.floor((y - oy) / scale);
        if (sx < 0) sx = 0; else if (sx >= iw) sx = iw - 1;
        if (sy < 0) sy = 0; else if (sy >= ih) sy = ih - 1;
        const idx = (sy * iw + sx) * 4;
        homes.push(x, y);
        rawArr.push(data[idx], data[idx + 1], data[idx + 2]);
      }
    }
    const n = homes.length / 2;
    const L = makeLayer(n, BG_REACH, FORCE, 0);
    L.raw = new Uint8Array(rawArr);
    for (let i = 0; i < n; i++) {
      L.hx[i] = homes[i * 2]; L.hy[i] = homes[i * 2 + 1];
      L.px[i] = L.hx[i]; L.py[i] = L.hy[i];
      L.rad[i] = rad;
    }
    groupLayer(L, computeBGColors(L));
    renderBGOffscreen(L); // 新层的静态帧（home 点＋压暗分组色）烘进离屏
    return L;
  }
  function stepLayer(L, simT, stats) {
    const R = L.reach, F = L.force, R2 = R * R;
    let active = false;
    for (let i = 0; i < L.n; i++) {
      /* 性能（2026-12-07）：点已精确归位（px=hx、py=hy、v=0——归位由
         下方 snap 分支精确赋值，此判据可靠）且指针够不到时，全套
         弹簧数学跑完也只是原地不动、active 不置位——廉价预检跳过。
         活动点的数学一字不改；指针在 reach 内（含恰在边界）不跳。 */
      if (L.px[i] === L.hx[i] && L.py[i] === L.hy[i] && L.vx[i] === 0 && L.vy[i] === 0) {
        if (!hand) continue;
        const sdx = L.px[i] - hand.x, sdy = L.py[i] - hand.y;
        if (sdx * sdx + sdy * sdy > R2) continue;
      }
      let vxi = L.vx[i], vyi = L.vy[i];
      if (hand) {
        const dx = L.px[i] - hand.x, dy = L.py[i] - hand.y, d2 = dx * dx + dy * dy;
        if (d2 < R2 && d2 > 0.0001) {
          const dd = Math.sqrt(d2), f = (1 - dd / R) ** 2 * F;
          vxi += dx / dd * f; vyi += dy / dd * f;
          active = true;
        }
      }
      const tx = L.hx[i], ty = L.hy[i];
      vxi = (vxi + (tx - L.px[i]) * SPRING) * DAMP;
      vyi = (vyi + (ty - L.py[i]) * SPRING) * DAMP;
      const sp2 = vxi * vxi + vyi * vyi;
      if (sp2 > VMAX * VMAX) { const sc = VMAX / Math.sqrt(sp2); vxi *= sc; vyi *= sc; }
      let x = L.px[i] + vxi, y = L.py[i] + vyi;
      if (Math.abs(tx - x) < 0.05 && Math.abs(ty - y) < 0.05 && Math.abs(vxi) < 0.02 && Math.abs(vyi) < 0.02) { x = tx; y = ty; vxi = vyi = 0; }
      else active = true;
      L.px[i] = x; L.py[i] = y; L.vx[i] = vxi; L.vy[i] = vyi;
    }
    return active;
  }
  function shockLayer(L, sx, sy) {
    for (let i = 0; i < L.n; i++) {
      const dx = L.px[i] - sx, dy = L.py[i] - sy, dd = Math.hypot(dx, dy);
      if (dd > SHOCK_R || dd < 0.01) continue;
      const g = (1 - dd / SHOCK_R) * SHOCK_V;
      let nvx = L.vx[i] + dx / dd * g, nvy = L.vy[i] + dy / dd * g;
      const sp2 = nvx * nvx + nvy * nvy;
      if (sp2 > VMAX * VMAX) { const sc = VMAX / Math.sqrt(sp2); nvx *= sc; nvy *= sc; }
      L.vx[i] = nvx; L.vy[i] = nvy;
    }
  }

  /* ---------------- 绘制 ---------------- */
  function drawDots(g, L) {
    for (const [color, idxs] of L.groups) {
      g.fillStyle = color;
      g.beginPath();
      for (let k = 0; k < idxs.length; k++) {
        const i = idxs[k], x = L.px[i], y = L.py[i], r = L.rad[i];
        g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
      }
      g.fill();
    }
  }
  /* 把某层的静态帧（平色底＋全部点按 home 位、分组色——压暗已烘进
     点色）渲染进离屏 canvas，尺寸与主画布备份一致、DPR 变换口径与
     主 ctx 相同。buildBackgroundLayer 建层时与 recolorBG 换色时各
     调一次（resize/自愈都经建层路径，自然覆盖）；离屏不可用（ctx
     缺方法）或渲染异常时 bgOffOK 保持假，draw() 走旧全量路径。 */
  function renderBGOffscreen(L) {
    bgOffOK = false;
    if (!L) return;
    try {
      if (!bgOff) { bgOff = document.createElement('canvas'); bgOffCtx = bgOff.getContext('2d'); }
      if (!bgOffCtx || typeof bgOffCtx.setTransform !== 'function' ||
          typeof bgOffCtx.fillRect !== 'function' || typeof bgOffCtx.arc !== 'function') return;
      bgOff.width = canvas.width; bgOff.height = canvas.height;
      const g = bgOffCtx;
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      g.fillStyle = '#0B0A33'; g.fillRect(0, 0, W, H);
      /* 离屏里的点一律按 home 位画（静态帧定义）；实时位移由 drawBG
         的修复通道补。建层时点本就在 home，换词 recolor 时点可能正
         位移中——先临时归位再画、画完恢复（finally 守卫：中途异常也
         不许 px/hx 数组换绑残留污染图层），离屏只收静态帧。 */
      const px = L.px, py = L.py;
      try {
        L.px = L.hx; L.py = L.hy;
        drawDots(g, L);
      } finally { L.px = px; L.py = py; }
      bgOffOK = true;
    } catch (err) { bgOffOK = false; }
  }
  /* BG 每帧绘制：离屏可用时 drawImage 静态帧（单位变换、备份像素
     1:1 拷贝）＋对位移点做局部修复。修复必须复刻旧全量画法的覆盖
     次序：旧画法按分组序逐点画圆，任一像素的最终色由「最后一个盖
     住它的点」决定；位移点的现位圆会与邻点 home 圆交叠，谁压谁取
     决于分组序——朴素修复（方块擦 home＋位移点一律画最上层）平
     价桩实测指针停留帧 0.34% 像素差（消融定位：绝大部分是方块擦
     除的栅格化漏边、见下方擦除注，次序交叠占小头但真实存在）。
     故修复集 R =
     全部位移点＋其现位圆交叠到的点：先擦除各位移点的 home，再按
     分组原序重画 R。等价性：home 圆彼此不交叠（直径 0.9sp＜间距
     sp），故任一像素在旧画法与离屏静态帧中的覆盖关系，只可能因
     「某位移点的现位圆盖住它」而改变，而能盖住这种像素的点必与
     该现位圆交叠、必在 R 内——R 按原序重画后逐像素与旧画法一致
     （真机仅剩抗锯齿边缘 1px 级差异）。BG 完全静止时每帧只有一
     次 drawImage。离屏不可用或尺寸对不上时回退全量 drawDots。 */
  let bgMark = null; // 修复集标记（2=位移点、1=被交叠的 home 点），按 BG.n 分配复用
  let gridHeads = new Int32Array(0), gridNext = new Int32Array(0);
  function drawBG() {
    if (!bgOffOK || !bgOff || bgOff.width !== canvas.width || bgOff.height !== canvas.height) {
      drawDots(ctx, BG);
      return;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bgOff, 0, 0);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = BG.n;
    if (!bgMark || bgMark.length !== n) bgMark = new Uint8Array(n);
    let dCount = 0, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (let i = 0; i < n; i++) {
      if (BG.px[i] !== BG.hx[i] || BG.py[i] !== BG.hy[i]) {
        bgMark[i] = 2; dCount++;
        const r = BG.rad[i];
        if (BG.px[i] - r < bx0) bx0 = BG.px[i] - r;
        if (BG.py[i] - r < by0) by0 = BG.py[i] - r;
        if (BG.px[i] + r > bx1) bx1 = BG.px[i] + r;
        if (BG.py[i] + r > by1) by1 = BG.py[i] + r;
      } else bgMark[i] = 0;
    }
    if (!dCount) return; // 完全静止：本帧只有上面的 drawImage
    /* 候选先按位移圆包围盒（外扩两半径）收窄，再逐个与位移点现位
       圆做交叠判定（圆心距 < 两半径和），命中的 home 点进 R。 */
    const expand = BG.rad[0] * 2; // 本层半径统一（建层时同值赋 rad）
    // Cell width >= contact diameter: only the nine adjacent cells can intersect.
    const cell = Math.max(16, expand), cols = Math.ceil(W / cell) + 2, rows = Math.ceil(H / cell) + 2;
    if (gridHeads.length !== cols * rows) gridHeads = new Int32Array(cols * rows);
    if (gridNext.length !== n) gridNext = new Int32Array(n);
    gridHeads.fill(-1);
    for (let j = 0; j < n; j++) {
      if (bgMark[j] !== 2) continue;
      const col = Math.floor(BG.px[j] / cell) + 1, row = Math.floor(BG.py[j] / cell) + 1;
      if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
      const key = row * cols + col;
      gridNext[j] = gridHeads[key]; gridHeads[key] = j;
    }
    candidates: for (let i = 0; i < n; i++) {
      if (bgMark[i]) continue;
      const x = BG.hx[i], y = BG.hy[i];
      if (x < bx0 - expand || x > bx1 + expand || y < by0 - expand || y > by1 + expand) continue;
      const col = Math.floor(x / cell), row = Math.floor(y / cell);
      for (let r = Math.max(0,row); r <= Math.min(rows-1,row+2); r++) {
        for (let c = Math.max(0,col); c <= Math.min(cols-1,col+2); c++) {
          for (let j = gridHeads[r * cols + c]; j >= 0; j = gridNext[j]) {
            const dx = x - BG.px[j], dy = y - BG.py[j], rs = BG.rad[i] + BG.rad[j];
            if (dx * dx + dy * dy < rs * rs) { bgMark[i] = 1; continue candidates; }
          }
        }
      }
    }
    /* 擦除位移点 home：以与点本身同几何的 arc 填底色——逐像素恰好
       覆盖 home 圆本身、绝不碰邻点。曾用底色方块（边长=点直径）：
       几何上成立，但栅格化取整会漏掉圆在极端行列伸到的 1px（平价
       桩实测每位移点约漏 1px、指针停留帧 0.34% 像素差），故改 arc
       擦除。擦后由 R 重画恢复正确覆盖。 */
    ctx.fillStyle = '#0B0A33';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (bgMark[i] !== 2) continue;
      const r = BG.rad[i];
      ctx.moveTo(BG.hx[i] + r, BG.hy[i]); ctx.arc(BG.hx[i], BG.hy[i], r, 0, TAU);
    }
    ctx.fill();
    /* 按分组原序重画 R：位移点画现位、home 点画原位，覆盖次序与
       旧全量画法逐点一致。 */
    for (const [color, idxs] of BG.groups) {
      let started = false;
      for (let k = 0; k < idxs.length; k++) {
        const i = idxs[k];
        if (!bgMark[i]) continue;
        if (!started) { ctx.fillStyle = color; ctx.beginPath(); started = true; }
        const x = BG.px[i], y = BG.py[i], r = BG.rad[i];
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
      }
      if (started) ctx.fill();
    }
  }
  /* FG 样式量化缓存（2026-12-07 性能优化）：旧码每点每帧拼 hsla
     字符串＋两次 toFixed——1,900 点 × 60fps 是纯浪费。按（冷/暖、
     色相取整、速度量化 16 档、on/off 两档透明度）查 Map 缓存成品
     串：色相带窄（冷 218–256、暖 38–50），键总数上限约 1.7k。速度
     量化步长 1/15，亮度误差 ≤22/15÷2≈0.73、色相误差 ≤55/15÷2≈1.8，
     肉眼无差；色相/亮度公式与原码一致（原码本就 toFixed(0) 取整，
     本缓存只是把取整点提前到量化档位）。 */
  const fgStyleCache = new Map();
  function fgStyle(warm, hue, sp, on) {
    const sq = Math.round(sp * 15); // 速度量化 16 档（0..15）
    const key = (warm ? 'w' : 'c') + Math.round(hue) + '|' + sq + '|' + (on ? 1 : 0);
    let s = fgStyleCache.get(key);
    if (s === undefined) {
      const t = sq / 15;
      s = warm
        ? 'hsla(' + Math.round(hue) + ',95%,' + Math.round(70 + t * 22) + '%,' + (on ? 0.95 : 0.18) + ')'
        : 'hsla(' + Math.round(Math.round(hue) - t * 55) + ',92%,' + Math.round(84 + t * 14) + '%,' + (on ? 0.95 : 0.18) + ')';
      fgStyleCache.set(key, s);
    }
    return s;
  }
  /* 字形层绘制（#1-095）：位置 = 目标 + 弹簧闭式解位移，再叠指针位置推开；
     顺带统计本帧最大位移/速度供停摆判据。返回是否已静止。 */
  function drawFG(F, now) {
    const t = Math.max(0, now - F.t0);
    const R = PW_PUSH_R * F.s, R2 = R * R, pushMax = PW_PUSH_MAX * F.s;
    const hp = ptrOn ? ptrC : null;
    let maxDisp = 0, maxSpd = 0, bad = false;
    // Same damped spring as pwSpr, one transition matrix per frame instead of two arrays per dot.
    const e = Math.exp(-PW_AL * t), c = e * Math.cos(PW_WD * t), s = e * Math.sin(PW_WD * t) / PW_WD;
    const a = c + PW_AL * s, b = -PW_W2 * s, v = c - PW_AL * s;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < F.n; i++) {
      const dx = a * F.dx[i] + s * F.vx[i], dy = a * F.dy[i] + s * F.vy[i];
      const vx = b * F.dx[i] + v * F.vx[i], vy = b * F.dy[i] + v * F.vy[i];
      let x = F.tx[i] + dx, y = F.ty[i] + dy;
      const ad = Math.abs(dx) + Math.abs(dy); if (Number.isFinite(ad) && ad > maxDisp) maxDisp = ad;
      const spd = Math.hypot(vx, vy); if (Number.isFinite(spd) && spd > maxSpd) maxSpd = spd;
      if (hp) {
        const pdx = x - hp.x, pdy = y - hp.y, d2 = pdx * pdx + pdy * pdy;
        if (d2 < R2) { const d = Math.sqrt(d2) + 0.01, f = (1 - d2 / R2) * pushMax; x += pdx / d * f; y += pdy / d * f; }
      }
      /* 非有限坐标兜底（同 nowSec 的故障防线）：canvas 对 NaN 坐标静默不画，
         任一坏点都不许整字消失——坏点直接落回目标位，并标记本帧异常，
         停摆判据不得据此宣布静止。 */
      if (!Number.isFinite(x) || !Number.isFinite(y)) { bad = true; x = F.tx[i]; y = F.ty[i]; }
      const sp = Number.isFinite(spd) ? Math.min(1, spd / (PW_SPD_NORM * F.s)) : 0;
      /* 暖点：色相锁定暖金带，只随速度提亮，不被冷点的偏青冲掉；
         冷/暖与透明度都经量化缓存取串（见 fgStyle），不再逐点拼串 */
      ctx.fillStyle = fgStyle(F.warm[i], F.warm[i] ? F.whue[i] : F.hue[i], sp, F.on[i]);
      ctx.fillRect(x - F.dot / 2, y - F.dot / 2, F.dot, F.dot);
    }
    ctx.globalCompositeOperation = 'source-over';
    return !bad && maxDisp < FG_IDLE_DISP && maxSpd < FG_IDLE_SPD;
  }
  let fgCalm = false;
  // 人像层预载（2026-12-13 晚修正，用户真机仍见旧星空）：线上访问 GitHub
  // Pages 时人像模块与点云各需 1~12s，上一版「验真后再依次加载」赶不上门
  // 淡出。现改为页面一启动就并行预载两份文件，不再等验真；门开始淡出时
  // 先揭示一块不依赖显卡的深色底（portraitBase）盖住旧星空画布，粒子
  // 一就绪立刻在其上起变形。看门狗采样读的是旧画布自身像素，不受覆盖影响。
  const portraitBase = document.createElement('div');
  portraitBase.className = 'hero-portrait-glow';
  portraitBase.setAttribute('aria-hidden', 'true');
  fallback.append(portraitBase);
  if (document.getElementById('warpLoader')) fallback.classList.add('gate-wait');
  const portraitPreload = Promise.all([
    import('./portrait.js'),
    fetch(portraitBinUrl).then(file => {
      if (!file.ok) throw Error('point cloud unavailable');
      return file.arrayBuffer();
    }),
  ]);
  let portrait = null, requested = false;
  /* gate-open：门已开始淡出。粒子未到时先露出左侧站名，不让深色底空着 */
  function revealPortraitBase() {
    fallback.classList.remove('gate-wait');
    if (fallback.contains(portraitBase)) fallback.classList.add('gate-open');
  }
  function enhanceAfterCheck() {
    if (requested || reducedQuery.matches) return;
    requested = true;
    portraitPreload.then(([m, buffer]) => m.createPortrait(fallback, PW_WORDS, () => {
      /* 显卡上下文丢失：回到已验真的旧画布，站名恢复由旧规则接管，避免与字点重复 */
      portrait = null; fallback.classList.remove('gate-open'); draw(); wake();
    }, buffer)).then(layer => {
      if (wordIdx !== 0 || !layer.mount()) return;
      portrait = layer;
      /* 页面没有跃迁门，或门已在退场／已离开：立刻揭示；否则等门开始淡出 */
      const gate = document.getElementById('warpLoader');
      if (!gate || gate.classList.contains('departing')) { revealPortraitBase(); layer.start(); }
    }).catch(err => {
      /* 人像层不可用：撤掉深色底，回到已验真的旧画布 */
      fallback.classList.remove('gate-wait', 'gate-open', 'is-armed', 'has-portrait', 'shape-text');
      portraitBase.remove();
      console.warn('Portrait fallback', err);
    });
  }
  enhanceAfterCheck();
  function draw() {
    /* 人像层只在「已显示且看门狗已验真」后才接管画面；仅挂载未显示、或看门狗
       复检期间，2D 画布照常绘制——像素验真读的就是 2D 画布上的字点。 */
    if (portrait && portrait.active && wdHealthy) { portrait.move(ptrT.x, ptrT.y, ptrOn); return; }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#0B0A33'; ctx.fillRect(0, 0, W, H);
    if (BG) drawBG();
    if (FG) fgCalm = drawFG(FG, nowSec());
  }

  /* ---------------- 字形层自检自愈（2026-12-07） ----------------
     真机故障（ego lite 新加载）：boot 逻辑无误、BG 与压暗框都正常，
     唯独 FG 整层不显示，指针/点击换词都救不回、唯窗口 resize 能修——
     病灶在浏览器画布表面/启动状态一侧，代码层无从定位。故加运行时
     看门狗：boot 后每 1500ms 从画布备份像素采样 FG 目标点，判定字
     没画上就走 resize 同款重建（换表面＋重建 FG/BG＋draw＋wake）。
     判定原理：字框内 BG 已压暗到 ≤~110，字点亮度 84%+（备份像素
     max(r,g,b) ≥170），阈值干净不误判。健康即停表（零常驻开销）；
     每轮自愈上限 3 次，用完仍不健康就放弃，不循环。
     v2（同日真机复验）：v1 的自愈只调 applySize 把宽高赋回同值，该
     浏览器把同尺寸赋值当无操作、坏表面不刷新（等 6 秒不愈、手动真
     resize 立刻好）——自愈改走真尺寸切换（异值→真值，见 wdHeal）。
     跃迁门退出后（#warpLoader 被移除）400ms 重武装再查一轮——真机
     故障正是进站后才暴露；重武装时自愈预算重置（boot 轮次的花费是
     在门后旧状态下花的，进门面对新状态，给满新的一轮 3 次）。
     v3（同日三轮真机复验）：v2 只动 backing store 的异值切换在用户
     真机新加载里仍没救回（进门 4 分钟字仍缺席），而真实布局尺寸
     变化（开/关 DevTools 停靠、窗口 resize）已三次当场修好——只有
     canvas 的 CSS 盒子真变一次尺寸，浏览器才重建那层坏状态。自愈
     改走 CSS 尺寸脉冲（见 wdHeal）。另修采样：旧版在 ptrOn（指针停
     在首屏上）时整场跳过采样，而指针静止压在画面上时 ptrOn 不解除
     （只有 pointerleave/blur/移出画布才清），用户正常用鼠标进门后
     看门狗可能全程失明——改成只排除指针 90px 内的采样点（见
     wdSampleHealthy），不再整场跳过。
     v3.1（同日四轮真机复验）：v3 上线后在 ego lite 又复现一次确凿
     坏加载，进门后原地等 10 秒以上自愈仍没把字救回——而真实窗口
     resize（尺寸变化跨帧真实呈现）三次都当场修好。关键差别：v3 的
     脉冲在同一个同步任务里设值又清掉，浏览器从未以中间尺寸真正合
     成过一帧，坏表面没被换掉。自愈改两段式（见 wdHealStart /
     wdHealFinish）：先只改 CSS 高 −8px 跨帧保持 ≥150ms，下一段才
     清样式＋重建。本轮另加 TEMP-TELEMETRY 临时遥测（见 wdTelemetry，
     删除时点见 wdTelemetry 头注）：每 tick 把 tick 数/已完成自愈数/采样三态写进
     document.title 后缀并 console.info，真机复现时不用开控制台就
     能读到看门狗的实际行为。
     采样盲区修复（同日五轮，遥测实证）：一个坏加载标签的遥测停在
     t=330、h=0、s=skip——指针静止压在画面上时，采样点经 90px 排
     除后不足 4 个就返回 null「不判不愈」；若那次加载的 FG 本身
     退化（目标点极少），看门狗便永远盲视、自愈永不触发、verified
     永不发。改：可用点不足 4 个不再返回 null、判不健康触发自愈
     ——自愈本就会重新量尺寸＋重建 FG，正是退化构建的解法。FG 尚
     未建成的情形仍由 wdTick/wdPeek 的门闩（!built || !FG）先行
     skip、进不到采样；wdPeek 的静默口径不变（可用点不足时不发
     信号、不判定、不自愈，只等正式 tick）。
     门禁联动（2026-12-07 用户拍板）：跃迁门的放行凭据从 ready 换成
     本看门狗的像素采样——ready 只证明模块「已下令绘制」，坏加载里
     绘制被浏览器静默丢弃、信号照发，等于假放行；采样通过（字真画
     在画布上）才是真凭据。采样首次通过时发 hero-particles-verified
     并置 window.__heroParticlesVerified（只发一次，见 markVerified），
     warp-loader 只认它放行。为让健康加载快速验证，boot 后约 350ms
     先做一次提前采样（wdPeek）：通过即发信号并停表；未通过不判定、
     不自愈（开场聚合还在飞，采样点不在目标位属正常），留给 1.5s
     正常节拍。
     闩锁修复（同日六轮，真机实证）：用户 Chrome 标签卡在跃迁门外，
     遥测 t=141→169、h=0、s=skip 恒定不变——第二段 wdHealFinish
     中段抛错（旧版无 try/finally）使 wdHealPending 永不清、
     wdHeals 永不增，此后每 tick 只剩 skip：看门狗瞎掉、verified
     永不发、门禁永久锁外（只剩 20s 逃生链接）；同日上午 t=330 的
     标签是同一签名（旧版 finish 亦无守卫）。本轮不定位具体抛错行
     （遥测已加 e= 错误探针抓它，见 wdTelemetry），只保证结构上不
     可能再发生：finish 全程 try/catch/finally（闩必清、失败也计
     预算）、wdTick 闩超时自解（>3 tick 强制清闩）、预算耗尽但跃
     迁门还在时不停表（节流 10 tick 续一轮预算）。
     heroVisible 单点故障定案（2026-12-12 真机实证）：用户 Chrome
     标签遥测 t=74、h=0、s=skip 持续，强行进站后 BG 在、字缺席、
     画面冻结。wdTick 的 skip 门闩原为 !built || !FG ||
     document.hidden || !heroVisible——BG 已画证明 built/FG 齐备，
     用户盯着看时 hidden 为假，只剩 heroVisible。机制：canvas 默
     认 display:none（hero.css .hero-particles），IntersectionObserver
     在模块初始化时观察 canvas，首帧回调 isIntersecting=false 把
     heroVisible 置假；boot 加 particles-on 后本应再回调真，但在用
     户 Chrome 里这一步没发生（或被吞），于是三处同时死：看门狗
     每 tick skip（verified 永不发、跃迁门永不开＝用户说的「加载
     很长时间出不来」）、frame() 首帧即退（画面冻结在 boot 那一
     帧）、wake() 拒绝重启。采样读的是画布备份像素，与滚动/可见
     无关，heroVisible 对看门狗毫无保护作用，纯属单点故障。本轮
     修法：wdTick/wdPeek 门闩去掉 heroVisible（只留 built/FG/
     hidden）；IO 观察目标改父元素 fallback（常显、有盒子，语义即
     「首屏舞台在不在屏」），boot 加 particles-on 后显式置
     heroVisible=true（frame/wake 的门闩保留，滚动离开停帧是正当
     节能，但不再被首帧假回调一票否决）；遥测 skip 细分原因码
     skip:h=页面隐藏 / skip:b=未建成或无 FG / skip:p=自愈进行中
     （含闩超时自解那一拍），下次再 skip 一眼分清卡在哪道门。 */
  const WD_INTERVAL = 1500, WD_MAX_HEAL = 3;
  const WD_SAMPLE_MAX = 12, WD_HIT_MIN = 4, WD_BLOCK = 31;
  const WD_PTR_EXCLUDE = 90; // 采样排除圈（CSS px）：指针推开位移上限 26px，90 足够罩住
  let wdTimer = 0, wdHeals = 0, wdHealthy = false;
  let wdHealPending = false; // 两段式自愈进行中（第一段已设尺寸、第二段待执行）
  let wdPendingTicks = 0; // 闩已置位的 tick 数：>3 仍未清＝闩锁，wdTick 强制自解
  let wdBudgetWaitTicks = 0; // 预算耗尽但跃迁门还在时的节流计数：满 10 个 tick 重置一轮预算
  let wdErr = ''; // TEMP-TELEMETRY 错误探针：最近一次自愈第二段抛错的 err.name（采样 ok 时清）
  let wdTicks = 0; // TEMP-TELEMETRY：看门狗 tick 计数（遥测用，定位自愈闩锁根因后随遥测删）
  /* 返回 true=健康 / false=不健康。可用采样点不足 4 个判 false：
     FG 存在却凑不出 4 个可采点本身就是退化（正常字面有上千个 on
     点），正是自愈（重建 FG）要修的，不再像旧版那样返回 null 整
     场盲视。FG 为 null 的情形由调用方门闩先行 skip、进不到这里，
     本函数的 !FG 返回 false 只是防御。 */
  function wdSampleHealthy() {
    if (!FG) return false;
    let onIdx = [];
    for (let i = 0; i < FG.n; i++) if (FG.on[i]) onIdx.push(i);
    if (!onIdx.length) return false;
    if (ptrOn) {
      /* v3：指针附近的点被推开（≤26px），采到会误判不健康；但整场
         跳过更糟——指针静止压在画面上时 ptrOn 永不解除，看门狗全程
         失明（真机坐实）。只排除距指针 <90px 的目标点，其余照常
         采样；可用点不足命中门槛（4）判不健康（见函数头注）。 */
      const r2 = WD_PTR_EXCLUDE * WD_PTR_EXCLUDE;
      onIdx = onIdx.filter(i => {
        const dx = FG.tx[i] - ptrC.x, dy = FG.ty[i] - ptrC.y;
        return dx * dx + dy * dy >= r2;
      });
      if (onIdx.length < WD_HIT_MIN) return false; // 点太少＝FG 退化：判坏触发自愈重建，不再 null 盲视（遥测 t=330 h=0 s=skip 的成因）
    }
    const m = Math.min(WD_SAMPLE_MAX, onIdx.length);
    const bw = canvas.width, bh = canvas.height;
    if (bw < 1 || bh < 1) return false;
    let hits = 0;
    for (let k = 0; k < m; k++) {
      const i = onIdx[Math.floor(k * onIdx.length / m)];
      const cx = Math.round(FG.tx[i] * DPR), cy = Math.round(FG.ty[i] * DPR);
      const w = Math.min(WD_BLOCK, bw), h = Math.min(WD_BLOCK, bh);
      const x0 = Math.min(Math.max(cx - (WD_BLOCK >> 1), 0), bw - w);
      const y0 = Math.min(Math.max(cy - (WD_BLOCK >> 1), 0), bh - h);
      let data;
      try { data = ctx.getImageData(x0, y0, w, h).data; } catch (err) { continue; }
      for (let p = 0; p < data.length; p += 4) {
        const mx = Math.max(data[p], data[p + 1], data[p + 2]);
        if (mx >= 170) { hits++; break; }
      }
    }
    return hits >= WD_HIT_MIN;
  }
  /* TEMP-TELEMETRY（临时遥测，定位自愈闩锁根因后删除）：每个 tick
     后把看门狗状态写进 document.title 后缀（原文保留、只追加/替
     换后缀段）并 console.info 同内容。state 三态：ok=采样健康 /
     bad=采样不健康（可用采样点不足判退化、同记 bad）/ skip=本
     tick 无从判定，并细分原因码（2026-12-12 增，实证见看门狗头
     注 heroVisible 单点故障段）：skip:h=页面隐藏、skip:b=未建成
     或无 FG、skip:p=自愈进行中（含闩超时自解那一拍）；无码的
     裸 skip 只剩采样返回 null 的防御分支（现行采样恒返回布尔，
     不可达，真出现即说明采样契约被改）。真机复现时瞥一眼
     标签标题即可读出看门狗到底跑没跑、判了什么、愈了几次，不必
     开控制台。只在看门狗运行时写（reduced-motion 不启动看门
     狗，也就不写）。
     闩锁实证（2026-12-07 六轮）：用户 Chrome 标签卡在跃迁门外，
     遥测停在 t=141→169、h=0、s=skip 恒定不变——旧版 wdHealFinish
     中段抛错（无 try/finally）使 wdHealPending 永不清、wdHeals
     永不增，看门狗就此瞎掉、verified 永不发、用户被门禁永久锁
     外；同日上午 t=330 的标签是同一签名。本轮已从结构上堵死
     （finish 全程 try/catch/finally＋闩超时自解＋门后预算自续，
     见 wdHealFinish/wdTick），并在此遥测加错误探针 e=<err.name>：
     下次若再锁死，标题直接写出抛错那一步的名字；定位到根因后
     连同本遥测一并删除。 */
  const WD_TITLE_RE = / 〔wd [^〕]*〕$/;
  /* 已验证信号（门禁真凭据）：采样首次通过时发一次。ready 信号保持
     原样、原时序（问候帘等旧消费者不受影响），但跃迁门只认 verified。 */
  let verifiedSent = false;
  function markVerified() {
    if (verifiedSent) return;
    verifiedSent = true;
    window.__heroParticlesVerified = true;
    dispatchEvent(new Event('hero-particles-verified'));
  }
  function wdTelemetry(state) {
    if (state === 'ok') wdErr = ''; // 采样通过＝表面已好，错误探针清零
    const suffix = ' 〔wd t=' + wdTicks + ' h=' + wdHeals + ' s=' + state +
      (wdErr ? ' e=' + wdErr : '') + '〕';
    try { document.title = String(document.title || '').replace(WD_TITLE_RE, '') + suffix; } catch (err) {}
    try { console.info('[wd]', suffix.trim()); } catch (err) {}
  }
  /* 两段式自愈（v3.1）：v3 的脉冲在同一个同步任务里设值又清掉，
     浏览器从未以中间尺寸真正合成过一帧，坏表面没被换掉（真机等
     10 秒不愈）；真实 resize 之所以有效，是尺寸变化跨帧真实呈现。
     故拆两段：第一段只给 canvas 的 CSS 高 −8px（width 不动）并立
     刻返回，让浏览器以这个尺寸真实合成 ≥150ms；第二段才清样式、
     按真尺寸重建。自愈计数在第二段完成时才 +1；两段之间看门狗
     不重复触发新自愈（wdHealPending 守门）。自愈仍走 applySize＋
     FG/BG 重建的独立路径，不依赖 handleResize（其 ≤4px 早退会吞
     尺寸小变化）。复查由第二段之后的下一 tick 自然完成。
     闩锁加固（2026-12-07 六轮）：第二段全程 try/catch/finally——
     finally 必清闩、必计预算（失败的自愈也算一次，预算是防死循
     环的闸，不让失败绕过它），catch 把 err.name 记进 wdErr 供遥
     测探针（见 wdTelemetry）；万一连 finally 都没机会跑（定时器
     被冻结等），wdTick 侧还有闩超时自解兜底。旧版第二段无守卫：
     中段任一步抛错，闩永不清、h 永不增、此后每 tick 只剩
     skip——真机锁死实证见 wdTelemetry 头注。 */
  function wdHealStart() {
    const ch = canvas.clientHeight;
    if (ch > 8) canvas.style.height = (ch - 8) + 'px';
    wdHealPending = true;
    wdPendingTicks = 0;
    setTimeout(wdHealFinish, 160); // ≥150ms：保证中间尺寸跨至少一帧呈现
  }
  function wdHealFinish() {
    try {
      canvas.style.height = ''; // 清除 inline style，回到样式表尺寸
      applySize(); // 回到真实尺寸（内部按 clientWidth/DPR 重算备份宽高）
      FG = buildGlyphTargets(); // dx/dy 全 0、t0 在下方重置：字直接成形，不重播开场聚合
      FG.t0 = nowSec();
      BG = buildBackgroundLayer();
      bgAwake = true; idleFrames = 0; fgIdleFrames = 0;
      draw();
      wake();
    } catch (err) {
      wdErr = (err && err.name) || 'Error'; // 错误探针：进遥测 e= 字段，下次锁死直接读出抛错名
    } finally {
      wdHeals++; // 自愈计数在第二段结束时 +1（失败也计：不让抛错绕过预算闸）
      wdHealPending = false; // 闩必清——旧版抛错即永不清闩、看门狗瞎掉（见 wdTelemetry 头注实证）
      wdPendingTicks = 0;
    }
  }
  function wdStop() { if (wdTimer) { clearInterval(wdTimer); wdTimer = 0; } }
  function wdTick() {
    if (wdHealthy) { wdStop(); return; }
    wdTicks++;
    if (wdHealPending) {
      /* 自愈两段之间：不判定、不重复触发。但闩不能无限期置位：
         第二段靠 160ms 定时器，正常 ≤1 个 tick 内必清；超过 3 个
         tick（≈4.5s，远超 160ms）仍未清＝闩锁（finish 的 finally
         没跑到、或定时器被浏览器冻结）→ 强制清闩并计一次预算，
         本 tick 仍记 skip:p，下一 tick 恢复判定。旧版无此兜底，闩
         一锁死看门狗永久瞎掉（遥测 t=169 h=0 s=skip 恒定实证）。 */
      wdPendingTicks++;
      if (wdPendingTicks > 3) {
        wdHealPending = false;
        wdPendingTicks = 0;
        wdHeals++;
      }
      wdTelemetry('skip:p'); return;
    }
    wdPendingTicks = 0;
    /* 门闩只留 built/FG/hidden，不带 heroVisible：采样读画布备份
       像素，与首屏在不在屏内无关——heroVisible 曾在此当门闩，IO
       首帧假回调一次就让看门狗永久 skip、verified 永不发、跃迁门
       永不开（2026-12-12 实证 t=74 h=0 s=skip，见头注），纯单点
       故障。skip 原因码见 wdTelemetry 头注。 */
    if (!built || !FG) { wdTelemetry('skip:b'); return; }
    if (document.hidden) { wdTelemetry('skip:h'); return; } // 页面隐藏时不采样，留待下个周期
    let ok = false;
    try { ok = wdSampleHealthy(); } catch (err) { ok = false; } // 采样异常按不健康处理，靠自愈上限封顶不刷屏
    if (ok === null) { wdTelemetry('skip'); return; } // 防御性保留：采样已不再返回 null（可用点不足判 false 走 bad）；裸 skip 不可达，真出现即采样契约被改
    if (ok) { wdTelemetry('ok'); markVerified(); wdHealthy = true; wdStop(); return; }
    wdTelemetry('bad');
    if (wdHeals >= WD_MAX_HEAL) {
      /* 预算耗尽：若 #warpLoader 还在 DOM 里，用户仍被关在门外
         ——此时停表＝永久锁外（只剩 20s 逃生链接一条出路）。故
         门还在就不停表，改节流续命：每累计 10 个 tick（≈15s）
         才清零预算续一轮，避免在死表面上高频重建烧 CPU；门已
         不在（已进站）维持现状停表，站内坏表面不无限愈。 */
      if (document.getElementById('warpLoader')) {
        wdBudgetWaitTicks++;
        if (wdBudgetWaitTicks >= 10) { wdBudgetWaitTicks = 0; wdHeals = 0; }
        return;
      }
      wdStop(); return;
    }
    wdBudgetWaitTicks = 0;
    wdHealStart();
  }
  /* 提前采样：boot 后约 350ms 先探一次，只认「通过」——通过即发
     verified 并停表，健康加载不必等满首个 1.5s 节拍；未通过什么都
     不做（不计 tick、不写遥测、不触发自愈）：开场聚合还在飞、采样
     点暂不在目标位是健康加载的常态，误判误愈反而毁开场。 */
  function wdPeek() {
    if (wdHealthy || wdHealPending) return;
    if (!built || !FG || document.hidden) return; // 与 wdTick 同口径：不带 heroVisible（见 wdTick 门闩注）
    let ok = false;
    try { ok = wdSampleHealthy(); } catch (err) { ok = false; }
    if (ok !== true) return;
    wdTicks++;
    wdTelemetry('ok');
    markVerified();
    wdHealthy = true;
    wdStop();
  }
  function wdStart() {
    if (wdTimer || wdHealthy || reducedQuery.matches) return;
    wdTimer = setInterval(wdTick, WD_INTERVAL);
    setTimeout(wdPeek, 350);
  }
  /* 跃迁门退出重武装：观察 #warpLoader 从 DOM 消失，400ms 后清健康
     标志、重置自愈预算并重启自检；页面没有跃迁门时不注册、无害空转。 */
  const warpEl = document.getElementById('warpLoader');
  if (warpEl && typeof MutationObserver === 'function' && document.body) {
    const wdObs = new MutationObserver(() => {
      if (document.getElementById('warpLoader')) return;
      wdObs.disconnect();
      revealPortraitBase();
      if (portrait) portrait.start(); // 兜底：门经异常出口离开时也揭示人像层
      setTimeout(() => {
        /* 预算重置：boot 轮次的自愈次数是在跃迁门后的旧状态下花掉的，
           进门是新状态——给满新的一轮 3 次（每轮仍封顶，不无限愈）。 */
        wdHealthy = false;
        wdHeals = 0;
        wdPendingTicks = 0;
        wdBudgetWaitTicks = 0;
        wdStart();
      }, 400);
    });
    wdObs.observe(document.body, { childList: true });
    /* 人像层揭示时机：门一加上 departing（淡出开始）就起变形，让
       AVEN→人像 正好叠在门的 0.9s 淡出里，门后不再闪旧星空画布。
       只读门的 class，不改门的任何状态与放行判定。 */
    new MutationObserver(() => {
      if (!warpEl.classList.contains('departing')) return;
      revealPortraitBase();
      if (portrait) portrait.start();
    }).observe(warpEl, { attributes: true, attributeFilter: ['class'] });
  }

  /* ---------------- 主循环（背景固定步长 + 静止停摆） ---------------- */
  const STEP_MS = 1000 / 60;
  let lastTs = 0, simT = 0, acc = 0;
  function toLocal(cx, cy) {
    if (!rect) return null;
    const x = cx - rect.left, y = cy - rect.top;
    return (x >= -20 && y >= -20 && x <= W + 20 && y <= H + 20) ? { x, y } : null;
  }
  function runSteps(k) {
    for (let j = 0; j < k; j++) {
      if (ptrOn) {
        const a = (j + 1) / k;
        ptrC.x = ptrF.x + (ptrT.x - ptrF.x) * a;
        ptrC.y = ptrF.y + (ptrT.y - ptrF.y) * a;
        hand = ptrC;
      } else hand = null;
      if (BG && (bgAwake || hand)) bgAwake = stepLayer(BG, simT);
      simT += 1 / 60;
    }
    if (ptrOn) { ptrF.x = ptrT.x; ptrF.y = ptrT.y; }
  }
  function frame(ts) {
    if (!heroVisible) { running = false; return; }
    rect = canvas.getBoundingClientRect();
    if (portrait && portrait.active && wdHealthy) { running = false; return; }
    if (!lastTs) lastTs = ts;
    acc += ts - lastTs; lastTs = ts;
    let k = Math.floor(acc / STEP_MS);
    /* 补步上限 3→2（2026-12-07 性能优化）：慢帧时补步越多本帧越重、
       下一帧欠账越多，是越卡越补的死亡螺旋；砍到 2 步只影响慢帧的
       追赶速度，正常 60fps（k≤1）无感。欠账超限照旧清零不积压。 */
    if (k > 2) { k = 2; acc = 0; } else acc -= k * STEP_MS;
    if (k > 0) runSteps(k);
    draw();
    const calm = !ptrOn && BG && !bgAwake && fgCalm;
    idleFrames = calm ? idleFrames + 1 : 0;
    fgIdleFrames = fgCalm && !ptrOn ? fgIdleFrames + 1 : 0;
    if (idleFrames >= IDLE_STEPS && fgIdleFrames >= IDLE_STEPS) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function wake() {
    if (portrait) portrait.move(ptrT.x, ptrT.y, ptrOn); // 指针状态同步给人像层（它有自己的帧循环）
    if (running || !built || reducedQuery.matches || !heroVisible) return;
    running = true; lastTs = 0; acc = 0; idleFrames = 0; fgIdleFrames = 0;
    requestAnimationFrame(frame);
  }

  /* ---------------- 交互（坐标换算到画布内） ---------------- */
  addEventListener('pointermove', e => {
    if (!built) return;
    if (!rect) rect = canvas.getBoundingClientRect();
    const p = toLocal(e.clientX, e.clientY);
    if (!p) { if (ptrOn) { ptrOn = false; wake(); } return; }
    if (!ptrOn) { ptrOn = true; ptrF.x = ptrT.x = p.x; ptrF.y = ptrT.y = p.y; }
    else { ptrT.x = p.x; ptrT.y = p.y; }
    wake();
  }, { passive: true });
  addEventListener('pointerdown', e => {
    if (!built) return;
    if (!rect) rect = canvas.getBoundingClientRect();
    const p = toLocal(e.clientX, e.clientY);
    if (!p) return;
    ptrOn = true;
    ptrF.x = ptrT.x = p.x; ptrF.y = ptrT.y = p.y;
    /* 跃迁门内的 pointerdown 不是对画布的点击：按「按住跃迁」那一下，
       事件目标在 #warpLoader 内、坐标却仍落在画布矩形里，若不拦，冲击波
       事小、词被悄悄从 AVEN 换成溺心海事大（真机实证）。只跳过下面的
       shock/switchWord 触发段，坐标判断与指针追踪保持原样。 */
    const inWarp = !!(e.target && typeof e.target.closest === 'function' && e.target.closest('#warpLoader'));
    if (!inWarp) {
      if (!portrait && BG) { bgAwake = true; shockLayer(BG, p.x, p.y); }
      /* 字形层点击换词（#1-095 原效）：迸散后聚成新词（AVEN ⇄ 溺心海） */
      if (portrait) portrait.next();
      else if (FG) switchWord(nowSec());
    }
    wake();
  });
  document.addEventListener('pointerleave', () => { ptrOn = false; wake(); });
  addEventListener('blur', () => { ptrOn = false; wake(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  addEventListener('scroll', wake, { passive: true });

  /* ---------------- 尺寸 / 启动 ---------------- */
  let resizeTimer = 0;
  function applySize() {
    DPR = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth || innerWidth;
    H = canvas.clientHeight || innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  }
  function migrateBG(NL, OL, sx, sy) {
    if (!OL) return;
    for (let j = 0; j < NL.n; j++) {
      const i = Math.min(OL.n - 1, Math.floor(j * OL.n / NL.n));
      NL.px[j] = NL.hx[j] + (OL.px[i] - OL.hx[i]) * sx;
      NL.py[j] = NL.hy[j] + (OL.py[i] - OL.hy[i]) * sy;
      NL.vx[j] = OL.vx[i] * sx;
      NL.vy[j] = OL.vy[i] * sy;
    }
  }
  function handleResize() {
    const nw = canvas.clientWidth || innerWidth, nh = canvas.clientHeight || innerHeight;
    if (built && Math.abs(nw - W) <= 4 && Math.abs(nh - H) <= 4) return;
    const oldW = W, oldH = H, oldBG = BG, oldFG = FG;
    applySize();
    if (!built) return;
    const now = nowSec();
    FG = buildGlyphTargets();
    if (oldFG) {
      /* 旧段位移/速度按新旧字格比迁移到新段，保持运动连续 */
      const ratio = FG.s / oldFG.s;
      for (let i = 0; i < FG.n; i++) {
        const [dx, vx] = pwSpr(oldFG.dx[i], oldFG.vx[i], Math.max(0, now - oldFG.t0));
        const [dy, vy] = pwSpr(oldFG.dy[i], oldFG.vy[i], Math.max(0, now - oldFG.t0));
        FG.dx[i] = dx * ratio; FG.dy[i] = dy * ratio;
        FG.vx[i] = vx * ratio; FG.vy[i] = vy * ratio;
      }
      FG.t0 = now;
    } else scatterIntro(FG);
    BG = buildBackgroundLayer();
    migrateBG(BG, oldBG, oldW ? W / oldW : 1, oldH ? H / oldH : 1);
    bgAwake = true; idleFrames = 0; fgIdleFrames = 0;
    draw();
    wake();
  }
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(handleResize, 400); });

  /* 观察父元素 fallback 而非 canvas 本身：canvas 默认 display:none
     （hero.css .hero-particles，particles-on 后才 block），观察它
     首帧回调必为 isIntersecting=false，boot 后那次真回调在用户
     Chrome 里被吞过一次（2026-12-12 实证，见看门狗头注），
     heroVisible 就此永久为假、帧循环与 wake 一并死。fallback 常
     显、有盒子，语义即「首屏舞台在不在屏」，首帧回调即为真值；
     之后滚动进出照常纠正，frame/wake 的停帧节能口径不变。 */
  new IntersectionObserver(entries => {
    heroVisible = entries[0].isIntersecting;
    if (heroVisible) wake();
  }, { threshold: 0.02 }).observe(fallback);

  /* 首帧就绪信号（2026-12-06）：effects.js 的问候帘等此信号才退场，
     避免帘子按固定时间先退、粒子还没画出时露出静态首屏（原图＋
     静态站名）。成功在首帧 draw() 后发 ready；图片失败/采样失败
     发 unavailable，同样算 settled（帘子另有硬上限兜底，不会挂死）。 */
  function signalParticles(ready) {
    window.__heroParticlesSettled = true;
    dispatchEvent(new Event(ready ? 'hero-particles-ready' : 'hero-particles-unavailable'));
  }

  const bootImg = new Image();
  bootImg.onload = () => {
    if (built) return;
    try {
      buildStarryCache(bootImg);
    } catch (err) { signalParticles(false); return; } // 采样失败：保持静态图回退
    built = true;
    applySize();
    FG = buildGlyphTargets();
    scatterIntro(FG);
    BG = buildBackgroundLayer();
    fallback.classList.add('particles-on');
    heroVisible = true; // boot 时首屏就在跃迁门正下方：显式置真，不等 IO 回调（首帧假回调曾一票否决帧循环，见 IO 处注）；IO 之后按滚动纠正
    bgAwake = true;
    draw();
    signalParticles(true);
    wdStart(); // 自检在就绪信号之后启动，不阻塞、不改信号时序
    running = true; lastTs = 0;
    requestAnimationFrame(frame);
  };
  bootImg.onerror = () => signalParticles(false);
  bootImg.src = starryUrl;
  applySize();
}
