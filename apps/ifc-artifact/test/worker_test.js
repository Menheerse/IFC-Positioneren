const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync('app/index.html','utf8');
const grab=id=>html.match(new RegExp('<script[^>]*id="'+id+'">([\\s\\S]*?)</script>'))[1];
const main=html.match(/<script>\n\{([\s\S]*)\}\n<\/script>/)[1];
const tpl=main.match(/const workerSrc = (\$\('#engineSrc'\)[\s\S]*?`;)\nconst worker/)[1];
const $=s=>({textContent:grab(s.slice(1))});
const src=eval(tpl.replace(/;$/,''));
const msgs=[];const self={postMessage:m=>msgs.push(m)};self.self=self;
const ctx=vm.createContext({self,TextEncoder,Blob,Response,CompressionStream,Uint8Array,Uint32Array,DataView,ArrayBuffer,JSON,Math,Date,String,Number,Object,Array,Map,Set,BigInt,Error,RegExp,console,crypto});
vm.runInContext(src,ctx);
const buf=fs.readFileSync(process.argv[2]);
self.onmessage({data:{id:1,name:require('path').basename(process.argv[2]),buf:buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),opts:{withReport:true,viewDefinition:'CoordinationView_V2.0'}}}).then(async()=>{
 const d=msgs.find(m=>m.done)||msgs.find(m=>m.error);
 if(d.error){console.log('ERR',d.error);return;}
 fs.writeFileSync('/tmp/'+d.zipName,Buffer.from(await d.zip.arrayBuffer()));
 console.log('zip',d.zipName,d.report.validation.errorCount,'fouten; progress msgs',msgs.length);
});
