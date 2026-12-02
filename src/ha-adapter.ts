// @ts-nocheck
// Transitional: Home Assistant's private frontend contracts still need types.
import {available,status,nativeTags,reportFailure,withTimeout,loadNativeSections,loaderStatus,resetNativeChecks} from "./native-components";
import {appendPlacedSection} from "./layout";
function sectionState(host){
 const expected=host.config?.sections?.length??0,received=Array.isArray(host._sections)?host._sections.filter(s=>s instanceof HTMLElement).length:0;
 if(expected===received&&new Set(host._sections).size===received&&(!expected||host.sectionsReceived))return {state:"ready",detail:received+" of "+expected+" sections received"};
 return {state:host.sectionWaitExpired?"incompatible":"loading",detail:received+" of "+expected+" sections received"}
}
function canSave(host){return Array.isArray(host._path)&&typeof host._lovelace?.saveConfig==="function"&&!!host._lovelace.config}
function capabilities(host){return {version:"0.7.0",loader:loaderStatus(),sections:sectionState(host),components:Object.fromEntries(nativeTags.map(tag=>[tag,status(tag)])),sectionCreation:{state:host.nativeCreateError?"failed":host.nativeCreateReady?"ready":"untested",detail:host.nativeCreateError|| (host.nativeCreateReady?"Native picker opened successfully":"Checked when Add section is opened")},persistence:{state:canSave(host)?"ready":"missing",detail:canSave(host)?"Dashboard save interface available":"Dashboard context unavailable"},handles:{native:[...host._wrappers.values()].filter(w=>!w.footer&&w.handle).length,fallback:[...host._wrappers.values()].filter(w=>!w.footer&&!w.handle).length}}}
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
function retryNative(host){if(resetNativeChecks()){host.nativeCreateError="";host.nativeCreateReady=false}observeNative(host);host.schedule()}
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
export {available,loadNativeSections,observeNative,stopObserving,retryNative,watchSections,sectionState,capabilities,canSave,chrome,detachHandle,unwrapSection,sectionEditor,updateView,setHass,itemData,reportFailure,openNativeSection,sectionAppendFromDialog,createSectionLovelace};
