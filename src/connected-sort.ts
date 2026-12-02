import {available,reportFailure} from "./native-components";
import {validatedSlot} from "./layout";
import type {Lanes,SectionMove} from "./types";
export type Sortable=HTMLElement & {disabled?:boolean};
interface SortDetail {data?:unknown;oldIndex?:number;item?:Element}
export interface SortState {lanes:Lanes}
export interface SortOptions<S extends SortState> {group:string;itemSelector:string;handleSelector:string;snapshot:()=>S|null;readItem:(node:Element)=>number|null;valid:(state:S)=>boolean;onStart?:()=>void;onEnd?:(move:SectionMove|null,state:S|null,invalid:boolean)=>void}
interface Entry {sort:Sortable;list:HTMLElement;col:number;configured:boolean;listeners:[string,EventListener][]}
interface Drag<S extends SortState> {source:Entry;state:S;original:number[];invalid:boolean;pending:SectionMove|null}
export class ConnectedSort<S extends SortState = SortState> {
 readonly options:SortOptions<S>;
 active:Drag<S>|null;
 readonly lists:Map<Sortable,Entry>;
 constructor(options:SortOptions<S>){this.options=options;this.active=null;this.lists=new Map()}
 attach(list:HTMLElement,col:number,mount?:(sort:Sortable)=>void):Sortable{
  const sort: Sortable=document.createElement("ha-sortable");sort.setAttribute("disabled","");
  const entry:Entry={sort,list,col,configured:false,listeners:[]};this.lists.set(sort,entry);
  const on=(name:string,fn:(e:CustomEvent<SortDetail>)=>void)=>{const handler:EventListener=e=>{if(e.composedPath()[0]!==sort)return;e.stopPropagation();fn(e as CustomEvent<SortDetail>)};sort.addEventListener(name,handler);entry.listeners.push([name,handler])};
  on("drag-start",()=>this.begin(entry));on("item-moved",e=>this.stage(entry,e.detail,false));on("item-added",e=>this.stage(entry,e.detail,true));on("item-removed",()=>{});on("drag-end",()=>this.end(entry));
  try{if(mount)mount(sort);else sort.append(list);return sort}catch(e){this.detach(sort);sort.remove();throw e}
 }
 enable(sort:Sortable,enabled:boolean){
  const entry=this.lists.get(sort);if(!entry)return false;
  if(!available("ha-sortable")){sort.setAttribute("disabled","");if(entry.configured)try{sort.disabled=true}catch{}return false}
  try{if(!entry.configured){Object.assign(sort,{group:this.options.group,draggableSelector:this.options.itemSelector,handleSelector:this.options.handleSelector,rollback:true,options:{direction:"vertical",emptyInsertThreshold:24,animation:150}});entry.configured=true}sort.disabled=!enabled;return enabled}catch(e){reportFailure("ha-sortable",e);sort.setAttribute("disabled","");try{sort.disabled=true}catch{}return false}
 }
 detach(sort:Sortable){
  const entry=this.lists.get(sort);if(!entry)return;
  if(this.active?.source===entry)this.cancel();
  for(const [name,handler] of entry.listeners)sort.removeEventListener(name,handler);
  if(entry.configured)try{sort.disabled=true}catch(e){reportFailure("ha-sortable",e)}
  this.lists.delete(sort)
 }
 clear(){this.cancel();for(const sort of [...this.lists.keys()])this.detach(sort)}
 cancel(){if(!this.active)return;this.active=null;this.options.onEnd?.(null,null,false)}
 invalidate(){if(this.active)this.active.invalid=true}
 begin(entry:Entry){
  if(this.active||!available("ha-sortable")||entry.sort.disabled)return;const state=this.options.snapshot();if(!state||!Array.isArray(state.lanes[entry.col]))return;
  this.active={source:entry,state,original:state.lanes[entry.col].slice(),invalid:false,pending:null};
  this.options.onStart?.()
 }
 stage(entry:Entry,detail:SortDetail,added:boolean){
  const d=this.active;if(!d||d.invalid)return;
  if((added&&d.source===entry)||(!added&&d.source!==entry)){d.invalid=true;return}
  const from=added?Number(detail?.data):typeof detail?.oldIndex==="number"?d.original[detail.oldIndex]:undefined;
  if(typeof from!=="number"||!Number.isInteger(from)||!d.original.includes(from)||!d.state.lanes[entry.col]){d.invalid=true;return}
  if(added&&(!detail?.item||this.options.readItem(detail.item)!==from)){d.invalid=true;return}
  const order=[...entry.list.children].map(n=>this.options.readItem(n)).filter((i):i is number=>Number.isInteger(i));
  const expected=d.state.lanes[entry.col].filter(i=>i!==from),slot=validatedSlot(order,expected,from);
  if(slot===null){d.invalid=true;return}
  d.pending={from,col:entry.col,slot}
 }
 end(entry:Entry){
  const d=this.active;if(!d||d.source!==entry)return;
  queueMicrotask(()=>{if(this.active!==d)return;this.active=null;const valid=!d.invalid&&this.options.valid(d.state);this.options.onEnd?.(valid?d.pending:null,d.state,!valid)})
 }
}
