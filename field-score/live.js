import {Gait,Rotation} from './gait.mjs?v=4'
let gait=new Gait(),rotation=new Rotation()
import {Journey} from './journey.mjs?v=6'
import {clearRoute,renderRoute} from './route.mjs?v=6'
let demo=false,step=0
const circuit=[[0,0],[0,36],[0,72],[0,108],[0,144],[36,144],[72,144],[72,108],[72,72],[72,36],[36,36],[0,0]]
let reader=null,fix=null,retry=0,updated=0,requested=0
let terrain=[0,0,0,0],blend=[0,0,0,0]
const landNames=['Water','Woodland','Park','Main road']
function showLand(values){
 terrain=values
 updated=now()
 const labels=landNames.filter((_,i)=>values[i]>.15)
 $('habitat').textContent=(demo?'Sample · ':'')+(labels.join(' + ')||'Open space')
}
function clearLand(){
 reader?.terminate();reader=null;clearTimeout(retry);retry=0;requested=updated=0
 terrain=[0,0,0,0];$('habitat').textContent='Movement only'
}
function queryLand(){
 if(!fix||!reader)return
 requested=now()
 reader.postMessage(fix)
}
function unavailableLand(){
 $('habitat').textContent='Map unavailable · music continues'
 clearTimeout(retry);retry=setTimeout(()=>{retry=0;queryLand()},30000)
}
document.getElementById('sense').onchange=e=>{
 clearLand()
 if(!e.target.checked)return
 try{
  reader=new Worker('land.js?v=7')
  reader.onmessage=({data})=>{
   if(data){clearTimeout(retry);retry=0;showLand(data)}
   else unavailableLand()
  }
  reader.onerror=()=>{$('habitat').textContent='Map unavailable · music continues';reader?.terminate();reader=null}
  $('habitat').textContent='Reading nearby map…'
  queryLand()
 }catch{$('habitat').textContent='Map unavailable · music continues'}
}
function advance(){
 const [x,y]=circuit[step]
 const label=journey.fix({latitude:y/111320,longitude:x/111320,accuracy:4},step*15)
 if(step)journey.last=now()
 $('position').textContent=step===circuit.length-1?'Sample complete · back at the start':label
 $('senseOption').hidden=true
 showLand([[0,0,0,.9],[0,0,.3,1],[0,.1,.85,.35],[0,.6,1,0],[.1,1,.4,0],[.6,.85,.1,0],[1,.4,0,0],[1,0,.25,0],[.6,0,1,0],[0,.25,.9,.2],[0,0,.2,.8],[0,0,0,.9]][step])
 renderRoute(journey,true);step++
}
document.getElementById('sample').onclick=()=>{
 if(demo){forget();return}
 if(!ctx)start(false)
 if(!ctx)return
 forget();demo=true;step=0;press('sample',true);$('sample').textContent='End sample';advance()
}
let journey=new Journey(),watch=null,watchId=0,gesture=0
function forget(){
 phraseMemory=phraseMemory.slice(0,1);answer=[]
 demo=false;$('sample').disabled=false;clearRoute();press('sample',false);$('sample').textContent='Sample walk'
 clearLand();fix=null;$('sense').checked=false;$('senseOption').hidden=false
 watchId++
 if(watch!==null)navigator.geolocation.clearWatch(watch)
 watch=null;journey.resetRoute();press('location',false)
 $('location').textContent='Use location'
 $('position').textContent='Map a walk locally or try a sample loop.'
}
document.getElementById('location').onclick=()=>{
 if(watch!==null){forget();return}
 if(demo)forget()
 if(!navigator.geolocation){$('position').textContent='Location unavailable · motion still works.';return}
 if(!ctx)start(false)
 if(!ctx)return
 $('sample').disabled=true
 const token=++watchId
 $('position').textContent='Finding the start…'
 press('location',true);$('location').textContent='Location on'
 try{
  watch=navigator.geolocation.watchPosition(p=>{
   if(token===watchId){$('position').textContent=journey.fix(p.coords,now());renderRoute(journey)
    if(p.coords.accuracy<=30){
     fix={latitude:p.coords.latitude,longitude:p.coords.longitude}
     if(reader&&now()-requested>2&&!retry)queryLand()
    }
   }
  },e=>{
   if(token!==watchId)return
   if(e.code===1){forget();$('position').textContent='Location denied · motion still works.'}
   else $('position').textContent='Waiting for a location signal…'
  },{enableHighAccuracy:true,maximumAge:3000,timeout:20000})
 }catch{forget();$('position').textContent='Location unavailable · motion still works.'}
}
function motifNote(t,note,d,volume=1){
 const hz=440*2**((note-69)/12)
 for(const [ratio,level,tail] of [[1,.047,12],[2.002,.012,6],[3.01,.005,3]]){
  const osc=ctx.createOscillator(),amp=ctx.createGain()
  osc.frequency.value=hz*ratio
  amp.gain.setValueAtTime(0,t)
  amp.gain.linearRampToValueAtTime(level*volume,t+.045)
  amp.gain.exponentialRampToValueAtTime(.00001,t+d*tail)
  osc.connect(amp).connect(stereo)
  osc.start(t);osc.stop(t+d*tail+.01)
 }
}
const $=id=>document.getElementById(id),clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b)),now=()=>performance.now()/1000
let ctx,bus,drums,kitLevel,filter,echo,stereo,send,kit,neural,bank=[],pads=[],fresh=null,loop,started,next,index,bpm=77,session=0
let tilt=0,turn=0,energy=0,room=0,accent=0,pace=.35,orientation=0,force=0,lastStep=-10,lastMotion=-10,gravity=9.8,armed=true,wantMotion=false
let pressed=false,release=-10,dx=0,dy=0,lastX=0,lastT=0,mic,analyser,streamToken=0,motionToken=0,deepToken=0,beatGlow=0,phase=0
let seed=[5,0,4,0,6,0,4,1,5,0,4,0,6,0,4,0],ready=false,queue=[],pending=false,steps=[],part=0,register=0,turnCount=-10,reply=0
const samples=new Float32Array(1024),beats=seed.map(()=>$('beats').appendChild(document.createElement('b')))
const msg=s=>$('msg').textContent=s
const press=(id,b)=>$(id).setAttribute('aria-pressed',String(b))
const control=()=>({energy:clamp(energy+.15*blend[3]-.08*blend[1]),tilt,turn,room:clamp(room+.12*blend[0]),accent})
let yawInput=0,swell=0,turnReady=true
const ease=(a,b,dt,tau)=>a+(b-a)*(-Math.expm1(-dt/tau))
const dead=(x,min,span)=>Math.sign(x)*clamp((Math.abs(x)-min)/span)
function motion(e){
 const a=e.acceleration,g=e.accelerationIncludingGravity,r=e.rotationRate,t=now()
 const valid=v=>v&&[v.x,v.y,v.z].every(Number.isFinite)
 const mag=v=>Math.hypot(v.x,v.y,v.z)
 if(!valid(a)&&!valid(g)&&!Number.isFinite(r?.alpha))return
 lastMotion=t
 if(valid(g))orientation=dead(g.x,1.1,8)
 let f=0
 if(valid(a))f=mag(a)
 else if(valid(g)){gravity+=.035*(mag(g)-gravity);f=Math.abs(mag(g)-gravity)}
 gait.push(t,f)
 pace=gait.pace
 force=Math.max(force,clamp((f-.85)/10))
 if(f<1.4)armed=true
 if(armed&&gait.active&&f>3&&t-lastStep>.32){
  lastStep=t;armed=false;accent=.22*clamp(f/7)
 }
 const yaw=rotation.push(t,valid(g)?g:null,r,gait.active)
 yawInput=dead(yaw,16,135)
}
function disableMotion(){
 motionToken++;wantMotion=false;removeEventListener('devicemotion',motion);lastMotion=lastStep=-10;orientation=force=yawInput=0;gait=new Gait();rotation=new Rotation();press('motion',false)
}
async function enableMotion(){
 const id=++motionToken
 if(!window.DeviceMotionEvent){msg('Drag the landscape or use the arrow keys to move.');return}
 try{
  if(DeviceMotionEvent.requestPermission&&await DeviceMotionEvent.requestPermission()!=='granted')throw Error()
  if(id!==motionToken||!ctx)return
  wantMotion=true;press('motion',true);addEventListener('devicemotion',motion)
  msg('Walk, tilt or turn. The beat responds as you move.')
  setTimeout(()=>{if(id===motionToken&&now()-lastMotion>3){disableMotion();msg('No motion readings. Drag on the landscape or use the arrow keys.')}},3500)
 }catch{if(id===motionToken)msg('Motion unavailable. Drag the landscape to play.')}
}
function mute(){
 streamToken++;mic?.getTracks().forEach(t=>t.stop());mic=null;analyser=null;room=0;press('mic',false)
}
async function listen(){
 const id=++streamToken
 try{
  const s=await navigator.mediaDevices.getUserMedia({audio:{autoGainControl:false,echoCancellation:true}})
  if(id!==streamToken||!ctx){s.getTracks().forEach(t=>t.stop());return}
  mic=s;analyser=ctx.createAnalyser();analyser.fftSize=1024
  ctx.createMediaStreamSource(s).connect(analyser);press('mic',true)
  s.getTracks()[0].onended=()=>{if(id===streamToken)mute()}
  msg('Room sound is on. Try clapping on the offbeat. Headphones work best.')
 }catch{if(id===streamToken){mute();msg('Microphone unavailable. Motion and touch still work.')}}
}
function update(dt,t){
 if(!demo&&updated&&t-updated>55){updated=0;terrain=[0,0,0,0];$('habitat').textContent='Waiting for a fresh map fix'}
 for(let i=0;i<4;i++)blend[i]=ease(blend[i],terrain[i],dt,2.6)
 const [water,wood,park,road]=blend
 const manual=pressed||t-release<.8,live=wantMotion&&t-lastMotion<1
 if(analyser){
  analyser.getFloatTimeDomainData(samples)
  let level=clamp(7*Math.sqrt(samples.reduce((n,x)=>n+x*x,0)/samples.length))
  if(level>Math.max(.18,room*2.4))accent=.55
  room=ease(room,level,dt,.85)
 }
 // Separate quick ripples from the slower rise and fall of the arrangement.
 const moving=live&&gait.active
 const pulse=manual?dy:moving?.3+.55*pace:demo&&step<circuit.length?.46:0
 strideDrive=ease(strideDrive,pulse,dt,pulse>strideDrive?9:13)
 force*=Math.exp(-dt*3)
 if(!live||manual||t-lastMotion>.12)yawInput*=Math.exp(-dt*2.6)
 turn=ease(turn,yawInput,dt,Math.abs(yawInput)>Math.abs(turn)?.35:1.35)
 tilt=ease(tilt,manual?dx:live?orientation:0,dt,1.25)
 const target=manual?dy:Math.max(demo&&step<circuit.length?.46:0,force*.32,moving?.3+.55*pace:0,room*.35,Math.abs(turn)*.28)
 swell=ease(swell,target,dt,.55)
 energy=ease(energy,swell,dt,swell>energy?2.4:4.4)
 accent*=Math.exp(-dt*3)
 if(Math.abs(turn)<.14)turnReady=true
 if(turnReady&&Math.abs(turn)>.39&&t-turnCount>8){turnReady=false;turnCount=t;reply=gesture=Math.sign(turn)}
 if(!ctx)return
 const at=ctx.currentTime
 stereo.pan.setTargetAtTime(clamp(tilt*.62+turn*.32,-1,1),at,.32)
 filter.frequency.setTargetAtTime(470+Math.pow(energy,1.2)*7500+(1+tilt)*940+room*1400+park*1200+water*650-wood*(1+tilt)*360,at,.45)
 send.gain.setTargetAtTime(.065+.42*Math.abs(turn)+.08*room+.30*water+.12*wood,at,.38)
 drums.gain.setTargetAtTime(.011+.88*clamp((energy-.05)*1.55)+accent*.04,at,.55)
}
function sound(buf,t,offset,length,speed,gain,pan,dest,fade,releaseFade=fade){
 const src=ctx.createBufferSource(),g=ctx.createGain(),p=ctx.createStereoPanner()
 src.buffer=buf;src.playbackRate.value=speed;p.pan.value=clamp(pan,-1,1)
 src.connect(g).connect(p).connect(dest)
 const f=Math.min(length*.49,fade)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+f)
 g.gain.setValueAtTime(gain,t+length-Math.min(length*.49,releaseFade));g.gain.linearRampToValueAtTime(0,t+length)
 src.start(t,offset);src.stop(t+length+.005)
}
function bass(t,key,d){
 const s=ctx.createOscillator(),g=ctx.createGain()
 s.type='triangle';s.frequency.value=440*2**((key-69)/12)
 s.frequency.setValueAtTime(s.frequency.value*1.2,t);s.frequency.exponentialRampToValueAtTime(440*2**((key-69)/12),t+.038)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.19,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d*4.5)
 s.connect(g).connect(drums);s.start(t);s.stop(t+d*5)
}
function texture(t,d,slot){
 const buf=(fresh&&slot===0)?fresh:(pads[part]||pads.find(Boolean))
 if(!buf){motifNote(t,slot?57:50,d*1.8,.74);return}
 const pitch=register>0?7:register<0?-5:0
 const speed=2**(pitch/12),len=Math.min(12*d,(buf.duration-.05)/speed)
 const offset=clamp(.43+tilt*.26+.23*Math.sin(index*.072)+turn*.1)*Math.max(0,buf.duration-speed*len-.03)
 const [water,wood,park,road]=blend
 const colors=[wood,road,water+park*.65]
 const total=colors.reduce((a,b)=>a+b,0)
 const share=.56*Math.min(1,total)
 let left=.39
 colors.forEach((strength,i)=>{
  if(!pads[i]||pads[i]===buf||strength<.025)return
  const gain=.39*share*strength/total
  left-=gain
  sound(pads[i],t,Math.min(offset,Math.max(0,pads[i].duration-len*speed-.03)),len,speed,gain,slot?-.29:.29,stereo,d*3.8)
 })
 sound(buf,t,offset,len,speed,left,slot===0?-.12:.12,stereo,d*3.8)
}
// Keep musical events only. Eight four-bar phrases span about 100 seconds.
let phraseMemory=[],answer=[],strideDrive=0
function arrange(){
 const {section,line,arc,seed}=journey
 const home=section==='Homecoming'
 const still=section==='Landing'||section==='Opening'
 const place=blend.indexOf(Math.max(...blend))
 const color=blend[place]>.32?place:-1
 const call=line.slice(0,4).map(({at,note})=>({at,note}))
 // The surroundings leave an audible fingerprint on the call.
 if(arc&&call.length===4&&section!=='Reprise'){
  if(color===0)call[2].at+=3
  if(color===1)call[1].note-=12
  if(color===2)call[2].note+=12
  if(color===3)call[3].at-=2
  journey.line=[...call,...line.slice(4)]
 }
 answer=[]
 if(home){
  // Leave space before the cadence, even after a long absence.
  journey.line=[...(phraseMemory[0]??call),{at:48,note:62}]
 }else if(arc&&phraseMemory.length){
  const earlier=section==='Reprise'?phraseMemory.findLast(x=>x.theme===journey.theme):
   phraseMemory.length>=9?phraseMemory[phraseMemory.length-8]:phraseMemory[0]
  if(earlier&&(section==='Reprise'||section==='Heading back'||arc%3===0)){
   journey.line=call
   answer=earlier.slice(0,3).map(({at,note})=>({at:32+at,note:note>69?note-12:note}))
  }
 }
 if(!phraseMemory.length){
  call.theme=seed
  phraseMemory.push(call)
 }else if(!still&&!home){
  call.theme=journey.theme
  phraseMemory.push(call)
  if(phraseMemory.length>17)phraseMemory.splice(1,1)
 }
}
// Guide tones around the common notes in the D minor texture.
const voices={
 33:[55,60,64],34:[53,57,62],36:[52,58,62],
 38:[53,60,64],41:[52,57,60],43:[53,58,62],45:[55,60,64]
}
function harmony(t,d,shift){
 const notes=voices[journey.bass]
 if(!notes)return
 const weight=journey.section==='Opening'?.28:journey.section==='Landing'?.42:.76
 notes.forEach((note,i)=>motifNote(t+i*.036,note+shift,d*2.45,weight*(1-i*.12)))
}
function playKit(mask,slot,t,d){
 const [water,wood,,road]=blend
 const bar=Math.floor(index/16)
 const ending=index%64>=60
 const back=slot===4||slot===12
 const ghost=slot===((bar%2)?9:15)&&energy>.31&&!(mask&114)&&Math.random()<.42
 if(ghost)mask|=2
 if(ending&&energy>.48&&slot===14&&!(mask&112)&&Math.random()<.6)mask|=16
 const hitTime=t+(slot%2?d*(.045+.11*room):0)
 for(let k=0;k<9;k++)if(bank[k]&&(mask&(1<<k))){
  const snare=k===1,hat=k===2||k===3
  const soft=snare&&(ghost||(!back&&!ending))
  const touch=snare?(ghost?.19:soft?.36:back?(slot===4?.86:1):.64):
   hat?(slot%4===0?1:slot%2?.39:.66):slot%2?.72:1
  const amp=[.8,.425,.16,.19,.38,.36,.36,.13,.17][k]
  const velocity=touch*(.84+.16*Math.random())*(1-.28*water-.19*wood+.09*road)
  const lag=snare?(soft?.004:.012):hat?.002:0
  const time=hitTime+lag+(k===0?0:Math.random()*.005)
  const rate=1+(soft?-.065:0)+(Math.random()-.5)*(hat?.09:snare?.05:.018)
  let dest=kitLevel
  if(snare){
   dest=ctx.createBiquadFilter()
   dest.type='lowpass'
   dest.frequency.value=(soft?2200:5800+3300*energy)+Math.random()*900
   dest.connect(kitLevel)
  }
  sound(bank[k],time,0,soft?.145:k===2?.18:1.65,rate,velocity*amp,[0,.08,-.31,-.26,.42,0,-.38,.5,.46][k],dest,.001,soft?.043:.012)
 }
 return mask
}
function schedule(t){
 const slot=index%16
 if(!slot){
  bpm+=clamp(77+16*strideDrive-bpm,-.55,.55)
  // Hold the harmony across phrases. Separate entry and exit thresholds.
  if(index%64===0){
   if(demo&&index>0&&step<circuit.length)advance()
   journey.phrase(energy,gesture,now());gesture=0
   arrange()
   register=journey.section==="Homecoming"?0:Math.abs(tilt)<.38?0:Math.abs(tilt)>.66?Math.sign(tilt):register
   const drive=Math.max(energy,room*.65)
   part=register?register>0?2:1:
    drive>.67||part===1&&drive>.51?1:drive>.28||part===2&&drive>.14?2:0
  }
  journey.bass=journey.roots[(index/16)%4]
  echo.delayTime.setTargetAtTime(45/bpm,t,1.2)
 }
 const d=15/bpm
 const shift=register>0?7:register<0?-5:0
 if(!slot&&journey.section!=='Opening')harmony(t,d,shift)
 for(const hit of answer)if(hit.at===index%64)motifNote(t,hit.note+shift,d*1.35,.8)
 for(const hit of journey.line)if(hit.at===index%64)motifNote(t,hit.note+shift,d)
 // Answer the existing theme without triggering a new section.
 const [water,wood,park,road]=blend
 if(slot===10&&water>.1)motifNote(t,69+shift,d*1.5,water*.46)
 if(slot===6&&wood>.1&&index%32===6)motifNote(t,53+shift,d*1.35,wood*.6)
 if(slot===12&&park>.1&&index%32===28)motifNote(t,72+shift,d,park*.48)
 if(slot===14&&road>.1&&energy>.15)motifNote(t,50+shift,d*.45,road*.64)
 if(slot%8===0)texture(t,d,slot)
 let mask=index<16?seed[slot]:(queue.shift()??steps[slot]??seed[slot])
 steps[slot]=mask
 if(ready&&!pending&&queue.length<2){pending=true;kit.postMessage(control())}
 mask=playKit(mask,slot,t,d)
 if(mask&1||slot===0)bass(t,journey.bass+shift,d)
 if(reply&&slot%4===0&&pads[part]){
  const buf=pads[part]
  for(let k=0;k<3;k++)sound(buf,t+k*d,.32+k*.16,d*1.9,2**((shift+reply*[0,7,12][k])/12),.095,reply*.45,stereo,.105)
  reply=0
 }
 const id=session,n=index
 setTimeout(()=>{
  if(id!==session)return
  beatGlow=mask&1?1:.32
  beats.forEach(b=>b.classList.remove('now'));beats[slot].className=mask?'now hit':'now'
  $('section').textContent=journey.section
  $('part').textContent=['Strings','Guitars','Haze'][part]+'  ·  Bar '+(1+Math.floor(n/16))
  $('tempo').textContent=Math.round(bpm)+' BPM'
 },Math.max(0,(t-ctx.currentTime)*1000))
 index++;next+=d
}
function tick(){
 if(!ctx||ctx.state!=='running')return
 const t=ctx.currentTime
 if(next<t-.12)next=t+.035
 while(next<t+.115)schedule(next)
}
function stopDeep(){
 deepToken++;neural?.terminate();neural=null;fresh=null;press('deep',false)
 $('deep').textContent='Enable RT2';$('progress').textContent=''
}
async function deep(){
 const id=++deepToken
 press('deep',true);$('deep').textContent='Stop RT2'
 $('progress').textContent='Preparing the stereo model…'
 const fail=()=>{if(id===deepToken){stopDeep();$('progress').textContent='Stereo generation unavailable. Live rhythm is still running.'}}
 try{
  const styles=await (await fetch('styles.json')).json()
  if(id!==deepToken||!ctx)return
  let count=0
  neural=new Worker('worker.js',{type:'module'})
  neural.onerror=fail
  neural.onmessage=({data})=>{
   if(id!==deepToken)return
   if(data.error)return fail()
   if(data.pcm){
    const a=data.pcm,n=a.length/2
    let peak=0
    for(const x of a)peak=Math.max(peak,Math.abs(x))
    if(!Number.isFinite(peak)||peak<.0001)return fail()
    fresh=ctx.createBuffer(2,n,48000)
    for(let ch=0;ch<2;ch++){
     const dest=fresh.getChannelData(ch)
     for(let i=0;i<n;i++)dest[i]=a[2*i+ch]*.87/peak
    }
    count++
   }
   $('progress').textContent=(count?count+' new '+(count===1?'phrase':'phrases')+' · ':'')+(data.message||'Joining on the next downbeat')
  }
  neural.postMessage({model:'rt',tokens:[0,2,4].map(i=>styles[i].tokens),state:control(),live:true})
 }catch{fail()}
}
function stop(){
 phraseMemory=[];answer=[];strideDrive=0
 forget();blend=[0,0,0,0];gesture=0;journey=new Journey();$('section').textContent='Opening'
 session++;clearInterval(loop);stopDeep();disableMotion();mute()
 kit?.terminate();kit=null;ready=pending=false;queue=[];steps=[]
 if(ctx){
  const old=ctx;bus?.gain.setTargetAtTime(0,old.currentTime,.022);setTimeout(()=>old.close(),160)
 }
 ctx=bus=null;energy=tilt=turn=accent=reply=0;pace=.35;bpm=77;part=0;started=0;register=swell=dx=dy=lastT=0;turnCount=release=-10;turnReady=armed=true;pressed=false
 $('start').textContent='▶  Start score';$('mode').textContent='READY';$('tempo').textContent='— BPM';$('part').textContent='Waiting for motion'
 $('kit').textContent='Magenta Drum RNN · 12 MB on start'
 beats.forEach(b=>b.className='');msg('Stopped. All inputs are off.')
}
async function start(useMotion=true){
 if(ctx)return
 const id=++session
 try{
  ctx=new AudioContext()
  const ac=ctx,resumed=ac.resume()
  $('start').textContent='■  Stop score';$('mode').textContent='LOADING'
  msg('Loading the kit and textures…')
  if(useMotion)enableMotion()
  bus=ac.createGain();bus.gain.value=$('volume').value/100
  drums=ac.createGain();drums.gain.value=0
  kitLevel=ac.createGain();kitLevel.gain.value=$('kitLevel').value/100;kitLevel.connect(drums)
  const comp=ac.createDynamicsCompressor();comp.threshold.value=-15;comp.ratio.value=6
  stereo=ac.createStereoPanner();filter=ac.createBiquadFilter();filter.frequency.value=1800
  send=ac.createGain();send.gain.value=.08;echo=ac.createDelay(1);echo.delayTime.value=.51
  const fb=ac.createGain();fb.gain.value=.34
  stereo.connect(filter).connect(comp);filter.connect(send).connect(echo).connect(comp)
  echo.connect(fb).connect(echo);drums.connect(comp);comp.connect(bus).connect(ac.destination)
  $('kit').textContent='Loading Magenta Drum RNN…'
  const unavailable=()=>{if(session===id){ready=false;$('kit').textContent='Drum model unavailable · using the seed beat'}}
  try{
   kit=new Worker('drummer.js',{type:'module'})
   kit.onerror=unavailable
   kit.onmessage=({data})=>{
    if(id!==session)return
    if(data.error)return unavailable()
    if(data.ready){ready=true;$('kit').textContent='Magenta Drum RNN · generating live'}
    else{pending=false;queue.push(data.mask)}
   }
   kit.postMessage({start:true})
  }catch{unavailable()}
  const decode=async path=>{const res=await fetch(path);if(!res.ok)throw Error(path);return ac.decodeAudioData(await res.arrayBuffer())}
  const files=[...Array.from({length:9},(_,i)=>'drums/'+i+'.wav'),'pad2.mp3','pad0.mp3','pad4.mp3']
  bank=[];pads=[]
  const fill=i=>decode(files[i]).then(buf=>{if(id===session){if(i<9)bank[i]=buf;else pads[i-9]=buf}}).catch(()=>{if(id===session)msg("Some sounds unavailable · playing with the loaded instruments.")})
  ;[9,0,1,2,10,11,3,4,5,6,7,8].forEach(fill)
  await resumed
  if(id!==session)return

  index=0;started=now();next=ac.currentTime+.025
  if($('msg').textContent.startsWith('Loading'))msg('Drag across the landscape to play.')
  tick();loop=setInterval(tick,25)
 }catch(e){if(id===session){stop();msg('Could not start audio. Check your connection and try again.')}}
}
$('start').onclick=()=>ctx?stop():start()
$('motion').onclick=()=>{if(!ctx)start(false);if(wantMotion){disableMotion();msg('Motion off. Touch and keyboard remain active.')}else enableMotion()}
$('mic').onclick=()=>{if(!ctx)start(false);if(mic){mute();msg('Room sound off.')}else listen()}
$('deep').onclick=()=>{if(!ctx)start(false);if($('deep').getAttribute('aria-pressed')==='true')stopDeep();else deep()}
$('guide').onclick=$('about').onclick=()=>document.querySelector('dialog').showModal()
$('volume').oninput=e=>{if(bus)bus.gain.setTargetAtTime(e.target.value/100,ctx.currentTime,.03)}
$('kitLevel').oninput=e=>{if(ctx&&kitLevel)kitLevel.gain.setTargetAtTime(e.target.value/100,ctx.currentTime,.015)}
const field=$('field')
function drag(e){
 const r=field.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,t=now()
 dx=clamp(2*x-1,-1,1);dy=clamp(1-(e.clientY-r.top)/r.height)
 if(lastT&&t-lastT<.28)yawInput=clamp((x-lastX)/Math.max(.028,t-lastT)*.62,-1,1)
 lastX=x;lastT=t
}
field.onpointerdown=e=>{if(!ctx)start(false);field.setPointerCapture(e.pointerId);pressed=true;lastT=0;drag(e);accent=.26}
field.onpointermove=e=>{if(pressed)drag(e)}
field.onlostpointercapture=()=>{pressed=false;release=now()}
field.onkeydown=e=>{
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault();if(!ctx)start(false)
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){yawInput=e.key==='ArrowLeft'?-1:1;dx=clamp(dx+yawInput*.3,-1,1)}
 else dy=clamp(dy+(e.key==='ArrowUp'?.23:-.23))
 release=now()+1
}
window.addEventListener('pagehide',stop)
const canvas=$('sky'),c=canvas.getContext('2d')
let last=now(),refresh=0
function draw(){
 requestAnimationFrame(draw)
 const t=now(),dt=t-last
 if(dt<.032)return
 last=t;update(Math.min(dt,.12),t);beatGlow*=Math.exp(-dt*5)
 if(t-refresh>.13){
  refresh=t
  const elapsed=started?Math.floor(t-started):0
  $('clock').textContent=[Math.floor(elapsed/60),elapsed%60].map(x=>String(x).padStart(2,'0')).join(':')
  $('movementLabel').textContent=wantMotion&&t-lastMotion<1?(gait.active?'Stride':gait.samples.length<70?'Listening':'Motion'):'Movement'
  $('energy').value=energy;$('spin').value=Math.abs(turn)
  if(started)$('mode').textContent=pressed||t-release<.8?'GESTURE':wantMotion&&t-lastMotion<1?'PHONE LIVE':mic?'ROOM LIVE':'LIVE'
  $('cue').textContent=Math.abs(turn)>.34&&t-turnCount<1.6?(turn>0?'Turning right':'Turning left'):energy>.65?'In flight':energy>.19?'In stride':'Stillness'
  $('hint').textContent=!ctx?'Drag anywhere here to try a gesture.':Math.abs(turn)>.34&&t-turnCount<1.6?'Echo & fill':energy>.6?'Full kit · open tone':energy>.18?'Bass & backbeat':'Slow textures · move to build'
  neural?.postMessage({motion:control()})
 }
 const w=field.clientWidth,h=field.clientHeight,d=Math.min(devicePixelRatio,2)
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
 c.setTransform(d,0,0,d,0,0)
 phase+=dt*(.33+energy*.93+turn)
 const hue=257+tilt*34-energy*51,sky=c.createLinearGradient(0,0,0,h)
 sky.addColorStop(0,'#14112c');sky.addColorStop(.38,'hsl('+hue+' 49% 31%)')
 sky.addColorStop(.64,'hsl('+(hue+21)+' 75% '+(68+beatGlow*6)+'%)');sky.addColorStop(1,'#0e1124')
 c.fillStyle=sky;c.fillRect(0,0,w,h)
 for(let j=1;j<120;j++){c.fillStyle='rgba(255,255,255,'+(.38+.21*Math.sin(j+phase))+')';c.fillRect((j*21.7123%1)*w,(j*j*.10381%1)*h*.53,1.3,1.3)}
 const sun=w*(.5+.22*tilt+.1*turn),y=h*(.537-energy*.042),r=h*(.071+.007*beatGlow)
 c.fillStyle='#ffe4ce';c.shadowColor='#ffb792';c.shadowBlur=23;c.beginPath();c.arc(sun,y,r,0,Math.PI*2);c.fill();c.shadowBlur=0
 for(let j=0;j<44;j++){
  let q=j/44
  c.beginPath()
  for(let i=-2;i<w+4;i+=4){
   const u=i/w,a=9*u+q*3+phase*.38
   const z=.605+.39*q-.089*Math.cos(6.28*u)+.052*Math.sin(a+phase*.12)+.029*Math.sin(2.42*a-q*4)+(.011+energy*.023)*Math.sin(4*a+phase+q*5)+.024*turn*Math.cos(a)
   c.lineTo(i,z*h)
  }
  c.lineTo(w+3,h+5);c.lineTo(-3,h+5);c.closePath()
  c.fillStyle='hsl('+(hue-10)+' 46% '+(24-17*q)+'%)';c.fill()
  c.lineWidth=.83;c.strokeStyle='rgba(213,197,255,'+(.65-.47*q+room*.21)+')';c.stroke()
 }
 const shade=c.createLinearGradient(0,h*.68,0,h);shade.addColorStop(0,'#0c0d2100');shade.addColorStop(1,'#09091a');c.fillStyle=shade;c.fillRect(0,0,w,h)
}
draw()

