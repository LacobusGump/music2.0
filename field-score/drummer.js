import {Kit} from './kit.mjs'
let kit
onmessage=async({data})=>{
 try{
  if(data.start){
   const read=async name=>{const r=await fetch('./drums/'+name);if(!r.ok)throw Error(name);return r}
   const spec=await (await read('weights_manifest.json')).json()
   const parts=await Promise.all(spec[0].paths.map(async path=>new Float32Array(await (await read(path)).arrayBuffer())))
   kit=new Kit(spec,parts)
   for(const p of [5,0,4,0,6,0,4,1,5,0,4,0,6,0,4,0])kit.feed(p)
   postMessage({ready:true})
  }else postMessage({mask:kit.next(data)})
 }catch(e){postMessage({error:String(e)})}
}
