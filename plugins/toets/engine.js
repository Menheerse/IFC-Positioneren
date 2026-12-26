// IFC-rekenkern: inlezen, toetsen, verkleinen en bewijzen dat er niets verloren is.
// Werkt op bytes en typed arrays, zodat modellen van honderden MB's in de browser passen.
const TD=new TextDecoder('latin1'),TE=new TextEncoder();
const GEO=new Set(('CARTESIANPOINT DIRECTION VECTOR AXIS1PLACEMENT AXIS2PLACEMENT2D AXIS2PLACEMENT3D CARTESIANTRANSFORMATIONOPERATOR2D CARTESIANTRANSFORMATIONOPERATOR3D CARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM '+
'POLYLINE LINE CIRCLE ELLIPSE TRIMMEDCURVE COMPOSITECURVESEGMENT COMPOSITECURVE INDEXEDPOLYCURVE CARTESIANPOINTLIST2D CARTESIANPOINTLIST3D POLYLOOP FACEOUTERBOUND FACEBOUND FACE CLOSEDSHELL OPENSHELL CONNECTEDFACESET '+
'FACETEDBREP FACETEDBREPWITHVOIDS FACEBASEDSURFACEMODEL SHELLBASEDSURFACEMODEL PLANE EXTRUDEDAREASOLID REVOLVEDAREASOLID SWEPTDISKSOLID BOOLEANRESULT BOOLEANCLIPPINGRESULT HALFSPACESOLID POLYGONALBOUNDEDHALFSPACE '+
'RECTANGLEPROFILEDEF ARBITRARYCLOSEDPROFILEDEF ARBITRARYPROFILEDEFWITHVOIDS CIRCLEPROFILEDEF CIRCLEHOLLOWPROFILEDEF ISHAPEPROFILEDEF LSHAPEPROFILEDEF USHAPEPROFILEDEF RECTANGLEHOLLOWPROFILEDEF '+
'TRIANGULATEDFACESET POLYGONALFACESET INDEXEDPOLYGONALFACE INDEXEDPOLYGONALFACEWITHVOIDS BOUNDINGBOX').split(' ').map(x=>'IFC'+x));
const MERGE=new Set([...GEO,...('COLOURRGB SURFACESTYLESHADING SURFACESTYLERENDERING SURFACESTYLE PRESENTATIONSTYLEASSIGNMENT STYLEDITEM PROPERTYSINGLEVALUE PROPERTYENUMERATEDVALUE QUANTITYLENGTH QUANTITYAREA QUANTITYVOLUME QUANTITYCOUNT QUANTITYWEIGHT QUANTITYTIME').split(' ').map(x=>'IFC'+x)]);
// Entiteiten die iets óver een ander zeggen: hun doel wordt nooit samengevoegd.
const ANNOT=/LAYERASSIGNMENT|LAYERWITHSTYLE|PROFILEPROPERTIES|SHAPEASPECT|TEXTUREMAP|COLOURMAP|TEXTURECOORDINATE|RESOURCE.*RELATIONSHIP|EXTERNALREFERENCERELATIONSHIP|PROPERTYDEPENDENCY/;

function grow(a,n){const b=new a.constructor(Math.max(n,Math.ceil(a.length*1.6)));b.set(a);return b}
class IfcError extends Error{}

function parse(buf,onp){
  const N=buf.length;
  const find=(s,from,to)=>{const q=TE.encode(s);o:for(let i=from;i<to;i++){for(let j=0;j<q.length;j++)if(buf[i+j]!==q[j])continue o;return i}return -1};
  const d=find('DATA',0,Math.min(N,1e6));
  if(find('ISO-10303-21',0,Math.min(N,2000))<0||d<0)throw new IfcError('Dit is geen IFC-bestand in STEP-formaat (ISO 10303-21).');
  let p=buf.indexOf(59,d)+1;
  const header=TD.decode(buf.subarray(0,p));
  let cap=Math.max(1000,Math.ceil(N/48)),n=0,rn=0;
  let id=new Uint32Array(cap),st=new Uint32Array(cap),en=new Uint32Array(cap),ty=new Uint16Array(cap),rs=new Uint32Array(cap+1),rf=new Uint32Array(Math.ceil(N/22)+100);
  const names=[],nm=new Map(),synt=[];let nsynt=0,maxId=0,nonAscii=0,fNA=-1,tail='',ended=false;
  const bad=(pos,why)=>{nsynt++;if(synt.length<12)synt.push(why+' bij: '+TD.decode(buf.subarray(pos,Math.min(N,pos+70))).replace(/\s+/g,' '))};
  let tick=0;
  for(;;){
    let c=buf[p];
    while(p<N&&(c<=32))c=buf[++p];
    if(p>=N)break;
    if(c===47&&buf[p+1]===42){p+=2;while(p<N&&!(buf[p]===42&&buf[p+1]===47))p++;p+=2;continue}
    if(c!==35){
      const e=buf.indexOf(59,p),w=TD.decode(buf.subarray(p,e<0?Math.min(N,p+40):e+1)).trim();
      if(/^(ENDSEC|DATA|END-ISO-10303-21)/.test(w)){tail+=w+'\n';if(/^END-ISO/.test(w)){ended=true;break}p=e<0?N:e+1;continue}
      bad(p,'Onleesbare regel');if(e<0)break;p=e+1;continue}
    const p0=p;let v=0;p++;
    while((c=buf[p])>=48&&c<=57){v=v*10+c-48;p++}
    while(buf[p]<=32)p++;
    if(buf[p]!==61){bad(p0,'"=" ontbreekt');const e=buf.indexOf(59,p);if(e<0)break;p=e+1;continue}
    p++;while(buf[p]<=32)p++;
    const q=p;let h=0;while((c=buf[p])>=48&&c!==59&&c!==61){h=(Math.imul(h,31)+c)|0;p++}
    let b=nm.get(h),t=-1;
    if(b)for(const k of b){const s=names[k];if(s.length===p-q){let ok=true;for(let j=0;j<s.length;j++)if(s.charCodeAt(j)!==buf[q+j]){ok=false;break}if(ok){t=k;break}}}
    if(t<0){t=names.length;names.push(TD.decode(buf.subarray(q,p)));if(b)b.push(t);else nm.set(h,[t])}
    while(buf[p]<=32)p++;
    if(buf[p]!==40){bad(p0,'"(" ontbreekt');const e=buf.indexOf(59,p);if(e<0)break;p=e+1;continue}
    p++;
    if(n>=cap){cap=Math.ceil(cap*1.6);id=grow(id,cap);st=grow(st,cap);en=grow(en,cap);ty=grow(ty,cap);rs=grow(rs,cap+1)}
    st[n]=p;rs[n]=rn;let last=p,dep=1;
    for(;;){
      c=buf[p];
      if(c===39){p++;for(;;){c=buf[p];if(c===39){if(buf[p+1]===39){p+=2;continue}break}if(c>126||c<32){nonAscii++;if(fNA<0)fNA=n}if(++p>=N)break}p++;continue}
      if(c===35){p++;let r=0;while((c=buf[p])>=48&&c<=57){r=r*10+c-48;p++}if(rn>=rf.length)rf=grow(rf,rn+1);rf[rn++]=r;continue}
      if(c===40)dep++;else if(c===41){dep--;last=p}
      else if(c===59)break;
      else if(c===47&&buf[p+1]===42){while(p<N&&!(buf[p]===42&&buf[p+1]===47))buf[p++]=32;buf[p]=buf[p+1]=32;continue}
      if(++p>=N)break}
    if(p>=N)bad(p0,'Entiteit niet afgesloten');
    else if(dep!==0)bad(p0,'Haakjes kloppen niet');
    en[n]=last;id[n]=v;ty[n]=t;if(v>maxId)maxId=v;n++;p++;
    if((++tick&262143)===0&&onp)onp(p/N);
  }
  rs=rs.slice(0,n+1);rs[n]=rn;
  const m={buf,n,header,names,id:id.slice(0,n),st:st.slice(0,n),en:en.slice(0,n),ty:ty.slice(0,n),rs,rf:rf.slice(0,rn),synt,nsynt,nonAscii,fNA,tail,ended,dupIds:0,dang:0,dangEx:[]};
  // verwijzingen van #id naar index; NONE = verwijst naar niets
  const NONE=0xffffffff;let get;
  if(maxId<4e8){const map=new Uint32Array(maxId+1).fill(NONE);for(let i=0;i<n;i++){if(map[m.id[i]]!==NONE)m.dupIds++;map[m.id[i]]=i}get=x=>x>maxId?NONE:map[x]}
  else{const map=new Map();for(let i=0;i<n;i++){if(map.has(m.id[i]))m.dupIds++;map.set(m.id[i],i)}get=x=>map.has(x)?map.get(x):NONE}
  for(let i=0;i<n;i++)for(let k=rs[i];k<rs[i+1];k++){const r=get(m.rf[k]);if(r===NONE){m.dang++;if(m.dangEx.length<8)m.dangEx.push(`#${m.id[i]} → #${m.rf[k]}`)}m.rf[k]=r}
  const f=header.replace(/\/\*[\s\S]*?\*\//g,'');
  m.schema=(f.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']*)'/)||[])[1]||'';
  m.fileName=(f.match(/FILE_NAME\s*\(\s*'((?:[^']|'')*)'\s*,\s*'([^']*)'/)||[]);
  m.view=(f.match(/ViewDefinition\s*\[\s*([^\]]*)\]/)||[])[1]||'';
  const str=[...f.slice(Math.max(0,f.indexOf('FILE_NAME'))).matchAll(/'((?:[^']|'')*)'/g)].map(x=>x[1]);
  m.app=(f.match(/FILE_NAME\s*\(([\s\S]*?)\)\s*;/)||['',''])[1].match(/'((?:[^']|'')*)'/g)?.slice(-2)[0]?.slice(1,-1)||'';
  return m}

