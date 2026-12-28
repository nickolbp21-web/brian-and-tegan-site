import {need} from '../3mf-to-stl/archive.js'

const range='Choose a size with each dimension between 0.001 and 10,000 mm. Check the unit and the selected axis.'
export function sizeFor(size,mode,axis=0,value=''){
  const factors={mm:1,inch:25.4,cm:10}
  let factor
  if(mode==='target'){
    need([0,1,2].includes(axis),'Pick X, Y or Z to set a dimension.')
    const v=String(value).trim()
    need(v.length<=18&&/^(?:\d+\.?\d*|\.\d+)$/.test(v)&&+v>0,'Enter the full length in millimeters, for example 76.2. Use a decimal point and leave out commas.')
    // Compute the same scale for e.g. 76.2 / 3 and the inch preset.
    factor=Number((+v/size[axis]).toPrecision(15))
  }else{
    need(Object.hasOwn(factors,mode),'Choose the original length unit.')
    factor=factors[mode]
  }
  const mm=size.map(x=>x*factor)
  need(Number.isFinite(factor)&&factor>0&&mm.every(x=>x>=.001&&x<=10000),range)
  return {factor,mm}
}
