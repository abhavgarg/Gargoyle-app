// ===== Zoho Books (via the viewer's Zoho Books connector) =====
const ZB='Zoho Books';
let mcp=null;
const ZST={busy:null,vendors:null,customers:[],q:''};
const GST_STATES=[['WB','West Bengal'],['AN','Andaman and Nicobar Islands'],['AP','Andhra Pradesh'],['AR','Arunachal Pradesh'],['AS','Assam'],['BR','Bihar'],['CH','Chandigarh'],['CG','Chhattisgarh'],['DN','Dadra and Nagar Haveli and Daman and Diu'],['DL','Delhi'],['GA','Goa'],['GJ','Gujarat'],['HR','Haryana'],['HP','Himachal Pradesh'],['JK','Jammu and Kashmir'],['JH','Jharkhand'],['KA','Karnataka'],['KL','Kerala'],['LA','Ladakh'],['LD','Lakshadweep'],['MP','Madhya Pradesh'],['MH','Maharashtra'],['MN','Manipur'],['ML','Meghalaya'],['MZ','Mizoram'],['NL','Nagaland'],['OD','Odisha'],['PY','Puducherry'],['PB','Punjab'],['RJ','Rajasthan'],['SK','Sikkim'],['TN','Tamil Nadu'],['TS','Telangana'],['TR','Tripura'],['UP','Uttar Pradesh'],['UK','Uttarakhand']];
const stateName=c=>(GST_STATES.find(s=>s[0]===c)||[c,c])[1];
async function zbInit(){const cl=window.claude;if(!cl||!cl.use) return;try{mcp=await cl.use('mcp');}catch(e){mcp=null;}if(mcp) render();}
function zbErr(e){const c=e&&e.code;
  if(c==='needs_reauth') return 'Zoho Books needs reconnecting: claude.ai → Settings → Connectors.';
  if(c==='server_not_connected'||c==='selection_required') return 'Add the Zoho Books connector in claude.ai → Settings → Connectors.';
  if(c==='not_in_manifest'||c==='approval_required') return 'Zoho Books access was not allowed for this app. Try again and choose Allow.';
  if(c==='blocked_by_policy') return 'Your organisation blocks this Zoho Books action.';
  if(c==='server_unavailable'||c==='upstream_error') return 'Zoho Books did not answer. Check Zoho before trying again – the action may have gone through.';
  if(c==='tool_error'){let m=e.message||'';try{const j=JSON.parse(m);m=(j.data&&j.data.message)||j.message||m;}catch(_){}return 'Zoho Books: '+String(m).slice(0,200);}
  return 'Zoho Books error'+(e&&e.message?': '+String(e.message).slice(0,160):'');}
async function zb(tool,input){
  const r=await mcp.callTool(ZB,tool,input||{});let p=r.payload;
  if(typeof p==='string'){try{p=JSON.parse(p);}catch(_){}}
  if(p&&p.data&&p.status) p=p.data;
  if(p&&p.code!==undefined&&p.code!==0) throw {code:'tool_error',message:p.message||('code '+p.code)};
  return p||{};
}
function zcfg(){S.settings.zoho=S.settings.zoho||{};return S.settings.zoho;}
async function zbOrg(){const z=zcfg();if(z.orgId) return z.orgId;const r=await zb('list_organizations');const o=(r.organizations||[]).find(x=>x.is_default_org)||(r.organizations||[])[0];if(!o) throw {message:'No Zoho Books organisation found'};z.orgId=o.organization_id;z.orgState=o.state_code||'WB';z.orgName=o.name;saveSettings();return z.orgId;}
async function zbTaxes(){const z=zcfg();if(z.tax&&z.tax.intra) return z.tax;const org=await zbOrg();const r=await zb('list_taxes',{query_params:{organization_id:org,per_page:200}});
  const t=r.taxes||[];const g=t.find(x=>x.tax_specification==='intra'&&x.tax_percentage===18)||{};const i=t.find(x=>x.tax_specification==='inter'&&x.tax_percentage===18)||{};
  z.tax={intra:g.tax_id||'',inter:i.tax_id||''};saveSettings();return z.tax;}
