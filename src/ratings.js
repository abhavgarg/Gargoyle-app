// ---------- product ratings (settings.ratings: {group: [{item, priority, avoid, note}]}) ----------
function ratingOf(name,st){
  const R=((st||S.settings)||{}).ratings||{};let best=null;
  for(const [g,list] of Object.entries(R)) for(const r of list||[]) if(r.item===name){
    const x={group:g,priority:r.priority||null,avoid:!!r.avoid,note:r.note||''};
    if(!best||(best.avoid&&!x.avoid)||(!best.avoid&&!x.avoid&&(x.priority||99)<(best.priority||99))) best=x;}
  return best;
}
function ratingRank(n){const r=ratingOf(n);if(!r) return 50;if(r.avoid) return 99;return r.priority||40;}
function ratingTag(n){const r=ratingOf(n);if(!r) return '';return r.avoid?' · avoid':(r.priority?' · #'+r.priority:'');}
// device-model dropdown in the quote: best-rated first, avoid last
function swapCell(i){
  const orig=i.orig||i.item;const alts=alternatives(orig,S.settings,S.catalog);
  if(!alts.length) return esc(cleanName(i.item));
  const list=[orig,...alts.slice().sort((a,b)=>ratingRank(a)-ratingRank(b))];
  const opts=list.map(n=>`<option value="${esc(n)}" ${n===i.item?'selected':''}>${esc(cleanName(n))}${n===orig&&i.item!==orig?' (default)':''}${ratingTag(n)}</option>`).join('');
  return `<select class="swap ${i.item!==orig?'swapped':''}" data-swap="${esc(orig)}" aria-label="Device model">${opts}</select>`;
}
// warning box for avoid-rated items in the package on screen
function avoidBox(t){
  const bad=(t.items||[]).filter(i=>i.qty>0&&(ratingOf(i.item)||{}).avoid);
  if(!bad.length) return '';
  return `<div class="warnbox"><b>Avoid-rated products in this package</b>${bad.map(i=>{const r=ratingOf(i.item);return `<div style="margin-top:4px">${esc(cleanName(i.item))}${r.note?` <span class="muted">– ${esc(r.note)}</span>`:''}</div>`;}).join('')}<div class="muted" style="margin-top:4px">Change the model in the list below, or update the package in Settings.</div></div>`;
}
// settings card
function ratingsCard(){
  const R=S.settings.ratings||{};const groups=Object.keys(R);
  if(!groups.length) return '';
  const sel=(g,i,r)=>`<select data-rg="${esc(g)}" data-ri="${i}" data-rk="p">${['1','2','3','4','5'].map(v=>`<option value="${v}" ${!r.avoid&&String(r.priority)===v?'selected':''}>#${v}</option>`).join('')}<option value="" ${!r.avoid&&!r.priority?'selected':''}>–</option><option value="avoid" ${r.avoid?'selected':''}>Avoid</option></select>`;
  return `<div class="card"><h3>Product ratings</h3><div class="sub">Which product to use for each job. #1 is the first choice; Avoid is flagged in quotes. The assistant follows these.</div>
   ${groups.map(g=>{const L=R[g]||[];const n=L.filter(r=>r.avoid).length;return `<details style="margin-top:6px"><summary><b>${esc(g)}</b> <span class="muted">${L.length} item${L.length!==1?'s':''}${n?' · '+n+' avoid':''}</span></summary><div class="tablewrap"><table class="ztable"><thead><tr><th>Product</th><th>Rating</th><th>Note</th></tr></thead><tbody>
     ${L.map((r,i)=>`<tr><td>${esc(cleanName(r.item))}</td><td>${sel(g,i,r)}</td><td><input type="text" value="${esc(r.note||'')}" data-rg="${esc(g)}" data-ri="${i}" data-rk="note"></td></tr>`).join('')}
   </tbody></table></div></details>`;}).join('')}</div>`;
}
document.addEventListener('change',e=>{
  const el=e.target,d=el.dataset;if(d.rg===undefined) return;
  const r=((S.settings.ratings||{})[d.rg]||[])[+d.ri];if(!r) return;
  if(d.rk==='note') r.note=el.value;
  else if(el.value==='avoid'){r.avoid=true;r.priority=null;}
  else{r.avoid=false;r.priority=el.value?+el.value:null;}
  saveSettings();render();toast('Rating saved');
});
