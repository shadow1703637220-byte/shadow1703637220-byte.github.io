/* Aven 图文编辑器 · Codex · 本机预览 */
'use strict';
const $=id=>document.getElementById(id), icons=()=>lucide.createIcons({attrs:{'aria-hidden':'true'}}), icon=s=>'<i data-lucide="'+s+'"></i>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=s=>Array.from(s.replace(/\s/g,'')).length, today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10), fmt=n=>new Date(n).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
const id=()=>crypto.randomUUID(), attrs=['title','author','date','series','summary','kind','tags','slug','coverTitle','description','location','original','originality'];
const btn=(label,action,style='')=>{const b=document.createElement('button');b.textContent=label;b.className=style;b.onclick=action;return b};
let timer;
function note(s){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,2800)}
function modal(title,body='',cls=''){const d=$('popup');d.className=cls;$('caption').textContent=title;$('content').innerHTML=body;if(!d.open)d.showModal();return $('content')}
const closeBox=()=>$('popup').close();
$('exit').onclick=closeBox;$('popup').addEventListener('close',()=>{if($('popup').open)return;$('content').replaceChildren();$('devices')?.remove()});
function choices(title,items){const panel=modal(title,'<div class="list"></div>').firstChild;for(const [text,fn] of items)panel.append(btn(text,()=>{closeBox();setTimeout(fn,5)}))}
function problem(err){console.error(err);$('sync').textContent='保存或读取失败';note('操作未完成，请先导出备份。'+err.message)}
const mediaSrc=s=>/^data:(?:image\/(?:png|jpeg|webp|gif)|video\/(?:mp4|webm)|audio\/(?:mpeg|mp4|x-m4a|ogg|wav|x-wav|aac|webm));base64,[a-zA-Z0-9+/=]+$/i.test(s);
const webUrl=s=>{try{return ['http:','https:'].includes(new URL(s).protocol)}catch{return false}};
const cleanCss=/^(?:color|background-color|text-align|line-height|font-(?:size|family|weight|style)|text-decoration(?:-line)?|letter-spacing|text-indent|padding(?:-(?:left|right|top|bottom))?|margin(?:-(?:left|right|top|bottom))?|border(?:-(?:left|right|top|bottom|width|style|color|collapse))?|width|height|max-width|vertical-align|list-style-type|white-space|float|display)$/;
DOMPurify.addHook('afterSanitizeAttributes',node=>{
 if(!node.tagName)return;
 if(node.hasAttribute('src')&&!mediaSrc(node.getAttribute('src'))&&!/^(\/uploads\/|https:\/\/)/.test(node.getAttribute('src')))node.removeAttribute('src');
 if(node.hasAttribute('href')&&!/^(https?:\/\/|mailto:|#)/i.test(node.getAttribute('href')))node.removeAttribute('href');
 if(node.tagName==='A')node.setAttribute('rel','noopener noreferrer');
 if(node.tagName==='VIDEO'||node.tagName==='AUDIO'){node.setAttribute('controls','');node.setAttribute('preload','none')}
 if(node.hasAttribute('style')){
  const st=node.style;
  for(const k of [...st])if(!cleanCss.test(k)||/url|expression|var\(|[\\@]/i.test(st.getPropertyValue(k)))st.removeProperty(k);
  if(!st.length)node.removeAttribute('style');
 }
});
const clean=s=>DOMPurify.sanitize(s,{ALLOWED_TAGS:'p br div span strong b em i u del strike s sub sup code pre h1 h2 h3 h4 h5 h6 ul ol li a blockquote hr img audio video source figure figcaption table col colgroup caption thead tbody tfoot tr th td small mark kbd section details summary'.split(' '),ALLOWED_ATTR:'href target src title alt style width height controls preload type start colspan rowspan scope dir lang open'.split(' '),ALLOW_DATA_ATTR:false,ADD_DATA_URI_TAGS:['audio','video','source']});
function words(html){const t=document.createElement('template');t.innerHTML=html;return t.content.textContent.trim()}
function syncStatus(text){$('sync').innerHTML=icon('check-check')+esc(text);icons()}
let db,ed,docs=[],cur,raw=false,ready=false,dirty=false,auto,oldMark,txt='',locked=false,lastVersion=0;
function store(mode,op){return new Promise((resolve,reject)=>{
 const tr=db.transaction('posts',mode),q=op(tr.objectStore('posts'));tr.oncomplete=()=>resolve(q.result);tr.onabort=()=>reject(tr.error);tr.onerror=()=>reject(tr.error);
})}
const savePost=d=>store('readwrite',st=>st.put(d));
function model(base={}){return {id:id(),title:'',author:'溺心海',date:today(),series:'',kind:'note',html:'',cover:'',versions:[],...base}}
function snap(d){const {versions,...obj}=d;return obj}
function keepVersion(d){
 if(!d.title&&!d.html&&!d.cover)return;
 const prev=snap(d);delete prev.modified;
 if(JSON.stringify(prev)!==JSON.stringify(d.versions[0]?.data))d.versions.unshift({ts:Date.now(),data:prev});
 let size=0;d.versions=d.versions.filter((x,i)=>(size+=x.data.html.length+(x.data.cover||'').length)<30000000&&i<25||i===0);
}
// Use document-scoped object URLs for the editor only. Drafts and exports remain portable.
const streams=new Map();
function localStream(s){
 for(const [url,media] of streams)if(media===s)return url;
 const [meta,base64]=s.split(','),data=atob(base64),buf=new Uint8Array(data.length);
 for(let i=0;i<data.length;i++)buf[i]=data.charCodeAt(i);
 const url=URL.createObjectURL(new Blob([buf],{type:meta.slice(5,-7)}));
 streams.set(url,s);return url
}
function forEditor(s){
 return clean(s).replace(/src="(data:(?:video|audio)\/[^"]+)"/g,(all,data)=>mediaSrc(data)?'src="'+localStream(data)+'"':all)
}
const rawAssets=new Map();
let collapsed=true;
function renderSource(full){
 rawAssets.clear();
 const short=full.replace(/(src=["'])(data:(?:image|audio|video)\/[a-zA-Z0-9.+-]+;base64,[a-zA-Z0-9+/=]+)(?=["'])/g,(all,start,data)=>{
  if(!mediaSrc(data))return all;
  const key='aven-media:'+(rawAssets.size+1)+'.'+data.split(';',1)[0].slice(5).split('/')[1];
  rawAssets.set(key,data);return collapsed?start+key:all
 });
 $('source').value=short;
 $('fold').hidden=!rawAssets.size;
 $('fold').textContent=collapsed?'展开媒体数据':'折叠媒体数据';
 $('rawBar').firstChild.textContent=rawAssets.size&&collapsed?'HTML · 媒体已折叠，导出时自动还原':'HTML 源码'
}
$('fold').onclick=()=>{const full=body();collapsed=!collapsed;renderSource(full)};
function body(){
 if(raw)return $('source').value.replace(/(src=["'])(aven-media:\d+\.[a-zA-Z0-9.+-]+)(?=["'])/g,(all,start,key)=>rawAssets.has(key)?start+rawAssets.get(key):all);
 let s=ed.getContent();
 for(const [url,media] of streams)s=s.replaceAll('src="'+url+'"','src="'+media+'"');
 return s
}
function changed(){
 if(!ready||locked)return;
 dirty=true;$('sync').textContent='正在编辑…';clearTimeout(auto);auto=setTimeout(()=>save(false),700);update()
}
function update(){
 txt=raw?words($('source').value):ed.getContent({format:'text'}).trim();
 const n=count(txt);$('stats').textContent=n+' 字　约 '+Math.max(1,Math.ceil(n/350))+' 分钟';
 $('abstractCount').textContent=count($('summary').value)+' 字';$('titleLength').textContent=count($('title').value)+' 字';
 $('dateText').textContent=$('date').value;
 $('title').style.height='auto';$('title').style.height=$('title').scrollHeight+'px';
 if(!$('outline').hidden)outline()
}
let rev=0;
async function save(manual=false){
 if(!ready||!cur)return false;
 clearTimeout(auto);const d=cur;
 if(!dirty&&!manual)return true;
 const previous=JSON.stringify(snap(d)),v=++rev;
 if((manual||Date.now()-lastVersion>90000)&&dirty){keepVersion(d);lastVersion=Date.now()}
 for(const a of attrs)d[a]=a==='originality'?$(a).checked:$(a).value;
 d.html=body();if(previous!==JSON.stringify(snap(d))||manual)d.modified=Date.now();
 if(manual){keepVersion(d);lastVersion=Date.now()}
 dirty=false;
 try{
  await savePost(d);
  if(v===rev&&!dirty&&cur===d){syncStatus('已存本机 '+fmt(d.modified||Date.now()));renderDocs();if(manual)note('草稿已保存至本机')}
  return true
 }catch(e){dirty=true;problem(e);return false}
}
function renderDocs(){
 const s=$('query').value.trim().toLowerCase();$('docs').replaceChildren();
 const active=docs.filter(d=>!d.deleted);
 for(const d of active){
  if(s&&!(d.title+' '+words(d.html)).toLowerCase().includes(s))continue;
  const row=document.createElement('div');
  row.className='doc'+(cur.id===d.id?' selected':'');row.tabIndex=0;row.role='button';
  row.innerHTML='<span class="thumb">'+(d.cover?'<img alt="" src="'+d.cover+'">':icon('file-text'))+'</span><strong>'+esc(d.title||'未命名图文')+'</strong><button title="文章操作" class="more">'+icon('ellipsis')+'</button>';
  row.onclick=e=>{if(e.target.closest('.more'))docMenu(d);else select(d)};
  row.onkeydown=e=>{if(e.key==='Enter'&&e.target===row)select(d)};
  $('docs').append(row)
 }
 if(!$('docs').children.length)$('docs').textContent='没有匹配的文章';
 $('families').innerHTML=[...new Set(active.map(x=>x.series).filter(Boolean))].map(x=>'<option value="'+esc(x)+'"></option>').join('');icons()
}
function setCover(src){cur.cover=src;$('pickCover').querySelector('img')?.remove();$('coverActions').hidden=!src;
 if(src){const img=new Image;img.alt='文章封面';img.src=src;$('pickCover').append(img)}
}
function display(d){
 locked=true;cur=d;localStorage.setItem('aven-editor-selected',d.id);
 for(const a of attrs){if(a==='originality')$(a).checked=!!d[a];else $(a).value=d[a]||''}
 if(raw){mode(false,false);rawAssets.clear();$('source').value=''}
 for(const url of streams.keys())URL.revokeObjectURL(url);streams.clear();ed.setContent(forEditor(d.html));ed.undoManager.clear();ed.undoManager.add();ed.setDirty(false);
 oldMark=null;setCover(d.cover);renderDocs();update();$('page').scrollTop=0;dirty=false;locked=false;
 syncStatus(d.modified?'已存本机 '+fmt(d.modified):'本机副本');dismiss()
}
async function select(d){if(!(await save()))return;display(d)}
async function create(base={}){
 if($('paper').inert)return;
 $('paper').inert=true;
 try {
 if(!await save())return;
 const d=model(base);d.modified=Date.now();await savePost(d);docs.unshift(d);$('query').value='';display(d)
 }finally{$('paper').inert=false}
 $('title').focus()
}
function docMenu(d){
 choices(d.title||'未命名图文',[
 ['复制为新草稿',async()=>{if(await save())create({...snap(d),id:id(),title:d.title+'（副本）',slug:''})}],
 ['移到最上方',async()=>{if(!await save())return;d.rank=Date.now();await savePost(d);docs=[d,...docs.filter(x=>x!==d)];renderDocs()}],
 ['移入回收站',async()=>{if(!await save())return;d.deleted=true;await savePost(d);if(cur===d){const next=docs.find(x=>!x.deleted);if(next)display(next);else await create()}else renderDocs();note('可从回收站恢复')}]
 ])
}
$('trash').onclick=()=>{const list=docs.filter(x=>x.deleted);if(!list.length)return note('回收站为空');choices('恢复文章',list.map(d=>[d.title||'未命名图文',async()=>{d.deleted=false;await savePost(d);await select(d)}]))};
$('past').onclick=async()=>{
 if(!await save())return;
 if(!cur.versions.length)return note('编辑后保存草稿，即可保留历史版本');
 choices('历史版本 · 选择后查看',cur.versions.map(({ts,data})=>[new Date(ts).toLocaleString('zh-CN')+'　'+(data.title||'未命名')+' · '+count(words(data.html))+' 字',()=>{
  const box=modal('历史版本','<h3>'+esc(data.title)+'</h3><p>'+esc(words(data.html).slice(0,360))+'</p><div class="row"></div>').lastChild;
  box.append(btn('恢复此版本',async()=>{keepVersion(cur);const d={...cur,...data,modified:Date.now()};await savePost(d);docs[docs.indexOf(cur)]=d;closeBox();display(d)},'solid primary'),btn('另存为新草稿',()=>{closeBox();create({...data,id:id(),slug:''})},'solid'))
 }]))
};
function mode(go,convert=true){
 const saved=body();$('rawBar').hidden=!go;
 raw=go;document.body.classList.toggle('raw',go);$('html').classList.toggle('on',go);$('html').querySelector('span').textContent=go?'图文':'HTML';
 $('editor').hidden=go;$('source').hidden=!go;
 if(go){collapsed=true;renderSource(saved);$('source').focus()}
 else if(convert){
  rawAssets.clear();$('source').value='';const safe=clean(saved);ed.undoManager.transact(()=>ed.setContent(forEditor(safe)));ed.focus();changed();
  if(safe!==saved)note('已规范 HTML，仅保留支持的排版与本地媒体')
 }
 if(convert){update();$('page').scrollTop=0}
}
$('html').onclick=()=>mode(!raw);
$('source').oninput=changed;
$('source').onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();document.execCommand('insertText',false,'  ')}};
for(const a of attrs)$(a).oninput=changed;
$('save').onclick=()=>save(true);$('add').onclick=()=>create();
$('query').oninput=renderDocs;$('findDoc').onclick=()=>{$('query').hidden=!$('query').hidden;$('query').value='';renderDocs();if(!$('query').hidden)$('query').focus()};
$('extract').onclick=()=>{$('summary').value=Array.from(txt).slice(0,120).join('');changed()};
$('removeCover').onclick=()=>{setCover('');changed()};
function outline(){
 const root=$('outline');root.replaceChildren();
 if(raw){root.textContent='切回图文模式后查看大纲';return}
 const list=$('editor').querySelectorAll('h1,h2,h3,h4,h5,h6');
 for(const h of list){const b=btn(h.textContent,()=>{dismiss();ed.focus();ed.selection.setCursorLocation(h,0);h.scrollIntoView({behavior:'smooth',block:'start'})});b.style.paddingLeft=Math.max(8,(Number(h.tagName[1])-1)*11)+'px';root.append(b)}
 if(!list.length)root.textContent='设置段落标题后自动生成大纲'
}
$('options').onclick=$('toc').onclick=e=>{const on=e.target===$('toc');$('options').classList.toggle('on',!on);$('toc').classList.toggle('on',on);$('fields').hidden=on;$('outline').hidden=!on;if(on)outline()};
function dismiss(){document.body.classList.remove('open-files','open-set');$('veil').hidden=true}
$('menu').onclick=$('settingsBtn').onclick=e=>{dismiss();document.body.classList.remove('focus');document.body.classList.add(e.currentTarget.id==='menu'?'open-files':'open-set');$('veil').hidden=false};
$('collapse').onclick=$('veil').onclick=dismiss;
$('focus').onclick=()=>{dismiss();const on=document.body.classList.toggle('focus');$('focus').classList.toggle('on',on);$('focus').title=on?'退出专注':'专注写作';$('focus').innerHTML=icon(on?'minimize':'maximize');icons();update()};
window.addEventListener('resize',()=>{if(ready){dismiss();update()}});
window.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss();if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save(true)}});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)save()});

