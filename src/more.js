// ===== Settings layout, WhatsApp follow-ups, quick quotes, curtain width warnings, photo checklist =====
// ---------- settings: sections with a side menu ----------
const SET_SECTIONS=[['business','Business'],['pricing','Pricing & payments'],['devices','Devices & prices'],['packages','Packages'],['spaces','Spaces'],['connections','Zoho & Notion'],['insights','Insights']];
const SET_MAP=[[/^Business details/,'business'],[/^Pricing rules/,'pricing'],[/^Payments/,'pricing'],[/^Price list/,'devices'],[/^Apple devices/,'devices'],[/^Device used/,'devices'],[/^Optional items/,'devices'],[/^Package rules/,'packages'],[/^Room packages/,'packages'],[/^Zone priorities/,'spaces'],[/^Zoho Books/,'connections'],[/^Notion/,'connections'],[/^Insights/,'insights']];
{const _rsh=renderSheet;renderSheet=function(){_rsh();const el=$('#sheet');if(!el) return;const sbd=el.querySelector('.sbd');if(!sbd) return;
  const cur=S.setTab||'business';
  if(!sbd.querySelector('[data-notion-card]')) sbd.insertAdjacentHTML('beforeend',notionCard());
  const cards=[...sbd.children];for(const c of cards){const h=(c.querySelector('h3')||{}).textContent||'';const m=SET_MAP.find(([re])=>re.test(h));c.dataset.sec=m?m[1]:'business';c.hidden=c.dataset.sec!==cur;}
  el.classList.add('sheet2');
  if(!el.querySelector('.setnav')) sbd.insertAdjacentHTML('beforebegin',`<nav class="setnav">${SET_SECTIONS.map(([k,l])=>`<button class="${k===cur?'on':''}" data-set-tab="${k}">${l}</button>`).join('')}</nav>`);
  const hd=el.querySelector('.shd h2');if(hd) hd.textContent='Settings';};}
function notionCard(){return `<div class="card" data-notion-card><h3>Notion</h3><div class="sub">${mcp?'Projects go to your <b>Gargoyle Project Management → Projects</b> database. Use "Add to Notion" in a project\'s Order step; after that, changes sync on their own. Sample projects are never sent.':'Open this app on claude.ai with the Notion connector added to sync projects.'}</div></div>`;}
document.addEventListener('click',e=>{const a=e.target.closest('[data-set-tab]');if(!a) return;S.setTab=a.dataset.setTab;const el=$('#sheet');
  el.querySelectorAll('[data-set-tab]').forEach(b=>b.classList.toggle('on',b===a));el.querySelectorAll('.sbd>[data-sec]').forEach(c=>c.hidden=c.dataset.sec!==S.setTab);const s=el.querySelector('.sbd');if(s) s.scrollTop=0;});
// ---------- follow-up message & WhatsApp ----------
const FU_DEFAULT='Hi {client}, this is {me} from {business}. Just checking in on the smart home proposal for {site}. Happy to answer any questions or show you a quick demo – when would suit you?';
function fuText(p){const st=S.settings;const tpl=(st.followUpMsg||FU_DEFAULT);return tpl.replace(/\{client\}/g,(p.client||'').split(/\s*[&,]\s*/)[0]).replace(/\{site\}/g,p.site||'your home').replace(/\{business\}/g,st.business.name||'Gargoyle').replace(/\{me\}/g,st.business.contact||'Abhav').replace(/\{package\}/g,TIER_META[pkgOf(p)]?TIER_META[pkgOf(p)].name:'');}
function waLink(p){const d=String(p.phone||'').replace(/\D/g,'');if(d.length<10) return '';const n=d.length===10?'91'+d:d;return `https://wa.me/${n}?text=${encodeURIComponent(fuText(p))}`;}
function followupList(){
  const due=dueProjects().filter(p=>!p.sample);if(!due.length) return '';
  const days=p=>Math.round((new Date(today())-new Date(p.followUp))/864e5);
  return `<div class="fulist"><div class="fuh"><b>Follow-ups due</b><span class="muted">${due.length} client${due.length===1?'':'s'} waiting to hear from you</span></div>
   ${due.map(p=>{const wa=waLink(p);const d=days(p);return `<div class="furow"><div class="fu-who"><b>${esc(p.client)}</b><span>${esc(p.site||'')}${p.stage?' · '+esc(p.stage):''} · ${d===0?'due today':d+' day'+(d===1?'':'s')+' overdue'}</span></div>
    ${wa?`<a class="btn sm dark" href="${wa}" target="_blank" rel="noopener" data-fu-sent="${p.id}">WhatsApp</a>`:`<button class="btn sm" data-fu-phone="${p.id}">Add mobile</button>`}
    <button class="btn sm" data-fu-snooze="${p.id}" title="Move the follow-up 3 days on">Later</button><button class="btn sm ghost" data-act="open-project" data-id="${p.id}">Open</button></div>`;}).join('')}</div>`;
}
{const _rh4=renderHome;renderHome=function(){const h=_rh4();return h.replace('<div class="filters">',followupList()+'<div class="filters">');};}
{const _ws=workflowSettingsCard;workflowSettingsCard=function(){return _ws().replace('</div></div>$','').replace(/<\/div><\/div>$/,`<label class="f" style="grid-column:1/-1;margin-top:8px">Follow-up WhatsApp message <span class="muted">– {client}, {site}, {package}, {business} and {me} are filled in</span><textarea rows="3" data-fu-msg>${esc(S.settings.followUpMsg||FU_DEFAULT)}</textarea></label>
   <label class="f">Your name in messages<input type="text" value="${esc(S.settings.business.contact||'Abhav')}" data-set="business.contact"></label></div></div>`);};}
