/* from the Quotes app (zone.js), unchanged but for the bedside flag */
const WALLS=['top','bottom','left','right'];
const ZC={lighting:'#c48a00',switch:'#1d2730',sensors:'#12917f',curtains:'#7a4bd0',entrance:'#c2372c',cameras:'#c2372c',hubs:'#2c5bd8',ambience:'#d0368a',safety:'#e06a00',comfort:'#6b7680',controls:'#1d2730',other:'#6b7680'};
const clamp=(v,a=0.04,b=0.96)=>Math.max(a,Math.min(b,v));
const S={settings:{roles:{bedside:"@bs"}}};
function bedOn(wall,w,h){const bw=6/w,bl=6.5/h;// 6 ft wide, 6.5 ft long
  if(wall==='top') return {type:'bed',x:0.5-bw/2,y:0.03,w:bw,h:bl,assumed:true};
  if(wall==='bottom') return {type:'bed',x:0.5-bw/2,y:0.97-bl,w:bw,h:bl,assumed:true};
  const bw2=6/h,bl2=6.5/w;
  if(wall==='left') return {type:'bed',x:0.03,y:0.5-bw2/2,w:bl2,h:bw2,assumed:true};
  return {type:'bed',x:0.97-bl2,y:0.5-bw2/2,w:bl2,h:bw2,assumed:true};}
function wallPt(wall,at,inset=0.035){at=clamp(at);return wall==='top'?{x:at,y:inset}:wall==='bottom'?{x:at,y:1-inset}:wall==='left'?{x:inset,y:at}:{x:1-inset,y:at};}
function headWall(b){const d={top:b.y,bottom:1-(b.y+b.h),left:b.x,right:1-(b.x+b.w)};return Object.entries(d).sort((p,q)=>p[1]-q[1])[0][0];}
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
      const isBs=it.bs;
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
const esc=s=>String(s??"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
export {placeDevices,zoneSVG,ZC};
