// Sample by elapsed time so the window doesn't shrink on high-rate phones.
export class Gait {
 constructor(){this.samples=[];this.soft=0;this.last=-10;this.next=0;this.active=false;this.pace=.35}
 push(t,f){
  if(t-this.last>.25){this.samples=[];this.active=false;this.next=t;this.soft=0}
  this.last=t
  if(t<this.next-.0001)return
  this.next+=.04
  if(this.next<t)this.next=t+.04
  const x=this.samples
  x.push(Math.min(20,f))
  if(x.length<75)return
  const mean=x.reduce((a,b)=>a+b)/75
  let best=0
  for(let k=8;k<=33;k++){
   let ab=0,aa=0,bb=0
   for(let i=k;i<75;i++){
    let a=x[i]-mean,b=x[i-k]-mean
    ab+=a*b;aa+=a*a;bb+=b*b
   }
   let score=2*ab/(aa+bb+.001)
   if(score>best){best=score}
  }
  const floor=Math.min(...[0,25,50].map(i=>x.slice(i,i+25).reduce((a,b)=>a+b)/25))
  const light=mean>.68&&mean<5.5&&floor>.42&&best>.16&&x.reduce((s,v)=>s+(v-mean)**2,0)>75*Math.max(.31,.24*mean)**2
  this.soft=Math.min(20,Math.max(0,this.soft+(light?1:-1)))
  this.active=(floor>1.9&&best>.34)||(floor>.55&&best>.68)||this.soft>=16
  if(this.active)this.pace=Math.min(1,Math.max(.1,(mean+.4)/12))
  x.splice(0,5)
 }
}

// Filter gravity before projecting angular velocity. A leg swing reverses
// every half stride, while a deliberate turn accumulates signed rotation.
export class Rotation {
 constructor(){this.last=-10;this.yaw=0}
 push(t,g,r,walking){
  let dt=t-this.last;this.last=t
  if(dt>.25){this.axis=null;this.yaw=0;dt=.02}
  if(g){
   if(!this.axis)this.axis={...g}
   for(const k of ['x','y','z'])this.axis[k]+=(g[k]-this.axis[k])*(1-Math.exp(-dt/.32))
  }
  const a=this.axis,len=a?Math.hypot(a.x,a.y,a.z):0
  const speed=len>5?((r?.beta||0)*a.x+(r?.gamma||0)*a.y+(r?.alpha||0)*a.z)/len:r?.alpha||0
  this.yaw+=(Math.max(-240,Math.min(240,speed))-this.yaw)*(1-Math.exp(-dt/(walking?.42:.14)))
  return this.yaw
 }
}
