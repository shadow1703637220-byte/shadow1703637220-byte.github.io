import dataUrl from './portrait.bin?url';

function textPoints(word, count) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 320;
  const g = c.getContext('2d');
  g.font = 'bold 256px Arial, PingFang SC, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(word,512,160,990);
  const a = g.getImageData(0,0,1024,320).data, ink = [];
  for(let i=3;i<a.length;i+=4) if(a[i]>128) ink.push(i>>2);
  if(!ink.length) throw Error('empty glyph');
  // Fit the real ink box to the unit square so every word fills the stage equally.
  let x0=1024, x1=0, y0=320, y1=0;
  for(const p of ink){const x=p%1024, y=p>>10; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;}
  const k=1/(x1-x0);
  const points = new Float32Array(count*3);
  for(let i=0;i<count;i++) {
    const p = ink[Math.floor(((i*7919)%count+Math.random())*ink.length/count)];
    points.set([(p%1024-(x0+x1)/2)*k,((y0+y1)/2-(p>>10))*k,.56+.44*Math.random()],i*3);
  }
  return points;
}

/* Widescreen stage: the bust fills the right half and bleeds off the bottom
   edge; the name (DOM text) owns the left. Text shapes take the full width. */
function pose(index, w, h) {
  if(index) return [Math.min(w*.88, h*1.8), 0, 0];
  const r = w/h;
  if(r < 1) return [h*.7, -.03*w, -.1*h];
  const s = r < 1.25 ? h*.98 : h*1.1;
  return [s, Math.max(w*.2, .359*s - .03*w), .43*h-.5*s];
}

