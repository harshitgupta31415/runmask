// Typed-array adapter for the same Blood exports used by native callers.
export async function createRunmask(source = new URL('./runmask.wasm', import.meta.url)) {
  if (source instanceof URL || typeof source === 'string') {
    const response = await fetch(source)
    if (!response.ok) throw Error('Failed to load Runmask: ' + response.status)
    source = await response.arrayBuffer()
  }
  const wasm = await WebAssembly.instantiate(source)
  const e = (wasm.instance ?? wasm).exports
  e.__wasm_call_ctors?.()

  function positive(n) {
    if (!Number.isSafeInteger(n) || n < 1 || n > 0xffffffff) throw RangeError('Expected a positive uint32')
    return n
  }

  // All slices start on aligned boundaries. Copy results before releasing the block.
  function call(inputs, Type, capacity, run) {
    const aligned = n => Math.ceil(n / 16) * 16
    const size = inputs.reduce((n, a) => n + aligned(a.byteLength), aligned(capacity * Type.BYTES_PER_ELEMENT))
    if (size > 128 * 1024 * 1024) throw RangeError('Browser adapter limit is 128 MiB per call')
    const bytes = Math.max(16, size)
    const base = e.blood_alloc(bytes, 16)
    if (!base) throw RangeError('Insufficient WebAssembly memory')
    try {
      let ptr = base
      const args = []
      for (const input of inputs) {
        new Uint8Array(e.memory.buffer, ptr, input.byteLength).set(
          new Uint8Array(input.buffer, input.byteOffset, input.byteLength))
        args.push(ptr, input.length)
        ptr += aligned(input.byteLength)
      }
      const length = run(args, ptr, capacity)
      if (length < 0 || length > capacity) throw RangeError('Invalid runmask input')
      return new Type(e.memory.buffer, ptr, length).slice()
    } finally {
      e.blood_free(base, bytes)
    }
  }

  function shape(h, w) {
    const n = positive(h) * positive(w)
    if (n > 2147483646) throw RangeError('Mask is too large')
    return n
  }
  function runs(counts) {
    if (!(counts instanceof Uint32Array) || !counts.length) throw TypeError('Expected nonempty Uint32Array')
    return counts
  }
  return {
    encode(mask, h, w) {
      const n = shape(h, w)
      if (!(mask instanceof Uint8Array) || mask.length !== n) throw TypeError('Expected h × w bytes')
      return call([mask], Uint32Array, n + 1, (args, dst, cap) => {
        const used = e.rm_encode(...args, h, w, dst, cap)
        return used > 0 ? used : -1
      })
    },
    decode(counts, h, w) {
      const n = shape(h, w)
      return call([runs(counts)], Uint8Array, n, (args, dst, cap) =>
        e.rm_decode(...args, h, w, dst, cap) === 1 ? n : -1)
    },
    area(counts, h, w) {
      shape(h, w)
      let result
      call([runs(counts)], Uint8Array, 0, args => {
        result = e.rm_area(...args, h, w)
        return result < 0 ? -1 : 0
      })
      return result
    },
    bounds(counts, h, w) {
      shape(h,w)
      return call([runs(counts)], Uint32Array, 4, (args,dst,cap) =>
        e.rm_bounds(...args,h,w,dst,cap) === 1 ? 4 : -1)
    },
    compress(counts,h,w) {
      shape(h,w)
      const bytes = call([runs(counts)],Uint8Array,counts.length*7,(args,dst,cap) => {
        const used = e.rm_compress(...args,h,w,dst,cap)
        return used > 0 ? used : -1
      })
      return new TextDecoder().decode(bytes)
    },
    expand(text,h,w) {
      const pixels = shape(h,w)
      if (typeof text !== 'string' || !text.length || text.length > 67108864 || /[^0-o]/.test(text))
        throw TypeError('Expected a COCO counts string (ASCII 48–111)')
      const bytes = new TextEncoder().encode(text)
      return call([bytes],Uint32Array,Math.min(pixels+1,text.length),(args,dst,cap) => {
        const used = e.rm_expand(...args,h,w,dst,cap)
        return used > 0 ? used : -1
      })
    },
    paste(counts,h,w,left,top,canvasHeight,canvasWidth){
      shape(h,w);shape(canvasHeight,canvasWidth)
      if(![left,top].every(Number.isSafeInteger)||left<0||top<0||
         left+w>canvasWidth||top+h>canvasHeight)throw RangeError('Invalid canvas or offset')
      const source=[runs(counts)]
      let size
      const place=(a,p,n)=>e.rm_paste(...a,h,w,left,top,canvasHeight,canvasWidth,p,n)
      call(source,Uint32Array,0,(a,p)=>{
        size=place(a,p,0)
        if(size<=0)throw RangeError('Invalid source mask')
        return 0
      })
      return call(source,Uint32Array,size,place)
    },
    crop(counts,h,w,left,top,width,height){
      shape(h,w)
      if(![left,top,width,height].every(Number.isSafeInteger)||left<0||top<0||
         width<1||height<1||left+width>w||top+height>h)throw RangeError('Invalid crop bounds')
      return call([runs(counts)],Uint32Array,Math.min(counts.length+1,width*height+1),
        (a,p,n)=>e.rm_crop(...a,h,w,left,top,width,height,p,n))
    },
    combine(a,b,h,w,operation='union') {
      const pixels=shape(h,w)
      const mode=['union','intersection','difference','xor'].indexOf(operation)
      if(mode<0)throw TypeError('Unknown mask operation')
      const inputs=[runs(a),runs(b)]
      return call(inputs,Uint32Array,Math.min(pixels+1,a.length+b.length),
        (args,p,n)=>e.rm_combine(...args,h,w,mode,p,n))
    },

    confusion(reference,prediction,h,w){
      const pixels=shape(h,w)
      const [tp,union]=this.overlap(reference,prediction,h,w)
      const truth=this.area(reference,h,w),detected=this.area(prediction,h,w)
      const fp=detected-tp,fn=truth-tp,tn=pixels-union
      return {tp,fp,fn,tn,precision:detected?tp/detected:null,recall:truth?tp/truth:null,
        specificity:tn+fp?tn/(tn+fp):null,accuracy:(tp+tn)/pixels,
        f1:truth+detected?2*tp/(truth+detected):null,iou:union?tp/union:null}
    },
    errors(reference,prediction,h,w){
      return {falsePositives:this.combine(prediction,reference,h,w,'difference'),
        falseNegatives:this.combine(reference,prediction,h,w,'difference')}
    },
    offsetBatch(pairs, canvasHeight, canvasWidth) {
      shape(canvasHeight,canvasWidth)
      if(!Array.isArray(pairs)||pairs.length>100000)
        throw RangeError('Expected at most 100000 pairs')
      const meta=new Uint32Array(10*pairs.length), streams=[]
      let total=0
      for(const pair of pairs){
        if(!Array.isArray(pair)||pair.length!==2)throw TypeError('Expected two masks per pair')
        for(const {counts,height,width,x,y} of pair){
          shape(height,width)
          runs(counts)
          if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||x<0||y<0||
             x+width>canvasWidth||y+height>canvasHeight)
            throw RangeError('Mask outside canvas')
          meta.set([height,width,x,y,counts.length],streams.length*5)
          streams.push(counts)
          total+=counts.length
          if(total>16777216)throw RangeError('Batch exceeds 16 Mi run counts')
        }
      }
      const packed=new Uint32Array(total)
      let at=0
      for(const stream of streams){
        packed.set(stream,at)
        at+=stream.length
      }
      return call([packed,meta],Uint32Array,2*pairs.length,(args,dst,cap)=>
        e.rm_offset_batch(...args,canvasHeight,canvasWidth,dst,cap)===pairs.length?cap:-1)
    },
    overlap(a, b, h, w) {
      shape(h, w)
      return call([runs(a), runs(b)], Uint32Array, 2, (args, dst, cap) =>
        e.rm_overlap(...args, h, w, dst, cap) === 1 ? 2 : -1)
    }
  }
}
