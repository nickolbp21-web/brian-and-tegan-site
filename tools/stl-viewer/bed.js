// Composite the actual top-view depth render, at model scale, on a measured bed.
// The unrounded fit verdict is calculated separately from the drawing.
const paper='#f2f2ea',ink='#243f43',mark='#9c371d'
export function spacing(width){
  const from=width/12
  const power=10**Math.floor(Math.log10(from))
  return [1,2,5,10].find(x=>x*power>=from)*power
}
export function frame(canvas,view,pic,bed,pos){
  const c=canvas.getContext('2d')
  const w=canvas.width,h=canvas.height
  const dpr=w/Math.max(1,canvas.clientWidth||w)
  const cx=w*.5,cy=h*.5
  c.fillStyle=paper;c.fillRect(0,0,w,h)
  const layer=document.createElement('canvas')
  layer.width=pic.w;layer.height=pic.h
  layer.getContext('2d').putImageData(new ImageData(pic.pix,pic.w,pic.h),0,0)
  c.imageSmoothingQuality='high'
  if(view==='orbit'){
    c.drawImage(layer,0,0,w,h)
    return
  }
  const xl=Math.max(pos.width,bed.W),yl=Math.max(pos.depth,bed.D)
  const spare=Math.min(w,h)<350*dpr?22:31
  const k=Math.max(.00001,Math.min((w-spare*2*dpr)/xl,(h-spare*2*dpr)/yl))
  const a=(bed.W*k)/2,b=(bed.D*k)/2,inset=bed.M*k
  const left=cx-a,top=cy-b
  const step=spacing(Math.max(bed.W,bed.D))
  const drawLine=(x1,y1,x2,y2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
  c.fillStyle='#f3e1cc'
  c.fillRect(left,top,a*2,b*2)
  c.fillStyle='#fffefa';c.fillRect(left+inset,top+inset,(a-inset)*2,(b-inset)*2)
  c.strokeStyle='#dce4df';c.lineWidth=.84*dpr
  for(let i=step;i<bed.W-1e-8;i+=step)drawLine(left+i*k,top,left+i*k,top+b*2)
  for(let i=step;i<bed.D-1e-8;i+=step)drawLine(left,cy+b-i*k,cx+a,cy+b-i*k)
  c.strokeStyle='#b7c3bc';c.setLineDash([3*dpr,4*dpr]);drawLine(cx,top,cx,cy+b);drawLine(left,cy,cx+a,cy)
  c.setLineDash([])
  c.strokeStyle=ink;c.lineWidth=1.1*dpr
  if(a>2*dpr&&b>2*dpr){
    const tick=Math.min(7*dpr,step*k/2)
    for(let i=0;i<bed.W-1e-8;i+=step)drawLine(left+i*k,cy+b,left+i*k,cy+b+tick*.55)
    for(let i=0;i<bed.D-1e-8;i+=step)drawLine(left,cy+b-i*k,left-tick*.55,cy+b-i*k)
  }
  // The renderer fits to 86% of its width and 83% of its height.
  const ratio=k/Math.min(pic.w*.86/pos.width,pic.h*.83/pos.depth)
  const px=pic.w*ratio,py=pic.h*ratio
  c.drawImage(layer,cx-px/2,cy-py/2,px,py)
  c.lineWidth=1.45*dpr;c.strokeStyle=ink;c.strokeRect(left,top,2*a,2*b)
  if(inset>.4*dpr){
    c.setLineDash([5*dpr,3*dpr]);c.lineWidth=1.3*dpr;c.strokeStyle=mark
    c.strokeRect(left+inset,top+inset,(a-inset)*2,(b-inset)*2)
    c.setLineDash([])
  }
  c.fillStyle=ink;c.font='600 '+(Math.min(w,h)<350*dpr?11:12)*dpr+'px "Segoe UI",Arial,sans-serif'
  c.textAlign='center';c.textBaseline='middle'
  const xLabel=bed.W+' mm',yLabel=bed.D+' mm'
  if(a*2>c.measureText(xLabel).width+12*dpr)c.fillText(xLabel,cx,cy+yl*k/2+spare*dpr*.58)
  if(b*2>c.measureText(yLabel).width+12*dpr){
    c.save();c.translate(cx-xl*k/2-spare*dpr*.58,cy);c.rotate(-Math.PI/2);c.fillText(yLabel,0,0);c.restore()
  }
  return step
}
