const a=require('../flows.json');
function tests(a,Buffer){
 let count=0;function check(v,label){count++;if(!v)throw Error(label)}
 function db(){let m=new Map;return{get:(k,s)=>m.get((s||"ram")+":"+k),set:(k,v,s)=>m.set((s||"ram")+":"+k,v)}}
 const results=[];
 for(const modes of [["tcp","tcp","tcp"],["serial","serial","serial"],["esp32","esp32","esp32"],["tcp","serial","esp32"],["serial","esp32","tcp"],["esp32","tcp","serial"],["tcp","disabled","tcp"]]){
 let g=db(),fl=db(),ctx=new Map,env={get:k=>k.endsWith("_TRANSPORT")?modes[Number(k[3])-1]:k.endsWith("_ESP_WRITE_ENABLED")?"true":""},warnings=[];const node={warn:x=>warnings.push(x),error:x=>warnings.push(x),status(){},send(){}};let cfg={};
 for(let j=1;j<=3;j++)cfg[j]={transport:modes[j-1],gwHost:"192.168.1."+j,gwPort:8899};
 g.set("config.invCfg",cfg);g.set("config.invertersList",[1,2,3].filter(i=>modes[i-1]!=="disabled"));g.set("helpers",{buildVoltronicCommand:s=>Buffer.from(s+"XX\r")});g.set("premium.active",false);
 function run(j,msg){if(!ctx.has(j))ctx.set(j,db());return new Function("msg","flow","global","context","node","env","Buffer",a[j].func)(msg,fl,g,ctx.get(j),node,env,Buffer)}
 let days=a.map((n,k)=>[n,k]).filter(([n])=>n.name==="Daily Energy Calc / Fallback").map(x=>x[1]), premiums=a.map((n,k)=>[n,k]).filter(([n])=>n.name==="Premium Calc").map(x=>x[1]);
 for(let i=1;i<=3;i++){
 let j=i-1,mode=modes[j],pump=[45,55,90][j],enq=[44,54,71][j];
 if(mode==="disabled"||mode==="esp32"){check(!run(pump,{}),`native disabled ${i}`);continue}
 const foreign=i%3+1;
 fl.set("inv"+i+"_queue",[{inverterNum:foreign,command:"QPIRI",_origin:"poll"},{inverterNum:i,command:"QPIGS",_origin:"poll"}]);
 check(!run(pump,{inverterNum:foreign}),`foreign pump ${i}`);
 const p=run(pump,{payload:Date.now(),topic:""})[0];check(p.inverterNum===i&&p.command==="QPIGS",`local timer ${i}`);check(fl.get("inv"+i+"_queue").length===0,`foreign dropped ${i}`);
 let cmd=run([35,47,64][j],p);let out=run([87,82,93][j],cmd)[mode==="tcp"?1:0];check(out.inverterNum===i,`route ${i}`);
 if(mode==="tcp"){out=run([88,84,94][j],out);check(out.host===cfg[i].gwHost,`gateway ${i}`);}
 let response={payload:Buffer.from(`(${230+i}.0 50.0 230.0 50.0 1000 800 10 400 52.0 10 80 40 5 120 52.0 0 00010110 0 0 600 0 XX\r`)};
 if(mode==="tcp")response=run([89,83,95][j],response);else if(j)response=run([0,57,73][j],response);
 let parsed=run([40,50,67][j],response)[1][0],norm=run([42,52,69][j],parsed),daily=run(days[j],norm),prem=run(premiums[j],daily),mqtt=run([43,53,70][j],prem);
 check(mqtt[0].topic==="voltronic/"+i+"/state"&&JSON.parse(mqtt[0].payload).grid_voltage===230+i,`MQTT ${i}`);
 check(!run(enq,{inverterNum:foreign,command:"QPIGS"}),`foreign enqueue ${i}`);
 let queued=run(enq,{command:"QPIGS",_origin:"poll"});check(queued.inverterNum===i,`default enqueue ${i}`);
 }
 for(let i=1;i<=3;i++){let j=i-1;if(modes[j]==="disabled")continue;
 let serial="TEST_SERIAL_"+i,fp="SERIAL:"+serial,other="SERIAL:OTHER";
 fl.set("inv"+i+"_normalized_state",{diag:{serial}});let map={[fp]:{output_source_priority:{profileKey:"pop_00_02"}},[other]:{protected:true}};
 g.set("learned_commands",map);g.set("learned_commands",map,"persistent");g.set("learned_commands_backup",map,"persistent");
 g.set("inverter_profiles",{["inv"+i]:{identity:{serial},learned:map[fp]},["inv"+(i%3+1)]:{identity:{serial:"OTHER"}}},"persistent");
 const button=run(380+j*3,{})[0].find(x=>x.topic.endsWith("_reset_learning/config")&&x.payload);
 check(!!button,`discovery ${i}`);const reset={topic:JSON.parse(button.payload).command_topic,payload:"RESET"};
 let idx=314+j*4;const key=(modes[j]==="esp32"?"espqueue_inv"+i+"_v1":"nativequeue_inv"+i+"_v2");
 check(!run(idx,{...reset,retain:true})[0]&&g.get("learned_commands")[fp],`retained reset ${i}`);
 let queue=g.get(key);queue.items=[{id:"pending",added:Date.now()}];g.set(key,queue);
 check(!run(idx,reset)[0]&&g.get(key).last_error==="reset_busy"&&g.get("learned_commands")[fp],`busy reset ${i}`);
 queue.items=[];g.set(key,queue);
 check(!run(idx,reset)[0]&&g.get(key).last_result==="learning_reset",`reset ${i}`);
 check(!g.get("learned_commands")[fp]&&!g.get("learned_commands","persistent")[fp]&&!g.get("learned_commands_backup","persistent")[fp]&&g.get("learned_commands")[other].protected,`scoped reset ${i}`);
 check(!g.get("inverter_profiles","persistent")["inv"+i],`profile reset ${i}`);
 }
 results.push(modes.join("/"));
 }
 return {checks:count,configs:results};
}
console.log(tests(a,Buffer));
