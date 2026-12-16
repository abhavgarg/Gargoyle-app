// ===== Gargoyle Quote app =====
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr=v=>{v=Math.round(v||0);const neg=v<0;let s=String(Math.abs(v));if(s.length>3){let h=s.slice(0,-3),t=s.slice(-3);h=h.replace(/\B(?=(\d{2})+(?!\d))/g,',');s=h+','+t;}return (neg?'-':'')+'₹'+s;};
const uid=p=>p+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const clone=o=>JSON.parse(JSON.stringify(o));
const TIER_META={Low:{name:'Essential',sub:'Every light and fan on your phone and voice'},Plus:{name:'Enhanced',sub:'Plus a smart lock, video doorbell and master-bedroom curtains'},Select:{name:'Select',sub:'Plus smart lighting in the living areas and automatic curtains in bedrooms'},Mid:{name:'Comfort',sub:'Smart lighting, curtains and sensors in every room, with a camera'},High:{name:'Signature',sub:'The finest hardware: presence sensing, quiet heavy-duty curtains and hands-free entry'},Custom:{name:'Custom',sub:'Mix of features from each package'}};
const ROOM_TYPES_DEFAULT=['Living','Dining','Bedroom','Entrance','Kitchen','Corridor/Stairs','Bathroom','Study','Den / Theatre','Balcony','Wardrobe','Puja','Terrace','Utility','Store','Servant room'];
const PRIO=[null,{n:'Essential',c:'var(--p1)'},{n:'Recommended',c:'var(--p2)'},{n:'Optional',c:'var(--p3)'},{n:'Not required unless stated',c:'var(--p4)'}];
const EXTRAS=[['smoke','Smoke alarm','Kitchen'],['geyser','Geyser control','20A switch in each toilet'],['vrf','VRF / central AC control','Only when the client asks'],['leak','Water leak sensors','Kitchen, toilets, utility'],['gas','Gas leak detector','Kitchen']];

const S={settings:null,catalog:null,projects:[],cur:null,view:'plan',center:'plan',tier:'Low',floor:1,sel:null,draw:false,busy:null,present:false,loaded:false,dbOk:false,note:'',layoutTried:{},layoutBusy:null};
let db=null,assets=null,sample=null,downloads=null,userCap=null;
const imgCache={}; // asset id or local key -> object URL / blob

// ---------- helpers on settings ----------
const zonesOf=()=>S.settings?.zones||[];
const rgbOn=r=>r.rgb===undefined?/Den|Theatre/.test(r.type):!!r.rgb;
const prioOf=type=>(zonesOf().find(z=>z.type===type)||{priority:3}).priority;
const roomTypes=()=>{const z=zonesOf().map(z=>z.type);return z.length?z:ROOM_TYPES_DEFAULT;};
const P=()=>S.projects.find(p=>p.id===S.cur)||null;
function calc(p=P()){if(!p||!S.settings||!S.catalog) return null;return compute(p,S.settings,S.catalog);}
const SHOWN_DEFAULT=['Low','Mid','High'];
function maxDiscPct(){return Math.round(((S.settings.pricing||{}).maxDiscount??0.10)*100);}
function tiersOn(p){const sh=(p&&p.shown3&&p.tiersShown)||SHOWN_DEFAULT;return TIERS.filter(t=>sh.includes(t)).concat(p&&p.customOn?['Custom']:[]);}

// ---------- persistence ----------
const writeQ={};const writeTimer={};
function saveProject(p,now){
  if(!p) return;histTrack(p);p.updated=new Date().toISOString();
  clearTimeout(writeTimer[p.id]);
  writeTimer[p.id]=setTimeout(()=>{
    if(!db) return;const body=clone(p);
    writeQ[p.id]=(writeQ[p.id]||Promise.resolve()).then(()=>db.doc('projects/'+p.id).set(body)).catch(e=>toast(e&&e.code==='quota_exceeded'?'Storage is full – delete old projects.':'Could not save – check your connection.'));
  },now?0:700);
}
let setQ=Promise.resolve();
function saveSettings(){if(!db) return;const b=clone(S.settings);setQ=setQ.then(()=>db.doc('app/settings').set(b)).catch(()=>toast('Could not save settings.'));}
function saveCatalog(){if(!db) return;const b={items:S.catalog.items,updated:S.catalog.updated,source:S.catalog.source||'',zmap:S.catalog.zmap||{}};setQ=setQ.then(()=>db.doc('app/catalog').set(b)).catch(()=>toast('Could not save the price list.'));}

async function boot(){
  render();
  const cl=window.claude;const use=n=>cl&&cl.use?cl.use(n).catch(()=>null):Promise.resolve(null);
  [db,assets,sample,downloads,userCap]=await Promise.all([use('db'),use('assets'),use('sample'),use('downloads'),use('user')]);
  zbInit();
  if(!db){S.note='Open this app from your Claude account to load and save projects.';S.loaded=true;render();return;}
  const timer=setTimeout(()=>{if(!S.loaded){S.note='Your projects can\'t be reached yet. Check your connection.';render();}},10000);
  try{
    const [st,ca]=await Promise.all([db.doc('app/settings').get(),db.doc('app/catalog').get()]);
    S.settings=st.exists?clone(st.data()):clone(DEFAULT_SETTINGS);
    if(!st.exists) saveSettings();
    S.catalog=indexCatalog(ca.exists?clone(ca.data()):{items:[],updated:null});
  }catch(e){S.note='Could not load settings.';}
  db.collection('projects').onSnapshot(snap=>{
    clearTimeout(timer);S.dbOk=true;
    const incoming=snap.docs.map(d=>clone(d.data()));
    // keep local copies that have unsaved edits
    S.projects=incoming.map(np=>{const lp=S.projects.find(x=>x.id===np.id);return (lp&&lp.updated>np.updated)?lp:np;}).concat(S.projects.filter(lp=>!incoming.some(x=>x.id===lp.id)&&lp._local));
    S.projects.sort((a,b)=>(b.updated||'').localeCompare(a.updated||''));
    S.projects.forEach(hist);
    if(!S.cur&&S.projects.length) S.cur=S.projects[0].id;
    S.loaded=true;render();
  },e=>{clearTimeout(timer);S.note='Projects could not be loaded.';S.loaded=true;render();});
}

// ---------- images ----------
async function fileToImageBlob(file){
  if(file.type==='application/pdf'){
    const lib=window.pdfjsLib;if(!lib) throw new Error('PDF reader not loaded');
    const buf=await file.arrayBuffer();const pdf=await lib.getDocument({data:buf}).promise;const pg=await pdf.getPage(1);
    const v0=pg.getViewport({scale:1});const sc=Math.min(3,1800/Math.max(v0.width,v0.height));const vp=pg.getViewport({scale:sc});
    const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:ctx,viewport:vp}).promise;
    return await new Promise(r=>c.toBlob(b=>r({blob:b,w:c.width,h:c.height}),'image/jpeg',0.9));
  }
  const bmp=await createImageBitmap(file);const sc=Math.min(1,1800/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*sc);c.height=Math.round(bmp.height*sc);
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);
  return await new Promise(r=>c.toBlob(b=>r({blob:b,w:c.width,h:c.height}),'image/jpeg',0.88));
}
function planSrc(plan){if(!plan) return null;if(plan.local&&imgCache[plan.local]) return imgCache[plan.local].url;if(plan.asset) return '/_blob/'+plan.asset;return null;}
async function planBlob(plan){
  if(plan.local&&imgCache[plan.local]) return imgCache[plan.local].blob;
  if(plan.asset){const r=await fetch('/_blob/'+plan.asset);if(r.ok) return await r.blob();}
  throw new Error('Re-upload the floor plan to map it.');
}

// ---------- zone mapping with Claude ----------
async function mapZones(floor){
  const p=P();const plan=p.plans.find(x=>x.floor===floor);
  if(!sample){toast('Claude is not available in this view.');return;}
  const lim=await sample.limits().catch(()=>null);if(!lim||!lim.images){toast('This view cannot send images to Claude.');return;}
  S.busy='Reading the floor plan… this can take up to a minute.';render();
  try{
    const blob=await planBlob(plan);
    const types=roomTypes().join(', ');
    const prompt=`You are reading an architectural floor plan (image attached) for a smart-home quote in India.
Identify every separate space (rooms, toilets, balconies, passages, foyer, kitchen, wash/utility, wardrobes/"box" rooms, stores). Ignore AC ledges and shafts.
For each space return:
- name: short, use the label on the plan and a compass hint if several share a type (e.g. "Bedroom NW", "Toilet E"); always call the master bedroom "Master bedroom" (the one labelled master, else the largest with an attached toilet)
- type: exactly one of [${types}]. A combined living/dining area should be split into two spaces "Living" and "Dining".
- dims: the size written on the plan (e.g. 13'0" x 16'0"), or "" if none
- box: [x0,y0,x1,y1] the room's bounding box as fractions (0-1) of the image width and height, tight to the room's walls
- lights: estimated ceiling downlights (about 1 per 25-30 sq ft; toilets 2, wardrobes 1, balconies 1, passages 1 per 6 ft run)
- circ: switch circuits (bedrooms 3, master bedroom 4, living 4, dining 2, kitchen 2, toilets 2, small spaces 1)
- open: number of curtain openings – count each window or glazed balcony door on an outside wall of living, dining and bedrooms ONCE (one curtain track and one motor per window, however wide); 0 elsewhere. Do not count the same window twice.
- width: width in feet of each opening, read from the plan if marked, else 6
Reply with only JSON: {"rooms":[{"name":"Master bedroom","type":"Bedroom","dims":"13'0\\" x 16'0\\"","box":[0.15,0.58,0.33,0.85],"lights":7,"circ":4,"open":2,"width":6}]}`;
    const res=await sample.json(prompt,{images:[blob],modelTier:'complex'});
    const rooms=(res&&Array.isArray(res.rooms))?res.rooms:[];
    if(!rooms.length) throw new Error('No rooms found');
    p.rooms=p.rooms.filter(r=>r.floor!==floor);
    const tset=roomTypes();
    for(const r of rooms){
      const type=tset.includes(r.type)?r.type:'Store';
      const b=Array.isArray(r.box)&&r.box.length===4?r.box.map(v=>Math.max(0,Math.min(1,+v||0))):null;
      p.rooms.push({id:uid('r'),name:String(r.name||type),type,floor,dims:String(r.dims||''),box:b,lights:Math.max(0,Math.round(+r.lights||0)),circ:Math.max(0,Math.round(+r.circ||0)),open:Math.max(0,Math.round(+r.open||0)),width:+r.width||(r.open?6:0),retro:false,rgb:/Den|Theatre/.test(type),include:prioOf(type)<=2,survey:null});
    }
    p.zonesConfirmed=false;p.questionsAnswered=false;
    saveProject(p);toast(`Found ${rooms.length} spaces. Choose which to automate.`);
  }catch(e){toast(e&&e.code==='not_granted'?'Claude access was not allowed for this app.':(e&&e.code==='rate_limited'?'Claude is busy – try again in a minute.':'Could not read the plan: '+(e.message||e.code||'unknown error')));}
  S.busy=null;render();
}

