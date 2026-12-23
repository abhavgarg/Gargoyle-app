// ===== 3D: reading the plan, the 3D view, corrections, approval and the pictures for the PDF =====
// Only projects with p.d3 use any of this (every project started since the 3D update). plan3d.js holds the 3D engine and is
// loaded the first time it is needed; when it cannot be, the flat drawings and the earlier PDF are used instead.
//   p.d3.rd[f]  what Claude read off a floor's plan (JSON text, fractions of the picture)
//   p.d3.fl[f]  {src, est, m:[text]}: the measured walls, openings and furniture; two entries if one picture shows two floors
//   p.d3.ok     {sig, at}: approval, for the plan with exactly that signature
//   p.pics3     {shots:{key:{s,a,w,h,marks}}, done:{draft,full}}: stored pictures; p.sent3: what the client last got
const V3_NOTE='Furniture and colours are for illustration and are not part of this quote.';
const V3_NOPIC=['Bathroom','Wardrobe','Store'],V3_SHARED=['Corridor/Stairs','Balcony','Terrace','Utility'];
const V3={mod:null,modP:null,noMod:false,home:null,homeP:null,noGL:false,busy:{},err:{},cache:{},mem:{},say:'',job:0,
  s:{pid:null,fl:0,room:-1,dev:null,see:{view3d:false,rooms:true},solo:false,move:false,top:false,fix:false,flat:false,confirm:'',time:'evening',rooms:{},curtains:{},tv:{},strip:{},door:false,locked:true},
  f:{tool:'',sel:null,drag:null}};
const is3=p=>!!(p&&p.d3&&!p.quick&&!V3.noMod);
const v3hash=s=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677);}a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return (4294967296*(2097151&b)+(a>>>0)).toString(36);};
const v3proj=id=>S.projects.find(x=>x.id===id);
function v3load(){if(!V3.modP) V3.modP=import('./plan3d.js').then(m=>V3.mod=m).catch(e=>{console.error(e);V3.modP=null;V3.noMod=true;render();throw e;});return V3.modP;}

// ---------- an older project, made again with 3D: a copy, so the original and what was sent from it stay as they are ----------
const can3D=p=>!!(p&&!p.d3&&!p.quick&&!V3.noMod&&(p.plans||[]).some(x=>planSrc(x)&&p.rooms.some(r=>r.floor===x.floor&&r.box)));
function recreate3D(p){const c=clone(p);for(const k of ['zoho','notion','pics3','sent3','proposalAt','followUp','outcome','installedAt','handover','fit','_local']) delete c[k];
  Object.assign(c,{id:uid('p'),from:p.id,created:new Date().toISOString(),stage:'Enquiry',revisions:[],chat:[],zonesConfirmed:zonesOK(p),layoutsSkipped:false,d3:{v:1,keep:true,...(p.pkg?{rec:p.pkg}:{})}});delete c.pkg;
  for(const r of c.rooms) delete r.layout;S.projects.unshift(c);S.cur=c.id;S.screen='project';S.sel=null;S.lastAction='__auto';closeDialog();saveProject(c,true);goStep(c.zonesConfirmed?'view3d':'zones');if(!c.zonesConfirmed) toast('Check and confirm the spaces. Claude then builds the 3D view.');}
document.addEventListener('click',e=>{const b=e.target.closest('[data-v3m]');if(!b) return;e.preventDefault();e.stopPropagation();const p=v3proj(b.dataset.id);if(!p) return;
  if(b.dataset.v3m==='go'){recreate3D(p);return;}if(b.dataset.v3m==='open'){closeDialog();S.cur=p.id;S.screen='project';S.step=null;S.sel=null;render();return;}
  const made=S.projects.find(x=>x.from===p.id);
  dialog(`<h3>Recreate ${esc(p.client||'this project')} in 3D?</h3><div>${made?'You have already recreated this project. You can open that one, or make another copy. ':''}This makes a new copy with the same client, plan, spaces, answers and prices. Claude then reads the walls, doors and furniture for the 3D view.</div><div class="muted">This project stays as it is. The copy starts as an enquiry with no Zoho estimate or Notion page, and its proposals start again from v1.</div>
   <div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button>${made?`<button class="btn" data-v3m="open" data-id="${made.id}">Open the 3D one</button>`:''}<button class="btn pri" data-v3m="go" data-id="${p.id}">${made?'Make another copy':'Recreate in 3D'}</button></div>`);},true);

// ---------- floors: from the saved text to a model ----------
function v3floors(p){const out=[];for(const plan of p.plans||[]){const f=p.d3&&p.d3.fl&&p.d3.fl['f'+plan.floor];if(!f) continue;f.m.forEach((str,lv)=>out.push({plan,lv,str,est:!!f.est,label:f.m.length>1?(lv?'First floor':'Ground floor'):plan.label||'Floor '+plan.floor}));}return out;}
function v3model(p,i){const q=v3floors(p)[i];if(!q||!V3.mod) return null;const k=p.id+'.'+q.plan.floor+'.'+q.lv,types=p.rooms.map(r=>r.id+r.type).join();let c=V3.cache[k];
  if(!c||c.str!==q.str||c.types!==types){c=V3.cache[k]={str:q.str,types,m:V3.mod.unpack(q.str,id=>p.rooms.find(r=>r.id===id))};if(V3.f.sel&&V3.s.fl===i) V3.f.sel=null;}
  for(const r of c.m.rooms){const x=p.rooms.find(y=>y.id===r.id);if(x) r.name=x.name;}return c.m;}
const v3srcOf=(p,plan)=>v3hash((plan.asset||plan.local||'')+JSON.stringify(p.rooms.filter(r=>r.floor===plan.floor&&r.box).map(r=>[r.id,r.box])));
const v3where=(p,rid)=>{const fl=v3floors(p);for(let i=0;i<fl.length;i++){const m=v3model(p,i);const n=m?m.rooms.findIndex(r=>r.id===rid):-1;if(n>=0&&m.rooms[n].cells>60) return [i,n];}return null;};
// the flat drawings, the job sheet and the handover pack all read room.layout, so it always holds the corrected plan
function v3layouts(p,m,est,first){let cur=[];m.rooms.forEach((r,n)=>{const room=p.rooms.find(x=>x.id===r.id);if(!room||!r.cells) return;const L=V3.mod.layoutOf(m,n),d=v=>Math.round(v*1e4)/1e4;
  const had=room.layout&&room.layout.from==='3d'?room.layout.windows.length:null;
  room.layout={w_ft:Math.round(L.w_ft*10)/10,h_ft:Math.round(L.h_ft*10)/10,doors:L.doors.map(o=>({wall:o.wall,at:d(o.at),width:d(o.width),...(o.main?{main:true}:{}),...(o.none?{none:true}:{})})),windows:L.windows.map(o=>({wall:o.wall,at:d(o.at),len:d(o.len)})),
    furniture:L.furniture.map(f=>({type:f.type,label:f.type==='tv'?'TV':V3.mod.KINDS[f.type]||f.type,x:d(f.x),y:d(f.y),w:d(f.w),h:d(f.h)})),src:'claude',from:'3d',synced:true,...(est?{est:true}:{})};
  if((p.d3.keep?had!==null&&had!==L.windows.length:first||had===null||had!==L.windows.length)&&syncCurtains(room,true)&&!first) cur.push(`${room.name}: curtains set to ${room.open}`);});if(cur.length) toast(cur.join('. '));}
function v3commit(p,i,label){const q=v3floors(p)[i],m=v3model(p,i);if(!q||!m) return;const str=V3.mod.pack(m);if(str===q.str) return;p.d3.fl['f'+q.plan.floor].m[q.lv]=str;V3.cache[p.id+'.'+q.plan.floor+'.'+q.lv].str=str;
  v3layouts(p,m,q.est);S.lastAction=label;saveProject(p);}

// ---------- signatures: what an approval or a picture was made from ----------
const v3pos=p=>JSON.stringify(p.rooms.map(r=>[r.id,r.type,r.pos||0]));
const v3planSig=p=>v3hash(v3floors(p).map(f=>f.str).join('|')+v3pos(p));
const v3items=(p,tier,res)=>{res=res||calc(p)[tier];const o={};for(const r of p.rooms) if(r.include){const its=roomItems(r,res,p);if(its.length) o[r.id]=its;}return o;};
const v3itemSig=its=>JSON.stringify(Object.entries(its).map(([k,l])=>[k,l.map(i=>[i.item,i.qty])]));
const v3picSig=(p,tier)=>v3hash(v3planSig(p)+tier+v3itemSig(v3items(p,tier))+p.rooms.map(r=>r.bedside||0));
const v3ok=p=>!!(p.d3&&p.d3.ok&&p.d3.ok.sig===v3planSig(p));
const v3rec=p=>{const t=tiersOn(p);return t.includes(p.pkg)?p.pkg:t.includes(p.d3&&p.d3.rec)?p.d3.rec:t.includes('Mid')?'Mid':t[t.length-1];};
const v3ready=p=>v3floors(p).length>0;

