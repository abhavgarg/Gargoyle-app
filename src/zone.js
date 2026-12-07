// ===== Zone view: room layout + device placement =====
const WALLS=['top','bottom','left','right'];
const ZC={lighting:'#c48a00',switch:'#1d2730',sensors:'#12917f',curtains:'#7a4bd0',entrance:'#c2372c',cameras:'#c2372c',hubs:'#2c5bd8',ambience:'#d0368a',safety:'#e06a00',comfort:'#6b7680',controls:'#1d2730',other:'#6b7680'};
function parseDims(t){const m=String(t||'').match(/(\d+)'\s*(\d+)?"?\s*[x×]\s*~?(\d+)'\s*(\d+)?/i);if(!m) return null;return {w:+m[1]+(+m[2]||0)/12,h:+m[3]+(+m[4]||0)/12};}
function roomAspect(room,plan){if(!room.box||!plan||!plan.w) return 1.2;const [a,b,c,d]=room.box;return ((c-a)*plan.w)/Math.max(1,((d-b)*plan.h));}
function estimateLayout(room,plan){
  const asp=roomAspect(room,plan);const dm=parseDims(room.dims);
  let w=dm?dm.w:Math.sqrt(Math.max(30,(room.lights||4)*28)*asp),h=dm?dm.h:w/asp;
  if(dm&&((dm.w>dm.h)!==(asp>1))){[w,h]=[h,w];}
  // door faces the centre of the home; windows on the opposite (outer) wall
  let doorWall='left';
  if(room.box){const cx=(room.box[0]+room.box[2])/2,cy=(room.box[1]+room.box[3])/2,dx=0.5-cx,dy=0.5-cy;doorWall=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'bottom':'top');}
  const opp={top:'bottom',bottom:'top',left:'right',right:'left'};
  const windows=[];const n=room.open||0;for(let i=0;i<n;i++) windows.push({wall:i===0?opp[doorWall]:(doorWall==='left'||doorWall==='right'?'top':'left'),at:0.5,len:Math.min(0.7,(room.width||6)/(i===0?(doorWall==='left'||doorWall==='right'?h:w):(doorWall==='left'||doorWall==='right'?w:h)))});
  const furniture=[];
  if(room.type==='Bedroom'){const hw=opp[doorWall];furniture.push(bedOn(hw,w,h));}
  return {w_ft:Math.round(w*10)/10,h_ft:Math.round(h*10)/10,doors:[(()=>{const wl=doorWall==='left'||doorWall==='right'?h:w;return {wall:doorWall,at:wl<7?0.5:0.22,width:Math.min(0.8,3/wl)};})()],windows,furniture,src:'estimate'};
}
function bedOn(wall,w,h){const bw=6/w,bl=6.5/h;// 6 ft wide, 6.5 ft long
  if(wall==='top') return {type:'bed',x:0.5-bw/2,y:0.03,w:bw,h:bl,assumed:true};
  if(wall==='bottom') return {type:'bed',x:0.5-bw/2,y:0.97-bl,w:bw,h:bl,assumed:true};
  const bw2=6/h,bl2=6.5/w;
  if(wall==='left') return {type:'bed',x:0.03,y:0.5-bw2/2,w:bl2,h:bw2,assumed:true};
  return {type:'bed',x:0.97-bl2,y:0.5-bw2/2,w:bl2,h:bw2,assumed:true};}
const clamp=(v,a=0.04,b=0.96)=>Math.max(a,Math.min(b,v));
function wallPt(wall,at,inset=0.035){at=clamp(at);return wall==='top'?{x:at,y:inset}:wall==='bottom'?{x:at,y:1-inset}:wall==='left'?{x:inset,y:at}:{x:1-inset,y:at};}
function headWall(b){const d={top:b.y,bottom:1-(b.y+b.h),left:b.x,right:1-(b.x+b.w)};return Object.entries(d).sort((p,q)=>p[1]-q[1])[0][0];}
function codeOf(n){
  if(/Downlight|Spotlight|Bulb|Ceiling Light/.test(n)) return 'L';if(/circuit box/i.test(n)) return 'CB';if(/outdoor unit/.test(n)) return 'W';if(/Relay|Switch Module|Temperature Driver|Strip Driver|Dimmer Module/.test(n)) return 'R';
  if(/20A/.test(n)) return 'GY';if(/Wall Switch|Light Switch|Switch H1 Pro/.test(n)) return 'S'+gangOf(n);
  if(/Presence/.test(n)) return 'P';if(/Motion/.test(n)) return 'M';if(/Door and Window/.test(n)) return 'DS';
  if(/Doorbell/.test(n)) return 'DB';if(/Lock/.test(n)) return 'LK';if(/Camera/.test(n)) return 'CAM';
  if(/Adjustable Tracks|TRACK/.test(n)) return 'TR';if(/Curtain|Roller/.test(n)) return 'CM';
  if(/Strip/.test(n)) return 'RGB';if(/TV Backlight|Light Bars|Sync Box/.test(n)) return 'TV';
  if(/Smoke/.test(n)) return 'SM';if(/Leak/.test(n)) return 'WL';if(/Gas/.test(n)) return 'GS';
  if(/HomePod|HomeView|Apple TV/.test(n)) return 'A';if(/Hub/.test(n)) return 'H';if(/Knob|Remote/.test(n)) return 'K';if(/VRF|Thermostat/.test(n)) return 'AC';return '•';}
