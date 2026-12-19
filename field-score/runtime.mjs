export async function binary(name,count,size){
 const pieces=await Promise.all(Array.from({length:count},async(_,i)=>{
  const res=await fetch(new URL('./lib/'+name+'.'+String(i).padStart(2,'0'),import.meta.url))
  if(!res.ok)throw Error('Runtime download failed')
  return res.arrayBuffer()
 }))
 const result=await new Blob(pieces).arrayBuffer()
 if(result.byteLength!==size)throw Error('Incomplete runtime')
 return result
}
