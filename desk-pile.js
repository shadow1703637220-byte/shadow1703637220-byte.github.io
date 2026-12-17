/* 创作桌面·物件堆（2026-12-17）。
   左侧空位放一组可拖、可抛、可堆叠的线稿物件：
   - 物理用 Matter.js，按「滚到附近才加载」的普通脚本引入（不 import，避免翻转样式分块顺序）；
     加载失败或窄屏时整块不显示，桌面其余部分不受影响。
   - 碰撞音复用 sound.js 现有音色（按材质选），不加任何开关、不加音频文件。
   - 物件本身没有后台可编辑文本；拍立得说明文字按实测宽度缩字号，不写死字数。
   - 相机放上三脚架会拍照并印出一张拍立得；卡带点一下放一段合成磁带循环；放大镜点一下变成镜头。
   本模块由 src.js 的 runInit 包装，单个动效抛错只死自己。 */
import { playSound } from './sound.js';
import { PILE_ITEMS, POLAROID } from './desk-pile-items.js';

const STEP = 1000 / 60;
const MAX_THROW = 42;        /* 松手速度上限，防止甩出可视区 */
const SNAP_DISTANCE = 150;   /* 相机离三脚架云台多近算吸附（参考站口径） */
const MAX_POLAROIDS = 6;
const LENS_RADIUS = 22;
const LENS_ZOOM = 2.2;
const PAD = 22;              /* 左右留边：线稿会比刚体包围盒略大一点，贴边会被裁 */
const FLOOR_GAP = 12;        /* 桌面线离容器底边的高度 */
const MAT_SOUND = { paper: 'paper', wood: 'wood', plastic: 'tick', metal: 'key', glass: 'droplet', rubber: 'drop', soft: 'press' };

let matterPromise = null;
function loadMatter() {
  if (window.Matter) return Promise.resolve(window.Matter);
  if (!matterPromise) {
    matterPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/vendor/matter.min.js';
      script.onload = () => (window.Matter ? resolve(window.Matter) : reject(new Error('Matter 未就绪')));
      script.onerror = () => reject(new Error('Matter 加载失败'));
      document.head.append(script);
    });
  }
  return matterPromise;
}

