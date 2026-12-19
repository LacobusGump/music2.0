// MRT2 inference using the CC BY 4.0 ONNX conversion by blanchon.
// Reference for tensor layouts and sampling: huggingface.co/spaces/blanchon/magenta-realtime-2-demo
import * as ort from './lib/ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./lib/',import.meta.url).href
const int=(a,shape=[1])=>new ort.Tensor('int64',BigInt64Array.from(a,BigInt),shape)
const zero=dims=>new ort.Tensor('float32',new Float32Array(dims.reduce((a,b)=>a*b)),dims)
function sample(scores,offset,temp){
 const top=[]
 for(let j=offset;j<offset+1024;j++){
  if(top.length===40&&scores[top[39]]>=scores[j])continue
  let n=top.length
  while(n&&scores[top[n-1]]<scores[j])n--
  top.splice(n,0,j)
  if(top.length>40)top.pop()
 }
 let choice=top[0],best=-Infinity
 for(let k of top){
  const s=scores[k]/temp-Math.log(-Math.log(Math.max(1e-10,Math.random())))
  if(s>best){best=s;choice=k}
 }
 return choice
}
function update(cache,out){
 for(let name of Object.keys(cache))cache[name]=out[name.replace('past','present')]
}
import {direction} from './direction.mjs'
export async function compose(load,tokens,seconds,send,live=null){
 const graph=async name=>{const data=await load(name);if(name==='embed'&&data[0]===8&&data[1]===13)data[1]=10;return ort.InferenceSession.create(data,{executionProviders:['wasm'],graphOptimizationLevel:'disabled',enableCpuMemArena:false})}
 const encoder=await graph('encoder')
 const encode=async (style,notes,drums,cfg)=>{
  const cond=int([...style,...notes,drums,...cfg].map(x=>x+7),[1,1,144])
  return (await encoder.run({cond})).enc_out
 }
 let enc_out
 if(!live){
  enc_out=await encode(tokens,Array(128).fill(-1),-1,[17,17,5])
  await encoder.release()
 }
 let mix=[],key='',decoder
 const temporal=await graph('temporal_step'),depth=await graph('depth_step'),embed=await graph('embed')
 const cache={},reset={}
 for(const key of temporal.inputNames.filter(x=>x.startsWith('past')))cache[key]=zero([1,41,8,128])
 for(const key of depth.inputNames.filter(x=>x.startsWith('past')))reset[key]=zero([1,12,6,128])
 let prev_codes=int(Array(12).fill(0),[1,12])
 const codes=[],frames=seconds*25+1
 for(let i=0;live||i<frames;i++){
  if(live){
   const c=direction(live.read(),i)
   const id=c.notes.join(',')
   if(id!==key){
    mix=[]
    for(const style of tokens)mix.push((await encode(style,c.notes,0,[14,22,6])).data)
    key=id
   }
   const blended=new Float32Array(256)
   for(let j=0;j<256;j++)for(let l=0;l<3;l++)blended[j]+=mix[l][j]*c.weights[l]
   enc_out=new ort.Tensor('float32',blended,[1,1,256])
   if(i%3===0)await new Promise(resolve=>setTimeout(resolve,0))
   send(i%50,50)
  }else send(i,frames)
  let t=await temporal.run({...cache,enc_out,prev_codes,cache_pos:int([live?i%250:i])})
  update(cache,t)
  let depth_in=t.temporal_out,dc={...reset},row=[]
  for(let l=0;l<12;l++){
   const d=await depth.run({...dc,depth_in,level:int([l])})
   update(dc,d)
   const offset=6+l*1024,token=sample(d.logits.data,offset,live?direction(live.read(),i).temp:.95)
   row.push(token);codes.push(token-offset)
   if(l!==11)depth_in=(await embed.run({token:int([token])})).embedding
  }
  prev_codes=int(row,[1,12])
  if(live&&(i+1)%50===0){
   decoder??=await graph('decoder')
   const n=codes.length/12
   const {wav}=await decoder.run({codes:new ort.Tensor('int32',Int32Array.from(codes),[1,n,12])})
   // Keep context in the decoder and the two most recent frames as lookahead.
   live.emit(wav.data.slice((n===50?0:16)*3840,(n-3)*3840))
   codes.splice(0,(n-19)*12)
   if((i+1)%250===0){
    for(const k of Object.keys(cache))cache[k]=zero([1,41,8,128])
    prev_codes=int(Array(12).fill(0),[1,12])
   }
  }
 }
 await temporal.release();await depth.release();await embed.release()
 send(frames,frames)
 decoder=await graph('decoder')
 const {wav}=await decoder.run({codes:new ort.Tensor('int32',Int32Array.from(codes),[1,frames,12])})
 return wav.data
}
