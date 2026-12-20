const assert=require("node:assert/strict");
const a=require("../flows.json");
const fn=a.map(n=>n.func&&new Function("msg","flow","global","context","node","env","Buffer","Date",n.func));
const req=[39,49,66],enq=[44,54,71],pump=[45,55,90],parse=[40,50,67],rx=[89,83,95];
const start=Date.UTC(2026,11,20,7);
let t=start;
class Clock extends Date {constructor(...args){super(...(args.length?args:[t]))}static now(){return t}}
function db(){const m=new Map;return{get:(k,s)=>m.get((s||"ram")+":"+k),set:(k,v,s)=>m.set((s||"ram")+":"+k,v)}}
function harness(modes){
 const flow=db(),g=db(),ctx=a.map(db),env={get:k=>k.endsWith("_TRANSPORT")?modes[Number(k[3])-1]:""};
 g.set("premium.active",false);
 const run=(i,msg)=>fn[i](msg,flow,g,ctx[i],{warn(){},error(){},status(){},send(){}},env,Buffer,Clock);
 return{flow,g,run};
}
function frame(body){
 const b=Buffer.from("("+body);let crc=0;
 for(const v of b){crc^=v<<8;for(let i=0;i<8;i++)crc=((crc&0x8000)?((crc<<1)^0x1021):(crc<<1))&65535}
 const esc=v=>[0x28,0x0d,0x0a].includes(v)?v+1:v;
 return Buffer.concat([b,Buffer.from([esc(crc>>8),esc(crc&255),13])]);
}
function response(command,j){
 if(command==="QMOD")return frame("L");
 if(command==="QID")return frame("ULTRA00000000"+(j+1));
 if(command==="QPIGS")return frame((230+j)+".0 50.0 230.0 50.0 1000 800 10 400 52.0 10 80 40 5 120 52.0 0 00010110 0 0 600 0");
 return frame("NAK");
}
function checkQueue(flow,j){
 const key="inv"+(j+1),q=flow.get(key+"_queue")||[],inflight=flow.get(key+"_inflight");
 assert(q.length<=30,"unbounded queue "+key);
 assert(q.every(x=>Number(x.inverterNum)===j+1),"cross channel "+key);
 assert(q.filter(x=>x.command==="QMOD").length+(inflight?.cmd==="QMOD"?1:0)<=1,"duplicate QMOD "+key);
}
function simulate(modes,latency){
 const {flow,run}=harness(modes),sent=[[],[],[]],pending=[null,null,null],parsed=[[],[],[]],max=[0,0,0];
 function send(j,trig){
  const o=run(pump[j],trig)?.[0];if(!o?.command)return;
  assert.equal(o.inverterNum,j+1);assert(!pending[j]||pending[j].due===Infinity,"overlap "+j);
  sent[j].push({command:o.command,time:t-start,origin:o._origin});
  const d=latency(j,t-start,o.command);pending[j]={command:o.command,due:t+d};
 }
 for(t=start;t<start+180000;t+=100){
  for(let j=0;j<3;j++){
   if(modes[j]==="esp32"||modes[j]==="disabled"){assert.equal(run(req[j],{}),null);assert.equal(run(pump[j],{}),null);continue;}
   const p=pending[j];if(p&&p.due<=t){
    pending[j]=null;
    let m={payload:response(p.command,j),inverterNum:j+1};
    if(modes[j]==="tcp")m=run(rx[j],m);
    const r=run(parse[j],m);
    if(r?.[1]?.[0]){assert.equal(r[1][0].inverterNum,j+1);assert.equal(r[1][0].command,p.command);parsed[j].push({command:p.command,time:t-start});}
    if(r?.[0]?.[0])send(j,r[0][0]);
   }
   if((t-start)%500===0){
    for(const m of run(req[j],{payload:t})?.[0]||[]){
     const p=run(enq[j],m);if(p)send(j,p);
    }
   }
   if((t-start)%1000===0)send(j,{payload:t});
   // Expired requests with no response remain pending only as an infinite marker.
   checkQueue(flow,j);
   max[j]=Math.max(max[j],(flow.get("inv"+(j+1)+"_queue")||[]).length);
  }
 }
 for(let j=0;j<3;j++){
  if(["esp32","disabled"].includes(modes[j]))continue;
  const late=sent[j].filter(x=>x.time>=60000&&x.time<120000);
  assert(late.some(x=>x.command==="QPIGS"),"starvation "+modes[j]+"/"+j);
  assert(late.some(x=>x.command==="QMOD"),"QMOD starved");
  assert(parsed[j].some(x=>x.time>=125000&&x.command==="QPIGS"),"no recovery");
  assert(sent[j].some(x=>x.command==="QID"),"boot identification never sent");
 }
 console.log(modes.join("/"),"counts",sent.map(x=>x.length),"max pending",max,"QPIGS after recovery",parsed.map(x=>x.filter(y=>y.command==="QPIGS"&&y.time>=125000).length));
}
simulate(["tcp","tcp","tcp"],(j,ms)=>j===0?100:j===1?2700:ms<120000?Infinity:100);
simulate(["serial","serial","serial"],(j,ms)=>j===0?2700:j===1?ms<120000?Infinity:100:100);
simulate(["tcp","serial","esp32"],(j,ms)=>j===0?ms<120000?Infinity:100:2700);
simulate(["esp32","tcp","serial"],(j,ms)=>j===1?2700:ms<120000?Infinity:100);
// Deterministic tests for strict priority, FIFO and existing duplicate backlog.
for(let j=0;j<3;j++){
 t=start;const{run,flow}=harness(["tcp","serial","tcp"]),k="inv"+(j+1);
 const item=(command,origin,priority=false,tx=null)=>({inverterNum:j+1,command,_origin:origin,priority,_priority:priority,_tx_id:tx});
 const fast=item("QMOD","poll_fast_fault",true),ordinary=item("QPIGS","poll_realtime");
 const urgent=item("QPIWS","poll_fault_trigger",true);
 flow.set(k+"_queue",[fast,fast,fast,ordinary,urgent]);
 assert.equal(run(pump[j],{})[0].command,"QPIWS");
 assert.equal(flow.get(k+"_queue").filter(x=>x.command==="QMOD").length,1);
 flow.set(k+"_inflight",null);
 assert.equal(run(pump[j],{})[0].command,"QMOD");
 for(let n=0;n<100;n++)run(enq[j],fast);
 checkQueue(flow,j);
 flow.set(k+"_inflight",null);run(enq[j],fast);
 assert.equal(run(pump[j],{})[0].command,"QPIGS");
 flow.set(k+"_inflight",null);flow.set(k+"_queue",[fast,ordinary]);
 // user writes have precedence and duplicates are not silently discarded
 run(enq[j],item("POP01","ha_set",true));run(enq[j],item("POP01","ha_set",true));run(enq[j],item("POP02","ha_set",true));
 for(const cmd of ["POP01","POP01","POP02"]){assert.equal(run(pump[j],{})[0].command,cmd);flow.set(k+"_inflight",null);}
 flow.set(k+"_queue",[fast,ordinary]);flow.set(k+"_tx_active",{id:"tx"});
 run(enq[j],item("QPIRI","learn_retry",true,"tx"));assert.equal(run(pump[j],{})[0].command,"QPIRI");
 assert.equal(flow.get(k+"_inflight")._tx_id,"tx");
}
console.log("PASS: starvation, timeout recovery, strict FIFO, priority, isolation and native transport guards.");