// ---------- reading a plan ----------
const V3_PROMPT=(rooms)=>`You are reading an architectural floor plan so it can be rebuilt in 3D. The image is the whole plan. These rooms were already found on it (box = [x0,y0,x1,y1] as fractions of the image width and height):
${JSON.stringify(rooms.map(r=>({name:r.name,type:r.type,size:r.dims||'',box:r.box})))}

Find every door, window and piece of furniture drawn on the plan. Work round the plan room by room so none is missed. All positions are fractions (0-1) of the whole image: x from the left edge, y from the top edge.

openings: every break in a wall.
- type: "door" (hinged, drawn with a swing arc, or any normal doorway), "slider" (glazed sliding or French door, usually to a balcony), "window", or "open" (a wide gap with no door, such as between living and dining or into a passage)
- axis: "h" if the wall it sits in runs left-right in the image, "v" if the wall runs up-down
- x, y: the centre of the opening, on the centre line of the wall itself, not on the door swing
- len: the clear length of the opening along the wall, as a fraction of the image width for "h" and of the image height for "v"
- main: true only for the home's main entrance door
List a door between two rooms once. Include balcony doors and toilet ventilator windows. Do not list curtain lines, wardrobe shutters or railings.

furniture: [type, x0, y0, x1, y1, face] with its box in fractions
- type: one of bed, sofa, armchair, coffee, dining, tv, screen, wardrobe, desk, console, counter, island, fridge, basin, wc, shower, tub, washer, bench, stool, lounger, plant, stairs
- a bed's box covers the mattress and headboard, not the side tables; an L-shaped sofa or counter is two boxes; a dining table's box includes its chairs
- face: the side its front looks to in the image: "n" up, "s" down, "e" right, "w" left. A bed faces from the headboard to the foot; a sofa, wardrobe, wc, tv or counter faces away from the wall behind it.
Only list furniture that is drawn. If none is drawn, return an empty list.

levels: only if the image shows two or more separate floors side by side or one above the other, one box [x0,y0,x1,y1] for each, lowest floor first; otherwise [].
clear: true if this is a clean, straight-on drawing whose walls can be traced; false for a hand sketch, a photo taken at an angle, or a picture too blurred to trace.

Reply with only JSON: {"clear":true,"levels":[],"openings":[{"type":"door","axis":"v","x":0.412,"y":0.305,"len":0.05,"main":true}],"furniture":[["bed",0.1,0.62,0.24,0.75,"e"]]}`;
function v3clean(j){const n=v=>{v=+v;return Number.isFinite(v)?Math.max(0,Math.min(1,v)):null;},box=b=>Array.isArray(b)&&b.length>=4?b.slice(0,4).map(n):null;const ok=b=>b&&b.every(v=>v!==null)&&b[2]>b[0]&&b[3]>b[1];
  const r4=v=>Math.round(v*1e4)/1e4;return {clear:!(j&&j.clear===false),levels:((j&&j.levels)||[]).map(box).filter(ok),
   openings:((j&&j.openings)||[]).filter(o=>o&&['door','slider','window','open'].includes(o.type)&&['h','v'].includes(o.axis)&&n(o.x)!==null&&n(o.y)!==null&&n(o.len)>0.004&&n(o.len)<0.6).slice(0,160).map(o=>({type:o.type,axis:o.axis,x:r4(n(o.x)),y:r4(n(o.y)),len:r4(n(o.len)),...(o.main===true?{main:true}:{})})),
   furniture:((j&&j.furniture)||[]).filter(f=>Array.isArray(f)&&ok(box(f.slice(1,5)))).slice(0,200).map(f=>[String(f[0]).toLowerCase().slice(0,16),...box(f.slice(1,5)).map(r4),/^(n|s|e|w|ne|nw|se|sw)$/.test(f[5])?f[5]:'s'])};}
// no usable reading: a door toward the middle of the home and windows on the outer side, from the rooms' own sizes
function v3guess(rooms,plan){const out=[];for(const r of rooms){if(['Balcony','Terrace'].includes(r.type)) continue;const L=estimateLayout(r,plan),[a,b,c,d]=r.box;const put=(type,w,at,len)=>{const v=w==='left'||w==='right';out.push({type,axis:v?'v':'h',x:v?(w==='left'?a:c):a+(c-a)*at,y:v?b+(d-b)*at:(w==='top'?b:d),len:len*(v?d-b:c-a)});};
  L.doors.forEach(o=>put(['Living','Dining','Corridor/Stairs','Entrance'].includes(r.type)?'open':'door',o.wall,o.at,o.width));L.windows.forEach(o=>put('window',o.wall,o.at,o.len));}return out;}
async function v3read(pid,floor,again){
  const id=pid+'.'+floor;if(V3.busy[id]) return;V3.busy[id]='Measuring the walls';delete V3.err[id];
  const get=()=>{const p=v3proj(pid);return p&&{p,plan:p.plans.find(x=>x.floor===floor)};};let failed='';
  try{
    const mod=await v3load();let {p,plan}=get();const src=v3srcOf(p,plan),pic=plan.asset||plan.local,rooms=p.rooms.filter(r=>r.floor===floor&&r.box).map(clone);
    const blob=await planBlob(plan),grey=await mod.greyOf(blob);let rd=p.d3.rd&&p.d3.rd['f'+floor];rd=rd&&rd.pic===pic&&!again?JSON.parse(rd.j):null;
    if(!rd&&sample){V3.busy[id]='Claude is reading the walls, doors and furniture. This can take a minute or two.';render();
      try{const lim=await sample.limits().catch(()=>null);if(!lim||!lim.images) throw new Error('no images');rd=v3clean(await sample.json(V3_PROMPT(rooms),{images:[blob],modelTier:'complex'}));if(!rd.openings.length) rd=null;}
      catch(e){failed=e&&e.code==='not_granted'?'Claude access was not allowed for this app.':e&&e.code==='rate_limited'?'Claude is busy just now.':'Claude could not read this plan.';}}
    V3.busy[id]='Building the walls';render();await new Promise(r=>setTimeout(r,30));
    let est=!rd||!rd.clear;const use=rd||{levels:[],openings:v3guess(rooms,plan),furniture:[],clear:false};let ms=mod.floorsOf(grey,rooms,use,est);
    if(!est){const miss=ms.reduce((s,m)=>s+(Array.isArray(m.missed)?m.missed.length:m.missed||0),0);if(miss>rd.openings.length*0.45){est=true;ms=mod.floorsOf(grey,rooms,use,true);}}
    if(!ms.length) throw new Error('No room outlines on this floor. Draw the spaces on the plan first.');
    const strs=ms.map(mod.pack);
    ({p,plan}=get()||{});if(!p||!p.d3||!plan) return;if(v3srcOf(p,plan)!==src) return; // the plan changed meanwhile; the next pass reads the new one
    p.d3.fl=p.d3.fl||{};p.d3.rd=p.d3.rd||{};if(rd) p.d3.rd['f'+floor]={pic,j:JSON.stringify(rd)};p.d3.fl['f'+floor]={src,est,m:strs,...(rd?{}:{guess:true})};
    const fl=v3floors(p);fl.forEach((q,i)=>{if(q.plan.floor===floor) v3layouts(p,v3model(p,i),est,true);});
    if(again){S.lastAction='read the plan again';}else S.lastAction='__auto';saveProject(p);
    if(failed) toast(failed+' Simple rooms were built from the sizes. You can correct them or read again.');
  }catch(e){console.error(e);V3.err[id]=e&&e.message||'The plan could not be opened.';}
  finally{delete V3.busy[id];render();}
}
// called on every draw: anything confirmed but not read yet is read, one floor at a time
function v3ensure(p){if(!is3(p)||p.zonesConfirmed!==true||Object.keys(V3.busy).some(k=>k.startsWith(p.id+'.'))) return;
  for(const plan of p.plans){if(!planSrc(plan)||!p.rooms.some(r=>r.floor===plan.floor&&r.box)) continue;const id=p.id+'.'+plan.floor,f=p.d3.fl&&p.d3.fl['f'+plan.floor];if(V3.err[id]||(f&&f.src===v3srcOf(p,plan))) continue;setTimeout(()=>v3read(p.id,plan.floor),0);return;}}
const v3busyText=p=>{const k=Object.keys(V3.busy).find(k=>k.startsWith(p.id+'.'));return k?V3.busy[k]:'';};

// ---------- the one 3D canvas: it moves to whichever page shows it ----------
function v3park(){let e=$('#v3park');if(!e){e=document.createElement('div');e.id='v3park';e.setAttribute('aria-hidden','true');document.body.appendChild(e);}return e;}
function v3home(){if(V3.home) return Promise.resolve(V3.home);if(!V3.homeP) V3.homeP=(async()=>{const mod=await v3load(),c=document.createElement('canvas'),pins=document.createElement('div'),bar=document.createElement('div');c.className='v3-canvas';pins.className='v3-pins';bar.className='v3-bar';v3park().append(c);
    const G=await mod.makeHome(c,{onProgress:t=>{const e=$('#v3load');if(e) e.textContent=t;}});c.addEventListener('webglcontextlost',e=>{e.preventDefault();V3.noGL=true;V3.home=null;V3.homeP=null;c.remove();render();});
    G.setInset(14,54);G.onFrame=v3lay;V3.el={c,pins,bar};V3.shown=V3.devs=V3.foc=null;V3.home=G;v3gestures(c,pins);return G;})().catch(e=>{console.error(e);V3.homeP=null;if(!V3.noMod) V3.noGL=true;render();throw e;});return V3.homeP;}
