'use strict';
const get = id => document.getElementById(id);
const panel=get('gate'), form=get('access'), field=get('key'), msg=get('message');
const viewer=get('viewer'), pages=get('pages'), pdf=get('pdf'), submit=form.querySelector('button');
let session=0, urls=[], cached;
const enc=new TextEncoder();
async function readPacket(){
  const chunks=await Promise.all(Array.from({length:11},async (_,i)=>{
    const response=await fetch('/anna/ref-a/study-'+String(i).padStart(2,'0')+'.bin',{credentials:'omit',cache:'no-store'});
    if(!response.ok) throw Error('network');
    return new Uint8Array(await response.arrayBuffer());
  }));
  const bytes=new Uint8Array(3779762);
  let offset=0;
  for(const chunk of chunks){ bytes.set(chunk,offset); offset+=chunk.length; }
  const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  if(hex!=='32262a404ee2c73d0ee2f3bdc1d8e0f77ee203895a3036a0c48033c6cade31a9') throw Error('network');
  return bytes;
}
async function unlock(bytes,password){
  const raw=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:1200000,salt:bytes.subarray(0,16)},raw,{name:'AES-GCM',length:256},false,['decrypt']);
  const out=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(16,28),additionalData:enc.encode('Anna Q1-C1 | A')},k,bytes.subarray(28));
  const view=new DataView(out), blobs=[];
  let pos=0;
  for(let i=0;i<6;i++){
    const len=view.getUint32(pos);pos+=4;
    blobs.push(new Blob([new Uint8Array(out,pos,len)],{type:i===5?'application/pdf':'image/jpeg'}));pos+=len;
  }
  new Uint8Array(out).fill(0);
  return blobs;
}
function clearViewer(){
  session++;
  viewer.hidden=true;
  pages.replaceChildren();pdf.removeAttribute('href');
  urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
  field.value='';form.hidden=false;submit.disabled=false;msg.textContent='';
}
panel.addEventListener('toggle',()=>{if(!panel.open)clearViewer();else field.focus({preventScroll:true});});
get('lock').onclick=()=>{clearViewer();panel.open=false;panel.querySelector('summary').focus();};
window.addEventListener('pagehide',()=>{clearViewer();panel.open=false;});
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!panel.open||submit.disabled)return;
  const token=++session;
  const pass=field.value;field.value='';
  if(!window.crypto?.subtle){msg.textContent='Open this page over HTTPS in a current browser.';return;}
  submit.disabled=true;msg.textContent='Opening design sheets…';
  try{
    const bytes=cached||(cached=await readPacket());
    if(token!==session||!panel.open)return;
    const files=await unlock(bytes,pass);
    if(token!==session||!panel.open)return;
    urls=files.map(file=>URL.createObjectURL(file));
    pdf.href=urls[5];
    for(let i=0;i<5;i++){
      const link=document.createElement('a'), img=document.createElement('img');
      link.href=urls[i];link.target='_blank';link.rel='noopener noreferrer';
      img.src=urls[i]; img.alt='Anna design sheet '+(i+1)+' of 5, open full size';
      img.width=1800;img.height=1260;link.append(img);pages.append(link);
    }
    msg.textContent='';form.hidden=true;viewer.hidden=false;
    pdf.focus({preventScroll:true});
  }catch(error){
    if(token===session){
      msg.textContent=error.name==='OperationError'?'Incorrect password. Try again.':'Unable to load the design sheets. Please retry.';
      field.focus();
    }
  }finally{if(token===session)submit.disabled=false;}
});