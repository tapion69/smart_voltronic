const a=require('../flows.json'),vm=require('vm'),assert=require('assert'),scripts=a.map(n=>n.func&&new vm.Script('(function(){'+n.func+'\n})()'))
assert.deepEqual(a.flatMap(n=>[...n.wires?.flat()||[],...n.links||[]]).filter(id=>!a.some(n=>n.id===id)),[]);assert.equal(new Set(a.map(n=>n.id)).size,a.length)
function db(){let m=new Map;return {get:(k,s)=>m.get(s+k),set:(k,v,s)=>m.set(s+k,v)}}
for(let mode of ['serial','tcp','esp32','offline']){
let flow=db(),g=db(),ctx=a.map(db),esp=['offline','esp32'].includes(mode),cfg={}
let env={get:k=>k.endsWith('TRANSPORT')?esp?'esp32':mode:k.endsWith('ENABLED')?'true':k.endsWith('HOST')?'esp'+k[3]:k.endsWith('CODE')?'12345678':''}
function run(j,msg){return scripts[j].runInNewContext({msg,flow,global:g,env,context:ctx[j],Buffer,node:{warn(){},status(){},send(){},error:console.error},setTimeout(){}})}
for(let i=1;i<=3;i++){
let j=i-1,K='inv'+i,topic='voltronic/'+i,key=esp?'espqueue_'+K+'_v1':'nativequeue_'+K+'_v2',q=m=>run(314+j*4,m)[0],set=v=>q({topic:topic+'/set/output_source_priority',payload:v})
cfg[i]={gwHost:'gw'+i,gwPort:8899,transport:mode};g.set('config.invCfg',cfg)
let serial='ULTRA000'+i, r={statusCode:200,payload:{cache_only:true,available:true,max_seq:1,uptime_ms:500,replies:[{command:'QID',seq:1,age_ms:10,payload:serial}]}}
if(mode==='offline'){for(let n=0;n<6;n++)set('SolarUtilityBat');assert.equal(g.get(key).items.length,5);assert.equal(g.get(key).last_error,'queue_full');continue}
g.set('config.invertersList',[1,2,3])
const button=run(380+j*3,{})[0].find(x=>x.topic.endsWith('_reset_learning/config'))
const reset={topic:JSON.parse(button.payload).command_topic,payload:'RESET'}
assert.equal(reset.topic,topic+'/set/reset_learning')
let other=i%3+1
assert.equal(run([45,55,90][j],{inverterNum:other}),null)
assert.equal(run([87,82,93][j],{inverterNum:other}),null)
assert.equal(run([89,83,95][j],{inverterNum:other,payload:Buffer.from('bad')}),null)
if(!esp){
 flow.set('inv'+other+'_queue',[{command:'POP02',inverterNum:other}])
 flow.set(K+'_queue',[{command:'QID',inverterNum:i}])
 let pumped=run([45,55,90][j],{topic:'',payload:Date.now()})[0]
 assert.equal(pumped.inverterNum,i);assert.equal(pumped.command,'QID')
 assert.equal(flow.get('inv'+other+'_queue').length,1)
}
let msg
if(esp){msg=run(267+6*j,r)[0][0];assert(!run(267+6*j,r)[0].length)}
else{
let out=run([87,82,93][j],{inverterNum:i,payload:Buffer.from('QID')})[+(mode==='tcp')]
if(mode==='tcp')assert.equal(out.host,'gw'+i)
flow.set(K+'_inflight',{cmd:'QID'})
msg={payload:Buffer.from('('+serial+'XX\r')};if(mode==='tcp')msg=run([89,83,95][j],msg);else if(j)msg=run([0,57,73][j],msg)
}
let parse=m=>run([40,50,67][j],m),p=parse(msg)[1][0],norm=run([42,52,69][j],p),mqtt=run([43,53,70][j],norm)[0]
assert.equal(mqtt.topic,topic+'/state');assert(JSON.stringify(mqtt.payload).includes(serial))
let state={diag:{serial,model:'Ultra'},_last_qpiri_ts:Date.now(),params:{qpiri:{output_source_priority_code:0}}}
flow.set(K+'_normalized_state',state)
g.set('inverter_profiles',{[K]:{identity:{serial:'OTHER',model:'Ultra',fingerprint:'SERIAL:OTHER'},learned:{output_source_priority:{mode:'profile',profileKey:'pop_00_02'}}}},'persistent')
const mem='learned_commands_'+K
run(153+j*2,{inverterNum:i,payload:state})
assert(!g.get(mem)?.['SERIAL:'+serial])
g.set('learned_commands_inv'+other,{protected:true})
q({...reset,retain:true})
assert(g.get('inverter_profiles','persistent')[K])
q(reset);assert(!g.get('inverter_profiles','persistent')[K]);assert(g.get('learned_commands_inv'+other).protected)

let first=set('SolarUtilityBat')
for(let k=1;k<=200;k++)assert(!set(k))
assert.equal(g.get(key).items.length,200);assert.equal(g.get(key).rejected,1)
q(reset);assert.equal(g.get(key).last_error,'reset_busy')
assert(!q({_tx_end:true,_tx_id:'wrong',success:true}))
let h=run([59,60,74][j],first)[0],pre=run([96,116,134][j],h)[0],dec=run([99,117,135][j],pre),cand=run([101,119,137][j],dec)[esp?2:0]
let s=flow.get('learn_session_inv'+i),sid=s.sessionId,fb=m=>run([103,118,136][j],{inverterNum:i,_learn_session_id:sid,command:cand.command,...m})
let read
if(esp){
let req=run(281+j*3,cand)[0]
read=run(283+j*3,{...req,statusCode:200,payload:{verified:true,set_acknowledged:true}})[3]
}else{
assert(!fb({_learn_session_id:'old',_raw_response:'ACK'}))
assert.equal(fb({_learn_timeout:true})[1].payload.reason,'write_timeout_uncertain')
assert.equal(fb({_raw_response:'ACK'})[0].command,'QPIRI')
read={inverterNum:i,_cmd:'QPIRI',_tx_id:first._tx_id,_learn_session_id:sid,_rx_ts:Date.now(),_tx_fields:{16:'1'},payload:{params:{qpiri:{output_source_priority_code:1}}}}
}
let end=run([106,120,138][j],read)[0],done=run([109,121,139][j],end)
assert.equal(cand.command,'POP01')
assert.equal(done.payload.profile_key,'pop_00_02')
assert.equal(done._learn_success,true)
assert(!q(done));assert(g.get(key).holdUntil>Date.now())
g.get(key).holdUntil=0;assert.equal(q({}).payload,1)
const normalize=(out,charge)=>{
 const fields=Array(25).fill('0');fields[16]=out;fields[17]=charge
 return run([42,52,69][j],{payload:{command:'QPIRI',fields}}).payload.params.qpiri
}
normalize('','')
assert(!g.get(K+'_range_pop','persistent'))
normalize('00','03')
assert.equal(g.get(K+'_range_pop','persistent').profile,'pop_00_02')
assert.equal(g.get(K+'_range_pcp','persistent').profile,'pcp_01_03')
const result=normalize('01','02')
assert.equal(result.output_source_priority,'SolarUtilityBat')
assert.equal(result.charger_source_priority,'Solar + Utility')
for(const param of ['output_source_priority','charger_source_priority']){
 const family=param.startsWith('output')?'pop':'pcp'
 function decide(slot,base,identity=serial){
  flow.set('learn_session_inv'+i,null)
  const d=run([99,117,135][j],{_tx_id:'new',_learn:{sessionId:'test',param,kind:'enum_profile',requestedSlot:slot,baselineValue:base,fingerprint:'SERIAL:'+identity}})
  return run([101,119,137][j],d)
 }
 g.set(mem,{})
 assert.equal(decide(1,1)[esp?2:0].command,family.toUpperCase()+(family==='pop'?'01':'02'))
 assert.equal(decide(1,1,'NEW')[1].payload.reason,'awaiting_unambiguous_priority')
 g.set(K+'_range_'+family,null,'persistent')
 assert.equal(decide(1,1)[1].payload.reason,'awaiting_unambiguous_priority')
 assert.equal(decide(0,1)[esp?2:0].command,family.toUpperCase()+'00')
 assert.equal(decide(2,1)[esp?2:0].command,family.toUpperCase()+'03')
 for(const slot of [0,1,2])for(const offset of [0,1]){
  const profileKey=family+(offset?'_01_03':'_00_02')
  g.set(mem,{['SERIAL:'+serial]:{[param]:{mode:'profile',confidence:'confirmed',profileKey}}})
  assert.equal(decide(slot,2)[esp?2:0].command,family.toUpperCase()+'0'+(slot+offset))
 }
}
if(esp){
 g.set('inverter_'+i+'.output_priority_2choices',true)
 for(const [label,expected] of [['SolarUtilityBat','POP00'],['SolarBatUtility','POP01']]){
  flow.set('learn_session_inv'+i,null)
  const m=run([59,60,74][j],{topic:topic+'/set/output_source_priority',payload:label,_tx_id:'two'})
  const pp=run([96,116,134][j],m[0])[0], d=run([99,117,135][j],pp)
  const candidate=run([101,119,137][j],d)[2]
  assert.equal(candidate.command,expected)
  const request=run(281+j*3,candidate)[0]
  assert.equal(JSON.parse(request.payload).candidate,expected)
 }
}
if(mode==='tcp'){
 assert(!run([88,84,94][j],{transport:'tcp',host:'wrong',port:8899,payload:Buffer.from('QID')}))
 assert(!run([89,83,95][j],{host:'wrong',payload:Buffer.from('bad')}))
}
console.log(mode,i,'OK')
}
}
