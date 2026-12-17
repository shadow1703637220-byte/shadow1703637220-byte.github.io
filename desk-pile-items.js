/* 创作桌面·物件线稿（2026-12-17 自绘，参考公开站 krishnagupta.web.app 的物件清单与尺寸，
   图形为独立绘制，未使用对方任何 SVG 资源）。
   每件：id、材质（决定碰撞音色）、尺寸、刚体形状与碰撞盒（svg 坐标系）。
   颜色一律走 CSS 变量 --pile-ink / --pile-fill，跟随桌面明暗；拍立得成像时再替换成字面色。 */
const S = 'style="fill:none;stroke:var(--pile-ink);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round"';
const F = 'style="fill:var(--pile-fill)"';
const I = 'style="fill:var(--pile-ink);stroke:none"';
const O = 'style="opacity:.55"';
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${S}>${body}</svg>`;

export const PILE_ITEMS = [
  {
    id: 'book', mat: 'paper', w: 100, h: 72, shape: 'rect', chamfer: 3, box: { x: 0, y: 0, w: 100, h: 72 },
    svg: svg(100, 72, `
      <rect x="4" y="7" width="92" height="58" rx="4" ${F}/>
      <path d="M16 7v58"/>
      <path d="M19.5 7v58" ${O}/>
      <rect x="34" y="19" width="44" height="17" rx="2"/>
      <path d="M42 25h28M47 31h18" ${O}/>
      <path d="M4 58h92" ${O}/>
      <path d="M85 7v15l-4-3.5-4 3.5V7"/>`),
  },
  {
    id: 'cassette', mat: 'plastic', w: 112, h: 70, shape: 'rect', chamfer: 3, box: { x: 0, y: 0, w: 112, h: 70 },
    svg: svg(112, 70, `
      <rect x="3" y="3" width="106" height="64" rx="5" ${F}/>
      <rect x="11" y="9" width="90" height="31" rx="3"/>
      <rect x="33" y="15" width="46" height="19" rx="9.5"/>
      <g class="pile-reel"><circle cx="43" cy="24.5" r="6"/><circle cx="43" cy="24.5" r="2" ${I}/></g>
      <g class="pile-reel"><circle cx="69" cy="24.5" r="6"/><circle cx="69" cy="24.5" r="2" ${I}/></g>
      <path d="M18 45h76" ${O}/>
      <path d="M27 67l6-15h46l6 15"/>
      <circle cx="40" cy="57" r="2"/><circle cx="49" cy="57" r="2"/><circle cx="58" cy="57" r="2"/><circle cx="67" cy="57" r="2"/><circle cx="76" cy="57" r="2"/>
      <circle cx="8" cy="8" r="1.4"/><circle cx="104" cy="8" r="1.4"/><circle cx="8" cy="62" r="1.4"/><circle cx="104" cy="62" r="1.4"/>`),
  },
  {
    id: 'camera', mat: 'wood', w: 108, h: 80, shape: 'rect', chamfer: 5, box: { x: 0, y: 0, w: 108, h: 80 },
    svg: svg(108, 80, `
      <rect x="4" y="20" width="100" height="54" rx="7" ${F}/>
      <path d="M36 20l5-11h26l5 11"/>
      <circle cx="56" cy="47" r="19"/>
      <circle cx="56" cy="47" r="13"/>
      <circle cx="56" cy="47" r="5.5" ${I}/>
      <path d="M46 38a13 13 0 0 1 8-4" ${O}/>
      <rect x="13" y="13" width="13" height="7" rx="2"/>
      <rect x="80" y="26" width="16" height="9" rx="2"/>
      <path d="M15 34v30" ${O}/>
      <circle cx="91" cy="62" r="2.2"/>`),
  },
  {
    id: 'nokia', mat: 'plastic', w: 46, h: 100, shape: 'rect', chamfer: 6, box: { x: 0, y: 0, w: 46, h: 100 },
    svg: svg(46, 100, `
      <path d="M23 5V2"/>
      <rect x="4" y="5" width="38" height="91" rx="9" ${F}/>
      <rect x="10" y="13" width="26" height="27" rx="3"/>
      <path d="M14 20h18M14 25h12M14 31h18" ${O}/>
      <rect x="15" y="44" width="16" height="7" rx="3.5"/>
      <rect x="9" y="55" width="8.5" height="6.5" rx="2"/><rect x="18.7" y="55" width="8.5" height="6.5" rx="2"/><rect x="28.5" y="55" width="8.5" height="6.5" rx="2"/>
      <rect x="9" y="64" width="8.5" height="6.5" rx="2"/><rect x="18.7" y="64" width="8.5" height="6.5" rx="2"/><rect x="28.5" y="64" width="8.5" height="6.5" rx="2"/>
      <rect x="9" y="73" width="8.5" height="6.5" rx="2"/><rect x="18.7" y="73" width="8.5" height="6.5" rx="2"/><rect x="28.5" y="73" width="8.5" height="6.5" rx="2"/>
      <rect x="9" y="82" width="8.5" height="6.5" rx="2"/><rect x="18.7" y="82" width="8.5" height="6.5" rx="2"/><rect x="28.5" y="82" width="8.5" height="6.5" rx="2"/>`),
  },
  {
    id: 'watch', mat: 'metal', w: 68, h: 78, shape: 'circle', radius: 30, box: { x: 4, y: 12, w: 60, h: 60 },
    svg: svg(68, 78, `
      <circle cx="34" cy="4" r="3.5"/>
      <rect x="30" y="6" width="8" height="8" rx="2" ${F}/>
      <circle cx="34" cy="42" r="30" ${F}/>
      <circle cx="34" cy="42" r="24"/>
      <path d="M34 20v3M34 61v3M10 42h3M55 42h3" ${O}/>
      <path d="M34 42V27M34 42l11 5"/>
      <circle cx="34" cy="42" r="1.8" ${I}/>`),
  },
  {
    id: 'duck', mat: 'rubber', w: 72, h: 62, shape: 'rect', chamfer: 22, box: { x: 0, y: 0, w: 72, h: 62 },
    svg: svg(72, 62, `
      <path d="M12 37l-7-5 8 9"/>
      <ellipse cx="33" cy="42" rx="23" ry="15" ${F}/>
      <circle cx="52" cy="24" r="12" ${F}/>
      <path d="M62 21l9 4-9 4z" ${F}/>
      <circle cx="55" cy="21" r="1.7" ${I}/>
      <path d="M24 41c6-6 16-5 20 3"/>`),
  },
  {
    id: 'chai', mat: 'glass', w: 46, h: 60, shape: 'rect', chamfer: 22, box: { x: 0, y: 0, w: 46, h: 60 },
    svg: svg(46, 60, `
      <path d="M17 11c-2-3 2-5 0-8M29 11c-2-3 2-5 0-8" ${O}/>
      <path d="M7 14h32l-4 42H11z" ${F}/>
      <path d="M8.6 25h28.8" ${O}/>
      <path d="M11.4 50h23.2" ${O}/>`),
  },
  {
    id: 'hourglass', mat: 'wood', w: 56, h: 88, shape: 'rect', chamfer: 6, box: { x: 0, y: 0, w: 56, h: 88 },
    svg: svg(56, 88, `
      <rect x="6" y="4" width="44" height="7" rx="2" ${F}/>
      <rect x="6" y="77" width="44" height="7" rx="2" ${F}/>
      <path d="M12 11c0 22 14 27 14 33s-14 11-14 33M44 11c0 22-14 27-14 33s14 11 14 33"/>
      <path d="M17 26h22" ${O}/>
      <path d="M28 44v26" ${O}/>
      <path d="M18 77c2-9 18-9 20 0z" ${I} opacity=".3"/>`),
  },
  {
    id: 'feather', mat: 'soft', w: 62, h: 150, shape: 'rect', chamfer: 4, box: { x: 0, y: 0, w: 62, h: 150 },
    svg: svg(62, 150, `
      <path d="M31 8C15 20 11 48 16 78c3 20 11 32 15 38 4-6 12-18 15-38 5-30 1-58-15-70z" ${F}/>
      <path d="M31 148C29 110 31 62 31 8"/>
      <path d="M31 28L18 35M31 48L15 56M31 68L16 77M31 88L20 97M31 28l13 7M31 48l16 8M31 68l15 9M31 88l11 9" ${O}/>`),
  },
  {
    id: 'flute', mat: 'wood', w: 212, h: 16, shape: 'rect', chamfer: 8, box: { x: 0, y: 0, w: 212, h: 16 },
    svg: svg(212, 16, `
      <rect x="2" y="4" width="208" height="8" rx="4" ${F}/>
      <circle cx="17" cy="8" r="2.2"/>
      <circle cx="98" cy="8" r="2.3"/><circle cx="114" cy="8" r="2.3"/><circle cx="130" cy="8" r="2.3"/>
      <circle cx="146" cy="8" r="2.3"/><circle cx="162" cy="8" r="2.3"/><circle cx="178" cy="8" r="2.3"/>
      <path d="M44 4v8M48 4v8M60 4v8M188 4v8M192 4v8" ${O}/>`),
  },
  {
    id: 'nautilus', mat: 'glass', w: 63, h: 49, shape: 'rect', chamfer: 6, box: { x: 0, y: 0, w: 63, h: 49 },
    svg: svg(63, 49, `
      <path d="M30 46C12 46 3 34 6 21 9 9 22 3 34 5c14 2 23 14 21 26-2 10-12 15-19 11-6-3-7-11-2-15 4-3 10-1 10 4" ${F}/>
      <path d="M34 5c-3 8-2 16 2 22M12 12c6 5 12 8 18 9M6 26c7 1 13 0 18-3M15 42c4-5 7-9 8-14" ${O}/>`),
  },
  {
    id: 'magnifier', mat: 'glass', w: 116, h: 54, shape: 'rect', chamfer: 16, box: { x: 0, y: 0, w: 116, h: 54 },
    svg: svg(116, 54, `
      <rect x="45" y="31" width="66" height="10" rx="5" transform="rotate(9 45 36)" ${F}/>
      <path d="M41 30l6 3-2 5-6-3z" ${F}/>
      <circle cx="26" cy="27" r="22" ${F}/>
      <circle cx="26" cy="27" r="16.5"/>
      <path d="M16 20a13 13 0 0 1 9-5" ${O}/>`),
  },
  {
    id: 'tripod', mat: 'metal', w: 70, h: 150, shape: 'trapezoid', box: { x: 4, y: 18, w: 62, h: 130 },
    svg: svg(70, 150, `
      <path d="M35 42L8 146M35 42v104M35 42l27 104"/>
      <path d="M20 96h30" ${O}/>
      <rect x="26" y="3" width="18" height="10" rx="2" ${F}/>
      <rect x="19" y="13" width="32" height="5" rx="2" ${F}/>
      <path d="M35 18v24"/>
      <circle cx="8" cy="146" r="2.6" ${F}/><circle cx="35" cy="146" r="2.6" ${F}/><circle cx="62" cy="146" r="2.6" ${F}/>`),
  },
];

/* 拍立得（拍照后生成的动态物件）：尺寸固定，照片区与说明文字由 desk-pile.js 填充 */
export const POLAROID = { id: 'polaroid', mat: 'paper', w: 96, h: 112, shape: 'rect', chamfer: 3, box: { x: 0, y: 0, w: 96, h: 112 }, pad: 8, photoW: 80, photoH: 66 };
