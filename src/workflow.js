// ===== Guided workflow, undo/redo, stages, follow-ups, outcomes, insights, payments =====
// ---------- undo / redo ----------
const HIST={};let RESTORING=false;
const KEEP_KEYS=['chat','zoho','notion','updated','id'];
function histKey(p){const o={};for(const k of Object.keys(p)) if(!KEEP_KEYS.includes(k)) o[k]=p[k];return JSON.stringify(o);}
function hist(p){if(!HIST[p.id]) HIST[p.id]={undo:[],redo:[],last:histKey(p),t:0,lab:[]};return HIST[p.id];}
function histTrack(p,label){
  if(RESTORING||!p) return;const h=hist(p);const cur=histKey(p);if(cur===h.last) return;
  if(S.lastAction==='__auto'){h.last=cur;S.lastAction=null;return;}
  const lab=label||S.lastAction||'edit';
  if(Date.now()-h.t>1200||lab!=='edit'||h.curLab!=='edit'||!h.undo.length){h.undo.push(h.last);h.lab.push(lab);if(h.undo.length>50){h.undo.shift();h.lab.shift();}}
  h.last=cur;h.curLab=lab;h.redo=[];h.rlab=[];h.t=Date.now();S.lastAction=null;
}
function histApply(p,json){
  const o=JSON.parse(json);const keep={};for(const k of KEEP_KEYS) keep[k]=p[k];
  for(const k of Object.keys(p)) delete p[k];Object.assign(p,o,keep);
  RESTORING=true;try{saveProject(p);}finally{RESTORING=false;}
  if(S.sel&&!p.rooms.some(r=>r.id===S.sel)) S.sel=null;render();
}
function undo(){const p=P();if(!p) return;const h=hist(p);if(!h.undo.length){toast('Nothing to undo.');return;}
  const prev=h.undo.pop(),lab=h.lab.pop();h.redo.push(h.last);(h.rlab=h.rlab||[]).push(lab);h.last=prev;h.t=0;histApply(p,prev);
  toast('Undone: '+(lab==='edit'?'last edit':lab)+(p.zoho||p.notion?'. Anything already sent to Zoho or Notion stays there.':'.'));}
function redo(){const p=P();if(!p) return;const h=hist(p);if(!h.redo.length){toast('Nothing to redo.');return;}
  const nxt=h.redo.pop(),lab=(h.rlab||[]).pop()||'change';h.undo.push(h.last);h.lab.push(lab);h.last=nxt;h.t=0;histApply(p,nxt);toast('Redone: '+lab+'.');}
function undoButtons(){const p=P();if(!p) return '';const h=hist(p);
  return `<button class="btn sm undo" data-wf="undo" ${h.undo.length?'':'disabled'} title="Undo ${esc(h.lab.at(-1)||'')} (Ctrl+Z)" aria-label="Undo">↶<span class="hide-m"> Undo</span></button><button class="btn sm undo" data-wf="redo" ${h.redo.length?'':'disabled'} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>`;}
