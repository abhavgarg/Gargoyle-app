// ===== Client page (shareable HTML) and installer job sheet =====
function safeName(s){return String(s||'Client').replace(/[^\w\s-]/g,'').trim()||'Client';}
async function makeClientPage(p){
  if(!downloads){toast('Downloads are not available in this view.');return;}
  const st=S.settings,b=st.business,G=st.pricing.gst;const r=calc(p);const tiers=tiersOn(p);const inc=p.rooms.filter(x=>x.include);
  const valid=new Date(Date.now()+st.pricing.validityDays*864e5).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
  const pk=tiers.map(t=>{const res=r[t];
    const rooms=inc.concat(['Hubs','Whole house'].map(n=>({name:n,pseudo:true}))).map(room=>{const its=roomItems(room,res,p);if(!its.length) return null;const rp=roomPrice(its,res);
      return {name:room.name,total:rp?rp.total:0,items:its.map(i=>({n:(itemInfo(i.item)||{}).label||cleanName(i.item),q:i.qty}))};}).filter(Boolean);
    return {k:t,name:TIER_META[t].name,sub:TIER_META[t].sub,text:(typeof TIER_TEXT!=='undefined'&&TIER_TEXT[t])||TIER_META[t].sub,total:res.total,taxable:res.taxable,gst:res.gst,rooms,
      pay:paySched().map(([pc,l])=>({l:pc+'% '+l,a:res.total*pc/100})),notes:(res.hubNotes||[]),box:(res.boxes||[]).length>0,vrf:!!res.hasVrf};});
  const waNum=String(b.whatsapp||'917908857039').replace(/\D/g,'');const wa=`https://wa.me/${waNum.length===10?'91'+waNum:waNum}?text=${encodeURIComponent('Hi, about my smart home proposal ('+p.client+')')}`;
  const data=JSON.stringify({pk,def:tiers.includes(pkgOf(p))?pkgOf(p):tiers[Math.min(2,tiers.length-1)]}).replace(/</g,'\\u003c');
  const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Smart Home Proposal – ${esc(p.client)}</title><meta name="description" content="Smart home proposal with package prices and what each room gets"><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=IBM+Plex+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>
:root{--ink:#151413;--mut:#5c564e;--line:#e3d9ca;--acc:#151413;--acc-ink:#f6f1e8;--navy:#151413;--brass:#80602e;--bg:#f3eee5;--surface:#fffcf7;
--display:"Fraunces",Georgia,"Times New Roman",serif;--body:"IBM Plex Sans","Helvetica Neue",Arial,sans-serif}
*{box-sizing:border-box}html,body{overflow-x:clip}body{margin:0;font:16px/1.5 var(--body);color:var(--ink);background:var(--bg)}
:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.wrap{max-width:760px;margin:0 auto;padding:20px 16px 64px}header{display:flex;align-items:center;gap:12px;margin-bottom:20px;padding-bottom:12px;border-bottom:1px solid var(--ink)}header img{height:28px}
header .b{margin-left:auto;text-align:right;font-size:13px;color:var(--mut)}h1{font:600 32px/1.15 var(--display);letter-spacing:-.01em;margin:8px 0 4px;color:var(--ink);overflow-wrap:break-word}.mut{color:var(--mut)}
.tabs{display:flex;gap:8px;overflow-x:auto;margin:20px 0 12px;padding-bottom:4px}.tabs button{flex:0 0 auto;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:8px;padding:8px 16px;font:inherit;font-size:15px;cursor:pointer;min-height:44px}
.tabs button.on{background:var(--acc);color:var(--acc-ink);border-color:var(--acc)}
.card{background:var(--surface);border:1px solid var(--line);border-top:2px solid var(--ink);border-radius:4px;padding:20px;margin-bottom:12px}
.price{font:600 36px/1.1 var(--display);color:var(--ink);font-variant-numeric:tabular-nums}.row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}.row:last-child{border:0}
details{border-top:1px solid var(--line);padding:12px 0}details:first-of-type{border-top:0}summary{display:flex;justify-content:space-between;cursor:pointer;font-weight:600;list-style:none}summary::-webkit-details-marker{display:none}
summary span:last-child{color:var(--brass);white-space:nowrap;font-variant-numeric:tabular-nums}ul{margin:8px 0 0;padding-left:20px;color:var(--mut)}
.cta{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.cta a{flex:1;text-align:center;text-decoration:none;padding:12px;border-radius:8px;font-weight:600;background:var(--acc);color:var(--acc-ink);min-width:140px;transition:opacity .15s}.cta a.alt{background:var(--surface);color:var(--ink);border:1px solid var(--ink)}
.cta a:hover{opacity:.88}
small{font-size:13px}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body><div class="wrap">
<header><img src="${ASSETS.logo}" alt="${esc(b.name)}"><div class="b">${esc(b.name)}</div></header>
<div class="mut">Smart home proposal for</div><h1>${esc(p.client)}</h1><div class="mut">${esc(p.site||'')}</div>
<div class="tabs" id="tabs"></div><div id="pkg"></div>
<div class="card"><b>What happens next</b><p class="mut" style="margin:6px 0 10px">Choose a package – or ask us to mix features – and we will visit for a site survey and send the final quote. Prices are valid until ${valid}.</p>
<div class="cta"><a href="${wa}">Message us on WhatsApp</a></div></div>
<p class="mut"><small>${esc(b.name)} · GSTIN ${esc(b.gstin||'')} · ${esc(b.email||'')}<br>Prices in Indian Rupees including GST at ${G*100}%. Quantities are ${inc.every(x=>x.survey&&x.survey.done)?'from our site survey':'estimated from the floor plan and confirmed at the site survey'}.</small></p>
</div><script>
const D=${data};const HUBREQ=${JSON.stringify(HUB_REQ)},BOXTXT=${JSON.stringify(BOX_TXT)},VRFTXT=${JSON.stringify((p.vrf&&p.vrf.brand?'For your '+p.vrf.brand+' VRF system: ':'')+VRF_TXT)};const f=n=>'₹'+Math.round(n).toLocaleString('en-IN');const h=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function show(k){const p=D.pk.find(x=>x.k===k)||D.pk[0];
 document.getElementById('tabs').innerHTML=D.pk.map(x=>'<button class="'+(x.k===p.k?'on':'')+'" onclick="show(\\''+x.k+'\\')">'+h(x.name)+'<br><small>'+f(x.total)+'</small></button>').join('');
 document.getElementById('pkg').innerHTML='<div class="card"><div class="mut">'+h(p.name)+' package</div><div class="price">'+f(p.total)+'</div><div class="mut"><small>incl. GST ('+f(p.taxable)+' + GST '+f(p.gst)+')</small></div><p>'+h(p.text)+'</p></div>'
  +'<div class="card"><b>Room by room</b><div style="margin-top:8px">'+p.rooms.map(r=>'<details><summary><span>'+h(r.name)+'</span><span>'+f(r.total)+'</span></summary><ul>'+r.items.map(i=>'<li>'+i.q+' × '+h(i.n)+'</li>').join('')+'</ul></details>').join('')+'</div><p class="mut"><small>Room prices include a share of installation and GST. Hubs are listed separately as they serve the whole home.</small></p></div>'
  +'<div class="card"><b>Good to know</b><p class="mut" style="margin:6px 0 0">'+h(HUBREQ)+(p.notes.length?' '+h(p.notes.join('. '))+'.':'')+'</p>'+(p.box?'<p class="mut" style="margin:6px 0 0">'+h(BOXTXT)+'</p>':'')+(p.vrf?'<p class="mut" style="margin:6px 0 0">'+h(VRFTXT)+'</p>':'')+'</div>'
  +'<div class="card"><b>Payment schedule</b><div style="margin-top:6px">'+p.pay.map(x=>'<div class="row"><span>'+h(x.l)+'</span><span>'+f(x.a)+'</span></div>').join('')+'</div></div>';}
show(D.def);
<\/script></body></html>`;
  try{await downloads.save({filename:`Gargoyle Proposal – ${safeName(p.client)}.html`,data:new Blob([html],{type:'text/html'})});toast('Client page saved – send the file on WhatsApp or email. It opens in any browser.');}
  catch(e){toast(e&&e.code==='declined'?'Download cancelled.':'Could not save the client page.');}
}
function itemInfo(name){const f=INFO.find(([k])=>name.includes(k));return f?{label:f[1],desc:f[2]}:null;}
function jobSheetDialog(p){
  const tiers=tiersOn(p);const def=pkgOf(p);
  dialog(`<h3>Installer job sheet</h3><div class="sub">Room drawings and device lists with no prices – for your installation team.</div>
   <label class="f" style="margin-top:8px">Package<select id="js-tier">${tiers.map(k=>`<option value="${k}" ${k===def?'selected':''}>${esc(TIER_META[k].name)}</option>`).join('')}</select></label>
   <div class="row" style="margin-top:12px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" data-wf="js-go">Download job sheet</button></div>`);
}
async function makeJobSheet(p,t){
  if(!window.jspdf){toast('The PDF maker did not load. Reopen the app.');return;}if(!downloads){toast('Downloads are not available in this view.');return;}
  toast('Building the job sheet…');
  const b=S.settings.business;const res=calc(p)[t];const inc=p.rooms.filter(x=>x.include);
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});
  doc.addFileToVFS('Carlito-Regular.ttf',ASSETS.Regular);doc.addFont('Carlito-Regular.ttf','Carlito','normal');doc.addFileToVFS('Carlito-Bold.ttf',ASSETS.Bold);doc.addFont('Carlito-Bold.ttf','Carlito','bold');
  const NAVY=[31,56,100],GREY=[102,102,102],LINE=[201,211,227];const M=14,PW=210,CW=PW-2*M;let y=18;
  const font=(w,sz,col)=>{doc.setFont('Carlito',w);doc.setFontSize(sz);doc.setTextColor(...(col||[20,24,28]));};
  const T=o=>{doc.autoTable(Object.assign({startY:y,margin:{left:M,right:M,top:16,bottom:16},theme:'grid',styles:{font:'Carlito',fontSize:9.5,cellPadding:1.8,lineColor:LINE,lineWidth:0.15,textColor:[20,24,28]},headStyles:{fillColor:NAVY,textColor:255,fontStyle:'bold'}},o));y=doc.lastAutoTable.finalY+6;};
  try{doc.addImage(ASSETS.logo,'PNG',M,12,34,9);}catch(e){}
  font('bold',18,NAVY);doc.text('Installation job sheet',PW-M,18,{align:'right'});y=30;
  font('bold',13);doc.text(`${p.client}${p.site?' – '+p.site:''}`,M,y);y+=6;
  font('normal',10,GREY);doc.text(`${TIER_META[t].name} package · ${inc.length} spaces · ${res.devices} devices · printed ${new Date().toLocaleDateString('en-IN')}${p.phone?' · Client '+p.phone:''}`,M,y);y+=8;
  // pick list
  const order=AREA_ORDER;const its=res.items.filter(i=>i.qty).sort((a,b2)=>order.indexOf(a.area)-order.indexOf(b2.area));
  font('bold',12,NAVY);doc.text('Pick list',M,y);y+=3;
  T({head:[['Device','Model','Qty','Packed','Fitted']],body:its.map(i=>[(itemInfo(i.item)||{}).label||'',cleanName(i.item),String(i.qty),'','']),
    columnStyles:{0:{cellWidth:44},2:{halign:'right',cellWidth:12},3:{halign:'center',cellWidth:16},4:{halign:'center',cellWidth:16}}});
  if(res.hasVrf){const V=p.vrf||{};font('bold',12,NAVY);doc.text('VRF / central AC',M,y);y+=3;T({body:[['Brand',V.brand||'NOT CONFIRMED'],['Outdoor unit',[V.model,V.outdoor].filter(Boolean).join(' – ')||'–'],['Indoor units',V.indoor||'–'],['Controller box',(V.controllerLoc||'location to confirm')+(V.boxReady?' (ready)':' (client to provide)')],['Cable to master outdoor unit',V.cable?V.cable+' m':'route to confirm']],columnStyles:{0:{cellWidth:55,fontStyle:'bold'}}});}
  // site notes summary
  const notes=inc.filter(r=>r.survey&&(r.survey.neutral==='No'||r.survey.notes||r.retro));
  if(notes.length){font('bold',12,NAVY);doc.text('Watch out for',M,y);y+=3;T({head:[['Space','Notes']],body:notes.map(r=>[r.name,[r.retro?'Retrofit – relays behind existing switches':'',r.survey&&r.survey.neutral==='No'?'No neutral at switchboard':'',r.survey&&r.survey.notes||''].filter(Boolean).join('; ')])});}
  // room pages
  for(const room of inc){const items=roomItems(room,res,p);if(!items.length) continue;const L=layoutOf(room,p);const place=placeDevices(room,L,items);
    doc.addPage();y=18;font('bold',15,NAVY);doc.text(room.name,M,y);font('normal',9.5,GREY);doc.text(`${room.type}${room.dims?' · '+room.dims:''}${room.retro?' · RETROFIT':''}`,PW-M,y,{align:'right'});y+=5;
    try{const png=await svgToPng(zoneSVG(room,L,items,place),2);let w=Math.min(CW,png.w*0.42),h=png.h/png.w*w;if(h>130){h=130;w=png.w/png.h*h;}doc.addImage(png.data,'PNG',M+(CW-w)/2,y,w,h);y+=h+4;}catch(e){}
    T({head:[['Mark','Device','Qty','Where','Done']],body:legendRows(items,place).map(l=>[l.code,l.name,String(l.qty),l.where,'']),columnStyles:{0:{cellWidth:14,fontStyle:'bold'},1:{cellWidth:62},2:{cellWidth:10,halign:'right'},4:{cellWidth:13,halign:'center'}}});
    const sv=room.survey||{};const extra=[sv.neutral?`Neutral: ${sv.neutral}`:'',sv.depth?`Box depth ${sv.depth} mm`:'',sv.wifi?`Wi-Fi: ${sv.wifi}`:'',sv.notes||''].filter(Boolean).join(' · ');
    if(extra){font('normal',9.5,GREY);doc.text(doc.splitTextToSize('Survey: '+extra,CW),M,y);y+=8;}
    font('normal',9.5,GREY);doc.text('Installed by ______________________   Checked by ______________________',M,Math.min(y+6,280));}
  const n=doc.internal.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);font('normal',7.5,GREY);doc.text(`${b.name} · Job sheet · ${p.client} · ${TIER_META[t].name}`,M,291);doc.text(`Page ${i} of ${n}`,PW-M,291,{align:'right'});}
  try{await downloads.save({filename:`Job sheet – ${safeName(p.client)} – ${TIER_META[t].name}.pdf`,data:doc.output('blob')});toast('Job sheet saved.');}
  catch(e){toast(e&&e.code==='declined'?'Download cancelled.':'Could not save the job sheet.');}
}

