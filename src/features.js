// ===== Sample projects, deleting, room plans, curtain measurements, hubs as their own group =====
// ---------- new project dialog with "sample" option ----------
function newProjectDialog(){
  dialog(`<h3>New project</h3><form id="npform" style="display:grid;gap:10px">
   <label class="f">Client name<input type="text" id="np-client" required placeholder="Mr & Mrs Sharma"></label>
   <label class="f">Site<input type="text" id="np-site" placeholder="4BHK, Sevoke Road"></label>
   <div class="row"><label class="f" style="flex:1">Floors<input type="number" id="np-floors" min="1" value="1"></label>
   <label class="f" style="flex:2">Client's state<input type="text" id="np-state" value="${esc(S.settings?S.settings.business.state:'West Bengal')}"></label></div>
   <label class="chk sampleopt"><input type="checkbox" id="np-sample"><span><b>Sample project</b><br><small>For practice or a rough quote. Kept out of your numbers, Zoho and Notion until you make it active.</small></span></label>
   <div class="row"><span class="spacer"></span><button type="button" class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" type="submit">Create</button></div></form>`);
}
{const _cp2=createProject;createProject=function(){const smp=!!($('#np-sample')||{}).checked;_cp2.apply(this,arguments);const p=P();if(p&&smp){p.sample=true;S.lastAction='__auto';saveProject(p,true);render();}};}
// samples stay out of Zoho, Notion and the numbers
{const _zq=zbQuoteBar;zbQuoteBar=function(p){return p&&p.sample?'':_zq(p);};}
{const _nb=ntBar;ntBar=function(p){return p&&p.sample?'':_nb(p);};}
{const _na=ntAuto;ntAuto=function(p,w){if(p&&p.sample) return;return _na(p,w);};}
{const _rh=renderHome;renderHome=function(){const all=S.projects;S.projects=all.filter(p=>!p.sample||S.homeFilter==='samples');let h;try{h=_rh();}finally{S.projects=all;}return h;};}
function sampleBanner(p){return p.sample?`<div class="samplebar"><span class="chip gold">Sample</span><span>This is a sample project – it stays out of your numbers, Zoho and Notion.</span><button class="btn sm dark" data-fx="activate">Make it an active project</button></div>`:'';}
{const _ps=renderProjectScreen;renderProjectScreen=function(p){return _ps(p).replace('<div class="shead">',sampleBanner(p)+'<div class="shead">');};}
// ---------- delete ----------
function deleteDialog(p){
  dialog(`<h3>Delete ${esc(p.client||'this project')}?</h3><div class="sub">The project, its plans and quotes are removed from the app.${p.zoho&&p.zoho.est||p.notion&&p.notion.page?' Anything already sent to Zoho or Notion stays there.':''}</div>
   <div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn danger" data-fx="del-go" data-id="${p.id}">Delete project</button></div>`);
}
function deleteProject(id){
  const p=S.projects.find(x=>x.id===id);if(!p) return;clearTimeout(writeTimer[id]);
  S.projects=S.projects.filter(x=>x.id!==id);S.trash={p:clone(p),at:Date.now()};if(S.cur===id){S.cur=S.projects[0]?S.projects[0].id:null;S.screen='home';}
  try{if(db) Promise.resolve(db.doc('projects/'+id).delete()).catch(()=>toast('Could not delete from storage – check your connection.'));}catch(e){toast('Could not delete from storage.');}
  closeDialog();render();
}
function undoDelete(){const t=S.trash;if(!t) return;S.trash=null;S.projects.unshift(t.p);S.lastAction='__auto';saveProject(t.p,true);render();toast('Project restored.');}
{const _rh2=renderHome;renderHome=function(){let h=_rh2();
  h=h.replace(/<button class="pcard" data-act="open-project" data-id="([^"]+)">/g,(m,id)=>{const p=S.projects.find(x=>x.id===id)||{};return `<div class="pcard" role="button" tabindex="0" data-act="open-project" data-id="${id}"><button class="pc-menu" data-fx="menu" data-id="${id}" aria-label="Project options">⋯</button>${p.sample?'<span class="pc-sample">Sample</span>':''}`;}).replace(/<\/div><\/button>/g,'</div></div>');
  h=h.replace(/(<div class="filters">)/,`${S.trash?`<div class="trashbar">Deleted <b>${esc(S.trash.p.client||'project')}</b>. <button class="btn sm" data-fx="undo-del">Undo</button></div>`:''}$1`);
  const ns=S.projects.filter(p=>p.sample).length;
  h=h.replace(/(data-ui="filter" data-v="all">)/,`data-ui="filter" data-v="samples">Samples <span>${ns}</span></button><button class="" $1`).replace('<button class="" data-ui="filter" data-v="all">',`<button class="${S.homeFilter==='all'?'on':''}" data-ui="filter" data-v="all">`);
  if(S.homeFilter==='samples') h=h.replace('<button class="" data-ui="filter" data-v="samples">','<button class="on" data-ui="filter" data-v="samples">');
  return h;};}