function roomItems(room,tierRes,p){
  const out=[];if(!tierRes) return out;
  const firstLiving=p.rooms.find(r=>r.include&&r.type==='Living');
  for(const i of tierRes.items){let q=i.place[room.name]||0;
    if(q) out.push({item:i.item,orig:i.orig,qty:q,area:i.area,rate:i.rate,code:codeOf(i.item)});}
  return out;
}
// rule-based device spots, in room fractions (0..1, top-left origin)
function placeDevices(room,L,items){
  const pts=[],notes={};const door=L.doors[0]||{wall:'left',at:0.2,width:0.2};
  const doorPt=wallPt(door.wall,door.at,0.0);
  const corners=[{x:0.06,y:0.06},{x:0.94,y:0.06},{x:0.06,y:0.94},{x:0.94,y:0.94}].sort((a,b)=>Math.hypot(b.x-doorPt.x,b.y-doorPt.y)-Math.hypot(a.x-doorPt.x,a.y-doorPt.y));
  const bed=L.furniture.find(f=>/bed/.test(f.type));const sofa=L.furniture.find(f=>/sofa/.test(f.type));const tv=L.furniture.find(f=>/tv/.test(f.type));
  const counter=L.furniture.find(f=>/counter|sink|kitchen/.test(f.type));
  const bedside=items.filter(i=>/Wall Switch|Light Switch|Switch H1 Pro/.test(i.item)&&!/20A/.test(i.item));
  const bsCount=room.bedside===undefined?(room.type==='Bedroom'?2:0):(+room.bedside||0);
  let entryStack=0;const dw=(door.width||0.2)/2;const side=door.at+dw+0.07<=0.9?1:-1;const latch=door.at+side*(dw+0.07);
  const entrySpot=()=>{const p=wallPt(door.wall,latch+side*entryStack*0.07,0.03);entryStack++;return p;};
  // bedside positions
  let bsSpots=[];if(bsCount){const b=bed||bedOn(({top:'bottom',bottom:'top',left:'right',right:'left'})[door.wall],L.w_ft,L.h_ft);const hw=headWall(b);
    bsSpots=hw==='top'||hw==='bottom'?[{x:b.x-0.04,y:hw==='top'?b.y+0.04:b.y+b.h-0.04},{x:b.x+b.w+0.04,y:hw==='top'?b.y+0.04:b.y+b.h-0.04}]:[{x:hw==='left'?b.x+0.04:b.x+b.w-0.04,y:b.y-0.04},{x:hw==='left'?b.x+0.04:b.x+b.w-0.04,y:b.y+b.h+0.04}];}
  for(const it of items){
    const add=(x,y,extra)=>pts.push(Object.assign({x:extra&&extra.outside?clamp(x,-0.1,1.1):clamp(x,0.02,0.98),y:extra&&extra.outside?clamp(y,-0.1,1.1):clamp(y,0.02,0.98),code:it.code,item:it.item,area:it.area},extra||{}));
    const c=it.code;
    if(c==='L'){const n=it.qty,asp=L.w_ft/Math.max(1,L.h_ft);let cols=Math.max(1,Math.round(Math.sqrt(n*asp)));let rows=Math.ceil(n/cols);let k=0;
      for(let r=0;r<rows;r++){const inRow=Math.min(cols,n-k);for(let q=0;q<inRow;q++){add((q+0.5)/inRow*0.84+0.08,(r+0.5)/rows*0.84+0.08);k++;}}
      notes[it.item]='Evenly spaced on the ceiling';continue;}
    if(/^S\d$/.test(c)&&!/20A/.test(it.item)){
      let q=it.qty;
      // bedside switches use the bedside role (same model may also be the entry switch)
      const isBs=it.item===(S.settings.roles.bedside||'')||(it.orig&&it.orig===S.settings.roles.bedside);
      if(isBs&&bsCount&&bsSpots.length){const nb=Math.min(q,bsSpots.length);for(let i=0;i<nb;i++) add(bsSpots[i].x,bsSpots[i].y,{tag:'bedside'});q-=nb;notes[it.item]=q>0?'Entry and each bedside':'Each bedside';}
      for(let i=0;i<q;i++){const p=entrySpot();add(p.x,p.y,{tag:'entry'});}
      if(!notes[it.item]) notes[it.item]='At the room entry, beside the door';continue;}
    if(c==='R'){for(let i=0;i<it.qty;i++){const p=wallPt(door.wall,latch+side*i*0.07,0.03);add(p.x,p.y,{});}notes[it.item]=items.some(x=>x.code==='CB')?'Inside the dedicated circuit box in this room':'In the dedicated circuit box for this floor';continue;}
    if(c==='CB'){const p=wallPt(door.wall,latch+side*0.24,0.06);add(p.x,p.y);notes[it.item]='Accessible spot near the entry, on a reachable wall – houses the relays and drivers';continue;}
    if(c==='GY'){const p=wallPt(door.wall,latch+side*0.14,0.03);add(p.x,p.y);notes[it.item]='Beside the entry switch';continue;}
    if(c==='M'){const k=corners[0];add(k.x,k.y);notes[it.item]='High in the corner facing the door';continue;}
    if(c==='P'){let p;if(bed){const hw=headWall(bed);const opp={top:'bottom',bottom:'top',left:'right',right:'left'}[hw];p=wallPt(opp,hw==='top'||hw==='bottom'?bed.x+bed.w/2:bed.y+bed.h/2,0.03);notes[it.item]='Wall facing the bed';}
      else if(sofa){p={x:sofa.x+sofa.w/2,y:sofa.y+sofa.h/2};p=wallPt(({top:'bottom',bottom:'top',left:'right',right:'left'})[headWall(sofa)],headWall(sofa)==='top'||headWall(sofa)==='bottom'?p.x:p.y,0.03);notes[it.item]='Wall facing the seating';}
      else {p=corners[0];notes[it.item]='High in the corner facing the door';}
      add(p.x,p.y);continue;}
    if(c==='DS'||c==='LK'){const p=wallPt(door.wall,door.at+(c==='DS'?-(door.width||0.2)/3:0),0.0);add(p.x,p.y);notes[it.item]=c==='LK'?'On the main door':'On the door frame';continue;}
    if(c==='DB'){const p=wallPt(door.wall,door.at+(door.width||0.2)/4,-0.07);add(p.x,p.y,{outside:true});notes[it.item]='Outside, beside the main door';continue;}
    if(c==='CAM'){const k=corners[1]||corners[0];add(k.x,k.y);notes[it.item]='High corner covering the entrance';continue;}
    if(c==='CM'){const ws=L.windows.length?L.windows:[{wall:({top:'bottom',bottom:'top',left:'right',right:'left'})[door.wall],at:0.5,len:0.5}];
      for(let i=0;i<it.qty;i++){const w=ws[i%ws.length];const p=wallPt(w.wall,w.at-((w.len||0.4)/2-0.03),0.09);add(p.x,p.y);}notes[it.item]='One motor at the end of each window\'s track';continue;}
    if(c==='TR'){notes[it.item]='One track along each window / balcony door';continue;}
    if(c==='RGB'){notes[it.item]='Cove or false-ceiling edge around the room (length to be confirmed)';continue;}
    if(c==='TV'){let p=tv?{x:tv.x+tv.w/2,y:tv.y+tv.h/2}:null;if(!p){const hw=bed?headWall(bed):null;const opp=hw?{top:'bottom',bottom:'top',left:'right',right:'left'}[hw]:door.wall==='left'?'right':'left';p=wallPt(opp,0.5,0.05);}add(p.x,p.y);notes[it.item]='Behind the TV';continue;}
    if(c==='SM'){add(0.5,0.5);notes[it.item]='Ceiling, centre of the room';continue;}
    if(c==='GS'||c==='WL'){const p=counter?{x:counter.x+counter.w/2,y:counter.y+counter.h/2}:corners[0];add(p.x,p.y+(c==='GS'?-0.05:0.05));notes[it.item]=c==='GS'?'Low, near the gas stove':'Floor, under the sink';continue;}
    if(c==='H'||c==='A'){const p=tv?{x:tv.x+tv.w/2+(c==='A'?0.06:-0.06),y:tv.y+tv.h/2}:wallPt(({top:'bottom',bottom:'top',left:'right',right:'left'})[door.wall],c==='A'?0.42:0.58,0.06);add(p.x,p.y);notes[it.item]=/HomeView/.test(it.item)?'On the wall near the entry or on the TV unit':(c==='A'?'On the TV unit':'Central location, on the TV unit');continue;}
    if(c==='AC'){const p=wallPt(door.wall,latch+side*0.2,0.03);add(p.x,p.y);notes[it.item]='Wall beside the entry';continue;}
    for(let i=0;i<it.qty;i++) add(0.5+i*0.05,0.6);notes[it.item]=notes[it.item]||'In the room';
  }
  // nudge markers apart so none overlap (lights stay on their grid)
  const S0=20,minD=24,fixed=[];const rank=p=>p.code==='L'?0:/^S\d$|^R$/.test(p.code)?1:/^(DS|LK|DB)$/.test(p.code)?2:3;
  for(const p of pts.slice().sort((a,b)=>rank(a)-rank(b))){
    if(p.code!=='L'){let tries=0;const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
      while(tries<24&&fixed.some(q=>Math.hypot((q.x-p.x)*L.w_ft*S0,(q.y-p.y)*L.h_ft*S0)<minD)){
        const [dx,dy]=dirs[tries%4];const st=(Math.floor(tries/4)+1)*minD*0.6;
        const cx=p.x+dx*st/(L.w_ft*S0),cy=p.y+dy*st/(L.h_ft*S0);
        if(!fixed.some(q=>Math.hypot((q.x-cx)*L.w_ft*S0,(q.y-cy)*L.h_ft*S0)<minD)&&cx>0.02&&cx<0.98&&cy>0.02&&cy<0.98){p.x=cx;p.y=cy;break;}
        tries++;}}
    fixed.push(p);}
  const cnt={};for(const p of pts){const k=p.item+'#'+(cnt[p.item]=(cnt[p.item]||0)+1);p.key=k;const o=(room.pos||{})[k];if(o){p.x=o.x;p.y=o.y;p.moved=true;}}
  return {pts,notes};
}
function zoneSVG(room,L,items,place,opt){
  opt=opt||{};const S0=20,pad=46;const W=L.w_ft*S0,H=L.h_ft*S0;const VW=W+pad*2,VH=H+pad*2+(opt.title?28:0);const ox=pad,oy=pad+(opt.title?28:0);
  const X=f=>ox+f*W,Y=f=>oy+f*H;const wallLen=w=>w==='top'||w==='bottom'?W:H;
  let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" width="${VW}" height="${VH}" font-family="Helvetica, Arial, sans-serif"${opt.interactive?` data-geo="${ox},${oy},${W},${H}"`:''}><rect width="${VW}" height="${VH}" fill="#ffffff"/>`;
  if(opt.title) s+=`<text x="${pad}" y="26" font-size="15" font-weight="700" fill="#1d2730">${esc(opt.title)}</text>`;
  // floor grid (1 ft)
  for(let x=1;x<L.w_ft;x++) s+=`<line x1="${X(x/L.w_ft)}" y1="${oy}" x2="${X(x/L.w_ft)}" y2="${oy+H}" stroke="#eef1f3" stroke-width="1"/>`;
  for(let y=1;y<L.h_ft;y++) s+=`<line x1="${ox}" y1="${Y(y/L.h_ft)}" x2="${ox+W}" y2="${Y(y/L.h_ft)}" stroke="#eef1f3" stroke-width="1"/>`;
  // furniture
  for(const f of L.furniture||[]){const fw=f.w*W,fh=f.h*H;const lab=String(f.type||'').replace(/^\w/,c=>c.toUpperCase());const fs=Math.max(9,Math.min(11,fw/6));
    s+=`<rect x="${X(f.x)}" y="${Y(f.y)}" width="${fw}" height="${fh}" rx="5" fill="#f4efe6" stroke="#d8cfbf" stroke-dasharray="${f.assumed?'4 3':'0'}"/>`;
    if(fw>28&&fh>16) s+=`<text x="${X(f.x)+6}" y="${Y(f.y)+fs+4}" font-size="${fs}" fill="#a39a8c" letter-spacing=".3">${esc(lab)}</text>`;}
  // strip light
  if(items.some(i=>i.code==='RGB')) s+=`<rect x="${X(0.05)}" y="${Y(0.05)}" width="${0.9*W}" height="${0.9*H}" rx="6" fill="none" stroke="${ZC.ambience}" stroke-width="2.5" stroke-dasharray="7 5" opacity="0.8"/>`;
  // walls
  s+=`<rect x="${ox}" y="${oy}" width="${W}" height="${H}" fill="none" stroke="#1d2730" stroke-width="6"/>`;
  // windows (+ curtain tracks)
  const hasTrack=items.some(i=>i.code==='TR');
  for(const w of L.windows||[]){const a=clamp(w.at-(w.len||0.3)/2,0,1),b=clamp(w.at+(w.len||0.3)/2,0,1);
    if(w.wall==='top'||w.wall==='bottom'){const y=w.wall==='top'?oy:oy+H;s+=`<line x1="${X(a)}" y1="${y}" x2="${X(b)}" y2="${y}" stroke="#ffffff" stroke-width="7"/><line x1="${X(a)}" y1="${y-3}" x2="${X(b)}" y2="${y-3}" stroke="#5aa9e6" stroke-width="2"/><line x1="${X(a)}" y1="${y+3}" x2="${X(b)}" y2="${y+3}" stroke="#5aa9e6" stroke-width="2"/>`;
      if(hasTrack){const ty=w.wall==='top'?y+12:y-12;s+=`<line x1="${X(a)}" y1="${ty}" x2="${X(b)}" y2="${ty}" stroke="${ZC.curtains}" stroke-width="3"/>`;}}
    else{const x=w.wall==='left'?ox:ox+W;s+=`<line x1="${x}" y1="${Y(a)}" x2="${x}" y2="${Y(b)}" stroke="#ffffff" stroke-width="7"/><line x1="${x-3}" y1="${Y(a)}" x2="${x-3}" y2="${Y(b)}" stroke="#5aa9e6" stroke-width="2"/><line x1="${x+3}" y1="${Y(a)}" x2="${x+3}" y2="${Y(b)}" stroke="#5aa9e6" stroke-width="2"/>`;
      if(hasTrack){const tx=w.wall==='left'?x+12:x-12;s+=`<line x1="${tx}" y1="${Y(a)}" x2="${tx}" y2="${Y(b)}" stroke="${ZC.curtains}" stroke-width="3"/>`;}}}
  // doors (gap + swing)
  for(const d of L.doors||[]){const a=clamp(d.at-(d.width||0.2)/2,0,1),b=clamp(d.at+(d.width||0.2)/2,0,1);
    if(d.wall==='top'||d.wall==='bottom'){const y=d.wall==='top'?oy:oy+H,sg=d.wall==='top'?1:-1,r=(b-a)*W;s+=`<line x1="${X(a)}" y1="${y}" x2="${X(b)}" y2="${y}" stroke="#ffffff" stroke-width="8"/><path d="M${X(a)} ${y} L${X(a)} ${y+sg*r} A${r} ${r} 0 0 ${sg>0?0:1} ${X(b)} ${y}" fill="none" stroke="#8a949b" stroke-width="1.2"/>`;}
    else{const x=d.wall==='left'?ox:ox+W,sg=d.wall==='left'?1:-1,r=(b-a)*H;s+=`<line x1="${x}" y1="${Y(a)}" x2="${x}" y2="${Y(b)}" stroke="#ffffff" stroke-width="8"/><path d="M${x} ${Y(a)} L${x+sg*r} ${Y(a)} A${r} ${r} 0 0 ${sg>0?1:0} ${x} ${Y(b)}" fill="none" stroke="#8a949b" stroke-width="1.2"/>`;}
    if(d.to) s+=`<text x="${d.wall==='left'?ox-6:d.wall==='right'?ox+W+6:X(d.at)}" y="${d.wall==='top'?oy-8:d.wall==='bottom'?oy+H+16:Y(d.at)+4}" text-anchor="${d.wall==='left'?'end':d.wall==='right'?'start':'middle'}" font-size="10" fill="#8a949b">to ${esc(d.to)}</text>`;}
  // dimensions
  s+=`<text x="${ox+W/2}" y="${oy+H+32}" text-anchor="middle" font-size="12" fill="#4b545c">${L.w_ft} ft</text><text x="${ox+W+30}" y="${oy+H/2}" text-anchor="middle" font-size="12" fill="#4b545c" transform="rotate(90 ${ox+W+30} ${oy+H/2})">${L.h_ft} ft</text>`;
  // devices
  for(const p of place.pts){const col=/^S\d$/.test(p.code)||p.code==='R'?ZC.switch:(ZC[p.area]||ZC.other);const x=X(p.x),y=Y(p.y);
    if(opt.interactive) s+=`<g class="dev${p.moved?' moved':''}" data-pk="${esc(p.key)}" data-rid="${room.id}" data-x="${x}" data-y="${y}">`;
    if(p.code==='L'){s+=`<circle cx="${x}" cy="${y}" r="9" fill="#fff6d6" stroke="${col}" stroke-width="2"/><path d="M${x-5} ${y-5}L${x+5} ${y+5}M${x+5} ${y-5}L${x-5} ${y+5}" stroke="${col}" stroke-width="1.4"/>`;if(opt.interactive) s+='</g>';continue;}
    const t=p.code,wd=Math.max(20,t.length*7+8);
    s+=`<rect x="${x-wd/2}" y="${y-9}" width="${wd}" height="18" rx="9" fill="${col}"/><text x="${x}" y="${y+4}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">${t}</text>`;if(opt.interactive) s+='</g>';}
  s+='</svg>';return s;
}
function legendRows(items,place){return items.map(i=>({code:i.code,name:cleanName(i.item),qty:i.qty,rate:i.rate||0,where:place.notes[i.item]||'',area:i.area}));}
function roomPrice(items,tr){
  const G=S.settings.pricing.gst;const hw=items.reduce((s,i)=>s+i.qty*(i.rate||0),0);if(!tr||!tr.hw||!hw) return null;
  const f=hw/tr.hw;const install=tr.install*f,disc=tr.disc*f,taxable=tr.taxable*f;
  return {hw,hwG:hw*(1+G),install,disc,taxable,gst:taxable*G,total:taxable*(1+G),share:tr.total?taxable*(1+G)/tr.total:0};
}
function cropSVG(room,plan){
  const src=planSrc(plan);if(!src||!room.box) return '';const W=plan.w,H=plan.h;const [a,b,c,d]=room.box;const m=0.04;
  const x=Math.max(0,(a-m)*W),y=Math.max(0,(b-m)*H),w=Math.min(W,(c+m)*W)-x,h=Math.min(H,(d+m)*H)-y;
  return `<svg viewBox="${x} ${y} ${w} ${h}" class="crop" preserveAspectRatio="xMidYMid meet"><image href="${src}" x="0" y="0" width="${W}" height="${H}"/><rect x="${a*W}" y="${b*H}" width="${(c-a)*W}" height="${(d-b)*H}" fill="none" stroke="#c2372c" stroke-width="${Math.max(2,W/300)}" stroke-dasharray="6 4"/></svg>`;
}
async function cropBlob(room,plan){
  const src=planSrc(plan);const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});
  const W=img.naturalWidth,H=img.naturalHeight;const [a,b,c,d]=room.box;const m=0.06;
  const x=Math.max(0,(a-m)*W),y=Math.max(0,(b-m)*H),w=Math.min(W,(c+m)*W)-x,h=Math.min(H,(d+m)*H)-y;
  const sc=Math.min(3,1400/Math.max(w,h));const cv=document.createElement('canvas');cv.width=Math.round(w*sc);cv.height=Math.round(h*sc);
  const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(img,x,y,w,h,0,0,cv.width,cv.height);
  g.strokeStyle='#ff0000';g.lineWidth=Math.max(3,cv.width/250);g.strokeRect((a*W-x)*sc,(b*H-y)*sc,(c-a)*W*sc,(d-b)*H*sc);
  return await new Promise(r=>cv.toBlob(r,'image/jpeg',0.9));
}
async function readLayout(room,quiet){
  const p=P();const plan=p.plans.find(x=>x.floor===room.floor);
  const rp=room.plan&&planSrc(room.plan);
  if(!sample||(!rp&&(!room.box||!planSrc(plan)))) return false;
  S.layoutBusy=room.id;if(!quiet) render();
  try{
    const blob=rp?await planBlob(room.plan):await cropBlob(room,plan);
    const intro=rp?`This image is a floor plan or drawing of one room only: "${room.name}" (${room.type}${room.dims?', marked '+room.dims:''}). The room's walls are the outline of the drawing; ignore anything outside them.
Give positions as fractions (0-1) of the room's inside wall outline: x from its left wall, y from its top wall.`:`This image is a crop of an architectural floor plan. The room "${room.name}" (${room.type}${room.dims?', marked '+room.dims:''}) is the area inside the RED rectangle. Read only that room.
Give positions as fractions (0-1) of the red rectangle: x from its left edge, y from its top edge.`;
    const prompt=`${intro} Walls are "top", "bottom", "left", "right" as seen in the image.
Return only JSON:
{"w_ft":<room width in feet along the image's horizontal axis, from the marked size if shown>,"h_ft":<room depth in feet along the vertical axis>,
 "doors":[{"wall":"left","at":0.3,"width":0.2,"to":"passage"}],   // the main entry door first; at = centre of the door along the wall; "to" = what is on the other side (passage, balcony, toilet, wardrobe, outside, other)
 "windows":[{"wall":"top","at":0.5,"len":0.4}],                     // windows and glazed balcony doors on outside walls
 "furniture":[{"type":"bed","x":0.2,"y":0.1,"w":0.4,"h":0.5}]}       // as drawn on the plan: bed, sofa, tv, wardrobe, dining table, desk, counter, sink, wc, shower
If something is not drawn, leave it out. No other text.`;
    const L=await sample.json(prompt,{images:[blob],modelTier:'default'});
    const ok=L&&+L.w_ft>2&&+L.h_ft>2;
    const fix=a=>(Array.isArray(a)?a:[]).filter(o=>o&&WALLS.includes(o.wall)).map(o=>({wall:o.wall,at:clamp(+o.at||0.5,0,1),width:o.width!=null?clamp(+o.width,0.05,0.9):undefined,len:o.len!=null?clamp(+o.len,0.05,1):undefined,to:o.to?String(o.to).slice(0,20):undefined}));
    const est=estimateLayout(room,plan);
    room.layout={w_ft:ok?Math.round(+L.w_ft*10)/10:est.w_ft,h_ft:ok?Math.round(+L.h_ft*10)/10:est.h_ft,doors:fix(L&&L.doors).length?fix(L.doors):est.doors,windows:fix(L&&L.windows),
      furniture:(Array.isArray(L&&L.furniture)?L.furniture:[]).filter(f=>f&&f.type).map(f=>({type:String(f.type).toLowerCase().slice(0,16),x:clamp(+f.x||0,0,1),y:clamp(+f.y||0,0,1),w:clamp(+f.w||0.1,0.02,1),h:clamp(+f.h||0.1,0.02,1)})),src:'claude',from:rp?'room':'floor',at:new Date().toISOString()};
    syncCurtains(room,quiet);
    S.lastAction='__auto';saveProject(p);
  }catch(e){if(!quiet) toast(e&&e.code==='not_granted'?'Claude access was not allowed for this app.':e&&e.code==='rate_limited'?'Claude is busy – try again shortly.':'Could not read this room – showing an estimate.');S.layoutBusy=null;render();return false;}
  S.layoutBusy=null;render();return true;
}
function syncCurtains(room,quiet){
  const L=room.layout;if(!L||L.src!=='claude') return false;L.synced=true;
  const curtainRoom=['Living','Dining','Bedroom','Den / Theatre'].includes(room.type);
  if(!curtainRoom||!L.windows.length||(room.survey&&room.survey.done)) return false;
  const n=L.windows.length;if(room.open===n) return false;
  const ft=L.windows.map(w=>(w.len||0.4)*((w.wall==='top'||w.wall==='bottom')?L.w_ft:L.h_ft));
  room.open=n;room.width=Math.max(3,Math.round(ft.reduce((s,v)=>s+v,0)/n*2)/2);
  if(!quiet) toast(`${room.name}: curtains set to ${n} – one per window`);return true;
}
function layoutOf(room,p){const plan=p.plans.find(x=>x.floor===room.floor);return room.layout||estimateLayout(room,plan);}
function renderZoneView(p,room){
  const plan=p.plans.find(x=>x.floor===room.floor);const r=calc(p);const tiers=tiersOn(p);const t=tiers.includes(S.tier)?S.tier:tiers[0];
  if(room.layout&&room.layout.src==='claude'&&!room.layout.synced){syncCurtains(room);S.lastAction='__auto';saveProject(p);}
  const L=layoutOf(room,p);const items=room.include?roomItems(room,r[t],p):[];const place=placeDevices(room,L,items);
  const busy=S.layoutBusy===room.id;
  if(!room.layout&&!busy&&sample&&(room.box||room.plan)&&!S.layoutTried[room.id]){S.layoutTried[room.id]=1;setTimeout(()=>readLayout(room),0);}
  const legend=legendRows(items,place);
  return `<div class="card zonecard"><div class="row"><h3 style="flex:1">${esc(room.name)} – zone view${(()=>{const rp=room.include&&roomPrice(items,r[t]);return rp?` <span class="zprice">${inr(rp.total)} <small>incl. GST</small></span>`:'';})()}</h3>
   ${busy?'<span class="busy"><span class="spin"></span>Claude is reading the room…</span>':`<span class="pill ${room.layout&&room.layout.src==='claude'?'good':''}">${room.layout&&room.layout.src==='claude'?(room.layout.from==='room'?'Read from room plan':'Read from floor plan'):'Estimated layout'}</span>`}
   ${sample&&(room.box||room.plan)&&!busy?`<button class="btn sm" data-act="relayout" data-id="${room.id}">${room.layout?'Re-read':'Read with Claude'}</button>`:''}
   <label class="btn sm" title="Upload a plan or photo of just this room for a better layout">${ICON.upload}${room.plan?'Replace room plan':'Add room plan'}<input type="file" accept="image/*,application/pdf" data-roomplan="${room.id}" hidden></label></div>
   <div class="seg" style="margin:6px 0 10px">${tiers.map(k=>`<button class="${k===t?'on':''}" data-act="tier" data-t="${k}">${TIER_META[k].name}</button>`).join('')}</div>
   ${room.include?'':'<div class="warnbox">This space is not included in the quote. Switch on Automate to see devices here.</div>'}
   <div class="zonegrid"><div class="zonedraw">${zoneSVG(room,L,items,place,{interactive:true})}${zoneLegend(items)}<div class="muted dragtip">Drag a device to move it${room.pos&&Object.keys(room.pos).length?` · <a href="#" data-wf="pos-reset" data-id="${room.id}">Reset positions</a>`:''}</div></div>${room.plan&&planSrc(room.plan)?`<div class="zonecrop"><img src="${planSrc(room.plan)}" alt="Room plan" style="width:100%;display:block"><div class="muted" style="text-align:center">Room plan · <a href="#" data-roomplan-del="${room.id}">Remove</a></div></div>`:room.box?`<div class="zonecrop">${cropSVG(room,plan)}<div class="muted" style="text-align:center">From the floor plan</div></div>`:''}</div>
   ${legend.length?(()=>{const G=S.settings.pricing.gst;const rp=roomPrice(items,r[t]);const hubs=items.some(i=>i.code==='H'||i.code==='A');
     return `<table class="bom" style="margin-top:10px"><thead><tr><th>Mark</th><th>Device</th><th class="r">Qty</th><th class="r">Unit incl. GST</th><th class="r">Amount</th></tr></thead><tbody>${legend.map(l=>`<tr><td><span class="zmark" style="background:${/^S\d$/.test(l.code)||l.code==='R'?ZC.switch:(ZC[l.area]||ZC.other)}">${l.code}</span></td><td>${esc(l.name)}<div class="where">${esc(l.where)}</div></td><td class="r">${l.qty}</td><td class="r">${inr(l.rate*(1+G))}</td><td class="r">${inr(l.qty*l.rate*(1+G))}</td></tr>`).join('')}</tbody></table>
     ${rp?`<table class="sumtbl" style="margin-top:8px"><tbody>
      <tr><td>Devices (before GST)</td><td>${inr(rp.hw)}</td></tr>
      <tr><td>Installation share</td><td>${inr(rp.install)}</td></tr>
      ${rp.disc?`<tr><td>Discount share</td><td>−${inr(rp.disc)}</td></tr>`:''}
      <tr><td>Before GST</td><td>${inr(rp.taxable)}</td></tr>
      <tr><td>GST @ ${G*100}%</td><td>${inr(rp.gst)}</td></tr>
      <tr class="tot"><td>${esc(room.name)} total incl. GST</td><td>${inr(rp.total)}</td></tr></tbody></table>
      <div class="muted" style="margin-top:4px">${Math.round(rp.share*100)}% of the ${esc(TIER_META[t].name)} package (${inr(r[t].total)}). Installation is shared out in proportion to device cost.</div>`:''}`;})():''}
   <div class="muted" style="margin-top:6px">Positions are recommendations from the plan; confirm them at the site survey.</div></div>`;
}
async function svgToPng(svg,scale){
  const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});
  const c=document.createElement('canvas');c.width=img.width*scale;c.height=img.height*scale;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
  return {data:c.toDataURL('image/png'),w:img.width,h:img.height};
}

function zoneLegend(items){const seen=new Map();const lab={lighting:'Lights',switch:'Switches',sensors:'Sensors',curtains:'Curtains',entrance:'Door',cameras:'Cameras',hubs:'Hubs',ambience:'RGB strip',safety:'Safety',comfort:'Comfort',controls:'Controls',other:'Other'};
  for(const i of items){const k=/^S\d$/.test(i.code)||i.code==='R'?'switch':(ZC[i.area]?i.area:'other');if(!seen.has(k)) seen.set(k,ZC[k]||ZC.other);}
  return seen.size?`<div class="zlegend">${[...seen].map(([k,c])=>`<span><i style="background:${c}"></i>${lab[k]||k}</span>`).join('')}</div>`:'';}