function zmap(){S.catalog.zmap=S.catalog.zmap||{};return S.catalog.zmap;}
function zbBusy(msg){ZST.busy=msg;S.busy=msg;render();}
// ---------- sync prices ----------
async function zbSync(){
  if(!mcp){toast('Open this app on claude.ai to use Zoho Books.');return;}
  try{
    zbBusy('Reading items from Zoho Books…');const org=await zbOrg();await zbTaxes();
    let page=1,all=[];for(;;){const r=await zb('list_items',{query_params:{organization_id:org,per_page:200,page,filter_by:'Status.Active'}});all=all.concat(r.items||[]);
      zbBusy(`Reading items from Zoho Books… ${all.length}`);if(!(r.page_context&&r.page_context.has_more_page)||page>20) break;page++;}
    const apple=new Set((S.settings.apple||[]).map(a=>a.name));const old=S.catalog.byName||{};const zm={};let changed=0,added=0;const items=S.catalog.items.slice();const idx=new Map(items.map((it,i)=>[it.n,i]));
    const z=zcfg();
    for(const it of all){
      const tp=it.item_tax_preferences||[];const ti=(tp.find(x=>x.tax_specification==='intra')||{}).tax_id||'',to=(tp.find(x=>x.tax_specification==='inter')||{}).tax_id||'';
      zm[it.name]={id:it.item_id,vendor:it.vendor_name||'',ti,to,pur:+it.purchase_rate||0,unit:it.unit||'',type:it.product_type||'goods'};
      if(/^installation/i.test(it.name)) z.installItemId=it.item_id;
      if(apple.has(it.name)||it.product_type==='service') continue;
      const row={n:it.name,sku:it.sku||'',hsn:it.hsn_or_sac||'',rate:+it.rate||0,pur:+it.purchase_rate||0};
      if(idx.has(it.name)){const o=items[idx.get(it.name)];if(o.rate!==row.rate||o.pur!==row.pur) changed++;items[idx.get(it.name)]=row;}
      else{items.push(row);added++;}
    }
    S.catalog=indexCatalog({items,updated:new Date().toISOString().slice(0,10),source:'Zoho Books',zmap:zm});saveCatalog();saveSettings();
    zbBusy(null);toast(`Synced ${all.length} Zoho items · ${changed} price changes · ${added} new.`);renderSheet();render();
  }catch(e){zbBusy(null);toast(zbErr(e));}
}
// ---------- estimate ----------
function zbLines(p,T,tierRes,intra){
  const zm=zmap(),z=zcfg(),tx=z.tax||{};const lines=[];let missing=0;
  const order=AREA_ORDER||[];const ix=a=>{const k=order.indexOf(a);return k<0?99:k;};const items=tierRes.items.slice().sort((a,b)=>ix(a.area)-ix(b.area));
  for(const i of items){if(!i.qty) continue;const m=zm[i.item];if(i.byClient){lines.push({name:i.item,description:i.tbc?'Cost confirmed at the site survey.':'Supplied and installed by the client.',quantity:i.qty,rate:0,product_type:'goods'});continue;}const where=Object.entries(i.place).filter(([,q])=>q).map(([k,q])=>`${k} ×${q}`).join(', ');
    const l={name:i.item.slice(0,100),description:where.slice(0,2000),quantity:i.qty,rate:Math.round(i.rate*100)/100,tax_id:(intra?(m&&m.ti)||tx.intra:(m&&m.to)||tx.inter)||undefined};
    if(m) l.item_id=m.id;else{missing++;if(i.hsn) l.hsn_or_sac=i.hsn;l.product_type='goods';}
    lines.push(l);}
  const inst={name:'Installation and Integration',description:`${Math.round(S.settings.pricing.install*100)}% of hardware excluding Apple and Sonos products (minimum ${inr(S.settings.pricing.minInstall)})`,quantity:1,rate:Math.round(tierRes.install*100)/100,tax_id:(intra?tx.intra:tx.inter)||undefined};
  if(z.installItemId) inst.item_id=z.installItemId;else{inst.product_type='service';inst.hsn_or_sac='995461';}
  lines.push(inst);
  return {lines,missing};
}
async function zbEstimateDialog(){
  if(!mcp){toast('Open this app on claude.ai to use Zoho Books.');return;}
  const p=P();const tiers=tiersOn(p);const t=tiers.includes(S.tier)?S.tier:tiers[0];p.zoho=p.zoho||{};
  const r=calc(p)[t];const cust=p.zoho.customer;const prev=(p.zoho.est||{})[t];
  dialog(`<h3>Send to Zoho Books</h3>
   <div class="sub" style="margin-bottom:8px">Creates a <b>draft estimate</b> in Zoho Books. Nothing is emailed to the client.</div>
   <label class="f">Package<select id="zb-tier">${tiers.map(k=>`<option value="${k}" ${k===t?'selected':''}>${esc(TIER_META[k].name)} – ${inr(calc(p)[k].total)} incl. GST</option>`).join('')}</select></label>
   <div style="margin-top:10px"><div class="lab">Customer in Zoho</div>
    ${cust?`<div class="row"><b style="flex:1">${esc(cust.name)}</b><span class="muted">${esc(stateName(cust.state||''))}</span><button class="btn sm" data-zact="cust-change">Change</button></div>`:
    `<div class="row"><input type="text" id="zb-q" value="${esc(ZST.q||p.client||'')}" placeholder="Search Zoho customers" style="flex:1"><button class="btn sm" data-zact="cust-search">Search</button></div>
     <div id="zb-res">${ZST.customers.length?ZST.customers.map(c=>`<button class="btn sm" style="margin:4px 4px 0 0" data-zact="cust-pick" data-id="${c.contact_id}" data-n="${esc(c.contact_name)}" data-s="${esc(c.place_of_contact||'')}">${esc(c.contact_name)}${c.place_of_contact?' · '+esc(c.place_of_contact):''}</button>`).join(''):'<div class="muted" style="margin-top:4px">Search, or create a new customer below.</div>'}</div>
     <details style="margin-top:8px"><summary>Create a new customer</summary><div class="kv" style="margin-top:8px">
      <label class="f">Name<input type="text" id="zb-cn" value="${esc(p.client||'')}"></label>
      <label class="f">Mobile<input type="tel" id="zb-cm"></label>
      <label class="f">Email<input type="email" id="zb-ce"></label>
      <label class="f">State<select id="zb-cs">${GST_STATES.map(([c,n])=>`<option value="${c}" ${c===(zcfg().orgState||'WB')?'selected':''}>${n}</option>`).join('')}</select></label>
      <label class="f">GSTIN (if a business)<input type="text" id="zb-cg" maxlength="15"></label>
      <label class="f">Address<input type="text" id="zb-ca" value="${esc(p.site||'')}"></label></div>
      <button class="btn sm" data-zact="cust-create" style="margin-top:8px">Create customer in Zoho</button></details>`}
   </div>
   ${prev?`<div class="warnbox" style="margin-top:10px">This package was sent before as <b>${esc(prev.number)}</b>. Sending again updates that estimate.</div>`:''}
   <div class="row" style="margin-top:12px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" data-zact="est-go" ${cust?'':'disabled'}>${prev?'Update estimate':'Create draft estimate'}</button></div>`);
}
async function zbSearchCustomers(){
  const q=($('#zb-q')||{}).value||'';ZST.q=q;
  try{const org=await zbOrg();const r=await zb('list_contacts',{query_params:{organization_id:org,contact_type:'customer',search_text:q.slice(0,100),per_page:10}});ZST.customers=r.contacts||[];if(!ZST.customers.length) toast('No Zoho customer matches "'+q+'".');}
  catch(e){toast(zbErr(e));}
  zbEstimateDialog();
}
function zbSetCustomer(p,id,name,state){p.zoho=p.zoho||{};p.zoho.customer={id,name,state};const home=zcfg().orgState||'WB';
  p.clientState=state&&state!==home?'Other':S.settings.business.state;saveProject(p);}
