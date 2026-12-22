const fs=require('fs'),path=require('path');
const C=require('../app/checker.js'), I=require('../app/ids.js');
const S=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/schemas.json')));
const RD=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/rules_data.json')));
const ch=C.createChecker(S,RD), ic=I.createIdsChecker(RD);
const base=path.join(__dirname,'../IDS/Documentation/ImplementersDocumentation/TestCases');
let ok=0,bad=[],n=0;
for(const d of fs.readdirSync(base)){ const dd=path.join(base,d); if(!fs.statSync(dd).isDirectory())continue;
 for(const f of fs.readdirSync(dd).filter(x=>x.endsWith('.ids'))){
  n++; const exp=f.split('-')[0]; let got;
  try{ const ids=I.parseIds(fs.readFileSync(path.join(dd,f),'utf8')); const L=ch.load(fs.readFileSync(path.join(dd,f.replace(/\.ids$/,'.ifc')),'latin1'));
   const r=ic.run(L.model,ids); const st=r.specs.map(s=>s.status);
   got = st.every(s=>s==='pass'||s==='nvt') ? 'pass' : st.some(s=>s==='invalid') ? 'invalid' : 'fail';
   var detail=r.specs.map(s=>s.status+(s.note?' '+s.note:'')+(s.failures[0]?' '+s.failures[0].msgs.join(';'):'')).join(' | ');
  }catch(e){got='error'; detail=e.message;}
  const good = exp==='pass'? got==='pass' : exp==='fail' ? (got==='fail') : (got==='invalid'||got==='fail');
  if(good)ok++; else bad.push(`${d}/${f} verwacht ${exp}, kreeg ${got}: ${detail}`);
 }}
console.log(`${ok}/${n} testgevallen goed`); bad.forEach(b=>console.log(' ',b.slice(0,300)));