function v3unmount(){if(V3.home&&V3.el.c.parentElement!==v3park()) v3park().append(V3.el.c);}
const v3step=()=>stepNow(P());
function v3after(){const p=P();if(S.screen!=='project'||!is3(p)||!S.settings||!S.catalog){v3unmount();return;}
  if(S.present) V3.s.fix=false,V3.s.move=false;v3ensure(p);const slot=$('#v3view');if(!slot||V3.making){v3unmount();return;}
  if(!V3.home){v3home().then(()=>v3after()).catch(()=>{});return;}
  slot.prepend(V3.el.c);slot.append(V3.el.pins,V3.el.bar);const l=$('#v3load');if(l) l.remove();V3.home.size();v3scene(p);V3.el.c.classList.add('on');if(V3.s.fix) v3drawPlan();}
function v3fresh(m,p){const s=V3.s;Object.assign(s,{rooms:{},curtains:{},tv:{},strip:{},time:'evening',door:false,locked:true,dev:null});v3lights(m,true);for(const r of m.rooms) s.curtains[r.id]=1;}
const v3dim=rid=>((V3.items||{})[rid]||[]).some(i=>i.code==='L');
function v3lights(m,on,level=.85,w=.25){for(const r of m.rooms) V3.s.rooms[r.id]={on:on&&(!V3.mod.isOut(r.type)||r.type==='Balcony'),level:v3dim(r.id)?level:1,warm:v3dim(r.id)?w:.35};}
const v3tier=p=>tiersOn(p).includes(S.tier)?S.tier:tiersOn(p)[0];
function v3devices(p,m,its){return V3.mod.devicesOf(m,its,Object.fromEntries(p.rooms.map(r=>[r.id,r.pos||{}])),Object.fromEntries(p.rooms.map(r=>[r.id,r.lights])),{place:placeDevices,room:id=>p.rooms.find(r=>r.id===id),layout:id=>(p.rooms.find(r=>r.id===id)||{}).layout});}
// brings the canvas in line with the project; nothing happens where nothing changed
function v3scene(p){const G=V3.home,s=V3.s,step=v3step();const fl=v3floors(p);if(s.pid!==p.id){s.pid=p.id;s.fl=0;s.room=-1;s.fix=false;s.move=false;s.dev=null;V3.f={tool:'',sel:null,drag:null};V3.foc=null;V3.stateFor=null;}
  if(step==='rooms'){const w=v3where(p,S.sel);if(w){if(s.fl!==w[0]||s.room!==w[1]) s.dev=null;[s.fl,s.room]=w;}}else if(V3.lastStep==='rooms') s.room=-1;V3.lastStep=step;
  if(s.fl>=fl.length) s.fl=0;const m=v3model(p,s.fl);if(!m) return;if(s.room>=m.rooms.length) s.room=-1;const tier=v3tier(p),fk=p.id+'.'+s.fl;V3.items=v3items(p,tier);
  if(V3.stateFor!==fk){V3.stateFor=fk;v3fresh(m,p);}for(const r of m.rooms) if(!s.rooms[r.id]){s.rooms[r.id]={on:true,level:1,warm:.35};s.curtains[r.id]=1;}else if(!v3dim(r.id)) Object.assign(s.rooms[r.id],{level:1,warm:.35});
  const shown=fk+V3.cache[p.id+'.'+fl[s.fl].plan.floor+'.'+fl[s.fl].lv].types+fl[s.fl].str,built=V3.shown!==shown;if(built){V3.mod.kitchens(m);G.setFocus(-1);V3.foc=V3.foc&&'';G.build(m,m.furniture);V3.shown=shown;}
  const dk=v3hash(shown+tier+v3itemSig(V3.items)+v3pos(p)+p.rooms.map(r=>r.bedside||0));if(built||V3.devs!==dk){v3setDev(p,m);V3.devs=dk;}G.setState(s);
  const foc=fk+step+s.room+s.fix;if(V3.foc!==foc){const jump=V3.foc===null;V3.foc=foc;if(s.fix) s.top=false;G.setPlan(!!s.top);G.setFocus(s.room);if(s.room>=0) G.V.az=v3near(G.V.az,G.bestSide(s.room));}v3pins();v3bar();v3side();}
function v3setDev(p,m){V3.D=v3devices(p,m,V3.items);V3.home.setDevices(V3.D.list,V3.D.lamps,V3.D.curtains,V3.D.strips);}
const v3near=(a,b)=>{while(b-a>Math.PI) b-=Math.PI*2;while(a-b>Math.PI) b+=Math.PI*2;return b;};
const v3m=()=>P()?v3model(P(),V3.s.fl):null;
const v3col=d=>/^S\d$/.test(d.code)||d.code==='R'?ZC.switch:ZC[d.area]||ZC.other;const v3code=d=>d.code==='•'?'◦':d.code;
const v3see=()=>!!V3.s.see[v3step()]&&V3.s.room>=0&&!V3.s.fix;

// ---------- markers on the view ----------
let v3tags=[];
function v3pins(){const G=V3.home,o=V3.el.pins,s=V3.s;o.textContent='';v3tags=[];const see=v3see();G.showDevices(see);if(see) G.devices.forEach((d,i)=>{if(d.room!==s.room||d.code==='TR'||d.code==='RGB') return;const e=document.createElement('button');e.className=`v3-pin ${d.code==='L'?'L':''} ${s.dev===i?'on':''} ${d.moved?'moved':''}`;e.style.background=v3col(d);e.textContent=v3code(d);e.title=cleanName(d.name);e.setAttribute('aria-label',cleanName(d.name));e.dataset.pin=i;o.append(e);v3tags.push([e,()=>G.seen(d.p)]);});v3lay();}
function v3lay(){if(!V3.el||!v3tags.length) return;const W=V3.el.pins.clientWidth,H=V3.el.pins.clientHeight,put=[];for(const [e,at] of v3tags){let [x,y]=V3.home.project(at());const w=e.offsetWidth,h=e.offsetHeight,L=e.classList.contains('L');x=Math.round(x-w/2);y=Math.round(y-h/2);
  if(!L){for(let t=0;t<14;t++){const c=put.find(q=>x<q[2]+3&&x+w>q[0]-3&&y<q[3]+3&&y+h>q[1]-3);if(!c) break;y=y+h/2>(c[1]+c[3])/2?c[3]+4:c[1]-h-4;}put.push([x,y,x+w,y+h]);}
  e.style.transform=`translate(${x}px,${y}px)`;e.style.visibility=x<-w||y<-h||x>W||y>H?'hidden':'';}}
function v3bar(){const p=P(),s=V3.s,m=v3m();if(!V3.el||!m) return;const r=m.rooms[s.room],moved=r&&Object.keys((p.rooms.find(x=>x.id===r.id)||{}).pos||{}).length;
  V3.el.bar.innerHTML=s.fix?'':`<button class="btn sm" data-v3="zoom" data-a=".84" aria-label="Zoom in">+</button><button class="btn sm" data-v3="zoom" data-a="1.19" aria-label="Zoom out">−</button><button class="btn sm ${s.top?'on':''}" data-v3="top" aria-pressed="${!!s.top}">From above</button>${v3see()?`<button class="btn sm v3own ${s.move?'on':''}" data-v3="move" aria-pressed="${s.move}">Move devices</button>${moved?'<button class="btn sm v3own" data-v3="unmove">Put them back</button>':''}`:''}<span id="v3say" role="status" class="v3-say"></span>`;V3.el.pins.classList.toggle('move',!!s.move);}
let v3sayT;const v3say=t=>{const e=$('#v3say');if(!e||!t) return;e.textContent=t;clearTimeout(v3sayT);v3sayT=setTimeout(()=>{const x=$('#v3say');if(x) x.textContent='';},5000);};

// ---------- the panel beside the view ----------
function v3group(p,rid){const m=v3m(),n=m.rooms.findIndex(r=>r.id===rid),first={};V3.D.list.forEach((d,i)=>{if(d.room===n&&first[d.name]===undefined) first[d.name]=i;});return ((V3.items||{})[rid]||[]).map(i=>({name:cleanName(i.item),code:v3code(i),color:v3col(i),qty:i.qty,first:first[i.item],where:(V3.D.notes[rid]||{})[i.item]||''}));}
const v3count=rid=>((V3.items||{})[rid]||[]).reduce((q,i)=>q+(i.code==='TR'?0:i.qty),0);
const v3ft=c=>{const v=Math.round(c*V3.mod.CELL*12),f=Math.floor(v/12);return `${f}'${v%12?v%12+'"':''}`;};
const v3size=(p,m,n)=>{const r=m.rooms[n],d=(p.rooms.find(q=>q.id===r.id)||{}).dims;return d&&/[x×]/.test(d)?`${d}, as marked on the plan`:`${v3ft(r.b[2]-r.b[0])} × ${v3ft(r.b[3]-r.b[1])}, measured from the plan`;};
const V3_SCENES={
  morning:['Good morning',(m)=>{const s=V3.s;s.time='morning';v3lights(m,false);for(const r of m.rooms){s.curtains[r.id]=1;s.tv[r.id]=false;s.strip[r.id]=null;if(r.type==='Kitchen') s.rooms[r.id]={on:true,level:.8,warm:.7};}return 'Curtains open, kitchen on.';}],
  movie:['Movie',(m)=>{const s=V3.s,n=[m.rooms.findIndex(r=>r.type==='Den / Theatre'),m.rooms.findIndex(r=>r.type==='Living')].find(i=>i>=0);s.time='evening';v3lights(m,false);if(n===undefined) return 'There is no living room or theatre on this floor.';const r=m.rooms[n];s.curtains[r.id]=0;s.tv[r.id]=true;if(((V3.items||{})[r.id]||[]).some(i=>i.code==='RGB')) s.strip[r.id]={on:true,color:'#d8437a'};s.rooms[r.id]={on:v3dim(r.id),level:.14,warm:0};s.room=n;return v3dim(r.id)?`${r.name}: lights to 14%, curtains closed.`:`${r.name}: lights off. This package does not dim them.`;}],
  away:['Leaving home',(m)=>{const s=V3.s;s.time='day';v3lights(m,false);for(const r of m.rooms){s.curtains[r.id]=0;s.tv[r.id]=false;s.strip[r.id]=null;}s.locked=true;s.door=false;return 'Everything off, curtains closed, door locked.';}],
  night:['Good night',(m)=>{const s=V3.s;s.time='night';v3lights(m,false);for(const r of m.rooms){s.curtains[r.id]=0;s.tv[r.id]=false;s.strip[r.id]=null;if(r.type==='Corridor/Stairs'&&v3dim(r.id)) s.rooms[r.id]={on:true,level:.2,warm:0};}return 'Curtains closed; passages stay at 20% where lights dim.';}]};
