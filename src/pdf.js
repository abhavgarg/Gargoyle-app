// ===== Proposal PDF =====
async function planImageData(p){
  const out=[];
  for(const plan of p.plans||[]){
    const src=planSrc(plan);if(!src) continue;
    const rooms=p.rooms.filter(r=>r.floor===plan.floor&&r.box);
    try{
      const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');
      x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0);
      const W=c.width,H=c.height;
      for(const r of rooms){const [a,b,cc,d]=r.box;const col=['','#2c5bd8','#12917f','#c2850c','#8c949b'][prioOf(r.type)];
        x.lineWidth=Math.max(2,W/400);x.strokeStyle=r.include?'#1f6f62':'#9aa3aa';x.setLineDash(r.include?[]:[8,6]);
        if(r.include){x.fillStyle='rgba(31,111,98,0.16)';x.fillRect(a*W,b*H,(cc-a)*W,(d-b)*H);}
        x.strokeRect(a*W,b*H,(cc-a)*W,(d-b)*H);}
      out.push({label:plan.label||('Floor '+plan.floor),data:c.toDataURL('image/jpeg',0.85),w:W,h:H});
    }catch(e){}
  }
  return out;
}
function gstLabel(t,gst){return t.intra?[[`CGST @ ${gst*50}%`,t.gst/2],[`SGST @ ${gst*50}%`,t.gst/2]]:[[`IGST @ ${gst*100}%`,t.gst]];}
const TIER_TEXT={
 Low:'Smart wall switches on every circuit – with an entry switch and a switch at each bedside in every bedroom – so your existing lights, wall washers and strip lights become smart – controlled from your phone, by Siri, on schedules, or automatically by motion sensors in the living and dining areas, kitchen, foyer, passage and toilets. A door sensor at the main door.',
 Plus:'Everything in Essential, plus a video doorbell and smart door lock at the main door, and motorised curtains in the master bedroom.',
 Select:'Tunable-white smart downlights in the living and dining areas, motorised curtains in every bedroom, motion and light sensors throughout, a video doorbell, a smart door lock and an indoor camera.',
 Mid:'Tunable-white smart downlights with smart switches in every room, motion and light sensors, motorised curtains, a video doorbell, a smart door lock and an indoor camera.',
 High:'Everything in Comfort, upgraded: presence sensors that keep lights on while you sit still, premium C3 curtain motors on made-to-size tracks, a doorbell with built-in hub, a premium smart lock with Apple Home Key, an indoor camera hub, and Apple HomeView – a 7-inch screen to control the whole home.'};