// home filter "samples": show only samples (renderHome's own filters treat unknown as all)
{const _rh3=renderHome;renderHome=function(){if(S.homeFilter!=='samples') return _rh3();const all=S.projects;S.projects=all.filter(p=>p.sample);let h;try{h=_rh3();}finally{S.projects=all;}return h;};}
function projMenu(id,anchor){
  const p=S.projects.find(x=>x.id===id);if(!p) return;
  dialog(`<h3>${esc(p.client||'Project')}</h3><div class="menu">
   <button class="btn" data-fx="${p.sample?'activate':'make-sample'}" data-id="${id}">${p.sample?'Make it an active project':'Mark as a sample'}</button>
   <button class="btn" data-fx="dup" data-id="${id}">Duplicate as a sample</button>
   <button class="btn danger" data-fx="del" data-id="${id}">Delete project…</button></div>
   <div class="row" style="margin-top:12px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Close</button></div>`);
}
// ---------- room plans ----------
async function uploadRoomPlan(id,file){
  const p=P();const r=p.rooms.find(x=>x.id===id);if(!r) return;toast('Adding the room plan…');
  try{const {blob,w,h}=await fileToImageBlob(file);const key='local-'+Date.now();imgCache[key]={blob,url:URL.createObjectURL(blob)};r.plan={local:key,w,h,asset:null};
    if(assets){try{const up=await assets.upload(blob);r.plan.asset=up.id;}catch(e){toast('The room plan is shown but could not be stored.');}}
    S.lastAction='room plan for '+r.name;saveProject(p);render();
    if(sample){const ok=await readLayout(r);toast(ok?'Layout read from the room plan.':'Could not read the room plan – the earlier layout is kept.');}
  }catch(e){toast('Could not open that file: '+(e.message||'unknown error'));}
}
// ---------- curtains ----------
const CU={in:'inches',cm:'cm',mm:'mm'};
function curtainRooms(p){return p.rooms.filter(r=>r.include&&(+r.open||0)>0);}
function curtainTab(p){
  const rs=curtainRooms(p);const u=p.curtainUnit||'in';const t=pkgOf(p);const res=calc(p)[t];
  const motor=r=>{const it=res.items.find(i=>/Curtain Controller/.test(i.item)&&i.place[r.name]);return it?cleanName(it.item):'No motor in '+TIER_META[t].name;};
  const sel=(r,i,k,opts,v)=>`<select data-cur="${r.id}" data-i="${i}" data-k="${k}">${opts.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select>`;
  const inp=(r,i,k,v,ph,type)=>`<input type="${type||'number'}" min="0" step="0.5" inputmode="decimal" value="${esc(v||'')}" placeholder="${ph||''}" data-cur="${r.id}" data-i="${i}" data-k="${k}">`;
  if(!rs.length) return `<div class="card"><h3>Curtain measurements</h3><div class="muted">No curtain openings in this project. Add openings to a room in the room editor first.</div></div>`;
  return `<div class="card"><div class="row" style="flex-wrap:wrap;gap:10px"><div style="flex:1;min-width:220px"><h3>Curtain measurements</h3><div class="sub">Measure each window or balcony door for the track and curtain order. Measured widths replace the plan estimate in the quote.</div></div>
   <div class="seg">${Object.keys(CU).map(k=>`<button class="${u===k?'on':''}" data-fx="cunit" data-v="${k}">${CU[k]}</button>`).join('')}</div>
   <button class="btn dark" data-fx="curtain-pdf" ${downloads?'':'disabled'}>${ICON.doc}Curtain order PDF</button></div></div>
  ${rs.map(r=>{const C=r.curtains||[];return `<div class="card curtroom"><div class="row"><h3 style="flex:1">${esc(r.name)}</h3><span class="muted">${esc(motor(r))}</span>
    <label class="f inl">Openings<input type="number" min="0" value="${+r.open||0}" data-room="${r.id}" data-k="open" style="width:70px"></label></div>
    <div class="curtgrid"><span>#</span><span>Width (${u})</span><span>Height (${u})</span><span>Mount</span><span>Opens</span><span>Type</span><span>Notes</span>
    ${Array.from({length:+r.open||0},(_,i)=>{const c=C[i]||{};return `<b>${i+1}</b>${inp(r,i,'w',c.w,'e.g. '+(u==='in'?'96':u==='cm'?'240':'2400'))}${inp(r,i,'h',c.h,'e.g. '+(u==='in'?'108':u==='cm'?'275':'2750'))}
      ${sel(r,i,'mount',['Ceiling','Wall'],c.mount||'Ceiling')}${sel(r,i,'dir',['Centre split','Opens left','Opens right'],c.dir||'Centre split')}${sel(r,i,'kind',['Window','Balcony door','Sliding door'],c.kind||'Window')}${inp(r,i,'notes',c.notes,'pelmet, AC above…','text')}`;}).join('')}</div></div>`;}).join('')}`;
}
async function makeCurtainOrder(p){
  if(!window.jspdf||!downloads){toast('Downloads are not available in this view.');return;}
  const t=pkgOf(p);const res=calc(p)[t];const u=p.curtainUnit||'in';const b=S.settings.business;
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});
  doc.addFileToVFS('Carlito-Regular.ttf',ASSETS.Regular);doc.addFont('Carlito-Regular.ttf','Carlito','normal');doc.addFileToVFS('Carlito-Bold.ttf',ASSETS.Bold);doc.addFont('Carlito-Bold.ttf','Carlito','bold');
  const M=14;try{doc.addImage(ASSETS.logo,'PNG',M,12,34,9);}catch(e){}
  doc.setFont('Carlito','bold');doc.setFontSize(17);doc.text('Curtain & track order',210-M,18,{align:'right'});
  doc.setFontSize(12);doc.text(`${p.client}${p.site?' – '+p.site:''}`,M,30);doc.setFont('Carlito','normal');doc.setFontSize(10);doc.setTextColor(100);
  doc.text(`${TIER_META[t].name} package · measurements in ${CU[u]} · ${new Date().toLocaleDateString('en-IN')}`,M,36);doc.setTextColor(20);
  const rows=[];const missing=[];
  for(const r of curtainRooms(p)){const motor=(res.items.find(i=>/Curtain Controller/.test(i.item)&&i.place[r.name])||{}).item;
    for(let i=0;i<(+r.open||0);i++){const c=(r.curtains||[])[i]||{};if(!(+c.w>0)) missing.push(r.name+' #'+(i+1));
      rows.push([r.name,String(i+1),c.kind||'Window',c.w||'–',c.h||'–',c.mount||'Ceiling',c.dir||'Centre split',motor?cleanName(motor):'Manual',c.notes||'']);}}
  doc.autoTable({startY:42,margin:{left:M,right:M},theme:'grid',head:[['Room','#','Type',`Width (${u})`,`Height (${u})`,'Mount','Opens','Motor','Notes']],body:rows,
    styles:{font:'Carlito',fontSize:9.5,cellPadding:1.8,lineColor:[210,205,195],lineWidth:0.15},headStyles:{fillColor:[21,20,19],textColor:255,fontStyle:'bold'},columnStyles:{1:{cellWidth:8},3:{halign:'right'},4:{halign:'right'}}});
  let y=doc.lastAutoTable.finalY+6;doc.setFontSize(9.5);doc.setTextColor(100);
  if(missing.length){doc.setTextColor(176,71,47);doc.text(doc.splitTextToSize('Not measured yet: '+missing.join(', '),182),M,y);y+=8;doc.setTextColor(100);}
  doc.text(doc.splitTextToSize('Check each width at the track line (ceiling or wall) before ordering. Tracks are cut to the measured width.',182),M,y);
  doc.setFontSize(7.5);doc.text(`${b.name} · ${b.email||''}`,M,291);
  try{await downloads.save({filename:`Curtain order – ${safeName(p.client)}.pdf`,data:doc.output('blob')});toast(missing.length?`Saved – ${missing.length} opening${missing.length>1?'s':''} still to measure.`:'Curtain order saved.');}
  catch(e){toast(e&&e.code==='declined'?'Download cancelled.':'Could not save the PDF.');}
}
// install step: tabs for the survey and curtains
{const _is=installStep;installStep=function(p){const tab=S.surveyTab||'survey';const n=curtainRooms(p).reduce((s,r)=>s+(+r.open||0),0);const done=curtainRooms(p).reduce((s,r)=>s+(r.curtains||[]).slice(0,+r.open||0).filter(c=>+c.w>0).length,0);
  const tabs=`<div class="subtabs"><button class="${tab==='survey'?'on':''}" data-fx="stab" data-v="survey">Site survey</button><button class="${tab==='curtains'?'on':''}" data-fx="stab" data-v="curtains">Curtains${n?` <span>${done}/${n}</span>`:''}</button></div>`;
  const full=_is(p);const head=full.slice(0,full.indexOf('</div></div>')+12);
  return head+tabs+(tab==='curtains'?curtainTab(p):full.slice(head.length));};}
