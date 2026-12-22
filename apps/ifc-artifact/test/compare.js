const fs=require('fs'),path=require('path');
const C=require('../app/checker.js'), K=require('../app/compare.js');
const S=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/schemas.json')));
const RD=JSON.parse(fs.readFileSync(path.join(__dirname,'../schemas/rules_data.json')));
const cmp=K.createComparer(C.createChecker(S,RD));
const t=Date.now();
const r=cmp.compare(fs.readFileSync(process.argv[2],'latin1'),fs.readFileSync(process.argv[3],'latin1'),{nameA:'A',nameB:'B'});
console.log(JSON.stringify(r.counts),'tag',r.tagMatched,'byCat',JSON.stringify(r.byCat),((Date.now()-t)/1000).toFixed(2)+'s', 'A',r.a.sid,r.a.total,'B',r.b.sid,r.b.total);
r.items.slice(0,+process.argv[4]||12).forEach(i=>console.log(` ${i.s} ${i.cls} '${i.name}' [${i.storey}] ${i.changes.map(c=>c.cat+':'+c.key+' '+c.a+' → '+c.b).join(' | ').slice(0,300)}`));
