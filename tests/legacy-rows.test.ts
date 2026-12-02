import {it,expect} from "vitest";
import {getPlan} from "../src/layout";
// Historical row quantisation, not a test of the current flex renderer.
const check=(value:unknown,message:string)=>expect(Boolean(value),message).toBe(true);
 const rows=(entries,count,gap,unit=2)=>{const ends=Array(count).fill(0);const result=[];for(const e of entries.filter(x=>!x.footer)){const span=Math.max(1,Math.ceil(e.height/unit));const start=ends[e.col];result.push({...e,start:start+1,span});ends[e.col]=start+span+Math.ceil(gap/unit)}let bottom=Math.max(0,...ends);for(const e of entries.filter(x=>x.footer)){const span=Math.max(1,Math.ceil(e.height/unit));result.push({...e,col:0,start:bottom+1,span});bottom+=span+Math.ceil(gap/unit)}return result};
 const example=[{column_layout:{desktop:1,tablet:1,mobile:1}},{column_layout:{desktop:1,tablet:1,mobile:1}},{column_layout:{desktop:2,tablet:2,mobile:1}},{column_layout:{desktop:3,tablet:2,mobile:1}},{column_layout:{region:"footer"}}];
it("historical row math",()=>{
 const p=rows(getPlan(example,3).map((x,i)=>({...x,height:[100,50,200,90,30][i]})),3,24);
 check(p[1].start===63&&p[2].start===1&&p[3].start===1&&p[4].start===113,"independent rows and footer");
 check(rows([{col:0,height:101},{col:0,height:1}],1,24)[1].start===64,"rounded heights");
});
