export function processData(api,pairs){
  if(!Array.isArray(pairs)||pairs.length>10000)throw RangeError('Expected up to 10000 pairs')
  const seen=new Set()
  return pairs.map(({id,size,reference,prediction})=>{
    if(typeof id!=='string'||!id||seen.has(id))throw Error('Expected unique nonempty IDs')
    seen.add(id)
    if(!Array.isArray(size)||size.length!==2||!size.every(x=>Number.isInteger(x)&&x>0)||size[0]*size[1]>8000000)
      throw RangeError('Invalid mask size')
    function parse(x){
      if(typeof x==='string')return api.expand(x,...size)
      if(!Array.isArray(x)||!x.every(v=>Number.isInteger(v)&&v>=0&&v<=size[0]*size[1]))
        throw TypeError('Invalid run length')
      return Uint32Array.from(x)
    }
    const a=parse(reference),b=parse(prediction)
    const [intersection,union]=api.overlap(a,b,...size)
    const describe=counts=>({area:api.area(counts,...size),box:[...api.bounds(counts,...size)]})
    return {id,reference:describe(a),prediction:describe(b),intersection,union,
      iou:union?intersection/union:null,dice:union?2*intersection/(union+intersection):null}
  })
}
