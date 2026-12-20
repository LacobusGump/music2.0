// Local north-up trace. Street tiles are requested only after explicit opt-in.
const el=id=>document.getElementById(id)
const panel=el('routePanel'),canvas=el('trace'),tiles=el('tiles'),street=el('streets')
let current=null
export function clearRoute(){
 current=null;panel.hidden=true;street.checked=false
 tiles.replaceChildren();canvas.width=1;el('stats').textContent=''
 el('credit').hidden=true;el('tileStatus').textContent=''
}
export function renderRoute(j,demo=false){
 if(!j.origin)return
 current=[j,demo];panel.hidden=false
 el('streetOption').hidden=demo||Math.abs(j.origin.latitude)>84
 const show=street.checked&&!el('streetOption').hidden
 el('credit').hidden=!show
 const w=canvas.clientWidth||320,h=canvas.clientHeight||208
 const points=j.path,xx=points.map(p=>p.x).concat(0),yy=points.map(p=>p.y).concat(0)
 const cx=(Math.min(...xx)+Math.max(...xx))/2,cy=(Math.min(...yy)+Math.max(...yy))/2
 const fit=Math.min((w-68)/Math.max(150,Math.max(...xx)-Math.min(...xx)),(h-66)/Math.max(126,Math.max(...yy)-Math.min(...yy)))
 const lat=j.origin.latitude*Math.PI/180,cos=Math.max(.001,Math.cos(lat))
 const zoom=Math.max(1,Math.min(17,Math.floor(Math.log2(156543*cos*fit))))
 const n=2**zoom,scale=show?n/(156543*cos):fit
 const X=x=>w/2+(x-cx)*scale,Y=y=>h/2-(y-cy)*scale
 const left=(j.origin.longitude+180)/360*n*256-X(0)
 const top=(1-Math.asinh(Math.tan(lat))/Math.PI)*n*128-Y(0)
 const used=new Set()
 el('tileStatus').textContent=''
 if(show)for(let a=Math.floor(left/256);a*256<left+w;a++)for(let b=Math.floor(top/256);b*256<top+h;b++){
  if(b<0||b>=n)continue
  const url='https://tile.openstreetmap.org/'+zoom+'/'+((a%n+n)%n)+'/'+b+'.png'
  let img=Array.from(tiles.children).find(i=>i.src===url)
  if(!img){
   img=new Image();img.alt='';img.referrerPolicy='strict-origin-when-cross-origin'
   img.onerror=()=>{if(img.isConnected)el('tileStatus').textContent='Some streets unavailable. Route still active.'}
   img.src=url;tiles.appendChild(img)
  }
  img.style.left=Math.floor(a*256-left)+'px';img.style.top=Math.floor(b*256-top)+'px';used.add(img)
 }
 for(const img of Array.from(tiles.children))if(!used.has(img))img.remove()
 canvas.width=w*2;canvas.height=h*2
 const c=canvas.getContext('2d');c.scale(2,2)
 const dot=(p,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(X(p.x),Y(p.y),r,0,2*Math.PI);c.fill()}
 c.lineJoin=c.lineCap='round'
 c.beginPath();points.forEach(p=>c.lineTo(X(p.x),Y(p.y)))
 c.lineWidth=7;c.strokeStyle='#211832';c.stroke()
 c.lineWidth=3;c.strokeStyle='#ffb586';c.stroke()
 dot(points[0],8,'#ffb586');dot(points[0],5,'#241d34')
 dot(j.point,12,'#83e3ec40');dot(j.point,6,'#211832');dot(j.point,4,'#91fbff')
 c.fillStyle='#fff';c.font='12px system-ui';c.fillText('↑ N',w-35,19)
 const meters=[5,10,20,50,100,200,500,1000,2000,5000].filter(v=>v*scale<80).pop()||5
 c.fillRect(13,h-12,meters*scale,2);c.fillText(meters+' m',13,h-17)
 el('stats').textContent=(demo?'Sample walk':'Estimated route')+' · '+Math.round(j.total)+' m'+(demo?'':' · ±'+Math.round(j.point.accuracy)+' m GPS')
}
street.onchange=()=>{if(current)renderRoute(...current)}
window.addEventListener('resize',()=>{if(current)renderRoute(...current)})