// v3: the 3D pictures, when the project has them: {tier, draft, rec, homes, rooms, shared, listed, done}. Without it the PDF is as before
async function makePDF(p,withBreakdown,layoutTier,v3){
  if(!window.jspdf){toast('The PDF maker did not load. Check your connection and reopen the app.');return;}
  toast('Building the proposal…');
  const v=saveRevision(p,v3&&v3.draft?'Draft proposal PDF':'Proposal PDF');
  const st=S.settings,b=st.business,pr=st.pricing,G=pr.gst;
  const r=calc(p);const tiers=tiersOn(p);
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});
  doc.addFileToVFS('Carlito-Regular.ttf',ASSETS.Regular);doc.addFont('Carlito-Regular.ttf','Carlito','normal');
  doc.addFileToVFS('Carlito-Bold.ttf',ASSETS.Bold);doc.addFont('Carlito-Bold.ttf','Carlito','bold');
  const NAVY=[31,56,100],TEAL=[31,111,98],GREY=[102,102,102],LIGHT=[238,243,250],LINE=[201,211,227];
  const M=16,PW=210,CW=PW-2*M;let y;
  const font=(w,sz,col)=>{doc.setFont('Carlito',w);doc.setFontSize(sz);doc.setTextColor(...(col||[20,24,28]));};
  const para=(t,sz=10,col,w='normal',gap=1.5)=>{font(w,sz,col);const lines=doc.splitTextToSize(t,CW);if(y+lines.length*sz*0.42>280){doc.addPage();y=22;}doc.text(lines,M,y);y+=lines.length*sz*0.42+gap;};
  const h2=t=>{if(y>255){doc.addPage();y=22;}font('bold',15,NAVY);doc.text(t,M,y);y+=7;};
  const h3=t=>{if(y>268){doc.addPage();y=22;}font('bold',11.5,TEAL);doc.text(t,M,y);y+=5.5;};
  const T=(opts)=>{doc.autoTable(Object.assign({startY:y,margin:{left:M,right:M,top:20,bottom:18},theme:'plain',
    styles:{font:'Carlito',fontSize:8.6,cellPadding:{top:1.4,bottom:1.4,left:1.8,right:1.8},textColor:[20,24,28],lineColor:LINE,lineWidth:{bottom:0.15}},
    headStyles:{fillColor:NAVY,textColor:255,fontStyle:'bold',lineWidth:0}},opts));y=doc.lastAutoTable.finalY+5;};
  const ref=`GH-${p.id.slice(-6).toUpperCase()}-v${v}`;
  const today=new Date();const valid=new Date(today.getTime()+pr.validityDays*864e5);
  const dstr=d=>d.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
  const inc=p.rooms.filter(x=>x.include);const surveyed=inc.length&&inc.every(x=>x.survey&&x.survey.done);
  // ---- page 1
  try{doc.addImage(ASSETS.logo,'PNG',M,13,40,10.5);}catch(e){}
  font('bold',10);doc.text(b.name,PW-M,14,{align:'right'});font('normal',8.5,GREY);
  const bl=[...(b.address||[]),`GSTIN ${b.gstin}`,b.email].filter(Boolean);bl.forEach((t,i)=>doc.text(t,PW-M,18.5+i*3.7,{align:'right'}));
  y=Math.max(32,18.5+bl.length*3.7+2);doc.setDrawColor(...LINE);doc.setLineWidth(0.3);doc.line(M,y,PW-M,y);y+=11;
  font('bold',24,NAVY);doc.text('Smart Home Proposal',M,y);y+=7;
  const stamp=(x,yy)=>{if(!v3||!v3.draft) return;font('bold',9,[255,255,255]);const w=doc.getTextWidth('Draft layout')+6;doc.setFillColor(178,59,46);doc.roundedRect(x+3,yy+3,w,6.4,1.4,1.4,'F');doc.text('Draft layout',x+6,yy+7.4);};
  const pic=(s,x,yy,w)=>{const h=w*s.h/s.w;doc.addImage(s.data,'JPEG',x,yy,w,h,undefined,'FAST');for(const [c,col,a,b2] of s.marks||[]){const cx=x+a*w,cy=yy+b2*h;doc.setDrawColor(255,255,255);doc.setLineWidth(0.3);doc.setFillColor(col);if(c==='L'){doc.setFillColor('#ffe9b8');doc.setDrawColor(196,138,0);doc.circle(cx,cy,w>120?1:0.7,'FD');continue;}const f=w>120?7:5;font('bold',f,[255,255,255]);const tw=doc.getTextWidth(c)+(w>120?3:2),th=w>120?4:3;doc.roundedRect(cx-tw/2,cy-th/2,tw,th,th/2,th/2,'FD');doc.text(c,cx,cy+f*0.125,{align:'center'});}stamp(x,yy);return h;};
  font('normal',11,GREY);doc.text(`${p.client}${p.site?' · '+p.site:''}`,M,y);y+=5.5;
  const from=Math.min(...tiers.map(t=>r[t].total));
  font('bold',12,TEAL);doc.text(`Packages from ${inr(from)} incl. GST`,M,y);y+=6;
  font('normal',9,GREY);doc.text(`Ref ${ref}  ·  ${dstr(today)}  ·  Valid until ${dstr(valid)}  ·  ${surveyed?'Based on site survey':'Estimated from floor plan'}`,M,y);y+=v3?5:9;
  if(v3&&v3.homes[0]){y+=pic(v3.homes[0],M,y,CW)+4;para(`${v3.homes[0].label?v3.homes[0].label+'. ':''}Shown with the ${TIER_META[v3.tier].name} package. ${V3_NOTE}`,8.5,GREY,'normal',3);}
  para(`Thank you for considering ${b.name} for your home. We have designed ${['','one','two','three','four','five','six'][tiers.length]||tiers.length} packages for you – from smart lighting throughout to a fully automated home. Every package runs on Aqara and works with Apple Home, so you can control everything from your iPhone, iPad, Apple Watch or with Siri.`,10.5);
  y+=2;h3('Spaces covered');
  const cnt={};for(const x of inc) cnt[x.type]=(cnt[x.type]||0)+1;
  const excl=p.rooms.filter(x=>!x.include).map(x=>x.name);
  para(Object.entries(cnt).map(([k,n])=>n>1?`${k} (${n})`:k).join(' · ')+` — ${inc.length} spaces${p.floors>1?' over '+p.floors+' floors':''}.${excl.length?' Not included, can be added on request: '+excl.join(', ')+'.':''}`,10);
  if(v3){doc.addPage();y=22;}else y+=2;h2('Package prices');
  const head=[['',...tiers.map(t=>`${TIER_META[t].name}\n${TIER_META[t].sub}`)]];
  const rowsP=[['Devices & hardware',...tiers.map(t=>inr(r[t].hw))],[`Installation & integration`,...tiers.map(t=>inr(r[t].install))]];
  if(tiers.some(t=>r[t].disc)) rowsP.push(['Discount',...tiers.map(t=>r[t].disc?'−'+inr(r[t].disc):'–')]);
  rowsP.push(['Total before GST',...tiers.map(t=>inr(r[t].taxable))]);
  for(let i=0;i<gstLabel(r.Mid,G).length;i++) rowsP.push([gstLabel(r.Mid,G)[i][0],...tiers.map(t=>inr(gstLabel(r[t],G)[i][1]))]);
  rowsP.push(['Total incl. GST',...tiers.map(t=>inr(r[t].total))]);
  T({head,body:rowsP,styles:{font:'Carlito',fontSize:tiers.length>4?8.8:10,cellPadding:2.2,lineColor:LINE,lineWidth:{bottom:0.15},textColor:[20,24,28]},
    columnStyles:Object.assign({0:{cellWidth:tiers.length>4?34:46}},Object.fromEntries(tiers.map((_,i)=>[i+1,{halign:'right'}]))),headStyles:{fillColor:NAVY,textColor:255,fontStyle:'bold',halign:'right',fontSize:tiers.length>4?8:9.5},
    didParseCell:d=>{if(d.section==='head'&&d.column.index===0) d.cell.styles.halign='left';const lab=d.row.raw&&d.row.raw[0];if(d.section==='body'&&(lab==='Total incl. GST'||lab==='Total before GST')){d.cell.styles.fontStyle='bold';d.cell.styles.fillColor=LIGHT;}if(d.section==='body'&&lab==='Total incl. GST'){d.cell.styles.fontSize=11.5;d.cell.styles.textColor=NAVY;}}});
  para(`Installation & integration covers fixing and wiring of all devices, hub setup, pairing with Apple Home and the Aqara app, scenes and automations, and a handover walkthrough. There is no installation charge on Apple and Sonos products.`,8.5,GREY);
  y+=2;h3('What each package gives you');
  for(const t of tiers){
    let txt=TIER_TEXT[t];
    if(t==='Custom') txt='Built to your choice: '+AREAS.filter(([a])=>a!=='hubs'&&r.Custom.items.some(i=>i.area===a)||p.custom[a]==='None').filter(([a])=>a!=='hubs').map(([a,l])=>`${l} from ${p.custom[a]==='None'?'(not included)':TIER_META[p.custom[a]||'Mid'].name}`).join('; ')+'.';
    font('bold',10);const lab=TIER_META[t].name+' – ';const lw=doc.getTextWidth(lab);
    const lines=doc.splitTextToSize(lab+txt,CW);if(y+lines.length*4.3>280){doc.addPage();y=22;}
    font('normal',10);doc.text(lines,M,y);font('bold',10);doc.text(lab,M,y);y+=lines.length*4.3+2;
  }
  // ---- sections in the order each kind of proposal wants them
  const sec={};
  sec.plan=async()=>{
  const imgs=await planImageData(p);
  for(const im of imgs){doc.addPage();y=22;h2(`Floor plan – ${im.label}`);para('Shaded outlines are the spaces included in this proposal; dashed outlines are not included.',9,GREY);
    const maxW=CW,maxH=230;let w=maxW,h=im.h/im.w*w;if(h>maxH){h=maxH;w=im.w/im.h*h;}doc.addImage(im.data,'JPEG',M+(CW-w)/2,y,w,h);y+=h+4;}
  };
  sec.compare=async()=>{
  doc.addPage();y=22;h2('Package comparison');para('What each package installs, by area.',9,GREY);
  const areaText=(t,a)=>{const its=r[t].items.filter(i=>i.area===a);return its.length?its.map(i=>`${i.qty}${/TRACK/.test(i.item)?' ft':' ×'} ${shortName(i.item).replace(' (per ft)','')}`).join('\n'):'—';};
  const areas=AREA_ORDER.filter(a=>tiers.some(t=>r[t].items.some(i=>i.area===a)));
  T({head:[['',...tiers.map(t=>TIER_META[t].name)]],body:[...areas.map(a=>[AREA_NAME[a]||a,...tiers.map(t=>areaText(t,a))]),['Total incl. GST',...tiers.map(t=>inr(r[t].total))]],
    styles:{font:'Carlito',fontSize:tiers.length>4?7.6:8.8,cellPadding:tiers.length>4?1.4:2,lineColor:LINE,lineWidth:{bottom:0.15},valign:'top'},columnStyles:{0:{fontStyle:'bold',cellWidth:tiers.length>4?27:36}},
    didParseCell:d=>{if(d.section==='body'&&d.row.index===areas.length){d.cell.styles.fontStyle='bold';d.cell.styles.fillColor=LIGHT;}}});
  };
  sec.table=async()=>{
  doc.addPage();y=22;h2('Room-by-room plan');para('What is installed in each space under each package.',9,GREY);
  const per=Object.fromEntries(tiers.map(t=>[t,byRoom(r[t])]));
  const roomNames=inc.map(x=>x.name).concat(['Hubs','Whole house','Central (living area)','Living area']).filter(n=>tiers.some(t=>per[t][n]));
  const line=(t,n)=>(per[t][n]||[]).map(i=>`${i.qty}${/TRACK/.test(i.item)?' ft':' ×'} ${(s=>/^([A-Z]{2}|Apple|Aqara)/.test(s)?s:s[0].toLowerCase()+s.slice(1))(shortName(i.item).replace(' (per ft)',''))}`).join(', ')||'—';
  T({head:[['Space',...tiers.map(t=>TIER_META[t].name)]],body:roomNames.map(n=>[n==='Central (living area)'?'Hubs (central)':n==='Living area'?'Apple hub (living area)':n,...tiers.map(t=>line(t,n))]),
    styles:{font:'Carlito',fontSize:tiers.length>4?6.9:8,cellPadding:tiers.length>4?1.1:1.6,lineColor:LINE,lineWidth:{bottom:0.15},valign:'top'},columnStyles:{0:{fontStyle:'bold',cellWidth:tiers.length>4?22:30}}});
  };
  sec.layouts=async()=>{
  if(layoutTier&&r[layoutTier]){
    for(const room of inc){
      const L=layoutOf(room,p);const items=roomItems(room,r[layoutTier],p);if(!items.length) continue;
      const place=placeDevices(room,L,items);let png;
      try{png=await svgToPng(zoneSVG(room,L,items,place),2);}catch(e){continue;}
      doc.addPage();y=22;h2(`${room.name} – room layout`);
      para(`${TIER_META[layoutTier].name} package. Recommended positions${L.src==='claude'?', read from the floor plan':', estimated from the floor plan'}; we confirm them at the site survey.`,9,GREY);
      const maxW=CW,maxH=135;let w=Math.min(maxW,png.w*0.42),h=png.h/png.w*w;if(h>maxH){h=maxH;w=png.w/png.h*h;}
      doc.addImage(png.data,'PNG',M+(CW-w)/2,y,w,h);y+=h+4;
      T({head:[['Mark','Device','Qty','Where']],body:legendRows(items,place).map(l=>[l.code,l.name,String(l.qty),l.where]),
        columnStyles:{0:{cellWidth:14,fontStyle:'bold'},1:{cellWidth:72},2:{cellWidth:10,halign:'right'}},
        styles:{font:'Carlito',fontSize:8.4,cellPadding:1.3,lineColor:LINE,lineWidth:{bottom:0.15}}});
    }
  }
  };
  const devT=(rows,o)=>T(Object.assign({head:[['Mark','Device','Qty','Where']],body:rows.map(l=>[l.code,l.name,String(l.qty),l.where]),columnStyles:{0:{cellWidth:12,fontStyle:'bold'},1:{cellWidth:o?34:72},2:{cellWidth:10,halign:'right'}},
    styles:{font:'Carlito',fontSize:o?7.6:8.6,cellPadding:o?1:1.4,lineColor:LINE,lineWidth:{bottom:0.15}}},o||{}));
  sec.rooms3=async()=>{
    for(let i=1;i<v3.homes.length;i++){if(i===1||y+CW*v3.homes[i].h/v3.homes[i].w>262){doc.addPage();y=22;}h2(v3.homes[i].label||'The home');y+=pic(v3.homes[i],M,y,CW)+10;}
    for(const q of v3.rooms){doc.addPage();y=22;h2(q.name);para(`${q.size?q.size+'. ':''}${TIER_META[v3.tier].name} package. Recommended positions; we confirm them at the site survey.`,9,GREY);
      const [a,...more]=q.pics;if(a){y+=pic(a,M,y,CW)+4;}
      if(more.length===1){const w=87,h=w*more[0].h/more[0].w,y0=y,pg=doc.internal.getNumberOfPages();pic(more[0],M,y,w);devT(q.rows,{startY:y0,margin:{left:M+w+4,right:M,top:20,bottom:18}});if(doc.internal.getNumberOfPages()===pg) y=Math.max(y,y0+h+4);}
      else{if(more.length){const w=(CW-4*(more.length-1))/more.length;let h=0;more.forEach((s,i)=>{h=pic(s,M+i*(w+4),y,w);});y+=h+5;}devT(q.rows);}}
    if(v3.shared.length){let first=true;for(const q of v3.shared){const w=87,h=w*0.62;const list=q.rows.map(l=>`${l.qty} × ${l.name}`).join('   ');font('normal',9);const ls=doc.splitTextToSize(list,CW);const need=8+h+ls.length*4.2+8;
        if(first||y+need>280){doc.addPage();y=22;if(first) h2(v3.sharedTitle);first=false;}
        font('bold',11.5,TEAL);doc.text(q.name,M,y);y+=3;q.pics.slice(0,2).forEach((s,i)=>pic(s,M+i*(w+4),y,w));y+=q.pics.length?h+5:3;font('normal',9);doc.text(ls,M,y);y+=ls.length*4.2+7;}}
    if(v3.listed.length){if(y>200||!v3.shared.length){doc.addPage();y=22;}h2(v3.listedTitle);para('Devices only; there are no pictures of these spaces.',9,GREY);
      T({head:[['Space','Device','Qty','Where']],body:v3.listed.flatMap(q=>q.rows.map((l,i)=>[i?'':q.name,l.name,String(l.qty),l.where])),columnStyles:{0:{cellWidth:36,fontStyle:'bold'},1:{cellWidth:66},2:{cellWidth:10,halign:'right'}}});}
  };
  for(const k of v3?['rooms3','plan','compare','table']:['plan','compare','table','layouts']) await sec[k]();
  // ---- breakdown
  if(withBreakdown) for(const t of tiers){
    doc.addPage();y=22;h2(`Device breakdown – ${TIER_META[t].name}`);para(`${TIER_META[t].sub}. Unit prices are shown before and including GST; amounts include GST.${r[t].items.some(i=>i.area==='ambience'&&/Strip/.test(i.item))?' Strip light prices may vary with the length of strip.':''}`,9,GREY);
    const body=[];
    for(const a of AREA_ORDER){const its=r[t].items.filter(i=>i.area===a);if(!its.length) continue;body.push([{content:AREA_NAME[a]||a,colSpan:6,styles:{fillColor:LIGHT,fontStyle:'bold'}}]);
      for(const i of its){const where=Object.entries(i.place).map(([k,q])=>/TRACK/.test(i.item)?`${k} ${q} ft`:(q!==1?`${k} ${q}`:k)).join(' · ');
        body.push([/Z1 Pro|Track|TRACK/.test(i.item)?cleanName(i.item):`${cleanName(i.item)}\n${info(i.item).l}`,where,String(i.qty),inr(i.rate),inr(i.rate*(1+G)),inr(i.qty*i.rate*(1+G))]);}}
    const x=r[t];const sumRows=[['Devices & hardware',x.hw],['Installation & integration',x.install]].concat(x.disc?[['Discount',-x.disc]]:[]).concat([['Total before GST',x.taxable]]).concat(gstLabel(x,G)).concat([['Total incl. GST',x.total]]);
    for(const [l,vv] of sumRows) body.push([{content:l,colSpan:5,styles:{halign:'right',fontStyle:/Total|hardware/.test(l)?'bold':'normal'}},{content:inr(vv),styles:{halign:'right',fontStyle:/Total|hardware/.test(l)?'bold':'normal',fillColor:l==='Total incl. GST'?LIGHT:false,textColor:l==='Total incl. GST'?NAVY:[20,24,28]}}]);
    T({head:[['Device','Where it is used','Qty','Unit ex GST','Unit incl. GST','Amount incl. GST']],body,
      columnStyles:{0:{cellWidth:52},1:{cellWidth:56},2:{halign:'right',cellWidth:9},3:{halign:'right',cellWidth:18},4:{halign:'right',cellWidth:18},5:{halign:'right'}},
      headStyles:{fillColor:NAVY,textColor:255,fontStyle:'bold',fontSize:8},
      styles:{font:'Carlito',fontSize:7.9,cellPadding:{top:0.9,bottom:0.9,left:1.6,right:1.6},textColor:[20,24,28],lineColor:LINE,lineWidth:{bottom:0.15}},rowPageBreak:'avoid',
      didDrawCell:()=>{}});
  }
  // ---- optional add-ons
  const addons=[];const kitchens=inc.filter(x=>x.type==='Kitchen').length,baths=inc.filter(x=>x.type==='Bathroom').length,wet=inc.filter(x=>['Kitchen','Bathroom','Utility'].includes(x.type)).length;
  const addon=(item,where,q)=>{if(!item||!q) return;const pr0=priceOf(item,st,S.catalog);if(pr0.found) addons.push([shortName(item),where,String(q),inr(pr0.rate*(1+G)),inr(pr0.rate*q*(1+G))]);};
  if(!(p.extras.smoke&&p.extras.smoke.on)) addon(st.extras.smoke,'Kitchen',kitchens);
  if(!(p.extras.leak&&p.extras.leak.on)) addon(st.extras.waterLeak,'Kitchen, toilets, utility',wet);
  if(!(p.extras.gas&&p.extras.gas.on)) addon(st.extras.gas,'Kitchen',kitchens);
  if(!(p.extras.geyser&&p.extras.geyser.on)) addon(st.extras.geyser,'Each toilet',baths);
  if(addons.length){doc.addPage();y=22;h2('Optional add-ons');para('Not included in the package prices above. Add any of these to any package.',9,GREY);
    T({head:[['Add-on','Where','Qty','Unit incl. GST','Amount incl. GST']],body:addons,columnStyles:{2:{halign:'right'},3:{halign:'right'},4:{halign:'right'}}});
    para('Installation for add-ons is charged at the same rate as the package.',8.5,GREY);}
  // ---- terms
  doc.addPage();y=22;h2('Assumptions & what is included');
  const offExtras=EXTRAS.filter(([k])=>!(p.extras[k]&&p.extras[k].on)).map(([,l])=>l.toLowerCase());
  const widths=inc.filter(x=>x.open).map(x=>`${x.name} ${x.width} ft`).join(', ');
  const usesHV=tiers.some(t=>r[t].items.some(i=>/HomeView/.test(i.item)));
  const terms=[['Basis of this proposal',surveyed?'Quantities are based on our site survey of each space.':`Light points, switch circuits and curtain widths are estimated from the floor plan${widths?' (curtain openings: '+widths+')':''}. We will confirm them at a site survey before the final quote, so quantities and price may change.`],
   ['Included','All devices listed, installation and integration, hub setup, Apple Home and Aqara app configuration, scenes and automations, and a handover session.'],
   ['Not included',[excl.length?'Spaces not listed above ('+excl.join(', ')+')':'',offExtras.length?offExtras.join(', '):'','electrical rewiring, civil and false-ceiling work, curtain fabric, Wi-Fi or network upgrades'].filter(Boolean).join('; ')+'. Any of these can be added on request.'],
   ...(tiers.some(t=>r[t].items.some(i=>i.area==='ambience'&&/Strip/.test(i.item)))?[['RGB strip lighting','Strip light prices are for one standard roll per room and may vary with the length of strip needed, which we confirm at the site survey.']]:[]),
   ['Hubs','An Aqara hub and an Apple Home hub are required for the system to work – they connect every device and enable Apple Home and Siri. If you already have compatible hubs, tell us and we will remove them from the quote.'+(tiers.map(t=>r[t].hubNotes).find(x=>x&&x.length)?' '+tiers.map(t=>r[t].hubNotes).find(x=>x&&x.length).join('. ')+'.':'')],
   ...(tiers.some(t=>r[t].hasVrf)?[['VRF / central AC control',(p.vrf&&p.vrf.brand?'For the client\'s '+p.vrf.brand+' VRF system. ':'')+VRF_TXT]]:[]),
   ...(tiers.some(t=>r[t].boxes&&r[t].boxes.length)?[['Dedicated circuit box','Rooms with relay modules or lighting drivers need an accessible, dedicated circuit box to house these devices, so they are easy to reach for service and troubleshooting. The box is supplied and installed by the client; we confirm its location at the site survey.']]:[]),
   ['Wiring','Smart wall switches need a neutral wire at each switchboard – we check this at the survey. Rooms without a neutral can use relay modules behind the existing switches.'],
   ...(usesHV?[['Apple HomeView','The wall-mounted HomeView needs a compatible mount, which is not included unless listed.']]:[]),
   ['Payment schedule',payText()],
   ['Prices',`All prices in Indian Rupees. GST at ${G*100}% is charged as ${r.Mid.intra?'CGST + SGST':'IGST'}. Prices are valid until ${dstr(valid)}.`]];
  for(const [h,t] of terms){h3(h);para(t,10);}
  y+=6;h3('Next step');para('Choose the package that suits you – or mix features across packages – and we will schedule a site survey and send a final quote.',10);
  y+=14;font('normal',9.5,GREY);doc.text(`For ${b.name}`,PW-M,y,{align:'right'});y+=14;doc.setDrawColor(...LINE);doc.line(PW-M-50,y,PW-M,y);y+=4;doc.text('Authorised signatory',PW-M,y,{align:'right'});
  // footer
  const n=doc.internal.getNumberOfPages();
  for(let i=1;i<=n;i++){doc.setPage(i);font('normal',7.5,GREY);doc.setDrawColor(...LINE);doc.setLineWidth(0.2);doc.line(M,286,PW-M,286);
    doc.text(`${b.name} · GSTIN ${b.gstin} · ${b.email}`,M,290);doc.text(`${ref} · Page ${i} of ${n}`,PW-M,290,{align:'right'});}
  const blob=doc.output('blob');
  const fname=`Gargoyle Proposal - ${p.client.replace(/[^\w\s-]/g,'').trim()||'Client'} - ${v3&&v3.draft?'Draft - ':''}v${v}.pdf`;
  if(!downloads){toast('Downloads are not available in this view.');return;}
  let ok=false;try{await downloads.save({filename:fname,data:blob});toast('Proposal saved as v'+v);ok=true;if(v3) v3.done(v,blob);}catch(e){toast(e.code==='declined'?'Download cancelled. The revision was still saved.':'Could not save the PDF ('+e.code+').');}
  render();return ok;
}

