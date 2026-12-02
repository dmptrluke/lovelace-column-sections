// @ts-nocheck
// Preserve the view lifecycle while typing the private frontend boundary.
import * as HA from "./ha-adapter";
import * as editor from "./layout-editor";
import {ConnectedSort} from "./connected-sort";
import {activeProfile,profileCount,ordered,appendPlacedSection,moveSection,draftMove} from "./layout";
import {viewTemplate} from "./styles";
let sortableSequence=0;
export class Composition extends HTMLElement{
 constructor(){super();this.attachShadow({mode:"open"});this._sections=[];this.sectionsReceived=false;this.sectionWaitExpired=false;this._badges=[];this._wrappers=new Map();this._cols=[];this._width=0;this._edit=false;this._pending=false;this.sortGroup="column-sections-"+(++sortableSequence);this.layoutDraft=null;this.layoutProfile="desktop";
  this.mainSort=new ConnectedSort({
   group:this.sortGroup,itemSelector:".section",handleSelector:".handle",
   snapshot:()=>{if(!this._edit||this.saving||HA.sectionState(this).state!=="ready")return null;const count=this.count(),profile=this.profile(),sections=this.config.sections;return {count,profile,snapshot:JSON.stringify(sections),lanes:Array.from({length:count},(_,col)=>ordered(sections,count,profile).filter(p=>!p.footer&&p.col===col).map(p=>p.i))}},
   readItem:n=>[...this._wrappers.values()].some(w=>w.node===n)?Number(n.dataset.sectionIndex):null,
   valid:s=>this.isConnected&&this._edit&&this.count()===s.count&&this.profile()===s.profile&&JSON.stringify(this.config.sections)===s.snapshot,
   onStart:()=>this.setAttribute("sorting",""),
   onEnd:(move,state,invalid)=>{this.removeAttribute("sorting");if(!this.isConnected)return;if(move)this.move(move.from,move.col,move.slot,state.count,state.snapshot,state.profile);else{if(invalid)this.notice.textContent="Section move cancelled: layout changed or drop could not be verified.";this.schedule()}}
  });
  this.draftSort=new ConnectedSort({
   group:this.sortGroup+"-layout",itemSelector:".layout-item",handleSelector:".layout-handle",
   snapshot:()=>this.layoutDraft&&!this.layoutSaving?{profile:this.layoutProfile,lanes:this.layoutDraft[this.layoutProfile].map(l=>l.slice())}:null,
   readItem:n=>n.classList.contains("layout-item")&&!n.classList.contains("sortable-fallback")?Number(n.dataset.index):null,
   valid:s=>!!this.layoutDraft&&s.profile===this.layoutProfile&&JSON.stringify(s.lanes)===JSON.stringify(this.layoutDraft[s.profile]),
   onEnd:(move,state)=>{if(!this.layoutDraft)return;if(move)draftMove(this.layoutDraft[state.profile],move.from,move.col,move.slot);this.renderLayout()}
  });
  this.shadowRoot.innerHTML=viewTemplate;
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
 openLayout(){return editor.openLayout.call(this)}
 closeLayout(force=false){return editor.closeLayout.call(this,force)}
 saveLayout(){return editor.saveLayout.call(this)}
 layoutButton(icon,label,action,disabled=false){return editor.layoutButton.call(this,icon,label,action,disabled)}
 layoutMove(index,col,slot){return editor.layoutMove.call(this,index,col,slot)}
 layoutLabel(index){return editor.layoutLabel.call(this,index)}
 renderLayout(){return editor.renderLayout.call(this)}
 refreshCompatibility(){return editor.refreshCompatibility.call(this)}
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
