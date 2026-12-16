// ===== Layout: projects home, one-step-per-screen project view, summary, chat drawer =====
S.screen='home';S.step=null;S.chat=false;S.homeFilter='active';
const STEP_INFO={
 client:['Client details','Who the proposal is for. Name and site appear on every document.'],
 plan:['Floor plan','Upload a photo, screenshot or PDF of each floor.'],
 zones:['Spaces','Claude outlines each room. Choose which spaces to automate.'],
 questions:['Questions','Hubs, extras, retrofit rooms, RGB lighting, VRF and the client\'s state.'],
 rooms:['Room layouts','Check where each device goes, room by room. Drag a device to move it.'],
 proposal:['Proposal','Compare the packages, adjust the devices and send the proposal.'],
 order:['Order','Record the client\'s decision and create the paperwork.'],
 install:['Install','Order the devices, brief your team and complete the site survey.']};
const STEP_KEYS=Object.keys(STEP_INFO);
function stepNow(p){const k=S.step||curStep(p).k;return STEP_KEYS.includes(k)?k:'client';}
function goStep(k){S.step=k;S.sel=k==='rooms'?S.sel:S.sel;render();const st=$('#stage');if(st) st.scrollTop=0;try{window.scrollTo({top:0});}catch(e){}}
// override older navigation helpers
function stepClick(p,k){goStep(k);}
function wfGoto(sel){const map={'[data-act=answer]':'questions','[data-act=confirm-zones]':'zones','.zonecard':'rooms'};const k=Object.entries(map).find(([s])=>sel.includes(s));goStep(k?k[1]:'zones');}
{const _cp=createProject;createProject=function(){_cp.apply(this,arguments);S.screen='project';S.step=null;render();};}
document.addEventListener('click',e=>{const a=e.target.closest('[data-act="open-project"]');if(a&&!e.target.closest('[data-fx]')){S.screen='project';S.step=null;S.chat=false;}},true);