const v3b=(k,label,on,a,cls)=>`<button class="btn sm ${on?'on':''} ${cls||''}" data-v3="${k}" ${a!==undefined?`data-a="${a}"`:''} ${on===undefined?'':`aria-pressed="${!!on}"`}>${label}</button>`;
function v3sideHTML(p){const m=v3m(),s=V3.s,step=v3step();if(!m||!V3.D) return '';
  const packs=`<div class="seg v3-packs" role="group" aria-label="Package">${tiersOn(p).map(k=>`<button data-act="tier" data-t="${k}" class="${v3tier(p)===k?'on':''}" aria-pressed="${v3tier(p)===k}">${esc(TIER_META[k].name)}</button>`).join('')}</div>`;
  if(s.room<0) return `<h3>Package</h3>${packs}<h3>Rooms</h3><ul class="v3-rl">${m.rooms.map((r,i)=>r.cells>60?`<li><button data-v3="room" data-a="${i}" data-hint="${i}"><span>${esc(r.name)}</span><em>${v3count(r.id)||''}</em></button></li>`:'').join('')}</ul><p class="muted">The number is devices in ${esc(TIER_META[v3tier(p)].name)}.</p>
    <h3>Scenes</h3><div class="v3-pills">${Object.entries(V3_SCENES).map(([k,q])=>v3b('scene',q[0],undefined,k)).join('')}${v3b('all',`All lights ${Object.values(s.rooms).some(r=>r.on)?'off':'on'}`)}</div>
    <h3>Time of day</h3><div class="seg v3-time">${['morning','day','evening','night'].map(t=>`<button data-v3="time" data-a="${t}" class="${s.time===t?'on':''}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('')}</div>`;
  const r=m.rooms[s.room],w=s.rooms[r.id],g=v3group(p,r.id),cu=V3.D.curtains.includes(s.room),tv=m.furniture.some(f=>f.room===s.room&&(f.kind==='tv'||f.kind==='screen')),st=V3.D.strips.includes(s.room),lock=g.some(i=>i.code==='LK'),dim=v3dim(r.id);
  return `${step==='view3d'?`${v3b('room','Whole home',undefined,-1)}<h2>${esc(r.name)}</h2><p class="muted">${esc(v3size(p,m,s.room))}</p>${packs}`:`<p class="muted">${esc(v3size(p,m,s.room))}</p>`}
   <div class="v3-opts"><label class="switch"><input type="checkbox" data-v3c="see" ${s.see[step]?'checked':''}>Show devices</label><label class="switch"><input type="checkbox" data-v3c="solo" ${s.solo?'checked':''}>Light only this room</label></div>
   <h3>Try it</h3><div class="v3-pills">${v3b('light','Lights',w.on)}${cu?v3b('curtain',s.curtains[r.id]<.5?'Open curtains':'Close curtains'):''}${tv?v3b('tv','TV',!!s.tv[r.id]):''}${st?v3b('strip','Strip light',!!(s.strip[r.id]&&s.strip[r.id].on)):''}${lock?v3b('lock',s.locked?'Unlock door':'Lock door'):''}</div>
   ${dim?`<label class="v3-ctl"><span>Brightness<b id="v3olv">${Math.round(w.level*100)}%</b></span><input type="range" data-v3r="level" min="5" max="100" value="${Math.round(w.level*100)}"></label><label class="v3-ctl"><span>Colour<b id="v3owm">${Math.round((2700+w.warm*3300)/100)*100} K</b></span><input type="range" data-v3r="warm" min="0" max="100" value="${Math.round(w.warm*100)}"></label>`:''}
   ${step==='view3d'?`<h3>Devices in ${esc(TIER_META[v3tier(p)].name)}</h3>${g.length?`<ul class="v3-dl">${g.map(i=>`<li><button data-v3="dev" data-a="${i.first===undefined?'':i.first}" class="${s.dev!==null&&V3.D.list[s.dev]&&cleanName(V3.D.list[s.dev].name)===i.name?'on':''}"><span class="zmark" style="background:${i.color}">${esc(i.code)}</span><span>${esc(i.name)}<small>${esc(i.where)}</small></span><em>${i.qty}</em></button></li>`).join('')}</ul>`:'<p class="muted">This space is not in the quote.</p>'}`:''}`;}
function v3side(){const e=$('#v3side');if(!e) return;const y=e.scrollTop,a=document.activeElement,k=a&&e.contains(a)?[a.dataset.v3,a.dataset.a,a.dataset.v3c]:null;e.innerHTML=v3sideHTML(P());e.scrollTop=y;if(k){const b=[...e.querySelectorAll('button,input')].find(x=>x.dataset.v3===k[0]&&x.dataset.a===k[1]&&x.dataset.v3c===k[2]);if(b) b.focus({preventScroll:true});}}
const v3actions=p=>v3ready(p)&&V3.mod&&!V3.noGL?`<button class="btn v3own ${V3.s.fix?'dark':''}" data-v3="fix">${V3.s.fix?'Done correcting':'Correct the plan'}</button>`:'';
const v3viewHTML=()=>'<div class="v3-view" id="v3view"><p class="v3-load" id="v3load" role="status">Opening the 3D view</p></div>';

// ---------- the 3D view step ----------
function v3status(p){const busy=v3busyText(p);if(busy) return `<div class="card v3-wait"><div class="busy"><span class="spin"></span>${esc(busy)}</div><p class="muted">You can carry on with the other steps. The 3D view opens here when it is ready.</p></div>`;
  const e=p.plans.map(x=>V3.err[p.id+'.'+x.floor]).find(Boolean);if(e) return `<div class="warnbox">${esc(e)} <button class="btn sm" data-v3="retry">Try again</button></div>`;return '';}
function view3dStep(p){
  if(p.zonesConfirmed!==true) return `<div class="empty"><h3>Confirm the spaces first</h3><p>The 3D view is built from the plan and the spaces you confirm on it.</p><button class="btn dark" data-ui="step" data-k="zones">Go to spaces</button></div>`;
  if(!p.plans.some(x=>planSrc(x))||!p.rooms.some(r=>r.box)) return `<div class="empty"><h3>No plan to build from</h3><p>Upload the floor plan and mark the spaces on it. The quote works without it.</p><button class="btn dark" data-ui="step" data-k="zones">Go to plan and spaces</button></div>`;
  const st=v3status(p);if(!v3ready(p)) return st||'<div class="busy"><span class="spin"></span>Opening the plan</div>';
  if(!V3.mod){v3load().then(render).catch(()=>{});return '<div class="busy"><span class="spin"></span>Loading the 3D view</div>';}
  if(V3.noGL) return `${st}<div class="warnbox">This device could not open the 3D view. The room layouts show the flat drawings instead, and the PDF uses them too. <button class="btn sm" data-v3="again">Try 3D again</button></div>`;
  const s=V3.s,fl=v3floors(p),i=s.pid===p.id&&s.fl<fl.length?s.fl:0,q=fl[i],fix=s.fix&&!S.present;
  return `${st}<div class="v3-top">${fl.length>1?`<div class="seg" role="group" aria-label="Floor">${fl.map((f,k)=>`<button data-v3="floor" data-a="${k}" class="${k===i?'on':''}">${esc(f.label)}</button>`).join('')}</div>`:''}<span class="v3-sp"></span>${q.est?'<span class="chip gold">Estimated</span>':''}</div>
   ${q.est?`<div class="warnbox v3own">The walls were not read from this plan, so the rooms are simple boxes from their sizes. Correct the walls, doors and windows before you approve.${sample?' <button class="btn sm" data-v3="reread">Read the plan again</button>':''}</div>`:''}
   ${fix?v3fixHTML(p):`<div class="v3-p">${v3viewHTML()}<aside class="v3-side" id="v3side"></aside></div>`}<p class="muted">${V3_NOTE}</p>`;}

// ---------- room layouts step: the 3D room where the flat drawing used to be ----------
const v3can=(p,room)=>is3(p)&&V3.mod&&!V3.noGL&&v3ready(p)&&!!v3where(p,room.id);
function room3D(p,room){if(!is3(p)) return '';if(v3ready(p)&&!V3.mod){v3load().then(render).catch(()=>{});return '';}if(V3.s.flat||!v3can(p,room)) return v3ready(p)?'':(v3status(p)||'');return `<div class="v3-p">${v3viewHTML()}<aside class="v3-side" id="v3side"></aside></div>`;}
const view3Switch=(p,room)=>`${room.layout&&room.layout.est?'<span class="chip gold">Estimated</span>':''}${v3can(p,room)?`<button class="btn sm" data-v3="flat">${V3.s.flat?'Show in 3D':'Show flat drawing'}</button>`:''}`;

