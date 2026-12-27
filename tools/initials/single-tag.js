'use strict'
// Join prebuilt, open-ended sections at identical integer coordinates.
// Leave all lengths in 1/100000 mm until putting triangles into the file.
function initialTag(letters,digits){
  if(typeof letters!=='string'||!(/^[A-Za-z]{1,3}$/).test(letters)||letters.trim()!==letters)
    throw Error('Use one, two or three letters from A to Z. Leave out spaces and punctuation.')
  if(typeof digits!=='string'||!(/^\d{0,2}$/).test(digits)||digits.trim()!==digits)
    throw Error('Enter one or two digits for the number, or leave it blank.')
  const initials=letters.toUpperCase()
  const parts=['loop',...initials,...(digits?['bar',...digits]:[]),'end']
  const count=parts.reduce((n,key)=>n+tagTiles[key][2].length/3,0)
  const file=new Uint8Array(84+count*50)
  file.set(new TextEncoder().encode('Initials | personal print | millimetres | 2.6 mm base, 0.8 mm raised'))
  const writer=new DataView(file.buffer)
  writer.setUint32(80,count,true)
  const triangles=new Float32Array(count*12)
  let at=84,i=0,x=0
  function put(z){
    triangles[i++]=z
    writer.setFloat32(at,z,true)
    at+=4
  }
  for(const key of parts){
    const [w,positions,faces]=tagTiles[key]
    const v=positions.map((z,j)=>(z+(j%3===0?x:0))/100000)
    for(let f=0;f<faces.length;f+=3){
      const a=3*faces[f],b=3*faces[f+1],c=3*faces[f+2]
      const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2]
      const vx=v[c]-v[a],vy=v[c+1]-v[a+1],vz=v[c+2]-v[a+2]
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
      const size=Math.hypot(nx,ny,nz)
      if(!(size>0))throw Error('The model could not be built. Please reload the page.')
      put(nx/size);put(ny/size);put(nz/size)
      for(let k of [a,b,c]){put(v[k]);put(v[k+1]);put(v[k+2])}
      at+=2
    }
    x+=w
  }
  if(at!==file.length||i!==triangles.length)throw Error('File size mismatch. Please reload the page.')
  const label=initials+(digits?' '+digits:'')
  return {file,triangles,width:x/100000,label,filename:'Tag-'+label.replace(' ','-')+'.stl'}
}
