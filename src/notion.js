// ===== Notion (via the viewer's Notion connector): client pipeline =====
const NT='Notion';
const NT_DEF={projects:'182d3ae3-5c22-810c-9d60-000b96add765',clients:'182d3ae3-5c22-810b-8cf8-000b2f815d47'};
const STAGES=[['Enquiry','⚪ Planned'],['Site survey','⚪ Planned'],['Proposal sent','🔵 Under Review'],['Negotiation','🔵 Under Review'],['Won','🟠 Active'],['Installed','🟢 Completed'],['Lost','🔴 Declined']];
const APP_URL='https://claude.ai/artifact/8Dsp4GuQgyZyqvUHuEJvnG';
const NST={busy:{}};
function ntCfg(){return Object.assign({},NT_DEF,(S.settings&&S.settings.notion)||{});}
function ntErr(e){const c=e&&e.code;
  if(c==='needs_reauth') return 'Notion needs reconnecting: claude.ai → Settings → Connectors.';
  if(c==='server_not_connected'||c==='selection_required') return 'Add the Notion connector in claude.ai → Settings → Connectors.';
  if(c==='not_in_manifest'||c==='approval_required') return 'Notion access was not allowed for this app. Try again and choose Allow.';
  if(c==='server_unavailable'||c==='upstream_error') return 'Notion did not answer. Check Notion before trying again.';
  if(c==='tool_error'){let m=e.message||'';try{const j=JSON.parse(m);m=j.message||m;}catch(_){}return 'Notion: '+String(m).slice(0,200);}
  return 'Notion error'+(e&&e.message?': '+String(e.message).slice(0,160):'');}
async function nt(tool,input){
  const r=await mcp.callTool(NT,tool,input);let p=r.payload;
  if(typeof p==='string'){try{p=JSON.parse(p);}catch(_){}}
  return {p,raw:r};
}
function ntPageId(res){const p=res.p;
  if(p&&p.pages&&p.pages[0]&&p.pages[0].id) return p.pages[0].id;
  const txt=JSON.stringify(res.raw&&res.raw.content||p||'');const m=txt.match(/[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/i);return m?m[0]:null;}
function pkgOf(p){const tiers=tiersOn(p);return tiers.includes(p.pkg)?p.pkg:(tiers.includes(S.tier)?S.tier:tiers[0]);}
function ntProps(p){
  const t=pkgOf(p);const r=calc(p)[t];const st=(STAGES.find(s=>s[0]===(p.stage||'Enquiry'))||STAGES[0])[1];const est=((p.zoho||{}).est||{})[t];
  return {'Name':(p.client||'Untitled')+(p.site?' – '+p.site:''),'Status':st,'Site':p.site||'','Package':TIER_META[t].name,'Quote incl. GST':r?Math.round(r.total):null,
    'Zoho estimate':est?est.number:'','Quote app':APP_URL,'App ID':p.id,
    'VRF brand':(p.vrf&&p.vrf.brand)||'',
    'date:Follow up:start':p.followUp||null,'Outcome':p.outcome&&p.outcome.stage===p.stage?[p.outcome.stage,p.outcome.reason,p.outcome.note].filter(Boolean).join(' – '):''};
}
function ntSummary(p){
  const t=pkgOf(p);const r=calc(p)[t];const lines=[`Created from Gargoyle Quotes on ${new Date().toISOString().slice(0,10)} – ${TIER_META[t].name} package, ${inr(r.total)} incl. GST.`,'','## Rooms and devices'];
  for(const room of p.rooms.filter(x=>x.include)){const its=roomItems(room,r,p);if(!its.length) continue;lines.push(`- **${room.name}**: ${its.map(i=>`${i.qty} × ${cleanName(i.item)}`).join(', ')}`);}
  lines.push('','## Site notes','- ');return lines.join('\n');
}
async function ntSync(p,why){
  if(!mcp||!p||NST.busy[p.id]) return;const cfg=ntCfg();NST.busy[p.id]=1;render();
  try{
    p.notion=p.notion||{};
    if(!p.notion.page){
      if(!p.notion.client){const cp={'Full name':p.client||'Untitled','Project Status':'Planned'};const ph=(p.zoho&&p.zoho.customer&&p.zoho.customer.phone)||p.phone;if(ph) cp['Phone number']=ph;if(p.email) cp['Email']=p.email;
        const res=await nt('notion-create-pages',{parent:{data_source_id:cfg.clients},pages:[{properties:cp}],allow_async:false});p.notion.client=ntPageId(res);}
      const props=Object.assign(ntProps(p),{'date:Start Date:start':(p.created||new Date().toISOString()).slice(0,10),'date:Start Date:is_datetime':0});
      if(p.notion.client) props['Client']=[p.notion.client];
      for(const k of Object.keys(props)) if(props[k]===null) delete props[k];
      const res=await nt('notion-create-pages',{parent:{data_source_id:cfg.projects},pages:[{properties:props,content:ntSummary(p)}],allow_async:false});
      p.notion.page=ntPageId(res);if(!p.notion.page) throw {message:'Notion did not return the new page.'};
      toast(`Added ${p.client} to Notion – Projects.`);
    }else{
      await nt('notion-update-page',{page_id:p.notion.page,command:'update_properties',properties:ntProps(p),allow_async:false});
      if(why) toast('Notion updated – '+why+'.');
    }
    p.notion.at=new Date().toISOString();saveProject(p);
  }catch(e){toast(ntErr(e));}
  delete NST.busy[p.id];render();
}
function ntAuto(p,why){if(p&&p.notion&&p.notion.page) ntSync(p,why);}
function ntBar(p){
  if(!mcp) return '';const tiers=tiersOn(p);const busy=NST.busy[p.id];const url=p.notion&&p.notion.page?'https://www.notion.so/'+p.notion.page.replace(/-/g,''):'';
  const fuOn=['Proposal sent','Negotiation'].includes(p.stage);
  return `<div class="row ntbar">${fuOn?`<label class="f" style="min-width:150px">Follow up on<input type="date" value="${esc(p.followUp||'')}" data-wf-fu></label>`:''}
   ${url?`<a class="btn sm" href="${url}" target="_blank" rel="noopener">Open in Notion ↗</a><button class="btn sm" data-ntact="sync" ${busy?'disabled':''}>${busy?'Syncing…':'Sync to Notion'}</button>`:`<button class="btn sm" data-ntact="sync" ${busy?'disabled':''}>${busy?'Adding…':'Add to Notion'}</button>`}</div>`;
}
document.addEventListener('change',e=>{const el=e.target.closest('[data-nt]');if(!el) return;const p=P();if(!p) return;
  if(el.dataset.nt==='stage'){p.stage=el.value;saveProject(p);if(p.notion&&p.notion.page) ntSync(p,'stage set to '+p.stage);else render();}
  if(el.dataset.nt==='pkg'){p.pkg=el.value;saveProject(p);ntAuto(p,'package set to '+TIER_META[p.pkg].name);render();}
});
document.addEventListener('click',e=>{const a=e.target.closest('[data-ntact]');if(!a) return;e.preventDefault();const p=P();if(a.dataset.ntact==='sync') ntSync(p,'synced');});