// ---------- corrections ----------
const V3_OPN={door:'Door',window:'Window',slider:'Glass door',open:'Open gap'},V3_OPC={door:'#c2372c',window:'#2c7be5',slider:'#0e9bb0',open:'#3d7a52'};
function v3fixHTML(p){const t=V3.f.tool,K=V3.mod.KINDS;return `<div class="card v3-fixcard"><div class="v3-tools">${[['','Select'],['door','Add door'],['window','Add window'],['wall','Draw wall'],['erase','Erase']].map(([k,n])=>`<button class="btn sm ${t===k?'on':''}" data-v3="tool" data-a="${k}">${n}</button>`).join('')}<select class="btn sm" data-v3s="add" aria-label="Add furniture"><option value="">Add furniture</option>${Object.entries(K).map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select><span class="v3-sp"></span><button class="btn sm" data-wf="undo">Undo</button><button class="btn sm" data-v3="restart">Start again</button></div>
   <div class="v3-fix"><div><div class="v3-plan" id="v3plan"></div><div id="v3sel" class="v3-sel"></div></div><div class="v3-p one">${v3viewHTML()}</div></div></div>`;}
function v3drawPlan(){const el=$('#v3plan'),p=P(),m=v3m();if(!el||!m) return;const F=V3.f,q=v3floors(p)[V3.s.fl],c=m.crop,u=V3.mod.CELL,W=m.nx*u,H=m.nz*u,k=u/m.px,R=o=>o.axis==='x'?[o.a,o.t0,o.b,o.t1]:[o.t0,o.a,o.t1,o.b];
  const cv=document.createElement('canvas');cv.width=m.nx;cv.height=m.nz;const x=cv.getContext('2d'),im=x.createImageData(m.nx,m.nz);for(let i=0;i<m.nx*m.nz;i++) if(m.wall[i]) im.data.set([21,20,19,190],i*4);x.putImageData(im,0,0);
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="The plan, for correcting"><image href="${planSrc(q.plan)}" x="${-c.x*k}" y="${-c.y*k}" width="${q.plan.w*k}" height="${q.plan.h*k}" opacity=".45"/><image href="${cv.toDataURL()}" width="${W}" height="${H}" style="image-rendering:pixelated"/>
   ${m.furniture.map((f,i)=>{const [a,b,e,d]=f.box,X=(a+e)/2,Y=(b+d)/2,z={s:[0,1],n:[0,-1],e:[1,0],w:[-1,0]}[f.face]||[0,1],on=F.sel&&F.sel.f===f;return `<g class="v3-hit" data-f="${i}"><rect x="${a}" y="${b}" width="${e-a}" height="${d-b}" rx=".25" fill="${on?'#cfa765':'#f1e5d1'}" fill-opacity=".82" stroke="${on?'#151413':'#9c7438'}" stroke-width=".1" ${f.assumed?'stroke-dasharray=".4 .3"':''}/><line x1="${X}" y1="${Y}" x2="${X+z[0]*.9}" y2="${Y+z[1]*.9}" stroke="#151413" stroke-width=".12"/><circle cx="${X+z[0]*.9}" cy="${Y+z[1]*.9}" r=".16"/></g>`;}).join('')}
   ${m.ops.map((o,i)=>{const r=R(o).map(v=>v*u),on=F.sel&&F.sel.o===o;return `<rect class="v3-hit" data-o="${i}" x="${r[0]-.15}" y="${r[1]-.15}" width="${r[2]-r[0]+.3}" height="${r[3]-r[1]+.3}" fill="${V3_OPC[o.type]}" fill-opacity=".85" stroke="${on?'#151413':'none'}" stroke-width=".2"/>`;}).join('')}
   ${F.drag&&F.drag.line?`<rect x="${Math.min(F.drag.x0,F.drag.x1)}" y="${Math.min(F.drag.y0,F.drag.y1)}" width="${Math.abs(F.drag.x1-F.drag.x0)||.3}" height="${Math.abs(F.drag.y1-F.drag.y0)||.3}" fill="${F.tool==='erase'?'#c2372c':'#151413'}" fill-opacity=".4"/>`:''}</svg>`;
  const s=F.sel,K=V3.mod.KINDS,miss=+m.missed||0;$('#v3sel').innerHTML=s&&s.o?`<div class="v3-pills"><div class="seg">${Object.entries(V3_OPN).map(([t,n])=>`<button data-v3="otype" data-a="${t}" class="${s.o.type===t?'on':''}">${n}</button>`).join('')}</div>${v3b('owide','Narrower',undefined,-2)}${v3b('owide','Wider',undefined,2)}${s.o.type==='door'?v3b('omain','Main door',!!s.o.main):''}${v3b('del','Remove',undefined,undefined,'danger')}</div>`
   :s&&s.f?`<div class="v3-pills"><select class="btn sm" data-v3s="kind" aria-label="Type of furniture">${Object.entries(K).map(([t,n])=>`<option value="${t}" ${s.f.kind===t?'selected':''}>${n}</option>`).join('')}</select>${v3b('turn','Turn')}${v3b('fsize','Bigger',undefined,1.1)}${v3b('fsize','Smaller',undefined,.9)}${v3b('del','Remove',undefined,undefined,'danger')}</div>`
   :`<p class="muted">${F.say||{'':'Choose a door, window or piece of furniture to change it, or drag it. Dashed furniture was added by the app, not drawn on the plan.'+(miss?` ${miss===1?'One door or window':miss+' doors and windows'} on this plan could not be matched to a wall. Add ${miss===1?'it':'them'} by hand.`:''),door:'Tap a wall where the door goes.',window:'Tap a wall where the window goes.',wall:'Drag along the line of the wall.',erase:'Drag a box over the wall to remove.'}[F.tool]}</p>`;}
let v3chT;function v3changed(label){const p=P(),m=v3m();V3.f.say='';V3.mod.EDIT.done(m);v3commit(p,V3.s.fl,label);v3drawPlan();clearTimeout(v3chT);v3chT=setTimeout(render,60);}
const v3at=e=>{const s=$('#v3plan svg').getBoundingClientRect(),m=v3m();return [(e.clientX-s.left)/s.width*m.nx*V3.mod.CELL,(e.clientY-s.top)/s.height*m.nz*V3.mod.CELL];};
const v3tool=t=>{V3.f.tool=t;document.querySelectorAll('[data-v3="tool"]').forEach(b=>b.classList.toggle('on',b.dataset.a===t));};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#v3plan')) return;e.preventDefault();const F=V3.f,m=v3m(),[x,y]=v3at(e);F.say='';
  if(F.tool==='door'||F.tool==='window'){const t=F.tool,o=V3.mod.EDIT.add(m,x,y,t);if(o){F.sel={o};v3tool('');v3changed('add '+t);}else{F.say='There is no room for one there. Tap closer to a longer stretch of wall.';v3drawPlan();}return;}
  if(F.tool){F.drag={line:true,x0:x,y0:y,x1:x,y1:y};return;}
  const o=e.target.closest('[data-o]'),f=e.target.closest('[data-f]');F.sel=o?{o:m.ops[+o.dataset.o]}:f?{f:m.furniture[+f.dataset.f]}:null;if(F.sel) F.drag={x0:x,y0:y,from:F.sel.o?[F.sel.o.a,F.sel.o.b]:F.sel.f.box.slice(),moved:false};v3drawPlan();});
document.addEventListener('pointermove',e=>{const F=V3.f,d=F.drag;if(!d||!$('#v3plan svg')) return;const [x,y]=v3at(e);if(d.line){d.x1=x;d.y1=y;if(F.tool==='wall') Math.abs(x-d.x0)>Math.abs(y-d.y0)?(d.y1=d.y0):(d.x1=d.x0);v3drawPlan();return;}
  if(!F.sel) return;const dx=x-d.x0,dy=y-d.y0;if(!d.moved&&Math.hypot(dx,dy)<.3) return;d.moved=true;if(F.sel.o){const v=Math.round((F.sel.o.axis==='x'?dx:dy)/V3.mod.CELL);V3.mod.EDIT.slide(v3m(),F.sel.o,d.from[0]+v,d.from[1]+v);}else{F.sel.f.box=[d.from[0]+dx,d.from[1]+dy,d.from[2]+dx,d.from[3]+dy];F.sel.f.assumed=false;}v3drawPlan();});
document.addEventListener('pointerup',()=>{const F=V3.f,d=F.drag;F.drag=null;if(!d||!v3m()) return;const E=V3.mod.EDIT;if(d.line){const ok=F.tool==='wall'?E.wall(v3m(),d.x0,d.y0,d.x1,d.y1):(E.erase(v3m(),d.x0,d.y0,d.x1,d.y1),true);if(ok) v3changed(F.tool==='wall'?'draw a wall':'erase a wall');else v3drawPlan();}else if(d.moved) v3changed(F.sel&&F.sel.o?'move '+V3_OPN[F.sel.o.type].toLowerCase():'move furniture');});
document.addEventListener('pointercancel',()=>{if(V3.f.drag){V3.f.drag=null;v3drawPlan();}});

// ---------- turning the model, tapping a room, dragging a device ----------
function v3gestures(c,pins){const T=new Map(),G=()=>V3.home,s=V3.s,zoom=k=>{G().V.zoom=Math.min(1.8,Math.max(.35,G().V.zoom*k));G().kick();};let moved=0,pinch=0;
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);T.set(e.pointerId,[e.clientX,e.clientY]);moved=0;pinch=0;};
  c.onpointermove=e=>{const p=T.get(e.pointerId);if(!p){if(e.pointerType==='mouse'&&s.room<0&&!s.fix&&v3m()){const v=c.getBoundingClientRect(),n=G().pick(e.clientX-v.left,e.clientY-v.top);G().hint(n);document.querySelectorAll('.v3-rl button').forEach(x=>x.classList.toggle('hot',+x.dataset.a===n));}return;}
    const dx=e.clientX-p[0],dy=e.clientY-p[1];T.set(e.pointerId,[e.clientX,e.clientY]);moved+=Math.abs(dx)+Math.abs(dy);if(T.size===2){const [a,b]=[...T.values()],q=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch) zoom(pinch/q);pinch=q;}else if(moved>4){G().turn();G().V.az-=dx*.006;if(e.pointerType==='mouse') G().V.el=Math.min(1.4,Math.max(.5,G().V.el+dy*.004));}G().kick();};
  c.onpointerup=e=>{if(!T.delete(e.pointerId)) return;if(moved<6&&v3step()==='view3d'&&!s.fix){const b=c.getBoundingClientRect(),n=G().pick(e.clientX-b.left,e.clientY-b.top);if(n>=0&&n!==s.room){s.room=n;s.dev=null;v3scene(P());}}};c.onpointercancel=e=>T.delete(e.pointerId);
  c.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey) return;e.preventDefault();zoom(1+e.deltaY*.004);},{passive:false});
  let dr=null;const room=()=>P().rooms.find(r=>r.id===G().devices[dr.i].rid);
  const settle=()=>{const p=P(),m=v3m(),r=room(),b=m.rooms[G().devices[dr.i].room].b.map(q=>q*V3.mod.CELL);v3setDev(p,m);const q=G().devices[dr.i],[X,Y]=G().feet(q.p);if(q.nrm) r.pos[q.key]={x:Math.min(1,Math.max(0,(X-b[0])/(b[2]-b[0]))),y:Math.min(1,Math.max(0,(Y-b[1])/(b[3]-b[1])))};v3pins();};
  pins.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-pin]');if(!b||!s.move) return;e.preventDefault();dr={i:+b.dataset.pin,t:0};s.dev=dr.i;pins.setPointerCapture(e.pointerId);});
  pins.addEventListener('pointermove',e=>{if(!dr) return;const v=pins.getBoundingClientRect(),d=G().devices[dr.i],[x,y]=G().flat(e.clientX-v.left,e.clientY-v.top,d.p[1]),b=v3m().rooms[d.room].b.map(q=>q*V3.mod.CELL),r=room(),f=(v,a,z)=>Math.min(.98,Math.max(.02,(v-a)/(z-a)));r.pos=r.pos||{};r.pos[d.key]={x:f(x,b[0],b[2]),y:f(y,b[1],b[3])};dr.go=true;const now=performance.now();if(now-dr.t<70) return;dr.t=now;settle();});
  const end=()=>{if(!dr) return;if(dr.go){settle();S.lastAction='move '+cleanName(G().devices[dr.i].name).replace(/^Aqara /,'');dr=null;saveProject(P());render();}else dr=null;};pins.addEventListener('pointerup',end);pins.addEventListener('pointercancel',end);}

// ---------- actions ----------
document.addEventListener('click',e=>{const pin=e.target.closest('.v3-pin');if(pin){if(!V3.s.move){V3.s.dev=+pin.dataset.pin;v3pins();v3side();const o=$('.v3-dl .on');if(o) o.scrollIntoView({block:'nearest'});}return;}
  const b=e.target.closest('[data-v3]');if(!b) return;e.preventDefault();const p=P();if(!p) return;const k=b.dataset.v3,a=b.dataset.a,s=V3.s,G=V3.home,m=v3m(),r=m&&m.rooms[s.room],w=r&&s.rooms[r.id],F=V3.f,upd=()=>{G.setState(s);v3side();};
  switch(k){
   case 'seen': S.lastAction='__auto';p.d3.seen=true;saveProject(p);goStep('rooms');break;
   case 'retry': V3.err={};render();break;
   case 'again': V3.noGL=false;render();break;
   case 'reread': for(const x of p.plans) if(p.d3.fl['f'+x.floor]&&p.d3.fl['f'+x.floor].est) v3read(p.id,x.floor,true);render();break;
   case 'floor': s.fl=+a;s.room=-1;s.pid=p.id;s.dev=null;F.sel=null;render();break;
   case 'flat': s.flat=!s.flat;render();break;
   case 'fix': s.fix=!s.fix;s.room=-1;F.sel=null;F.tool='';render();break;
   case 'room': s.room=+a;s.dev=null;v3scene(p);break;
   case 'scene':{const t=V3_SCENES[a][1](m);v3scene(p);v3say(t);break;}
   case 'all': v3lights(m,!Object.values(s.rooms).some(x=>x.on));upd();break;
   case 'time': s.time=a;upd();break;
   case 'light': w.on=!w.on;upd();break;
   case 'curtain': s.curtains[r.id]=s.curtains[r.id]<.5?1:0;upd();break;
   case 'tv': s.tv[r.id]=!s.tv[r.id];upd();break;
   case 'strip': s.strip[r.id]={on:!(s.strip[r.id]&&s.strip[r.id].on),color:'#d8437a'};upd();break;
   case 'lock': s.locked=!s.locked;s.door=!s.locked;upd();break;
   case 'dev': if(a!==''){s.dev=+a;s.see[v3step()]=true;v3pins();v3bar();v3side();}break;
   case 'zoom': G.V.zoom=Math.min(1.8,Math.max(.35,G.V.zoom*a));G.kick();break;
   case 'top': s.top=!s.top;G.setPlan(s.top);v3bar();break;
   case 'move': s.move=!s.move;v3bar();v3say(s.move?'Drag any marker. Wall devices stick to the nearest wall.':'');break;
   case 'unmove':{const x=p.rooms.find(q=>q.id===r.id);S.lastAction='reset device positions';x.pos={};saveProject(p);render();break;}
   case 'tool': F.sel=null;F.say='';v3tool(a);v3drawPlan();break;
   case 'restart': dialog(`<h3>Start again?</h3><div>This drops your corrections on this floor and goes back to the plan as Claude read it. Undo brings them back.</div><div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" data-v3="restart-go">Start again</button></div>`);break;
   case 'restart-go':{closeDialog();const q=v3floors(p)[s.fl];S.lastAction='start the plan again';delete p.d3.fl['f'+q.plan.floor];saveProject(p);F.sel=null;render();break;}
   case 'otype': F.sel.o.type=a;if(a!=='door') delete F.sel.o.main;v3changed('change an opening');break;
   case 'omain':{const on=!F.sel.o.main;m.ops.forEach(o=>delete o.main);if(on) F.sel.o.main=true;v3changed('set the main door');break;}
   case 'owide':{const o=F.sel.o,d=+a;if(o.b-o.a+d*2<12) break;V3.mod.EDIT.slide(m,o,o.a-d,o.b+d);v3changed('resize an opening');break;}
   case 'del':{const o=F.sel;F.sel=null;o.o?V3.mod.EDIT.remove(m,o.o):m.furniture.splice(m.furniture.indexOf(o.f),1);v3changed(o.o?'remove an opening':'remove furniture');break;}
   case 'turn':{const f=F.sel.f,[x0,y0,x1,y1]=f.box,X=(x0+x1)/2,Y=(y0+y1)/2,q=(x1-x0)/2,h=(y1-y0)/2;f.face={s:'w',w:'n',n:'e',e:'s'}[f.face]||'s';f.box=[X-h,Y-q,X+h,Y+q];f.assumed=false;v3changed('turn furniture');break;}
   case 'fsize':{const f=F.sel.f,[x0,y0,x1,y1]=f.box,X=(x0+x1)/2,Y=(y0+y1)/2,q=(x1-x0)/2*a,h=(y1-y0)/2*a;f.box=[X-q,Y-h,X+q,Y+h];f.assumed=false;v3changed('resize furniture');break;}
   case 'approve': v3approveDialog(p);break;
   case 'approve-go': v3approve(p,a==='1');break;
   case 'unapprove': S.lastAction='back to draft';p.d3.ok=null;saveProject(p);render();break;
   case 'pics': v3makeAsk(p);break;
   case 'pdf-go':{const t=($('#v3tier')||{}).value||v3rec(p);closeDialog();v3pdf(p.id,t,a==='1');break;}
   case 'stop': V3.job++;break;
   case 'sent-again': v3resend(p);break;
   case 'won-pdf': closeDialog();S.step='proposal';render();pdfDialog();break;
  }});
