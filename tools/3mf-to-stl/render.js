// Orthographic software renderer. Off the UI thread so a device without WebGL
// can inspect exactly the same triangles used for export.
const tones=[[33,87,119],[166,73,29],[27,101,95],[91,81,115],[84,91,93]]
export function bounds(parts){
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
  let faces=0
  for(const part of parts){
    for(let i=0;i<3;i++){
      low[i]=Math.min(part.low[i],low[i]);high[i]=Math.max(part.high[i],high[i])
    }
    faces+=part.faces
  }
  return {low,high,size:high.map((n,i)=>n-low[i]),faces}
}
export function draw(parts,w,h,yaw,pitch,zoom,sample,selection,quick){
  const {low,high}=bounds(parts)
  let ox=(low[0]+high[0])/2,oy=(low[1]+high[1])/2,oz=(low[2]+high[2])/2
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const px=sy*cp,py=cy*cp,dx=-sy*sp,dy=-cy*sp
  const transformed=[]
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  for(const {positions:v} of parts){
    const a=new Float32Array(v.length)
    for(let i=0;i<v.length;i+=3){
      let x=v[i]-ox,y=v[i+1]-oy,z=v[i+2]-oz
      let u=cy*x-sy*y,q=-(px*x+py*y+sp*z)
      a[i]=u;a[i+1]=q;a[i+2]=dx*x+dy*y+cp*z
      if(u<minX)minX=u;if(u>maxX)maxX=u
      if(q<minY)minY=q;if(q>maxY)maxY=q
    }
    transformed.push(a)
  }
  let fit=Math.min(w*.86/Math.max(1e-10,maxX-minX),h*.83/Math.max(1e-10,maxY-minY))*zoom
  const left=(w-(minX+maxX)*fit)*.5,top=(h-(minY+maxY)*fit)*.5
  const pix=new Uint8ClampedArray(w*h*4),depth=new Float32Array(w*h),hit=new Uint16Array(w*h)
  depth.fill(-Infinity)
  let work=0
  for(let part=0;part<parts.length;part++){
    const a=transformed[part],v=parts[part].positions
    let base=tones[(selection<0?part:selection)%tones.length]
    for(let i=0;i<a.length;i+=9){
      const ax=a[i]*fit+left,ay=a[i+1]*fit+top,az=a[i+2]
      const bx=a[i+3]*fit+left,by=a[i+4]*fit+top,bz=a[i+5]
      const cx=a[i+6]*fit+left,cy2=a[i+7]*fit+top,cz=a[i+8]
      const ex=bx-ax,ey=by-ay,fx=cx-ax,fy=cy2-ay,ez=(bz-az)*fit,fz=(cz-az)*fit
      const area=ex*fy-ey*fx
      if(Math.abs(area)<1e-8)continue
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)))
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy2))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy2)))
      if(x0>x1||y0>y1)continue
      work+=(x1-x0+1)*(y1-y0+1)
      if(work>(quick?22000000:73000000)){
        if(w>365&&h>170)return draw(parts,Math.floor(w*.55),Math.floor(h*.55),yaw,pitch,zoom,sample,selection,quick)
        return {tooDense:true}
      }
      const normX=ey*fz-ez*fy,normY=ez*fx-ex*fz,mag=Math.hypot(normX,normY,area)
      const bright=Math.max(0,Math.sign(area)*(-normX*.39-normY*.53+area*.75)/mag)
      const light=.45+.69*bright,gloss=16*Math.pow(bright,6)
      const tint=sample&&Math.min(v[i+2],v[i+5],v[i+8])>3.39?[248,244,222]:base
      const r=tint[0]*light+gloss,g=tint[1]*light+gloss,b=tint[2]*light+gloss,div=1/area
      for(let y=y0;y<=y1;y++){
        const start=(y-ay)*fx,finish=(y-ay)*ex
        for(let x=x0,idx=y*w+x0;x<=x1;x++,idx++){
          const m=((x-ax)*fy-start)*div,n=(finish-(x-ax)*ey)*div
          if(m< -1e-7||n< -1e-7||m+n>1.0000001)continue
          const z=az*fit+m*ez+n*fz
          if(z<=depth[idx])continue
          depth[idx]=z;hit[idx]=part+1
          const off=idx*4
          pix[off]=r;pix[off+1]=g;pix[off+2]=b;pix[off+3]=255
        }
      }
    }
  }
  if(!quick){
    // Emphasize real depth changes. This does not enter the geometry export.
    const r=Math.max(1,Math.round(w/450)),near=[-w,-1,-w-1,1,w],far=[-r*w,-r,-r*(1+w),-r*(1+2*w),r*(1-w)]
    for(let y=2*r;y<h-2*r;y++)for(let x=r;x<w-r;x++){
      const n=y*w+x,k=n*4,z=depth[n]
      if(z===-Infinity)continue
      let shade=0
      for(const q of near)if(depth[n+q]-z>1.65)shade+=.025
      for(const q of far)if(depth[n+q]-z>r*.9)shade+=.048
      if(shade){for(let c=0;c<3;c++)pix[k+c]*=1-shade}
    }
  }
  return {w,h,pix,hit}
}
