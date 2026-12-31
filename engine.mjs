import {trace} from './contour.mjs'
export {svg} from './contour.mjs'
export {parse} from './parse.mjs'

function validate(input){
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||
     Object.keys(input).length!==2||!Object.hasOwn(input,'pitch')||!Object.hasOwn(input,'grid'))
    throw Error('Expected grid and pitch')
  const {grid,pitch}=input
  if(!Number.isInteger(pitch)||pitch<1||pitch>20)throw Error('Pitch must be 1–20 mm')
  if(!Array.isArray(grid)||grid.length<1||grid.length>32||
    !Array.from(grid).every(r=>typeof r==='string'&&r.length===grid[0].length&&
      r.length>0&&r.length<=32&&!/[^#!.2-9]/.test(r))||Math.min(grid.length,grid[0].length)>8)
    throw Error('Use a rectangular grid up to 8 × 32 either way, with # . ! and 2–9')
}

const NW=1<<24
// Slots hold the last decision in each column. Zero = aperture, one = frame,
// other labels are components that still need a connection to the frame.
// At most five solid runs can intersect the stepped frontier at width 8.
function step(key,w,x,solid){
  const above=(key>>>(3*x))&7,left=x?(key>>>(3*x-3))&7:1
  const corner=!x||!!(key&NW)
  if(!!left===!!above&&corner===solid&&!!left!==solid)return -1
  let slots=key&(NW-1)
  const label=solid?(x===0||x===w-1?1:left||above||7):0
  slots=(slots&~(7<<(3*x)))|(label<<(3*x))
  const anchor=solid&&(label===1||left===1||above===1)
  const joint=anchor?1:label
  let out=above&&x<w-1?NW:0,seen=0,next=2,live=above<2||solid
  for(let k=0;k<w;k++){
    let z=(slots>>>(k*3))&7
    if(!z)continue
    if(z===above)live=true
    if(solid&&(z===left||z===above||z===label))z=joint
    if(z>1){
      const old=(seen>>>(3*z))&7
      if(!old)seen|=next++<<(3*z)
      z=old||next-1
    }
    out|=z<<(3*k)
  }
  // Dropping the last contact of an unanchored component strands it forever.
  return live?out:-1
}

// Compile the finite automaton once per width. Closing the last row needs
// no special transition. Every component still visible touches the bottom frame.
const machines=new Map()
function machine(w){
  if(machines.has(w))return machines.get(w)
  const states=Array.from({length:w},()=>({keys:[],ids:new Map(),arcs:[]}))
  function intern(stage,key){
    if(key<0)return -1
    if(!stage.ids.has(key)){
      stage.ids.set(key,stage.keys.length)
      stage.keys.push(key)
    }
    return stage.ids.get(key)
  }
  intern(states[0],((1<<(3*w))-1)/7)
  for(let x=0;;x=(x+1)%w){
    const {keys,arcs}=states[x]
    if(x===0&&arcs.length===2*keys.length)break
    const next=states[(x+1)%w]
    for(let k=arcs.length/2;k<keys.length;k++){
      arcs.push(intern(next,step(keys[k],w,x,false)),intern(next,step(keys[k],w,x,true)))
    }
  }
  const tables=states.map(s=>Int32Array.from(s.arcs))
  machines.set(w,tables)
  return tables
}
const INF=1<<28
const price=c=>c==='#'?0:c==='.'?1:Number(c)
export function solve(input,rank='1'){
  validate(input)
  if(typeof rank!=='string'||rank.length>78||!/^[1-9][0-9]*$/.test(rank))throw Error('Rank must be a positive integer string')
  const {grid}=input,h0=grid.length,w0=grid[0].length,N=h0*w0
  const w=Math.min(w0,h0),transpose=w0>h0
  const index=i=>transpose?(i%w)*w0+Math.floor(i/w):i
  const symbols=[...grid.join('')]
  // A difference of one cost unit outweighs all secondary area differences.
  const base=N+1
  const pair=v=>v<INF?[Math.floor(v/base),v%base]:null
  const tables=machine(w)
  const layers=Array.from({length:N},(_,i)=>{
    const c=symbols[index(i)],edges=tables[i%w]
    return {edges,lo:c==='#'?1:0,hi:c==='!'?0:1,
      weight:c==='#'||c==='!'?0:price(c)*base+1,
      suffix:new Int32Array(edges.length/2).fill(INF),ways:new Map()}
  })
  layers.push({suffix:new Int32Array(tables[0].length/2)})
  // Minimum remaining loss from each state. Unreachable prefixes are
  // harmless here. INF exceeds the greatest possible score, 592384.
  for(let i=N-1;i>=0;i--){
    const {edges,lo,hi,weight,suffix}=layers[i],next=layers[i+1].suffix
    for(let k=0;k<suffix.length;k++){
      for(let a=lo;a<=hi;a++){
        const q=edges[k*2+a]
        if(q>=0)suffix[k]=Math.min(suffix[k],next[q]+weight*a)
      }
    }
  }
  const optimum=layers[0].suffix[0]
  // Only optimal continuations need arbitrary-precision counts.
  function ways(i,k){
    if(i===N)return 1n
    const {edges,lo,hi,weight,suffix,ways:memo}=layers[i]
    if(memo.has(k))return memo.get(k)
    let n=0n
    for(let a=lo;a<=hi;a++){
      const q=edges[k*2+a]
      if(q>=0&&layers[i+1].suffix[q]+a*weight===suffix[k])n+=ways(i+1,q)
    }
    memo.set(k,n)
    return n
  }
  const count=optimum===INF?0n:ways(0,0)
  let r=BigInt(rank)
  if(r>count&&r!==1n)throw Error('Rank exceeds the number of layouts')
  const cells=Array(N)
  const result={input:structuredClone(input),count:String(count),rank,cost:null,added:null,mask:null,cells,loops:[]}
  if(!count){
    for(let i=0;i<N;i++)cells[i]={open:null,solid:null,uses:'0'}
    return result
  }
  // Conditional bests need ALL reachable prefixes, even non-optimal ones.
  // Prefix multiplicities are needed only on globally optimal paths.
  let f=new Int32Array(tables[0].length/2).fill(INF),prefix=new Map([[0,1n]])
  f[0]=0
  let selected=0
  const out=Array(N)
  for(let i=0;i<N;i++){
    const {edges,lo,hi,weight,suffix}=layers[i],next=layers[i+1].suffix
    const g=new Int32Array(next.length).fill(INF),forward=new Map()
    const best=[INF,INF]
    let uses=0n
    for(let k=0;k<f.length;k++){
      if(f[k]===INF)continue
      for(let a=lo;a<=hi;a++){
        const q=edges[k*2+a]
        if(q<0)continue
        const cost=f[k]+a*weight,v=cost+next[q]
        best[a]=Math.min(best[a],v)
        if(cost<g[q])g[q]=cost
        if(v===optimum){
          const n=prefix.get(k)
          forward.set(q,(forward.get(q)??0n)+n)
          if(a)uses+=n*ways(i+1,q)
        }
      }
    }
    cells[index(i)]={open:pair(best[0]),solid:pair(best[1]),uses:String(uses)}
    f=g;prefix=forward
    const open=edges[2*selected],solid=edges[2*selected+1]
    const block=lo===0&&open>=0&&next[open]===suffix[selected]?ways(i+1,open):0n
    if(r<=block){out[index(i)]='.';selected=open}
    else{
      r-=block
      if(!hi||solid<0||next[solid]+weight!==suffix[selected]||r>ways(i+1,solid))
        throw Error('Invalid rank traversal')
      out[index(i)]='#';selected=solid
    }
  }
  const mask=grid.map((_,y)=>out.slice(y*w0,(y+1)*w0).join(''))
  const [cost,added]=pair(optimum)
  return {...result,cost,added,mask,loops:trace(mask)}
}

export function csv({input,mask,cells}){
  const w=input.grid[0].length
  return ['row_1,col_1,original,final,open_cost,open_added,solid_cost,solid_added,solid_optima',
    ...cells.map(({open,solid,uses},i)=>{
      const x=i%w,y=Math.floor(i/w)
      return [y+1,x+1,input.grid[y][x],mask?.[y][x],...(open??['','']),...(solid??['','']),uses].join(',')
    })].join('\n')+'\n'
}