document.addEventListener('change',e=>{const el=e.target,d=el.dataset||{},p=P();if(!p) return;const s=V3.s,F=V3.f,m=(d.v3c||d.v3s)&&v3m();
  if(d.v3c==='see'){s.see[v3step()]=el.checked;if(!el.checked) s.move=false;v3pins();v3bar();}
  if(d.v3c==='solo'){s.solo=el.checked;V3.home.setState(s);}
  if(d.v3c==='confirm'){s.confirm=el.checked?v3planSig(p):'';const b=$('[data-v3="approve"]');if(b) b.disabled=!el.checked;}
  if(d.v3s==='rec'){S.lastAction='package in the pictures';p.d3.rec=el.value;saveProject(p);render();}
  if(d.v3s==='kind'&&F.sel){F.sel.f.kind=el.value;F.sel.f.assumed=false;v3changed('change furniture');}
  if(d.v3s==='add'&&el.value){const k=el.value,[w,h]=V3.mod.SIZE[k],n=m.rooms.reduce((b,r,i)=>r.cells>m.rooms[b].cells?i:b,0),r=m.rooms[n].b.map(v=>v*V3.mod.CELL),X=(r[0]+r[2])/2,Y=(r[1]+r[3])/2,f={kind:k,box:[X-w/2,Y-h/2,X+w/2,Y+h/2],face:'s',room:n};m.furniture.push(f);v3tool('');F.sel={f};el.value='';v3changed('add furniture');toast(`${V3.mod.KINDS[k]} added in ${m.rooms[n].name}. Drag it into place.`);}});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.v3r;if(!k) return;const m=v3m(),r=m&&m.rooms[V3.s.room];if(!r) return;const q=V3.s.rooms[r.id];q[k]=e.target.value/100;q.on=true;if(k==='level') $('#v3olv').textContent=e.target.value+'%';else $('#v3owm').textContent=Math.round((2700+q.warm*3300)/100)*100+' K';const b=$('[data-v3="light"]');if(b) b.classList.add('on');V3.home.setState(V3.s);});