function decode(s){return s.replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g,(_,h)=>h.match(/.{4}/g).map(x=>String.fromCharCode(parseInt(x,16))).join('')).replace(/\\X4\\([0-9A-Fa-f]+)\\X0\\/g,(_,h)=>h.match(/.{8}/g).map(x=>String.fromCodePoint(parseInt(x,16)||63)).join('')).replace(/\\X\\([0-9A-Fa-f]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16))).replace(/\\S\\(.)/g,(_,c)=>String.fromCharCode(c.charCodeAt(0)+128)).replace(/''/g,"'")}
function args(m,i){ // hoofdargumenten als tekst
  const s=TD.decode(m.buf.subarray(m.st[i],m.en[i])),o=[];let d=0,q=false,a=0;
  for(let k=0;k<s.length;k++){const c=s[k];if(c==="'")q=!q;else if(!q){if(c==='(')d++;else if(c===')')d--;else if(c===','&&!d){o.push(s.slice(a,k).trim());a=k+1}}}
  o.push(s.slice(a).trim());return o}
const txt=s=>s&&s[0]==="'"?decode(s.slice(1,-1)):'';

// ---------- schema ----------
function prepSchema(S){
  const E=S.E.map((e,i)=>({i,name:e[0],up:e[0].toUpperCase(),sup:e[1],abs:e[2],own:e[3],der:new Set(e[4])}));
  const all=e=>e.at||(e.at=[...(e.sup>=0?all(E[e.sup]):[]),...e.own]);
  E.forEach(all);
  const by=new Map(E.map(e=>[e.up,e])),n=E.length,sub=new Uint8Array(n*n);
  for(const e of E)for(let k=e.i;k>=0;k=E[k].sup)sub[e.i*n+k]=1;
  const X={},C={},T={};
  for(const k in S.X)X[k]=new Set(S.X[k]);
  for(const k in S.C)C[k]={ent:S.C[k].filter(x=>by.has(x.toUpperCase())).map(x=>by.get(x.toUpperCase()).i),val:new Set(S.C[k].map(x=>x.toUpperCase()))};
  for(const k in S.T)T[k.toUpperCase()]=S.T[k];
  return{E,by,n,sub,X,C,T,inv:S.I||[],uniq:S.U||[],isA:(up,base)=>{const a=by.get(up),b=by.get(base);return !!(a&&b&&sub[a.i*n+b.i])}}}

