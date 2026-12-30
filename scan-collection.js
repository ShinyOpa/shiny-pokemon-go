/* Pokédex GO screenshot import — all edits require explicit confirmation. */
(function(){
'use strict';
const byId=id=>document.getElementById(id);
const panel=byId('scanPanel'),open=byId('scanOpen'),fileInput=byId('scanFiles'),modeInput=byId('scanMode'),hundoInput=byId('scanHundo'),status=byId('scanStatus'),results=byId('scanResults'),apply=byId('scanApply'),start=byId('scanStart');
const grouped=new Set([201,327,666,669,676,774]);
let entries=[],busy=false,loader=null,sequence=0;
const clean=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]/g,'');
const nameOf=x=>String(x.name||'').replace(/\s*\((?:shiny|gewoon|normaal|niet-shiny)\)$/i,'');
function dexOf(x){return Number(x.dex||x.id)}
function isBase(x){return typeof x.id==='number'&&!x.kind&&!x.form}
function catalog(){return rows.filter(isBase).filter(x=>!/^Pokémon #/.test(x.name))}
function lookup(value){
 const raw=String(value||'').trim(),n=raw.match(/^#?(\d{1,4})$/);
 if(n){const row=rows.find(x=>isBase(x)&&x.id===Number(n[1]));return row?{dex:row.id,name:row.name,exact:true}:null}
 const str=clean(raw);if(str.length<3)return null;
 let best=null,second=Infinity;
 for(const x of catalog()){
  const key=clean(x.name);if(!key)continue;
  const prefix=str.slice(0,key.length),dist=lev(prefix,key);
  let score=str===key?0:str.startsWith(key)?0.04:dist/Math.max(key.length,prefix.length,1);
  if(score< (best?.score??Infinity)){second=best?.score??Infinity;best={dex:x.id,name:x.name,score,exact:score<=0.04}}
  else if(score<second)second=score;
 }
 if(!best||best.score>0.35||(!best.exact&&second-best.score<0.04))return null;
 return best;
}
function lev(a,b){let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(c[j-1]+1,p[j]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[b.length]}
function choices(dex,mode){
 const opts=[];
 for(const x of rows.filter(x=>dexOf(x)===dex&&x.kind!=='background')){
  if(['costume-25-varsity-jacket-pikachu','costume-25-orange-hanbok-pikachu','costume-25-orange-hanbok-pikachu-shiny','costume-25-professor-willow-s-assistant-pikachu','costume-25-professor-willow-s-assistant-pikachu-shiny'].includes(x.id))continue;
  if(grouped.has(dex)&&!x.kind&&!x.form)continue; // grouped variants use their own counters
  if(dex===676&&x.kind==='special'&&/^Furfrou .*Trim$/.test(x.name))continue;
  if(dex===669&&x.kind==='special'&&/^Flabébé .*Flower$/.test(x.name))continue;
  if(dex===201&&x.kind==='special'&&/^Unown /.test(x.name))continue;
  const virtual=!x.kind&&(isBase(x)||x.form);
  for(const shiny of virtual?[false,true]:[x.shinyForm!==false]){
   if(mode==='shiny'&&!shiny||mode==='normal'&&shiny)continue;
   const suffix=virtual&&shiny?'::shiny':'';
   const key=String(x.id)+suffix;
   const label=nameOf(x)+(shiny?' · Shiny':' · Gewoon')+(x.kind==='costume'?' · Kostuum':x.kind==='shadow'?' · Shadow':'');
   let art='';
   try{
    if(x.kind==='costume')art=costumeImage(x);
    else if(x.kind==='special'&&/^Gigantamax /.test(x.name))art=gigantamaxArt(x);
    else if(x.form)art='https://play.pokemonshowdown.com/sprites/home'+(shiny?'-shiny':'')+'/'+x.form.replace('mr-mime','mrmime').replace('darmanitan-galar-standard','darmanitan-galar')+'.png';
    else if(dex===225&&virtual&&shiny)art='holiday-delibird-art/225-base-shiny.png';
    else if(dex===741&&/^Oricorio /i.test(x.name))art='https://play.pokemonshowdown.com/sprites/home'+(shiny?'-shiny':'')+'/'+({'Oricorio Baile':'oricorio','Oricorio Pom-Pom':'oricorio-pompom',"Oricorio Pa'u":'oricorio-pau','Oricorio Sensu':'oricorio-sensu'}[nameOf(x)]||'oricorio')+'.png';
    else art='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'+(shiny?'shiny/':'')+dex+'.png';
   }catch(e){}
   opts.push({id:String(x.id),key,virtualShiny:virtual&&shiny,shiny,label,art,rank:!x.kind&&!x.form?0:x.form?1:x.kind==='costume'?2:3});
  }
 }
 return opts.sort((a,b)=>a.rank-b.rank||a.label.localeCompare(b.label,'nl'));
}
function updateCount(){const n=entries.filter(e=>e.selected&&e.option).length;byId('scanCount').textContent=n+' geselecteerd';apply.disabled=busy||!n;}
function create(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function addEntry(data){
 const match=lookup(data.raw);
 const e={id:++sequence,raw:data.raw||'',dex:match?.dex??null,exact:!!match?.exact,mode:data.mode||'both',hundo:data.hundo,thumb:data.thumb||'',sprite:data.sprite||'',selected:false,option:null};
 entries.push(e);buildEntry(e);return e;
}
function buildEntry(e){
 const card=create('article','scan-card'),top=create('div','scan-card-top'),img=create('img','scan-source');img.alt='Pokémon uit screenshot';if(e.thumb){img.src=e.thumb;top.append(img)}else{top.append(create('div','scan-source scan-source-empty','Handmatig'))}
 const details=create('div','scan-details'),raw=create('small','scan-muted',e.raw?'Gelezen: '+e.raw:'Naam niet herkend');
 const input=create('input','scan-input');input.placeholder='Naam of #nummer';input.value=e.dex?(rows.find(x=>isBase(x)&&x.id===e.dex)?.name||'#'+e.dex):'';input.setAttribute('list','scanNames');input.setAttribute('aria-label','Pokémonnaam of nummer');
 const find=create('button','','Zoek');find.type='button';const line=create('div','scan-input-row');line.append(input,find);details.append(raw,line);top.append(details);card.append(top);
 const form=create('div','scan-form'),mode=create('select');mode.setAttribute('aria-label','Gewoon of shiny');for(const [v,label] of [['both','Gewoon én shiny'],['normal','Gewoon'],['shiny','Shiny']]){const o=create('option','',label);o.value=v;mode.append(o)}mode.value=e.mode;
 const select=create('select','scan-select');select.setAttribute('aria-label','Kies exacte variant');
 const preview=create('div','scan-preview'),hint=create('small','scan-muted'),suggest=create('button','scan-suggest','Vergelijk kostuumafbeeldingen'),suggestions=create('div','scan-suggestions');suggest.type='button';
 const mark=create('label','scan-check'),check= create('input');check.type='checkbox';mark.append(check,document.createTextNode(' Selecteren'));
 const hund=create('label','scan-check'),hc=create('input');hc.type='checkbox';hc.checked=e.hundo;hund.append(hc,document.createTextNode(' 💯 100% IV'));
 const remove=create('button','scan-remove','Verwijderen');remove.type='button';
 const controls=create('div','scan-controls');controls.append(mark,hund,remove);form.append(mode,select,preview,hint,suggest,suggestions,controls);card.append(form);results.append(card);
 let opts=[],suggestVersion=0;
 function showPreview(){
  preview.replaceChildren();if(!e.option)return;
  if(e.option.art){const pic=create('img');pic.alt='Pokédex-afbeelding';pic.src=e.option.art;pic.onerror=()=>pic.hidden=true;preview.append(pic)}
  preview.append(create('span','',e.option.label));
 }
 function refresh(auto){
  suggestVersion++;suggestions.replaceChildren();opts=e.dex?choices(e.dex,e.mode):[];suggest.hidden=!e.sprite||opts.length<2;suggest.disabled=false;select.replaceChildren();const blank=create('option','','Kies de juiste variant…');blank.value='';select.append(blank);
  opts.forEach(o=>{const el=create('option','',o.label);el.value=o.key;select.append(el)});
  e.option=null;e.selected=false;
  if(opts.length===1&&auto&&e.exact&&e.mode!=='both'){e.option=opts[0];e.selected=true;select.value=e.option.key}
  check.checked=e.selected;check.disabled=!e.option;showPreview();
  hint.textContent=!e.dex?'Typ de naam of het Pokédexnummer.':!opts.length&&grouped.has(e.dex)?'Deze subvorm heeft eigen vinkjes: controleer hem handmatig in de Pokédex.':!opts.length?'Geen passende kaart in deze categorie.':opts.length>1?'Controleer de afbeelding en kies de exacte variant.':'Controleer of dit de juiste Pokémon is.';
  updateCount();
 }
 function findSpecies(){const m=lookup(input.value);e.dex=m?.dex??null;e.exact=!!m?.exact;if(m)input.value=m.name;refresh(true)}
 find.onclick=findSpecies;input.onchange=findSpecies;input.addEventListener('keydown',v=>{if(v.key==='Enter'){v.preventDefault();findSpecies()}});
 mode.onchange=()=>{e.mode=mode.value;refresh(true)};
 select.onchange=()=>{e.option=opts.find(o=>o.key===select.value)||null;e.selected=!!e.option;check.checked=e.selected;check.disabled=!e.option;showPreview();updateCount()};
 suggest.onclick=async()=>{
  const version=++suggestVersion,options=opts.slice();suggest.disabled=true;suggestions.replaceChildren(create('small','scan-muted','Afbeeldingen vergelijken…'));
  try{
   const target=await imageSignature(e.sprite);
   const usable=options.filter(o=>o.art&&o.kind!=='background').slice(0,100);
   const ranked=[];
   for(let i=0;i<usable.length;i+=8){
    const chunk=await Promise.all(usable.slice(i,i+8).map(async o=>{try{return {o,d:signatureDistance(target,await imageSignature(o.art))}}catch(e){return null}}));ranked.push(...chunk.filter(Boolean));
    if(version!==suggestVersion)return;
   }
   if(version!==suggestVersion)return;suggestions.replaceChildren();
   if(!ranked.length){suggestions.append(create('small','scan-muted','Geen vergelijkbare afbeeldingen beschikbaar. Kies handmatig.'));return}
   suggestions.append(create('small','scan-muted','Mogelijke overeenkomsten — controleer zelf:'));
   const list=create('div','scan-suggestion-grid');
   ranked.sort((a,b)=>a.d-b.d).slice(0,5).forEach(({o})=>{const b=create('button','scan-candidate');b.type='button';const im=create('img');im.src=o.art;im.alt='';b.append(im,create('span','',o.label));b.onclick=()=>{select.value=o.key;select.dispatchEvent(new Event('change'))};list.append(b)});suggestions.append(list);
  }catch(e){if(version===suggestVersion)suggestions.replaceChildren(create('small','scan-muted','Vergelijken lukt niet. Kies handmatig.'))}
  finally{if(version===suggestVersion)suggest.disabled=false}
 };
 check.onchange=()=>{e.selected=check.checked&&!!e.option;updateCount()};hc.onchange=()=>{e.hundo=hc.checked};
 remove.onclick=()=>{entries=entries.filter(v=>v!==e);card.remove();updateCount()};
 refresh(true);
}
function setStatus(t){status.textContent=t}
const signatures=new Map();
function imageSignature(src){
 if(signatures.has(src))return signatures.get(src);
 const promise=new Promise((ok,no)=>{
  const im=new Image();if(!src.startsWith('data:'))im.crossOrigin='anonymous';
  const timer=setTimeout(()=>no(new Error('Afbeelding niet bereikbaar')),9000);
  im.onerror=()=>{clearTimeout(timer);no(new Error('Afbeelding niet bereikbaar'))};
  im.onload=()=>{clearTimeout(timer);try{
   const c=canvas(80,80),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,80,80);
   const data=ctx.getImageData(0,0,80,80).data,h=new Float32Array(512);let n=0;
   for(let i=0;i<data.length;i+=4){const r=data[i],g=data[i+1],b=data[i+2];if(data[i+3]<170||(r>205&&g>220&&b>200&&Math.max(r,g,b)-Math.min(r,g,b)<65))continue;h[(r>>5)*64+(g>>5)*8+(b>>5)]++;n++}
   if(n<15)throw new Error('Afbeelding te leeg');for(let i=0;i<h.length;i++)h[i]=Math.sqrt(h[i]/n);ok(h);
  }catch(e){no(e)}};im.src=src;
 });signatures.set(src,promise);if(signatures.size>500)signatures.delete(signatures.keys().next().value);return promise;
}
function signatureDistance(a,b){let d=0;for(let i=0;i<a.length;i++)d+=(a[i]-b[i])**2;return d}
function workerScript(){
 if(window.Tesseract)return Promise.resolve();if(loader)return loader;
 loader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';s.async=true;s.onload=()=>window.Tesseract?resolve():reject(new Error('OCR-bibliotheek niet beschikbaar'));s.onerror=()=>reject(new Error('OCR-bibliotheek kon niet worden geladen'));document.head.append(s)}).catch(e=>{loader=null;throw e});return loader;
}
function canvas(w,h){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
async function loadPicture(file){
 let img;if(window.createImageBitmap){try{img=await createImageBitmap(file)}catch(e){}}
 if(!img){const url=URL.createObjectURL(file);try{img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=url})}finally{URL.revokeObjectURL(url)}}
 const scale=Math.min(1,1080/img.width),c=canvas(img.width*scale,img.height*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close?.();return c;
}
function findBars(c){
 const W=c.width,H=c.height,cw=W/3,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,found=[];
 for(let col=0;col<3;col++){
  const x0=Math.round((col+.25)*cw),x1=Math.round((col+.75)*cw);let run=[];
  function flush(){if(run.length>=2){const y=run[0];if(y-.95*cw>=H*.15)found.push({col,y})}run=[]}
  for(let y=Math.round(H*.16);y<Math.round(H*.975);y++){
   let n=0;for(let x=x0;x<x1;x++){let i=(y*W+x)*4,r=d[i],g=d[i+1],b=d[i+2];if(g>160&&g-r>50&&g-b>22)n++}
   if(n>=cw*.18){if(run.length&&y-run[run.length-1]>3)flush();run.push(y)}else if(run.length&&y-run[run.length-1]>3)flush();
  }flush();
 }
 return found.sort((a,b)=>Math.abs(a.y-b.y)<cw*.08?a.col-b.col:a.y-b.y).slice(0,30);
}
function crop(c,x,y,w,h,scale=1){x=Math.max(0,Math.round(x));y=Math.max(0,Math.round(y));w=Math.min(Math.round(w),c.width-x);h=Math.min(Math.round(h),c.height-y);const out=canvas(w*scale,h*scale);out.getContext('2d').drawImage(c,x,y,w,h,0,0,out.width,out.height);return out}
function readTsv(tsv,slot,n){const parts=Array.from({length:n},()=>[]);for(const line of String(tsv||'').split('\n').slice(1)){const f=line.split('\t');if(f.length<12||Number(f[0])!==5||!f[11]?.trim())continue;const y=Number(f[7])+Number(f[9])/2,i=Math.floor(y/slot);if(i>=0&&i<n)parts[i].push({x:Number(f[6]),text:f.slice(11).join(' ')});}return parts.map(a=>a.sort((x,y)=>x.x-y.x).map(x=>x.text).join(' '))}
async function scanImage(c,worker,mode,hundo){
 const cw=c.width/3,bars=findBars(c),slot=160;
 if(!bars.length)return 0;
 const strips=canvas(720,slot*bars.length),ctx=strips.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,strips.width,strips.height);
 for(let i=0;i<bars.length;i++){
  const {col,y}=bars[i];const t=crop(c,col*cw,y-.23*cw,cw,.23*cw-2,1);const ratio=Math.min(700/t.width,140/t.height);ctx.drawImage(t,8,i*slot+5,t.width*ratio,t.height*ratio);
 }
 const r=await worker.recognize(strips,{}, {text:true,tsv:true});const texts=readTsv(r.data.tsv,slot,bars.length);
 for(let i=0;i<bars.length;i++){const {col,y}=bars[i];const thumb=crop(c,col*cw,y-.95*cw,cw,.97*cw,Math.min(1,280/cw)).toDataURL('image/jpeg',.84);const sprite=crop(c,(col+.14)*cw,y-.65*cw,.72*cw,.42*cw,1).toDataURL('image/png');addEntry({raw:texts[i],thumb,sprite,mode,hundo});}
 return bars.length;
}
async function scan(){
 const files=Array.from(fileInput.files||[]);if(!files.length){setStatus('Kies minstens één screenshot.');return}if(busy)return;
 busy=true;start.disabled=true;updateCount();let worker;
 try{
  setStatus('Scanner laden… De eerste keer kan dit even duren.');
  await workerScript();worker=await Tesseract.createWorker('eng',1,{logger:m=>{if(m.status==='recognizing text')setStatus('Namen herkennen… '+Math.round((m.progress||0)*100)+'%')}});
  await worker.setParameters({tessedit_pageseg_mode:'6'});
  let n=0,miss=0;const m=modeInput.value,h=hundoInput.checked;
  for(let i=0;i<files.length;i++){setStatus('Screenshot '+(i+1)+' van '+files.length+' bekijken…');try{const c=await loadPicture(files[i]);const k=await scanImage(c,worker,m,h);n+=k;if(!k)miss++}catch(e){miss++}}
  setStatus(n+' Pokémon-vakjes gevonden. Controleer de namen en exacte varianten.'+(miss?' '+miss+' screenshot(s) konden niet worden gelezen; probeer een andere uitsnede of voeg handmatig toe.':''));
 }catch(e){setStatus('Scannen niet gelukt: '+(e.message||'onbekende fout')+'. Je kunt handmatig een Pokémon toevoegen.')}
 finally{if(worker)try{await worker.terminate()}catch(e){}busy=false;start.disabled=false;fileInput.value='';updateCount()}
}
function applySelected(){
 const chosen=entries.filter(e=>e.selected&&e.option);if(!chosen.length||busy)return;
 if(!confirm(chosen.length+' geselecteerde resultaten aanvinken? Bestaande vinkjes blijven behouden.'))return;
 const accepted=new Set();let h=0;
 for(const e of chosen){
  const o=e.option,x=rows.find(x=>String(x.id)===o.id);if(!x)continue;
  if(o.virtualShiny)x.shinyQty=Math.max(1,Number(x.shinyQty)||0);else x.qty=Math.max(1,Number(x.qty)||0);
  accepted.add(o.key);if(e.hundo){if(!testHundos.has(o.key))h++;testHundos.add(o.key)}
 }
 localStorage.setItem('pokedex_test_hundos_v1',JSON.stringify([...testHundos]));save();
 setStatus(accepted.size+' verschillende kaartjes aangevinkt · '+h+' nieuwe 💯-markeringen.');entries=entries.filter(e=>!chosen.includes(e));results.replaceChildren();entries.forEach(buildEntry);updateCount();
}
open.onclick=()=>{panel.hidden=!panel.hidden;open.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){const names=byId('scanNames');names.replaceChildren();catalog().forEach(x=>{const o=create('option');o.value=x.name;names.append(o)});panel.scrollIntoView({behavior:'smooth',block:'start'});}};
byId('scanClose').onclick=()=>{panel.hidden=true;open.setAttribute('aria-expanded','false');open.focus()};
start.onclick=scan;apply.onclick=applySelected;
byId('scanManual').onclick=()=>{addEntry({raw:'',mode:modeInput.value,hundo:hundoInput.checked});setStatus('Voer de Pokémonnaam in en kies de exacte variant.')};
byId('scanClear').onclick=()=>{if(busy)return;if(entries.length&&!confirm('Onbevestigde scanresultaten wissen?'))return;entries=[];results.replaceChildren();setStatus('Kies een screenshot om te beginnen.');updateCount()};
updateCount();
})();
