// ===== Client view by default, installer fitting checklist, handover pack =====
const _isoDay=(d)=>(d||new Date()).toISOString().slice(0,10);
const _fmtDay=(s)=>{try{return new Date(s+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});}catch(e){return s;}};

// ---------- 1. Client view is the default; costs and margins sit behind "Show breakdown" ----------
S.present=true;
{const _dr=doRender;doRender=function(){
  const p=S.screen==='project'?P():null;
  if(!p){S.present=true;S._pid=null;}else if(S._pid!==p.id){S._pid=p.id;S.present=true;}
  return _dr.apply(this,arguments);};}
{const _rh=renderHeader;renderHeader=function(){const h=_rh();if(S.screen!=='project'||!P()) return h;
  const on=!S.present;
  return h.replace(/<label class="switch hide-m"[\s\S]*?<\/label>/,`<label class="switch bdsw ${on?'on':''}" title="Shows your costs and margins. Turns itself off when you leave the project."><input type="checkbox" data-act="breakdown" ${on?'checked':''}><span class="hide-m">Show breakdown</span><span class="show-m">Costs</span></label>`);};}
document.addEventListener('change',e=>{const el=e.target;if(el.matches('[data-act="breakdown"]')){S.present=!el.checked;
  clearTimeout(S._bdT);if(!S.present) S._bdT=setTimeout(()=>{S.present=true;render();},15*60*1000);render();}});
{const _ic=insightsCard;insightsCard=function(){return `<div class="cost">${_ic()}</div><div class="card nocost"><h3>Insights</h3><div class="sub">Win rates and margins are hidden in client view. Open a project and switch on <b>Show breakdown</b> to see them here.</div></div>`;};}

// ---------- 2. Installer fitting checklist ----------
function fitLines(p){
  let res;try{res=calc(p)[pkgOf(p)];}catch(e){return [];}if(!res) return [];
  const rooms=p.rooms.filter(r=>r.include).concat(['Hubs','Whole house'].map(n=>({name:n,pseudo:true})));const out=[];
  for(const room of rooms){const its=roomItems(room,res,p);if(!its.length) continue;let place={notes:{}};
    if(!room.pseudo){try{place=placeDevices(room,layoutOf(room,p),its);}catch(e){}}
    for(const i of its){const k=room.name+'|'+i.item;const it=itemInfo(i.item)||{};
      out.push({k,room:room.name,item:i.item,label:it.label||'',name:cleanName(i.item),qty:i.qty,code:i.code||'',where:(place.notes||{})[i.item]||'',byClient:/Circuit box|wired connection/i.test(i.item)});}}
  return out;
}
function fitStats(p){const L=fitLines(p);const f=p.fit||{};const done=L.filter(x=>f[x.k]&&f[x.k].done).length;return {L,done,n:L.length};}
function fitTab(p){
  const {L,done,n}=fitStats(p);const f=p.fit||{};let last='';
  const all=n&&done===n;
  return `<div class="card fitcard"><div class="row"><div style="flex:1"><h3>Fitting checklist</h3><div class="sub">${esc(TIER_META[pkgOf(p)].name)} package. Tick each device once it is fitted and paired – add a photo of the finished point. ${done} of ${n} done.</div></div><div class="bar" style="width:140px"><i style="width:${n?Math.round(done/n*100):0}%"></i></div></div>
   ${all&&p.stage!=='Installed'?`<div class="okbox">Everything is fitted. <button class="btn sm dark" data-wf="stage" data-v="Installed">Mark installed</button> <button class="btn sm" data-lx="handover">Handover pack</button></div>`:''}
   ${!assets?'<div class="warnbox">Open the app on claude.ai to add photos.</div>':''}
   <div class="fits">${L.map(x=>{const s=f[x.k]||{};const ph=s.ph||[];const hd=x.room!==last?`<div class="shot-room">${esc(x.room)} <span>${L.filter(y=>y.room===x.room&&f[y.k]&&f[y.k].done).length}/${L.filter(y=>y.room===x.room).length}</span></div>`:'';last=x.room;
     return `${hd}<div class="fit ${s.done?'ok':''}">
      <button class="fitchk" data-lx="fit" data-k="${esc(x.k)}" aria-pressed="${s.done?'true':'false'}" aria-label="Fitted">${s.done?'✓':''}</button>
      <div class="fitb"><div class="fitn">${x.code?`<em>${esc(x.code)}</em>`:''}<b>${esc(x.label||x.name)}</b>${x.qty>1?` <span class="q">× ${x.qty}</span>`:''}</div>
       <div class="muted">${esc(x.label?x.name:'')}${x.where?(x.label?' · ':'')+esc(x.where):''}${s.done&&s.at?` · fitted ${new Date(s.at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}`:''}</div>
       <input type="text" class="fitnote" data-fitnote="${esc(x.k)}" value="${esc(s.note||'')}" placeholder="Note for the office (optional)">
       ${ph.length?`<div class="shot-ph">${ph.map(a=>`<img src="/_blob/${esc(a)}" alt="">`).join('')}</div>`:''}</div>
      <label class="btn sm" ${assets?'':'hidden'}>${ICON.camera}<span class="hide-m">${ph.length?'Add':'Photo'}</span><input type="file" accept="image/*" capture="environment" data-fitph="${esc(x.k)}" hidden></label></div>`;}).join('')}</div></div>`;
}
document.addEventListener('change',async e=>{const el=e.target;const p=P();if(!p) return;
  if(el.matches('[data-fitnote]')){p.fit=p.fit||{};const s=p.fit[el.dataset.fitnote]=p.fit[el.dataset.fitnote]||{};s.note=el.value.trim();S.lastAction='fitting note';saveProject(p);return;}
  if(el.matches('[data-fitph]')&&el.files&&el.files.length&&assets){const k=el.dataset.fitph;toast('Uploading…');p.fit=p.fit||{};const s=p.fit[k]=p.fit[k]||{};
    for(const fl of [...el.files]){try{const {blob}=await fileToImageBlob(fl);const up=await assets.upload(blob);s.ph=(s.ph||[]).concat([up.id]);}catch(err){toast('The photo could not be uploaded.');}}
    if(!s.done){s.done=true;s.at=Date.now();}el.value='';S.lastAction='fitting photo';saveProject(p);render();}});
{const _is3=installStep;installStep=function(p){const tab=S.surveyTab||'survey';const {done,n}=fitStats(p);
  let h=_is3(p);
  h=h.replace(/(Installer job sheet<\/button>)/,`$1<button class="btn" data-lx="handover" ${downloads?'':'disabled'}>Handover pack</button>`);
  h=h.replace(/(<div class="subtabs">)/,`$1<button class="${tab==='fitting'?'on':''}" data-fx="stab" data-v="fitting">Fitting <span>${done}/${n}</span></button>`);
  if(tab==='fitting'){const i=h.indexOf('<div class="subtabs">');const j=h.indexOf('</div>',i)+6;h=h.slice(0,j)+fitTab(p);}
  return h;};}
