/* Workerdeel van de plugin IFC-toets: bestand of zip lezen en de rekenkern (engine.js en regels.js, staan hiervoor) starten. */
const say=(s,p)=>postMessage({t:'p',s,p});
async function inflate(blob,size,raw){const out=new Uint8Array(size);let o=0;const rd=(raw?blob.stream():blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).getReader();for(;;){const{done,value}=await rd.read();if(done)break;out.set(value,o);o+=value.length;say('Uitpakken',o/size*.02)}return out}
async function unzip(file){const n=file.size,b=new DataView(await file.slice(Math.max(0,n-66000)).arrayBuffer());let e=b.byteLength-22;while(e>=0&&b.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('Dit zipbestand is beschadigd of onvolledig.');
  const c=b.getUint16(e+10,true),sz=b.getUint32(e+12,true),off=b.getUint32(e+16,true);if(off===0xffffffff)throw new Error('Zip64-archieven worden niet ondersteund. Pak het bestand eerst uit.');
  const d=new DataView(await file.slice(off,off+sz).arrayBuffer()),L=[];let p=0;for(let i=0;i<c;i++){const m=d.getUint16(p+10,true),cs=d.getUint32(p+20,true),us=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),lo=d.getUint32(p+42,true),fl=d.getUint16(p+8,true),name=new TextDecoder(fl&2048?'utf-8':'latin1').decode(new Uint8Array(d.buffer,p+46,nl));p+=46+nl+xl+cl;if(/\.ifc$/i.test(name)&&!/^__MACOSX/.test(name)){if(fl&1)throw new Error('Dit zipbestand heeft een wachtwoord.');L.push({name:name.split('/').pop(),m,cs,us,lo})}}
  if(!L.length)throw new Error('Er zit geen .ifc in dit zipbestand.');return L}
async function entry(file,e){const h=new DataView(await file.slice(e.lo,e.lo+30).arrayBuffer()),s=e.lo+30+h.getUint16(26,true)+h.getUint16(28,true);return inflate(file.slice(s,s+e.cs),e.us,e.m===0)}
onmessage=async({data:d})=>{try{
  if(d.buf){const r=run(new Uint8Array(d.buf),d.schema,d.opt,say,d.bsi);return postMessage({t:'done',res:r.res,blob:r.out?new Blob([r.out],{type:'application/octet-stream'}):null})}
  const head=new Uint8Array(await d.file.slice(0,4).arrayBuffer()),isZip=head[0]===80&&head[1]===75;
  if(d.list)return postMessage({t:'list',items:isZip?await unzip(d.file):[null]});
  if(!isZip&&d.file.size>2.1e9)throw new Error('Dit bestand is groter dan 2 GB; dat past niet in het geheugen van de browser.');
  const buf=d.entry?await entry(d.file,d.entry):new Uint8Array(await d.file.arrayBuffer());
  const r=run(buf,d.schema,d.opt,say,d.bsi);postMessage({t:'done',res:r.res,blob:r.out?new Blob([r.out],{type:'application/octet-stream'}):null})
}catch(e){postMessage({t:'err',m:e instanceof RangeError?'Te weinig geheugen in deze browser voor dit bestand. Sluit andere tabbladen of gebruik een 64-bits browser op een computer.':e.message})}}