// ---------- rooms step: hubs and whole-house items as their own groups ----------
{const _rs=roomsStep;roomsStep=function(p){
  const res=calc(p)[S.tier]||calc(p)[tiersOn(p)[0]];const groups=['Hubs','Whole house'].map(n=>({name:n,its:roomItems({name:n},res,p)})).filter(g=>g.its.length);
  const g=S.sel&&S.sel.startsWith('grp:')?groups.find(x=>'grp:'+x.name===S.sel):null;const keep=S.sel;
  let h=_rs(p);
  if(g){S.sel=keep;h=h.replace(/<div class="card zonecard">[\s\S]*$/,'')+groupCard(g,res);h=h.replace(/rcard on"/g,'rcard"');}
  const cards=groups.map(x=>{const rp=roomPrice(x.its,res);const n=x.its.reduce((s,i)=>s+i.qty,0);return `<button class="rcard grp ${g===x?'on':''}" data-ui="room" data-id="grp:${x.name}"><b>${esc(x.name)}</b><span>${n} device${n===1?'':'s'}</span><span class="rv">${rp?inr(rp.total):'–'}</span></button>`;}).join('');
  return h.replace('<div class="rgrid">','<div class="rgrid">'+cards);};}
function groupCard(g,res){const G=S.settings.pricing.gst;const rp=roomPrice(g.its,res);
  return `<div class="card"><div class="row"><h3 style="flex:1">${esc(g.name)}${rp?` <span class="zprice">${inr(rp.total)} <small>incl. GST</small></span>`:''}</h3></div>
   <div class="sub">${g.name==='Hubs'?'The hubs serve the whole home, so they are priced on their own rather than inside a room.':'Items that serve the whole home rather than one room.'}</div>
   <table class="bom" style="margin-top:10px"><thead><tr><th>Device</th><th class="r">Qty</th><th class="r">Unit incl. GST</th><th class="r">Amount</th></tr></thead><tbody>${g.its.map(i=>`<tr><td>${esc(cleanName(i.item))}</td><td class="r">${i.qty}</td><td class="r">${inr(i.rate*(1+G))}</td><td class="r">${inr(i.qty*i.rate*(1+G))}</td></tr>`).join('')}</tbody></table></div>`;}
// ---------- events ----------
document.addEventListener('click',e=>{const a=e.target.closest('[data-fx],[data-roomplan-del]');if(!a) return;e.preventDefault();e.stopPropagation();const p=P();
  if(a.dataset.roomplanDel){const r=p.rooms.find(x=>x.id===a.dataset.roomplanDel);if(r){S.lastAction='remove room plan';delete r.plan;if(r.layout&&r.layout.from==='room') delete r.layout;S.layoutTried[r.id]=0;saveProject(p);render();}return;}
  const id=a.dataset.id;const q=id?S.projects.find(x=>x.id===id):p;
  switch(a.dataset.fx){
   case 'menu': projMenu(id);break;
   case 'del': deleteDialog(q);break;
   case 'del-go': deleteProject(id);break;
   case 'undo-del': undoDelete();break;
   case 'activate': if(q){q.sample=false;S.lastAction='make active';saveProject(q);closeDialog();render();toast(`${q.client} is now an active project.`);}break;
   case 'make-sample': if(q){q.sample=true;S.lastAction='mark as sample';saveProject(q);closeDialog();render();}break;
   case 'dup': if(q){const c=clone(q);c.id=uid('p');c.client=(q.client||'Project')+' (copy)';c.sample=true;c.created=new Date().toISOString();delete c.zoho;delete c.notion;c.stage='Enquiry';c.revisions=[];S.projects.unshift(c);S.lastAction='__auto';saveProject(c,true);closeDialog();render();toast('Duplicated as a sample.');}break;
   case 'stab': S.surveyTab=a.dataset.v;render();break;
   case 'cunit': S.lastAction='curtain unit';p.curtainUnit=a.dataset.v;saveProject(p);render();break;
   case 'curtain-pdf': makeCurtainOrder(p);break;
  }},true);
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches&&e.target.matches('.pcard')) e.target.click();});
document.addEventListener('change',async e=>{const el=e.target;const p=P();
  if(el.matches('[data-roomplan]')&&el.files&&el.files[0]){await uploadRoomPlan(el.dataset.roomplan,el.files[0]);el.value='';return;}
  if(el.matches('[data-cur]')&&p){const r=p.rooms.find(x=>x.id===el.dataset.cur);if(!r) return;const i=+el.dataset.i;r.curtains=r.curtains||[];r.curtains[i]=Object.assign({},r.curtains[i]||{});
    const k=el.dataset.k;r.curtains[i][k]=(k==='w'||k==='h')?(el.value===''?'':+el.value):el.value;S.lastAction='curtain '+r.name+' #'+(i+1);saveProject(p);render();}
});