function doRender(){
  const p=P();if(S.screen==='project'&&!p) S.screen='home';
  if(p&&S.screen==='project'){S.rc=S.rc||{};const n=p.rooms.length;if(S.step==='plan'&&n&&S.rc[p.id]===0) S.step='zones';S.rc[p.id]=n;}
  document.body.classList.toggle('present',!!S.present);document.body.dataset.screen=S.screen;document.body.classList.toggle('chat-open',!!(S.chat&&p&&S.screen==='project'));
  const safe=(sel,fn)=>{const el=$(sel);if(!el) return;try{el.innerHTML=fn();}catch(e){console.error(e);el.innerHTML=`<div class="warnbox" style="margin:16px">Something on this screen failed to load. Reopen the app.</div>`;}};
  safe('#hdr',renderHeader);safe('#main',()=>S.screen==='home'?renderHome():renderProjectScreen(p));
  try{renderChatLog();}catch(e){}
  const ch=$('#chat');if(ch){ch.hidden=!(S.chat&&p&&S.screen==='project');if(!ch.querySelector('[data-ui="chat-close"]')){const h=ch.querySelector('.ch');if(h) h.insertAdjacentHTML('beforeend','<button class="btn sm ghost" data-ui="chat-close" aria-label="Close">✕</button>');}}
  const rl=$('.rail .s.cur');if(rl&&rl.scrollIntoView&&window.innerWidth<900){const bar=$('.mstep');if(bar){const c=bar.querySelector('.cur');if(c) bar.scrollLeft=c.offsetLeft-bar.clientWidth/2+c.clientWidth/2;}}
}
function renderHeader(){
  const p=S.screen==='project'?P():null;
  if(!p) return `<img class="logo" src="${ASSETS.logo}" alt="Gargoyle"><span class="hsp"></span><button class="btn ghost owner-only" data-act="settings">${ICON.gear}<span class="hide-m">Settings</span></button>`;
  return `<button class="btn ghost back" data-ui="home" aria-label="All projects">←<span class="hide-m"> Projects</span></button>
  <div class="proj">${esc(p.client||'Untitled')}<small>${esc(p.site||'')}</small></div>
  ${undoButtons()}
  <label class="switch hide-m" title="Hides costs, margins and settings while you show the screen to a client"><input type="checkbox" data-act="present" ${S.present?'checked':''}>Show client</label>
  <button class="btn ${S.chat?'pri':''} owner-only" data-ui="chat" aria-label="Ask Claude">${ICON.chat.replace("<svg ","<svg width=\"16\" height=\"16\" ")}<span class="hide-m">Ask Claude</span></button>
  <button class="btn ghost owner-only" data-act="settings" aria-label="Settings">${ICON.gear}</button>`;
}
// ---------- home ----------
function projVal(p){if(!p.rooms.some(r=>r.include)) return null;try{const r=calc(p);return {t:pkgOf(p),v:r[pkgOf(p)].total,min:Math.min(...tiersOn(p).map(k=>r[k].total))};}catch(e){return null;}}
function stageCls(s){return {'Won':'good','Installed':'good','Lost':'bad','Proposal sent':'gold','Negotiation':'gold'}[s]||'';}
function renderHome(){
  const ps=S.projects;const due=dueProjects();const open=ps.filter(p=>['Proposal sent','Negotiation'].includes(p.stage));
  const won=ps.filter(p=>['Won','Installed'].includes(p.stage)),lost=ps.filter(p=>p.stage==='Lost');
  const sum=a=>a.reduce((s,p)=>s+((projVal(p)||{}).v||0),0);const rate=won.length+lost.length?Math.round(won.length/(won.length+lost.length)*100)+'%':'–';
  const filt={active:p=>!['Won','Installed','Lost'].includes(p.stage),won:p=>['Won','Installed'].includes(p.stage),lost:p=>p.stage==='Lost',all:()=>true};
  const list=ps.filter(filt[S.homeFilter]||filt.all);
  const row=p=>{const v=projVal(p);const st=stepsOf(p);const n=st.filter(s=>s.done).length;const cur=curStep(p);const fu=p.followUp&&p.followUp<=today()&&!['Won','Lost','Installed'].includes(p.stage);
    const firm=['Proposal sent','Negotiation','Won','Installed'].includes(p.stage);
    return `<div class="pcard" role="button" tabindex="0" data-act="open-project" data-id="${p.id}">
     <span class="pc-stage"><span class="chip ${stageCls(p.stage)}">${esc(p.stage||'Enquiry')}</span>${fu?'<span class="chip bad">Follow up</span>':''}</span>
     <span class="pc-who"><span class="pc-name">${esc(p.client||'Untitled')}${p.sample?' <span class="pc-sample">Sample</span>':''}</span><span class="pc-site">${esc(p.site||'No site yet')}</span></span>
     <span class="pc-val">${v?(firm?`<b>${inr(v.v)}</b><span>${esc(TIER_META[v.t].name)}</span>`:`<b>${inr(v.min)}</b><span>Lowest package</span>`):'<span>No quote yet</span>'}</span>
     <span class="pc-prog"><span class="bar" aria-hidden="true"><i style="width:${Math.round(n/st.length*100)}%"></i></span><span class="pc-next">${p.stage==='Installed'?'Complete':`Next: ${esc(STEP_INFO[cur.k][0])}`}</span></span>
     <button class="pc-menu" data-fx="menu" data-id="${p.id}" aria-label="Project options">${ICON.more||'⋯'}</button></div>`;};
  return `<div class="home">
   <div class="home-head"><h1>Projects</h1><button class="btn pri lg" data-act="new-project">${ICON.plus}New project</button></div>
   ${S.note?`<div class="warnbox">${esc(S.note)}</div>`:''}
   <dl class="figs">
    <div><dt>Open proposals</dt><dd><b>${open.length}</b><span>${inr(sum(open))}</span></dd></div>
    <div class="${due.length?'alert':''}"><dt>Follow-ups due</dt><dd><b>${due.length}</b><span>${due.length?esc(due.slice(0,2).map(p=>p.client).join(', ')):'All caught up'}</span></dd></div>
    <div><dt>Won</dt><dd><b>${won.length}</b><span>${inr(sum(won))}</span></dd></div>
    <div><dt>Win rate</dt><dd><b>${rate}</b><span>${won.length} won, ${lost.length} lost</span></dd></div>
   </dl>
   <div class="filters">${[['active','In progress'],['won','Won'],['lost','Lost'],['all','All']].map(([k,l])=>`<button class="${S.homeFilter===k?'on':''}" data-ui="filter" data-v="${k}">${l} <span>${ps.filter(filt[k]).length}</span></button>`).join('')}</div>
   ${!S.loaded?`<div class="busy"><span class="spin"></span>Loading…</div>`:''}
   ${S.loaded&&!list.length?`<div class="empty"><h2>${ps.length?'Nothing here':'Start your first project'}</h2><p>${ps.length?'No projects match this filter.':'Add the client, upload the floor plan and Claude maps the rooms for you.'}</p>${ps.length?'':`<button class="btn pri" data-act="new-project">${ICON.plus}New project</button>`}</div>`:''}
   ${list.length?`<div class="ledger" role="list"><div class="ledger-head" aria-hidden="true"><span>Stage</span><span>Client and site</span><span class="r">Quote</span><span>Progress</span><span></span></div>${list.map(row).join('')}</div>`:''}</div>`;
}
// ---------- project ----------
function renderProjectScreen(p){
  if(!S.settings||!S.catalog) return `<div class="busy" style="margin:24px"><span class="spin"></span>Loading prices…</div>`;
  const k=stepNow(p);const st=stepsOf(p);const i=STEP_KEYS.indexOf(k);
  const rail=st.map((s,n)=>`<button class="s ${s.done?'done':''} ${s.k===k?'cur':''}" data-ui="step" data-k="${s.k}"><i>${s.done?'✓':n+1}</i><span>${esc(STEP_INFO[s.k][0])}</span></button>`).join('');
  const prev=STEP_KEYS[i-1],next=STEP_KEYS[i+1];
  let body='';try{body=stepBody(p,k);}catch(e){console.error(e);body=`<div class="warnbox">This step failed to load.</div>`;}
  return `<div class="pview">
   <nav class="rail" aria-label="Steps">${rail}</nav>
   <section class="stage" id="stage">
    <div class="mstep">${st.map((s,n)=>`<button class="${s.done?'done':''} ${s.k===k?'cur':''}" data-ui="step" data-k="${s.k}"><i>${s.done?'✓':n+1}</i>${s.k===k?`<span>${esc(STEP_INFO[s.k][0])}</span>`:''}</button>`).join('')}</div>
    <div class="shead"><div class="eyebrow">Step ${i+1} of ${STEP_KEYS.length}</div><h1>${esc(STEP_INFO[k][0])}</h1><p>${esc(STEP_INFO[k][1])}</p>${stepActions(p,k)}</div>
    <div class="sbody">${body}</div>
    <div class="sfoot">${prev?`<button class="btn" data-ui="step" data-k="${prev}">← ${esc(STEP_INFO[prev][0])}</button>`:'<span></span>'}${next?`<button class="btn dark" data-ui="step" data-k="${next}">${esc(STEP_INFO[next][0])} →</button>`:''}</div>
   </section>
   <aside class="summary">${renderSummary(p)}</aside>
  </div>
  <div class="mbar">${mobileBar(p)}</div>`;
}
function stepActions(p,k){
  const inc=p.rooms.filter(r=>r.include);const unread=inc.filter(r=>!(r.layout&&r.layout.src==='claude')).length;
  const A={
   zones:p.rooms.length&&zonesOK(p)?`<button class="btn" data-ui="edit-spaces">Change which spaces</button>`:'',
   rooms:inc.length?`${sample?`<button class="btn" data-act="read-all" ${S.layoutBusy?'disabled':''}>${ICON.spark}${unread?`Read ${unread} room layout${unread===1?'':'s'}`:'Re-read all layouts'}</button>`:''}${unread&&!p.layoutsSkipped?`<button class="btn ghost" data-wf="skip-layouts">Skip for now</button>`:''}`:'',
   proposal:`<span class="narrow-only"><button class="btn dark" data-act="pdf" ${downloads?'':'disabled'}>${ICON.doc}Proposal PDF</button><button class="btn" data-wf="client-page" ${downloads?'':'disabled'}>Client page</button></span>${stageIdx(p)<2?`<button class="btn" data-wf="stage" data-v="Proposal sent">Mark as sent</button>`:''}`,
  };
  return A[k]?`<div class="sact">${A[k]}</div>`:'';
}
function stepBody(p,k){
  const r=calc(p);const t=r[S.tier]||r[tiersOn(p)[0]];
  switch(k){
   case 'client': return clientForm(p);
   case 'plan': return planStep(p);
   case 'zones': {S.noZV=true;try{return renderPlan(p);}finally{S.noZV=false;}}
   case 'questions': return `${renderQuestions(p).replace('>See the quote</button>','>Save and continue</button>')}${hubCard(p,t)}${vrfCard(p,t)}${packagesCard(p)}`;
   case 'rooms': return roomsStep(p);
   case 'proposal': return renderQuote();
   case 'order': return orderStep(p);
   case 'install': return installStep(p);
  }
  return '';
}
function clientForm(p){
  const f=(id,l,v,type,ph)=>`<label class="f">${l}<input type="${type||'text'}" value="${esc(v||'')}" placeholder="${ph||''}" data-cf="${id}"></label>`;
  return `<div class="card"><div class="fgrid">${f('client','Client name',p.client==='New client'?'':p.client,'text','Mr & Mrs Sharma')}${f('site','Site',p.site,'text','4BHK, Siliguri')}${f('phone','Client mobile',p.phone,'tel','98300 00000')}${f('email','Client email',p.email,'email','name@email.com')}</div></div>
   <div class="card"><div class="fgrid"><label class="f">Stage<select data-wf-stage>${STAGE_LIST.map(s=>`<option ${s===(p.stage||'Enquiry')?'selected':''}>${s}</option>`).join('')}</select></label>
   ${['Proposal sent','Negotiation'].includes(p.stage)?`<label class="f">Follow up on<input type="date" value="${esc(p.followUp||'')}" data-wf-fu></label>`:''}</div>
   ${mcp?`<div style="margin-top:10px">${ntBar(p)}</div>`:''}</div>`;
}
function planStep(p){
  const plans=p.plans||[];const plan=plans.find(x=>x.floor===S.floor)||plans[0];if(plan&&plan.floor!==S.floor) S.floor=plan.floor;const src=planSrc(plan);
  const floors=`<div class="floors">${plans.map(x=>`<button class="${x.floor===S.floor?'on':''}" data-act="floor" data-f="${x.floor}">${esc(x.label||'Floor '+x.floor)}${planSrc(x)?' ✓':''}</button>`).join('')}<button data-act="add-floor">+ Add floor</button></div>`;
  if(!src) return `${floors}<label class="dropzone">${ICON.upload}<b>Upload the floor plan${plan?' for '+esc(plan.label||'Floor '+plan.floor):''}</b><span>Photo, screenshot or PDF</span><input type="file" accept="image/*,application/pdf" data-act="upload-plan" hidden></label>`;
  return `${floors}<div class="planprev"><img src="${src}" alt="Floor plan"></div><div class="row" style="margin-top:10px"><label class="btn">${ICON.upload}Replace plan<input type="file" accept="image/*,application/pdf" data-act="upload-plan" hidden></label></div>`;
}
function packagesCard(p){
  const tiers=tiersOn(p);
  return `<div class="card owner-only"><h3>Packages in the proposal</h3><div class="sub">Untick a package to leave it out of the proposal and client page.</div>
   <div class="chkgrid" style="margin-top:8px">${TIERS.map(k=>`<label class="chk"><input type="checkbox" data-act="show-tier" data-t="${k}" ${tiers.includes(k)?'checked':''}>${TIER_META[k].name}</label>`).join('')}</div>
   <div class="row" style="margin-top:10px">${p.customOn?`<span class="muted">Custom package is on – set it up in the Proposal step.</span>`:`<button class="btn" data-act="custom-on">${ICON.plus}Add a custom package</button>`}</div></div>`;
}
function roomsStep(p){
  const inc=p.rooms.filter(r=>r.include);if(!inc.length) return `<div class="empty"><h3>No spaces yet</h3><p>Choose the spaces to automate first.</p><button class="btn dark" data-ui="step" data-k="zones">Go to spaces</button></div>`;
  const res=calc(p)[S.tier]||calc(p)[tiersOn(p)[0]];if(!inc.some(r=>r.id===S.sel)) S.sel=inc[0].id;const sel=inc.find(r=>r.id===S.sel);
  const cards=inc.map(r=>{const its=roomItems(r,res,p);const rp=roomPrice(its,res);const read=r.layout&&r.layout.src==='claude';
    return `<button class="rcard ${r.id===S.sel?'on':''}" data-ui="room" data-id="${r.id}"><b>${esc(r.name)}</b><span>${its.reduce((s,i)=>s+i.qty,0)} devices</span><span class="rv">${rp?inr(rp.total):'–'}</span><i class="${read?'ok':''}" title="${read?'Layout read from plan':'Estimated layout'}"></i></button>`;}).join('');
  return `<div class="rgrid">${cards}</div>${renderZoneView(p,sel)}${renderRoomEditor(sel)}`;
}
function orderStep(p){
  const tiers=tiersOn(p);const r=calc(p);const o=p.outcome;
  return `<div class="card"><h3>Client's choice</h3><div class="pkgpick">${tiers.map(k=>`<button class="${k===pkgOf(p)?'on':''}" data-ui="pkg" data-v="${k}"><b>${esc(TIER_META[k].name)}</b><span>${inr(r[k].total)}</span></button>`).join('')}</div>
   <div class="row" style="margin-top:12px;gap:8px;flex-wrap:wrap"><button class="btn dark" data-wf="stage" data-v="Won">Mark won</button><button class="btn" data-wf="stage" data-v="Negotiation">Still negotiating</button><button class="btn ghost" data-wf="stage" data-v="Lost">Mark lost</button></div>
   ${o&&o.stage===p.stage?`<div class="note">${esc(o.stage)}${o.reason?' – '+esc(o.reason):''}${o.note?' · '+esc(o.note):''} <a href="#" data-ui="outcome">Edit</a></div>`:''}</div>
   ${mcp?`<div class="card"><h3>Zoho Books</h3><div class="sub">Draft estimate for the chosen package, then a sales order once it's won.</div>${zbQuoteBar(p)}${(p.zoho&&p.zoho.est&&p.zoho.est[pkgOf(p)])?`<div class="row" style="margin-top:8px"><button class="btn" data-wf="so">Create sales order</button></div>`:''}</div>
   <div class="card"><h3>Notion</h3>${ntBar(p)}</div>`:`<div class="card"><div class="muted">Open the app on claude.ai to send estimates to Zoho Books and update Notion.</div></div>`}`;
}
function installStep(p){
  return `<div class="card"><h3>Before installation</h3><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">
    ${mcp?`<button class="btn" data-zact="po">Purchase orders</button>`:''}<button class="btn" data-wf="jobsheet" ${downloads?'':'disabled'}>Installer job sheet</button>
    ${p.stage!=='Installed'?`<button class="btn dark" data-wf="stage" data-v="Installed">Mark installed</button>`:'<span class="chip good">Installed</span>'}</div></div>${renderSurvey(p)}`;
}
// ---------- summary ----------
function issues(p){const out=[];hubErrors(p).forEach(k=>out.push([k==='aqara'?'Aqara hub missing':'Apple Home hub missing','questions']));if(vrfMissing(p)) out.push(['VRF brand not confirmed','questions']);
  try{const t=calc(p)[S.tier];if(t&&t.missing.length) out.push([`${t.missing.length} item${t.missing.length>1?'s':''} without a price`,'proposal']);}catch(e){}return out;}