// progress on the summary and on the home card
{const _rs=renderSummary;renderSummary=function(p){let h=_rs(p);if(!['Won','Installed'].includes(p.stage)) return h;const {done,n}=fitStats(p);if(!n) return h;
  return h.replace('<div class="sum-act">',`<button class="fitprog" data-ui="step" data-k="install" data-fitgo="1"><span>Fitting</span><b>${done}/${n}</b><i><s style="width:${Math.round(done/n*100)}%"></s></i></button><div class="sum-act">`);};}
document.addEventListener('click',e=>{if(e.target.closest('[data-fitgo]')) S.surveyTab='fitting';},true);
{const _rhm=renderHome;renderHome=function(){let h=_rhm();
  for(const p of S.projects){if(p.stage!=='Won') continue;const {done,n}=fitStats(p);if(!n||!done) continue;
    h=h.replace(new RegExp(`(data-id="${p.id}"[\\s\\S]*?<span class="pc-next">)Next: [^<]*`),`$1Fitting ${done}/${n} devices`);}
  return h;};}
{const _ss=setStage;setStage=function(p,st,opt){if(p&&st==='Installed'&&p.stage!=='Installed'){p.installedAt=p.installedAt||_isoDay();}return _ss(p,st,opt);};}

// ---------- 3. Handover pack ----------
function hoDefaults(p){
  let res;try{res=calc(p)[pkgOf(p)];}catch(e){res=null;}const names=res?res.items.filter(i=>i.qty).map(i=>i.item).join(' | '):'';
  const has=re=>re.test(names);const sc=[];
  sc.push('Good morning – '+[has(/Curtain/)?'curtains open':'',has(/Downlight|Spotlight|Bulb/)?'lights come up to a soft warm white':'bedroom lights come on'].filter(Boolean).join(', ')+'.');
  sc.push('Leaving home – every light switches off'+(has(/Lock/)?', the door locks':'')+(has(/Camera/)?', cameras start recording':'')+'.');
  sc.push('Arriving home – entrance and living lights come on'+(has(/Lock/)?' when the door is unlocked':' when the main door opens')+'.');
  if(has(/Motion|Presence/)) sc.push('Motion lighting – toilets, passage and kitchen lights switch on when you walk in and off a few minutes after you leave.');
  sc.push('Good night – all lights off except a dim bedside light'+(has(/Curtain/)?', curtains close':'')+(has(/Lock/)?', the door locks':'')+'.');
  if(has(/Strip|TV Backlight|Govee/)) sc.push('Movie – main lights off, strip lights to a low warm glow.');
  return {date:p.installedAt||_isoDay(),wifi:'',wifiPass:'',aqara:p.email||'',apple:p.client||'',warranty:12,work:'',scenes:sc.join('\n'),notes:''};
}
function handoverDialog(p){
  const H=Object.assign(hoDefaults(p),p.handover||{});
  const f=(k,l,ph,t='text')=>`<label class="f">${l}<input type="${t}" id="ho-${k}" value="${esc(H[k]==null?'':H[k])}" placeholder="${esc(ph||'')}"></label>`;
  dialog(`<h3>Handover pack</h3><div class="sub">A PDF for ${esc(p.client||'the client')}: what's installed in each room, how to use it, the scenes we set up, and warranty and support. No prices.</div>
   <div class="fgrid" style="margin-top:10px">${f('date','Handover date','', 'date')}${f('wifi','Wi-Fi network the system is on','e.g. Rao_Home')}
   ${f('wifiPass','Wi-Fi password (optional – printed in the pack)','Leave blank to keep it out')}${f('aqara','Aqara Home account (email)','client@example.com')}
   ${f('apple','Apple Home owner','e.g. Mr Rao\'s Apple ID')}${f('warranty','Device warranty (months)','12','number')}${f('work','Workmanship warranty (months, optional)','','number')}</div>
   <label class="f" style="margin-top:8px">Scenes and automations set up (one per line)<textarea id="ho-scenes" rows="6">${esc(H.scenes)}</textarea></label>
   <label class="f" style="margin-top:8px">Anything else the client should know (optional)<textarea id="ho-notes" rows="2" placeholder="e.g. The curtain in the guest room is set to close at 7 pm.">${esc(H.notes||'')}</textarea></label>
   <div class="row" style="margin-top:12px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" data-lx="ho-go">Download handover pack</button></div>`);
}
async function makeHandover(p,H){
  if(!window.jspdf){toast('The PDF maker did not load. Reopen the app.');return;}if(!downloads){toast('Downloads are not available in this view.');return;}
  toast('Building the handover pack…');
  const b=S.settings.business;const t=pkgOf(p);const res=calc(p)[t];const inc=p.rooms.filter(x=>x.include);
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});
  doc.addFileToVFS('Carlito-Regular.ttf',ASSETS.Regular);doc.addFont('Carlito-Regular.ttf','Carlito','normal');doc.addFileToVFS('Carlito-Bold.ttf',ASSETS.Bold);doc.addFont('Carlito-Bold.ttf','Carlito','bold');
  const NAVY=[31,56,100],TEAL=[31,111,98],GREY=[102,102,102],LINE=[201,211,227],LIGHT=[238,243,250];const M=16,PW=210,CW=PW-2*M;let y=18;
  const font=(w,sz,col)=>{doc.setFont('Carlito',w);doc.setFontSize(sz);doc.setTextColor(...(col||[20,24,28]));};
  const room=(need)=>{if(y+need>278){doc.addPage();y=20;}};
  const head=(s)=>{room(16);font('bold',14,NAVY);doc.text(s,M,y);y+=2;doc.setDrawColor(...LINE);doc.setLineWidth(0.3);doc.line(M,y,PW-M,y);y+=6;};
  const para=(s,sz=10.5,col,w='normal')=>{font(w,sz,col);const ls=doc.splitTextToSize(s,CW);room(ls.length*sz*0.45+2);doc.text(ls,M,y);y+=ls.length*sz*0.45+2;};
  const bullet=(s)=>{font('normal',10.5);const ls=doc.splitTextToSize(s,CW-6);room(ls.length*4.8+1.5);doc.setFillColor(...TEAL);doc.circle(M+1.3,y-1.2,0.8,'F');doc.text(ls,M+5,y);y+=ls.length*4.8+1.5;};
  const T=o=>{doc.autoTable(Object.assign({startY:y,margin:{left:M,right:M,top:18,bottom:18},theme:'grid',styles:{font:'Carlito',fontSize:10,cellPadding:2,lineColor:LINE,lineWidth:0.15,textColor:[20,24,28],valign:'top'},headStyles:{fillColor:NAVY,textColor:255,fontStyle:'bold'}},o));y=doc.lastAutoTable.finalY+7;};
  // cover
  try{doc.addImage(ASSETS.logo,'PNG',M,14,40,10.6);}catch(e){}
  y=62;font('normal',12,GREY);doc.text('Smart home handover pack',M,y);y+=12;
  font('bold',28,NAVY);doc.text(doc.splitTextToSize(p.client||'Your home',CW),M,y);y+=12;
  font('normal',13,GREY);if(p.site){doc.text(p.site,M,y);y+=8;}
  y+=6;doc.setFillColor(...LIGHT);doc.roundedRect(M,y,CW,34,3,3,'F');
  const kv=[['Handed over',_fmtDay(H.date)],['Package',TIER_META[t].name],['Devices',String(res.devices)],['Rooms',String(inc.length)]];
  kv.forEach(([k,v],i)=>{const x=M+8+i*(CW-16)/4;font('normal',9.5,GREY);doc.text(k,x,y+13);font('bold',v.length>12?11.5:14,NAVY);doc.text(doc.splitTextToSize(v,(CW-16)/4-4),x,y+22);});y+=46;
  para('This pack is yours to keep. It lists every smart device in your home, where it is and what it does, the scenes and automations we set up, how to use them day to day, and how to reach us if anything needs attention.',11,[60,66,72]);
  // system at a glance
  doc.addPage();y=20;head('Your system at a glance');
  const hubs=roomItems({name:'Hubs'},res,p).map(i=>`${cleanName(i.item)}${i.qty>1?' × '+i.qty:''}`).join(', ');
  const rows=[['Apps','Apple Home (iPhone, iPad, Mac, Apple Watch) and Aqara Home'],['Hubs',hubs||(res.hubNotes||[]).join('; ')||'–'],['Wi-Fi network',H.wifi||'–']];
  if(H.wifiPass) rows.push(['Wi-Fi password',H.wifiPass]);
  rows.push(['Aqara Home account',H.aqara||'–'],['Apple Home owner',H.apple||'–']);
  T({body:rows,columnStyles:{0:{cellWidth:48,fontStyle:'bold',textColor:NAVY}}});
  head('Everyday use');
  ['Your wall switches still work as normal switches. Press them as you always have – the app, Siri and automations simply add more ways to control the same lights.',
   'Use the Home app on your iPhone, or ask Siri: "Hey Siri, turn off the living room lights", "Hey Siri, good night".',
   'To share control with family, open the Home app, go to Home Settings > Invite People. Each person needs their own Apple ID.',
   'After a power cut, devices reconnect by themselves within a minute or two once power and Wi-Fi are back. Automations resume automatically.',
   'Keep the hubs plugged in and switched on at all times – they run the automations.',
   'If you change your Wi-Fi name or password, or replace the router, message us first so we can move the system across without anything dropping off.',
   'Please don\'t reset or re-pair devices yourself – message us and we\'ll help.'].forEach(bullet);
  y+=2;head('Scenes and automations we set up');
  String(H.scenes||'').split('\n').map(s=>s.trim()).filter(Boolean).forEach(bullet);
  if((res.hubNotes||[]).length||H.notes){y+=2;head('Good to know');(res.hubNotes||[]).forEach(bullet);if(H.notes) String(H.notes).split('\n').filter(Boolean).forEach(bullet);}
  // room by room
  doc.addPage();y=20;head('Room by room');
  for(const r of inc.concat(['Hubs','Whole house'].map(n=>({name:n,pseudo:true})))){const its=roomItems(r,res,p);if(!its.length) continue;
    let place={notes:{}};if(!r.pseudo){try{place=placeDevices(r,layoutOf(r,p),its);}catch(e){}}
    room(28);font('bold',12,TEAL);doc.text(r.name,M,y);y+=3;
    T({head:[['Device','Qty','What it does','Where']],body:its.map(i=>{const inf=itemInfo(i.item)||{};return [(inf.label?inf.label+'\n':'')+cleanName(i.item),String(i.qty),String(inf.desc||'').replace(/;?\s*price[^.]*\./i,'.').replace(/\.\./,'.'),(place.notes||{})[i.item]||''];}),
      columnStyles:{0:{cellWidth:52},1:{cellWidth:11,halign:'right'},2:{cellWidth:66},3:{cellWidth:'auto',textColor:GREY}}});}
  // warranty and support
  doc.addPage();y=20;head('Warranty');
  const plus=(d,m)=>{const x=new Date(d+'T00:00:00');x.setMonth(x.getMonth()+(+m||0));return x.toISOString().slice(0,10);};
  const wr=[['Handover date',_fmtDay(H.date)]];
  if(+H.warranty) wr.push(['Devices',`${H.warranty} months – until ${_fmtDay(plus(H.date,H.warranty))}. Manufacturer's warranty, handled through us.`]);
  if(+H.work) wr.push(['Our workmanship',`${H.work} months – until ${_fmtDay(plus(H.date,H.work))}.`]);
  T({body:wr,columnStyles:{0:{cellWidth:48,fontStyle:'bold',textColor:NAVY}}});
  para('Warranty covers manufacturing defects. It does not cover physical or water damage, power surges, or devices that have been opened, reset or moved by someone else. Keep this pack – it is your record of what was installed and when.',10,GREY);
  y+=4;head('Support');
  para('For anything at all – a device not responding, a new scene, adding a family member, or moving to a new router – write to us and we will get back to you.',10.5);
  font('normal',10.5);room(16);doc.text('Email',M,y);font('bold',10.5,NAVY);doc.textWithLink(b.email||'',M+30,y,{url:'mailto:'+(b.email||'')});y+=7;
  const waNum=String(b.whatsapp||'917908857039').replace(/\D/g,'');const wa=`https://wa.me/${waNum.length===10?'91'+waNum:waNum}?text=${encodeURIComponent('Hi, I need help with my smart home ('+(p.client||'')+')')}`;
  font('normal',10.5);doc.text('WhatsApp',M,y);font('bold',10.5,TEAL);doc.textWithLink('Message us on WhatsApp',M+30,y,{url:wa});y+=12;
  head('Sign-off');para('The system above was installed, tested and demonstrated, and this pack was handed over.',10.5);y+=12;room(20);
  doc.setDrawColor(...GREY);doc.line(M,y,M+70,y);doc.line(PW-M-70,y,PW-M,y);y+=5;font('normal',9.5,GREY);doc.text(`For ${b.name}`,M,y);doc.text(`${p.client||'Client'}`,PW-M-70,y);
  const n=doc.internal.getNumberOfPages();for(let i=2;i<=n;i++){doc.setPage(i);font('normal',8,GREY);doc.text(`${b.name} · Handover pack · ${p.client||''}`,M,290);doc.text(`Page ${i} of ${n}`,PW-M,290,{align:'right'});}
  try{await downloads.save({filename:`Handover pack – ${safeName(p.client)}.pdf`,data:doc.output('blob')});toast('Handover pack saved.');}
  catch(e){toast(e&&e.code==='declined'?'Download cancelled.':'Could not save the handover pack.');}
}
document.addEventListener('click',async e=>{const a=e.target.closest('[data-lx]');if(!a) return;const p=P();if(!p) return;e.preventDefault();
  switch(a.dataset.lx){
   case 'fit':{p.fit=p.fit||{};const k=a.dataset.k;const s=p.fit[k]=p.fit[k]||{};s.done=!s.done;s.at=s.done?Date.now():null;S.lastAction=s.done?'fitted':'un-fitted';saveProject(p);render();break;}
   case 'handover': handoverDialog(p);break;
   case 'ho-go':{const g=k=>{const el=$('#ho-'+k);return el?el.value.trim():'';};
     const H={date:g('date')||_isoDay(),wifi:g('wifi'),wifiPass:g('wifiPass'),aqara:g('aqara'),apple:g('apple'),warranty:+g('warranty')||0,work:+g('work')||0,scenes:g('scenes'),notes:g('notes')};
     p.handover=H;S.lastAction='handover details';saveProject(p);closeDialog();await makeHandover(p,H);break;}
  }});

boot();
