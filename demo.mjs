import {createRunmask} from './runmask.mjs'
const get = id => document.getElementById(id)
const ctx = document.querySelector('.figure canvas').getContext('2d')
const w = 120, h = 40
function mask(offset, ring) {
  return Uint8Array.from({length:w*h}, (_,i) => {
    const d = Math.hypot(i%w - 60 - offset, Math.floor(i/w) - 20)
    return d < 16 && (!ring || d >= 10) ? 1 : 0
  })
}
try {
  const lib = await createRunmask()
  const a = mask(0,false)
  const left = lib.encode(a,h,w)
  function paint() {
    const delta = Number(get('amount').value)
    const right = lib.encode(mask(delta,get('shape').checked),h,w)
    const b = lib.decode(right,h,w)
    const [intersection,union] = lib.overlap(left,right,h,w)
    const colors = ['#31191b','#ff944d','#f53b34','#fff0c7']
    ctx.clearRect(0,0,w*9,h*9)
    for(let i=0;i<a.length;i++) {
      ctx.fillStyle=colors[a[i]+2*b[i]]
      ctx.fillRect(i%w*9,Math.floor(i/w)*9,8,8)
    }
    get('value').textContent = delta + ' px'
    get('m0').textContent = intersection
    get('m1').textContent = union
    get('m2').textContent = (intersection/union).toFixed(3)
    get('status').textContent = 'Mask A in orange, B in red, overlap in cream. B covers ' +
      lib.area(right,h,w) + ' pixels in ' + right.length + ' alternating counts.'
  }
  for(const el of [get('amount'),get('shape')]) { el.disabled=false; el.oninput=paint }
  const centerBtn = get('center')
  centerBtn.disabled = false
  centerBtn.onclick = () => { get('amount').value = '0'; paint() }
  paint()
} catch {
  get('status').textContent='The module could not load. Serve the web directory over HTTP and reload.'
}