export function initDeskPile() {
  const host = document.querySelector('[data-pile]');
  if (!host) return;
  const mobile = matchMedia('(max-width: 700px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const layer = document.createElement('div');
  layer.className = 'pile-items';
  const lensLayer = document.createElement('div');
  lensLayer.className = 'pile-lens';
  lensLayer.hidden = true;
  host.append(layer, lensLayer);

  let M = null, engine = null, world = null;
  let items = [], polaroids = [];
  let W = 0, H = 0, lastW = 0;
  let drag = null, loop = 0, lastTs = 0, acc = 0;
  let ready = false, visible = false, tidyToken = 0;
  let lens = null, tape = null, walls = [];
  let floor = 0;
  /* 三脚架状态：碰过（touched）、松手后自己扶正中（righting）、已站直（standing） */
  const stand = { touched: false, righting: false, standing: false };

  const hostRect = () => host.getBoundingClientRect();
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const norm = angle => { let a = angle % (2 * Math.PI); if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return a; };
  const toWorld = event => { const r = hostRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; };
  const idle = () => !drag && !stand.righting && !items.some(it => it.inWorld && !it.body.isStatic && !it.body.isSleeping);

  /* ---------- 刚体 ---------- */
  function makeBody(it, x, y) {
    const def = it.def;
    const options = { restitution: .15, friction: .5, frictionStatic: .8, frictionAir: .035, density: 9e-4, sleepThreshold: 45 };
    /* 三脚架只和桌面、侧墙碰撞（参考站做法）：随时能从堆里拎出来扶正，不会被别的物件压住 */
    const filter = def.id === 'tripod' ? { category: 16, mask: 1 } : { category: 2 };
    let body;
    if (def.shape === 'circle') body = M.Bodies.circle(x, y, def.radius, options);
    else if (def.shape === 'trapezoid') {
      const b = def.box, top = 22, bottom = b.w;
      body = M.Bodies.fromVertices(x, y, [[
        { x: -bottom / 2, y: b.h / 2 }, { x: bottom / 2, y: b.h / 2 },
        { x: top / 2, y: -b.h / 2 }, { x: -top / 2, y: -b.h / 2 },
      ]], options);
    } else body = M.Bodies.rectangle(x, y, def.box.w, def.box.h, { ...options, chamfer: { radius: def.chamfer } });
    body.collisionFilter = { ...body.collisionFilter, ...filter };
    return body;
  }
  function attach(it, body) {
    it.body = body;
    /* 元素左上角相对刚体中心的偏移：按实际包围盒算，圆形与梯形也准 */
    it.ox = body.bounds.min.x - body.position.x - it.def.box.x;
    it.oy = body.bounds.min.y - body.position.y - it.def.box.y;
    it.el.style.transformOrigin = `${-it.ox}px ${-it.oy}px`;
    body.plugin = { item: it };
  }
  function place(it, x, y, angle = 0, vx = 0, vy = 0, spin = 0) {
    if (!it.body) attach(it, makeBody(it, x, y));
    else M.Body.setPosition(it.body, { x, y });
    M.Body.setStatic(it.body, false);
    M.Body.setAngle(it.body, angle);
    M.Body.setVelocity(it.body, { x: vx, y: vy });
    M.Body.setAngularVelocity(it.body, spin);
    if (!it.inWorld) { M.Composite.add(world, it.body); it.inWorld = true; }
    M.Sleeping.set(it.body, false);
    it.lastT = null;
  }
  function svgToWorld(it, sx, sy) {
    const b = it.body, lx = sx + it.ox, ly = sy + it.oy;
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    return { x: b.position.x + lx * c - ly * s, y: b.position.y + lx * s + ly * c };
  }

  /* ---------- 搭建 ---------- */
  function clear() {
    for (const it of items) it.el.remove();
    items = []; polaroids = [];
    lensLayer.replaceChildren(); lensLayer.hidden = true; lens = null;
    stopTape();
    if (engine) { M.World.clear(world, false); M.Engine.clear(engine); }
    engine = null; world = null; walls = [];
  }
  function build() {
    clear();
    W = host.clientWidth; H = host.clientHeight;
    if (W < 80 || H < 80) return false;
    lastW = W;
    floor = H - FLOOR_GAP;
    engine = M.Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 6 });
    world = engine.world;
    engine.gravity.y = 1;
    const t = 60;
    walls = [
      M.Bodies.rectangle(W / 2, floor + t / 2, W + 2 * t, t, { isStatic: true, friction: .9, restitution: .1 }),
      M.Bodies.rectangle(PAD - t / 2, H / 2 - 1500, t, H + 3000, { isStatic: true }),
      M.Bodies.rectangle(W - PAD + t / 2, H / 2 - 1500, t, H + 3000, { isStatic: true }),
    ];
    M.Composite.add(world, walls);
    M.Events.on(engine, 'collisionStart', onCollision);
    stand.touched = stand.righting = stand.standing = false;

    for (const def of PILE_ITEMS) {
      const el = document.createElement('div');
      el.className = 'pile-item';
      el.dataset.pileItem = def.id;
      el.style.width = `${def.w}px`;
      el.style.height = `${def.h}px`;
      el.innerHTML = def.svg;
      layer.append(el);
      items.push({ def, el, w: def.w, h: def.h, inWorld: false, mounted: false, lastT: null });
    }
    if (reduced.matches) neat(); else scatter();
    return true;
  }
  /* 随机散落：从上方落下，角度随机（三脚架横着落下，等人来扶） */
  function scatter() {
    items.forEach((it, index) => {
      const x = clamp(PAD + it.w / 2 + Math.random() * Math.max(1, W - 2 * PAD - it.w), PAD + it.w / 2, W - PAD - it.w / 2);
      const y = -it.h * .6 - 16 - index * 18;
      const angle = it.def.id === 'tripod' ? (Math.random() < .5 ? -1 : 1) * (1.2 + Math.random() * .3) : (Math.random() - .5) * 1.4;
      place(it, x, y, angle, 0, 0, (Math.random() - .5) * .1);
    });
  }
  /* 整齐排开：三脚架和相机排在最前（方便直接把相机放上去），其余按面积从大到小；
     自下而上码成几行，行内留缝、整行居中；摆好即休眠（拖拽时照常受力） */
  function neat() {
    const rank = id => (id === 'tripod' ? 0 : id === 'camera' ? 1 : 2);
    const order = items.slice().sort((a, b) => rank(a.def.id) - rank(b.def.id) || b.w * b.h - a.w * a.h);
    const gap = 6, rows = [], room = W - 2 * PAD - 6;
    let row = [], used = 0;
    for (const it of order) {
      const need = it.w + (row.length ? gap : 0);
      if (row.length && used + need > room) { rows.push(row); row = []; used = 0; }
      row.push(it); used += need;
    }
    if (row.length) rows.push(row);
    let bottom = floor - 2;
    for (const r of rows) {
      const rowH = Math.max(...r.map(it => it.h));
      const total = r.reduce((sum, it) => sum + it.w, 0) + gap * (r.length - 1);
      let x = Math.max(PAD, (W - total) / 2);
      for (const it of r) {
        if (!it.body) attach(it, makeBody(it, W / 2, H / 2));
        place(it, x - it.ox, bottom - it.h - it.oy, 0, 0, 0, 0);
        M.Sleeping.set(it.body, true);
        x += it.w + gap;
      }
      bottom -= rowH + gap;
    }
    /* 整理后三脚架是站直的，可以直接把相机放上去 */
    stand.righting = false; stand.touched = true; stand.standing = true;
  }

  /* ---------- 循环 ---------- */
  function start() {
    if (!ready || loop) return;
    lastTs = 0; acc = 0;
    loop = requestAnimationFrame(frame);
  }
  function stop() { if (loop) { cancelAnimationFrame(loop); loop = 0; } }
  function frame(ts) {
    loop = requestAnimationFrame(frame);
    const dt = lastTs ? Math.min(50, ts - lastTs) : STEP;
    lastTs = ts; acc += dt;
    let stepped = false;
    while (acc >= STEP) { M.Engine.update(engine, STEP); acc -= STEP; stepped = true; }
    if (stepped) { rescue(); updateTripod(); glueCamera(); render(); }
    if (idle()) stop();
  }
  /* 兜底：万一被甩出桌面范围，放回上方重新落下，不让物件消失 */
  function rescue() {
    for (const it of items) {
      if (!it.inWorld || it.body.isStatic) continue;
      const b = it.body, reach = Math.max(it.w, it.h) / 2;
      if (b.position.x > PAD - reach && b.position.x < W - PAD + reach && b.position.y < floor + 80) continue;
      M.Body.setPosition(b, { x: clamp(b.position.x, PAD + it.w / 2, W - PAD - it.w / 2), y: -it.h });
      M.Body.setVelocity(b, { x: 0, y: 0 });
      M.Sleeping.set(b, false);
    }
  }
  /* 三脚架：松手时接近直立就自己站直；站直后被碰倒则失效 */
  function updateTripod() {
    const t = items.find(it => it.def.id === 'tripod');
    if (!t || !t.inWorld || drag?.it === t) return;
    const b = t.body, a = norm(b.angle), onFloor = b.bounds.max.y > floor - 8;
    if (stand.righting) {
      if (Math.abs(a) > .9) { stand.righting = false; return; }
      if (!onFloor) return;
      /* 直接把角度往 0 推（每帧最多 0.06 rad），同时把最低点压回桌面线：不会被重力矩顶回去 */
      M.Sleeping.set(b, false);
      const next = a - Math.sign(a) * Math.min(Math.abs(a), .06);
      M.Body.setAngle(b, next);
      M.Body.setAngularVelocity(b, 0);
      M.Body.setPosition(b, { x: b.position.x, y: b.position.y + (floor - b.bounds.max.y) });
      if (Math.abs(next) < .03) standUp(t);
    } else if (stand.standing) {
      if (Math.abs(a) > .35) { stand.standing = false; unmountCamera(); }
    } else if (stand.touched && onFloor && Math.abs(a) < .06 && b.speed < .3) {
      standUp(t);
    }
  }
  function standUp(t) {
    const b = t.body;
    M.Body.setAngle(b, 0);
    M.Body.setAngularVelocity(b, 0);
    M.Body.setPosition(b, { x: b.position.x, y: b.position.y + (floor - b.bounds.max.y) });
    stand.righting = false; stand.standing = true;
    playSound('tap', hostRect().left + b.position.x, { volume: .8 });
  }
  /* 相机装上后跟着三脚架走 */
  function headPoint(t) { return svgToWorld(t, 35, 14); }
  function glueCamera() {
    const cam = items.find(it => it.def.id === 'camera');
    const t = items.find(it => it.def.id === 'tripod');
    if (!cam?.mounted || !t?.inWorld) return;
    const head = headPoint(t), up = { x: Math.sin(t.body.angle), y: -Math.cos(t.body.angle) };
    M.Body.setPosition(cam.body, { x: head.x + up.x * 40, y: head.y + up.y * 40 });
    M.Body.setAngle(cam.body, t.body.angle);
    cam.lastT = null;
  }
  function unmountCamera() {
    const cam = items.find(it => it.def.id === 'camera');
    if (!cam?.mounted) return;
    cam.mounted = false;
    cam.el.classList.remove('mounted');
    M.Body.setStatic(cam.body, false);
    M.Sleeping.set(cam.body, false);
    cam.lastT = null;
    start();
  }
  function render() {
    for (const it of items) {
      if (!it.inWorld || it === lens?.it) continue;
      const b = it.body;
      const t = `translate(${(b.position.x + it.ox).toFixed(2)}px,${(b.position.y + it.oy).toFixed(2)}px) rotate(${b.angle.toFixed(4)}rad)`;
      if (t !== it.lastT) { it.el.style.transform = t; it.lastT = t; }
    }
    if (lens) renderLens();
  }

  /* ---------- 碰撞音 ---------- */
  function onCollision(event) {
    for (const pair of event.pairs) {
      const a = pair.bodyA.plugin?.item, b = pair.bodyB.plugin?.item;
      const mat = a?.def.mat || b?.def.mat;
      if (!mat) continue;
      const rel = Math.hypot(pair.bodyA.velocity.x - pair.bodyB.velocity.x, pair.bodyA.velocity.y - pair.bodyB.velocity.y);
      if (rel < 1.2) continue;
      const x = (pair.bodyA.position.x + pair.bodyB.position.x) / 2;
      playSound(MAT_SOUND[mat] || 'tick', hostRect().left + x, { volume: clamp(.25 + rel / 14, .25, 1), variation: true });
    }
  }

  /* ---------- 拖拽与抛掷 ---------- */
  layer.addEventListener('pointerdown', event => {
    const el = event.target.closest('.pile-item');
    if (!el || !ready || drag) return;
    if (event.button != null && event.button !== 0) return;
    const it = items.find(item => item.el === el);
    if (!it || !it.inWorld) return;
    event.preventDefault();
    el.setPointerCapture(event.pointerId);
    if (lens) dropLens();
    const p = toWorld(event), b = it.body;
    M.Sleeping.set(b, false);
    if (it.mounted) { it.mounted = false; M.Body.setStatic(b, false); it.el.classList.remove('mounted'); }
    if (it.def.id === 'tripod') { stand.touched = true; stand.righting = false; }
    const dx = p.x - b.position.x, dy = p.y - b.position.y;
    /* pointB 用「抓取点相对刚体中心的世界偏移」：Matter 会按角度变化增量旋转它，不能先转进本地系 */
    const constraint = M.Constraint.create({
      pointA: p, bodyB: b,
      pointB: { x: dx, y: dy },
      stiffness: .16, damping: .08, length: 0,
    });
    M.Composite.add(world, constraint);
    drag = { id: event.pointerId, it, constraint, startX: event.clientX, startY: event.clientY, moved: 0 };
    el.classList.add('held');
    start();
  });
  layer.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const p = toWorld(event);
    drag.constraint.pointA = { x: clamp(p.x, PAD, W - PAD), y: clamp(p.y, -60, floor) };
    drag.moved = Math.max(drag.moved, Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY));
    if (drag.it.def.id === 'camera') markSnap(drag.it, true);
    start();
  });
  const release = event => {
    if (!drag || (event.pointerId != null && event.pointerId !== drag.id)) return;
    const { it, constraint, moved } = drag;
    M.Composite.remove(world, constraint);
    it.el.classList.remove('held', 'snap');
    drag = null;
    const b = it.body;
    const speed = Math.hypot(b.velocity.x, b.velocity.y);
    if (speed > MAX_THROW) M.Body.setVelocity(b, { x: b.velocity.x * MAX_THROW / speed, y: b.velocity.y * MAX_THROW / speed });
    if (moved < 7) clickItem(it, event);
    else if (speed > 7) playSound('flip', event.clientX, { volume: clamp(.3 + speed / 60, .3, 1), variation: true });
    if (it.def.id === 'camera') settleCamera(it);
    if (it.def.id === 'tripod') {
      /* 松手时又慢又接近直立 → 自己站直；否则相机从上面掉下来 */
      stand.standing = false;
      stand.righting = speed < 4 && Math.abs(norm(b.angle)) < .6;
      if (!stand.righting) unmountCamera();
    }
    start();
  };
  layer.addEventListener('pointerup', release);
  layer.addEventListener('pointercancel', release);
  layer.addEventListener('lostpointercapture', release);

  /* ---------- 点击玩法 ---------- */
  function clickItem(it, event) {
    const id = it.def.id;
    if (id === 'magnifier') toggleLens(it, event);
    else if (id === 'cassette') toggleTape(it, event);
    else if (id === 'polaroid') openPolaroid(it);
    else if (id === 'camera' && it.mounted) shoot(it);
  }

  /* 相机 + 三脚架 → 拍立得 */
  function canMount(cam) {
    const t = items.find(it => it.def.id === 'tripod');
    if (!t || !t.inWorld || !stand.standing || cam.mounted || !cam.inWorld) return false;
    const head = headPoint(t);
    return Math.hypot(cam.body.position.x - head.x, cam.body.position.y - head.y) < SNAP_DISTANCE && cam.body.position.y < head.y + 25;
  }
  function markSnap(cam, dragging) {
    const near = canMount(cam);
    cam.el.classList.toggle('snap', near && dragging);
    return near;
  }
  function settleCamera(cam) {
    if (!canMount(cam)) return;
    M.Body.setStatic(cam.body, true);
    cam.mounted = true;
    cam.el.classList.add('mounted');
    cam.el.classList.remove('snap');
    glueCamera();
    playSound('tick', hostRect().left + cam.body.position.x);
    setTimeout(() => shoot(cam), 420);
  }
  async function shoot(cam) {
    if (!cam.mounted || !ready) return;
    cam.el.classList.add('flash');
    setTimeout(() => cam.el.classList.remove('flash'), 280);
    playSound('shutter', hostRect().left + cam.body.position.x);
    let photo = null;
    try { photo = await capture(); } catch { photo = null; }
    if (photo) spawnPolaroid(photo, cam);
  }
  async function capture() {
    const width = Math.round(Math.min(W * .8, 420));
    const height = Math.round(width * .82);
    const x0 = Math.round((W - width) / 2), y0 = floor - height;
    const style = getComputedStyle(host);
    const ink = style.getPropertyValue('--pile-ink').trim() || '#14233f';
    const fill = style.getPropertyValue('--pile-fill').trim() || '#fff';
    const bg = style.getPropertyValue('--pile-photo').trim() || '#eef3fa';
    const parts = items.filter(it => it.inWorld).map(it => {
      const b = it.body;
      const tx = (b.position.x + it.ox - x0).toFixed(2), ty = (b.position.y + it.oy - y0).toFixed(2);
      const deg = (b.angle * 180 / Math.PI).toFixed(2);
      const inner = it.def.svg
        ? it.def.svg.replace(/var\(--pile-ink\)/g, ink).replace(/var\(--pile-fill\)/g, fill)
        : `<rect width="${POLAROID.w}" height="${POLAROID.h}" fill="#fff" stroke="${ink}"/><image x="${POLAROID.pad}" y="${POLAROID.pad}" width="${POLAROID.photoW}" height="${POLAROID.photoH}" href="${it.photo}"/>`;
      return `<g transform="translate(${tx} ${ty}) rotate(${deg} ${-it.ox} ${-it.oy})">${inner}</g>`;
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x0} ${y0} ${width} ${height}">`
      + `<rect x="${x0}" y="${y0}" width="${width}" height="${height}" fill="${bg}"/>`
      + `<path d="M${x0} ${floor - 1}h${width}" stroke="${ink}" stroke-opacity=".25" stroke-dasharray="2 4"/>`
      + `${parts.join('')}</svg>`;
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('成像失败'));
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
    const canvas = document.createElement('canvas');
    canvas.width = width * 2; canvas.height = height * 2;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  }
  function stamp() {
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  function fitCaption(cap) {
    let size = 11;
    cap.style.fontSize = `${size}px`;
    while (cap.scrollWidth > cap.clientWidth + .5 && size > 7) { size -= .5; cap.style.fontSize = `${size}px`; }
  }
  function spawnPolaroid(photo, cam) {
    const el = document.createElement('div');
    el.className = 'pile-item pile-polaroid developing';
    el.dataset.pileItem = 'polaroid';
    el.style.width = `${POLAROID.w}px`;
    el.style.height = `${POLAROID.h}px`;
    const frame = document.createElement('div');
    frame.className = 'pol-frame';
    const img = new Image();
    img.className = 'pol-photo'; img.alt = ''; img.draggable = false; img.src = photo;
    const cap = document.createElement('div');
    cap.className = 'pol-cap';
    cap.textContent = stamp();
    frame.append(img, cap);
    el.append(frame);
    layer.append(el);
    const it = { def: POLAROID, el, w: POLAROID.w, h: POLAROID.h, inWorld: false, mounted: false, lastT: null, photo };
    items.push(it); polaroids.push(it);
    place(it, cam.body.position.x, cam.body.position.y - 74, (Math.random() - .5) * .3, (Math.random() - .5) * 3, -3, (Math.random() - .5) * .06);
    fitCaption(cap);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('developed')));
    playSound('paper', hostRect().left + cam.body.position.x, { variation: true });
    while (polaroids.length > MAX_POLAROIDS) removePolaroid(polaroids[0]);
    start();
  }
  function removePolaroid(it) {
    if (it.body && it.inWorld) M.Composite.remove(world, it.body);
    it.inWorld = false;
    it.el.remove();
    items = items.filter(item => item !== it);
    polaroids = polaroids.filter(item => item !== it);
  }
  function openPolaroid(it) {
    const view = document.createElement('div');
    view.className = 'pol-view';
    view.setAttribute('role', 'dialog');
    view.setAttribute('aria-label', '拍立得照片');
    const img = new Image();
    img.className = 'pol-view-photo'; img.alt = ''; img.src = it.photo;
    const bar = document.createElement('div');
    bar.className = 'pol-view-bar';
    const save = document.createElement('button');
    save.type = 'button'; save.textContent = '保存';
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = '关闭';
    bar.append(save, close);
    view.append(img, bar);
    document.body.append(view);
    const onKey = event => { if (event.key === 'Escape') closeView(); };
    function closeView() { view.remove(); removeEventListener('keydown', onKey); }
    close.addEventListener('click', closeView);
    view.addEventListener('click', event => { if (event.target === view) closeView(); });
    save.addEventListener('click', () => {
      const link = document.createElement('a');
      link.href = it.photo; link.download = `aven-polaroid-${Date.now()}.png`; link.click();
    });
    addEventListener('keydown', onKey);
    close.focus();
  }

  /* 放大镜：点一下拿起来，镜头跟随指针放大这块桌面；再点一下或按 Esc 放下 */
  function toggleLens(it, event) {
    if (lens) { dropLens(); return; }
    lens = { it, clones: [], x: 0, y: 0 };
    it.el.classList.add('lens-on');
    M.Body.setVelocity(it.body, { x: 0, y: 0 });
    M.Body.setAngularVelocity(it.body, 0);
    M.Sleeping.set(it.body, true);
    for (const other of items) {
      if (other === it || !other.inWorld) continue;
      const clone = other.el.cloneNode(true);
      clone.classList.add('pile-clone');
      clone.style.transformOrigin = `${-other.ox}px ${-other.oy}px`;
      lensLayer.append(clone);
      lens.clones.push({ src: other, el: clone });
    }
    lensLayer.hidden = false;
    const p = toWorld(event);
    lens.x = clamp(p.x, LENS_RADIUS, W - LENS_RADIUS);
    lens.y = clamp(p.y, LENS_RADIUS, H - LENS_RADIUS);
    renderLens();
  }
  function renderLens() {
    if (!lens) return;
    const { x, y } = lens;
    lens.it.el.style.transform = `translate(${x - 26}px,${y - 27}px)`;
    lensLayer.style.clipPath = `circle(${LENS_RADIUS}px at ${x}px ${y}px)`;
    for (const { src, el } of lens.clones) {
      const b = src.body;
      if (!src.inWorld) { el.hidden = true; continue; }
      el.hidden = false;
      el.style.transform = `translate(${x + (b.position.x - x) * LENS_ZOOM + src.ox}px,${y + (b.position.y - y) * LENS_ZOOM + src.oy}px) rotate(${b.angle}rad) scale(${LENS_ZOOM})`;
    }
  }
  function dropLens() {
    if (!lens) return;
    const it = lens.it;
    lens = null;
    lensLayer.replaceChildren();
    lensLayer.hidden = true;
    it.el.classList.remove('lens-on');
    it.lastT = null;
    M.Sleeping.set(it.body, false);
    start();
  }
  host.addEventListener('pointermove', event => {
    if (!lens) return;
    const p = toWorld(event);
    lens.x = clamp(p.x, LENS_RADIUS, W - LENS_RADIUS);
    lens.y = clamp(p.y, LENS_RADIUS, H - LENS_RADIUS);
    renderLens();
  });
  host.addEventListener('pointerleave', () => { if (lens && !drag) dropLens(); });
  addEventListener('keydown', event => { if (event.key === 'Escape' && lens) dropLens(); });

  /* 卡带：点一下放一段合成的磁带循环（不引入音频文件），再点一下停 */
  function toggleTape(it, event) {
    if (tape) { stopTape(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const rate = 22050, seconds = 8;
    const buffer = ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    const chords = [[174.61, 220, 261.63, 329.63], [146.83, 220, 261.63, 349.23], [196, 246.94, 293.66, 349.23], [130.81, 196, 246.94, 329.63]];
    for (let i = 0; i < data.length; i++) {
      const t = i / rate, beat = t % 2, chord = chords[Math.floor(t / 2) % 4];
      const envelope = Math.min(1, beat / .12) * Math.min(1, (2 - beat) / .5);
      let sample = 0;
      for (const f of chord) sample += Math.sin(2 * Math.PI * f * t) * .2 + Math.sin(4 * Math.PI * f * t) * .05;
      data[i] = sample * envelope * .5 + (Math.random() - .5) * .012;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer; source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = .0001;
    /* 磁带抖晃：用一个慢振荡器轻微调制播放速度 */
    const wow = ctx.createOscillator();
    wow.frequency.value = .7;
    const wowGain = ctx.createGain();
    wowGain.gain.value = .012;
    wow.connect(wowGain).connect(source.playbackRate);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(); wow.start();
    gain.gain.setTargetAtTime(.32, ctx.currentTime, .35);
    tape = { ctx, source, wow, gain, it };
    it.el.classList.add('tape-on');
    playSound('tap', event.clientX);
  }
  function stopTape() {
    if (!tape) return;
    const { ctx, source, wow, gain, it } = tape;
    tape = null;
    it.el.classList.remove('tape-on');
    try {
      gain.gain.setTargetAtTime(.0001, ctx.currentTime, .06);
      source.stop(ctx.currentTime + .3); wow.stop(ctx.currentTime + .3);
      setTimeout(() => ctx.close(), 500);
    } catch { /* 已停止 */ }
  }
  addEventListener('pagehide', stopTape);

  /* ---------- 整理 ---------- */
  function tidy() {
    if (!ready || drag) return;
    const token = ++tidyToken;
    for (const it of items) it.el.classList.add('poof');
    playSound('page', hostRect().left + W / 2);
    setTimeout(() => {
      if (token !== tidyToken || !ready) return;
      for (const it of items) it.el.classList.remove('poof');
      neat();
      start();
    }, 260);
  }
  document.querySelector('.desk-reset')?.addEventListener('click', tidy);
  host.addEventListener('dblclick', event => { if (!event.target.closest('.pile-item')) tidy(); });

  /* ---------- 尺寸与可见性 ---------- */
  let resizeTimer = 0;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!ready || Math.abs(host.clientWidth - lastW) < 2) return;
      build(); start();
    }, 250);
  }).observe(host);

  function boot() {
    if (ready || mobile.matches) return;
    loadMatter().then(matter => {
      M = matter;
      ready = build();
      if (!ready) { host.classList.add('pile-off'); return; }
      host.classList.add('pile-ready');
      if (visible) start();
    }).catch(() => { host.classList.add('pile-off'); });
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) boot(); else stop();
  }, { rootMargin: '300px 0px' }).observe(host);
  mobile.addEventListener('change', () => {
    host.hidden = mobile.matches;
    if (mobile.matches) { stop(); clear(); ready = false; host.classList.remove('pile-ready'); }
    else boot();
  });
  reduced.addEventListener('change', () => { if (ready) { build(); start(); } });
  host.hidden = mobile.matches;
}
