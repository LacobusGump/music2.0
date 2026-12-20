export class Journey {
 constructor(seed=Math.floor(Math.random()*4)){
  this.seed=this.theme=seed
  this.arc=0
  this.resetRoute()
 }
 resetRoute(){
  this.lastRecall=null;this.path=[];this.total=0;this.recall=null;this.straight=false;this.reversing=false
  this.origin=this.point=this.angle=null
  this.home=this.away=this.back=false
  this.distance=this.direction=this.bend=0
  this.last=-Infinity
 }
 fix({latitude,longitude,accuracy},t){
  if(![latitude,longitude,accuracy].every(Number.isFinite)||accuracy>30)return 'Waiting for a clearer signal'
  if(!this.origin){
   this.origin={latitude,longitude,accuracy}
   this.point={x:0,y:0,t,accuracy}
   this.path.push({...this.point,theme:this.seed,along:0})
   return 'Start marked · walk to explore'
  }
  const x=111320*((longitude-this.origin.longitude+540)%360-180)*Math.cos(this.origin.latitude*Math.PI/180)
  const y=111320*(latitude-this.origin.latitude)
  const p=this.point,dx=x-p.x,dy=y-p.y,step=Math.hypot(dx,dy)
  if(step>=Math.max(14,1.25*(accuracy+p.accuracy))&&t>p.t&&step<=Math.max(32,8*(t-p.t)+accuracy+p.accuracy)){
   const a=Math.atan2(dx,dy),r=Math.hypot(x,y)
   if(this.angle!==null){
    const diff=Math.atan2(Math.sin(a-this.angle),Math.cos(a-this.angle))
    this.reversing=Math.abs(diff)>2.55
    if(Math.abs(diff)>.95)this.bend=Math.sign(diff)
   }
   this.angle=a
   this.direction=(Math.round(a*2/Math.PI)+4)%4
   this.back=r<this.distance-10
   this.distance=r
   this.point={x,y,accuracy,t}
   this.total+=step
   const previous=this.path.find(q=>q.along>0&&this.total-q.along>95&&Math.hypot(q.x-x,q.y-y)<Math.max(17,Math.min(27,accuracy+q.accuracy)))
   if(previous&&r>35&&this.total-(this.lastRecall??-200)>90){
    this.recall=previous.theme;this.lastRecall=this.total
   }
   this.path.push({...this.point,along:this.total,theme:(this.seed+this.direction)%4})
   if(this.path.length>1000)this.path.splice(1,1)
   const base=this.path[Math.max(0,this.path.length-5)],run=this.total-base.along
   this.straight=run>60&&Math.hypot(x-base.x,y-base.y)/run>.96
   this.last=t
   if(r>Math.max(75,accuracy+this.origin.accuracy+40)){this.away=true;this.home=false}
   if(this.away&&r<Math.max(30,accuracy+this.origin.accuracy)){this.home=true;this.away=false}
  }
  return this.distance<1?'Start marked · walk to explore':
   ['North','East','South','West'][this.direction]+'bound · '+Math.round(this.distance/10)*10+' m from start'
 }
 phrase(energy,gesture,t){
  const travel=t-this.last<18,moving=energy>.17||travel,bend=this.bend||gesture,was=this.section
  this.bend=0
  if(this.home||!moving){
   this.section=this.home?'Homecoming':this.arc?'Landing':'Opening'
   if(this.home){this.last=-Infinity;this.back=false;this.straight=false}
   this.home=false;this.arc=0;this.theme=this.seed
  }else{
   this.arc++
   if(travel)this.theme=(this.seed+this.direction)%4
   else if(bend)this.theme=(this.theme+bend+4)%4
   if(travel&&this.recall!==null){this.theme=this.recall;this.section='Reprise'}
   else if(travel&&this.reversing)this.section='Turnaround'
   else if(travel&&this.back)this.section='Heading back'
   else if(bend)this.section=bend>0?'Right turn':'Left turn'
   else if(travel&&this.straight&&this.arc%2===0)this.section='Long stretch'
   else if(this.arc===1)this.section='Departure'
   else this.section=(energy>.61?['Lift','Open road','Lift','Release']:['Open road','Drift','Lift','Release'])[(this.arc-2)%4]
  }
  this.recall=null;this.reversing=false
  if(travel&&this.section!=='Homecoming')this.path.at(-1).theme=this.theme
  this.roots={
   'Long stretch':[38,41,43,45],Reprise:[38,34,36,38],Turnaround:[41,38,36,33],
   Opening:[38,38,38,38],Departure:[38,38,34,36],
   'Open road':[38,41,43,36],Drift:[34,34,41,38],Lift:[34,36,38,41],
   Release:[43,41,36,38],'Right turn':[38,41,34,36],'Left turn':[38,36,34,33],
   'Heading back':[43,36,33,38],Landing:[33,38,38,38],Homecoming:[38,38,38,38]
  }[this.section]
  let notes=[[62,65,69,64],[69,67,64,62],[65,69,72,69],[62,64,67,65]][this.theme]
  if(this.section==='Long stretch')notes=[notes[0],65,69,72]
  if(this.section==='Turnaround')notes.reverse()
  if(this.section==='Lift')notes=[notes[0],notes[2],72,76]
  if(this.section==='Heading back'||this.section==='Release')notes.reverse()
  if(this.section==='Landing')notes=[64,62]
  if(this.section==='Homecoming')notes.push(62)
  if(this.section==='Opening'&&was)notes=[]
  const rhythm=energy>.61&&moving&&this.arc?[0,6,14,22,32]:[0,10,20,30,44]
  this.line=notes.map((note,i)=>({note,at:rhythm[i]}))
  if(this.arc>1)this.line.push({note:notes[1],at:40},{note:this.section==='Lift'?72:62,at:54})
 }
}
