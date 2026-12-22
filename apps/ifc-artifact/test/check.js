const fs=require('fs'),path=require('path');
const C=require('../app/checker.js');
const S=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/schemas.json')));
const RD=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/rules_data.json')));
const ch=C.createChecker(S,RD);
for(const f of process.argv.slice(2)){
  const t=Date.now(); const r=ch.validate(fs.readFileSync(f,'latin1'));
  console.log(`== ${path.basename(f)} [${r.sid}] ${r.summary.errors} fout-regels, ${r.summary.warnings} waarsch., ${r.summary.passed} ok, ${r.summary.na} nvt  ${((Date.now()-t)/1000).toFixed(2)}s`);
  r.results.filter(x=>x.status==='fail').forEach(x=>console.log(`   ${x.sev==='fout'?'✗':'!'} ${x.code} (${x.fails}) ${x.examples.slice(0,2).join(' || ').slice(0,230)}`));
}