document.addEventListener('click',e=>{
  const s=e.target.closest('[data-fu-snooze]');if(s){e.preventDefault();e.stopPropagation();const p=S.projects.find(x=>x.id===s.dataset.fuSnooze);if(p){p.followUp=addDays(3);S.lastAction='__auto';saveProject(p);render();toast(`Follow up with ${p.client} on ${fmtDate(p.followUp)}.`);}return;}
  const ph=e.target.closest('[data-fu-phone]');if(ph){e.preventDefault();e.stopPropagation();S.cur=ph.dataset.fuPhone;S.screen='project';S.step='client';render();setTimeout(()=>{const i=$('[data-cf=phone]');if(i) i.focus();},80);return;}
  const w=e.target.closest('[data-fu-sent]');if(w){const p=S.projects.find(x=>x.id===w.dataset.fuSent);if(p){p.followUp=addDays(+((S.settings.pricing||{}).followUpDays)||5);p.lastContact=today();S.lastAction='__auto';saveProject(p);setTimeout(render,300);}}
},true);
document.addEventListener('change',e=>{if(e.target.matches('[data-fu-msg]')){S.settings.followUpMsg=e.target.value.trim()||FU_DEFAULT;saveSettings();toast('Message saved.');}});
// WhatsApp button in the client step too
{const _cf=clientForm;clientForm=function(p){const wa=waLink(p);return _cf(p)+(['Proposal sent','Negotiation'].includes(p.stage)&&!p.sample?`<div class="card"><h3>Follow up</h3><div class="sub">${esc(fuText(p))}</div><div class="row" style="margin-top:10px">${wa?`<a class="btn dark" href="${wa}" target="_blank" rel="noopener" data-fu-sent="${p.id}">Send on WhatsApp</a>`:'<span class="muted">Add the client\'s mobile above to send this on WhatsApp.</span>'}</div></div>`:'');};}
// ---------- quick quote ----------
const QQ_ROOM={Living:[8,4,1,10],Dining:[5,2,1,8],Entrance:[3,1,0,0],Kitchen:[4,2,0,0],Bedroom:[6,3,1,6],Bathroom:[2,2,0,0],Balcony:[1,1,0,0],'Den / Theatre':[6,3,1,8],Study:[4,2,1,6],'Corridor/Stairs':[3,1,0,0]};
function quickQuoteDialog(){
  const n=(id,l,v,min)=>`<label class="f">${l}<input type="number" id="${id}" min="${min||0}" value="${v}" inputmode="numeric"></label>`;
  dialog(`<h3>Quick quote</h3><div class="sub">Rough package prices from the size of the home – no floor plan needed. Add the plan later to turn it into a full project.</div>
   <form id="qqform" style="display:grid;gap:10px;margin-top:10px">
   <label class="f">Client name<input type="text" id="qq-client" placeholder="Walk-in enquiry"></label>
   <div class="kv">${n('qq-bed','Bedrooms',3,1)}${n('qq-bath','Bathrooms',3)}${n('qq-bal','Balconies',2)}</div>
   <div class="chkgrid"><label class="chk"><input type="checkbox" id="qq-dining" checked>Separate dining</label><label class="chk"><input type="checkbox" id="qq-foyer" checked>Foyer</label><label class="chk"><input type="checkbox" id="qq-den">Den / theatre</label><label class="chk"><input type="checkbox" id="qq-study">Study</label><label class="chk"><input type="checkbox" id="qq-retro">Retrofit (keep existing switches)</label></div>
   <div class="row"><span class="spacer"></span><button type="button" class="btn" data-act="close-dlg">Cancel</button><button class="btn dark" type="submit">Get prices</button></div></form>`);
}
function createQuick(){
  const v=id=>Math.max(0,Math.min(12,+($('#'+id)||{}).value||0)),c=id=>!!($('#'+id)||{}).checked;
  const beds=Math.max(1,v('qq-bed')),baths=v('qq-bath'),bals=v('qq-bal'),retro=c('qq-retro');
  const rooms=[];const add=(name,type,include)=>{const d=QQ_ROOM[type]||[2,1,0,0];rooms.push({id:uid('r'),name,type,floor:1,lights:d[0],circ:d[1],open:d[2],width:d[3],retro:retro&&type!=='Bathroom',rgb:type==='Den / Theatre',include:include!==false,box:null,dims:'',survey:null,quick:true});};
  add('Living','Living');if(c('qq-dining')) add('Dining','Dining');if(c('qq-foyer')) add('Foyer','Entrance');add('Kitchen','Kitchen');
  for(let i=1;i<=beds;i++) add(i===1?'Master bedroom':'Bedroom '+i,'Bedroom');for(let i=1;i<=baths;i++) add(i===1?'Master toilet':'Toilet '+i,'Bathroom');
  if(c('qq-den')) add('Den','Den / Theatre');if(c('qq-study')) add('Study','Study');for(let i=1;i<=bals;i++) add('Balcony '+i,'Balcony',false);
  const name=($('#qq-client')||{}).value||'';const st=S.settings.business.state;
  const p={id:uid('p'),client:name.trim()||'Quick quote',site:`${beds}BHK (quick quote)`,floors:1,clientState:st,created:new Date().toISOString(),quick:true,sample:true,
    plans:[{floor:1,label:'Floor plan',asset:null,w:0,h:0}],rooms,zonesConfirmed:true,questionsAnswered:true,layoutsSkipped:true,
    extras:{smoke:{on:false,tiers:['Mid','High']},geyser:{on:false,tiers:['High']},leak:{on:false,tiers:['Mid','High']},gas:{on:false,tiers:['Mid','High']},vrf:{on:false,tiers:['High']}},
    discounts:{},revisions:[],chat:[],stage:'Enquiry'};
  S.projects.unshift(p);S.cur=p.id;S.screen='project';S.step='proposal';S.tier='Low';closeDialog();S.lastAction='__auto';saveProject(p,true);render();
  toast('Rough prices ready. Upload the floor plan later to make it a full project.');
}
function quickBanner(p){return p.quick?`<div class="samplebar"><span class="chip gold">Quick quote</span><span>Rough prices from the size of the home. Upload the floor plan to make it a full project – the rooms will be re-measured from the plan.</span><button class="btn sm dark" data-ui="step" data-k="plan">Add floor plan</button></div>`:'';}
{const _ps2=renderProjectScreen;renderProjectScreen=function(p){let h=_ps2(p);if(p.quick) h=h.replace(/<div class="samplebar">[\s\S]*?<\/div>/,'').replace('<div class="shead">',quickBanner(p)+'<div class="shead">');return h;};}
{const _up=uploadPlan;uploadPlan=async function(file){const p=P();if(p&&p.quick){S.lastAction='turn quick quote into a project';p.rooms=p.rooms.filter(r=>!r.quick);p.quick=false;p.zonesConfirmed=false;p.questionsAnswered=false;p.layoutsSkipped=false;if(/quick quote/.test(p.site||'')) p.site=p.site.replace(' (quick quote)','');saveProject(p);}return _up.apply(this,arguments);};}
{const _rh5=renderHome;renderHome=function(){return _rh5().replace(/(<button class="btn pri lg" data-act="new-project">)/,'<span class="hbtns"><button class="btn lg" data-qq>Quick quote</button>$1').replace(/(New project<\/button>)(<\/div>\s*\$?)/,'$1</span>$2');};}
document.addEventListener('click',e=>{if(e.target.closest('[data-qq]')){e.preventDefault();if(!S.settings){toast('Still loading – try again in a moment.');return;}quickQuoteDialog();}});
document.addEventListener('submit',e=>{if(e.target.id==='qqform'){e.preventDefault();createQuick();}});
// ---------- curtain width warnings ----------
function curtainWide(p){const out=[];const cu=p.curtainUnit||'in';const toM=v=>(+v||0)/(cu==='cm'?100:cu==='mm'?1000:39.37);
  for(const r of p.rooms.filter(x=>x.include)) (r.curtains||[]).slice(0,+r.open||0).forEach((c,i)=>{const m=toM(c.w);if(m>4.5) out.push({r,i,m});});return out;}
{const _ct=curtainTab;curtainTab=function(p){let h=_ct(p);const w=curtainWide(p);if(!w.length) return h;
  const note=`<div class="warnbox" style="margin-top:0"><b>${w.length} opening${w.length>1?'s are':' is'} wider than one 4.5 m track:</b> ${w.map(x=>`${esc(x.r.name)} #${x.i+1} (${x.m.toFixed(1)} m)`).join(', ')}. Comfort and lower packages quote ${'two or more'} adjustable tracks and motors for these; Signature's C3 track is cut to size. Consider splitting the opening.</div>`;
  return h.replace(/(<\/div><\/div>)/,'$1'+note);};}
{const _iss=issues;issues=function(p){const o=_iss(p);const w=curtainWide(p);if(w.length) o.push([`${w.length} curtain opening${w.length>1?'s':''} wider than 4.5 m`,'install']);return o;};}
// ---------- photo checklist ----------
function shotList(p){
  const L=[{k:'proj:db',room:'Whole home',what:'Main DB panel (open, breakers visible)'},{k:'proj:router',room:'Whole home',what:'Wi-Fi router and where it sits'},{k:'proj:door',room:'Whole home',what:'Main door and frame (for the lock and doorbell)'}];
  for(const r of p.rooms.filter(x=>x.include)){L.push({k:r.id+':sw',room:r.name,what:'Every switchboard, front and with the plate removed'});
    if(+r.open>0) L.push({k:r.id+':win',room:r.name,what:'Each window or balcony door, with the ceiling above it'});
    if(r.retro) L.push({k:r.id+':box',room:r.name,what:'Where the circuit box for relays and drivers can go'});
    if(r.type==='Bedroom'||r.type==='Living') L.push({k:r.id+':wide',room:r.name,what:'Wide shot of the room from the door'});}
  if(p.vrf&&p.extras&&p.extras.vrf&&p.extras.vrf.on) L.push({k:'proj:vrf',room:'Whole home',what:'VRF outdoor unit and its label'});
  return L;
}
function photoTab(p){
  const L=shotList(p);const sh=p.shots||{};const done=L.filter(x=>(sh[x.k]||[]).length).length;let last='';
  return `<div class="card"><div class="row"><div style="flex:1"><h3>Photo checklist</h3><div class="sub">Take these on the site visit so nothing has to be re-checked later. ${done} of ${L.length} done.</div></div><div class="bar" style="width:140px"><i style="width:${L.length?Math.round(done/L.length*100):0}%"></i></div></div>
   ${!assets?'<div class="warnbox">Open the app on claude.ai to upload photos.</div>':''}
   <div class="shots">${L.map(x=>{const ph=sh[x.k]||[];const hd=x.room!==last?`<div class="shot-room">${esc(x.room)}</div>`:'';last=x.room;
     return `${hd}<div class="shot ${ph.length?'ok':''}"><i>${ph.length?'✓':''}</i><span>${esc(x.what)}</span><div class="shot-ph">${ph.map(a=>`<img src="/_blob/${esc(a)}" alt="">`).join('')}</div>
      <label class="btn sm" ${assets?'':'hidden'}>${ICON.camera}${ph.length?'Add':'Take photo'}<input type="file" accept="image/*" capture="environment" multiple data-shot="${esc(x.k)}" hidden></label></div>`;}).join('')}</div></div>`;
}
async function uploadShots(k,files){const p=P();if(!assets||!p) return;toast('Uploading…');p.shots=p.shots||{};
  for(const f of files){try{const {blob}=await fileToImageBlob(f);const up=await assets.upload(blob);p.shots[k]=(p.shots[k]||[]).concat([up.id]);}catch(e){toast('A photo could not be uploaded.');}}
  S.lastAction='site photo';saveProject(p);render();}
document.addEventListener('change',async e=>{const el=e.target;if(el.matches('[data-shot]')&&el.files&&el.files.length){await uploadShots(el.dataset.shot,[...el.files]);el.value='';}});
{const _is2=installStep;installStep=function(p){const tab=S.surveyTab||'survey';const L=shotList(p);const sh=p.shots||{};const d=L.filter(x=>(sh[x.k]||[]).length).length;
  let h=_is2(p);
  h=h.replace(/(<button class="[^"]*" data-fx="stab" data-v="curtains">)/,`<button class="${tab==='photos'?'on':''}" data-fx="stab" data-v="photos">Photos <span>${d}/${L.length}</span></button>$1`);
  if(tab==='photos'){const i=h.indexOf('<div class="subtabs">');const j=h.indexOf('</div>',i)+6;h=h.slice(0,j)+photoTab(p);}
  return h;};}

