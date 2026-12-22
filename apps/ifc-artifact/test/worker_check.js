const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync('app/index.html','utf8');
const grab=id=>html.match(new RegExp('<script[^>]*id="'+id+'">([\\s\\S]*?)</script>'))[1];
const main=html.match(/<script>\n\{([\s\S]*)\}\n<\/script>/)[1];
const tpl=main.match(/const workerSrc = (\$\('#engineSrc'\)[\s\S]*?`;)\nconst worker/)[1];
const $=s=>({textContent:grab(s.slice(1))});
const src=eval(tpl.replace(/;$/,''));
const msgs=[];const self={postMessage:m=>msgs.push(m)};self.self=self;
const ctx=vm.createContext({self,TextEncoder,TextDecoder,Blob,Response,CompressionStream,Uint8Array,Uint32Array,DataView,ArrayBuffer,JSON,Math,Date,String,Number,Object,Array,Map,Set,BigInt,Error,RegExp,console,crypto,parseInt,parseFloat,isFinite,isNaN,Infinity,NaN});
vm.runInContext(src,ctx);
(async()=>{
 const buf=fs.readFileSync(process.argv[2]);
 const idsTxt=fs.readFileSync(process.argv[3],'utf8');
 await self.onmessage({data:{cmd:'check',id:1,name:'x.ifc',buf:buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),opts:{bsi:true,ils:true,ids:[{name:'t.ids',text:idsTxt}],originLimit:1000}}});
 const d=msgs.find(m=>m.done)||msgs.find(m=>m.error);
 if(d.error){console.log('ERR',d.error);return;}
 const c=d.check; console.log('bsi',c.bsi.results.length,'ils',c.ils.results.length,'ids',c.ids.map(r=>r.specs.map(s=>s.name+':'+s.status+' '+s.applicable+'/'+s.failed).join(', ')));
 // structured clone test
 structuredClone(c); console.log('clone ok', JSON.stringify(c).length);
 // convert then checkConverted
 msgs.length=0; await self.onmessage({data:{id:2,name:'x.ifc',buf:buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),opts:{withReport:true}}});
 msgs.length=0; await self.onmessage({data:{cmd:'checkConverted',id:3,src:2,name:'x_IFC2X3.ifc',opts:{bsi:true,ils:true,ids:[]}}});
 const e=msgs.find(m=>m.done)||msgs.find(m=>m.error); console.log('converted check:', e.error||e.check.sid, e.check&&e.check.bsi.summary);
})();
