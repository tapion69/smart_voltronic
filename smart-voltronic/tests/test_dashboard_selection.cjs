"use strict";

function test(flow, syncSource) {
  let checks = 0, cases = 0;
  function check(condition, message) {
    checks++;
    if (!condition) throw new Error(message);
  }
  const names = ["parse options", "BUILD PREMIUM DASHBOARD", "BUILD MODULAR HTML DASHBOARD VOLTRONIC", "BUILD SHARED IFRAME DASHBOARD", "BUILD HTML DASHBOARD VOLTRONIC HOUSE", "BUILD HA IFRAME DASHBOARD HOUSE", "CHECK VOLTRONIC DOCTOR", "BUILD VOLTRONIC DOCTOR"];
  const fns = {};
  for (const name of names) {
    const matches = flow.filter(n => n.type === "function" && n.name.trim() === name);
    check(matches.length === 1, "unique function " + name);
    fns[name] = new Function("msg", "global", "node", "env", "flow", "context", "require", matches[0].func);
  }
  const shared = "/homeassistant/www/smart-modular-dashboard/";
  const housePath = "/homeassistant/www/smart-modular-dashboard-house/index.html";
  const globals = new Map(), files = new Map(), writes = [];
  const ctx = { get: k => globals.get(k), set: (k,v) => globals.set(k,v) };
  const fs = {
    constants: { W_OK: 2 },
    mkdirSync() {}, accessSync() {},
    writeFileSync(p,v) { writes.push(p); files.set(p,v); },
    existsSync(p) { return files.has(p); },
    statSync(p) { return { size: files.get(p)?.length || 0 }; }
  };
  const node = { status(){}, warn(){}, log(){}, error(e){ throw new Error(String(e)); } };
  const env = { get: () => undefined };
  const run = (name,msg={}) => fns[name](msg,ctx,node,env,ctx,ctx,()=>{throw Error("unexpected require")});
  function scenario(mode, flowFlag, houseFlag, doctorFlag, active, lang, legacy=false, inactiveInverter=false) {
    cases++;
    globals.clear(); files.clear(); writes.length=0;
    const cfg = {
      dashboard_output: mode, dashboard_diag_communication: doctorFlag, dashboard_language:lang,
      inv1_link: inactiveInverter ? "disabled" : "serial", inv1_serial_port:"/dev/ttyUSB0",
      inv2_link:"disabled", inv3_link:"disabled"
    };
    if (legacy) { delete cfg.dashboard_output; cfg.premium_dashboard_output=mode; }
    else { cfg.dashboard_html_flow=flowFlag; cfg.dashboard_html_house=houseFlag; }
    const label=JSON.stringify({mode,flowFlag,houseFlag,doctorFlag,active,lang,legacy,inactiveInverter});
    check(!!run("parse options",{payload:JSON.stringify(cfg)}),"parse "+label);
    globals.set("premium.active",active); globals.set("fs",fs); globals.set("path",{join:(...v)=>v.join("/")});
    const wantL=active&&["lovelace","both"].includes(mode);
    const wantF=active&&["html","both"].includes(mode)&&(legacy||flowFlag);
    const wantH=active&&["html","both"].includes(mode)&&(legacy||houseFlag);
    const wantD=active&&doctorFlag&&!inactiveInverter;
    files.set(shared+"jkbms.html","JK custom content");
    files.set(shared+"finance.html","Finance custom content");
    files.set(shared+"voltronic.html","existing flow content");
    files.set(shared+"index.html","existing shared index");
    files.set(housePath,"existing house content");
    const l=run("BUILD PREMIUM DASHBOARD");
    check(!!l===wantL,"Lovelace "+label);
    if(l) check(JSON.parse(l.payload).dashboard_meta.url_path==="smart-voltronic","Lovelace path "+label);
    const h=run("BUILD HTML DASHBOARD VOLTRONIC HOUSE");
    check(!!h===wantH,"House HTML "+label);
    check(files.get(shared+"voltronic.html")==="existing flow content","House must not overwrite Flow "+label);
    const hi=run("BUILD HA IFRAME DASHBOARD HOUSE",h||{});
    check(!!hi===wantH,"House iframe "+label);
    if(hi) check(JSON.parse(hi.payload).dashboard_meta.url_path==="smart-energy-premium-house","House path "+label);
    const f=run("BUILD MODULAR HTML DASHBOARD VOLTRONIC");
    check(!!f===wantF,"Flow HTML "+label);
    const fi=run("BUILD SHARED IFRAME DASHBOARD",f||{});
    check(!!fi===wantF,"Flow iframe "+label);
    if(fi) check(JSON.parse(fi.payload).dashboard_meta.url_path==="smart-energy-premium","Flow path "+label);
    check(writes.includes(housePath)===wantH,"House file write "+label);
    check(writes.includes(shared+"voltronic.html")===wantF,"Flow file write "+label);
    check(writes.includes(shared+"index.html")===wantF,"Shared index write "+label);
    if(!wantH) check(files.get(housePath)==="existing house content","disabled House preserved "+label);
    if(!wantF) check(files.get(shared+"voltronic.html")==="existing flow content"&&files.get(shared+"index.html")==="existing shared index","disabled Flow preserved "+label);
    check(files.get(shared+"jkbms.html")==="JK custom content"&&files.get(shared+"finance.html")==="Finance custom content","other module preservation "+label);
    const d=run("CHECK VOLTRONIC DOCTOR");
    check(!!d[0]===wantD,"Doctor selection "+label);
    if(d[0]) check(JSON.parse(run("BUILD VOLTRONIC DOCTOR",d[0]).payload).dashboard_meta.url_path==="voltronic-doctor","Doctor path "+label);
  }
  for(const mode of ["lovelace","html","both","disabled"])
    for(const f of [false,true]) for(const h of [false,true])
      for(const d of [false,true]) for(const active of [false,true])
        for(const lang of ["fr","en"]) scenario(mode,f,h,d,active,lang);
  for(const mode of ["lovelace","html","both","disabled"]) scenario(mode,true,true,false,true,"en",true);
  scenario("disabled",true,true,true,true,"fr",false,true);
  globals.clear(); writes.length=0;
  globals.set("premium.active",true);
  for(const name of names.slice(1,6)) check(run(name)===null,"fail closed before options: "+name);
  check(writes.length===0,"no writes before options");
  for(const input of [null,{}, {dashboard_meta:{}}]){
    let result=null, connected=false;
    const exitMarker={};
    const process={argv:["node","dashboard_sync.js","delete","/missing.json"],env:{SUPERVISOR_TOKEN:"test"},exit(code){result=code;throw exitMarker;}};
    const fakeFs={existsSync(){return input!==null},readFileSync(){return JSON.stringify(input)}};
    try {
      new Function("require","process","console","WebSocket",syncSource.replace(/^#![^\n]*\n/,""))(
        name=>{if(name==="fs")return fakeFs;throw Error("unexpected require");},process,{log(){},error(){}},class {constructor(){connected=true;}}
      );
    } catch(e){if(e!==exitMarker)throw e;}
    check(result===0&&!connected,"missing descriptor safe delete");
  }
  return {cases,checks};
}
module.exports=test;
if(require.main===module){
  const fs=require("node:fs"),path=require("node:path");
  const folder=path.join(__dirname,"..");
  console.log(test(JSON.parse(fs.readFileSync(path.join(folder,"flows.json"),"utf8")),fs.readFileSync(path.join(folder,"dashboard_sync.js"),"utf8")));
}