// ---------- revisions ----------
function snapshot(p){
  const r=calc(p);const qty={},tot={};
  for(const t of tiersOn(p)){qty[t]={};for(const i of r[t].items) qty[t][i.item]=i.qty;tot[t]=Math.round(r[t].total);}
  return {rooms:p.rooms.map(x=>({n:x.name,i:!!x.include,l:x.lights,c:x.circ,o:x.open,w:x.width,rt:!!x.retro,s:!!(x.survey&&x.survey.done)})),extras:clone(p.extras||{}),disc:clone(p.discounts||{}),custom:p.customOn?clone(p.custom):null,qty,tot};
}
function diff(a,b){
  if(!a) return ['First version'];const out=[];
  for(const r of b.rooms){const o=a.rooms.find(x=>x.n===r.n);
    if(!o){out.push(`+ ${r.n} added`);continue;}
    if(o.i!==r.i) out.push(`${r.n} ${r.i?'included':'removed'}`);
    const ch=[];if(o.l!==r.l)ch.push(`lights ${o.l}→${r.l}`);if(o.c!==r.c)ch.push(`circuits ${o.c}→${r.c}`);if(o.o!==r.o)ch.push(`curtains ${o.o}→${r.o}`);if(o.w!==r.w)ch.push(`width ${o.w}→${r.w} ft`);if(o.rt!==r.rt)ch.push(r.rt?'retrofit':'not retrofit');
    if(ch.length) out.push(`${r.n}: ${ch.join(', ')}`);if(!o.s&&r.s) out.push(`${r.n} surveyed`);}
  for(const o of a.rooms) if(!b.rooms.find(x=>x.n===o.n)) out.push(`− ${o.n} deleted`);
  for(const [k,lab] of EXTRAS){const x=a.extras[k]||{},y=b.extras[k]||{};if(!!x.on!==!!y.on||(y.on&&String(x.tiers)!==String(y.tiers))) out.push(`${lab}: ${y.on?'on ('+(y.tiers||[]).join(', ')+')':'off'}`);}
  for(const t of Object.keys(b.disc)){if((a.disc[t]||0)!==(b.disc[t]||0)) out.push(`${TIER_META[t].name} discount ${Math.round((a.disc[t]||0)*100)}% → ${Math.round(b.disc[t]*100)}%`);}
  if(!!a.custom!==!!b.custom) out.push(b.custom?'Custom package added':'Custom package removed');
  for(const t of Object.keys(b.qty)){const A=a.qty[t]||{},B=b.qty[t];const ch=[];
    for(const k of new Set([...Object.keys(A),...Object.keys(B)])){const d=(B[k]||0)-(A[k]||0);if(d) ch.push(`${d>0?'+':''}${d} ${shortName(k)}`);}
    if(ch.length) out.push(`${TIER_META[t].name}: ${ch.slice(0,5).join(', ')}${ch.length>5?` and ${ch.length-5} more`:''}`);
    if(a.tot[t]!=null&&a.tot[t]!==b.tot[t]) out.push(`${TIER_META[t].name} total ${inr(a.tot[t])} → ${inr(b.tot[t])}`);}
  return out.length?out:['No changes'];
}
function saveRevision(p,label){
  const snap=snapshot(p);const prev=(p.revisions||[]).at(-1);
  const v=(prev?prev.v:0)+1;const changes=diff(prev?prev.snap:null,snap);
  p.revisions=(p.revisions||[]).concat([{v,at:new Date().toISOString(),label:label||'',changes,snap}]).slice(-25);
  saveProject(p);return v;
}

// ---------- device names ----------
const HUB_REQ='An Aqara hub and an Apple Home hub are required for the system to work – they connect every device and enable Apple Home and Siri. If you already have compatible hubs, tell us and we will remove them from the quote.';
const VRF_TXT='VRF control needs a dedicated circuit box to mount the VRF controller (supplied by the client) and a wired connection from the controller to the master outdoor unit of the AC system. We confirm the cable route and its cost at the site survey.';
const VRF_BRANDS=['Daikin','Mitsubishi Electric','Toshiba','Hitachi','LG','Samsung','Blue Star','Voltas','Carrier','O General','Other'];
const BOX_TXT='Rooms with relay modules or lighting drivers need an accessible, dedicated circuit box to house these devices, so they are easy to reach for service and troubleshooting. The box is supplied and installed by the client; we confirm its location at the site survey.';
const INFO=[['circuit box','Dedicated circuit box','Accessible box (supplied by the client) that houses the relays and drivers for easy service.'],['Downlight','Smart downlight','Tunable-white smart downlight; dims and moves from warm to cool white.'],['Z1 Pro Single','Smart switch (1 circuit)','Smart wall switch in place of the existing plate.'],['Z1 Pro Double','Smart switch (2 circuits)','Smart wall switch in place of the existing plate.'],['Z1 Pro Triple','Smart switch (3 circuits)','Smart wall switch in place of the existing plate.'],['Z1 Pro Quad','Smart switch (4 circuits)','Smart wall switch in place of the existing plate.'],['Wireless Remote','Wireless switch','Battery wireless switch – fixed anywhere, no wiring.'],['Knob','Bedside dimmer knob','Wireless knob to dim lights and run scenes from bed.'],['Relay','Relay module','Fits behind an existing switch to make it smart.'],['Motion Sensor P1','Motion sensor','Lights on when you walk in, off when the room empties.'],['Motion and Light','Motion + light sensor','Motion lighting that switches on only when the room is dark.'],['FP300','Presence sensor','Detects people even when sitting still – lights never switch off on you.'],['Door and Window','Door sensor','Alerts and automations when the door opens.'],['G400','Video doorbell','Wired video doorbell with phone alerts.'],['G410','Video doorbell hub','Video doorbell with a built-in Aqara hub.'],['U200 Lite','Smart lock','Smart door lock – fingerprint, PIN and app.'],['U400','Smart lock','Premium smart door lock with Apple Home Key.'],['U300','Smart lock','Smart door lock.'],['G100','Indoor camera','Indoor security camera.'],['G350','Indoor camera hub','Indoor camera with a built-in Aqara hub.'],['G5 Pro','Outdoor camera','Outdoor security camera.'],['Smoke','Smoke alarm','Smoke alarm with phone alerts.'],['Water Leak','Water leak sensor','Alert when water leaks.'],['Gas','Gas leak alarm','LPG leak alarm.'],['20A','Geyser switch','Geyser control with timer.'],['Adjustable Tracks','Curtain track','Adjustable motorised curtain track.'],['Curtain Controller Zigbee','Curtain motor','Motorised curtain controller.'],['Extension Kit','Light strip extension','Adds length to the RGB light strip.'],['COB Strip','COB RGB strip light','Seamless, dot-free colour strip for coves and ceilings; price depends on length.'],['Strip Light','RGB strip light','Colour-changing strip for coves, TV units and shelves; price depends on length.'],['LED Strip','RGB light strip','Colour-changing LED strip for cove or under-TV ambience.'],['TV Backlight','TV backlight','Colour lighting behind the TV that follows the picture.'],['Curtain Controller C3','Curtain motor (C3)','Quiet premium curtain motor.'],['TRACK & ACCESSORIES','Curtain track (per ft)','Curtain track fitted to size for the C3 motor, in feet.'],['Hub M100','Aqara hub','Connects the sensors and switches.'],['Hub M200','Aqara hub','Connects the sensors and switches.'],['Hub M3','Aqara hub','Aqara flagship hub that connects the sensors and switches.'],['HomePod','Apple Home hub','Apple Home hub and speaker for Siri.'],['HomeView','Apple HomeView','Apple Home hub with a 7" screen for lights, curtains and cameras.'],['Apple TV','Apple Home hub','Apple Home hub and streaming.'],['VRF','AC control','Central AC (VRF) control.']];
const info=n=>{for(const [k,s,l] of INFO) if(n.includes(k)) return {s,l};return {s:n,l:''};};
const shortName=n=>info(n).s;
const cleanName=n=>n.replace(' (Double Rocker)','').replace('Adjustable Tracks for Aqara Curtain Controller Zigbee','Aqara Adjustable Curtain Track').replace('TRACK & ACCESSORIES','Curtain Track & Accessories (C3)');
const AREA_NAME=Object.fromEntries(AREAS.concat([['comfort','Comfort controls'],['other','Other']]));
const AREA_ORDER=['hubs','lighting','ambience','controls','curtains','entrance','cameras','sensors','safety','comfort','other'];

