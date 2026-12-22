const fs=require('fs'),path=require('path');
const C=require('../app/checker.js'), IL=require('../app/ils.js');
const S=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/schemas.json')));
const RD=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/rules_data.json')));
const ch=C.createChecker(S,RD);
for(const f of process.argv.slice(2)){ const t=Date.now(); const v=ch.validate(fs.readFileSync(f,'latin1')); const r=IL.runIls(v.model,{fileName:path.basename(f),bsi:v});
 console.log(`== ${path.basename(f)}: ${r.objects} objecten, ${r.summary.errors} fout, ${r.summary.warnings} waarsch, ${r.summary.passed} ok ${((Date.now()-t)/1000).toFixed(2)}s`);
 r.results.forEach(x=>console.log(`  ${x.status==='pass'?'✓':x.status==='nvt'?'-':x.sev==='fout'?'✗':'!'} ${x.code} ${x.checked?(x.checked-Math.min(x.fails,x.checked))+'/'+x.checked:''} ${x.examples[0]||''}`.slice(0,200)));}