async function zbCreateCustomer(){
  const p=P();const name=$('#zb-cn').value.trim(),mob=$('#zb-cm').value.trim(),em=$('#zb-ce').value.trim(),st=$('#zb-cs').value,gst=$('#zb-cg').value.trim().toUpperCase(),addr=$('#zb-ca').value.trim();
  if(!name){toast('Enter the customer name.');return;}
  if(gst&&!/^[0-9]{2}[A-Z0-9]{13}$/.test(gst)){toast('That GSTIN does not look right (15 characters).');return;}
  const btn=document.querySelector('[data-zact="cust-create"]');if(btn) btn.disabled=true;
  try{const org=await zbOrg();const parts=name.split(' ');
    const body={contact_name:name,contact_type:'customer',customer_sub_type:gst?'business':'individual',gst_treatment:gst?'business_gst':'consumer',place_of_contact:st,
      billing_address:{address:addr,state:stateName(st),country:'India'}};
    if(gst){body.gst_no=gst;body.company_name=name;}
    if(mob||em) body.contact_persons=[{first_name:parts[0],last_name:parts.slice(1).join(' '),mobile:mob,email:em,is_primary_contact:true}];
    const r=await zb('create_contact',{query_params:{organization_id:org},body});const c=r.contact||{};
    if(!c.contact_id) throw {message:'Zoho did not return the new customer.'};
    if(mob) p.phone=mob;if(em) p.email=em;zbSetCustomer(p,c.contact_id,c.contact_name||name,st);toast('Customer created in Zoho Books.');zbEstimateDialog();
  }catch(e){if(btn) btn.disabled=false;toast(zbErr(e));}
}
async function zbSendEstimate(){
  const p=P();const t=$('#zb-tier').value;const cust=p.zoho&&p.zoho.customer;if(!cust) return;
  const home=zcfg().orgState||'WB';const intra=(cust.state||home)===home;
  const btn=document.querySelector('[data-zact="est-go"]');if(btn){btn.disabled=true;btn.textContent='Sending…';}
  try{const org=await zbOrg();await zbTaxes();
    const res=calc(p)[t];const {lines,missing}=zbLines(p,t,res,intra);
    const hasStrip=res.items.some(i=>/Strip/.test(i.item));
    const body={customer_id:cust.id,reference_number:(p.client+' – '+TIER_META[t].name).slice(0,50),date:new Date().toISOString().slice(0,10),
      expiry_date:new Date(Date.now()+(S.settings.pricing.validityDays||15)*864e5).toISOString().slice(0,10),
      line_items:lines,is_inclusive_tax:false,
      terms:'Payment schedule: '+payText(),
      notes:`${TIER_META[t].name} package${p.site?' – '+p.site:''}. Device positions are confirmed at the site survey.${hasStrip?' Strip light charges may vary with the final strip length.':''} ${HUB_REQ}${(res.hubNotes||[]).length?' '+res.hubNotes.join('. ')+'.':''}${(res.boxes||[]).length?' '+BOX_TXT:''}${res.hasVrf?' '+(p.vrf&&p.vrf.brand?'VRF system: '+p.vrf.brand+'. ':'')+VRF_TXT:''}`.slice(0,5000)};
    if(!intra) body.place_of_supply=cust.state;
    if(res.disc>0){body.discount=Math.round(res.disc*100)/100;body.discount_type='entity_level';body.is_discount_before_tax=true;}
    p.zoho.est=p.zoho.est||{};const prev=p.zoho.est[t];let r;
    if(prev){body.custom_fields=[];r=await zb('update_estimate',{query_params:{organization_id:org},path_variables:{estimate_id:prev.id},body});}
    else r=await zb('create_estimate',{query_params:{organization_id:org,send:false},body});
    const est=r.estimate||{};
    p.zoho.est[t]={id:est.estimate_id||(prev&&prev.id),number:est.estimate_number||(prev&&prev.number)||'',total:est.total,at:new Date().toISOString()};p.pkg=t;saveProject(p);ntAuto(p,'Zoho estimate '+p.zoho.est[t].number);
    closeDialog();render();
    const diff=est.total!=null?Math.abs(est.total-res.total):0;
    toast(`${prev?'Updated':'Created'} ${p.zoho.est[t].number} in Zoho Books${est.total!=null?' · '+inr(est.total):''}${diff>2?' (differs from the app by '+inr(diff)+' – check rounding)':''}${missing?` · ${missing} item(s) not in Zoho were added by name`:''}.`);
  }catch(e){if(btn){btn.disabled=false;btn.textContent='Try again';}toast(zbErr(e));}
}
// ---------- purchase orders ----------
async function zbPODialog(){
  if(!mcp){toast('Open this app on claude.ai to use Zoho Books.');return;}
  const p=P();const tiers=tiersOn(p);const t=tiers.includes(S.tier)?S.tier:tiers[0];const res=calc(p)[t];const zm=zmap();
  if(!Object.keys(zm).length){toast('Sync prices from Zoho Books first (Settings → Zoho Books).');return;}
  const groups={},none=[];for(const i of res.items){const m=zm[i.item];if(!i.qty||i.byClient) continue;if(!m||!m.vendor){none.push(i.item);continue;}(groups[m.vendor]=groups[m.vendor]||[]).push({i,m});}
  ZST.po={t,groups};const done=(p.zoho&&p.zoho.po&&p.zoho.po[t])||[];
  dialog(`<h3>Purchase orders – ${esc(TIER_META[t].name)}</h3><div class="sub">Creates one <b>draft</b> purchase order per vendor at your purchase rates. Nothing is sent to vendors.</div>
   <table class="bom" style="margin-top:8px"><thead><tr><th>Vendor</th><th class="r">Lines</th><th class="r">Before GST</th></tr></thead><tbody>
   ${Object.entries(groups).map(([v,ls])=>`<tr><td>${esc(v)}</td><td class="r">${ls.length}</td><td class="r">${inr(ls.reduce((s,{i,m})=>s+i.qty*(m.pur||i.pur||0),0))}</td></tr>`).join('')}</tbody></table>
   ${none.length?`<div class="warnbox" style="margin-top:8px">No Zoho vendor for: ${esc(none.map(cleanName).join(', '))}. Order these separately.</div>`:''}
   ${done.length?`<div class="warnbox" style="margin-top:8px">Purchase orders were already created for this package: ${esc(done.map(d=>d.number).join(', '))}. Creating again makes new ones.</div>`:''}
   <div class="row" style="margin-top:12px"><span class="spacer"></span><button class="btn" data-act="close-dlg">Cancel</button><button class="btn pri" data-zact="po-go" ${Object.keys(groups).length?'':'disabled'}>Create ${Object.keys(groups).length} draft PO${Object.keys(groups).length===1?'':'s'}</button></div>`);
}
async function zbCreatePOs(){
  const p=P();const {t,groups}=ZST.po||{};if(!t) return;const btn=document.querySelector('[data-zact="po-go"]');if(btn){btn.disabled=true;btn.textContent='Creating…';}
  const made=[],failed=[];
  try{const org=await zbOrg();const tx=await zbTaxes();const home=zcfg().orgState||'WB';
    if(!ZST.vendors){const r=await zb('list_contacts',{query_params:{organization_id:org,contact_type:'vendor',per_page:200}});ZST.vendors=r.contacts||[];}
    for(const [v,ls] of Object.entries(groups)){
      const ven=ZST.vendors.find(c=>c.contact_name.trim().toLowerCase()===v.trim().toLowerCase());if(!ven){failed.push(v+' (vendor not found)');continue;}
      const intra=(ven.place_of_contact||home)===home;
      const body={vendor_id:ven.contact_id,reference_number:(p.client+' – '+TIER_META[t].name).slice(0,50),date:new Date().toISOString().slice(0,10),
        line_items:ls.map(({i,m})=>({item_id:m.id,quantity:String(i.qty),rate:Math.round((m.pur||i.pur||0)*100)/100,tax_id:(intra?m.ti||tx.intra:m.to||tx.inter)||undefined})),
        notes:`For ${p.client}${p.site?', '+p.site:''} (${TIER_META[t].name} package).`};
      if(!intra) body.source_of_supply=ven.place_of_contact;
      try{const r=await zb('create_purchase_order',{query_params:{organization_id:org},body});const po=r.purchaseorder||{};made.push({vendor:v,id:po.purchaseorder_id,number:po.purchaseorder_number||'PO'});}
      catch(e){failed.push(v+': '+zbErr(e));}
    }
  }catch(e){failed.push(zbErr(e));}
  p.zoho=p.zoho||{};p.zoho.po=p.zoho.po||{};p.zoho.po[t]=(p.zoho.po[t]||[]).concat(made);saveProject(p);closeDialog();render();
  toast((made.length?`Created ${made.map(m=>m.number).join(', ')} in Zoho Books.`:'')+(failed.length?' Not created: '+failed.join('; '):''));
}
async function zbSalesOrder(p){
  if(!mcp) return;const t=pkgOf(p);const est=((p.zoho||{}).est||{})[t];const cust=p.zoho&&p.zoho.customer;
  if(!est||!cust){toast('Send the '+TIER_META[t].name+' package to Zoho as an estimate first.');return;}
  const prev=((p.zoho||{}).so||{})[t];if(prev&&!S.soAgain){S.soAgain=true;toast(`A sales order (${prev.number}) already exists for this package. Tap again to create another.`);return;}S.soAgain=false;
  toast('Creating the sales order in Zoho…');
  try{const org=await zbOrg();await zbTaxes();const home=zcfg().orgState||'WB';const intra=(cust.state||home)===home;const res=calc(p)[t];const {lines}=zbLines(p,t,res,intra);
    const body={customer_id:cust.id,estimate_id:est.id,reference_number:(est.number+' – '+p.client).slice(0,50),date:today(),line_items:lines.map(l=>Object.assign({},l,{quantity:l.quantity})),terms:'Payment schedule: '+payText(),
      notes:`${TIER_META[t].name} package${p.site?' – '+p.site:''}.`};
    if(!intra) body.place_of_supply=cust.state;
    if(res.disc>0){body.discount=String(Math.round(res.disc*100)/100);body.discount_type='entity_level';body.is_discount_before_tax=true;}
    const r=await zb('create_sales_order',{query_params:{organization_id:org},body});const so=r.salesorder||{};
    p.zoho.so=p.zoho.so||{};p.zoho.so[t]={id:so.salesorder_id,number:so.salesorder_number||'SO'};saveProject(p);render();toast(`Created ${p.zoho.so[t].number} in Zoho Books (draft).`);
  }catch(e){toast(zbErr(e));}
}
function zbQuoteBar(p){
  if(!mcp) return '';const e=(p.zoho&&p.zoho.est)||{};const t=S.tier;
  return `<div class="row zbbar"><button class="btn" data-zact="est">${ICON.upload}Send to Zoho estimate</button><button class="btn" data-zact="po">Purchase orders</button>${e[t]?`<span class="pill good">${esc(e[t].number)} in Zoho</span>`:''}</div>`;
}
function zbSettingsCard(){
  const z=(S.settings&&S.settings.zoho)||{};const n=Object.keys((S.catalog&&S.catalog.zmap)||{}).length;
  if(!mcp) return `<div class="card"><h3>Zoho Books</h3><div class="sub">Open this app on claude.ai with the Zoho Books connector added to sync prices and send estimates.</div></div>`;
  return `<div class="card"><h3>Zoho Books</h3><div class="sub">${z.orgName?'Connected to '+esc(z.orgName)+'. ':''}${n?n+' Zoho items linked. ':''}Sync pulls selling rates, purchase rates, HSN codes and vendors straight from Zoho – no CSV needed.</div>
   <button class="btn pri" data-zact="sync" ${ZST.busy?'disabled':''}>${ICON.upload}Sync prices from Zoho Books</button></div>`;
}
document.addEventListener('click',e=>{const a=e.target.closest('[data-zact]');if(!a) return;e.preventDefault();const p=P();
  switch(a.dataset.zact){
    case 'sync': zbSync();break;
    case 'est': ZST.customers=[];zbEstimateDialog();break;
    case 'po': zbPODialog();break;
    case 'cust-search': zbSearchCustomers();break;
    case 'cust-pick': zbSetCustomer(p,a.dataset.id,a.dataset.n,a.dataset.s);zbEstimateDialog();break;
    case 'cust-change': p.zoho.customer=null;saveProject(p);ZST.customers=[];zbEstimateDialog();break;
    case 'cust-create': zbCreateCustomer();break;
    case 'est-go': zbSendEstimate();break;
    case 'po-go': zbCreatePOs();break;
  }});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='zb-q'){e.preventDefault();zbSearchCustomers();}});