// ---------- rendering ----------
let renderPending=false;
function render(){if(renderPending) return;renderPending=true;requestAnimationFrame(()=>{renderPending=false;doRender();});}
function doRender(){
  document.body.dataset.view=S.view;document.body.classList.toggle('present',S.present);
  const safe=(sel,fn)=>{try{$(sel).innerHTML=fn();}catch(e){console.error(e);$(sel).innerHTML=`<div class="qsec"><div class="warnbox">Something on this screen failed to load. Pull to refresh or reopen the app.</div></div>`;}};
  safe('#hdr',renderHeader);safe('#left',renderProjects);safe('#center',renderCenter);safe('#quote',renderQuote);
  try{renderChatLog();}catch(e){console.error(e);}
  const tb=$('#tabbar');if(!tb.dataset.ready){tb.innerHTML=renderTabbar();tb.dataset.ready='1';}
  tb.querySelectorAll('button').forEach(b=>{const on=b.dataset.v===S.view;b.classList.toggle('on',on);b.setAttribute('aria-current',on?'page':'false');});
  const ch=$('#chat');ch.hidden=!P();
  const sc=$('.stepper'),cs=$('.step.cur')||$('.step:not(.done)');if(sc&&cs) sc.scrollLeft=Math.max(0,cs.offsetLeft-sc.clientWidth/2+cs.clientWidth/2);
}
function renderHeader(){
  const p=P();
  return `<img class="logo" src="${ASSETS.logo}" alt="Gargoyle">
  <div class="proj">${p?esc(p.client||'Untitled'):'Quotes'}<small>${p?esc(p.site||'')+(p.rooms.length?` · ${p.rooms.filter(r=>r.include).length} of ${p.rooms.length} spaces`:''):'Home automation proposals'}</small></div>
  <span class="pill present-badge">Presentation</span>
  <label class="switch hide-m" title="Hide costs, margins and settings for client meetings"><input type="checkbox" data-act="present" ${S.present?'checked':''}>Present</label>
  ${undoButtons()}<button class="btn sm owner-only" data-act="settings" aria-label="Settings">${ICON.gear}<span class="hide-m">Settings</span></button>
  <label class="switch" style="display:none"></label>`;
}
function renderTabbar(){
  const t=[['projects','Projects',ICON.folder],['plan','Plan',ICON.plan],['quote','Quote',ICON.rupee],['survey','Survey',ICON.check],['chat','Chat',ICON.chat]];
  return t.map(([k,l,i])=>`<button class="${S.view===k?'on':''}" data-act="view" data-v="${k}">${i}<span>${l}</span></button>`).join('');
}
function renderProjects(){
  const ps=S.projects;
  return `<div class="plist"><div class="row"><h2 style="flex:1">Projects</h2><button class="btn sm pri" data-act="new-project">${ICON.plus}New</button></div>
  ${S.note?`<div class="warnbox">${esc(S.note)}</div>`:''}
  ${pipelineSummary()}${!S.loaded?`<div class="busy"><span class="spin"></span>Loading…</div>`:''}
  ${S.loaded&&!ps.length&&!S.note?`<div class="muted">No projects yet. Tap New to start one from a floor plan.</div>`:''}
  ${ps.map(p=>{const r=S.settings&&S.catalog?calc(p):null;const sv=p.rooms.filter(x=>x.include);const done=sv.length&&sv.every(x=>x.survey&&x.survey.done);
    return `<div class="pitem ${p.id===S.cur?'on':''}" data-act="open-project" data-id="${p.id}"><b>${esc(p.client||'Untitled')}</b><span>${esc(p.site||'')}${p.stage&&p.stage!=='Enquiry'?' · '+esc(p.stage):''}</span>
    <span class="row" style="gap:6px">${r?`<span class="num">from ${inr(Math.min(...TIERS.map(t=>r[t].total)))}</span>`:''}${done?'<span class="pill good">Surveyed</span>':''}${p.followUp&&p.followUp<=today()&&!['Won','Lost','Installed'].includes(p.stage)?'<span class="pill bad">Follow up</span>':''}${(p.revisions||[]).length?`<span class="pill">v${p.revisions.at(-1).v}</span>`:''}</span></div>`;}).join('')}
  </div>`;
}
const zonesOK=p=>p.zonesConfirmed!==false;
function renderCenter(){
  const p=P();
  if(!p) return `<div class="center-in"><div class="empty-plan"><h3>Start a project</h3><div>Create a project, then upload the floor plan. Claude maps the zones and you choose which to automate.</div><button class="btn pri" data-act="new-project">${ICON.plus}New project</button></div></div>`;
  const tabs=`<div class="center-tabs"><button class="${S.center==='plan'?'on':''}" data-act="center" data-v="plan">Plan &amp; zones</button><button class="${S.center==='survey'?'on':''}" data-act="center" data-v="survey">Site survey</button></div>`;
  const showSurvey=(S.view==='survey')||(S.view!=='plan'&&S.center==='survey')||(window.innerWidth>=900&&S.center==='survey');
  return `<div class="center-in">${stepper(p)}${tabs}${showSurvey?renderSurvey(p):renderPlan(p)}</div>`;
}
function renderPlan(p){
  const plans=p.plans||[];const plan=plans.find(x=>x.floor===S.floor)||plans[0];if(plan&&plan.floor!==S.floor) S.floor=plan.floor;
  const src=planSrc(plan);const rooms=p.rooms.filter(r=>r.floor===(plan?plan.floor:1));
  const floors=`<div class="floors">${plans.map(x=>`<button class="${x.floor===S.floor?'on':''}" data-act="floor" data-f="${x.floor}">${esc(x.label||'Floor '+x.floor)}</button>`).join('')}<button data-act="add-floor">+ Floor</button></div>`;
  let planHtml;
  if(!src){planHtml=`<div class="empty-plan"><b>Upload the floor plan for ${esc(plan?plan.label:'this floor')}</b><div>Photo, screenshot or PDF. Claude will outline each room and estimate lights, switches and curtains.</div>
    <label class="btn pri">${ICON.upload}Choose file<input type="file" accept="image/*,application/pdf" data-act="upload-plan" hidden></label></div>`;}
  else{
    const W=plan.w||1000,H=plan.h||800;
    const zones=rooms.filter(r=>r.box).map(r=>{const c=PRIO[prioOf(r.type)].c;const [x0,y0,x1,y1]=r.box;const x=x0*W,y=y0*H,w=(x1-x0)*W,h=(y1-y0)*H;
      return `<g class="zone ${r.include?'':'off'} ${S.sel===r.id?'sel':''}" data-act="zone" data-id="${r.id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${c}" fill-opacity="${r.include?0.2:0.04}" stroke="${c}"></rect>
      <text x="${x+w/2}" y="${y+h/2-2}" text-anchor="middle" fill="${c}" style="font-size:${Math.max(12,W/52)}px">${esc(r.name)}</text></g>`;}).join('');
    planHtml=`<div class="planbox ${S.draw?'drawing':''}" id="planbox"><img src="${src}" alt="Floor plan" draggable="false"><svg viewBox="0 0 ${W} ${H}" id="plansvg">${zones}<rect id="drawrect" x="0" y="0" width="0" height="0" fill="var(--accent)" fill-opacity="0.15" stroke="var(--accent)" stroke-dasharray="5 4" style="display:none"></rect></svg></div>`;
  }
  const legend=`<div class="legend">${[1,2,3,4].map(i=>`<span><i style="background:${PRIO[i].c}"></i>${PRIO[i].n}</span>`).join('')}<span><i style="border:1.5px dashed var(--ink-3);background:none"></i>Not included</span></div>`;
  const tools=src?`<div class="row">${S.busy?`<div class="busy"><span class="spin"></span>${esc(S.busy)}</div>`:`<button class="btn pri" data-act="map" ${sample?'':'disabled'}>${ICON.spark}${rooms.length?'Re-map zones':'Map zones with Claude'}</button>
    <button class="btn ${S.draw?'pri':''}" data-act="draw">${ICON.square}${S.draw?'Drag on the plan…':'Draw a zone'}</button>
    <label class="btn">${ICON.upload}Replace plan<input type="file" accept="image/*,application/pdf" data-act="upload-plan" hidden></label>`}</div>`:'';
  const ask=renderZonePrompt(p,rooms);
  const sel=p.rooms.find(r=>r.id===S.sel);
  return `${floors}${tools}${planHtml}${src?legend:''}${ask}${sel&&zonesOK(p)&&!S.noZV?renderZoneView(p,sel):''}${sel?renderRoomEditor(sel):''}${rooms.length?renderZoneTable(p,rooms):''}`;
}
function renderZonePrompt(p,rooms){
  if(!rooms.length) return '';
  if(!zonesOK(p)){
    const groups=[1,2,3,4].map(i=>{const rs=p.rooms.filter(r=>prioOf(r.type)===i);if(!rs.length) return '';
      return `<div class="grp"><h4><span class="prio" style="background:${PRIO[i].c}"></span>${PRIO[i].n} <span class="muted">(${rs.filter(r=>r.include).length}/${rs.length})</span>
      <button class="btn sm ghost" data-act="grp" data-p="${i}" data-on="1">All</button><button class="btn sm ghost" data-act="grp" data-p="${i}" data-on="0">None</button></h4>
      <div class="chkgrid">${rs.map(r=>`<label class="chk"><input type="checkbox" data-act="inc" data-id="${r.id}" ${r.include?'checked':''}>${esc(r.name)}</label>`).join('')}</div></div>`;}).join('');
    return `<div class="card"><h3>Which spaces should be automated?</h3><div class="sub">Essential and Recommended spaces are ticked. Tap a zone on the plan or tick it here.</div>${groups}
    <div class="row" style="margin-top:12px"><button class="btn pri" data-act="confirm-zones">Confirm ${p.rooms.filter(r=>r.include).length} spaces</button></div></div>`;
  }
  if(!p.questionsAnswered) return renderQuestions(p);
  return '';
}
function renderQuestions(p){
  const ex=p.extras;const opt=[['off','No'],['High','Signature only'],['Mid,High','Comfort + Signature'],['Select,Mid,High','Select and above'],['Low,Plus,Select,Mid,High','All packages']];
  const cur=k=>!ex[k]||!ex[k].on?'off':TIERS.filter(t=>(ex[k].tiers||[]).includes(t)).join(',');
  return `<div class="card"><h3>A few questions before the quote</h3><div class="sub">These items are added only when the client asks.</div>
  ${EXTRAS.map(([k,lab,hint])=>`<div class="q"><label class="lab">${lab} <span class="muted">– ${hint}</span></label><div class="seg">${opt.map(([v,l])=>`<button class="${cur(k)===v?'on':''}" data-act="extra" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>${k==='vrf'&&cur(k)!=='off'?`<label class="f" style="margin-top:8px;max-width:320px">Brand of the client's VRF system – confirm with the client${vrfBrandSel(p)}</label>${!(p.vrf&&p.vrf.brand)?'<div class="errbox">Confirm the VRF brand before quoting.</div>':''}`:''}</div>`).join('')}
  <div class="q"><label class="lab">Retrofit rooms <span class="muted">– client keeps own lights and switches (relays behind them)</span></label><div class="chkgrid">${p.rooms.filter(r=>r.include).map(r=>`<label class="chk"><input type="checkbox" data-act="retro" data-id="${r.id}" ${r.retro?'checked':''}>${esc(r.name)}</label>`).join('')}</div></div>
  <div class="q"><label class="lab">RGB lighting <span class="muted">– colour strip lights for ambience (on by default in a den or theatre)</span></label><div class="chkgrid">${p.rooms.filter(r=>r.include).map(r=>`<label class="chk"><input type="checkbox" data-act="rgb" data-id="${r.id}" ${rgbOn(r)?'checked':''}>${esc(r.name)}</label>`).join('')}</div></div>
  <div class="q"><label class="lab">Existing hubs <span class="muted">– does the client already have an Aqara hub or an Apple Home hub (Apple TV / HomePod)?</span></label><div class="seg">${[['add','No – include both'],['aqara','Has Aqara hub'],['apple','Has Apple hub'],['both','Has both']].map(([v,l])=>{const H=p.hubs||{};const cur=H.aqara==='existing'&&H.apple==='existing'?'both':H.aqara==='existing'?'aqara':H.apple==='existing'?'apple':'add';return `<button class="${cur===v?'on':''}" data-hubq="${v}">${l}</button>`;}).join('')}</div></div>
  ${p.rooms.some(r=>r.include&&r.retro)?`<div class="q"><label class="lab">Dedicated circuit box <span class="muted">– houses the relays and drivers; supplied by the client</span></label><div class="seg"><button class="${(p.boxPer||'floor')==='floor'?'on':''}" data-boxper="floor">One per floor</button><button class="${p.boxPer==='room'?'on':''}" data-boxper="room">One per room</button></div></div>`:''}
  <div class="q"><label class="lab">Client's state <span class="muted">– sets CGST + SGST or IGST</span></label><div class="seg"><button class="${(p.clientState||S.settings.business.state)===S.settings.business.state?'on':''}" data-act="state" data-v="${esc(S.settings.business.state)}">${esc(S.settings.business.state)}</button><button class="${(p.clientState||S.settings.business.state)!==S.settings.business.state?'on':''}" data-act="state" data-v="Other">Another state</button></div></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" data-act="answer">See the quote</button></div></div>`;
}
function roomFields(r){
  const types=roomTypes().map(t=>`<option ${t===r.type?'selected':''}>${esc(t)}</option>`).join('');
  return `<div class="fgrid">
   <label class="f">Name<input type="text" value="${esc(r.name)}" data-room="${r.id}" data-k="name"></label>
   <label class="f">Type<select data-room="${r.id}" data-k="type">${types}</select></label>
   <label class="f">Light fixtures<input type="number" min="0" inputmode="numeric" value="${r.lights}" data-room="${r.id}" data-k="lights"></label>
   <label class="f">Switch circuits<input type="number" min="0" inputmode="numeric" value="${r.circ}" data-room="${r.id}" data-k="circ"></label>
   <label class="f">Curtain openings<input type="number" min="0" inputmode="numeric" value="${r.open}" data-room="${r.id}" data-k="open"></label>
   <label class="f">Width per opening (ft)<input type="number" min="0" step="0.5" inputmode="decimal" value="${r.width||0}" data-room="${r.id}" data-k="width"></label>
   <label class="f">Bedside switches<input type="number" min="0" inputmode="numeric" value="${r.bedside===undefined?(r.type==='Bedroom'?2:0):r.bedside}" data-room="${r.id}" data-k="bedside"></label>
   <label class="f">Size on plan<input type="text" value="${esc(r.dims||'')}" data-room="${r.id}" data-k="dims"></label>
  </div>`;
}
function renderRoomEditor(r){
  return `<div class="card"><div class="row"><h3 style="flex:1"><span class="prio" style="background:${PRIO[prioOf(r.type)].c}"></span>${esc(r.name)}</h3>
  <label class="switch"><input type="checkbox" data-act="inc" data-id="${r.id}" ${r.include?'checked':''}>Automate</label>
  <label class="switch"><input type="checkbox" data-act="retro" data-id="${r.id}" ${r.retro?'checked':''}>Retrofit</label>
  <label class="switch"><input type="checkbox" data-act="rgb" data-id="${r.id}" ${rgbOn(r)?'checked':''}>RGB lighting</label>
  <button class="btn sm danger" data-act="del-room" data-id="${r.id}">Delete</button><button class="btn sm ghost" data-act="desel">Close</button></div>
  <div class="sub">${PRIO[prioOf(r.type)].n}${r.survey&&r.survey.done?' · surveyed':''}</div>${roomFields(r)}</div>`;
}
function renderZoneTable(p,rooms){
  const types=roomTypes();
  return `<div class="card"><div class="row"><h3 style="flex:1">Zones on this floor</h3>${zonesOK(p)&&sample?`<button class="btn sm" data-act="read-all" ${S.layoutBusy?'disabled':''}>${ICON.spark}Read all room layouts</button>`:''}<button class="btn sm" data-act="add-room">${ICON.plus}Add without drawing</button></div>
  <div class="tablewrap"><table class="ztable"><thead><tr><th>Auto</th><th>Space</th><th>Type</th><th>Lights</th><th>Circuits</th><th>Curtains</th><th>Width ft</th><th>Retrofit</th><th>RGB</th></tr></thead><tbody>
  ${rooms.map(r=>`<tr class="${r.include?'':'off'} ${S.sel===r.id?'sel':''}"><td><input type="checkbox" data-act="inc" data-id="${r.id}" ${r.include?'checked':''} aria-label="Automate ${esc(r.name)}"></td>
   <td><span class="prio" style="background:${PRIO[prioOf(r.type)].c}"></span><a href="#" data-act="zone" data-id="${r.id}">${esc(r.name)}</a>${r.dims?`<div class="muted" style="font-size:11.5px">${esc(r.dims)}</div>`:''}</td>
   <td><select data-room="${r.id}" data-k="type">${types.map(t=>`<option ${t===r.type?'selected':''}>${esc(t)}</option>`).join('')}</select></td>
   <td><input type="number" min="0" value="${r.lights}" data-room="${r.id}" data-k="lights"></td><td><input type="number" min="0" value="${r.circ}" data-room="${r.id}" data-k="circ"></td>
   <td><input type="number" min="0" value="${r.open}" data-room="${r.id}" data-k="open"></td><td><input type="number" min="0" step="0.5" value="${r.width||0}" data-room="${r.id}" data-k="width"></td>
   <td><input type="checkbox" data-act="retro" data-id="${r.id}" ${r.retro?'checked':''}></td><td><input type="checkbox" data-act="rgb" data-id="${r.id}" ${rgbOn(r)?'checked':''} aria-label="RGB lighting in ${esc(r.name)}"></td></tr>`).join('')}
  </tbody></table></div></div>`;
}
function vrfSurvey(p){
  let r;try{r=calc(p);}catch(e){return '';}if(!tiersOn(p).some(k=>r[k].hasVrf)) return '';const V=p.vrf||{};
  const f=(k,l,ph,type)=>`<label class="f">${l}<input type="${type||'text'}" value="${esc(V[k]||'')}" placeholder="${ph||''}" data-vrf="${k}"></label>`;
  return `<div class="card"><h3>VRF / central AC</h3><div class="sub">${esc(VRF_TXT)}</div>
   <div class="fgrid" style="margin-top:8px"><label class="f">Brand (required)${vrfBrandSel(p)}</label>${f('model','Outdoor unit model','e.g. RXYQ12')}${f('indoor','Indoor units','e.g. 6','number')}
   ${f('outdoor','Master outdoor unit location','e.g. terrace, north side')}${f('controllerLoc','VRF controller box location','e.g. utility near AC isolator')}${f('cable','Cable run to outdoor unit (m)','e.g. 18','number')}</div>
   <label class="chk" style="margin-top:6px"><input type="checkbox" data-vrf="boxReady" ${V.boxReady?'checked':''}>Controller box ready (client)</label>
   ${!V.brand?'<div class="errbox">Confirm the VRF brand with the client.</div>':''}</div>`;
}
function boxSurvey(p){
  let res;try{res=calc(p);}catch(e){return '';}const t=pkgOf(p);const boxes=(res[t]&&res[t].boxes)||[];
  const anyTier=tiersOn(p).some(k=>(res[k].boxes||[]).length);if(!anyTier) return '';
  const B=p.boxes||{};const per=p.boxPer||'floor';const floorOf=n=>((p.rooms.find(r=>r.name===n)||{}).floor||1);
  return `<div class="card"><div class="row" style="flex-wrap:wrap;gap:8px"><h3 style="flex:1">Dedicated circuit box${boxes.length>1?'es':''}</h3><div class="seg"><button class="${per==='floor'?'on':''}" data-boxper="floor">One per floor</button><button class="${per==='room'?'on':''}" data-boxper="room">One per room</button></div></div>
   <div class="sub">${esc(BOX_TXT)}</div>
   ${boxes.length?boxes.map(rn=>{const k=per==='room'?rn:'Floor '+floorOf(rn);const b=B[k]||{};return `<div class="boxrow"><b>${esc(per==='room'?rn:'Floor '+floorOf(rn)+' (modules in '+rn+(per==='floor'?' and others':'')+')')}</b>
     <label class="f">Location<input type="text" value="${esc(b.loc||'')}" placeholder="e.g. inside the utility cupboard near the entry" data-box="${esc(k)}" data-k="loc"></label>
     <label class="chk"><input type="checkbox" data-box="${esc(k)}" data-k="ready" ${b.ready?'checked':''}>Box ready (client)</label></div>`;}).join(''):`<div class="muted">No relays or drivers in the ${esc(TIER_META[t].name)} package.</div>`}</div>`;
}
function renderSurvey(p){
  const rs=p.rooms.filter(r=>r.include);const done=rs.filter(r=>r.survey&&r.survey.done).length;
  if(!rs.length) return `<div class="card"><h3>Site survey</h3><div class="sub">Choose the spaces to automate on the plan first.</div></div>`;
  return `<div class="card"><div class="row"><h3 style="flex:1">Site survey</h3><span class="pill ${done===rs.length?'good':''}">${done} of ${rs.length} surveyed</span></div>
   <div class="prog" style="margin-top:8px"><i style="width:${Math.round(done/rs.length*100)}%"></i></div>
   <div class="sub" style="margin-top:8px">Survey values replace the floor-plan estimates. Once every space is surveyed the proposal says "Surveyed".</div></div>
  ${boxSurvey(p)}${vrfSurvey(p)}
  ${rs.map(r=>{const s=r.survey||{};return `<details class="sroom" ${S.openSurvey===r.id?'open':''} data-sid="${r.id}"><summary><span class="prio" style="background:${PRIO[prioOf(r.type)].c}"></span><b>${esc(r.name)}</b>${s.done?'<span class="pill good">Surveyed</span>':(s.neutral==='No'?'<span class="pill bad">No neutral</span>':'<span class="pill">To do</span>')}</summary>
   <div class="sbody">
    <div class="fgrid">
     <label class="f">Neutral wire at switchboard<select data-sv="${r.id}" data-k="neutral">${['','Yes','No'].map(v=>`<option value="${v}" ${s.neutral===v?'selected':''}>${v||'Not checked'}</option>`).join('')}</select></label>
     <label class="f">Switch box depth (mm)<input type="number" min="0" inputmode="numeric" value="${s.depth||''}" data-sv="${r.id}" data-k="depth"></label>
     <label class="f">Wi-Fi strength<select data-sv="${r.id}" data-k="wifi">${['','Good','OK','Poor'].map(v=>`<option value="${v}" ${s.wifi===v?'selected':''}>${v||'Not checked'}</option>`).join('')}</select></label>
     <label class="f">Light points<input type="number" min="0" inputmode="numeric" value="${r.lights}" data-room="${r.id}" data-k="lights"></label>
     <label class="f">Switch circuits<input type="number" min="0" inputmode="numeric" value="${r.circ}" data-room="${r.id}" data-k="circ"></label>
     <label class="f">Curtain openings<input type="number" min="0" inputmode="numeric" value="${r.open}" data-room="${r.id}" data-k="open"></label>
     <label class="f">Measured width (ft)<input type="number" min="0" step="0.5" inputmode="decimal" value="${r.width||0}" data-room="${r.id}" data-k="width"></label>
    </div>
    <label class="f">Notes<textarea rows="2" data-sv="${r.id}" data-k="notes">${esc(s.notes||'')}</textarea></label>
    <div class="photos">${(s.photos||[]).map(a=>`<img src="/_blob/${esc(a)}" alt="Site photo">`).join('')}<label class="btn sm" ${assets?'':'hidden'}>${ICON.camera}Add photos<input type="file" accept="image/*" multiple data-act="photo" data-id="${r.id}" hidden></label></div>
    <div class="row"><button class="btn ${s.done?'':'pri'}" data-act="survey-done" data-id="${r.id}">${s.done?'Mark as not surveyed':'Mark surveyed'}</button>${s.neutral==='No'?'<span class="muted">No neutral: consider Retrofit (relays) for this room.</span>':''}</div>
   </div></details>`;}).join('')}`;
}
function hubCard(p,t){
  const H=p.hubs||{};const sel=(k,v)=>`<select data-hub="${k}">${[['add','Gargoyle supplies it'],['existing','Client already has one'],['none','Not included']].map(([x,l])=>`<option value="${x}" ${(H[k]||'add')===x?'selected':''}>${l}</option>`).join('')}</select>`;
  const err=(t.hubMissing||[]).map(k=>`<div class="errbox"><b>${k==='aqara'?'No Aqara hub':'No Apple Home hub'} in this quote.</b> ${k==='aqara'?'An Aqara hub is needed to connect the switches and sensors.':'An Apple Home hub is needed for Apple Home, Siri and remote access.'} Does the client already have one?
    <div class="row" style="margin-top:6px;gap:6px"><button class="btn sm" data-hubset="${k}" data-v="existing">Yes – client has one</button><button class="btn sm pri" data-hubset="${k}" data-v="add">No – add a hub</button></div></div>`).join('');
  return `<div class="hubcard"><div class="row" style="gap:8px;flex-wrap:wrap"><b style="flex:1">Hubs – required for every project</b></div>
   <div class="kv" style="margin-top:6px"><label class="f">Aqara hub${sel('aqara')}</label>${H.aqara==='existing'?`<label class="f">Client's Aqara hub model<input type="text" value="${esc(H.aqaraModel||'')}" placeholder="e.g. M2, M3" data-hubm="aqaraModel"></label>`:''}
   <label class="f">Apple Home hub${sel('apple')}</label>${H.apple==='existing'?`<label class="f">Client's Apple hub<input type="text" value="${esc(H.appleModel||'')}" placeholder="e.g. Apple TV 4K, HomePod" data-hubm="appleModel"></label>`:''}</div>
   ${(t.hubNotes||[]).length?`<div class="muted" style="margin-top:4px">${t.hubNotes.map(esc).join(' · ')}</div>`:''}${err}</div>`;
}
function vrfBrandSel(p){const V=p.vrf||{};const known=VRF_BRANDS.includes(V.brand);
  return `<select data-vrf="brand"><option value="">Choose the brand…</option>${VRF_BRANDS.map(b=>`<option ${(known?V.brand:(V.brand?'Other':''))===b?'selected':''}>${b}</option>`).join('')}</select>${V.brand&&!known||V.brand==='Other'?`<input type="text" value="${esc(known?'':V.brand)}" placeholder="Brand name" data-vrf="brandOther" style="margin-top:6px">`:''}`;}
function vrfCard(p,t){
  const anyV=(()=>{try{const r=calc(p);return tiersOn(p).some(k=>r[k].hasVrf);}catch(e){return false;}})();if(!anyV) return '';const V=p.vrf||{};
  return `<div class="hubcard"><b>VRF / central AC control</b>${t.hasVrf?'':` <span class="muted">– not in ${esc(TIER_META[S.tier]?TIER_META[S.tier].name:'this')} package</span>`}
   <div class="kv" style="margin-top:6px"><label class="f">VRF system brand (required)${vrfBrandSel(p)}</label></div>
   <div class="muted" style="margin-top:4px">${esc(VRF_TXT)}</div>
   ${!V.brand?`<div class="errbox"><b>VRF brand not confirmed.</b> Confirm the brand of the client's VRF system with them before sending this quote – the controller must match it.</div>`:''}</div>`;
}
function vrfMissing(p){try{const r=calc(p);return tiersOn(p).some(k=>r[k].vrfBrandMissing);}catch(e){return false;}}
function hubErrors(p){try{const r=calc(p);return [...new Set(tiersOn(p).flatMap(k=>r[k].hubMissing||[]))];}catch(e){return [];}}
function renderQuote(){
  const p=P();if(!p) return `<div class="qsec"><div class="muted" style="padding-top:16px">Open a project to see its quote.</div></div>`;
  if(!S.settings||!S.catalog) return `<div class="qsec"><div class="busy"><span class="spin"></span>Loading prices…</div></div>`;
  if(!S.catalog.items.length) return `<div class="qsec" style="padding-top:16px"><div class="warnbox">No price list yet. Open Settings and upload your Zoho Items CSV export.</div></div>`;
  const inc=p.rooms.filter(r=>r.include);
  if(!inc.length) return `<div class="qsec" style="padding-top:16px"><h2 style="font-size:18px">Quote</h2><div class="muted">Map the zones and choose the spaces to automate.</div></div>`;
  const r=calc(p);const tiers=tiersOn(p);if(!tiers.includes(S.tier)) S.tier='Low';const t=r[S.tier];
  const allSurveyed=inc.every(x=>x.survey&&x.survey.done);
  const cards=tiers.map(k=>{const x=r[k];return `<div class="tcard ${k===S.tier?'on':''}" data-act="tier" data-t="${k}" role="button" tabindex="0"><span class="tn">${TIER_META[k].name}</span><span class="tl">${TIER_META[k].sub}</span><span class="tt">${inr(x.total)}</span><span class="tx">incl. GST</span><span class="mg cost"><span class="pill ${x.marginOk?'good':'bad'}">${Math.round(x.marginPct*100)}% margin</span></span></div>`;}).join('');
  const gstRows=t.intra?`<tr><td>CGST @ ${S.settings.pricing.gst*50}%</td><td>${inr(t.gst/2)}</td></tr><tr><td>SGST @ ${S.settings.pricing.gst*50}%</td><td>${inr(t.gst/2)}</td></tr>`:`<tr><td>IGST @ ${S.settings.pricing.gst*100}%</td><td>${inr(t.gst)}</td></tr>`;
  const groups=AREA_ORDER.map(a=>{const its=t.items.filter(i=>i.area===a);if(!its.length) return '';
    return `<tr class="cat"><td colspan="4">${esc(AREA_NAME[a]||a)}</td></tr>`+its.map(i=>`<tr><td>${swapCell(i)}<div class="where">${Object.entries(i.place).map(([k,v])=>esc(k)+(v!==1||/TRACK/.test(i.item)?' '+v+(/TRACK/.test(i.item)?' ft':''):'')).join(' · ')}</div></td><td class="r">${i.qty}</td><td class="r">${inr(i.rate*(1+S.settings.pricing.gst))}</td><td class="r">${inr(i.qty*i.rate*(1+S.settings.pricing.gst))}</td></tr>`).join('');}).join('');
  const custom=p.customOn?`<div class="card"><div class="row"><h3 style="flex:1">Custom package</h3><button class="btn sm ghost" data-act="custom-off">Remove</button></div><div class="sub">Pick which package each area comes from.</div>
    <div class="custom-grid">${AREAS.map(([a,lab])=>`<span>${a==='hubs'?'Apple hub':lab}</span><select data-custom="${a}">${(a==='hubs'?['Low','Mid','High']:['None',...TIERS]).map(v=>`<option value="${v}" ${(p.custom[a]||'Mid')===v?'selected':''}>${v==='None'?'Not included':TIER_META[v].name}</option>`).join('')}</select>`).join('')}</div></div>`:'';
  const revs=(p.revisions||[]).slice().reverse();
  return `<div class="qhead"><h2>Quote</h2>${allSurveyed?'<span class="pill good">Surveyed</span>':'<span class="pill">Estimated from plan</span>'}${p.customOn?'':`<button class="btn sm" data-act="custom-on">${ICON.plus}Custom package</button>`}</div>
  <div class="tiers" style="--n:${tiers.length}">${cards}</div>
  <div class="qsec">
   ${t.items.some(i=>i.area==='ambience'&&/Strip/.test(i.item))?`<div class="muted">Strip light prices are for one standard roll per room and may vary with the length of strip needed.</div>`:''}
   ${avoidBox(t)}
   ${(()=>{const cs=(p.changes||[]).map((c,i)=>[c,i]).filter(([c])=>(c.tiers||[]).includes(S.tier));return cs.length?`<div class="warnbox" style="background:none"><b>Device changes in this package</b>${cs.map(([c,i])=>`<div class="row" style="justify-content:space-between;margin-top:4px"><span>${esc(c.room)}: ${c.qty?c.qty+' × ':''}${esc(shortName(c.from))} ${c.to?'→ '+esc(shortName(c.to)):'removed'}</span><button class="btn sm" data-act="undo-change" data-i="${i}">Undo</button></div>`).join('')}</div>`:'';})()}
   ${t.missing.length?`<div class="warnbox">No price found for: ${t.missing.map(esc).join(', ')}. Check the names in Settings.</div>`:''}
   <div class="qgrid">
   <div class="card"><h3>Devices – ${TIER_META[S.tier].name}</h3><div class="sub">Prices include GST.</div><div class="tablewrap"><table class="bom"><thead><tr><th>Device · where it goes</th><th class="r">Qty</th><th class="r">Unit</th><th class="r">Amount</th></tr></thead><tbody>${groups}</tbody></table></div></div>
   <div class="card ledger-card"><h3>Price breakdown</h3><table class="sumtbl">
    <tr><td>Devices &amp; hardware</td><td>${inr(t.hw)}</td></tr>
    <tr><td>Installation &amp; integration (${Math.round(S.settings.pricing.install*100)}%${t.instBase<t.hw?', no charge on Apple and Sonos':''})</td><td>${inr(t.install)}</td></tr>
    <tr><td><label for="disc">Discount</label> <input id="disc" type="number" min="0" max="${maxDiscPct()}" step="0.5" style="width:64px" value="${Math.round(((p.discounts||{})[S.tier]||0)*1000)/10}" data-act="disc"> %</td><td>${t.disc?'−'+inr(t.disc):'–'}</td></tr>
    <tr><td>Total before GST</td><td>${inr(t.taxable)}</td></tr>${gstRows}
    <tr class="tot"><td>Total incl. GST</td><td>${inr(t.total)}</td></tr>
    <tr><td colspan="2" style="padding-top:12px;font-weight:500;text-align:left;font-family:var(--body)">Payment schedule</td></tr>${payRows(t.total)}
    <tr class="cost"><td class="muted">Your cost (hardware + labour)</td><td class="muted">${inr(t.cost+t.labour)}</td></tr>
    <tr class="cost"><td class="muted">Gross margin</td><td style="color:${t.marginOk?'var(--good)':'var(--bad)'}">${inr(t.margin)} · ${Math.round(t.marginPct*100)}%</td></tr>
   </table>
   <div class="muted" style="margin-top:6px">${esc(t.hubItem||'')}${t.camHubs?` + ${t.camHubs} camera/doorbell hub${t.camHubs>1?'s':''}`:''} for ${t.devices} devices · ${t.apple} Apple hub</div></div>
   </div>
   ${custom}
   <div class="card owner-only"><h3>Revisions</h3>${revs.length?`<div class="revs">${revs.map(v=>`<div class="rev"><b>v${v.v}</b> · ${new Date(v.at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}${v.label?' · '+esc(v.label):''}<ul>${v.changes.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></div>`).join('')}</div>`:'<div class="muted">Save a revision to keep this version. Generating a PDF saves one too.</div>'}</div>
  </div>`;
}

// ---------- chat ----------
let chatCtl=null;
function renderChatLog(){
  const p=P();const log=$('#chatlog');if(!log) return;
  const msgs=p?(p.chat||[]):[];
  log.innerHTML=(msgs.length?'':`<div class="muted">Ask for changes in plain words. For example:</div><div class="chips"><button data-act="chip">Add an outdoor camera to the north balcony in Signature</button><button data-act="chip">Make the master toilet a retrofit room</button><button data-act="chip">Give Comfort a 5% discount</button><button data-act="chip">Which package suits a ₹8 lakh budget?</button></div>`)+
   msgs.map(m=>`<div class="msg ${m.role==='user'?'u':'a'}">${fmt(m.content)}</div>`).join('')+(S.chatBusy?`<div class="msg a thinking" id="live">${S.chatLive?fmt(S.chatLive):'Thinking…'}</div>`:'');
  log.scrollTop=log.scrollHeight;
  $('#chatsend').disabled=!sample||!p;$('#chatstop').hidden=!S.chatBusy;$('#chatsend').hidden=!!S.chatBusy;
}
function fmt(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');}
function projectBrief(p){
  const r=calc(p);
  return JSON.stringify({client:p.client,site:p.site,floors:p.floors,clientState:p.clientState,
    rooms:p.rooms.map(x=>({id:x.id,name:x.name,type:x.type,floor:x.floor,include:x.include,rgb:rgbOn(x),lights:x.lights,circuits:x.circ,curtainOpenings:x.open,widthFt:x.width,retrofit:x.retro,surveyed:!!(x.survey&&x.survey.done)})),
    extras:p.extras,discounts:p.discounts,customOn:p.customOn,custom:p.custom,addons:p.addons||[],deviceChanges:p.changes||[],modelSwaps:p.swaps||{},
    totals:Object.fromEntries(tiersOn(p).map(t=>[TIER_META[t].name+' ('+t+')',{hardware:Math.round(r[t].hw),install:Math.round(r[t].install),totalInclGST:Math.round(r[t].total),marginPct:Math.round(r[t].marginPct*100)}]))});
}
function chatRules(p){
  return `You are the quoting assistant inside Gargoyle's home-automation quote app (Siliguri, India). You help Abhav, the owner, adjust the quote for the project below. Be brief and practical; give amounts in ₹ with Indian commas.
Packages in price order: Low = "Essential" (Z1 Pro smart switches on every circuit, the client's own lights), Plus = "Enhanced" (Essential + video doorbell, smart lock, curtains in the master bedroom), Select = "Select" (smart lights in living/dining/den, curtains in all bedrooms, motion+light sensors, indoor camera), every bedroom has an entry switch plus two bedside switches (room field bedside), Mid = "Comfort" (smart downlights + smart switches), High = "Signature" (smart lights + switches with premium upgrades: presence sensors, C3 curtains, doorbell hub, U400 lock, camera hub, HomeView). Rooms with RGB on get a Govee strip light (Essential: Strip Light S, Comfort: Strip Light 2 Pro, Signature: COB strip; price varies with length); Den / Theatre rooms have RGB on by default and Signature adds a TV backlight. An optional Custom package mixes areas from each. The first proposal should feel affordable: suggest add-ons rather than loading the base packages.
House rules: installation is not charged on Apple and Sonos products (including the Sonos wall mount), and the minimum installation charge only applies once the other hardware reaches ₹50,000; the maximum discount is 10% and only Abhav gives discounts. Aqara hubs are sized by price: an M100 for a single-floor build of up to 20 devices, otherwise M200s (40 devices each, at least one per floor) or one M3 (127 devices) plus M200s, whichever is cheaper; camera/doorbell hubs (G410, G350, G3) count toward hub capacity; one device model per job in a package; no wireless switches; no smoke alarms, water/gas leak sensors, valve controllers, temperature sensors, geyser switches or VRF unless asked (turn them on with set_extra); curtains = Zigbee controller + adjustable track (Comfort) or C3 + track per foot (Signature); installation ${Math.round(S.settings.pricing.install*100)}% of hardware; GST ${Math.round(S.settings.pricing.gst*100)}%.
Use the tools to change the project; prices come from the price list only (use search_catalog for exact item names before add_addon, change_device or swap_model). To remove or replace particular devices in a room, call get_quote first to see the exact item names and rooms, then change_device (omit replace_with to remove). To change a model everywhere in a package, use swap_model. Undo with undo_change or swap_model back to the default. Product ratings decide which model to use: within each group prefer #1, then #2; never choose an item rated Avoid unless Abhav asks for it, and point out any Avoid item already in the quote. Ratings marked Special are for that situation only. Use get_ratings to see them; search_catalog also shows each item's rating. After changing, say what changed and the new totals in one or two lines. Never invent prices.
Current project: ${projectBrief(p)}`;
}
function chatTools(p){
  const find=id=>p.rooms.find(r=>r.id===id||r.name.toLowerCase()===String(id).toLowerCase());
  const touch=()=>{saveProject(p);render();};
  return [
   {name:'update_rooms',description:'Change fields of existing rooms. Fields: name, type, include (bool), lights, circ (switch circuits), bedside (bedside switches), open (curtain openings), width (ft per opening), retro (bool), rgb (bool: RGB strip lighting in the room). Returns the updated rooms.',
    inputSchema:{type:'object',properties:{updates:{type:'array',items:{type:'object',properties:{id:{type:'string',description:'room id or exact name'},name:{type:'string'},type:{type:'string'},include:{type:'boolean'},lights:{type:'number'},circ:{type:'number'},bedside:{type:'number'},open:{type:'number'},width:{type:'number'},retro:{type:'boolean'},rgb:{type:'boolean'}},required:['id']}}},required:['updates']},
    execute:({updates})=>{const out=[];for(const u of updates||[]){const r=find(u.id);if(!r) throw new Error('No room '+u.id);for(const k of ['name','type','include','lights','circ','bedside','open','width','retro','rgb']) if(u[k]!==undefined) r[k]=(['lights','circ','bedside','open','width'].includes(k))?Math.max(0,+u[k]||0):u[k];out.push({id:r.id,name:r.name,include:r.include});}touch();return out;}},
   {name:'add_room',description:'Add a new space to the project (no outline on the plan). Returns its id.',
    inputSchema:{type:'object',properties:{name:{type:'string'},type:{type:'string',enum:roomTypes()},floor:{type:'number'},lights:{type:'number'},circ:{type:'number'},open:{type:'number'},width:{type:'number'},include:{type:'boolean'}},required:['name','type']},
    execute:(a)=>{const r={id:uid('r'),name:String(a.name),type:roomTypes().includes(a.type)?a.type:'Store',floor:+a.floor||S.floor,dims:'',box:null,lights:+a.lights||0,circ:+a.circ||0,open:+a.open||0,width:+a.width||0,retro:false,include:a.include!==false,survey:null};p.rooms.push(r);touch();return {id:r.id};}},
   {name:'set_extra',description:'Turn an optional item on or off: smoke (smoke alarm in kitchen), geyser (20A switch per toilet), vrf (VRF controller), leak (water leak sensors in kitchen/toilets/utility), gas (LPG detector in kitchen). tiers = which packages get it: any of Low, Plus, Select, Mid, High, Custom.',
    inputSchema:{type:'object',properties:{key:{type:'string',enum:['smoke','geyser','vrf','leak','gas']},on:{type:'boolean'},tiers:{type:'array',items:{type:'string',enum:['Low','Plus','Select','Mid','High','Custom']}}},required:['key','on']},
    execute:({key,on,tiers})=>{p.extras[key]={on:!!on,tiers:tiers&&tiers.length?tiers:(p.extras[key]?.tiers||['High'])};touch();return p.extras[key];}},
   {name:'set_discount',description:'Set a package discount as a percentage (0-10; 10% is the maximum Abhav allows). tier: Low, Plus, Select, Mid, High or Custom.',
    inputSchema:{type:'object',properties:{tier:{type:'string',enum:['Low','Plus','Select','Mid','High','Custom']},percent:{type:'number'}},required:['tier','percent']},
    execute:({tier,percent})=>{p.discounts[tier]=Math.max(0,Math.min(maxDiscPct(),+percent||0))/100;if(+percent>maxDiscPct()){touch();return {tier,percent:maxDiscPct(),note:'Capped at the '+maxDiscPct()+'% maximum discount'};}touch();return {tier,percent:p.discounts[tier]*100};}},
   {name:'search_catalog',description:'Find price-list items (including Apple devices) by words in their name. Returns up to 12 {name, rate_ex_gst, group, rating}, best-rated first.',
    inputSchema:{type:'object',properties:{query:{type:'string'}},required:['query']},
    execute:({query})=>{const w=String(query).toLowerCase().split(/\s+/).filter(Boolean);const all=S.catalog.items.map(i=>({name:i.n,rate_ex_gst:i.rate})).concat((S.settings.apple||[]).filter(a=>!S.catalog.byName[a.name]).map(a=>({name:a.name,rate_ex_gst:priceOf(a.name,S.settings,S.catalog).rate})));return all.filter(i=>w.every(x=>i.name.toLowerCase().includes(x))).sort((a,b)=>ratingRank(a.name)-ratingRank(b.name)).slice(0,12).map(i=>{const r=ratingOf(i.name);return r?{...i,group:r.group,rating:r.avoid?'avoid':(r.priority||null),note:r.note||undefined}:i;});}},
   {name:'get_ratings',description:'Product ratings by group: which item is first choice (#1), second, special-purpose, or Avoid. Optional group name filter (words).',
    inputSchema:{type:'object',properties:{group:{type:'string'}}},
    execute:({group})=>{const R=S.settings.ratings||{};const w=String(group||'').toLowerCase().split(/\s+/).filter(Boolean);return Object.fromEntries(Object.entries(R).filter(([g])=>w.every(x=>g.toLowerCase().includes(x))).map(([g,L])=>[g,L.map(r=>({item:r.item,rating:r.avoid?'avoid':(r.priority||null),note:r.note||undefined}))]));}},
   {name:'add_addon',description:'Add an extra device to a room (or "Whole house") for chosen packages. item must be an exact price-list name.',
    inputSchema:{type:'object',properties:{room:{type:'string'},item:{type:'string'},qty:{type:'number'},tiers:{type:'array',items:{type:'string',enum:['Low','Plus','Select','Mid','High','Custom']}}},required:['room','item','qty','tiers']},
    execute:(a)=>{if(!S.catalog.byName[a.item]&&!(S.settings.apple||[]).some(x=>x.name===a.item)) throw new Error('Not in the price list: '+a.item);const room=a.room==='Whole house'?'Whole house':(find(a.room)||{}).name;if(!room) throw new Error('No room '+a.room);p.addons=(p.addons||[]).concat([{room,item:a.item,qty:+a.qty||1,tiers:a.tiers}]);touch();return {addons:p.addons};}},
   {name:'change_device',description:'Remove or replace devices in one room for chosen packages. item = the exact name shown by get_quote in that room; qty = how many to change (omit for all of them in that room); replace_with = exact price-list name of the new device (omit to just remove). Returns the list of changes.',
    inputSchema:{type:'object',properties:{room:{type:'string'},item:{type:'string'},qty:{type:'number'},replace_with:{type:'string'},tiers:{type:'array',items:{type:'string',enum:['Low','Plus','Select','Mid','High','Custom']}}},required:['room','item','tiers']},
    execute:(a)=>{const known=n=>S.catalog.byName[n]||(S.settings.apple||[]).some(x=>x.name===n);if(a.replace_with&&!known(a.replace_with)) throw new Error('Not in the price list: '+a.replace_with);const room=(find(a.room)||{}).name;if(!room) throw new Error('No room '+a.room);
      const r=calc(p);const hit=(a.tiers||[]).filter(t=>r[t]&&r[t].items.some(i=>(i.item===a.item||i.orig===a.item)&&i.place[room]));if(!hit.length) throw new Error(a.item+' is not in '+room+' in those packages. Call get_quote to see the exact names.');
      p.changes=(p.changes||[]).concat([{room,from:a.item,to:a.replace_with||null,qty:+a.qty>0?+a.qty:null,tiers:hit}]);touch();return {changes:p.changes};}},
   {name:'undo_change',description:'Undo a device change made with change_device, by its position in the changes list (0-based).',
    inputSchema:{type:'object',properties:{index:{type:'number'}},required:['index']},
    execute:({index})=>{(p.changes||[]).splice(+index,1);touch();return {changes:p.changes||[]};}},
   {name:'swap_model',description:'Change a device model everywhere in the chosen packages (e.g. every Z1 Pro Double becomes an H1 Double). from = the default model name; to = exact price-list name, or the same as from to go back to the default.',
    inputSchema:{type:'object',properties:{from:{type:'string'},to:{type:'string'},tiers:{type:'array',items:{type:'string',enum:['Low','Plus','Select','Mid','High','Custom']}}},required:['from','to','tiers']},
    execute:({from,to,tiers})=>{const known=n=>S.catalog.byName[n]||(S.settings.apple||[]).some(x=>x.name===n);if(!known(to)) throw new Error('Not in the price list: '+to);p.swaps=p.swaps||{};for(const t of tiers){p.swaps[t]=p.swaps[t]||{};if(to===from) delete p.swaps[t][from];else p.swaps[t][from]=to;}touch();return {swaps:p.swaps};}},
   {name:'remove_addon',description:'Remove an extra device added earlier, by its position in the addons list (0-based).',
    inputSchema:{type:'object',properties:{index:{type:'number'}},required:['index']},
    execute:({index})=>{p.addons.splice(+index,1);touch();return {addons:p.addons};}},
   {name:'set_custom',description:'Turn the Custom package on/off and choose which package each area comes from. areas keys: lighting, ambience, controls, sensors, curtains, entrance, cameras, safety (values None, Low, Plus, Select, Mid, High). Hubs follow the device count.',
    inputSchema:{type:'object',properties:{on:{type:'boolean'},areas:{type:'object'}},required:['on']},
    execute:({on,areas})=>{p.customOn=!!on;Object.assign(p.custom,areas||{});touch();return {customOn:p.customOn,custom:p.custom};}},
   {name:'get_quote',description:'Get the device list and totals for one package (Low, Plus, Select, Mid, High or Custom).',
    inputSchema:{type:'object',properties:{tier:{type:'string'}},required:['tier']},
    execute:({tier})=>{const r=calc(p)[tier];if(!r) throw new Error('No package '+tier);return {total:Math.round(r.total),hardware:Math.round(r.hw),items:r.items.map(i=>({item:i.item,defaultModel:i.orig!==i.item?i.orig:undefined,qty:i.qty,rate:i.rate,where:i.place}))};}}
  ];
}
async function sendChat(text){
  const p=P();if(!p||!sample||!text.trim()||S.chatBusy) return;
  p.chat=(p.chat||[]).concat([{role:'user',content:text.trim()}]);
  S.chatBusy=true;S.chatLive='';renderChatLog();
  chatCtl=new AbortController();
  const turns=p.chat.slice(-16);while(turns.length&&turns[0].role!=='user') turns.shift();
  try{
    const {text:ans}=await sample([{role:'user',content:chatRules(p)},...turns],{cache:false,signal:chatCtl.signal,tools:chatTools(p),onText:({text})=>{S.chatLive=text;const l=$('#live');if(l){l.innerHTML=fmt(text);l.classList.remove('thinking');}}});
    p.chat.push({role:'assistant',content:ans});
  }catch(e){
    const keep=e&&e.text?e.text:'';
    const msg=e.code==='cancelled'?'Stopped.':e.code==='not_granted'?'Claude access was not allowed for this app.':e.code==='rate_limited'?'Claude is busy – try again shortly.':e.code==='tools_unavailable'?'This view cannot let Claude change the project.':'Something went wrong – try again.';
    p.chat.push({role:'assistant',content:(keep?keep+'\n\n':'')+msg});
  }
  p.chat=p.chat.slice(-40);S.chatBusy=false;S.chatLive='';saveProject(p);render();
}

// ---------- settings sheet ----------
function openSettings(){S.sheet='settings';renderSheet();}
function renderSheet(){
  let el=$('#sheet');if(!S.sheet){if(el) el.remove();return;}
  if(!el){el=document.createElement('div');el.id='sheet';el.className='sheet';document.body.appendChild(el);}
  const st=S.settings,b=st.business,pr=st.pricing;
  const names=S.catalog.items.map(i=>i.n).concat((st.apple||[]).map(a=>a.name));
  const opts=v=>`<option value=""></option>`+names.map(n=>`<option ${n===v?'selected':''}>${esc(n)}</option>`).join('');
  const roleLab={light:'Smart light (Comfort & Signature)',sw1:'Smart switch – 1 circuit',sw2:'Smart switch – 2 circuits',sw3:'Smart switch – 3 circuits',sw4:'Smart switch – 4 circuits',relay:'Relay (retrofit rooms)',bedside:'Bedside switch (bedrooms, ×2)',curtainMid:'Curtain motor (Comfort)',trackMid25:'Track up to 2.5 m (Comfort)',trackMid35:'Track up to 3.5 m (Comfort)',trackMid45:'Track up to 4.5 m (Comfort)',curtainHigh:'Curtain motor (Signature)',trackHighFt:'Track per foot (Signature)',vrf:'VRF controller',stripLow:'RGB strip – Essential',stripPlus:'RGB strip – Enhanced',stripSelect:'RGB strip – Select',stripMid:'RGB strip – Comfort',stripHigh:'RGB strip – Signature',hubSmall:'Aqara hub – small builds',hubLarge:'Aqara hub – default',hubXL:'Aqara hub – large builds',appleLow:'Apple hub – Essential',applePlus:'Apple hub – Enhanced',appleSelect:'Apple hub – Select',appleMid:'Apple hub – Comfort',appleHigh:'Apple hub – Signature'};
  el.innerHTML=`<div class="shd"><h2>Settings</h2><button class="btn pri" data-act="close-sheet">Done</button></div><div class="sbd">
   ${insightsCard()}${zbSettingsCard()}${workflowSettingsCard()}
   <div class="card"><h3>Price list</h3><div class="sub">${S.catalog.items.length} items${S.catalog.updated?' · updated '+esc(S.catalog.updated):''}. Upload a fresh Zoho Items CSV export whenever prices change.</div>
    <label class="btn pri">${ICON.upload}Upload Zoho CSV<input type="file" accept=".csv,text/csv" data-act="csv" hidden></label></div>
   <div class="card"><h3>Business details</h3><div class="sub">Shown on every proposal.</div><div class="kv">
    ${[['name','Business name'],['gstin','GSTIN'],['phone','Phone'],['email','Email'],['state','State']].map(([k,l])=>`<label class="f">${l}<input type="text" value="${esc(b[k]||'')}" data-set="business.${k}"></label>`).join('')}
    <label class="f" style="grid-column:1/-1">Address (one line per row)<textarea rows="3" data-set="business.address">${esc((b.address||[]).join('\n'))}</textarea></label></div></div>
   <div class="card"><h3>Pricing rules</h3><div class="kv">
    ${[['install','Installation % of hardware',100],['maxDiscount','Maximum discount %',100],['minInstallFrom','Apply minimum installation from hardware of (₹)',1],['minInstall','Minimum installation (₹)',1],['gst','GST %',100],['labourCost','Your labour cost % of installation',100],['floorMargin','Floor margin %',100],['smallHubMax','Use M100 up to (devices, single floor)',1],['devPerHub','Devices per M200',1],['devPerLargeHub','Devices per M3',1],['floorsPerApple','Floors per Apple hub',1],['validityDays','Proposal valid for (days)',1]].map(([k,l,m])=>`<label class="f">${l}<input type="number" step="any" value="${Math.round(pr[k]*m*100)/100}" data-set="pricing.${k}" data-mul="${m}"></label>`).join('')}</div></div>
   <div class="card"><h3>Apple devices</h3><div class="sub">Not in Zoho; priced here from MRP incl. GST.</div><div class="tablewrap"><table class="ztable"><thead><tr><th>Name</th><th>MRP incl. GST</th><th>Purchase % of rate</th><th>HSN</th><th></th></tr></thead><tbody>
    ${(st.apple||[]).map((a,i)=>`<tr><td><input type="text" value="${esc(a.name)}" data-apple="${i}" data-k="name"></td><td><input type="number" value="${a.mrp}" data-apple="${i}" data-k="mrp" style="width:90px"></td><td><input type="number" value="${Math.round(a.purchasePct*100)}" data-apple="${i}" data-k="purchasePct" style="width:70px"></td><td><input type="text" value="${esc(a.hsn||'')}" data-apple="${i}" data-k="hsn" style="width:100px;min-width:0"></td><td><button class="btn sm danger" data-act="del-apple" data-i="${i}">Remove</button></td></tr>`).join('')}
    </tbody></table></div><button class="btn sm" data-act="add-apple" style="margin-top:8px">${ICON.plus}Add device</button></div>
   ${ratingsCard()}
   <div class="card"><h3>Device used for each role</h3><div class="kv">${Object.keys(roleLab).map(k=>`<label class="f">${roleLab[k]}<select data-role="${k}">${opts(st.roles[k])}</select></label>`).join('')}</div></div>
   <div class="card"><h3>Package rules</h3><div class="kv"><label class="f">Select: smart lights in these room types<input type="text" value="${esc(((st.tierRules||{}).keyLightRooms||['Living','Dining','Den / Theatre']).join(', '))}" data-tr="keyLightRooms"></label><label class="f">Enhanced: curtains in (type, or "Master bedroom")<input type="text" value="${esc(((st.tierRules||{}).keyCurtainRooms||['Master bedroom']).join(', '))}" data-tr="keyCurtainRooms"></label><label class="f">Select: curtains in<input type="text" value="${esc(((st.tierRules||{}).selectCurtainRooms||['Master bedroom','Bedroom']).join(', '))}" data-tr="selectCurtainRooms"></label></div></div>
   <div class="card"><h3>Optional items (added only when asked)</h3><div class="kv">${[['smoke','Smoke alarm'],['geyser','Geyser switch'],['waterLeak','Water leak sensor'],['gas','Gas detector']].map(([k,l])=>`<label class="f">${l}<select data-xitem="${k}">${opts(st.extras[k])}</select></label>`).join('')}</div></div>
   <div class="card"><h3>Room packages</h3><div class="sub">Fixed items added to every room of a type in each package. Lights, switches, curtains and hubs are added automatically.</div><div class="tablewrap"><table class="ztable"><thead><tr><th>Room type</th><th>Package</th><th>Item</th><th>Qty</th><th></th></tr></thead><tbody>
    ${st.packages.map((k,i)=>`<tr><td><select data-pk="${i}" data-k="type">${roomTypes().map(t=>`<option ${t===k.type?'selected':''}>${esc(t)}</option>`).join('')}</select></td><td><select data-pk="${i}" data-k="tier">${TIERS.map(t=>`<option value="${t}" ${t===k.tier?'selected':''}>${TIER_META[t].name}</option>`).join('')}</select></td><td><select data-pk="${i}" data-k="item" style="max-width:340px">${opts(k.item)}</select></td><td><input type="number" min="0" value="${k.qty}" data-pk="${i}" data-k="qty"></td><td><button class="btn sm danger" data-act="del-pk" data-i="${i}">Remove</button></td></tr>`).join('')}
    </tbody></table></div><button class="btn sm" data-act="add-pk" style="margin-top:8px">${ICON.plus}Add line</button></div>
   <div class="card"><h3>Zone priorities</h3><div class="sub">Decides which spaces start ticked (Essential and Recommended).</div><div class="kv">${zonesOf().map((z,i)=>`<label class="f">${esc(z.type)}<select data-zone="${i}">${[1,2,3,4].map(v=>`<option value="${v}" ${z.priority===v?'selected':''}>${v} – ${PRIO[v].n}</option>`).join('')}</select></label>`).join('')}</div>
    <div class="row" style="margin-top:8px"><input type="text" id="newzone" placeholder="New room type"><button class="btn sm" data-act="add-zone">${ICON.plus}Add type</button></div></div>
  </div>`;
}
function parseCSV(text){
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
    else if(c==='"') q=true; else if(c===','){row.push(f);f='';} else if(c==='\n'){row.push(f);rows.push(row);row=[];f='';} else if(c!=='\r') f+=c;}
  if(f||row.length){row.push(f);rows.push(row);}
  return rows;
}
async function importCSV(file){
  const rows=parseCSV(await file.text());const h=rows[0].map(x=>x.trim());const ix=k=>h.indexOf(k);
  const iN=ix('Item Name'),iS=ix('SKU'),iR=ix('Rate'),iP=ix('Purchase Rate'),iH=ix('HSN/SAC'),iSt=ix('Status');
  if(iN<0||iR<0){toast('That file has no "Item Name" and "Rate" columns. Export Items from Zoho as CSV.');return;}
  const num=s=>parseFloat(String(s||'').replace(/INR|,/g,'').trim())||0;
  const items=rows.slice(1).filter(r=>r[iN]&&(iSt<0||!r[iSt]||r[iSt]==='Active')).map(r=>({n:r[iN].trim(),sku:iS>=0?r[iS]:'',hsn:iH>=0?r[iH]:'',rate:num(r[iR]),pur:iP>=0?num(r[iP]):0}));
  const old=S.catalog.byName||{};let changed=0;for(const it of items) if(old[it.n]&&old[it.n].rate!==it.rate) changed++;
  S.catalog=indexCatalog({items,updated:new Date().toISOString().slice(0,10),source:file.name});saveCatalog();
  toast(`${items.length} items loaded · ${changed} price changes.`);renderSheet();render();
}

// ---------- dialogs ----------
function dialog(html){let o=$('#dlg');if(o) o.remove();o=document.createElement('div');o.id='dlg';o.className='overlay';o.innerHTML=`<div class="dialog" role="dialog" aria-modal="true">${html}</div>`;document.body.appendChild(o);const f=o.querySelector('input,button');if(f) f.focus();}
function closeDialog(){const o=$('#dlg');if(o) o.remove();}
function newProjectDialog(){
  dialog(`<h3>New project</h3><form id="npform" style="display:grid;gap:10px">
   <label class="f">Client name<input type="text" id="np-client" required></label>
   <label class="f">Site<input type="text" id="np-site" placeholder="e.g. 4BHK, Sevoke Road"></label>
   <div class="row"><label class="f" style="flex:1">Floors<input type="number" id="np-floors" min="1" value="1"></label>
   <label class="f" style="flex:2">Client's state<input type="text" id="np-state" value="${esc(S.settings?S.settings.business.state:'West Bengal')}"></label></div>
   <div class="row"><span class="spacer"></span><button type="button" class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" type="submit">Create</button></div></form>`);
}
function createProject(){
  const fl=Math.max(1,Math.min(6,+$('#np-floors').value||1));
  const p={id:uid('p'),client:$('#np-client').value.trim()||'New client',site:$('#np-site').value.trim(),floors:fl,clientState:$('#np-state').value.trim(),created:new Date().toISOString(),
    plans:Array.from({length:fl},(_,i)=>({floor:i+1,label:fl>1?(i===0?'Ground floor':'Floor '+(i+1)):'Floor plan',asset:null,w:0,h:0})),rooms:[],
    extras:{smoke:{on:false,tiers:['Mid','High']},geyser:{on:false,tiers:['High']},leak:{on:false,tiers:['Mid','High']},gas:{on:false,tiers:['Mid','High']},vrf:{on:false,tiers:['High']}},
    zonesConfirmed:false,questionsAnswered:false,discounts:{Low:0,Plus:0,Select:0,Mid:0,High:0,Custom:0},customOn:false,custom:{lighting:'Mid',ambience:'Mid',controls:'Mid',sensors:'Mid',curtains:'Mid',entrance:'Mid',cameras:'Mid',safety:'Mid',hubs:'Mid'},addons:[],revisions:[],chat:[],_local:true};
  S.projects.unshift(p);S.cur=p.id;S.floor=1;S.sel=null;S.view='plan';S.center='plan';closeDialog();saveProject(p,true);render();
}
function pdfDialog(){
  const p=P();const tiers=tiersOn(p);const def=tiers.includes(S.tier)?S.tier:tiers[0];
  dialog(`<h3>Proposal PDF</h3><div>Include the device breakdown with pricing for each package?</div>
  <label class="f" style="margin-top:10px">Room layouts (one page per room)<select id="pdflayout">${tiers.map(t=>`<option value="${t}" ${t===def?'selected':''}>${esc(TIER_META[t].name)} package</option>`).join('')}<option value="">No room layouts</option></select></label>
  <div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn" data-act="pdf-go" data-b="0">Without breakdown</button><button class="btn pri" data-act="pdf-go" data-b="1">With breakdown</button></div>`);
}
async function readAllLayouts(){
  const p=P();const rs=p.rooms.filter(r=>r.include&&r.box&&!(r.layout&&r.layout.src==='claude'));
  if(!rs.length){toast('Every included room has already been read.');return;}
  let ok=0;for(const r of rs){S.busy=`Reading room layouts… ${ok+1} of ${rs.length}`;render();if(await readLayout(r,true)) ok++;}
  S.busy=null;render();toast(`Read ${ok} of ${rs.length} rooms`);
}
let toastT;function toast(m){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';t.setAttribute('role','status');document.body.appendChild(t);}t.textContent=m;clearTimeout(toastT);toastT=setTimeout(()=>t.remove(),4200);}

// ---------- events ----------
document.addEventListener('click',async e=>{
  const a=e.target.closest('[data-act]');if(!a) return;const act=a.dataset.act;const p=P();
  if(a.tagName==='INPUT'&&(a.type==='checkbox'||a.type==='file')) return; // handled on change
  if(a.tagName==='A') e.preventDefault();
  switch(act){
    case 'view': S.view=a.dataset.v;if(S.view==='survey') S.center='survey';if(S.view==='plan') S.center='plan';render();try{window.scrollTo({top:0});}catch(e){}if(S.view==='chat') setTimeout(()=>{const l=$('#chatlog');if(l) l.scrollTop=l.scrollHeight;},60);break;
    case 'center': S.center=a.dataset.v;render();break;
    case 'new-project': if(!S.settings){toast('Still loading – try again in a moment.');break;} newProjectDialog();break;
    case 'close-dlg': closeDialog();break;
    case 'open-project': S.cur=a.dataset.id;S.sel=null;S.floor=1;if(window.innerWidth<900) S.view='plan';render();break;
    case 'floor': S.floor=+a.dataset.f;S.sel=null;render();break;
    case 'add-floor': {const n=Math.max(...p.plans.map(x=>x.floor))+1;p.plans.push({floor:n,label:'Floor '+n,asset:null,w:0,h:0});p.floors=p.plans.length;S.floor=n;saveProject(p);render();break;}
    case 'map': mapZones(S.floor);break;
    case 'draw': S.draw=!S.draw;render();break;
    case 'zone': {if(S.draw) break;const r=p.rooms.find(x=>x.id===a.dataset.id);if(a.tagName==='A') e.preventDefault();if(a.tagName!=='A'&&!zonesOK(p)){r.include=!r.include;saveProject(p);}S.sel=r.id;render();if(zonesOK(p)) setTimeout(()=>{const z=$('.zonecard');if(z) z.scrollIntoView({behavior:'smooth',block:'start'});},40);break;}
    case 'relayout': {const r=p.rooms.find(x=>x.id===a.dataset.id);readLayout(r);break;}
    case 'read-all': readAllLayouts();break;
    case 'desel': S.sel=null;render();break;
    case 'del-room': {const r=p.rooms.find(x=>x.id===a.dataset.id);dialog(`<h3>Delete ${esc(r.name)}?</h3><div>This removes the zone from the plan and the quote.</div><div class="row"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" data-act="del-room-go" data-id="${r.id}">Delete</button></div>`);break;}
    case 'del-room-go': p.rooms=p.rooms.filter(x=>x.id!==a.dataset.id);S.sel=null;closeDialog();saveProject(p);render();break;
    case 'add-room': {const r={id:uid('r'),name:'New space',type:'Bedroom',floor:S.floor,dims:'',box:null,lights:4,circ:2,open:0,width:0,retro:false,include:true,survey:null};p.rooms.push(r);S.sel=r.id;saveProject(p);render();break;}
    case 'grp': {const on=a.dataset.on==='1';for(const r of p.rooms) if(prioOf(r.type)===+a.dataset.p) r.include=on;saveProject(p);render();break;}
    case 'confirm-zones': S.lastAction='confirm spaces';p.zonesConfirmed=true;saveProject(p);render();break;
    case 'extra': {const k=a.dataset.k,v=a.dataset.v;p.extras[k]=v==='off'?{on:false,tiers:p.extras[k]?.tiers||['High']}:{on:true,tiers:v.split(',').concat(p.customOn?['Custom']:[])};saveProject(p);render();break;}
    case 'state': p.clientState=a.dataset.v==='Other'?'Other':a.dataset.v;saveProject(p);render();break;
    case 'answer': S.lastAction='answer questions';p.questionsAnswered=true;saveProject(p);S.view='quote';render();break;
    case 'tier': S.tier=a.dataset.t;render();break;
    case 'custom-on': p.customOn=true;S.tier='Custom';saveProject(p);render();break;
    case 'custom-off': p.customOn=false;S.tier='Mid';saveProject(p);render();break;
    case 'revision': {const v=saveRevision(p);toast('Saved as v'+v);render();break;}
    case 'pdf': pdfDialog();break;
    case 'pdf-go': {const lt=($('#pdflayout')||{}).value||'';closeDialog();Promise.resolve(makePDF(p,a.dataset.b==='1',lt)).then(ok=>{if(!ok) return;p.proposalAt=today();if(stageIdx(p)<2) setStage(p,'Proposal sent');else{saveProject(p);ntAuto(p,'proposal sent');}});break;}
    case 'settings': openSettings();break;
    case 'close-sheet': S.sheet=null;renderSheet();render();break;
    case 'survey-done': {const r=p.rooms.find(x=>x.id===a.dataset.id);r.survey=Object.assign({},r.survey||{},{done:!(r.survey&&r.survey.done),at:new Date().toISOString()});S.openSurvey=r.id;saveProject(p);render();break;}
    case 'chat-stop': if(chatCtl) chatCtl.abort();break;
    case 'chip': $('#chatinput').value=a.textContent;$('#chatinput').focus();break;
    case 'undo-change':{const pp=P();if(pp&&pp.changes){pp.changes.splice(+a.dataset.i,1);saveProject(pp);render();toast('Change undone');}break;}
    case 'add-apple': S.settings.apple.push({name:'New Apple device',mrp:0,purchasePct:0.95,hsn:''});saveSettings();renderSheet();break;
    case 'del-apple': S.settings.apple.splice(+a.dataset.i,1);saveSettings();renderSheet();render();break;
    case 'add-pk': S.settings.packages.push({type:'Living',tier:'Mid',item:'',qty:1,mesh:1,hub:0});saveSettings();renderSheet();break;
    case 'del-pk': S.settings.packages.splice(+a.dataset.i,1);saveSettings();renderSheet();render();break;
    case 'add-zone': {const v=$('#newzone').value.trim();if(v&&!zonesOf().some(z=>z.type===v)){S.settings.zones.push({type:v,priority:3});saveSettings();renderSheet();}break;}
  }
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('.tcard')){S.tier=e.target.closest('.tcard').dataset.t;render();}
  if(e.target.id==='chatinput'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();const v=e.target.value;e.target.value='';sendChat(v);}
  if(e.key==='Escape'){closeDialog();}});
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='npform') createProject();if(e.target.id==='chatform'){const t=$('#chatinput');const v=t.value;t.value='';sendChat(v);}});
document.addEventListener('change',async e=>{
  const el=e.target;const p=P();const d=el.dataset;
  if(d.act==='present'){S.present=el.checked;render();return;}
  if(d.act==='inc'){const r=p.rooms.find(x=>x.id===d.id);r.include=el.checked;saveProject(p);render();return;}
  if(d.act==='retro'){const r=p.rooms.find(x=>x.id===d.id);r.retro=el.checked;saveProject(p);render();return;}
  if(d.act==='show-tier'){const cur=(p.shown3&&p.tiersShown)||SHOWN_DEFAULT.slice();p.shown3=true;const nx=el.checked?TIERS.filter(t=>cur.includes(t)||t===d.t):cur.filter(t=>t!==d.t);if(!nx.length){el.checked=true;toast('Keep at least one package.');return;}p.tiersShown=nx;if(!nx.includes(S.tier)&&S.tier!=='Custom') S.tier=nx[0];saveProject(p);render();return;}
  if(d.swap!==undefined){const T=S.tier;p.swaps=p.swaps||{};p.swaps[T]=p.swaps[T]||{};if(el.value===d.swap) delete p.swaps[T][d.swap];else p.swaps[T][d.swap]=el.value;saveProject(p);render();toast(el.value===d.swap?'Back to the default model':'Changed in '+TIER_META[T].name+' only');return;}
  if(d.act==='rgb'){const r=p.rooms.find(x=>x.id===d.id);r.rgb=el.checked;saveProject(p);render();return;}
  if(d.act==='disc'){if(+el.value>maxDiscPct()) toast('Maximum discount is '+maxDiscPct()+'%');p.discounts[S.tier]=Math.max(0,Math.min(maxDiscPct(),+el.value||0))/100;saveProject(p);render();return;}
  if(d.act==='upload-plan'&&el.files[0]){await uploadPlan(el.files[0]);return;}
  if(d.act==='photo'&&el.files.length){await uploadPhotos(d.id,el.files);return;}
  if(d.act==='csv'&&el.files[0]){await importCSV(el.files[0]);return;}
  if(d.room){const r=p.rooms.find(x=>x.id===d.room);const k=d.k;r[k]=(['lights','circ','open','width','bedside'].includes(k))?Math.max(0,+el.value||0):el.value;if(k==='type'&&!zonesOK(p)) r.include=prioOf(r.type)<=2;saveProject(p);render();return;}
  if(d.sv){const r=p.rooms.find(x=>x.id===d.sv);r.survey=Object.assign({},r.survey||{},{[d.k]:el.value});S.openSurvey=r.id;saveProject(p);if(d.k!=='notes') render();return;}
  if(d.custom){p.custom[d.custom]=el.value;saveProject(p);render();return;}
  if(d.set){const [g,k]=d.set.split('.');let v=el.value;if(g==='pricing') v=(+v||0)/(+d.mul||1);if(k==='address') v=v.split('\n').map(x=>x.trim()).filter(Boolean);S.settings[g][k]=v;saveSettings();render();return;}
  if(d.tr){S.settings.tierRules=S.settings.tierRules||{};S.settings.tierRules[d.tr]=el.value.split(',').map(x=>x.trim()).filter(Boolean);saveSettings();render();return;}
  if(d.role){S.settings.roles[d.role]=el.value;saveSettings();render();return;}
  if(d.xitem){S.settings.extras[d.xitem]=el.value;saveSettings();render();return;}
  if(d.apple!==undefined){const a=S.settings.apple[+d.apple];a[d.k]=d.k==='mrp'?+el.value||0:d.k==='purchasePct'?(+el.value||0)/100:el.value;saveSettings();render();return;}
  if(d.pk!==undefined){const k=S.settings.packages[+d.pk];k[d.k]=d.k==='qty'?+el.value||0:el.value;if(d.k==='item'){k.mesh=/Camera|Doorbell/.test(k.item)?0:1;k.hub=/G410|G350|Camera Hub G3/.test(k.item)?1:0;}saveSettings();render();return;}
  if(d.zone!==undefined){S.settings.zones[+d.zone].priority=+el.value;saveSettings();renderSheet();render();return;}
});
document.addEventListener('toggle',e=>{const d=e.target.closest&&e.target.closest('details.sroom');if(d&&d.open) S.openSurvey=d.dataset.sid;},true);
async function uploadPlan(file){
  const p=P();const plan=p.plans.find(x=>x.floor===S.floor)||p.plans[0];
  S.busy='Preparing the plan…';render();
  try{
    const {blob,w,h}=await fileToImageBlob(file);
    const key='local-'+Date.now();imgCache[key]={blob,url:URL.createObjectURL(blob)};plan.local=key;plan.w=w;plan.h=h;
    if(assets){try{const up=await assets.upload(blob);plan.asset=up.id;}catch(e){toast('The plan is shown but could not be stored. It will need re-uploading next time.');}}
    p.rooms=p.rooms.filter(r=>r.floor!==plan.floor||!r.box);
    saveProject(p);S.busy=null;render();
    if(sample) mapZones(plan.floor);
  }catch(e){S.busy=null;toast('Could not open that file: '+(e.message||'unknown error'));render();}
}
async function uploadPhotos(id,files){
  const p=P();const r=p.rooms.find(x=>x.id===id);if(!assets) return;toast('Uploading photos…');
  for(const f of files){try{const {blob}=await fileToImageBlob(f);const up=await assets.upload(blob);r.survey=Object.assign({},r.survey||{});r.survey.photos=(r.survey.photos||[]).concat([up.id]);}catch(e){toast('A photo could not be uploaded.');}}
  S.openSurvey=id;saveProject(p);render();
}
// draw zones on the plan
let drawStart=null;
document.addEventListener('pointerdown',e=>{if(!S.draw) return;const svg=e.target.closest('#plansvg');if(!svg) return;e.preventDefault();const pt=svgPt(svg,e);drawStart=pt;svg.setPointerCapture(e.pointerId);});
document.addEventListener('pointermove',e=>{if(!drawStart) return;const svg=$('#plansvg');const pt=svgPt(svg,e);const r=$('#drawrect');r.style.display='';r.setAttribute('x',Math.min(pt.x,drawStart.x));r.setAttribute('y',Math.min(pt.y,drawStart.y));r.setAttribute('width',Math.abs(pt.x-drawStart.x));r.setAttribute('height',Math.abs(pt.y-drawStart.y));});
document.addEventListener('pointerup',e=>{if(!drawStart) return;const svg=$('#plansvg');const pt=svgPt(svg,e);const p=P();const plan=p.plans.find(x=>x.floor===S.floor);const W=plan.w,H=plan.h;
  const x0=Math.min(pt.x,drawStart.x)/W,y0=Math.min(pt.y,drawStart.y)/H,x1=Math.max(pt.x,drawStart.x)/W,y1=Math.max(pt.y,drawStart.y)/H;drawStart=null;
  if((x1-x0)>0.02&&(y1-y0)>0.02){const r={id:uid('r'),name:'New space',type:'Bedroom',floor:S.floor,dims:'',box:[x0,y0,x1,y1].map(v=>Math.round(v*1e4)/1e4),lights:4,circ:2,open:0,width:0,retro:false,include:true,survey:null};p.rooms.push(r);S.sel=r.id;S.draw=false;saveProject(p);}
  render();});
function svgPt(svg,e){const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;return pt.matrixTransform(svg.getScreenCTM().inverse());}
let wasPhone=window.innerWidth<900;window.addEventListener('resize',()=>{const ph=window.innerWidth<900;if(ph!==wasPhone){wasPhone=ph;render();}});

