// Column Sections 0.7.0
(function columnSections(){
 const getPlan=(sections,count,key=breakpoint(count))=>sections.map((s,i)=>{const placement=s?.column_layout||{};const n=Number(placement[key]);return {i,col:Number.isInteger(n)&&n>=1&&n<=count?n-1:i%count,footer:placement.region==="footer"}});
 const breakpoint=count=>count===1?"mobile":count===2?"tablet":"desktop";
 const ordered=(sections,count,profile=breakpoint(count))=>{const key=profile+"_order";return getPlan(sections,count,profile).sort((a,b)=>{const x=sections[a.i].column_layout?.[key],y=sections[b.i].column_layout?.[key];return (Number.isFinite(x)?x:a.i)-(Number.isFinite(y)?y:b.i)||a.i-b.i})};
 function moveSection(sections,from,col,slot,count,key=breakpoint(count)){
  if(!Number.isInteger(from)||!Number.isInteger(col)||!Number.isInteger(slot)||col<0||col>=count||!sections[from]||sections[from].column_layout?.region==="footer")return false;
  const orderKey=key+"_order";
  const plan=ordered(sections,count,key).filter(p=>!p.footer);
  const lists=Array.from({length:count},(_,i)=>plan.filter(p=>p.col===i).map(p=>p.i));
  const previous=JSON.stringify(lists),source=lists.find(list=>list.includes(from));if(!source)return false;
  source.splice(source.indexOf(from),1);lists[col].splice(Math.max(0,Math.min(slot,lists[col].length)),0,from);
  if(previous===JSON.stringify(lists))return false;
  lists.forEach((list,i)=>list.forEach((index,order)=>{sections[index].column_layout={...sections[index].column_layout,[key]:i+1,[orderKey]:order}}));
  return true;
 }
 const rows=(entries,count,gap,unit=2)=>{const ends=Array(count).fill(0);const result=[];for(const e of entries.filter(x=>!x.footer)){const span=Math.max(1,Math.ceil(e.height/unit));const start=ends[e.col];result.push({...e,start:start+1,span});ends[e.col]=start+span+Math.ceil(gap/unit)}let bottom=Math.max(0,...ends);for(const e of entries.filter(x=>x.footer)){const span=Math.max(1,Math.ceil(e.height/unit));result.push({...e,col:0,start:bottom+1,span});bottom+=span+Math.ceil(gap/unit)}return result};
 const example=[{column_layout:{desktop:1,tablet:1,mobile:1}},{column_layout:{desktop:1,tablet:1,mobile:1}},{column_layout:{desktop:2,tablet:2,mobile:1}},{column_layout:{desktop:3,tablet:2,mobile:1}},{column_layout:{region:"footer"}}];
 const test=(b,msg)=>{if(!b)throw Error(msg)};
 test(getPlan(example,3).map(x=>x.col).join()==="0,0,1,2,1","desktop");
 test(getPlan(example,2).slice(0,4).map(x=>x.col).join()==="0,0,1,1","tablet");
 test(getPlan(example,1).every(x=>x.col===0),"mobile");
 const p=rows(getPlan(example,3).map((x,i)=>({...x,height:[100,50,200,90,30][i]})),3,24);
 test(p[1].start===63&&p[2].start===1&&p[3].start===1&&p[4].start===113,"independent rows and footer");
 test(rows([{col:0,height:101},{col:0,height:1}],1,24)[1].start===64,"rounded heights");
 const sample=()=>JSON.parse(JSON.stringify(example));
 const lane=(s,count,col)=>ordered(s,count).filter(p=>!p.footer&&p.col===col).map(p=>p.i).join();
 const t=sample();test(moveSection(t,0,0,1,3)&&lane(t,3,0)==="1,0","reorder down");
 test(lane(t,2,0)==="0,1"&&lane(t,1,0)==="0,1,2,3","other breakpoints unchanged");
 test(moveSection(t,0,1,1,3)&&lane(t,3,1)==="2,0","cross-column append");
 test(moveSection(t,2,0,0,3)&&lane(t,3,0)==="2,1","cross-column prepend");
 test(!moveSection(t,4,0,0,3),"footer protected");
 test(!moveSection(t,2,0,0,3),"no-op drop");
 test(moveSection(t,3,1,0,3)&&lane(t,3,2)==="","empty column");
 test(moveSection(t,1,2,0,3)&&lane(t,3,2)==="1","drop into empty column");
 test(moveSection(t,3,1,99,3)&&lane(t,3,1)==="0,3","clamp end slot");
 function sortableDestination(sections,count,from,col,domOrder,profile=breakpoint(count)){
  const expected=ordered(sections,count,profile).filter(p=>!p.footer&&p.col===col&&p.i!==from).map(p=>p.i);
  const slot=domOrder.indexOf(from);
  if(slot<0||domOrder.lastIndexOf(from)!==slot||!sections[from]||sections[from].column_layout?.region==="footer")return null;
  const peers=domOrder.filter(i=>i!==from);
  if(peers.length!==expected.length||peers.some((i,n)=>i!==expected[n]))return null;
  return {col,slot};
 }
 const u=sample();
 test(JSON.stringify(sortableDestination(u,3,0,0,[1,0]))==='{"col":0,"slot":1}',"native same-column drop");
 test(JSON.stringify(sortableDestination(u,3,0,1,[0,2]))==='{"col":1,"slot":0}',"native cross-column prepend");
 test(JSON.stringify(sortableDestination(u,3,0,1,[2,0]))==='{"col":1,"slot":1}',"native cross-column append");
 test(sortableDestination(u,3,0,1,[0,0,2])===null,"reject duplicate item");
 test(sortableDestination(u,3,0,1,[0])===null,"reject stale destination");
 test(sortableDestination(u,3,4,1,[2,4])===null,"reject footer");
 test(moveSection(u,3,1,1,3)&&JSON.stringify(sortableDestination(u,3,0,2,[0]))==='{"col":2,"slot":0}',"native empty-column drop");
 test(sortableDestination(u,3,0,1,[3,2,0])===null,"reject unrelated reorder");
 const profiles=["desktop","tablet","mobile"];
 const limits={desktop:4,tablet:2,mobile:1};
 const clampCount=(n,max)=>Math.max(1,Math.min(max,Math.floor(Number(n)||1)));
 function profileCount(config,profile){
  const defaultCount=Math.min(limits[profile],clampCount(config.max_columns||3,4));
  return clampCount(config.column_layout?.profiles?.[profile]?.columns??defaultCount,limits[profile]);
 }
 function activeProfile(config,capacity){
  if(capacity<=1)return "mobile";
  if(capacity<Math.max(3,profileCount(config,"desktop")))return "tablet";
  return "desktop";
 }
 function createDraft(config){
  const result={};
  for(const profile of profiles){const count=profileCount(config,profile);const plan=ordered(config.sections||[],count,profile);result[profile]=Array.from({length:count},(_,col)=>plan.filter(p=>!p.footer&&p.col===col).map(p=>p.i))}
  return result;
 }
 function changeColumnCount(lanes,count){
  const next=lanes.map(l=>l.slice());
  while(next.length<count)next.push([]);
  while(next.length>count){const last=next.pop();next[next.length-1].push(...last)}
  return next;
 }
 function removeColumn(lanes,index){
  if(lanes.length<=1||index<0||index>=lanes.length)return lanes;
  const next=lanes.map(l=>l.slice()),removed=next.splice(index,1)[0];
  if(index===0)next[0].unshift(...removed);else next[index-1].push(...removed);
  return next;
 }
 function draftMove(lanes,index,col,slot){
  if(!Number.isInteger(col)||col<0||col>=lanes.length||!Number.isInteger(slot))return false;
  const source=lanes.find(l=>l.includes(index));if(!source)return false;
  const before=JSON.stringify(lanes);
  source.splice(source.indexOf(index),1);lanes[col].splice(Math.max(0,Math.min(slot,lanes[col].length)),0,index);
  return before!==JSON.stringify(lanes)
 }
 function validateDraft(sections,draft){
  const expected=sections.map((s,i)=>s.column_layout?.region==="footer"?null:i).filter(i=>i!==null).join();
  return profiles.every(p=>Array.isArray(draft[p])&&draft[p].length>=1&&draft[p].length<=limits[p]&&draft[p].every(Array.isArray)&&draft[p].flat().slice().sort((a,b)=>a-b).join()===expected&&draft[p].flat().every(Number.isInteger))
 }
 function applyDraft(view,draft){
  if(!validateDraft(view.sections,draft))throw Error("Invalid column arrangement");
  view.column_layout={...view.column_layout,profiles:{...view.column_layout?.profiles}};
  for(const key of profiles){view.column_layout.profiles[key]={...view.column_layout.profiles[key],columns:draft[key].length};draft[key].forEach((lane,col)=>lane.forEach((i,order)=>{view.sections[i].column_layout={...view.sections[i].column_layout,[key]:col+1,[key+"_order"]:order}}))}
  return true;
 }
 function appendPlacedSection(view,section,profile,col){
  if(!section||typeof section!=="object"||Array.isArray(section)||(!section.strategy&&!Array.isArray(section.cards)))throw Error("Invalid new section");
  if((Number(section.column_span)||1)>1)throw Error("Column Sections does not support multi-column spanning; reduce the section width to one column before adding it.");
  if(!profiles.includes(profile)||!Number.isInteger(col)||col<0||col>=profileCount(view,profile))throw Error("Destination column changed");
  const placement={...section.column_layout};delete placement.region;
  for(const key of profiles){
   const count=profileCount(view,key),target=key===profile?col:0;
   const peers=ordered(view.sections,count,key).filter(p=>!p.footer&&p.col===target);
   peers.forEach((p,i)=>{view.sections[p.i].column_layout={...view.sections[p.i].column_layout,[key]:target+1,[key+"_order"]:i}});
   placement[key]=target+1;placement[key+"_order"]=peers.length
  }
  const next={...section,column_layout:placement};
  const footer=view.sections.findIndex(s=>s.column_layout?.region==="footer");
  view.sections.splice(footer<0?view.sections.length:footer,0,next);
  return true
 }
 const draftConfig={max_columns:3,sections:sample(),column_layout:{}};
 const draft=createDraft(draftConfig);
 test(JSON.stringify(draft.desktop)==="[[0,1],[2],[3]]","existing desktop preserved");
 test(JSON.stringify(draft.tablet)==="[[0,1],[2,3]]","existing tablet preserved");
 test(JSON.stringify(draft.mobile)==="[[0,1,2,3]]","existing mobile preserved");
 test(JSON.stringify(changeColumnCount(draft.desktop,1))==="[[0,1,2,3]]","shrink without data loss");
 test(JSON.stringify(changeColumnCount(draft.desktop,4))==="[[0,1],[2],[3],[]]","expand empty column");
 test(JSON.stringify(removeColumn(draft.desktop,0))==="[[0,1,2],[3]]","remove first column");
 test(JSON.stringify(removeColumn(draft.desktop,1))==="[[0,1,2],[3]]","remove middle column");
 draft.desktop=changeColumnCount(draft.desktop,2);
 test(draftMove(draft.desktop,1,1,1)&&JSON.stringify(draft.desktop)==="[[0],[2,1,3]]","draft move");
 test(validateDraft(draftConfig.sections,draft),"valid arrangement");
 test(!validateDraft(draftConfig.sections,{...draft,mobile:[[0,0,2,3]]}),"duplicate rejected");
 test(!validateDraft(draftConfig.sections,{...draft,mobile:[[0,1,2,3,4]]}),"footer rejected");
 test(applyDraft(draftConfig,draft)&&profileCount(draftConfig,"desktop")===2,"save column count");
 test(JSON.stringify(createDraft(draftConfig))===JSON.stringify(draft),"round trip");
 test(activeProfile(draftConfig,3)==="desktop"&&activeProfile(draftConfig,2)==="tablet","profile independent of count");
 test(moveSection(draftConfig.sections,3,0,1,2,"desktop")&&JSON.stringify(createDraft(draftConfig).tablet)==="[[0,1],[2,3]]","two-column desktop move preserves tablet");
 test(activeProfile({...draftConfig,column_layout:{profiles:{desktop:{columns:4}}}},3)==="tablet","four columns fall back when too narrow");
 test(draftConfig.sections[4].column_layout.region==="footer","footer unchanged");
 const addConfig={max_columns:3,sections:sample(),column_layout:{}};
 const added={type:"grid",cards:[{type:"heading",heading:"Test"}],column_layout:{desktop:1,region:"footer",custom:"keep"}};
 test(appendPlacedSection(addConfig,added,"desktop",1),"append native section");
 test(addConfig.sections[4].cards[0].heading==="Test"&&addConfig.sections[4].column_layout.desktop===2&&addConfig.sections[4].column_layout.desktop_order===1,"new section destination");
 test(addConfig.sections[4].column_layout.mobile_order===4&&addConfig.sections[4].column_layout.tablet_order===2,"append in other profiles");
 test(!addConfig.sections[4].column_layout.region&&addConfig.sections[4].column_layout.custom==="keep"&&addConfig.sections[5].column_layout.region==="footer","paste placement and footer protection");
 test(added.column_layout.region==="footer","source untouched");
 test(appendPlacedSection(addConfig,{strategy:{type:"entities",entities:["sensor.test"]}},"tablet",1)&&addConfig.sections[5].strategy.entities[0]==="sensor.test","strategy preserved");
 let invalidAdd=false;try{appendPlacedSection(addConfig,{type:"grid",column_span:2,cards:[]},"desktop",0)}catch{invalidAdd=true}
 test(invalidAdd&&addConfig.sections.length===7,"reject unsupported span");
 if(typeof HTMLElement==="undefined")return {passed:46};
 // Home Assistant frontend adapter
 const HA=(()=>{
  const contracts={
   "hui-view-header":["hass","lovelace","path","config","badges"],
   "hui-view-footer":["hass","lovelace","path","config"],
   "hui-section-edit-mode":["hass","lovelace","path","isStrategy"],
   "ha-sortable":["disabled","group","draggableSelector","handleSelector","rollback","options"]
  };
  const nativeTags=Object.keys(contracts),checks=new Map(),failures=new Map();
  let nativeLoad=null,loadError="",attempts=0;
  function status(tag){
   const ctor=customElements.get(tag);
   if(!ctor)return {state:"missing",detail:"Not registered"};
   if(failures.has(tag))return {state:"incompatible",detail:failures.get(tag)};
   if(checks.get(tag)?.ctor===ctor)return checks.get(tag).result;
   let result;
   try{const el=document.createElement(tag),missing=contracts[tag].filter(p=>!(p in el));result=missing.length?{state:"incompatible",detail:"Missing "+missing.join(", ")}:{state:"ready",detail:"Interface available"}}
   catch(e){result={state:"incompatible",detail:e.message||String(e)}}
   checks.set(tag,{ctor,result});return result
  }
  const available=tag=>status(tag).state==="ready";
  const nativeReady=()=>nativeTags.every(available);
  const registered=()=>!!customElements.get("hui-sections-view")&&nativeTags.every(tag=>!!customElements.get(tag));
  function reportFailure(tag,error){const detail=error?.message||String(error);if(!failures.has(tag))console.warn("Column Sections: "+tag,detail);failures.set(tag,detail)}
  function withTimeout(promise,ms,message){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(message)),ms);Promise.resolve(promise).then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)})})}
  function loadNativeSections(){
   if(registered())return Promise.resolve(true);
   if(nativeLoad)return nativeLoad;
   attempts++;loadError="";
   const run=(async()=>{
    await withTimeout(customElements.whenDefined("hui-view"),3000,"Native view host did not register");
    if(!registered()){
     const loader=document.createElement("hui-view");
     if(typeof loader._createLayoutElement!=="function")throw Error("Native view factory unavailable");
     loader._createLayoutElement({type:"sections",sections:[],cards:[],badges:[]});
     await withTimeout(Promise.all(["hui-sections-view",...nativeTags].map(tag=>customElements.whenDefined(tag))),7000,"Native component registration timed out");
    }
    return registered()
   })();
   nativeLoad=run.catch(e=>{loadError=e.message||String(e);console.warn("Column Sections: "+loadError);return false}).finally(()=>{nativeLoad=null});
   return nativeLoad
  }
  function sectionState(host){
   const expected=host.config?.sections?.length??0,received=Array.isArray(host._sections)?host._sections.filter(s=>s instanceof HTMLElement).length:0;
   if(expected===received&&new Set(host._sections).size===received&&(!expected||host.sectionsReceived))return {state:"ready",detail:received+" of "+expected+" sections received"};
   return {state:host.sectionWaitExpired?"incompatible":"loading",detail:received+" of "+expected+" sections received"}
  }
  function canSave(host){return Array.isArray(host._path)&&typeof host._lovelace?.saveConfig==="function"&&!!host._lovelace.config}
  function capabilities(host){return {version:"0.7.0",loader:{state:nativeReady()?"ready":nativeLoad?"loading":registered()?"incompatible":loadError?"failed":"missing",detail:nativeReady()?"Native components registered":loadError||"Component registration "+(nativeLoad?"in progress":"incomplete"),attempts},sections:sectionState(host),components:Object.fromEntries(nativeTags.map(tag=>[tag,status(tag)])),sectionCreation:{state:host.nativeCreateError?"failed":host.nativeCreateReady?"ready":"untested",detail:host.nativeCreateError|| (host.nativeCreateReady?"Native picker opened successfully":"Checked when Add section is opened")},persistence:{state:canSave(host)?"ready":"missing",detail:canSave(host)?"Dashboard save interface available":"Dashboard context unavailable"},handles:{native:[...host._wrappers.values()].filter(w=>!w.footer&&w.handle).length,fallback:[...host._wrappers.values()].filter(w=>!w.footer&&!w.handle).length}}}
  function watchSections(host){
   clearTimeout(host.sectionTimer);host.sectionWaitExpired=false;
   if(sectionState(host).state!=="ready")host.sectionTimer=setTimeout(()=>{host.sectionWaitExpired=true;host.schedule()},2500)
  }
  function stopObserving(host){host.nativeGeneration=(host.nativeGeneration||0)+1;clearTimeout(host.sectionTimer)}
  const context=(el,host,config)=>Object.assign(el,{hass:host._hass,lovelace:host._lovelace,path:host._path,config});
  const watchedUpdates=new WeakMap();
  function watchUpdate(el,host,onUpdate){
   const promise=el.updateComplete;if(!promise||watchedUpdates.get(el)===promise)return;
   watchedUpdates.set(el,promise);
   Promise.resolve(promise).then(()=>{if(el.isConnected&&onUpdate)onUpdate()}).catch(e=>{if(el.isConnected){reportFailure(el.localName,e);host.schedule()}})
  }
  function chrome(tag,parent,existing,host,config){
   if(!available(tag)||!host._path||!host._lovelace||!host._hass)return null;
   let el=existing;
   try{el ||= document.createElement(tag);context(el,host,config);if(tag==="hui-view-header")el.badges=host._badges;
    if(!existing)parent.append(el);watchUpdate(el,host);return el
   }catch(e){el?.remove();reportFailure(tag,e);return null}
  }
  function detachHandle(w){
   if(!w.handle)return;w.handle.style.touchAction=w.oldTouch;w.handle.style.cursor=w.oldCursor;w.handle.hidden=w.oldHidden;w.handle.removeEventListener("keydown",w.key);w.handle=null
  }
  function bindHandle(w,host){
   const editor=w.editor;if(!editor)return;
   const apply=()=>{if(w.editor!==editor||!host._edit)return;const h=editor.shadowRoot?.querySelector(".handle")||editor.querySelector(":scope > .handle");if(!h){detachHandle(w);w.fallback.hidden=!!w.footer||!available("ha-sortable");w.controls.hidden=!!w.footer;return}
    if(w.handle!==h){detachHandle(w);w.handle=h;w.oldTouch=h.style.touchAction;w.oldCursor=h.style.cursor;w.oldHidden=h.hidden;w.key=e=>{if(w.footer)return;if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();e.stopPropagation();host.step(w,e.key==="ArrowUp"?-1:1)}else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){const col=w.col+(e.key==="ArrowLeft"?-1:1);if(col>=0&&col<host.count()){e.preventDefault();e.stopPropagation();host.moveColumn(w.index,col,host.count())}}};h.addEventListener("keydown",w.key)}
    h.hidden=!!w.footer||!available("ha-sortable");h.style.touchAction="none";h.style.cursor=w.footer?"default":"grab";w.fallback.hidden=true;w.controls.hidden=!!w.footer||available("ha-sortable");
   };apply();watchUpdate(editor,host,apply)
  }
  function unwrapSection(w,host){
   if(!w.editor)return;
   detachHandle(w);host.place(w.node,w.section,0);w.editor.remove();w.editor=null
  }
  function sectionEditor(w,host,config){
   if(available("hui-section-edit-mode")&&host._path&&host._hass&&host._lovelace){
    try{
     if(!w.editor){w.editor=document.createElement("hui-section-edit-mode");w.node.insertBefore(w.editor,w.controls);host.place(w.editor,w.section,0)}
     Object.assign(w.editor,{hass:host._hass,lovelace:host._lovelace,path:[...host._path,"sections",w.index],isStrategy:!!config.strategy});bindHandle(w,host);return
    }catch(e){reportFailure("hui-section-edit-mode",e)}
   }
   unwrapSection(w,host);w.controls.hidden=!!w.footer;w.fallback.hidden=!!w.footer||!available("ha-sortable")
  }
  async function updateView(host,change){
   if(!host._edit||host.saving||!canSave(host)||sectionState(host).state!=="ready"){host.notice.textContent="Layout save unavailable: dashboard context or section content is incomplete.";return false}
   host.saving=true;try{const all=structuredClone(host._lovelace.config),view=host._path.reduce((x,k)=>x?.[k],all);if(!view||view.path!==host.config.path||!Array.isArray(view.sections))throw Error("View changed");if(change(view)===false)return false;await host._lovelace.saveConfig(all);host.notice.textContent="";return true}catch(e){host.notice.textContent="Layout save failed: "+e.message;return false}finally{host.saving=false;host.schedule()}
  }
  function setHass(host,h){for(const el of [host.header,host.nativeFooter,...[...host._wrappers.values()].map(x=>x.editor)])if(el){try{el.hass=h;watchUpdate(el,host)}catch(e){reportFailure(el.localName,e);host.schedule()}}}
  function itemData(el,index){el.sortableData=index}
  function observeNative(host){
   const generation=host.nativeGeneration=(host.nativeGeneration||0)+1;
   const refresh=()=>{if(host.nativeGeneration===generation&&host.isConnected){host.schedule()}};
   if(!host.nativeWatching){host.nativeWatching=true;for(const tag of nativeTags)customElements.whenDefined(tag).then(()=>{if(host.isConnected){host.schedule()}})}
   loadNativeSections().then(refresh);watchSections(host)
  }
  function retryNative(host){if(!nativeLoad){checks.clear();failures.clear();loadError="";host.nativeCreateError="";host.nativeCreateReady=false}observeNative(host);host.schedule()}
  function sectionAppendFromDialog(base,proposed,path){
   const read=(config)=>path.reduce((v,k)=>v?.[k],config);
   const before=read(base),after=read(proposed);
   if(!Array.isArray(before?.sections)||!Array.isArray(after?.sections)||after.sections.length!==before.sections.length+1)throw Error("Unexpected native section save");
   const proposedBase=structuredClone(proposed);read(proposedBase).sections.pop();
   if(JSON.stringify(proposedBase)!==JSON.stringify(base))throw Error("Native dialog attempted changes outside the new section");
   return structuredClone(after.sections[after.sections.length-1])
  }
  function createSectionLovelace(host,profile,col){
   const actual=host._lovelace,path=host._path.slice(),base=structuredClone(actual.config),snapshot=JSON.stringify(base);
   let used=false;
   const saveConfig=async proposed=>{
    if(used)return;used=true;
    try{
     if(!host.isConnected||!host._edit||!canSave(host)||JSON.stringify(host._path)!==JSON.stringify(path)||host._lovelace.urlPath!==actual.urlPath||JSON.stringify(host._lovelace.config)!==snapshot)throw Error("Dashboard changed while Add section was open. Reopen the dialog and try again.");
     const section=sectionAppendFromDialog(base,proposed,path);
     const ok=await updateView(host,v=>appendPlacedSection(v,section,profile,col));
     if(!ok)throw Error(host.notice.textContent||"Section could not be saved");
    }catch(e){host.notice.textContent="Add section failed: "+e.message;actual.showToast?.({message:host.notice.textContent,duration:6000});host.schedule()}
   };
   return new Proxy(actual,{get(target,key){if(key==="config")return base;if(key==="saveConfig")return saveConfig;const value=Reflect.get(target,key,target);return typeof value==="function"?value.bind(target):value}})
  }
  async function openNativeSection(host,profile,col){
   await loadNativeSections();
   if(!customElements.get("hui-sections-view"))throw Error("Stock Sections view unavailable");
   if(!host.isConnected||!host._edit||!canSave(host)||sectionState(host).state!=="ready")return false;
   const bridge=createSectionLovelace(host,profile,col),stock=document.createElement("hui-sections-view");
   if(typeof stock._createSection!=="function")throw Error("Native Add section entry point unavailable");
   let detail;
   stock.lovelace=bridge;stock.path=host._path.slice();stock.hass=host._hass;
   stock.addEventListener("show-dialog",e=>{e.stopPropagation();detail=e.detail},{once:true});
   stock._createSection();
   if(detail?.dialogTag!=="hui-dialog-create-section"||typeof detail.dialogImport!=="function"||detail.dialogParams?.lovelace!==bridge||JSON.stringify(detail.dialogParams.containerPath)!==JSON.stringify(host._path))throw Error("Native Add section dialog contract changed");
   await withTimeout(detail.dialogImport(),7000,"Native Add section dialog loading timed out");
   if(!customElements.get(detail.dialogTag))throw Error("Native Add section dialog did not register");
   if(!host.isConnected||!host._edit||JSON.stringify(host._path)!==JSON.stringify(detail.dialogParams.containerPath))return false;
   host.dispatchEvent(new CustomEvent("show-dialog",{detail,bubbles:true,composed:true}));
   host.nativeCreateReady=true;host.nativeCreateError="";return true
  }
  class ConnectedSort {
   constructor(options){this.options=options;this.active=null;this.lists=new Map()}
   attach(list,col,mount){
    const sort=document.createElement("ha-sortable");sort.setAttribute("disabled","");
    const entry={sort,list,col,configured:false,listeners:[]};this.lists.set(sort,entry);
    const on=(name,fn)=>{const handler=e=>{if(e.composedPath()[0]!==sort)return;e.stopPropagation();fn(e)};sort.addEventListener(name,handler);entry.listeners.push([name,handler])};
    on("drag-start",()=>this.begin(entry));on("item-moved",e=>this.stage(entry,e.detail,false));on("item-added",e=>this.stage(entry,e.detail,true));on("item-removed",()=>{});on("drag-end",()=>this.end(entry));
    try{if(mount)mount(sort);else sort.append(list);return sort}catch(e){this.detach(sort);sort.remove();throw e}
   }
   enable(sort,enabled){
    const entry=this.lists.get(sort);if(!entry)return false;
    if(!available("ha-sortable")){sort.setAttribute("disabled","");if(entry.configured)try{sort.disabled=true}catch{}return false}
    try{if(!entry.configured){Object.assign(sort,{group:this.options.group,draggableSelector:this.options.itemSelector,handleSelector:this.options.handleSelector,rollback:true,options:{direction:"vertical",emptyInsertThreshold:24,animation:150}});entry.configured=true}sort.disabled=!enabled;return enabled}catch(e){reportFailure("ha-sortable",e);sort.setAttribute("disabled","");try{sort.disabled=true}catch{}return false}
   }
   detach(sort){
    const entry=this.lists.get(sort);if(!entry)return;
    if(this.active?.source===entry)this.cancel();
    for(const [name,handler] of entry.listeners)sort.removeEventListener(name,handler);
    if(entry.configured)try{sort.disabled=true}catch(e){reportFailure("ha-sortable",e)}
    this.lists.delete(sort)
   }
   clear(){this.cancel();for(const sort of [...this.lists.keys()])this.detach(sort)}
   cancel(){if(!this.active)return;this.active=null;this.options.onEnd?.(null,null,false)}
   invalidate(){if(this.active)this.active.invalid=true}
   begin(entry){
    if(this.active||!available("ha-sortable")||entry.sort.disabled)return;const state=this.options.snapshot();if(!state||!Array.isArray(state.lanes[entry.col]))return;
    this.active={source:entry,state,original:state.lanes[entry.col].slice(),invalid:false,pending:null};
    this.options.onStart?.()
   }
   stage(entry,detail,added){
    const d=this.active;if(!d||d.invalid)return;
    if((added&&d.source===entry)||(!added&&d.source!==entry)){d.invalid=true;return}
    const from=added?Number(detail?.data):d.original[detail?.oldIndex];
    if(!Number.isInteger(from)||!d.original.includes(from)||!d.state.lanes[entry.col]){d.invalid=true;return}
    if(added&&(!detail?.item||this.options.readItem(detail.item)!==from)){d.invalid=true;return}
    const order=[...entry.list.children].map(n=>this.options.readItem(n)).filter(Number.isInteger);
    const slot=order.indexOf(from),expected=d.state.lanes[entry.col].filter(i=>i!==from);
    if(slot<0||order.lastIndexOf(from)!==slot||JSON.stringify(order.filter(i=>i!==from))!==JSON.stringify(expected)){d.invalid=true;return}
    d.pending={from,col:entry.col,slot}
   }
   end(entry){
    const d=this.active;if(!d||d.source!==entry)return;
    queueMicrotask(()=>{if(this.active!==d)return;this.active=null;const valid=!d.invalid&&this.options.valid(d.state);this.options.onEnd?.(valid?d.pending:null,d.state,!valid)})
   }
  }
  return {available,nativeReady,loadNativeSections,observeNative,stopObserving,retryNative,watchSections,sectionState,capabilities,canSave,chrome,detachHandle,unwrapSection,sectionEditor,updateView,setHass,itemData,reportFailure,openNativeSection,ConnectedSort}
 })();
 let sortableSequence=0;
 class Composition extends HTMLElement{
  constructor(){super();this.attachShadow({mode:"open"});this._sections=[];this.sectionsReceived=false;this.sectionWaitExpired=false;this._badges=[];this._wrappers=new Map();this._cols=[];this._width=0;this._edit=false;this._pending=false;this.sortGroup="column-sections-"+(++sortableSequence);this.layoutDraft=null;this.layoutProfile="desktop";
   this.mainSort=new HA.ConnectedSort({
    group:this.sortGroup,itemSelector:".section",handleSelector:".handle",
    snapshot:()=>{if(!this._edit||this.saving||HA.sectionState(this).state!=="ready")return null;const count=this.count(),profile=this.profile(),sections=this.config.sections;return {count,profile,snapshot:JSON.stringify(sections),lanes:Array.from({length:count},(_,col)=>ordered(sections,count,profile).filter(p=>!p.footer&&p.col===col).map(p=>p.i))}},
    readItem:n=>[...this._wrappers.values()].some(w=>w.node===n)?Number(n.dataset.sectionIndex):null,
    valid:s=>this.isConnected&&this._edit&&this.count()===s.count&&this.profile()===s.profile&&JSON.stringify(this.config.sections)===s.snapshot,
    onStart:()=>this.setAttribute("sorting",""),
    onEnd:(move,state,invalid)=>{this.removeAttribute("sorting");if(!this.isConnected)return;if(move)this.move(move.from,move.col,move.slot,state.count,state.snapshot,state.profile);else{if(invalid)this.notice.textContent="Section move cancelled: layout changed or drop could not be verified.";this.schedule()}}
   });
   this.draftSort=new HA.ConnectedSort({
    group:this.sortGroup+"-layout",itemSelector:".layout-item",handleSelector:".layout-handle",
    snapshot:()=>this.layoutDraft&&!this.layoutSaving?{profile:this.layoutProfile,lanes:this.layoutDraft[this.layoutProfile].map(l=>l.slice())}:null,
    readItem:n=>n.classList.contains("layout-item")&&!n.classList.contains("sortable-fallback")?Number(n.dataset.index):null,
    valid:s=>!!this.layoutDraft&&s.profile===this.layoutProfile&&JSON.stringify(s.lanes)===JSON.stringify(this.layoutDraft[s.profile]),
    onEnd:(move,state)=>{if(!this.layoutDraft)return;if(move)draftMove(this.layoutDraft[state.profile],move.from,move.col,move.slot);this.renderLayout()}
   });
   this.shadowRoot.innerHTML=`<style>
   :host{display:block;flex:1;min-width:0;--row-height:var(--ha-view-sections-row-height,56px);--row-gap:var(--ha-view-sections-row-gap,24px);--column-gap:var(--ha-view-sections-column-gap,32px);--column-max-width:var(--ha-view-sections-column-max-width,500px);--column-min-width:var(--ha-view-sections-column-min-width,320px)}
   .wrapper{box-sizing:content-box;max-width:calc(var(--count, 1) * var(--column-max-width) + (var(--count, 1) - 1) * var(--column-gap));padding:0 var(--column-gap);margin:0 auto}
   hui-view-header{display:block;padding-top:var(--row-gap)}hui-view-footer{display:block}
   .fallback{padding-top:var(--row-gap)}.fallback h1{font-size:var(--ha-font-size-2xl,24px);font-weight:400;margin:0 0 12px}.badges{display:flex;gap:8px;flex-wrap:wrap}
   .columns{display:grid;grid-template-columns:repeat(var(--count,1),minmax(0,1fr));gap:var(--column-gap);align-items:start;padding:var(--row-gap) 0}
   .column{display:flex;flex-direction:column;gap:var(--section-gap,24px);min-width:0}
   :host([editing]) .columns{align-items:stretch}
   :host([editing]) .column{min-height:100px;position:relative}
   .lane{display:flex;flex-direction:column;gap:var(--section-gap,24px);min-width:0}
   .lane>ha-sortable{display:block;min-width:0}
   :host([editing]) .column:empty{min-height:64px;border:1px dashed var(--divider-color);border-radius:var(--ha-section-border-radius,16px)}
   :host([sorting]) .column{min-height:100px}
   .section.sortable-ghost{box-shadow:0 0 0 2px var(--primary-color);background:rgba(var(--rgb-primary-color),.25);opacity:.4}
   .section.sortable-drag{background:var(--card-background-color);box-shadow:0 4px 8px #00000026;cursor:grabbing}
   .drag-fallback{touch-action:none;cursor:grab}
   .section-controls button{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:5px;min-width:32px;min-height:32px}
   .section-controls button ha-icon{--mdc-icon-size:20px}
   .layout-toolbar{display:none;justify-content:flex-end;margin-top:8px}
   :host([editing]) .layout-toolbar{display:flex}
   .layout-action{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:20px;padding:10px 16px;font:inherit;cursor:pointer;background:var(--secondary-background-color);color:var(--primary-text-color)}
   .layout-action.primary{background:var(--primary-color);color:var(--text-primary-color,#fff)}
   .layout-action:disabled,.layout-icon:disabled{opacity:.4;cursor:default}
   .layout-action ha-icon,.layout-icon ha-icon{--mdc-icon-size:20px}
   .layout-dialog{box-sizing:border-box;width:min(860px,calc(100vw - 28px));max-width:860px;max-height:calc(100dvh - 32px);padding:0;border:0;border-radius:var(--ha-border-radius-xl,24px);background:var(--card-background-color);color:var(--primary-text-color);box-shadow:0 16px 48px #0005;overflow:auto}
   .layout-dialog::backdrop{background:#0008}
   .layout-head,.layout-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px 24px}
   .layout-head h2{font-size:20px;font-weight:500;margin:0}
   .layout-body{padding:0 24px 20px;display:flex;flex-direction:column;gap:16px}
   .layout-tabs{display:flex;gap:4px;background:var(--secondary-background-color);border-radius:24px;padding:4px}
   .layout-tabs button{flex:1;border:0;padding:10px 4px;border-radius:20px;color:var(--secondary-text-color);background:transparent;font:inherit;cursor:pointer}
   .layout-tabs button[aria-pressed="true"]{background:var(--card-background-color);color:var(--primary-text-color);box-shadow:0 1px 4px #0002;font-weight:500}
   .layout-summary{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
   .layout-summary span,.layout-hint{color:var(--secondary-text-color);font-size:13px}
   .layout-count{display:flex;align-items:center;gap:8px}
   .layout-count select{font:inherit;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color);padding:6px 8px;border-radius:8px}
   .layout-board{display:grid;grid-template-columns:repeat(var(--draft-count,3),minmax(165px,1fr));gap:12px;overflow-x:auto;padding:3px 2px 8px}
   .layout-lane{border:1px solid var(--divider-color);border-radius:16px;padding:10px;min-width:0;background:var(--secondary-background-color)}
   .layout-lane-head{display:flex;align-items:center;gap:2px;font-size:12px;font-weight:500;margin-bottom:8px}
   .layout-lane-head span{flex:1}
   .layout-icon{display:inline-flex;align-items:center;justify-content:center;min-width:30px;min-height:32px;border:0;background:transparent;color:var(--secondary-text-color);cursor:pointer;border-radius:8px;padding:3px}
   .layout-list{display:flex;flex-direction:column;gap:8px;min-height:92px}
   .layout-list:empty:after{content:"Drop sections here";color:var(--secondary-text-color);font-size:12px;padding:16px 4px;text-align:center;pointer-events:none}
   .layout-item{display:flex;flex-direction:column;gap:6px;border:1px solid var(--divider-color);border-radius:12px;padding:8px;background:var(--card-background-color);min-width:0}
   .layout-item-top{display:flex;align-items:center;gap:6px;min-width:0}
   .layout-item-title{font-size:13px;overflow-wrap:anywhere;flex:1}
   .layout-handle{cursor:grab;touch-action:none}
   .layout-item-controls{display:flex;justify-content:space-between;gap:2px}
   .layout-item-controls .layout-icon{min-width:26px;min-height:28px}
   .layout-error{color:var(--error-color);font-size:13px;min-height:0}
   .layout-error:empty{display:none}
   .compat-report{font-size:13px;color:var(--secondary-text-color)}.compat-report summary{cursor:pointer;padding:6px 0}.compat-report dl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;margin:10px 0}.compat-report dt,.compat-report dd{margin:0;overflow-wrap:anywhere}.compat-report dd{text-align:right}.compat-report .compat-detail{grid-column:1/-1;font-size:12px;margin-bottom:4px}.compat-report .compat-actions{display:flex;flex-wrap:wrap;gap:8px}.compat-report [data-state="ready"]{color:var(--success-color,var(--primary-text-color))}.compat-report [data-state="incompatible"],.compat-report [data-state="failed"]{color:var(--error-color)}.compat-warning{font-size:13px;color:var(--secondary-text-color);margin-top:8px}.compat-warning:empty{display:none}
   .layout-actions{border-top:1px solid var(--divider-color);justify-content:flex-end}
   .layout-dialog .sortable-ghost{opacity:.4;outline:2px solid var(--primary-color)}
   @media(max-width:600px){.layout-body{padding:0 14px 14px}.layout-head,.layout-actions{padding:16px 14px}.layout-board{grid-template-columns:repeat(var(--draft-count,3),minmax(150px,1fr))}}
   .column-add{display:none;position:relative;outline:none;background:none;cursor:pointer;border-radius:var(--ha-section-border-radius,var(--ha-border-radius-xl));border:2px dashed var(--primary-color);order:1;height:calc(var(--row-height) + 2 * (var(--row-gap) + 2px));padding:8px;box-sizing:border-box;width:100%;margin-top:36px;--ha-ripple-color:var(--primary-color);--ha-ripple-hover-opacity:.04;--ha-ripple-pressed-opacity:.12}
   :host([editing]) .column-add{display:block}
   .column-add:focus{border:2px solid var(--primary-color)}
   .column-add:disabled{cursor:default;opacity:.5}
   .column-add .add-section-label{display:none}
   .column-add[data-fallback] .add-section-label{display:block;font:inherit;color:var(--primary-text-color)}
   .column-add[data-fallback] ha-svg-icon{display:none}
   .section{min-width:0;border-radius:var(--ha-section-border-radius,var(--ha-border-radius-xl,16px))}
   .section:has(hui-section[hidden]){display:none}
   .section-controls{display:none;align-items:center;gap:8px;padding:4px 0}.section-controls select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;padding:5px}
   :host([editing]) .section-controls{display:flex}
   .footer{min-width:0}.notice{color:var(--secondary-text-color);font-size:12px}.notice:empty{display:none}
   [hidden]{display:none!important}
   @media(max-width:600px){:host{--column-gap:var(--ha-view-sections-narrow-column-gap,8px)}}
   </style><main class="wrapper"><div class="header"></div><div class="fallback"><h1></h1><div class="badges"></div></div><div class="notice" role="status"></div><div class="compat-warning" role="status"></div><div class="columns"></div><div class="native-footer"></div><div class="footer"></div></main>`;
   this.page=this.shadowRoot.querySelector(".wrapper");this.grid=this.shadowRoot.querySelector(".columns");this.footer=this.shadowRoot.querySelector(".footer");this.notice=this.shadowRoot.querySelector(".notice");
   this.ro=new ResizeObserver(()=>this.schedule());
  }
  get drag(){return this.mainSort.active}
  get layoutDrag(){return this.draftSort.active}
  connectedCallback(){this.ro.observe(this);this.schedule();HA.observeNative(this)}
  disconnectedCallback(){this.closeLayout(true);HA.stopObserving(this);this.mainSort.cancel();this.removeAttribute("sorting");this.ro.disconnect();this.unmountEditor()}
  setConfig(c){this.mainSort.cancel();this.config=c;HA.watchSections(this);this.schedule()}
  set sections(s){const next=Array.isArray(s)?s:[];if(next.length!==this._sections.length||next.some((el,i)=>el!==this._sections[i]))this.mainSort.cancel();this.sectionsReceived=Array.isArray(s);this._sections=next;HA.watchSections(this);this.schedule()}get sections(){return this._sections}
  set badges(b){this._badges=b||[];this.schedule()}
  set hass(h){this._hass=h;HA.setHass(this,h);if(!this.header)this.schedule()}get hass(){return this._hass}
  set lovelace(v){this._lovelace=v;this._edit=!!v?.editMode;if(!this._edit){this.mainSort.cancel();this.closeLayout(true)}this.schedule()}get lovelace(){return this._lovelace}
  set path(p){if(JSON.stringify(p)!==JSON.stringify(this._path))this.mainSort.cancel();this._path=p;this.schedule()}get path(){return this._path}
  schedule(){if(this._pending)return;this._pending=true;queueMicrotask(()=>{this._pending=false;if(this.isConnected&&this.config&&!this.drag)this.renderView()})}
  place(parent,node,i){const before=parent.children[i]||null;if(before===node)return;if(parent.moveBefore&&parent.isConnected&&node.isConnected){try{parent.moveBefore(node,before);return}catch{}}parent.insertBefore(node,before)}
  capacity(){const style=getComputedStyle(this);const gap=parseFloat(style.getPropertyValue("--column-gap"))||32;const min=parseFloat(style.getPropertyValue("--column-min-width"))||320;return Math.max(1,Math.floor((this.clientWidth-gap)/(min+gap)))}
  profile(){return activeProfile(this.config,this.capacity())}
  count(){return profileCount(this.config,this.profile())}
  headerFooter(){
   const fallback=this.shadowRoot.querySelector(".fallback"),box=this.shadowRoot.querySelector(".badges");
   const header=HA.chrome("hui-view-header",this.shadowRoot.querySelector(".header"),this.header,this,this.config.header);
   if(header){this.header=header;fallback.hidden=true}
   else{this.header?.remove();this.header=null;fallback.hidden=false;fallback.querySelector("h1").textContent=this.config.column_layout?.title||this.config.title||"";const keep=new Set(this._badges);for(const n of [...box.children])if(!keep.has(n))n.remove();this._badges.forEach((b,i)=>this.place(box,b,i))}
   const footer=HA.chrome("hui-view-footer",this.shadowRoot.querySelector(".native-footer"),this.nativeFooter,this,this.config.footer);if(footer)this.nativeFooter=footer;else{this.nativeFooter?.remove();this.nativeFooter=null}
  }
  save(change){return HA.updateView(this,change)}
  async addSection(col=this.count()-1){
   if(!this._edit||this.saving||this.creatingSection||this.drag||this.layoutDraft||!HA.canSave(this)||HA.sectionState(this).state!=="ready")return;
   const profile=this.profile();if(col<0||col>=this.count())return;
   if(this.nativeCreateError)return this.save(v=>appendPlacedSection(v,{type:"grid",cards:[{type:"heading",heading:this._hass?.localize?.("ui.panel.lovelace.editor.section.default_section_title")||"New section"}]},profile,col));
   this.creatingSection=true;this.schedule();
   try{await HA.openNativeSection(this,profile,col);this.notice.textContent=""}
   catch(e){this.nativeCreateError=e.message||String(e);console.warn("Column Sections: native Add section unavailable",e);this.notice.textContent="Native Add section unavailable. Use Add empty section, or retry native loading in Column layout."}
   finally{this.creatingSection=false;this.schedule()}
  }
  move(index,col,slot,count,snapshot,profile=this.profile()){return this.save(v=>{if(snapshot&&JSON.stringify(v.sections)!==snapshot)throw Error("Sections changed during drag");return moveSection(v.sections,index,col,slot,count,profile)})}
  moveColumn(index,col,count){const slot=ordered(this.config.sections,count,this.profile()).filter(p=>!p.footer&&p.col===col&&p.i!==index).length;return this.move(index,col,slot,count)}
  step(w,delta){const count=this.count(),lane=ordered(this.config.sections,count,this.profile()).filter(p=>!p.footer&&p.col===w.col).map(p=>p.i);const i=lane.indexOf(w.index);if(i>=0&&i+delta>=0&&i+delta<lane.length)this.move(w.index,w.col,i+delta,count)}
  makeColumn(index){
   const lane=document.createElement("div");lane.className="lane";
   const col=document.createElement("div");col.className="column";col.index=index;col.lane=lane;lane.append(col);return col
  }
  makeSection(section){
   const node=document.createElement("div");node.className="section";node.append(section);return {node,section,editor:null}
  }
  makeAddButton(col){
   const add=document.createElement("button");add.type="button";add.className="column-add create-section";const ripple=document.createElement("ha-ripple");const icon=document.createElement("ha-svg-icon");icon.path="M13 3V11H21V3H13M3 21H11V13H3V21M3 3V11H11V3H3M13 16H16V13H18V16H21V18H18V21H16V18H13V16Z";icon.setAttribute("aria-hidden","true");const label=document.createElement("span");label.className="add-section-label";add.append(ripple,icon,label);add.onclick=()=>this.addSection(col.index);col.lane.append(add);col.add=add
  }
  makeSectionControls(w){
   const controls=document.createElement("div");controls.className="section-controls";const fallback=document.createElement("button");fallback.type="button";fallback.className="drag-fallback handle";fallback.title="Drag section";fallback.setAttribute("aria-label","Drag section");const icon=document.createElement("ha-icon");icon.icon="mdi:drag";fallback.append(icon);
   const select=document.createElement("select");select.setAttribute("aria-label","Section column");Object.assign(w,{controls,select,fallback,sig:null});select.onchange=()=>this.moveColumn(w.index,Number(select.value),this.count());controls.append(fallback,select);
   for(const [name,delta] of [["Move section up",-1],["Move section down",1]]){const b=document.createElement("button");b.type="button";b.title=name;b.setAttribute("aria-label",name);const i=document.createElement("ha-icon");i.icon=delta<0?"mdi:chevron-up":"mdi:chevron-down";b.append(i);b.onclick=()=>this.step(w,delta);controls.append(b)}
   w.node.append(controls)
  }
  unwrapColumn(col){
   if(!col.sortable)return;
   const sort=col.sortable;this.mainSort.detach(sort);this.place(col.lane,col,0);sort.remove();col.sortable=null
  }
  unmountEditor(){
   for(const col of this._cols){this.unwrapColumn(col);col.add?.remove();col.add=null}
   for(const w of this._wrappers.values()){HA.unwrapSection(w,this);w.controls?.remove();w.controls=w.select=w.fallback=null}
   this.toolbar?.remove();this.toolbar=null
  }
  updateEditor(count,ready){
   if(!this._edit){this.unmountEditor();return}
   if(!this.toolbar){
    const bar=document.createElement("div");bar.className="layout-toolbar";bar.innerHTML='<button type="button" class="layout-action layout-open"><ha-icon icon="mdi:view-column-outline"></ha-icon>Column layout</button>';bar.querySelector("button").onclick=()=>this.openLayout();this.page.insertBefore(bar,this.grid);this.toolbar=bar
   }
   for(const col of this._cols){
    if(ready&&HA.available("ha-sortable")){
     try{
      if(!col.sortable)col.sortable=this.mainSort.attach(col,col.index,sort=>{this.place(col.lane,sort,0);try{this.place(sort,col,0)}catch(e){this.place(col.lane,col,0);throw e}});
      this.mainSort.enable(col.sortable,!this.saving);
     }catch(e){HA.reportFailure("ha-sortable",e)}
    }
    if(!col.add)this.makeAddButton(col);
    const text=this.creatingSection?"Loading…":this.nativeCreateError?"Add empty section":this._hass?.localize?.("ui.panel.lovelace.editor.section.create_section")||"Add section";
    col.add.disabled=!ready||!!this.creatingSection||!!this.saving;col.add.setAttribute("aria-label",text);col.add.title=text;col.add.querySelector(".add-section-label").textContent=text;col.add.toggleAttribute("data-fallback",!!this.nativeCreateError||!!this.creatingSection)
   }
   const sortable=ready&&HA.available("ha-sortable");
   if(!sortable)for(const col of this._cols)this.unwrapColumn(col);
   for(const w of this._wrappers.values()){
    if(!w.controls)this.makeSectionControls(w);
    w.node.dataset.sectionIndex=String(w.index);HA.itemData(w.node,w.index);
    HA.sectionEditor(w,this,this.config.sections?.[w.index]||{});
    if(w.sig!==String(count)){w.select.replaceChildren(...Array.from({length:count},(_,i)=>new Option("Column "+(i+1),String(i))));w.sig=String(count)}w.select.value=String(w.col);
    if(!sortable){w.controls.hidden=!!w.footer;w.fallback.hidden=true;if(w.handle)w.handle.hidden=true}
    for(const control of w.controls.querySelectorAll("button,select"))control.disabled=!ready||!!this.saving
   }
  }
  openLayout(){
   if(!this._edit||this.saving||this.layoutSaving||this.drag||this.layoutDraft)return;
   this.layoutDraft=createDraft(this.config);this.layoutProfile=this.profile();
   this.layoutSnapshot=JSON.stringify({sections:this.config.sections,column_layout:this.config.column_layout,max_columns:this.config.max_columns});
   this.layoutOriginal=JSON.stringify(this.layoutDraft);
   const dialog=document.createElement("dialog");dialog.className="layout-dialog";dialog.setAttribute("aria-labelledby","column-layout-title");
   dialog.innerHTML='<div class="layout-head"><h2 id="column-layout-title">Column layout</h2><button type="button" class="layout-icon layout-close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button></div><div class="layout-body"><div class="layout-tabs" role="group" aria-label="Responsive layout"></div><div class="layout-summary"><span class="layout-hint"></span><label class="layout-count">Columns <select aria-label="Column count"></select></label></div><div class="layout-board"></div><div class="layout-hint">Drag sections between columns or use the arrow controls. Removing a column keeps all of its sections.</div><div class="layout-error" role="alert"></div><details class="compat-report"><summary>Frontend compatibility</summary><dl></dl><div class="compat-actions"><button type="button" class="layout-action compat-retry">Retry native loading</button><button type="button" class="layout-action compat-copy">Copy diagnostics</button></div><div class="compat-feedback" role="status"></div></details></div><div class="layout-actions"><button type="button" class="layout-action layout-cancel">Cancel</button><button type="button" class="layout-action primary layout-save">Save</button></div>';
   this.layoutDialog=dialog;this.shadowRoot.append(dialog);
   dialog.querySelector(".layout-close").onclick=()=>this.closeLayout();dialog.querySelector(".layout-cancel").onclick=()=>this.closeLayout();
   dialog.querySelector(".layout-save").onclick=()=>this.saveLayout();
   dialog.querySelector(".compat-retry").onclick=()=>HA.retryNative(this);
   dialog.querySelector(".compat-copy").onclick=async()=>{const feedback=dialog.querySelector(".compat-feedback");try{await navigator.clipboard.writeText(JSON.stringify(HA.capabilities(this),null,2));feedback.textContent="Diagnostics copied."}catch(e){feedback.textContent="Clipboard unavailable.";console.info("Column Sections compatibility",HA.capabilities(this))}};
   dialog.addEventListener("cancel",e=>{e.preventDefault();this.closeLayout()});
   dialog.querySelector(".layout-count select").onchange=e=>{if(this.layoutDrag||this.layoutSaving)return;this.layoutDraft[this.layoutProfile]=changeColumnCount(this.layoutDraft[this.layoutProfile],Number(e.target.value));this.renderLayout()};
   this.renderLayout();dialog.showModal();
  }
  closeLayout(force=false){
   if(this.layoutSaving&&!force)return;
   const dialog=this.layoutDialog;this.layoutDraft=null;this.draftSort.clear();this.layoutDialog=null;
   if(dialog){if(dialog.open)dialog.close();dialog.remove()}
  }
  async saveLayout(){
   if(!this.layoutDraft||this.layoutDrag||this.layoutSaving)return;
   const dialog=this.layoutDialog,draft=structuredClone(this.layoutDraft),snapshot=this.layoutSnapshot;
   if(JSON.stringify(draft)===this.layoutOriginal){this.closeLayout();return}
   this.layoutSaving=true;dialog.querySelector(".layout-save").disabled=true;
   const ok=await this.save(v=>{if(JSON.stringify({sections:v.sections,column_layout:v.column_layout,max_columns:v.max_columns})!==snapshot)throw Error("Dashboard changed; close and reopen the layout editor.");return applyDraft(v,draft)});
   this.layoutSaving=false;
   if(ok)this.closeLayout();else if(this.layoutDialog===dialog){dialog.querySelector(".layout-error").textContent=this.notice.textContent||"Could not save layout.";dialog.querySelector(".layout-save").disabled=false}
  }
  layoutButton(icon,label,action,disabled=false){
   const b=document.createElement("button");b.type="button";b.className="layout-icon";b.title=label;b.setAttribute("aria-label",label);b.disabled=disabled;const i=document.createElement("ha-icon");i.icon=icon;b.append(i);b.onclick=()=>{if(!this.layoutDrag&&!this.layoutSaving)action()};return b
  }
  layoutMove(index,col,slot){if(draftMove(this.layoutDraft[this.layoutProfile],index,col,slot))this.renderLayout()}
  layoutLabel(index){
   const s=this.config.sections[index];const heading=s?.cards?.find(c=>c.type==="heading"&&c.heading)?.heading;return heading||s?.title||s?.strategy?.type||"Section "+(index+1)
  }
  renderLayout(){
   if(!this.layoutDraft||!this.layoutDialog||this.layoutDrag)return;
   const dialog=this.layoutDialog,p=this.layoutProfile,lanes=this.layoutDraft[p],tabs=dialog.querySelector(".layout-tabs"),board=dialog.querySelector(".layout-board"),count=dialog.querySelector(".layout-count select");
   tabs.replaceChildren();
   for(const profile of profiles){const b=document.createElement("button");b.type="button";b.textContent=profile[0].toUpperCase()+profile.slice(1);b.setAttribute("aria-pressed",String(p===profile));b.onclick=()=>{if(!this.layoutDrag&&!this.layoutSaving){this.layoutProfile=profile;this.renderLayout()}};tabs.append(b)}
   count.replaceChildren(...Array.from({length:limits[p]},(_,i)=>new Option(String(i+1),String(i+1))));count.value=String(lanes.length);count.disabled=limits[p]===1;
   dialog.querySelector(".layout-hint").textContent=p==="mobile"?"Single-column reading order":p==="tablet"?"Medium-width layout":"Wide-screen layout";
   board.style.setProperty("--draft-count",String(lanes.length));this.draftSort.clear();board.replaceChildren();
   lanes.forEach((lane,col)=>{
    const panel=document.createElement("div");panel.className="layout-lane";
    const header=document.createElement("div");header.className="layout-lane-head";const name=document.createElement("span");name.textContent="Column "+(col+1);header.append(name);
    const shift=delta=>{const next=this.layoutDraft[p];[next[col],next[col+delta]]=[next[col+delta],next[col]];this.renderLayout()};
    header.append(this.layoutButton("mdi:chevron-left","Move column left",()=>shift(-1),col===0),this.layoutButton("mdi:chevron-right","Move column right",()=>shift(1),col===lanes.length-1),this.layoutButton("mdi:close","Remove column",()=>{this.layoutDraft[p]=removeColumn(lanes,col);this.renderLayout()},lanes.length===1));
    const list=document.createElement("div");list.className="layout-list";
    const sort=this.draftSort.attach(list,col);this.draftSort.enable(sort,true);
    lane.forEach((index,slot)=>{
     const item=document.createElement("div");item.className="layout-item";item.dataset.index=String(index);HA.itemData(item,index);
     const top=document.createElement("div");top.className="layout-item-top";
     const handle=document.createElement("ha-icon");handle.icon="mdi:drag";handle.className="layout-handle";handle.setAttribute("aria-hidden","true");handle.hidden=!HA.available("ha-sortable");
     const title=document.createElement("span");title.className="layout-item-title";title.textContent=this.layoutLabel(index);top.append(handle,title);
     const controls=document.createElement("div");controls.className="layout-item-controls";
     controls.append(this.layoutButton("mdi:chevron-left","Move section left",()=>this.layoutMove(index,col-1,lanes[col-1].length),col===0),this.layoutButton("mdi:chevron-up","Move section up",()=>this.layoutMove(index,col,slot-1),slot===0),this.layoutButton("mdi:chevron-down","Move section down",()=>this.layoutMove(index,col,slot+1),slot===lane.length-1),this.layoutButton("mdi:chevron-right","Move section right",()=>this.layoutMove(index,col+1,lanes[col+1].length),col===lanes.length-1));
     item.append(top,controls);list.append(item);
    });panel.append(header,sort);board.append(panel)
   });this.refreshCompatibility();
  }
  refreshCompatibility(){
   const d=this.layoutDialog;if(!d)return;
   const report=HA.capabilities(this),dl=d.querySelector(".compat-report dl");
   const rows=[["Native component loading",report.loader],["Section elements",report.sections],["Header",report.components["hui-view-header"]],["Footer",report.components["hui-view-footer"]],["Section editor",report.components["hui-section-edit-mode"]],["Native sortable",report.components["ha-sortable"]],["Native Add section",report.sectionCreation],["Configuration persistence",report.persistence]];
   dl.replaceChildren();
   for(const [name,cap] of rows){const label=document.createElement("dt"),value=document.createElement("dd");label.textContent=name;value.textContent=cap.state==="ready"?"Available":cap.state[0].toUpperCase()+cap.state.slice(1);value.dataset.state=cap.state;dl.append(label,value);if(cap.state!=="ready"){const detail=document.createElement("dd");detail.className="compat-detail";detail.textContent=cap.detail;dl.append(detail)}}
   d.querySelector(".compat-retry").disabled=report.loader.state==="loading"||(report.loader.state==="ready"&&!this.nativeCreateError);
   d.querySelector(".layout-save").disabled=!!this.layoutSaving||report.sections.state!=="ready"||report.persistence.state!=="ready";
   for(const handle of d.querySelectorAll(".layout-handle"))handle.hidden=report.components["ha-sortable"].state!=="ready";
   if(!this.layoutDrag)for(const sort of this.draftSort.lists.keys())this.draftSort.enable(sort,!this.layoutSaving)
  }
  placeSections(count,profile){
   const live=new Set(this._sections);
   for(const [s,w] of this._wrappers)if(!live.has(s)){HA.detachHandle(w);w.node.remove();this._wrappers.delete(s)}
   while(this._cols.length<count){const col=this.makeColumn(this._cols.length);this._cols.push(col);this.grid.append(col.lane)}
   const positions=Array(count).fill(0);let foot=0;
   for(const p of ordered(this.config.sections||[],count,profile)){
    const section=this._sections[p.i];if(!(section instanceof HTMLElement))continue;
    let w=this._wrappers.get(section);if(!w){w=this.makeSection(section);this._wrappers.set(section,w)}
    w.index=p.i;w.col=p.col;w.footer=!!p.footer;
    if(p.footer)this.place(this.footer,w.node,foot++);else this.place(this._cols[p.col],w.node,positions[p.col]++)
   }
   while(this._cols.length>count){const col=this._cols.pop();this.unwrapColumn(col);col.lane.remove()}
  }
  updateDiagnostics(sectionStatus){
   const c=this.config,issues=[];
   if(sectionStatus.state==="incompatible")issues.push("Column Sections: native section content is incomplete ("+sectionStatus.detail+"). Layout editing is disabled.");
   else if(sectionStatus.state==="loading"&&c.sections?.length)issues.push("Loading sections…");
   if(c.footer?.card&&!HA.available("hui-view-footer"))issues.push("Native footer unavailable.");
   if(c.header?.card&&!HA.available("hui-view-header"))issues.push("Native header unavailable.");
   if(this._edit&&sectionStatus.state==="ready"){
    if(!HA.available("hui-section-edit-mode"))issues.push("Native section editor unavailable; layout controls remain available.");
    if(!HA.available("ha-sortable"))issues.push("Drag and drop unavailable; use movement controls.")
   }
   this.shadowRoot.querySelector(".compat-warning").textContent=issues.join(" ");this.refreshCompatibility()
  }
  renderView(){
   const profile=this.profile(),count=profileCount(this.config,profile);
   this.toggleAttribute("editing",this._edit);this.page.style.setProperty("--count",String(count));this.page.style.setProperty("--section-gap",(this.config.column_layout?.section_gap??24)+"px");
   this.placeSections(count,profile);
   this.headerFooter();
   const status=HA.sectionState(this);
   this.updateEditor(count,status.state==="ready"&&HA.canSave(this));
   this.updateDiagnostics(status)
  }
 }
 if(!customElements.get("column-sections"))customElements.define("column-sections",Composition);
})();
