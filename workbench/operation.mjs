import {createRunmask} from '../runmask.mjs'
import {processData} from './bridge.mjs'
async function load(url){
  const response=await fetch(url)
  if(!response.ok)throw Error('Cannot load the library')
  return response.arrayBuffer()
}

export async function execute(input,read=load){
  const bytes=await read(new URL('../runmask.wasm',import.meta.url))
  const api=await createRunmask(bytes)
  const pairs=processData(api,JSON.parse(input.doc))
  if(!pairs.length)throw Error('Supply at least one mask pair.')
  const scored=pairs.filter(p=>p.union>0)
  const sum=key=>scored.reduce((a,b)=>a+b[key],0)
  const micro=scored.length?sum('intersection')/sum('union'):null
  const macro=scored.length?sum('iou')/scored.length:null
  const flagged=scored.filter(p=>p.iou<input.min).map(p=>p.id)
  const fmt=x=>x===null?'—':x.toFixed(4)
  const rows=[...pairs].sort((a,b)=>(a.iou??2)-(b.iou??2)).map(x=>({
    id:x.id,iou:fmt(x.iou),dice:fmt(x.dice),status:x.iou===null?'empty':x.iou<input.min?'review':'pass'
  }))
  return {stats:{'Pixel IoU':fmt(micro),'Mean IoU':fmt(macro),Flagged:flagged.length},rows,
    report:{pairs,micro,macro,flagged,threshold:input.min},message:'Pixel IoU divides total intersection by total union. Mean IoU weights each nonempty pair equally.'}
}