function choose(accept,fn){
 const f=$('file');f.accept=accept;f.value='';
 f.onchange=async()=>{if(!f.files[0])return;try{await fn(f.files[0])}catch(e){note('文件读取失败，请确认格式和大小');console.error(e)}};f.click()
}
const uri=file=>new Promise((ok,bad)=>{const rd=new FileReader;rd.onload=()=>ok(rd.result);rd.onerror=bad;rd.readAsDataURL(file)});
async function compress(file){
 if(file.size>20000000)throw Error('图片超过 20 MB');
 if(file.type==='image/gif'&&file.size<3000000)return uri(file);
 const pic=new Image;pic.src=URL.createObjectURL(file);
 try{
  await pic.decode();const can=document.createElement('canvas'),scale=Math.min(1,1920/Math.max(pic.naturalWidth,pic.naturalHeight));
  can.width=Math.max(1,Math.round(pic.naturalWidth*scale));can.height=Math.max(1,Math.round(pic.naturalHeight*scale));can.getContext('2d').drawImage(pic,0,0,can.width,can.height);
  return can.toDataURL('image/webp',.86)
 }finally{URL.revokeObjectURL(pic.src)}
}
function resume(){
 if(raw)mode(false);
 ed.focus();if(oldMark){try{ed.selection.moveToBookmark(oldMark)}catch{}oldMark=null}
}
function insert(s){resume();ed.insertContent(s);changed()}
function imageDialog(cover){
 const doc=cur,box=modal(cover?'选择封面':'插入图片','<div class="row" style="margin-top:0"></div><div class="gallery"></div><p><small>本机图片会压缩为 WebP。短动图保留 GIF 格式。</small></p>');
 function use(src){
  if(doc!==cur)return;closeBox();
  if(cover){setCover(src);changed()}
  else insert('<img loading="lazy" src="'+src+'" alt=""><p></p>')
 }
 box.firstChild.append(btn('上传图片',()=>choose('image/jpeg,image/png,image/webp,image/gif',async f=>use(await compress(f))),'solid primary'));
 const temp=document.createElement('template');temp.innerHTML=clean(ed.getContent());
 const lib=new Set([cur.cover,...Array.from(temp.content.querySelectorAll('img'),x=>x.src),...docs.filter(x=>!x.deleted).map(x=>x.cover)].filter(x=>x&&mediaSrc(x)));
 for(const x of [...lib]){
  const b=btn('',async()=>use(x.startsWith('data:')?x:await uri(await (await fetch(x)).blob())));
  const img=new Image;img.src=x;img.alt='选用图片';b.append(img);box.children[1].append(b)
 }
}
$('pickCover').onclick=$('changeCover').onclick=()=>imageDialog(true);
function audioVideo(tag){const vid=tag==='video',name=vid?'视频':'音频';
 const pane=modal('插入'+name,'<p>'+(vid?'支持 MP4、WebM':'支持 MP3、M4A、WAV、OGG')+'，单个文件限 12 MB。</p><p><small>文件仅保存在本机。较大的文件可通过超链接引用。</small></p>');
 pane.append(btn('选择本地'+name,()=>choose(vid?'video/mp4,video/webm':'audio/mpeg,audio/x-m4a,audio/mp4,audio/wav,audio/ogg',async f=>{
  if(f.size>12000000){pane.firstChild.textContent='文件超过 12 MB，请选择小一些的文件。';return}
  const src=await uri(f);if(!mediaSrc(src)||!src.startsWith('data:'+tag+'/'))throw Error('格式不可用');
  closeBox();insert('<'+tag+' controls preload="none" src="'+localStream(src)+'" style="width:100%"></'+tag+'><p></p>')
 }),'solid primary'))
}
function mediaPaste(e,files){
 const list=[...files].filter(f=>/^image\/(webp|png|jpeg|gif)$/.test(f.type));if(!list.length)return false;
 e.preventDefault();e.stopImmediatePropagation();const d=cur;
 const mark=ed.selection.getBookmark(2,true);
 Promise.all(list.map(compress)).then(ss=>{if(d===cur&&!raw){oldMark=mark;insert(ss.map(s=>'<p><img src="'+s+'" alt=""></p>').join(''))}}).catch(()=>note('未插入图片，请检查文件格式或大小'));return true
}
function more(){
 choices('更多工具',[
 ['查找与替换',()=>command('SearchReplace')],['特殊字符',()=>command('mceShowCharmap')],
 ['插入目录',()=>{const heads=[...$('editor').querySelectorAll('h2,h3,h4')];if(!heads.length)return note('请先为段落设置标题');insert('<blockquote><p><strong>目录</strong></p><ol>'+heads.map(h=>'<li>'+esc(h.textContent)+'</li>').join('')+'</ol></blockquote>')}],
 ['插入折叠段落',()=>insert('<details open><summary>点击展开</summary><p>在这里写内容</p></details><p></p>')],
 ['首行缩进',()=>{resume();ed.formatter.toggle('firstline');changed()}],
 ['段后间距',()=>choices('段后间距',['0px','8px','16px','24px','32px'].map(v=>[v,()=>{resume();ed.formatter.apply('spacing',{value:v});changed()}]))],
 ['字间距',()=>choices('字间距',['0px','1px','2px','3px'].map(v=>[v,()=>{resume();ed.formatter.apply('tracking',{value:v});changed()}]))],
 ['键盘快捷键',()=>command('mceHelp')]
 ])
}
function command(name){
 resume();
 if(name==='codesample'&&!ed.selection.isCollapsed())ed.selection.collapse(false);
 ed.execCommand(name)
}
const media=[['图片','image',()=>imageDialog(false)],['视频','video',()=>audioVideo('video')],['音频','audio-lines',()=>audioVideo('audio')],['超链接','link','mceLink'],['表格','table-2','mceInsertTableDialog'],['分隔线','separator-horizontal',()=>insert('<hr><p></p>')],['表情','smile','mceEmoticons'],['代码块','square-code','codesample'],['更多','ellipsis',more]];
for(const [text,ic,fn] of media){
 const b=btn(text,()=>{if(!ready)return;if(raw)mode(false);if(typeof fn==='string')command(fn);else fn()});b.innerHTML=icon(ic)+text;
 b.onmousedown=e=>{if(!raw&&ed?.hasFocus()){oldMark=ed.selection.getBookmark(2,true);e.preventDefault()}};
 $('media').append(b)
}
$('import').onclick=()=>choose('.html,.htm,.md,.txt,.json',async file=>{
 const text=await file.text(),title=file.name.replace(/\.\w+$/,'');
 let data={title};
 if(/\.json$/i.test(file.name)){
  const d=JSON.parse(text);if(typeof d.html!=='string')throw Error('需要图文草稿文件');
  for(const a of attrs)if(typeof d[a]==='string'||typeof d[a]==='boolean')data[a]=d[a];
  data.html=clean(d.html);data.cover=mediaSrc(d.cover||'')?d.cover:''
 }else if(/\.html?$/i.test(file.name)){
  const t=document.createElement('template');t.innerHTML=text;const art=t.content.querySelector('.art');
  data.html=clean(art?art.innerHTML:text);data.title=t.content.querySelector('title')?.textContent||title
 }else if(/\.md$/i.test(file.name))data.html=clean(AvenMarkdown.render(text));
 else data.html=text.split(/\n\n+/).map(p=>'<p>'+esc(p).replace(/\n/g,'<br>')+'</p>').join('');
 await create(data)
});
let readerStyle='';
function htmlDoc(d){
 const location=d.location?'　'+esc(d.location):'',origin=webUrl(d.original)?'<p><a href="'+esc(d.original)+'" target="_blank" rel="noopener noreferrer">阅读原文</a></p>':'';
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(d.title||'未命名图文')+'</title><meta name="description" content="'+esc(d.description||d.summary||words(d.html).slice(0,120))+'"><style>'+
 ':root{--ink:#19212a;--muted:#647283;--link:#1b6c9e;--line:#37456024;--serif:"Songti SC","STSong","Source Han Serif SC",serif}*{box-sizing:border-box}body{max-width:754px;padding:60px 32px 84px;margin:auto;font:14px/1.6 -apple-system,"PingFang SC",sans-serif;background:#fdfdfc;color:var(--ink)}h1{font:620 clamp(30px,3.1vw,44px)/1.48 var(--serif);margin:13px 0 21px;overflow-wrap:anywhere}header{color:var(--muted);border-bottom:1px solid var(--line);padding-bottom:24px}aside,a{color:var(--link)}img,video,audio,table{max-width:100%}img{height:auto}figure{margin-inline:0}figcaption{text-align:center;color:var(--muted)}table{border-collapse:collapse}td,th{border:1px solid var(--line);padding:6px}hr{border:0;border-top:1px solid var(--line)}.cover{margin-top:24px;width:100%}'+readerStyle+
 '@media(max-width:600px){body{padding:32px 20px}.art{line-height:1.92}}@media(prefers-color-scheme:dark){:root{--ink:#ece8df;--muted:#a5a6a3;--link:#8cc9ff;--line:#ffffff20}body{background:#151719}}</style></head><body><aside>'+esc(d.series||'本站')+'　·　'+(d.kind==='guide'?'教程':'文章')+'</aside><h1>'+esc(d.title||'未命名图文')+'</h1><header>'+(d.originality?'原创　':'')+esc(d.author)+'　'+esc(d.date)+location+'　约 '+Math.max(1,Math.ceil(count(words(d.html))/350))+' 分钟</header>'+(d.cover?'<img class="cover" alt="" src="'+d.cover+'">':'')+'<article class="art">'+clean(d.html)+'</article>'+origin+(d.tags?'<aside>'+esc(d.tags)+'</aside>':'')+'</body></html>'
}
$('preview').onclick=async()=>{
 if(!await save())return;
 const box=modal('文章预览','<iframe title="文章预览" sandbox=""></iframe>','read'),frame=box.firstChild;
 const wrap=document.createElement('div');wrap.id='devices';$('exit').before(wrap);
 for(const [label,ic,width] of [['手机','smartphone','390px'],['电脑','monitor','100%']]){
  const b=btn('',()=>{frame.style.width=width;for(const n of wrap.children)n.classList.toggle('on',n===b)});
  b.innerHTML=icon(ic)+label;wrap.append(b)
 }
 wrap.children[window.innerWidth<600?0:1].click();icons();frame.srcdoc=htmlDoc(cur)
};
function download(s,mime,ext){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type:mime}));a.download=(cur.title||'未命名图文').replace(/[\\/:?*"<>|]/g,'-').slice(0,64)+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('export').onclick=async()=>{
 await save();const d=snap(cur),safe=clean(d.html);
 choices('导出到本机',[
  ['下载图文备份 · JSON（可重新导入）',()=>download(JSON.stringify(d,null,2),'application/json','.json')],
  ['下载完整网页 · HTML（含本地图片）',()=>download(htmlDoc(d),'text/html','.html')],
  ['复制带格式正文',async()=>{try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([safe],{type:'text/html'}),'text/plain':new Blob([words(safe)],{type:'text/plain'})})]);note('已复制图文，目标平台可能会调整样式或图片')}catch{note('浏览器限制了复制，请改用 HTML 导出')}}],
  ['复制正文 HTML',async()=>{try{await navigator.clipboard.writeText(safe);note('已复制 HTML')}catch{note('浏览器限制了复制，请在源码模式手动复制')}}],
  ['下载纯文本',()=>download(d.title+'\n\n'+(raw?words(safe):ed.getContent({format:'text'})),'text/plain','.txt')]
 ])
};
$('help').onclick=()=>modal('关于图文编辑','<p>这里是本站的本机试写区。两篇现有文章均为副本，X 和 Blogger 的外链不在这里编辑。</p><p>正文自动保存在当前浏览器。按 ⌘ S 留一个历史版本。清除浏览器数据前，请先导出 JSON 备份，之后可从左侧重新导入。</p><p>正文支持粘贴和拖放本机图片。源码切回图文时会清理脚本、外链媒体和不支持的样式。请用上传功能插入媒体。</p><p>预览采用博客正文样式。这里没有连接线上发布、定时任务或微信账号。</p><small>Aven · 制作与维护 Codex　2026-12-31</small>');
icons();
async function init(){
 db=await new Promise((ok,bad)=>{const r=indexedDB.open('aven-writer-local',1);r.onupgradeneeded=()=>r.result.createObjectStore('posts',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});
 docs=await store('readonly',s=>s.getAll());
 if(!docs.length){
  let seed=[];try{seed=(await (await fetch('/content/notes.json')).json()).entries.filter(e=>!e.url&&(e.body||e.bodyHtml))}catch(e){}
  docs=seed.map((e,i)=>model({...e,body:undefined,bodyHtml:undefined,rank:seed.length-i,publishedSlug:e.slug||'',html:clean(e.bodyHtml||AvenMarkdown.render(e.body||''))}));for(const d of docs){keepVersion(d);await savePost(d)}
 }
 docs.sort((a,b)=>(b.rank||b.modified||0)-(a.rank||a.modified||0));
 readerStyle=await (await fetch('article.css')).text();
 const tiny=await tinymce.init({
  selector:'#editor',base_url:'vendor/tinymce',suffix:'.min',license_key:'gpl',language:'zh-CN',language_url:'vendor/tinymce/langs/zh-CN.js',
  inline:true,fixed_toolbar_container:'#tools',toolbar_persist:true,toolbar_mode:'wrap',menubar:false,statusbar:false,branding:false,promotion:false,resize:false,skin:'oxide',
  placeholder:'从这里开始写正文…',browser_spellcheck:true,convert_urls:false,link_default_target:'_blank',link_assume_external_targets:'https',
  plugins:'advlist autolink lists link image table searchreplace codesample charmap emoticons wordcount help media visualblocks',
  toolbar:window.innerWidth<620?'undo redo | blocks bold forecolor | expandtools':'undo redo | blocks fontfamily fontsize | bold italic underline strikethrough | forecolor backcolor | removeformat | alignleft aligncenter alignright alignjustify | lineheight outdent indent | bullist numlist blockquote | superscript subscript | searchreplace',
  block_formats:'正文=p;一级标题=h2;二级标题=h3;三级标题=h4;引用=blockquote;预格式=pre',
  font_family_formats:'默认=PingFang SC,sans-serif;宋体=Songti SC,SimSun,serif;黑体=Heiti SC,SimHei,sans-serif;楷体=Kaiti SC,KaiTi,serif;微软雅黑=Microsoft YaHei,sans-serif;Arial=Arial,sans-serif;Georgia=Georgia,serif;等宽=monospace',
  font_size_formats:'12px 13px 14px 15px 16px 17px 18px 20px 22px 24px 28px 32px 36px 42px 48px',line_height_formats:'1 1.2 1.4 1.5 1.6 1.75 1.8 2 2.5 3',
  formats:{firstline:{selector:'p,h2,h3,h4',styles:{textIndent:'2em'}},spacing:{selector:'p,h2,h3,h4',styles:{marginBottom:'%value'}},tracking:{inline:'span',styles:{letterSpacing:'%value'}}},
  paste_data_images:true,paste_preprocess:(_,o)=>{o.content=clean(o.content)},media_live_embeds:false,automatic_uploads:false,images_upload_handler:async info=>compress(info.blob()),image_caption:true,image_advtab:true,contextmenu:'link image table',
  mobile:{toolbar_mode:'wrap'},setup(editor){
   editor.ui.registry.addMenuButton('expandtools',{icon:'more-drawer',tooltip:'更多排版',fetch(cb){cb(['Italic','Underline','Strikethrough','JustifyLeft','JustifyCenter','JustifyRight','InsertUnorderedList','InsertOrderedList','RemoveFormat'].map((cmd,i)=>({type:'menuitem',text:['斜体','下划线','删除线','左对齐','居中','右对齐','项目符号','编号','清除格式'][i],onAction:()=>editor.execCommand(cmd)})))}});
   editor.on('input change Undo Redo',changed);
   editor.on('init',()=>{const el=editor.getBody();el.addEventListener('paste',e=>mediaPaste(e,e.clipboardData.files),true);el.addEventListener('drop',e=>{if(e.dataTransfer.files.length)mediaPaste(e,e.dataTransfer.files)},true)});
  }
 });
 ed=tiny[0];if(!ed)throw Error('编辑器加载失败');
 const active=docs.filter(x=>!x.deleted);
 if(!active.length){const d=model();docs.push(d);active.push(d);await savePost(d)}
 display(active.find(d=>d.id===localStorage.getItem('aven-editor-selected'))||active[0]);ready=true;document.body.dataset.ready='yes'
}
window.AvenStudio={current:()=>cur,save,body,clean,words,docs:()=>docs,syncStatus,note};
init().catch(problem);
