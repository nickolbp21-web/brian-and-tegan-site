'use strict'
// Orthographic view of the same triangles written to the STL. A software
// depth buffer keeps narrow counters and small side faces visible without
// WebGL, external libraries or any requests for the user's lettering.
function paintTag(canvas,model,tint,pose){
  const W=Math.max(640,Math.min(1584,Math.round(canvas.clientWidth*2.15))),H=Math.round(W/2.25)
  canvas.width=W;canvas.height=H
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Canvas unavailable.')
  const off=document.createElement('canvas')
  off.width=W;off.height=H
  const surface=off.getContext('2d'),rgba=surface.createImageData(W,H),data=rgba.data
  const depths=new Float32Array(W*H);depths.fill(-1e4)
  const ids=new Uint8Array(W*H)
  const [turn,tilt]=[[.085,.54],[0,0],[-.13,1.12]][pose]
  const sin=Math.sin(turn),cos=Math.cos(turn),s=Math.sin(tilt),c=Math.cos(tilt)
  const width=model.width,cosA=cos,sinA=Math.abs(sin)
  const bboxW=width*cosA+22*sinA,bboxH=c*(width*sinA+22*cosA)+3.4*s
  const scale=Math.min(.89*W/bboxW,.682*H/bboxH)
  const centerX=W*.496,centerY=H*.438
  const navy=[31,70,89],clay=[182,67,33],ivory=[236,223,195]
  const [base,ink]=[[navy,ivory],[clay,ivory],[ivory,navy]][tint]
  const tri=model.triangles,pts=new Float64Array(15)
  const TAU=2*Math.PI
  for(let i=0;i<tri.length;i+=12){
    const nx=tri[i],ny=tri[i+1],nz=tri[i+2],uy=nx*sin+ny*cos
    // Rotate the part in the bed plane, then look down from the front.
    if(-uy*s+nz*c<-.00001)continue
    let raised=false
    for(let k=0;k<3;k++){
      const j=i+3+k*3,t=k*5
      const x=tri[j]-width*.5,y=tri[j+1]-11,z=tri[j+2]-1.7
      const a=x*cos-y*sin,b=x*sin+y*cos
      pts[t]=centerX+a*scale
      pts[t+1]=centerY-(b*c+z*s)*scale
      pts[t+2]=z*c-b*s
      pts[t+3]=z
      pts[t+4]=(x*.74+y*.673)
      if(z>.901)raised=true
    }
    const X=pts[0],Y=pts[1],A=pts[5]-X,B=pts[6]-Y,C=pts[10]-X,D=pts[11]-Y
    const det=A*D-B*C
    if(Math.abs(det)<.00000001)continue
    const left=Math.max(0,Math.floor(Math.min(X,pts[5],pts[10]))),right=Math.min(W-1,Math.ceil(Math.max(X,pts[5],pts[10])))
    const top=Math.max(0,Math.floor(Math.min(Y,pts[6],pts[11]))),bottom=Math.min(H-1,Math.ceil(Math.max(Y,pts[6],pts[11])))
    const bright=nz>.98?.99:.56+.19*(-nx*.8+ny*.6)
    const rgb=raised?ink:base,id=raised?2:1
    for(let py=top;py<=bottom;py++){
      const dy=py+.5-Y
      let u=((left+.5-X)*D-dy*C)/det,v=(dy*A-(left+.5-X)*B)/det
      for(let px=left;px<=right;px++,u+=D/det,v-=B/det){
        if(u<-.00001||v<-.00001||u+v>1.00001)continue
        const idx=py*W+px
        const depth=pts[2]+(pts[7]-pts[2])*u+(pts[12]-pts[2])*v
        if(depth<depths[idx])continue
        depths[idx]=depth
        ids[idx]=id
        const axis=nz>.98?4:3
        const dir=pts[axis]+(pts[axis+5]-pts[axis])*u+(pts[axis+10]-pts[axis])*v
        const bands=nz>.98?.023*Math.cos(TAU*dir/.41):.035*Math.cos(TAU*dir/.2)
        const light=(bright+bands)*(.94+.075*(1-px/W)+.052*(1-py/H))
        const offset=idx*4
        data[offset]=rgb[0]*light;data[offset+1]=rgb[1]*light;data[offset+2]=rgb[2]*light;data[offset+3]=255
      }
    }
  }
  // Soft shadows directly beneath the raised areas. The outer silhouette
  // casts a separate shadow on the neutral background.
  const d=Math.max(1,Math.round(scale*.21)),step=d*(W+1)
  for(let i=3*step;i<ids.length;i++){
    if(ids[i]!==1)continue
    const sh=(ids[i-step]===2?.17:0)+(ids[i-step*2]===2?.085:0)+(ids[i-step*3]===2?.033:0)
    if(sh){data[i*4]*=1-sh;data[i*4+1]*=1-sh;data[i*4+2]*=1-sh}
  }
  surface.putImageData(rgba,0,0)
  const bg=ctx.createLinearGradient(W*.1,0,W*.85,H)
  bg.addColorStop(0,'#ecebe6');bg.addColorStop(1,'#d8d6cf')
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H)
  ctx.save()
  ctx.shadowColor='#1c272c53';ctx.shadowOffsetY=scale*.89;ctx.shadowOffsetX=scale*.44;ctx.shadowBlur=scale*1.53
  ctx.drawImage(off,0,0)
  ctx.restore()
}
