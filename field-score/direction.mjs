// Controls are read again for each 40 ms of synthesized music, even when
// the browser takes longer than 40 ms to predict that frame.
export function direction(s,frame){
 const notes=Array(128).fill(-1)
 const chord=[38,45,53,60,64]
 if(s.tilt>.39) chord.push(69)
 if(s.tilt<-.39)chord[4]=62
 if(Math.abs(s.turn)>.32)chord.push(s.turn>0?72:55)
 if(s.energy>.55)chord.push(frame%25<12?57:65)
 for(const midi of chord)notes[midi]=3
 const weights=[.08+s.energy**2+.42*Math.abs(s.turn),.12+(1-s.energy)**2+.34*Math.max(0,-s.tilt),.12+s.room+.39*(1+s.tilt)]
 const sum=weights.reduce((a,b)=>a+b)
 return {notes,weights:weights.map(w=>w/sum),temp:.81+.16*s.energy+.07*s.room}
}