function renderSummary(p){
  const inc=p.rooms.filter(r=>r.include);const tiers=tiersOn(p);
  if(!inc.length) return `<div class="sum"><div class="lab">Quote</div><p class="muted">The quote appears once the spaces are chosen.</p></div>`;
  const r=calc(p);if(!tiers.includes(S.tier)) S.tier=tiers.includes(pkgOf(p))?pkgOf(p):tiers[0];const t=r[S.tier];const is=issues(p);
  return `<div class="sum">
   <div class="lab">Packages</div>
   <div class="plist2">${tiers.map(k=>`<button class="${k===S.tier?'on':''}" data-act="tier" data-t="${k}"><span>${esc(TIER_META[k].name)}${k===pkgOf(p)&&stageIdx(p)>=4?' <em>chosen</em>':''}</span><b>${inr(r[k].total)}</b></button>`).join('')}</div>
   <div class="bigtot"><span>${esc(TIER_META[S.tier].name)} total</span><b>${inr(t.total)}</b><small>incl. GST · ${t.devices} devices</small></div>
   <div class="cost mrg"><span>Margin</span><b style="color:${t.marginOk?'var(--good)':'var(--bad)'}">${Math.round(t.marginPct*100)}%</b><small>${inr(t.margin)}</small></div>
   ${is.length?`<div class="issues">${is.map(([m,k])=>`<button data-ui="step" data-k="${k}"><span>!</span>${esc(m)}</button>`).join('')}</div>`:''}
   <div class="sum-act"><button class="btn dark" data-act="pdf" ${downloads?'':'disabled'}>${ICON.doc}Proposal PDF</button><button class="btn" data-wf="client-page" ${downloads?'':'disabled'}>Client page</button></div>
   ${p.followUp&&!['Won','Lost','Installed'].includes(p.stage)?`<div class="fu ${p.followUp<=today()?'due':''}">Follow up ${p.followUp<=today()?'due':'on'} ${esc(fmtDate(p.followUp))}</div>`:''}
  </div>`;
}
function mobileBar(p){
  const inc=p.rooms.filter(r=>r.include);if(!inc.length) return '';const r=calc(p);const tiers=tiersOn(p);const t=r[S.tier]||r[tiers[0]];const is=issues(p);
  return `<select data-ui-tier aria-label="Package">${tiers.map(k=>`<option value="${k}" ${k===S.tier?'selected':''}>${esc(TIER_META[k].name)}</option>`).join('')}</select><b>${inr(t.total)}</b>${is.length?`<button class="mb-issue" data-ui="step" data-k="${is[0][1]}">! ${is.length}</button>`:''}<button class="btn dark sm" data-act="pdf" ${downloads?'':'disabled'} aria-label="Proposal PDF">${ICON.doc}</button>`;
}
// ---------- events ----------
document.addEventListener('click',e=>{const a=e.target.closest('[data-ui]');if(!a) return;const p=P();const k=a.dataset.ui;
  if(k!=='filter'&&k!=='home'&&!p) return;e.preventDefault();
  switch(k){
   case 'home': S.screen='home';S.chat=false;render();break;
   case 'step': goStep(a.dataset.k);break;
   case 'filter': S.homeFilter=a.dataset.v;render();break;
   case 'chat': S.chat=!S.chat;render();if(S.chat) setTimeout(()=>{const i=$('#chatinput');if(i) i.focus();},60);break;
   case 'chat-close': S.chat=false;render();break;
   case 'room': S.sel=a.dataset.id;render();break;
   case 'pkg': S.lastAction='package choice';p.pkg=a.dataset.v;S.tier=p.pkg;saveProject(p);render();if(typeof ntAuto==='function') ntAuto(p,'package set to '+TIER_META[p.pkg].name);break;
   case 'outcome': outcomeDialog(p,p.stage);break;
   case 'edit-spaces': S.lastAction='reopen spaces';p.zonesConfirmed=false;saveProject(p);render();toast('Spaces reopened – tick or untick, then confirm. Undo goes back.');break;
  }});
document.addEventListener('change',e=>{const el=e.target;const p=P();if(!p) return;
  if(el.matches('[data-ui-tier]')){S.tier=el.value;render();}
  if(el.matches('[data-cf]')){S.lastAction='client details';p[el.dataset.cf]=el.value.trim();saveProject(p);render();if(typeof ntAuto==='function') ntAuto(p,'client details');}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.chat){S.chat=false;render();}});
document.addEventListener('click',e=>{const a=e.target.closest('[data-act="answer"],[data-act="confirm-zones"]');if(!a) return;const k=a.dataset.act;setTimeout(()=>{if(k==='answer') goStep('rooms');else goStep('questions');},0);},true);

