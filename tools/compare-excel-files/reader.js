import {parseFile} from './read.js'
import {Notice} from './package.js'

self.onmessage=async e=>{
  try{
    const result=await parseFile(e.data,sheets=>self.postMessage({sheets}))
    self.postMessage({result})
  }catch(error){
    self.postMessage({error:error instanceof Notice?error.message:'Cannot read this file. Try exporting the intended worksheet as plain UTF-8 CSV.'})
  }
}
