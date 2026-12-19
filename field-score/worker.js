// All inference runs in a disposable worker. Only public model files are fetched.
const tell=(message,pct)=>postMessage({message,pct})
const root=new URL('./lib/',self.location.href).href
let current
async function magenta({tokens,seconds,live}){
 const {compose}=await import('./magenta.mjs')
 const sizes={encoder:40373805,temporal_step:781250034,depth_step:97681325,embed:50356466,decoder:159452183}
 const load=async name=>{
  const path=(name==='decoder'?'spectrostream/':'mrt2_small/onnx/')+name+'.onnx'
  const url='https://huggingface.co/blanchon/magenta-realtime-2-onnx/resolve/80e3da092d6a7f3a3ac59c949a0c4f0ff813bde7/'+path
  const label=name.replace('_',' ')
  tell('Loading '+label+'…',0)
  const response=await fetch(url,{credentials:'omit'})
  if(!response.ok)throw Error('Model host returned '+response.status)
  const reader=response.body.getReader(),data=new Uint8Array(sizes[name])
  let bytes=0,last=0
  while(true){
   const {value,done}=await reader.read()
   if(done)break
   data.set(value,bytes);bytes+=value.length
   if(performance.now()-last>350){
    last=performance.now()
    tell(label+' · '+Math.round(bytes/1e6)+' / '+Math.round(data.length/1e6)+' MB',bytes/data.length)
   }
  }
  if(bytes!==data.length)throw Error('Incomplete model download')
  tell('Preparing '+label+'…',1)
  return data
 }
 if(live)return compose(load,tokens,0,(i,n)=>tell('Scoring motion · '+Math.round(i/n*100)+'%',i/n),{
  read:()=>current,
  emit:pcm=>postMessage({pcm},[pcm.buffer])
 })
 const result=await compose(load,tokens,seconds,(i,n)=>tell(i===n?'Decoding stereo…':'Composing · '+i+' / '+n+' frames',i/n))
 return [result,48000,2]
}
async function musicgen({prompt,seconds}){
 const {env,AutoTokenizer,MusicgenForConditionalGeneration}=await import('./lib/transformers.min.js')
 env.allowLocalModels=false
 env.backends.onnx.wasm.numThreads=1
 env.backends.onnx.wasm.wasmPaths=root
 env.backends.onnx.wasm.wasmBinary=await (await import('./runtime.mjs')).binary('ort-wasm-simd-threaded.jsep.wasm',6,21596019)
 const id='Xenova/musicgen-small'
 const opts={revision:'6a8096dabfff72909ef5eae41461408e29ae20fd',progress_callback:e=>{
 if(e.status==='progress')tell('Loading '+e.file.split('/').pop().replace(/(_quantized)?\.onnx/,'')+' · '+Math.round(e.loaded/1e6)+' MB',e.progress/100)
 }}
 const tokenizer=await AutoTokenizer.from_pretrained(id,opts)
 const model=await MusicgenForConditionalGeneration.from_pretrained(id,{...opts,dtype:{text_encoder:'q8',decoder_model_merged:'q8',encodec_decode:'fp32'}})
 tell('Generating audio · keep this tab open',null)
 const a=await model.generate({...tokenizer(prompt),max_new_tokens:seconds*50+4,do_sample:true,guidance_scale:3})
 return [a.data,32000,1]
}
onmessage=async({data})=>{
 if(data.motion){current=data.motion;return}
 if(data.live)current=data.state
 try{
  tell('Starting the model…',null)
  const [samples,rate,channels]=await (data.model==='rt'?magenta(data):musicgen(data))
  let peak=0
  for(const x of samples)peak=Math.max(peak,Math.abs(x))
  if(!Number.isFinite(peak)||peak<.00001)throw Error('No usable audio. Try another take.')
  const n=Math.min(data.seconds*rate*channels,samples.length)
  const b=new ArrayBuffer(44+n*2),v=new DataView(b)
  const word=(k,s)=>[...s].forEach((x,j)=>v.setUint8(k+j,x.charCodeAt(0)))
  const i=(k,x)=>v.setUint32(k,x,true),h=(k,x)=>v.setUint16(k,x,true)
  word(0,'RIFF');i(4,n*2+36);word(8,'WAVEfmt ');i(16,16);h(20,1);h(22,channels);i(24,rate);i(28,rate*channels*2);h(32,channels*2);h(34,16);word(36,'data');i(40,n*2)
  for(let j=0;j<n;j++)v.setInt16(44+2*j,Math.round(samples[j]*29500/peak*Math.min(1,j/(rate*channels*.01),(n-j)/(rate*channels*.04))),true)
  postMessage({audio:b},[b])
 }catch(e){postMessage({error:String(e?.message||e).slice(0,150)})}
}
