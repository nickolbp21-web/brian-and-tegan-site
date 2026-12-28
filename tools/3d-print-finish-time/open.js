import {readFile,reason} from './slice.js'
self.onmessage=async({data:file})=>{
  try{
    const results=await readFile(file)
    self.postMessage({results})
  }catch(error){self.postMessage({error:reason(error)})}
}