document.addEventListener('pointerover',e=>{if(!V3.home||!e.target.closest) return;const b=e.target.closest('[data-hint]');if(b||e.target.closest('#v3side')) V3.home.hint(b?+b.dataset.hint:-1);});

// ---------- approval ----------
function v3card(p){if(!is3(p)) return '';const st=v3status(p);if(!v3ready(p)) return st;const ok=v3ok(p),sig=v3planSig(p),conf=V3.s.confirm===sig,est=v3floors(p).some(f=>f.est),rec=v3rec(p),sent=p.sent3,stale=sent&&sent.sig!==v3picSig(p,sent.tier),full=p.pics3&&p.pics3.done&&p.pics3.done.full===v3picSig(p,rec);
  const shots=p.pics3?Object.entries(p.pics3.shots).filter(([k,x])=>x.a&&x.t===rec&&x.p===sig):[];
  return `${stale?`<div class="warnbox v3own"><b>The client has v${sent.v}${sent.draft?' (draft)':''}. The plan has changed since.</b> ${ok?'Make a new PDF and send it.':'Approve the plan, then send the new version.'}${sent.pdf&&downloads?` <button class="btn sm" data-v3="sent-again">Download v${sent.v}</button>`:''}</div>`:''}
   <div class="card v3own"><div class="v3-ap"><div><h3>${ok?'Plan approved':'Plan is a draft'}</h3><p class="muted">${ok?(full?'The full set of pictures is ready for the PDF.':'2 to 4 pictures of each room go in the PDF. They are not all made yet.'):`The PDF gets one picture of each room, marked "Draft layout".${p.d3.ok?' Something changed after you approved it.':''}${est?' Part of this plan is estimated.':''}`}</p></div>
    <label class="f inl">Package in the pictures<select data-v3s="rec" ${p.pkg&&stageIdx(p)>=4?'disabled':''}>${tiersOn(p).map(k=>`<option value="${k}" ${k===rec?'selected':''}>${esc(TIER_META[k].name)}</option>`).join('')}</select></label></div>
    ${ok?`<div class="row v3-row">${full||V3.noGL?'':'<button class="btn dark" data-v3="pics">Make the pictures</button>'}<button class="btn" data-v3="unapprove">Back to draft</button></div>`
     :`<label class="chk v3-conf"><input type="checkbox" data-v3c="confirm" ${conf?'checked':''}>I have checked the walls, doors and windows in the 3D view and they are right</label><div class="row v3-row"><button class="btn dark" data-v3="approve" ${conf?'':'disabled'}>Approve the plan</button><button class="btn" data-ui="step" data-k="view3d">Check in 3D</button></div>`}</div>
   ${shots.length?fold('v3pics',`Pictures for the PDF (${shots.length})`,`<div class="v3-shots">${shots.map(([k,x])=>`<figure><img src="/_blob/${esc(x.a)}" alt="" loading="lazy"><figcaption>${esc(k.endsWith(':home')?'Whole home':(p.rooms.find(r=>r.id===k.split(':')[1])||{}).name||'')}</figcaption></figure>`).join('')}</div>`):''}`;}
{const _sb=stepBody;stepBody=function(p,k){const h=_sb(p,k);return k==='proposal'?v3card(p)+h:h;};}
function v3approveDialog(p){const rs=p.rooms.filter(r=>r.include);dialog(`<h3>Approve the plan</h3><div class="sub">These names go on the client's pages. Change any that read oddly, or leave them.</div><div class="v3-names">${rs.map(r=>`<input type="text" data-v3name="${r.id}" value="${esc(r.name)}" aria-label="Name of ${esc(r.name)}">`).join('')}</div>
   <div class="muted">${V3.noGL?'':'The pictures are made next. Keep this page open while that runs. You can stop and finish later, on another device if you like.'}</div><div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn" data-v3="approve-go" data-a="0">Approve, keep names</button><button class="btn pri" data-v3="approve-go" data-a="1">Save names and approve</button></div>`);}
function v3approve(p,names){if(names){const v=[...document.querySelectorAll('[data-v3name]')].map(i=>[i.dataset.v3name,i.value.trim()]),all=p.rooms.map(r=>{const x=v.find(q=>q[0]===r.id);return (x&&x[1]||r.name).toLowerCase();});
    const twice=all.find((n,i)=>all.indexOf(n)!==i);if(twice){toast(`Two spaces are called "${twice}". Give each its own name.`);return;}for(const [id,n] of v){const r=p.rooms.find(x=>x.id===id);if(r&&n) r.name=n;}}
  p.d3.ok={sig:v3planSig(p),at:new Date().toISOString()};S.lastAction='approve the plan';closeDialog();saveProject(p);render();if(!V3.noGL) v3makeAsk(p);}
async function v3makeAsk(p){const r=await v3make(p.id,v3rec(p),true);if(r==='done') toast('The pictures are ready.');else if(r==='stopped') toast('Stopped. What was made is kept, and the rest can be made later.');render();}

// ---------- pictures ----------
function v3progress(t,sub){let o=$('#v3prog');if(!o){o=document.createElement('div');o.id='v3prog';o.className='overlay';o.innerHTML='<div class="dialog" role="dialog" aria-modal="true" aria-label="Making pictures"><h3>Making the pictures</h3><div id="v3progt" role="status"></div><progress id="v3progb" max="1" value="0"></progress><div class="muted">Keep this page open. What is made is kept if you stop.</div><div class="row"><span class="spacer"></span><button class="btn" data-v3="stop">Stop</button></div></div>';document.body.append(o);}$('#v3progt').textContent=t;$('#v3progb').value=sub;}
const v3rows=(p,room,its)=>legendRows(its,placeDevices(room,layoutOf(room,p),its)).map(l=>({code:l.code,name:l.name,qty:l.qty,where:l.where}));
// makes what is missing for one package. Every picture is stored as it is finished, so a stopped set carries on where it was
async function v3make(pid,tier,full){
  const me=++V3.job;V3.making=true;const stop=()=>me!==V3.job,rest=ms=>new Promise(r=>setTimeout(r,ms||20)),old=[];let result='failed';v3progress('Opening the 3D view',0);
  try{
    const G=await v3home();v3unmount();G.setFocus(-1);G.size(900,560);let p=v3proj(pid);const its=v3items(p,tier),sig=v3picSig(p,tier),psig=v3planSig(p),fl=v3floors(p);p.pics3=p.pics3||{shots:{},done:{}};
    const todo=[];fl.forEach((f,i)=>{const m=v3model(p,i);todo.push({i,n:-1,key:`${f.plan.floor}.${f.lv}:home`});m.rooms.forEach((r,n)=>{if(its[r.id]&&!V3_NOPIC.includes(r.type)&&r.cells>60) todo.push({i,n,rid:r.id,type:r.type});});});
    const mode=full?'full':'draft',need=j=>j.n<0?1:!full?1:(a=>a<75||V3_SHARED.includes(j.type)?2:a<170?3:4)((b=>(b[2]-b[0])*(b[3]-b[1])*V3.mod.CELL*V3.mod.CELL)(v3model(p,j.i).rooms[j.n].b));
    const total=todo.reduce((t,j)=>t+need(j),0);let made=0,at=-1;const list=[];
    for(const j of todo){
      if(at!==j.i){const fresh=()=>{const m=v3model(p,j.i);V3.mod.kitchens(m);G.build(m,m.furniture);const D=v3devices(p,m,its);G.setDevices(D.list,D.lamps,D.curtains,D.strips);};G.done();fresh();V3.shown=V3.devs=V3.foc=null;at=j.i;await rest(30);}
      const m=v3model(p,j.i),st={time:'evening',solo:false,locked:true,door:false,rooms:Object.fromEntries(m.rooms.map(r=>[r.id,{on:true,level:r.type==='Den / Theatre'?.38:.85,warm:.3}])),curtains:Object.fromEntries(m.rooms.map(r=>[r.id,1])),tv:Object.fromEntries(m.rooms.map(r=>[r.id,r.type==='Den / Theatre'])),strip:Object.fromEntries(m.rooms.map(r=>[r.id,{on:r.type==='Den / Theatre',color:'#b8622c'}]))};
      const views=j.n<0?[{}]:G.views(j.n,need(j)),phone=matchMedia('(max-width: 980px), (pointer: coarse)').matches,W=phone?800:1000,H=phone?496:620;
      for(let v=0;v<views.length;v++){const key=j.n<0?j.key:`${fl[j.i].plan.floor}.${fl[j.i].lv}:${j.rid}:${v}`;list.push(key);made++;
        const had=p.pics3.shots[key];if(had&&had.s===sig&&(had.a||V3.mem[pid+key+sig])) continue;
        v3progress(`${made} of about ${total}: ${j.n<0?'the whole home':m.rooms[j.n].name}`,made/total);await rest();if(stop()){result='stopped';return result;}
        const q=await G.still(j.n,W,H,st,views[v]),blob=await (await fetch(q.url)).blob();URL.revokeObjectURL(q.url);
        const marks=j.n>=0&&q.pts.length?G.devices.map((d,i)=>d.room===j.n&&d.code!=='TR'&&d.code!=='RGB'&&q.pts[i][0]>.01&&q.pts[i][0]<.99&&q.pts[i][1]>.01&&q.pts[i][1]<.99?[d.code,v3col(d),Math.round(q.pts[i][0]*1e3)/1e3,Math.round(q.pts[i][1]*1e3)/1e3]:null).filter(Boolean):[];
        let a=null;if(assets){try{a=(await assets.upload(blob)).id;}catch(e){}}if(!a) V3.mem[pid+key+sig]=blob;
        p=v3proj(pid);if(!p) return result;p.pics3=p.pics3||{shots:{},done:{}};if(had&&had.a) old.push(had.a);p.pics3.shots[key]={s:sig,p:psig,t:tier,a,w:W,h:H,marks:JSON.stringify(marks)};S.lastAction='__auto';saveProject(p);
        if(v3picSig(p,tier)!==sig){result='changed';return result;}}
    }
    p=v3proj(pid);p.pics3.done=Object.assign({},p.pics3.done,{[mode]:sig},full?{draft:sig}:{});if(!p.pics3.lists) p.pics3.lists={};p.pics3.lists[mode]=list;
    if(full) for(const k of Object.keys(p.pics3.shots)) if(!list.includes(k)){if(p.pics3.shots[k].a) old.push(p.pics3.shots[k].a);delete p.pics3.shots[k];}
    S.lastAction='__auto';saveProject(p);result='done';return result;
  }catch(e){console.error(e);toast('The pictures could not be finished on this device. What was made is kept.');return result;}
  finally{V3.making=false;try{if(V3.home) V3.home.done();}catch(e){console.error(e);}V3.shown=V3.devs=V3.foc=null;const o=$('#v3prog');if(o) o.remove();render();if(assets) for(const a of old) assets.delete(a).catch(()=>{});}
}