// ---------- toetsing ----------
function validate(m,SC,onp,B){
  const {buf,n,st,en,ty,rs,rf,names}=m,R=new Map();
  const add=(cat,sev,key,title,i,det)=>{let r=R.get(key);if(!r)R.set(key,r={cat,sev,key,title,count:0,ex:[]});r.count++;if(r.ex.length<6)r.ex.push((i>=0?`#${m.id[i]} ${names[ty[i]]}`:'')+(det?(i>=0?': ':'')+det:''))};
  // 1. STEP
  if(m.nsynt)add('STEP','fout','syntax','Regels die niet aan de STEP-syntax voldoen',-1,m.synt[0]),R.get('syntax').count=m.nsynt,R.get('syntax').ex=m.synt.slice(0,6);
  if(!m.ended)add('STEP','fout','eind','Bestand is niet afgesloten met END-ISO-10303-21; mogelijk afgekapt',-1);
  if(m.dupIds)add('STEP','fout','dupid','Entiteitnummers (#) komen dubbel voor',-1,m.dupIds+' dubbel'),R.get('dupid').count=m.dupIds;
  if(m.dang)add('STEP','fout','dang','Verwijzingen naar entiteiten die niet bestaan',-1),R.get('dang').count=m.dang,R.get('dang').ex=m.dangEx.slice(0,6);
  if(m.nonAscii)add('STEP','fout','ascii','Tekens in tekst die volgens STEP gecodeerd moeten zijn',m.fNA),R.get('ascii').count=m.nonAscii;
  const H=m.header;
  if(!/FILE_DESCRIPTION\s*\(/.test(H)||!/FILE_NAME\s*\(/.test(H))add('STEP','fout','hdr','Header mist FILE_DESCRIPTION of FILE_NAME',-1);
  if(m.fileName[2]!==undefined&&!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(m.fileName[2]))add('STEP','waarschuwing','tijd','Tijdstempel in de header is geen ISO 8601-notatie',-1,m.fileName[2]||'(leeg)');
  if(!m.view)add('STEP','waarschuwing','mvd','Header noemt geen Model View Definition',-1);
  if(!SC){add('Schema','fout','schema','Schemaversie wordt niet ondersteund; alleen IFC2X3, IFC4 en IFC4X3_ADD2 zijn te toetsen',-1,m.schema||'(leeg)');return{issues:[...R.values()]}}
  // 2. schema per entiteit
  const ent=names.map(x=>SC.by.get(x)),{sub,n:sn,X,C,T,E}=SC,entIdx=new Int32Array(names.map((x,k)=>ent[k]?ent[k].i:-1));
  const stamp=new Uint32Array(n);let mark=0,p=0,cur=0,k=0,an='';
  const err=(key,title,det)=>add('Schema','fout',key,title,cur,an+(det?' '+det:''));
  const skipStr=()=>{const a=p++;for(;;){if(buf[p]===39){if(buf[p+1]===39){p+=2;continue}break}p++}p++;return p-a-2};
  const ws=()=>{while(buf[p]<=32)p++};
  const skip=()=>{let d=0;for(;;){const c=buf[p];if(c===39){skipStr();continue}if(c===35)k++;if(c===40)d++;else if(c===41){if(!d)return;d--}else if(c===44&&!d)return;if(p>=en[cur])return;p++}};
  const tok=()=>{const a=p;while(p<en[cur]&&buf[p]!==44&&buf[p]!==41&&buf[p]!==40)p++;return TD.decode(buf.subarray(a,p)).trim()};
  function val(t){ // toetst één waarde, laat p achter de waarde staan
    ws();const c=buf[p];
    if(typeof t==='number'){ // verwijzing
      if(c!==35){err('typ','Waarde heeft een ander type dan het schema voorschrijft','verwacht verwijzing naar '+E[t].name);skip();return}
      const r=rf[k++];p++;while(buf[p]>=48&&buf[p]<=57)p++;
      if(r!==0xffffffff){const e=entIdx[ty[r]];if(e>=0&&!sub[e*sn+t])err('ref','Verwijzing naar een verkeerd soort entiteit',`verwacht ${E[t].name}, is ${names[ty[r]]}`)}
      return}
    if(typeof t==='object'){
      if(c!==40){err('typ','Waarde heeft een ander type dan het schema voorschrijft','verwacht een lijst');skip();return}
      p++;ws();let cnt=0;const set=t[0]==='s',mk=set?++mark:0;let dup=false;
      if(buf[p]===41)p++;else for(;;){
        if(set){ws();if(buf[p]===35&&rf[k]!==0xffffffff){if(stamp[rf[k]]===mk)dup=true;stamp[rf[k]]=mk}}
        const q=p;val(t[3]);cnt++;ws();if(buf[p]===44){p++;continue}if(buf[p]===41){p++;break}if(p>=en[cur]||p===q)break}
      if(cnt<t[1]&&t[0]!=='a'||(t[2]>=0&&cnt>t[2]&&t[0]!=='a'))err('card','Aantal waarden in een lijst valt buiten de grenzen van het schema',`${cnt} waarde(n), toegestaan ${t[1]} tot ${t[2]<0?'onbeperkt':t[2]}`);
      if(dup)err('uniek','Verzameling (SET) bevat hetzelfde item meer dan eens');
      return}
    const f=t[0];
    if(f==='R'||f==='N'||f==='I'){
      const a=p;let dot=false,ok=(c>=48&&c<=57)||c===45||c===43;
      while(p<en[cur]&&buf[p]!==44&&buf[p]!==41){const x=buf[p];if(x===46)dot=true;else if(!((x>=48&&x<=57)||x===45||x===43||x===69||x===101||x<=32))ok=false;p++}
      if(!ok){p=a;err('typ','Waarde heeft een ander type dan het schema voorschrijft','verwacht een getal');skip()}
      else if(f==='R'&&!dot)err('real','Decimaal getal zonder decimale punt',TD.decode(buf.subarray(a,p)));
      else if(f==='I'&&dot)err('int','Geheel getal met decimalen',TD.decode(buf.subarray(a,p)));
      return}
    if(f==='S'||f==='G'){
      if(c!==39){err('typ','Waarde heeft een ander type dan het schema voorschrijft','verwacht tekst');skip();return}
      const a=p,l=skipStr();
      if(t==='S255'&&l>255){const s=decode(TD.decode(buf.subarray(a+1,p-1)));if(s.length>255)err('len','Tekst langer dan 255 tekens in IfcLabel of IfcIdentifier',s.length+' tekens')}
      return}
    if(f==='B'||f==='L'||f==='E'){
      const s=tok(),v=s.slice(1,-1);
      if(s[0]!=='.')err('typ','Waarde heeft een ander type dan het schema voorschrijft','verwacht een keuzewaarde, is '+s.slice(0,30));
      else if(f==='E'?!X[t.slice(1)].has(v):!(v==='T'||v==='F'||(f==='L'&&v==='U')))err('enum','Keuzewaarde (enumeratie) bestaat niet in het schema',s);
      return}
    if(f==='C'){const S=C[t.slice(1)];
      if(c===35){const r=rf[k++];p++;while(buf[p]>=48&&buf[p]<=57)p++;if(r!==0xffffffff){const e=entIdx[ty[r]];if(e>=0&&!S.ent.some(x=>sub[e*sn+x]))err('ref','Verwijzing naar een verkeerd soort entiteit',`${names[ty[r]]} past niet in ${t.slice(1)}`)}return}
      const a=p;while(buf[p]>=48)p++;const w=TD.decode(buf.subarray(a,p));
      if(buf[p]!==40||!S.val.has(w)){err('sel','Waardetype past niet bij het attribuut',(w||String.fromCharCode(c))+' in '+t.slice(1));p=a;skip();return}
      p++;val(T[w]);ws();if(buf[p]===41)p++;else{skip();if(buf[p]===41)p++}return}
    skip()}
  const guid=new Map();let nroot=0;const rootFl=new Uint8Array(names.length);names.forEach((x,i)=>{if(SC.isA(x,'IFCROOT'))rootFl[i]=1});
  for(let i=0;i<n;i++){
    cur=i;const e=ent[ty[i]];
    if((i&262143)===0&&onp)onp(i/n);
    if(!e){an='';err('onbekend','Entiteit bestaat niet in deze schemaversie');continue}
    if(e.abs){an='';err('abstract','Abstracte entiteit mag niet zelf voorkomen')}
    p=st[i];k=rs[i];const A=e.at;let a=0;ws();
    if(p<en[i]||A.length)for(;;){
      ws();const D=A[a],c=buf[p];
      if(a>=A.length){an='';a=-1;break}
      an=D[0];
      if(c===36){p++;if(!D[1]&&!e.der.has(a))err('verplicht','Verplicht attribuut is niet ingevuld')}
      else if(c===42){p++;if(!e.der.has(a))err('ster','"*" gebruikt voor een attribuut dat niet afgeleid is')}
      else if(e.der.has(a)){err('afgeleid','Afgeleid attribuut heeft een eigen waarde');skip()}
      else if(rootFl[ty[i]]&&a===0&&c===39){const q=p,l=skipStr(),g=TD.decode(buf.subarray(q+1,p-1));nroot++;
        if(guid.has(g))add('Schema','fout','guid2','GlobalId komt meer dan eens voor',i,g+', ook in #'+guid.get(g));else guid.set(g,m.id[i])}
      else val(D[2]);
      ws();a++;
      if(buf[p]===44&&p<en[i]){p++;continue}
      break}
    if(a!==A.length){an='';err('aantal','Aantal attributen klopt niet met het schema',a<0?'te veel attributen':`${a} van ${A.length}`)}
  }
  m.nroot=nroot;
  const model=semantics(m,SC,add,ent);
  // normatieve regels van buildingSMART (regels.js); omgekeerde relaties en uniekheid komen als schemafouten in dezelfde lijst
  const regels=typeof bsiRegels==='function'&&B?bsiRegels(m,SC,B,add):null;
  return{issues:[...R.values()],model,regels}}

// ---------- modelregels, inventaris, zwaartepunten ----------
function semantics(m,SC,add,ent){
  const {n,ty,rs,rf,names,id,buf,st,en}=m,NONE=0xffffffff,isA=b=>names.map(x=>SC.isA(x,b));
  const of={};names.forEach((x,i)=>of[x]=[]);
  const REL=isA('IFCRELATIONSHIP'),PROD=isA('IFCPRODUCT'),EL=isA('IFCELEMENT'),TYP=isA('IFCTYPEOBJECT'),PSD=isA('IFCPROPERTYSETDEFINITION'),OBJ=isA('IFCOBJECT'),SPAT=names.map((x,i)=>SC.isA(x,'IFCSPATIALSTRUCTUREELEMENT')||SC.isA(x,'IFCSPATIALELEMENT')),OPEN=isA('IFCFEATUREELEMENT');
  const cnt=new Float64Array(names.length),byt=new Float64Array(names.length);
  for(let i=0;i<n;i++){const t=ty[i];cnt[t]++;byt[t]+=en[i]-st[i]+names[t].length+String(id[i]).length+5;if(REL[t]||OBJ[t]||TYP[t]||PSD[t]||/IFCPROJECT|CONTEXT$|UNITASSIGNMENT|MAPCONVERSION/.test(names[t]))of[names[t]].push(i)}
  const g=x=>of[x]||[],idx=new Map();const refs=i=>Array.from(rf.subarray(rs[i],rs[i+1])).filter(x=>x!==NONE);
  // relatie: index van enkelvoudige kant en lijstkant, bepaald uit de argumenten
  const need=new Set();for(const x in of)for(const i of of[x])idx.set(id[i],i);
  const L=s=>[...s.matchAll(/#(\d+)/g)].map(x=>idx.get(+x[1])).filter(x=>x!==undefined);
  const nm=i=>{const a=args(m,i);return txt(a[2])||'(zonder naam)'};
  const lab=i=>`#${id[i]} ${names[ty[i]]} "${nm(i).slice(0,80)}"`;
  const M=(sev,key,title,i,det)=>add('Model',sev,key,title,i,det),W=(sev,key,title,i,det)=>add('Praktijk',sev,key,title,i,det);
  const proj=g('IFCPROJECT');
  for(const i of proj){const a=args(m,i);if(a[8]==='$')W('waarschuwing','units','IfcProject heeft geen eenheden (UnitsInContext)',i)}
  const cont=new Map(),agg=new Map(),typ=new Map(),typed=new Set(),host=new Map(),ps=new Map(),psUsed=new Set(),mat=new Set(),cls=new Set();
  for(const i of g('IFCRELCONTAINEDINSPATIALSTRUCTURE')){const a=args(m,i),s=L(a[5])[0];for(const o of L(a[4]))cont.set(o,s)}
  for(const x of['IFCRELAGGREGATES','IFCRELNESTS'])for(const i of g(x)){const a=args(m,i),w=L(a[4])[0];for(const o of L(a[5]))agg.set(o,w)}
  for(const i of g('IFCRELDEFINESBYTYPE')){const a=args(m,i),t=L(a[5])[0];typed.add(t);for(const o of L(a[4])){if(typ.has(o)&&typ.get(o)!==t)M('fout','typ2','Object heeft meer dan één type',o,nm(o));typ.set(o,t)}}
  for(const i of g('IFCRELVOIDSELEMENT')){const a=args(m,i),o=L(a[5])[0];host.set(o,L(a[4])[0])}
  for(const i of g('IFCRELDEFINESBYPROPERTIES')){const a=args(m,i),q=L(a[5]);for(const s of q)psUsed.add(s);for(const o of L(a[4])){if(!ps.has(o))ps.set(o,[]);ps.get(o).push(...q)}}
  for(const x of names)if(/^IFCRELASSOCIATES(MATERIAL|CLASSIFICATION)$/.test(x))for(const i of g(x))for(const o of L(args(m,i)[4]))(x.endsWith('MATERIAL')?mat:cls).add(o);
  const types=[],prods=[];for(const x in of)for(const i of of[x]){if(TYP[ty[i]])types.push(i);else if(PROD[ty[i]])prods.push(i)}
  for(const t of types)for(const r of refs(t))if(PSD[ty[r]])psUsed.add(r);
  const elems=prods.filter(i=>EL[ty[i]]&&!OPEN[ty[i]]&&!SPAT[ty[i]]);
  for(const i of g('IFCOPENINGELEMENT'))if(!host.has(i))M('waarschuwing','sparing','Sparing hoort niet bij een element',i,nm(i));
  // dubbele eigenschapsnamen in een set
  const pn=i=>{const a=st[i];if(buf[a]!==39)return'';let q=a+1;while(buf[q]!==39)q++;return TD.decode(buf.subarray(a+1,q))};
  let std=0;const cust=new Map();
  for(const i of g('IFCPROPERTYSET')){const nn=nm(i);if(/^Pset_/.test(nn))std++;const s=new Set();for(const r of refs(i))if(/^IFC(PROPERTY|COMPLEXPROP)/.test(names[ty[r]])){const x=pn(r);if(s.has(x)){M('fout','dubprop','Eigenschap komt twee keer voor in dezelfde eigenschappenset',i,`${nn}: ${decode(x)}`);break}s.add(x)}
    if(!cust.has(nn))cust.set(nn,0);cust.set(nn,cust.get(nn)+1)}
  // praktijk
  const sites=g('IFCSITE');let geo='';
  for(const i of sites){const a=args(m,i);const gr=t=>{const v=String(t||'').replace(/[()\s]/g,'').split(',').map(Number);return v.length<3||v.some(x=>!isFinite(x))?NaN:v[0]+v[1]/60+v[2]/3600},b=gr(a[9]),l=gr(a[10]);if(Math.abs(b-42.36)<.2&&Math.abs(l+71.06)<.4)W('waarschuwing','boston','Locatie van het terrein staat nog op een standaardplek van Revit (omgeving Boston, VS)',i,`RefLatitude ${b.toFixed(4)}°, RefLongitude ${l.toFixed(4)}°`);else if(a[9]==='$')W('info','geen locatie','Terrein heeft geen lengte- en breedtegraad',i)}
  const orph=g('IFCPROPERTYSET').concat(g('IFCELEMENTQUANTITY')).filter(i=>!psUsed.has(i));
  for(const i of orph)W('info','weespset','Eigenschappenset is aan geen enkel object of type gekoppeld',i,nm(i));
  for(const i of types)if(!typed.has(i))W('info','leegtype','Type zonder object in dit model',i,nm(i));
  const st2=g('IFCBUILDINGSTOREY'),per=new Map(st2.map(i=>[i,0]));
  for(const o of elems){let q=o,k=0;while(!cont.has(q)&&agg.has(q)&&k++<12)q=agg.get(q);const s=cont.get(q);if(per.has(s))per.set(s,per.get(s)+1)}
  for(const[i,c]of per)if(!c)W('info','leeglaag','Bouwlaag zonder elementen',i,nm(i));
  const prox=elems.filter(i=>names[ty[i]]==='IFCBUILDINGELEMENTPROXY');
  if(elems.length&&prox.length/elems.length>.03)W('waarschuwing','proxy','Elementen geëxporteerd als IfcBuildingElementProxy in plaats van een passende klasse',-1,`${prox.length} van ${elems.length} elementen`),0;
  for(const o of elems)if(!mat.has(o)&&!mat.has(typ.get(o))&&/WALL|SLAB|BEAM|COLUMN|PLATE|COVERING|ROOF/.test(names[ty[o]])&&!/CURTAIN/.test(names[ty[o]]))W('info','geenmat','Bouwkundig element zonder materiaal',o,nm(o));
  if(elems.length&&!std)W('waarschuwing','pset','Geen enkele standaard-eigenschappenset (Pset_…) aanwezig; alleen eigen sets',-1,[...cust.keys()].slice(0,5).join(', '));
  // geometrie per onderdeel
  const ord=order(m),F=new Float64Array(n),O=new Float64Array(n),shell=names.map(x=>/^IFC(CLOSEDSHELL|OPENSHELL|CONNECTEDFACESET)$/.test(x)),tess=names.map(x=>x==='IFCTRIANGULATEDFACESET'||x==='IFCPOLYGONALFACESET'),stopT=names.map((x,i)=>REL[i]||/^IFC(OWNERHISTORY|STYLEDITEM|PRESENTATIONLAYERASSIGNMENT)$/.test(x)),mapI=names.map(x=>x==='IFCMAPPEDITEM');
  for(let q=0;q<n;q++){const i=ord[q],t=ty[i];if(shell[t]){F[i]=O[i]=rs[i+1]-rs[i];continue}
    if(tess[t]){let c=0;for(let z=st[i];z<en[i];z++)if(buf[z]===40)c++;F[i]=O[i]=c;continue}
    if(stopT[t])continue;let f=0,o=0;for(let k=rs[i];k<rs[i+1];k++){const r=rf[k];if(r!==NONE&&F[r]){f+=F[r];o+=O[r]}}F[i]=f;O[i]=mapI[t]?0:o}
  const heavy=new Map(),hv=(k,soort,f,c)=>{const h=heavy.get(k)||{naam:k,soort,vlakken:0,aantal:0};h.vlakken+=f;h.aantal+=c;heavy.set(k,h)},fam=s=>s.replace(/:\d+(:\d+)?$/,'');
  for(const i of prods)if(O[i])hv(fam(nm(i)),names[ty[i]],O[i],1);
  const tc=new Map();for(const t of typ.values())tc.set(t,(tc.get(t)||0)+1);
  for(const i of types)if(F[i])hv(nm(i),names[ty[i]],F[i],tc.get(i)||0);
  let faces=0;for(let i=0;i<n;i++)if(shell[ty[i]])faces+=rs[i+1]-rs[i];else if(tess[ty[i]])faces+=F[i];
  const inv={};for(const o of elems){const x=names[ty[o]];inv[x]=(inv[x]||0)+1}
  const pretty=x=>SC.by.get(x)?.name||x;
  return{project:proj[0]!==undefined?[txt(args(m,proj[0])[2]),txt(args(m,proj[0])[5])].filter(Boolean).join(' – '):'',
    entities:n,rooted:m.nroot,faces,elements:elems.length,types:types.length,psets:g('IFCPROPERTYSET').length,openings:g('IFCOPENINGELEMENT').length,
    inv:Object.entries(inv).map(([a,b])=>[pretty(a),b]).sort((a,b)=>b[1]-a[1]),
    storeys:st2.map(i=>({naam:nm(i),peil:parseFloat(args(m,i)[9])||0,aantal:per.get(i)})).sort((a,b)=>b.peil-a.peil),
    bytes:names.map((x,i)=>[pretty(x),cnt[i],byt[i]]).sort((a,b)=>b[2]-a[2]).slice(0,12),
    heavy:[...heavy.values()].map(h=>({...h,soort:pretty(h.soort)})).sort((a,b)=>b.vlakken-a.vlakken).slice(0,12),
    psetNames:[...cust].sort((a,b)=>b[1]-a[1]).slice(0,20)}}

// kinderen vóór ouders; extra(i) levert schijnkinderen (stijlen van een geometrie-item)
function order(m,sty){
  const {n,rs,rf}=m,out=new Uint32Array(n),seen=new Uint8Array(n);let o=0;const S=[],K=[];
  for(let r=0;r<n;r++){if(seen[r])continue;S.push(r);K.push(rs[r]);seen[r]=1;
    while(S.length){const i=S[S.length-1];let k=K[K.length-1],down=false;
      while(k<rs[i+1]){const c=rf[k++];if(c!==0xffffffff&&!seen[c]){K[K.length-1]=k;seen[c]=1;S.push(c);K.push(rs[c]);down=true;break}}
      if(down)continue;
      if(sty){const s=sty[i];if(s>=0){let c=-1;for(let q=rs[s]+1;q<rs[s+1];q++)if(rf[q]!==0xffffffff&&!seen[rf[q]]){c=rf[q];break}if(c>=0){K[K.length-1]=k;seen[c]=1;S.push(c);K.push(rs[c]);continue}}}
      out[o++]=i;S.pop();K.pop()}}
  return out}

// ---------- getallen ----------
// Schrijft een getal zonder overbodige nullen; bij dec>=0 afgerond. Resultaat staat in NB[0..len).
const NB=new Uint8Array(64);
function num(buf,a,b,dec){
  let dot=-1,exp=false;for(let i=a;i<b;i++){const c=buf[i];if(c===46)dot=i;else if(c===69||c===101)exp=true}
  if(dec>=0&&(dot>=0||exp)){
    if(exp||b-dot-1>dec){let v=+TD.decode(buf.subarray(a,b)),s=v.toFixed(dec);if(s.indexOf('.')<0)s+='.';else s=s.replace(/0+$/,'');if(s==='-0.')s='0.';for(let i=0;i<s.length;i++)NB[i]=s.charCodeAt(i);return s.length}}
  if(dot>=0&&!exp)while(b-1>dot&&buf[b-1]===48)b--;
  if(b-a>64)return -1;
  for(let i=a;i<b;i++)NB[i-a]=buf[i];return b-a}

// Loopt de argumenten van i af: witruimte weg, tekst letterlijk, getallen genormaliseerd.
function walk(m,i,dec,by,ref){
  const buf=m.buf,e=m.en[i];let p=m.st[i],k=m.rs[i];
  while(p<e){const c=buf[p];
    if(c===39){by(39);p++;for(;;){const x=buf[p++];by(x);if(x===39){if(buf[p]===39){by(39);p++;continue}break}}continue}
    if(c===35){p++;while(buf[p]>=48&&buf[p]<=57)p++;ref(m.rf[k],k);k++;continue}
    if((c>=48&&c<=57)||c===45||c===43){const a=p;p++;let x;while((x=buf[p])>=48&&x<=57||x===46||x===69||x===101||((x===45||x===43)&&(buf[p-1]===69||buf[p-1]===101)))p++;
      const l=num(buf,a,p,dec);if(l<0)for(let q=a;q<p;q++)by(buf[q]);else for(let q=0;q<l;q++)by(NB[q]);continue}
    if(c===46){by(c);p++;while(buf[p]!==46){by(buf[p++])}by(46);p++;continue}
    if(c>=65&&c<=90){while((buf[p]>=48&&buf[p]<=57)||(buf[p]>=65&&buf[p]<=95)){by(buf[p++])}continue}
    if(c>32)by(c);p++}}

let h1=0,h2=0;
const hb=b=>{h1=Math.imul(h1^b,0x9E3779B1);h1^=h1>>>15;h2=Math.imul(h2^b,0x5F356495);h2^=h2>>>13};
const hw=w=>{h1=Math.imul(h1^w,0x85EBCA6B);h1^=h1>>>13;h2=Math.imul(h2^(w>>>16|w<<16),0xC2B2AE35|0);h2^=h2>>>16};
const hfin=()=>{h1=Math.imul(h1^(h2>>>11),0x85EBCA6B);h1^=h1>>>16;h2=Math.imul(h2^(h1>>>9),0xC2B2AE35|0);h2^=h2>>>14};
const hstr=s=>{for(let i=0;i<s.length;i++)hb(s.charCodeAt(i))};

// Vingerafdruk per entiteit, inclusief alles waarnaar zij (indirect) verwijst.
function fingerprints(m,decOf,onp){
  const {n,ty,names}=m,ord=order(m),H=new Uint32Array(n*2);
  const seedA=new Uint32Array(names.length),seedB=new Uint32Array(names.length);names.forEach((x,i)=>{h1=0x1234567;h2=0x7654321;hstr(x);seedA[i]=h1;seedB[i]=h2});
  const ref=r=>{hb(35);if(r===0xffffffff)hw(0xdead);else{hw(H[r*2]);hw(H[r*2+1])}};
  for(let q=0;q<n;q++){const i=ord[q];if((q&262143)===0&&onp)onp(q/n);h1=seedA[ty[i]];h2=seedB[ty[i]];walk(m,i,decOf?decOf(i):-1,hb,ref);hfin();H[i*2]=h1;H[i*2+1]=h2}
  return H}
function sorted(H,n,keep){let c=0;for(let i=0;i<n;i++)if(keep(i))c++;const a=new Uint32Array(c*2);let j=0;for(let i=0;i<n;i++)if(keep(i)){a[j++]=H[i*2];a[j++]=H[i*2+1]}const f=new Float64Array(0);new BigUint64Array(a.buffer).sort();return a}
function uniq(a){let j=0;for(let i=0;i<a.length;i+=2)if(!i||a[i]!==a[i-2]||a[i+1]!==a[i-1]){a[j]=a[i];a[j+1]=a[i+1];j+=2}return a.subarray(0,j)}
function diff(a,b){ // aantal in a dat niet in b zit; beide oplopend op 64 bits (little endian)
  let i=0,j=0,d=0;while(i<a.length){if(j>=b.length){d+=(a.length-i)/2;break}const x=a[i+1]-b[j+1]||a[i]-b[j];if(x===0){i+=2;j+=2}else if(x<0){d++;i+=2}else j+=2}return d}

// ---------- verkleinen ----------
function optimize(m,SC,opt,onp){
  const {n,ty,rs,rf,names,buf}=m,NONE=0xffffffff,U=x=>names.indexOf(x);
  const root=names.map(x=>SC.isA(x,'IFCROOT')),REL=names.map(x=>SC.isA(x,'IFCRELATIONSHIP')),PSD=names.map(x=>SC.isA(x,'IFCPROPERTYSETDEFINITION')),TYP=names.map(x=>SC.isA(x,'IFCTYPEOBJECT'));
  const geo=names.map(x=>GEO.has(x)),mer=names.map(x=>MERGE.has(x)),ann=names.map(x=>ANNOT.test(x)),sT=U('IFCSTYLEDITEM');
  const gone=new Uint8Array(n),log={types:0,typeEntities:0,garbage:0,merged:0,mergedBy:{},rounded:0};
  // tellers van echte verwijzingen (stijl- en laagkoppelingen tellen niet mee)
  const cnt=new Uint32Array(n),sty=new Int32Array(n).fill(-1),nomerge=new Uint8Array(n);
  const weak=names.map((x,i)=>i===sT||/^IFCPRESENTATIONLAYER/.test(x));
  for(let i=0;i<n;i++){const t=ty[i];for(let k=rs[i];k<rs[i+1];k++){const r=rf[k];if(r===NONE)continue;
      if(!(weak[t]&&(t!==sT||k===rs[i]&&buf[m.st[i]]===35)))cnt[r]++;if(ann[t])nomerge[r]=1}
    if(t===sT&&buf[m.st[i]]===35&&rf[rs[i]]!==NONE){const r=rf[rs[i]];sty[r]=sty[r]===-1?i:-2;if(sty[r]===-2)nomerge[r]=1}}
  const drop=(i,why)=>{const S=[i];while(S.length){const x=S.pop();if(gone[x])continue;gone[x]=1;log[why]++;
      if(sty[x]>=0&&!gone[sty[x]])S.push(sty[x]);
      for(let k=rs[x];k<rs[x+1];k++){const r=rf[k];if(r===NONE||gone[r])continue;if(ty[x]===sT&&k===rs[x])continue;if(--cnt[r]===0&&(geo[ty[r]]||why==='typeEntities'&&(!root[ty[r]]||PSD[ty[r]])))S.push(r)}}};
  const trim=new Map();
  if(opt.types){
    const typed=new Set(),used=new Uint8Array(n);
    for(let i=0;i<n;i++){const x=names[ty[i]];if(x==='IFCRELDEFINESBYTYPE')typed.add(rf[rs[i+1]-1]);if(x==='IFCMAPPEDITEM'&&rf[rs[i]]!==NONE)used[rf[rs[i]]]=1}
    for(let i=0;i<n;i++)if(TYP[ty[i]]&&!typed.has(i)){let u=false;for(let k=rs[i];k<rs[i+1];k++)if(rf[k]!==NONE&&used[rf[k]])u=true;if(!u){log.types++;drop(i,'typeEntities')}}
    for(let i=0;i<n;i++){if(gone[i]||!(REL[ty[i]]||/^IFCPRESENTATIONLAYER/.test(names[ty[i]])))continue;let c=0;for(let k=rs[i];k<rs[i+1];k++)if(rf[k]!==NONE&&gone[rf[k]])c++;if(!c)continue;
      // vervallen leden uit de lijst halen
      const s=TD.decode(buf.subarray(m.st[i],m.en[i]));let k=rs[i];const t=s.replace(/'(?:[^']|'')*'|#\d+/g,x=>{if(x[0]!=='#')return x;const r=rf[k++];return r!==NONE&&gone[r]?'\u0001':x}),
      u=t.replace(/\(([^()']*)\)/g,(_,l)=>'('+l.split(',').filter(x=>x.trim()!=='\u0001').join(',')+')');
      if(u.includes('\u0001')||u.includes('()')){gone[i]=1;log.typeEntities++}else trim.set(i,u)}}
  for(let i=0;i<n;i++)if(!gone[i]&&!cnt[i]&&geo[ty[i]]&&!nomerge[i])drop(i,'garbage');
  // afronden: alleen punten, nooit de georeferentie
  const cp=U('IFCCARTESIANPOINT'),pl=U('IFCCARTESIANPOINTLIST3D'),keepEx=new Uint8Array(n);let dec=-1;
  if(opt.round){dec=opt.dec;
    for(let i=0;i<n;i++)if(/CONTEXT$|SITE$/.test(names[ty[i]])){for(let k=rs[i];k<rs[i+1];k++){const r=rf[k];if(r===NONE)continue;keepEx[r]=1;if(/PLACEMENT/.test(names[ty[r]]))for(let q=rs[r];q<rs[r+1];q++){keepEx[rf[q]]=1;for(let z=rs[rf[q]];z<rs[rf[q]+1];z++)keepEx[rf[z]]=1}}}
    // hoekpunten die door afronden zouden samenvallen, houden hun volle precisie
    const loop=names.map(x=>x==='IFCPOLYLOOP'||x==='IFCPOLYLINE'),key=new Map();const pt=i=>{let s='';walk(m,i,dec,b=>s+=String.fromCharCode(b),()=>0);return s};
    const co=new Float64Array(n*3);for(let i=0;i<n;i++)if(ty[i]===cp){const v=TD.decode(buf.subarray(m.st[i]+1,m.en[i]-1)).split(',');for(let q=0;q<v.length&&q<3;q++)co[i*3+q]=+v[q]}
    const tol=Math.pow(10,-dec)*1.01;
    for(let i=0;i<n;i++)if(loop[ty[i]]){const a=rs[i],b=rs[i+1];for(let k=a;k<b;k++){const p=rf[k],q=rf[k+1<b?k+1:a];if(p===NONE||q===NONE||p===q)continue;if(Math.abs(co[p*3]-co[q*3])<tol&&Math.abs(co[p*3+1]-co[q*3+1])<tol&&Math.abs(co[p*3+2]-co[q*3+2])<tol){keepEx[p]=keepEx[q]=1}}}
    // vlakken die alleen door het afronden niet meer vlak genoeg zouden zijn, houden ook hun exacte punten
    if(typeof vlakAfwijking==='function'){let prec=0;for(let i=0;i<n;i++)if(names[ty[i]]==='IFCGEOMETRICREPRESENTATIONCONTEXT'){const v=parseFloat(args(m,i)[3]);if(v>prec)prec=v}if(!prec)prec=1e-5;
      const tF=U('IFCFACE'),f10=Math.pow(10,dec),rd=new Float64Array(n*3),zet=()=>{for(let i=0;i<n;i++)if(ty[i]===cp)for(let q=0;q<3;q++)rd[i*3+q]=keepEx[i]?co[i*3+q]:Math.round(co[i*3+q]*f10)/f10};
      const na=vlakAfwijking(m,rd,U('IFCFACEOUTERBOUND'),U('IFCPOLYLOOP')),voor=vlakAfwijking(m,co,U('IFCFACEOUTERBOUND'),U('IFCPOLYLOOP'));
      for(let ronde=0;ronde<8;ronde++){zet();let c=0;for(let i=0;i<n;i++)if(ty[i]===tF&&na(i)>prec*.999&&voor(i)<=prec){for(let k=rs[i];k<rs[i+1];k++){const l=rf[k]===NONE?NONE:rf[rs[rf[k]]];if(l!==NONE)for(let z=rs[l];z<rs[l+1];z++)if(rf[z]!==NONE&&!keepEx[rf[z]]){keepEx[rf[z]]=1;c++}}}if(!c)break}}}
  const decOf=i=>dec>=0&&(ty[i]===cp||ty[i]===pl)&&!keepEx[i]?dec:-1;
  // samenvoegen van exact gelijke gegevens
  const rep=new Uint32Array(n);for(let i=0;i<n;i++)rep[i]=i;
  const ord=order(m,sty);let bits=16;while((1<<bits)<n*1.7)bits++;
  const mask=(1<<bits)-1,tab=new Int32Array(1<<bits).fill(-1),KA=new Uint32Array(n),KB=new Uint32Array(n),stamp=new Uint32Array(n),orig=new Uint32Array(n);
  const ref=r=>{hb(35);hw(r===NONE?r:rep[r])};
  for(let q=0;q<n;q++){const i=ord[q],t=ty[i];if((q&262143)===0&&onp)onp(q/n);if(gone[i])continue;
    // leden van één verzameling mogen niet op hetzelfde item uitkomen
    const mk=q+1;for(let k=rs[i];k<rs[i+1];k++){let c=rf[k];if(c===NONE||gone[c])continue;let r=rep[c];if(stamp[r]===mk&&orig[r]!==c){if(r!==c){rep[c]=c;r=c}else{const o=orig[r];rep[o]=o;stamp[o]=mk;orig[o]=o}}stamp[r]=mk;orig[r]=c}
    if(!mer[t]||nomerge[i])continue;
    h1=t+77;h2=~t;walk(m,i,decOf(i),hb,ref);
    const s=sty[i];if(s>=0){hb(126);let first=true;walk(m,s,-1,hb,r=>{if(first){first=false;hb(64)}else ref(r)})}
    hfin();KA[i]=h1;KB[i]=h2;let x=h1&mask;
    for(;;){const e=tab[x];if(e<0){tab[x]=i;break}if(KA[e]===KA[i]&&KB[e]===KB[i]&&ty[e]===t){rep[i]=e;break}x=(x+1)&mask}}
  for(let i=0;i<n;i++)if(!gone[i]&&rep[i]!==i){log.merged++;const x=SC.by.get(names[ty[i]])?.name||names[ty[i]];log.mergedBy[x]=(log.mergedBy[x]||0)+1}
  // samengevoegde items laten hun onderliggende items los: alleen wat nog bereikbaar is schrijven
  // (dubbelen van dubbelen zijn zelf ook al samengevoegd)
  const uses=new Uint32Array(n);let live=0;
  for(let i=0;i<n;i++)if(!gone[i]&&rep[i]===i){live++;if(!trim.has(i))for(let k=rs[i];k<rs[i+1];k++)if(rf[k]!==NONE)uses[rep[rf[k]]]++}
  // unmerge kan een los kind overlaten; controleer wees-geometrie
  // meest gebruikte entiteiten krijgen de kortste nummers
  let mx=0;for(let i=0;i<n;i++)if(uses[i]>mx)mx=uses[i];const cap=Math.min(mx,4095),bk=new Uint32Array(cap+2);
  for(let i=0;i<n;i++)if(!gone[i]&&rep[i]===i)bk[cap-Math.min(uses[i],cap)+1]++;for(let i=1;i<bk.length;i++)bk[i]+=bk[i-1];
  const nid=new Uint32Array(n);for(let i=0;i<n;i++)if(!gone[i]&&rep[i]===i)nid[i]=++bk[cap-Math.min(uses[i],cap)];
  let out=new Uint8Array(Math.min(4e9,buf.length+1e5)),o=0;const nb=b=>{out[o++]=b},ns=s=>{for(let i=0;i<s.length;i++)out[o++]=s.charCodeAt(i)};
  const ni=v=>{let d=1,x=v;while(x>=10){x=(x/10)|0;d++}for(let q=o+d-1;q>=o;q--){out[q]=48+v%10;v=(v/10)|0}o+=d};
  const hd=m.header;for(let i=0;i<hd.length;i++)nb(buf[i]);nb(10);
  const nref=r=>{nb(35);ni(r===NONE?0:nid[rep[r]])},nameB=names.map(x=>TE.encode(x)),old=new Map();
  if(trim.size)for(const[i]of trim)for(let k=rs[i];k<rs[i+1];k++)if(rf[k]!==NONE)old.set(m.id[rf[k]],rf[k]);
  for(let i=0;i<n;i++){if((i&262143)===0&&onp)onp(1+i/n);if(gone[i]||rep[i]!==i)continue;
    if(o+(m.en[i]-m.st[i])*2+200>out.length)out=grow(out,out.length*1.25|0);
    nb(35);ni(nid[i]);nb(61);const q=nameB[ty[i]];for(let k=0;k<q.length;k++)nb(q[k]);nb(40);
    if(trim.has(i))ns(trim.get(i).replace(/'(?:[^']|'')*'|#(\d+)/g,(x,d)=>d?'#'+nid[rep[old.get(+d)]]:x));else walk(m,i,decOf(i),nb,nref);
    nb(41);nb(59);nb(10)}
  ns('ENDSEC;\nEND-ISO-10303-21;\n');
  return{out:out.subarray(0,o),log,gone,decOf,live,root,REL,trim}}

// ---------- totaal ----------
function run(buf,SCH,opt,say,B){
  const t0=Date.now(),P=(s,a,b)=>f=>say(s,a+(b-a)*Math.min(1,f));
  say('Bestand inlezen',0);const m=parse(buf,P('Bestand inlezen',0,.12));
  const key=SCH[m.schema]?m.schema:null,SC=key?prepSchema(SCH[key]):null;
  const before=validate(m,SC,P('Toetsen aan '+(m.schema||'schema'),.12,.3),B);
  const res={schema:m.schema,app:m.app,view:m.view,stamp:m.fileName[2]||'',size:buf.length,before,opt};
  const blok=!SC?'de schemaversie wordt niet ondersteund':m.nsynt||!m.ended?'het bestand is beschadigd':m.dupIds?'entiteitnummers komen dubbel voor':m.dang?'er zijn verwijzingen naar niet-bestaande entiteiten':'';
  if(blok||opt.onlyCheck){res.skipped=blok||'alleen toetsen gekozen';res.ms=Date.now()-t0;return{res}}
  const u=TD.decode(buf.subarray(0,Math.min(buf.length,3e6))).match(/IFCSIUNIT\(\s*\*\s*,\s*\.LENGTHUNIT\.\s*,\s*([^,]*),/);opt.dec=u&&u[1].includes('MILLI')?3:u&&u[1].includes('CENTI')?4:6;
  const r=optimize(m,SC,opt,f=>say(f<1?'Dubbele gegevens samenvoegen':'Nieuw bestand schrijven',.3+f*.13));
  let HA=fingerprints(m,r.decOf,P('Vingerafdruk van het origineel',.56,.72));
  const rt=i=>r.root[m.ty[i]],rl=i=>r.REL[m.ty[i]],hasTrim=r.trim.size>0||opt.types;
  const sel=(M,R,L,rel)=>i=>R(i)&&(rel===undefined||L(i)===rel);
  const aR=sorted(HA,m.n,i=>!r.gone[i]&&rt(i)&&!(hasTrim&&rl(i))),aO=uniq(sorted(HA,m.n,i=>!r.gone[i]&&!rt(i)&&!r.trim.has(i)));HA=null;
  const nA=m.n,relA=[];for(let i=0;i<m.n;i++)if(hasTrim&&rl(i)&&!r.gone[i])relA.push(TD.decode(m.buf.subarray(m.st[i]+1,m.st[i]+23)));
  const log=r.log,out=r.out,live=r.live;const goneN=log.garbage+log.typeEntities;
  say('Nieuw bestand opnieuw inlezen',.72);const m2=parse(out,P('Nieuw bestand opnieuw inlezen',.72,.78));
  const after=validate(m2,SC,P('Nieuw bestand toetsen',.78,.88),B);
  const HB=fingerprints(m2,null,P('Informatie vergelijken',.88,.98));
  const rB=m2.names.map(x=>SC.isA(x,'IFCROOT')),lB=m2.names.map(x=>SC.isA(x,'IFCRELATIONSHIP'));
  const bR=sorted(HB,m2.n,i=>rB[m2.ty[i]]&&!(hasTrim&&lB[m2.ty[i]])),bO=uniq(sorted(HB,m2.n,i=>!rB[m2.ty[i]]));
  let relDiff=0;if(hasTrim){const s=new Set();for(let i=0;i<m2.n;i++)if(lB[m2.ty[i]])s.add(TD.decode(out.subarray(m2.st[i]+1,m2.st[i]+23)));for(const g of relA)if(!s.has(g))relDiff++}
  const lostR=diff(aR,bR),newR=diff(bR,aR),lostO=diff(aO,bO);let newO=diff(bO,aO);if(hasTrim)newO=Math.max(0,newO-[...r.trim.keys()].filter(i=>!rt(i)).length);
  res.log=log;res.after=after;res.newSize=out.length;res.entB=nA;res.entA=m2.n;
  res.proof={rooted:aR.length/2+relA.length,data:aO.length/2,lost:lostR+lostO+relDiff,added:newR+newO,ok:lostR+lostO+relDiff+newR+newO===0};
  // nieuwe fouten door het verkleinen? Dan is dat geen geldig resultaat.
  const e=v=>v.issues.filter(x=>x.sev==='fout').reduce((a,x)=>a+x.count,0)+(v.regels||[]).filter(x=>x.sev==='fout').reduce((a,x)=>a+x.count,0);res.errB=e(before);res.errA=e(after);
  const tel=v=>new Map([...v.issues,...(v.regels||[])].filter(x=>x.sev==='fout').map(x=>[x.key||x.code,x.count])),tB=tel(before);res.erger=[...tel(after)].filter(([k,c])=>c>(tB.get(k)||0)).map(([k])=>k);
  // afronden kan een vlak of punt net over de tolerantie duwen: dan opnieuw, met alle getallen exact
  if(opt.round&&res.erger.length&&!opt.opnieuw){const x=run(buf,SCH,{...opt,round:false,opnieuw:true},say,B);x.res.opt={...opt,round:false,afrondenKonNiet:res.erger};x.res.ms+=res.ms||0;return x}
  res.ok=res.proof.ok&&!res.erger.length;res.ms=Date.now()-t0;say('Klaar',1);
  return{res,out:res.ok?out:null}}
if(typeof module!=='undefined')module.exports={run,parse,validate,prepSchema,args};
