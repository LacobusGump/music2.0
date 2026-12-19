// Pure JS forward pass for Magenta's drum_kit_rnn. The 32 attention keys are
// cached when each output enters the window. No tensors cross the audio thread.
const vec=n=>new Float32Array(n),sig=x=>1/(1+Math.exp(-x))
function join(...xs){
 const y=vec(xs.reduce((s,x)=>s+x.length,0))
 let at=0
 for(const x of xs){y.set(x,at);at+=x.length}
 return y
}
export class Kit {
 constructor(spec,parts){
  const flat=join(...parts),w=this.w={}
  let offset=0
  for(const {name,shape} of spec[0].weights){
   const n=shape.reduce((a,b)=>a*b)
   w[name.replace('rnn/attention_cell_wrapper/','')]=flat.subarray(offset,offset+n)
   offset+=n
  }
  if(offset!==flat.length||!flat.every(Number.isFinite))throw Error('Incomplete rhythm model')
  this.h=Array.from({length:3},()=>vec(256));this.c=this.h.map(()=>vec(256))
  this.history=Array.from({length:32},()=>[vec(256),vec(256)])
  this.att=vec(256);this.time=0
 }
 project(x,name,bias){
  const w=this.w[name],n=w.length/x.length,y=bias?this.w[bias].slice():vec(n)
  for(let i=0;i<x.length;i++){
   const v=x[i],k=i*n
   if(v!==0)for(let j=0;j<n;j++)y[j]+=v*w[k+j]
  }
  return y
 }
 feed(mask){
  const input=vec(518);input[mask]=1;this.time++
  for(let i=0;i<6;i++)input[512+i]=(this.time>>i)&1?1:-1
  let x=this.project(join(input,this.att),'kernel','bias'),state=[]
  for(let l=0;l<3;l++){
   const base='multi_rnn_cell/cell_'+l+'/basic_lstm_cell/',c=this.c[l],h=this.h[l]
   const z=this.project(join(x,h),base+'kernel',base+'bias')
   for(let i=0;i<256;i++){
    c[i]=c[i]*sig(z[512+i]+1)+sig(z[i])*Math.tanh(z[256+i])
    h[i]=sig(z[768+i])*Math.tanh(c[i])
   }
   state.push(c,h);x=h
  }
  const query=this.project(join(...state),'attention/kernel'),v=this.w['attention/attn_v']
  const score=this.history.map(([,key])=>{
   let s=0
   for(let i=0;i<256;i++)s+=v[i]*Math.tanh(key[i]+query[i])
   return s
  })
  const peak=Math.max(...score),p=score.map(s=>Math.exp(s-peak)),sum=p.reduce((a,b)=>a+b)
  this.att.fill(0)
  for(let k=0;k<32;k++)for(let i=0;i<256;i++)this.att[i]+=this.history[k][0][i]*p[k]/sum
  const out=this.project(join(x,this.att),'attention_output_projection/kernel','attention_output_projection/bias')
  this.history.shift();this.history.push([out,this.project(out,'attention/attn_w')])
  this.logits=this.project(out,'fully_connected/weights','fully_connected/biases')
 }
 next({energy:e,turn,accent,room},rnd=Math.random){
  const step=this.time%16
  let best=-Infinity,mask=0
  for(let i=0;i<512;i++){
   let s=this.logits[i]
   if(i===0)s+=1.5-2.75*e
   if(i&1)s+=(step===0?2:0)+accent*2.7
   if(i&2)s+=(step%8===4?.9:0)+room*1.3
   if(i&4)s+=e-.45
   if(i&8)s+=Math.max(0,turn)*2
   if(i&112)s+=Math.abs(turn)*3.6+(step>=13?e:0)
   if(i&384)s+=Math.max(0,-turn)*2.7
   s-=(.81+.21*e)*Math.log(-Math.log(Math.max(1e-9,rnd())))
   if(s>best){best=s;mask=i}
  }
  this.feed(mask)
  return mask
 }
}