export async function createPortrait(host, words, restore) {
  const file = await fetch(dataUrl);
  if(!file.ok) throw Error('point cloud unavailable');
  const data = new DataView(await file.arrayBuffer());
  if(data.byteLength!==24576*5) throw Error('invalid point cloud');
  const n = innerWidth<650 ? 14500 : 24576;
  const face = new Float32Array(n*3);
  for(let i=0;i<n;i++) face.set([(data.getUint16(i*5,true)-216)/602,(301-data.getUint16(i*5+2,true))/602,data.getUint8(i*5+4)/255],i*3);
  const shapes = [face,...words.map(w=>textPoints(w,n))];
  const layer = document.createElement('canvas');
  layer.className='hero-particles is-portrait'; layer.setAttribute('aria-hidden','true');
  // A separate glow sheet sits between the opaque base and the particles so it can
  // fade on its own while the shape morphs.
  const glow = document.createElement('div');
  glow.className='hero-portrait-glow'; glow.setAttribute('aria-hidden','true');
  const gl=layer.getContext('webgl',{antialias:false,depth:false});
  if(!gl) throw Error('no WebGL');
  const program=gl.createProgram();
  function compile(type,src) {
    const sh=gl.createShader(type); gl.shaderSource(sh,src); gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);
  }
  compile(gl.VERTEX_SHADER, `
    attribute vec3 a,b;
    attribute float seed;
    uniform vec2 size,mouse,par;
    uniform vec3 poseA,poseB;
    uniform float time,t,dpr;
    varying vec4 tint;
    void main(){
      float u=smoothstep(.14+.3*seed,.7+.3*seed,t);
      float wave=sin(3.14159*u), phase=seed*6.28318;
      vec3 k=mix(poseA,poseB,u);
      vec2 p=a.xy*k.x+k.yz;
      p=mix(p,b.xy*k.x+k.yz,u);
      float light=mix(a.z,b.z,u);
      float span=min(size.x,size.y);
      p+=span*wave*(.03+.16*seed)*vec2(cos(phase),sin(phase));
      p+=span*.0045*vec2(sin(time*.7+seed*41.+a.y*8.),cos(time*.6+seed*33.));
      p+=par*span*(seed-.5)*.05;
      vec2 d=p-mouse;
      float inf=1.-smoothstep(0.,span*.17,length(d));
      p+=(d+vec2(-d.y,d.x)*.5)*inf*(.6+.5*seed);
      gl_Position=vec4(2.*p/size,0.,1.);
      gl_PointSize=max(1.8,dpr*(1.5+seed*1.6+light*.9));
      vec3 color=mix(vec3(.40,.62,1.),vec3(1.,.84,.56),smoothstep(.1,.8,light));
      tint=vec4(color,(.32+1.4*light)*(.7+.5*seed)*(1.-.55*wave));
    }`);
  compile(gl.FRAGMENT_SHADER, `precision mediump float; varying vec4 tint;
    void main(){float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(tint.rgb,tint.a*exp(-d*d*5.5)*(1.-smoothstep(.8,1.,d)));}`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE);
  const loc = name=>gl.getUniformLocation(program,name);
  const size=loc('size'), mouse=loc('mouse'), par=loc('par'), poseA=loc('poseA'), poseB=loc('poseB'), time=loc('time'), t=loc('t'), dpr=loc('dpr');
  const buffers=shapes.map(points=>{const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);return buf;});
  function bind(name,index,dim){const at=gl.getAttribLocation(program,name);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[index]);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,dim,gl.FLOAT,false,0,0);}
  const seed=gl.getAttribLocation(program,'seed');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,Float32Array.from({length:n},()=>Math.random()),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(seed);gl.vertexAttribPointer(seed,1,gl.FLOAT,false,0,0);
  let from=1,to=0,start=0,raf=0,w=0,h=0,active=false,visible=true,px=0,py=0,hover=false,parX=0,parY=0;
  function targets(){
    bind('a',from,3);bind('b',to,3);
    layer.dataset.shape=words[to-1]||'portrait';
    host.classList.toggle('shape-text',to!==0);
  }
  function resize(){
    w=host.clientWidth;h=host.clientHeight;
    const ratio=Math.min(devicePixelRatio,2);
    layer.width=w*ratio;layer.height=h*ratio;gl.viewport(0,0,layer.width,layer.height);
    gl.uniform1f(dpr,ratio);gl.uniform2f(size,w,h);
  }
  function draw(now){
    raf=0;if(!active||!visible)return;
    const u=Math.min(1,Math.max(0,(now-start)/1350));
    gl.uniform3fv(poseA,pose(from,w,h));gl.uniform3fv(poseB,pose(to,w,h));
    parX+=((hover?px/w:0)-parX)*.06;parY+=((hover?-py/h:0)-parY)*.06;
    gl.uniform2f(par,parX,parY);gl.uniform2f(mouse,hover?px:9999,hover?py:9999);
    gl.uniform1f(time,now*.001);gl.uniform1f(t,u);
    gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.POINTS,0,n);
    raf=requestAnimationFrame(draw);
  }
  const ro=new ResizeObserver(resize);
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible&&!raf)draw(performance.now());});
  function release(){active=false;cancelAnimationFrame(raf);raf=0;io.disconnect();ro.disconnect();host.classList.remove('is-armed','has-portrait','shape-text');layer.remove();glow.remove();}
  layer.addEventListener('webglcontextlost',e=>{e.preventDefault();release();restore();});
  return {
    /* mount：在跃迁门底下预载并隐藏（is-armed），不起帧循环、零开销；
       start：门开始淡出时揭示并启动 AVEN→人像 变形，幂等。 */
    mount(){
      if(gl.isContextLost())return false;
      host.append(glow,layer);resize();targets();host.classList.add('is-armed');
      ro.observe(host);io.observe(host);return true;
    },
    start(){
      if(gl.isContextLost())return false;
      if(active)return true;
      host.classList.remove('is-armed');host.classList.add('has-portrait');
      active=true;start=performance.now();draw(start);return true;
    },
    move(x,y,on){px=x-w/2;py=h/2-y;hover=on;},
    next(){const now=performance.now();if(now-start<1350)return;from=to;to=(to+1)%shapes.length;targets();start=now;}
  };
}