// ---------- the PDF ----------
{const _pd=pdfDialog;pdfDialog=function(){const p=P();if(!is3(p)||!v3ready(p)||V3.noGL) return _pd();const ok=v3ok(p),t=v3rec(p),tiers=tiersOn(p);
  dialog(`<h3>${ok?'Final':'Draft'} proposal PDF</h3><div class="sub">${ok?'The plan is approved, so each room gets 2 to 4 pictures.':`The plan is not approved yet. This PDF gets one picture of each room, marked "Draft layout".${S.present?' To approve it, switch on Show breakdown and use the Proposal step.':''}`}</div>
   <label class="f">Package in the pictures<select id="v3tier">${tiers.map(k=>`<option value="${k}" ${k===t?'selected':''}>${esc(TIER_META[k].name)}</option>`).join('')}</select></label><div>Include the device breakdown with pricing for each package?</div>
   <div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn" data-v3="pdf-go" data-a="0">Without breakdown</button><button class="btn pri" data-v3="pdf-go" data-a="1">With breakdown</button></div>`);};}
const v3data=blob=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(blob);});
async function v3pdf(pid,tier,breakdown){let p=v3proj(pid);const full=v3ok(p),mode=full?'full':'draft';
  if(p.d3.rec!==tier&&!(p.pkg&&tiersOn(p).includes(p.pkg)&&p.pkg===tier)){p.d3.rec=tier;S.lastAction='__auto';saveProject(p);}
  const sig=v3picSig(p,tier);if(!(p.pics3&&p.pics3.done&&p.pics3.done[mode]===sig&&(p.pics3.lists[mode]||[]).every(k=>p.pics3.shots[k]&&(p.pics3.shots[k].a||V3.mem[pid+k+sig])))){const r=await v3make(pid,tier,full);
    if(r==='stopped'){toast('Stopped. The PDF was not made. The pictures so far are kept.');return;}if(r==='changed'){toast('The plan changed while the pictures were being made. Try again.');return;}
    if(r!=='done'){dialog(`<h3>The pictures could not be finished here</h3><div>Finish them on another device, such as your Mac, or make the PDF with the flat room drawings now.</div><div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Later</button><button class="btn pri" data-act="pdf-go" data-b="${breakdown?1:0}">Use flat drawings</button></div><input type="hidden" id="pdflayout" value="${tier}">`);return;}}
  p=v3proj(pid);toast('Building the proposal…');const its=v3items(p,tier),fl=v3floors(p);
  const get=async k=>{const x=p.pics3.shots[k];if(!x) return null;let b=V3.mem[pid+k+sig];if(!b){const r=await fetch('/_blob/'+x.a);if(!r.ok) throw new Error('picture missing');b=await r.blob();}return {data:await v3data(b),w:x.w,h:x.h,marks:JSON.parse(x.marks||'[]')};};
  try{await v3load();const lists=p.pics3.lists[mode],homes=[],rooms=[],shared=[],listed=[],seen=new Set();
    for(let i=0;i<fl.length;i++){const m=v3model(p,i),pre=`${fl[i].plan.floor}.${fl[i].lv}:`,h=await get(pre+'home');if(h) homes.push({...h,label:fl.length>1?fl[i].label:''});
      for(let n=0;n<m.rooms.length;n++){const r=p.rooms.find(x=>x.id===m.rooms[n].id);if(!r||!its[r.id]) continue;const ks=lists.filter(k=>k.startsWith(pre+r.id+':'));if(!ks.length) continue;seen.add(r.id);const q={name:r.name,type:r.type,size:v3size(p,m,n),pics:(await Promise.all(ks.map(get))).filter(Boolean),rows:v3rows(p,r,its[r.id])};(V3_SHARED.includes(r.type)?shared:rooms).push(q);}}
    for(const r of p.rooms) if(its[r.id]&&!seen.has(r.id)) listed.push({name:r.name,type:r.type,rows:v3rows(p,r,its[r.id])});
    const names=(l,o)=>{const t=[...new Set(l.map(q=>o[q.type]||'Other spaces'))];const s=t.length>1?t.slice(0,-1).join(', ')+' and '+t.at(-1):t[0]||'';return s[0]+s.slice(1).toLowerCase();};
    const ok=await makePDF(p,breakdown,null,{tier,draft:!full,homes,rooms,shared,listed,sharedTitle:shared.length?names(shared,{'Corridor/Stairs':'Passages',Balcony:'Balconies',Terrace:'Terrace',Utility:'Utility'}):'',listedTitle:listed.length?names(listed,{Bathroom:'Bathrooms',Wardrobe:'Closets',Store:'Stores'}):'',
      done:async(v,blob)=>{const q=v3proj(pid);if(!q) return;q.sent3={v,tier,draft:!full,sig,at:new Date().toISOString()};S.lastAction='__auto';saveProject(q);if(assets){try{const up=await assets.upload(blob);const z=v3proj(pid);if(z&&z.sent3&&z.sent3.v===v){z.sent3.pdf=up.id;S.lastAction='__auto';saveProject(z);render();}}catch(e){}}}});
    if(ok) afterPdf(p);
  }catch(e){console.error(e);toast('The PDF could not be built. Check your connection and try again.');}}
async function v3resend(p){const s=p.sent3;try{const r=await fetch('/_blob/'+s.pdf);if(!r.ok) throw 0;await downloads.save({filename:`Gargoyle Proposal - ${p.client.replace(/[^\w\s-]/g,'').trim()||'Client'} - ${s.draft?'Draft - ':''}v${s.v}.pdf`,data:await r.blob()});}catch(e){if(!(e&&e.code==='declined')) toast('That version could not be downloaded.');}}
// on Job won: a final PDF in the package the client chose, if they do not have that already
function wonPdf3(p){if(!is3(p)||!v3ready(p)) return;const t=pkgOf(p),s=p.sent3;if(s&&!s.draft&&s.tier===t&&s.sig===v3picSig(p,t)) return;const n=esc(TIER_META[t].name),ok=v3ok(p);
  dialog(`<h3>Make the final PDF in ${n}?</h3><div>${s&&s.tier!==t?`The client's PDF shows ${esc(TIER_META[s.tier].name)}. `:s&&s.draft?'The client has a draft. ':''}${ok?`A new one would show their rooms with the ${n} devices.`:'Approve the plan first, then make the PDF from the Proposal step.'}</div><div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Not now</button>${ok?'<button class="btn pri" data-v3="won-pdf">Make the PDF</button>':'<button class="btn pri" data-act="close-dlg" data-go="proposal">Go to Proposal</button>'}</div>`);}
{const _dr3=doRender;doRender=function(){_dr3.apply(this,arguments);try{v3after();}catch(e){console.error(e);}};}
