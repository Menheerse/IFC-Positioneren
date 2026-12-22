// Headless Chrome via DevTools-protocol: pagina openen, acties uitvoeren, screenshots maken.
const {spawn}=require('child_process'),fs=require('fs');
const url='file://'+require('path').resolve(__dirname,'../app/index.html')+(process.argv[2]||'');
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--remote-debugging-port=9333','--window-size=1280,900','--user-data-dir=/tmp/chr'+Date.now(),'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let ver; for(let i=0;i<40;i++){ try{ ver=await (await fetch('http://127.0.0.1:9333/json/list')).json(); if(ver.length)break; }catch(e){} await sleep(250); }
 const page=ver.find(p=>p.type==='page'); const ws=new WebSocket(page.webSocketDebuggerUrl); let id=0; const pend={}; const logs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data); if(m.id&&pend[m.id]){pend[m.id](m);delete pend[m.id];} if(m.method==='Runtime.exceptionThrown')logs.push('EXC '+JSON.stringify(m.params.exceptionDetails.exception&&m.params.exceptionDetails.exception.description||m.params.exceptionDetails.text)); if(m.method==='Runtime.consoleAPICalled')logs.push('LOG '+m.params.args.map(a=>a.value||a.description).join(' '));};
 await new Promise(r=>ws.onopen=r);
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}));});
 const ev=async expr=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true}); return r.result&&r.result.result&&r.result.result.value;};
 const shot=async(name,full)=>{ if(full){ const h=await ev('document.documentElement.scrollHeight'); await send('Emulation.setDeviceMetricsOverride',{width:1280,height:Math.min(h,6000),deviceScaleFactor:1,mobile:false}); } const r=await send('Page.captureScreenshot',{format:'png'}); fs.mkdirSync(require('path').join(__dirname,'shots'),{recursive:true});fs.writeFileSync(require('path').join(__dirname,'shots',name+'.png'),Buffer.from(r.result.data,'base64')); if(full) await send('Emulation.clearDeviceMetricsOverride'); };
 await send('Runtime.enable'); await send('Page.enable');
 await send('Page.navigate',{url}); await sleep(1500);
 const A3=process.argv[3]||'[]'; const steps=JSON.parse(A3[0]==='@'?require('fs').readFileSync(A3.slice(1),'utf8'):A3);
 for(const s of steps){ if(s.js){ const v=await ev(s.js); if(s.log) console.log(s.log, JSON.stringify(v).slice(0,600)); } if(s.wait) await sleep(s.wait); if(s.shot) await shot(s.shot,s.full); if(s.mobile){ await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true}); await sleep(400);} }
 console.log(logs.join('\n')||'geen console-fouten');
 ws.close(); chrome.kill();
})().catch(e=>{console.error(e);chrome.kill();});
