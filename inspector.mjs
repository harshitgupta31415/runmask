import {createRunmask} from './runmask.mjs'
const el = id => document.getElementById(id)
const text = el('annotation')
const output = el('decoded')
const info = el('report')
const limit = 2_000_000
const sample = {size:[2,3], counts:'021O1'}
const lib = await createRunmask()

function inspect(annotation, rewrite = false) {
  const {size,counts} = annotation
  if (!Array.isArray(size) || size.length !== 2 ||
      !size.every(n=>Number.isSafeInteger(n) && n>0) || size[0]*size[1]>limit)
    throw Error('Use size [height, width] with up to two million pixels.')
  const [h,w] = size
  let runs
  if (typeof counts === 'string') runs = lib.expand(counts,h,w)
  else {
    if (!Array.isArray(counts) || counts.length>h*w+1 ||
        !counts.every(n=>Number.isInteger(n) && n>=0 && n<=h*w))
      throw Error('Counts must be a COCO string or an array of nonnegative integers.')
    runs = Uint32Array.from(counts)
  }
  const bytes = lib.decode(runs,h,w)
  const bounds = lib.bounds(runs,h,w)
  const pixels = new ImageData(w,h)
  for (let i=0; i<bytes.length; i++) {
    const j=i*4
    pixels.data[j] = bytes[i]?255:37
    pixels.data[j+1] = bytes[i]?105:11
    pixels.data[j+2] = bytes[i]?70:16
    pixels.data[j+3] = 255
  }
  output.width=w
  output.height=h
  output.getContext('2d').putImageData(pixels,0,0)
  const encoded = lib.compress(runs,h,w)
  info.textContent = lib.area(runs,h,w)+' foreground pixels · '+runs.length+' counts · box ['+bounds.join(', ')+']'
  if (rewrite) text.value=JSON.stringify({size,counts:encoded})
  el('convert').textContent = typeof counts==='string' || rewrite ? 'Show integer runs' : 'Show compressed string'
  return {size,counts:typeof counts==='string' ? Array.from(runs) : encoded}
}
function guarded(fn) {
  try { fn() } catch(error) {
    output.width=output.width
    info.textContent = 'Cannot decode. '+error.message
  }
}
function parse() {
  if (text.value.length>2_000_000) throw Error('Use a JSON sample under 2 million characters.')
  return JSON.parse(text.value)
}
el('decode').onclick=()=>guarded(()=>inspect(parse()))
el('convert').onclick=()=>guarded(()=>{
  const value=JSON.stringify(inspect(parse()))
  if(value.length>2_000_000) throw Error('Converted JSON is too large for this demo.')
  text.value=value
  inspect(parse())
})
el('reset').onclick=()=>guarded(()=>inspect(sample,true))
function capture() {
  const ref=el('volume')
  const temp=document.createElement('canvas')
  temp.width=225
  temp.height=200
  const c=temp.getContext('2d')
  c.drawImage(ref,0,0,temp.width,temp.height)
  const rgba=c.getImageData(0,0,temp.width,temp.height).data
  const mask=Uint8Array.from({length:temp.width*temp.height},(_,i)=>rgba[4*i+3]>=128?1:0)
  if(!mask.some(Boolean))throw Error('Wait for the butterfly to load and try again.')
  const counts=lib.encode(mask,temp.height,temp.width)
  inspect({size:[temp.height,temp.width],counts:lib.compress(counts,temp.height,temp.width)},true)
}
el('capture').onclick=()=>guarded(capture)
el('hero-capture').onclick=()=>guarded(capture)
for (const button of document.querySelectorAll('[data-codec]')) button.disabled=false
guarded(()=>inspect(sample,true))