document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z') return;const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable)) return;e.preventDefault();e.shiftKey?redo():undo();});
// ---------- stages ----------
const STAGE_LIST=['Enquiry','Site survey','Proposal sent','Negotiation','Won','Installed','Lost'];
const stageIdx=p=>STAGE_LIST.indexOf(p.stage||'Enquiry');
const today=()=>new Date().toISOString().slice(0,10);
const addDays=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
function setStage(p,st,opt){
  opt=opt||{};if(!p||p.stage===st) return;S.lastAction='stage → '+st;p.stage=st;
  if(['Proposal sent','Negotiation'].includes(st)){if(!p.followUp||p.followUp<today()) p.followUp=addDays(+((S.settings.pricing||{}).followUpDays)||5);}
  if(['Won','Lost','Installed'].includes(st)) p.followUp=null;
  saveProject(p);render();
  if((st==='Won'||st==='Lost')&&!opt.quiet) outcomeDialog(p,st);
  if(typeof ntAuto==='function') ntAuto(p,'stage set to '+st);
}
const WIN_R=['Price was right','Features / package fit','Apple Home','Referral / trust','Design & look','Other'];
const LOSS_R=['Price too high','Chose another installer','Postponed','Went with basic switches','No response','Other'];
function outcomeDialog(p,st){
  const rs=st==='Won'?WIN_R:LOSS_R;const o=p.outcome||{};const tiers=tiersOn(p);
  dialog(`<h3>${st==='Won'?'Won – nice!':'Marked as lost'}</h3><div class="sub">One line on why helps you price better later.</div>
   ${st==='Won'?`<label class="f" style="margin-top:8px">Package chosen<select id="oc-pkg">${tiers.map(k=>`<option value="${k}" ${k===pkgOf(p)?'selected':''}>${esc(TIER_META[k].name)} – ${inr(calc(p)[k].total)}</option>`).join('')}</select></label>`:''}
   <div class="lab" style="margin-top:10px">Main reason</div><div class="chips">${rs.map(r=>`<button class="chip ${o.reason===r?'on':''}" data-wf="oc-r" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>
   <label class="f" style="margin-top:10px">Note (optional)<input type="text" id="oc-note" value="${esc(o.stage===st?o.note||'':'')}" placeholder="${st==='Won'?'e.g. liked the curtains demo':'e.g. budget was ₹6 lakh'}"></label>
   <div class="row" style="margin-top:12px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Skip</button><button class="btn pri" data-wf="oc-save" data-st="${st}">Save</button></div>`);
  S.ocReason=o.stage===st?o.reason:null;
}
// ---------- payments ----------
function paySched(){const ps=(S.settings&&S.settings.payment)||[[50,'Advance with order'],[40,'On delivery of devices'],[10,'On handover']];return ps.filter(x=>+x[0]>0);}
function payText(){return paySched().map(([pc,l])=>`${pc}% ${l.toLowerCase()}`).join(', ')+'.';}
function payRows(total){return paySched().map(([pc,l])=>`<tr><td>${pc}% · ${esc(l)}</td><td>${inr(total*pc/100)}</td></tr>`).join('');}
// ---------- steps ----------
function stepsOf(p){
  const inc=p.rooms.filter(r=>r.include);const si=stageIdx(p);const lost=p.stage==='Lost';
  return [
   {k:'client',n:'Client',done:!!(p.client&&p.client!=='New client')},
   {k:'plan',n:'Floor plan',done:(p.plans||[]).some(x=>planSrc(x))},
   {k:'zones',n:'Spaces',done:p.rooms.length>0&&zonesOK(p)},
   {k:'questions',n:'Questions',done:!!p.questionsAnswered&&zonesOK(p)},
   {k:'rooms',n:'Room layouts',done:!!p.layoutsSkipped||(inc.length>0&&inc.every(r=>r.layout&&r.layout.src==='claude'))},
   {k:'proposal',n:'Proposal',done:si>=2&&!lost||(lost&&!!p.proposalAt)},
   {k:'order',n:'Order',done:si>=4&&!lost},
   {k:'install',n:'Install',done:p.stage==='Installed'}];
}
function curStep(p){const st=stepsOf(p);return st.find(s=>!s.done)||st[st.length-1];}
function stepper(p){
  const st=stepsOf(p);const c=curStep(p);const lost=p.stage==='Lost';
  return `<nav class="stepper" aria-label="Steps">${st.map((s,i)=>`<button class="step ${s.done?'done':''} ${s.k===c.k&&!s.done?'cur':''}" data-wf="step" data-k="${s.k}" title="${s.done?'Done – tap to reopen':'Go to this step'}"><i>${s.done?'✓':i+1}</i><span>${s.n}</span></button>`).join('')}</nav>
  ${lost?`<div class="warnbox" style="margin:6px 0">This project is marked <b>Lost</b>${p.outcome&&p.outcome.reason?' – '+esc(p.outcome.reason):''}. <button class="btn sm" data-wf="stage" data-v="Negotiation">Reopen</button></div>`:nextCard(p,c)}`;
}
function nextCard(p,c){
  const inc=p.rooms.filter(r=>r.include);const unread=inc.filter(r=>!(r.layout&&r.layout.src==='claude')).length;
  const stageSel=`<label class="stagesel">Stage <select data-wf-stage>${STAGE_LIST.map(s=>`<option ${s===(p.stage||'Enquiry')?'selected':''}>${s}</option>`).join('')}</select></label>`;
  const fu=p.followUp?`<span class="pill ${p.followUp<=today()?'bad':''}">Follow up ${p.followUp<=today()?'due':'on'} ${esc(fmtDate(p.followUp))}</span>`:'';
  let t='',d='',b='';
  switch(c.k){
   case 'client': t='Add the client';d='Name and site, so the proposal and Notion are labelled correctly.';b=`<button class="btn pri" data-wf="edit-client">Edit client details</button>`;break;
   case 'plan': t='Upload the floor plan';d='A photo, screenshot or PDF of the plan.';b=`<label class="btn pri">${ICON.upload}Choose floor plan<input type="file" accept="image/*,application/pdf" data-act="upload-plan" hidden></label>`;break;
   case 'zones': if(!p.rooms.length){t='Map the spaces';d='Claude outlines each room and estimates lights, switches and curtains.';b=`<button class="btn pri" data-act="map" ${sample?'':'disabled'}>${ICON.spark}Map zones with Claude</button>`;}
     else{t='Choose which spaces to automate';d='Tick the spaces below, then confirm.';b=`<button class="btn pri" data-wf="goto" data-sel="[data-act=confirm-zones]">Go to the list</button>`;}break;
   case 'questions': t='Answer a few questions';d='Extras, retrofit rooms, RGB lighting and the client\'s state.';b=`<button class="btn pri" data-wf="goto" data-sel="[data-act=answer]">Go to questions</button>`;break;
   case 'rooms': t='Check the room layouts';d=`Claude reads doors, windows and furniture so devices are placed properly. ${unread} room${unread===1?'':'s'} left.`;b=`<button class="btn pri" data-act="read-all" ${sample&&!S.layoutBusy?'':'disabled'}>${ICON.spark}Read all room layouts</button><button class="btn" data-wf="skip-layouts">Skip for now</button>`;break;
   case 'proposal': t='Send the proposal';d='Review the packages and room prices, then download the PDF or a client page to share on WhatsApp.';b=`<button class="btn pri" data-act="pdf" ${downloads?'':'disabled'}>${ICON.doc}Proposal PDF</button><button class="btn" data-wf="client-page" ${downloads?'':'disabled'}>Client page</button><button class="btn" data-wf="stage" data-v="Proposal sent">Mark as sent</button>`;break;
   case 'order': t='Close the order';d='When the client decides, pick their package and mark it Won – or Lost, with a reason.';
     b=`<label class="f inl">Package<select data-wf-pkg>${tiersOn(p).map(k=>`<option value="${k}" ${k===pkgOf(p)?'selected':''}>${esc(TIER_META[k].name)} – ${inr(calc(p)[k].total)}</option>`).join('')}</select></label>${mcp?`<button class="btn" data-zact="est">Zoho estimate</button>`:''}<button class="btn pri" data-wf="stage" data-v="Won">Mark Won</button><button class="btn" data-wf="stage" data-v="Lost">Lost</button>`;break;
   case 'install': t=p.stage==='Installed'?'Installed – all done':'Order and install';d='Purchase orders for vendors, a job sheet for your installers, then the site survey and handover.';
     b=`${mcp?`<button class="btn" data-zact="po">Purchase orders</button>${(p.zoho&&p.zoho.est&&p.zoho.est[pkgOf(p)])?`<button class="btn" data-wf="so">Zoho sales order</button>`:''}`:''}<button class="btn" data-wf="jobsheet" ${downloads?'':'disabled'}>Job sheet</button><button class="btn" data-act="center" data-v="survey">Site survey</button>${p.stage!=='Installed'?`<button class="btn pri" data-wf="stage" data-v="Installed">Mark installed</button>`:''}`;break;
  }
  const vm=vrfMissing(p)?`<div class="errbox" style="margin-top:8px"><b>VRF brand not confirmed.</b> Confirm the brand of the client's VRF system and enter it under VRF in the quote.</div>`:'';
  const he=hubErrors(p);const herr=vm+(he.length?`<div class="errbox" style="margin-top:8px"><b>${he.map(k=>k==='aqara'?'Aqara hub':'Apple Home hub').join(' and ')} missing from the quote.</b> Both hubs are required. Does the client already have ${he.length>1?'them':'one'}? Set this under Hubs in the quote.</div>`:'');
  return `<div class="nextcard"><div class="row" style="gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>Next: ${t}</b><div class="muted">${d}</div></div>${fu}${stageSel}</div><div class="row nextbtns">${b}</div>${herr}</div>`;
}
function fmtDate(s){try{return new Date(s+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'});}catch(e){return s;}}
function reopenStep(p,k){
  if(k==='zones'){S.lastAction='reopen spaces';p.zonesConfirmed=false;saveProject(p);toast('Spaces reopened – Undo to go back.');}
  else if(k==='questions'){S.lastAction='reopen questions';p.questionsAnswered=false;saveProject(p);toast('Questions reopened – Undo to go back.');setTimeout(()=>wfGoto('[data-act=answer]'),80);}
  else if(k==='rooms'){if(p.layoutsSkipped){S.lastAction='layouts step';p.layoutsSkipped=false;saveProject(p);}}
}
function wfGoto(sel){S.view='plan';S.center='plan';render();setTimeout(()=>{const el=$(sel);if(el) el.scrollIntoView({behavior:'smooth',block:'center'});},120);}
function stepClick(p,k){
  const s=stepsOf(p).find(x=>x.k===k);
  if(k==='client') return editClient(p);
  if(k==='plan'){S.view='plan';S.center='plan';render();return;}
  if(s.done&&(k==='zones'||k==='questions'||k==='rooms')) {reopenStep(p,k);render();return;}
  if(k==='zones') return wfGoto('[data-act=confirm-zones],#plansvg');
  if(k==='questions') return wfGoto('[data-act=answer]');
  if(k==='rooms'){const r=p.rooms.find(x=>x.include&&!(x.layout&&x.layout.src==='claude'))||p.rooms.find(x=>x.include);if(r){S.sel=r.id;wfGoto('.zonecard');}return;}
  if(k==='proposal'||k==='order'){S.view='quote';render();return;}
  if(k==='install'){S.view='plan';S.center='survey';render();}
}
function editClient(p){
  dialog(`<h3>Client details</h3><div class="kv">
   <label class="f">Client name<input type="text" id="ec-client" value="${esc(p.client||'')}"></label>
   <label class="f">Site<input type="text" id="ec-site" value="${esc(p.site||'')}"></label>
   <label class="f">Mobile<input type="tel" id="ec-phone" value="${esc(p.phone||'')}"></label>
   <label class="f">Email<input type="email" id="ec-email" value="${esc(p.email||'')}"></label></div>
   <div class="row" style="margin-top:12px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" data-wf="ec-save">Save</button></div>`);
}
// ---------- follow-ups & insights ----------
function dueProjects(){return S.projects.filter(p=>p.followUp&&p.followUp<=today()&&!['Won','Lost','Installed'].includes(p.stage));}
function pipelineSummary(){
  if(!S.settings||!S.catalog) return '';const due=dueProjects();
  const open=S.projects.filter(p=>['Proposal sent','Negotiation'].includes(p.stage));let val=0;for(const p of open){try{val+=calc(p)[pkgOf(p)].total;}catch(e){}}
  if(!due.length&&!open.length) return '';
  return `<div class="pipe">${open.length?`<span>${open.length} open proposal${open.length===1?'':'s'} · <b>${inr(val)}</b></span>`:''}${due.length?`<span class="pill bad">${due.length} follow-up${due.length===1?'':'s'} due</span>`:''}</div>`;
}
function insightsCard(){
  const ps=S.projects;if(!ps.length) return '';const won=ps.filter(p=>['Won','Installed'].includes(p.stage)),lost=ps.filter(p=>p.stage==='Lost');
  const val=p=>{try{return calc(p)[pkgOf(p)].total;}catch(e){return 0;}};
  const byPkg={};for(const p of won){const n=TIER_META[pkgOf(p)].name;byPkg[n]=(byPkg[n]||0)+1;}
  const reasons={};for(const p of lost){const r=(p.outcome&&p.outcome.reason)||'No reason given';reasons[r]=(reasons[r]||0)+1;}
  const counts=STAGE_LIST.map(s=>[s,ps.filter(p=>(p.stage||'Enquiry')===s).length]).filter(x=>x[1]);
  const rate=won.length+lost.length?Math.round(won.length/(won.length+lost.length)*100):null;
  return `<div class="card"><h3>Insights</h3><div class="sub">From ${ps.length} project${ps.length===1?'':'s'} in this app.</div>
   <div class="kv">
    <div><div class="lab">Pipeline</div>${counts.map(([s,n])=>`<div>${esc(s)}: <b>${n}</b></div>`).join('')}</div>
    <div><div class="lab">Win rate</div><div><b>${rate===null?'–':rate+'%'}</b> (${won.length} won, ${lost.length} lost)</div>${won.length?`<div>Average job: <b>${inr(won.reduce((s,p)=>s+val(p),0)/won.length)}</b></div>`:''}</div>
    <div><div class="lab">Packages won</div>${Object.keys(byPkg).length?Object.entries(byPkg).map(([k,n])=>`<div>${esc(k)}: <b>${n}</b></div>`).join(''):'<div class="muted">None yet</div>'}</div>
    <div><div class="lab">Why jobs were lost</div>${Object.keys(reasons).length?Object.entries(reasons).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<div>${esc(k)}: <b>${n}</b></div>`).join(''):'<div class="muted">None yet</div>'}</div>
   </div></div>`;
}
function workflowSettingsCard(){
  const st=S.settings;const fu=+((st.pricing||{}).followUpDays)||5;
  return `<div class="card"><h3>Payments &amp; follow-ups</h3><div class="sub">The payment schedule appears on proposals, the client page and Zoho estimates. One milestone per line: percent, then label.</div>
   <div class="kv"><label class="f" style="grid-column:1/-1">Payment schedule<textarea rows="3" data-wfset="payment">${esc(paySched().map(([a,b])=>a+' '+b).join('\n'))}</textarea></label>
   <label class="f">Follow up after a proposal (days)<input type="number" min="1" value="${fu}" data-wfset="followUpDays"></label></div></div>`;
}
// ---------- events ----------
document.addEventListener('click',e=>{const a=e.target.closest('[data-wf]');if(!a) return;const p=P();const k=a.dataset.wf;
  if(!['undo','redo'].includes(k)) e.preventDefault();
  switch(k){
   case 'undo': undo();break;
   case 'redo': redo();break;
   case 'step': stepClick(p,a.dataset.k);break;
   case 'goto': wfGoto(a.dataset.sel);break;
   case 'skip-layouts': S.lastAction='skip room layouts';p.layoutsSkipped=true;saveProject(p);render();break;
   case 'stage': setStage(p,a.dataset.v);break;
   case 'edit-client': editClient(p);break;
   case 'ec-save': {S.lastAction='client details';p.client=$('#ec-client').value.trim()||p.client;p.site=$('#ec-site').value.trim();p.phone=$('#ec-phone').value.trim();p.email=$('#ec-email').value.trim();saveProject(p);closeDialog();render();if(typeof ntAuto==='function') ntAuto(p,'client details');break;}
   case 'oc-r': S.ocReason=a.dataset.v;document.querySelectorAll('[data-wf="oc-r"]').forEach(b=>b.classList.toggle('on',b===a));break;
   case 'oc-save': {const st=a.dataset.st;S.lastAction='outcome note';p.outcome={stage:st,reason:S.ocReason||'',note:($('#oc-note')||{}).value||'',at:today()};const pk=$('#oc-pkg');if(pk) p.pkg=pk.value;saveProject(p);closeDialog();render();if(typeof ntAuto==='function') ntAuto(p,'outcome saved');break;}
   case 'client-page': makeClientPage(p);break;
   case 'jobsheet': jobSheetDialog(p);break;
   case 'js-go': {const t=$('#js-tier').value;closeDialog();makeJobSheet(p,t);break;}
   case 'so': zbSalesOrder(p);break;
   case 'pos-reset': {const r=p.rooms.find(x=>x.id===a.dataset.id);if(r){S.lastAction='reset device positions';r.pos={};saveProject(p);render();}break;}
  }});
document.addEventListener('change',e=>{const el=e.target;const p=P();
  if(el.matches('[data-wf-stage]')){setStage(p,el.value);return;}
  if(el.matches('[data-wf-pkg]')){S.lastAction='package choice';p.pkg=el.value;saveProject(p);render();if(typeof ntAuto==='function') ntAuto(p,'package set to '+TIER_META[p.pkg].name);return;}
  if(el.matches('[data-wfset]')){const k=el.dataset.wfset;
    if(k==='payment'){const rows=el.value.split('\n').map(l=>l.trim().match(/^(\d+(?:\.\d+)?)\s*%?\s+(.+)$/)).filter(Boolean).map(m=>[+m[1],m[2].trim()]);
      const sum=rows.reduce((s,r)=>s+r[0],0);if(!rows.length){toast('Write each line as: 50 Advance with order');return;}
      S.settings.payment=rows;saveSettings();if(Math.abs(sum-100)>0.01) toast(`Saved – note the milestones add up to ${sum}%, not 100%.`);else toast('Payment schedule saved.');render();}
    if(k==='followUpDays'){S.settings.pricing.followUpDays=Math.max(1,+el.value||5);saveSettings();}
  }
  if(el.matches('[data-wf-fu]')){S.lastAction='follow-up date';p.followUp=el.value||null;saveProject(p);render();if(typeof ntAuto==='function') ntAuto(p,'follow-up date');}
});
// ---------- device dragging in the zone view ----------
let DRAG=null;
document.addEventListener('pointerdown',e=>{const g=e.target.closest('.zonedraw .dev');if(!g) return;const svg=g.ownerSVGElement;const geo=(svg.dataset.geo||'').split(',').map(Number);if(geo.length<4) return;
  e.preventDefault();const pt=svgPt(svg,e);DRAG={g,svg,geo,x0:pt.x,y0:pt.y,dx:0,dy:0,rid:g.dataset.rid,key:g.dataset.pk};g.setPointerCapture&&g.setPointerCapture(e.pointerId);g.classList.add('dragging');});
document.addEventListener('pointermove',e=>{if(!DRAG) return;const pt=svgPt(DRAG.svg,e);DRAG.dx=pt.x-DRAG.x0;DRAG.dy=pt.y-DRAG.y0;DRAG.g.setAttribute('transform',`translate(${DRAG.dx} ${DRAG.dy})`);});
document.addEventListener('pointerup',e=>{if(!DRAG) return;const d=DRAG;DRAG=null;d.g.classList.remove('dragging');if(Math.hypot(d.dx,d.dy)<3){d.g.removeAttribute('transform');return;}
  const p=P();const r=p.rooms.find(x=>x.id===d.rid);if(!r) return;const [ox,oy,W,H]=d.geo;const cx=+d.g.dataset.x+d.dx,cy=+d.g.dataset.y+d.dy;
  r.pos=r.pos||{};r.pos[d.key]={x:Math.max(-0.1,Math.min(1.1,(cx-ox)/W)),y:Math.max(-0.1,Math.min(1.1,(cy-oy)/H))};S.lastAction='move '+(d.key.split('#')[0].replace(/^Aqara /,''));saveProject(p);render();});
// ---------- hubs & circuit boxes ----------
function setHub(p,k,v){p.hubs=p.hubs||{};S.lastAction=(k==='aqara'?'Aqara':'Apple')+' hub: '+v;p.hubs[k]=v;saveProject(p);render();
  if(v==='none') toast((k==='aqara'?'Aqara':'Apple Home')+' hub removed – the quote now shows a warning until you confirm the client has one.');}
document.addEventListener('click',e=>{const a=e.target.closest('[data-hubset],[data-hubq],[data-boxper]');if(!a) return;e.preventDefault();const p=P();if(!p) return;
  if(a.dataset.hubset){setHub(p,a.dataset.hubset,a.dataset.v);if(a.dataset.v==='existing') setTimeout(()=>{const i=$(`[data-hubm="${a.dataset.hubset}Model"]`);if(i) i.focus();},60);return;}
  if(a.dataset.hubq){const v=a.dataset.hubq;p.hubs=p.hubs||{};S.lastAction='existing hubs';
    p.hubs.aqara=(v==='aqara'||v==='both')?'existing':'add';p.hubs.apple=(v==='apple'||v==='both')?'existing':'add';saveProject(p);render();return;}
  if(a.dataset.boxper){S.lastAction='circuit box per '+a.dataset.boxper;p.boxPer=a.dataset.boxper;saveProject(p);render();}
});
document.addEventListener('change',e=>{const el=e.target;const p=P();if(!p) return;
  if(el.matches('select[data-hub]')){setHub(p,el.dataset.hub,el.value);return;}
  if(el.matches('[data-hubm]')){p.hubs=p.hubs||{};S.lastAction='hub model';p.hubs[el.dataset.hubm]=el.value.trim();saveProject(p);render();return;}
  if(el.matches('[data-box]')){p.boxes=p.boxes||{};const k=el.dataset.box;p.boxes[k]=p.boxes[k]||{};S.lastAction='circuit box';p.boxes[k][el.dataset.k]=el.type==='checkbox'?el.checked:el.value;saveProject(p);}
});

document.addEventListener('change',e=>{const el=e.target.closest('[data-vrf]');if(!el) return;const p=P();if(!p) return;p.vrf=p.vrf||{};const k=el.dataset.vrf;S.lastAction='VRF '+(k==='brand'||k==='brandOther'?'brand':'details');
  if(k==='brand'){p.vrf.brand=el.value==='Other'?(p.vrf.brand&&!VRF_BRANDS.includes(p.vrf.brand)?p.vrf.brand:'Other'):el.value;}
  else if(k==='brandOther'){p.vrf.brand=el.value.trim()||'Other';}
  else p.vrf[k]=el.type==='checkbox'?el.checked:el.value.trim();
  saveProject(p);render();if((k==='brand'||k==='brandOther')&&typeof ntAuto==='function') ntAuto(p,'VRF brand '+p.vrf.brand);});

