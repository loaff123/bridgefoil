import {solve} from '../engine.mjs'
import * as examples from '../cases.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {cpus,arch,platform,release} from 'node:os'

const weight=c=>c==='#'?0:c==='!'?Infinity:c==='.'?1:+c
function geometry({grid}){
  const w=grid[0].length,n=w*grid.length
  const cells=Array.from({length:n},(_,i)=>i)
  const adj=cells.map(i=>[i>=w?i-w:-1,i+w<n?i+w:-1,i%w?i-1:-1,(i+1)%w?i+1:-1].filter(j=>j>=0))
  const border=cells.filter(i=>adj[i].length<4)
  const squares=cells.filter(i=>i+w+1<n&&(i+1)%w).map(i=>[i,i+1,i+w,i+w+1])
  return {cells,adj,border,squares}
}
function connected({border,adj},solid){
  const seen=new Set(border.filter(i=>solid[i]))
  for(const i of seen)for(const j of adj[i])if(solid[j])seen.add(j)
  return seen
}
const pinch=(s,[a,b,c,d])=>s[a]===s[d]&&s[b]===s[c]&&s[a]!==s[b]
function greedy(d){
  const geom=geometry(d),{cells,adj,border,squares}=geom
  const costs=[...d.grid.join('')].map(weight),solid=costs.map(c=>!c)
  const step=costs.map(c=>c===0?0:c*(cells.length+1)+1)
  // Dijkstra from the outside. Each pass joins the cheapest detached island.
  for(;;){
    const seen=connected(geom,solid)
    if(!cells.some(i=>solid[i]&&!seen.has(i)))break
    const dist=cells.map(()=>Infinity),via=[],done=[]
    for(const i of border)dist[i]=step[i]
    for(;;){
      let i=-1
      for(const j of cells)if(!done[j]&&dist[j]<(dist[i]??Infinity))i=j
      if(i===-1)return null
      if(solid[i]&&!seen.has(i)){
        for(let k=i;k!=null;k=via[k]){solid[k]=true;step[k]=0}
        break
      }
      done[i]=true
      for(const j of adj[i])if(dist[i]+step[j]<dist[j]){
        dist[j]=dist[i]+step[j];via[j]=i
      }
    }
  }
  for(;;){
    const bad=squares.find(q=>pinch(solid,q))
    if(!bad)return solid
    const i=bad.filter(i=>!solid[i]).sort((a,b)=>costs[a]-costs[b])[0]
    if(!Number.isFinite(costs[i]))return null
    solid[i]=true
  }
}
function audit(d,solid){
  if(!solid)return null
  const geom=geometry(d),seen=connected(geom,solid),src=d.grid.join('')
  assert(!geom.squares.some(q=>pinch(solid,q)))
  let cost=0,added=0
  for(const i of geom.cells){
    if(!solid[i])assert.notEqual(src[i],'#')
    else{
      assert(seen.has(i))
      assert.notEqual(src[i],'!')
      if(src[i]!=='#'){cost+=weight(src[i]);added++}
    }
  }
  return [cost,added]
}
const seed=87457
let state=seed
function make(h,w){
  const pick=()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return '###......23!9.'[Math.floor(state*14/2**32)]
  }
  return {pitch:5,grid:Array.from({length:h},()=>Array.from({length:w},pick).join(''))}
}
const bits=r=>r.mask?[...r.mask.join('')].map(c=>c==='#'):null
const model=d=>solve({...d,grid:d.grid.map(row=>row.replace(/[2-9]/g,'.'))})
const totals=()=>({tie:0,costLoss:0,areaLossOnly:0,noPlan:0,excessCost:0})
const results={seed,designs:240,blocked:0,greedy:totals(),uniform:totals(),examples:{},firstFailures:{}}
const samples=Array.from({length:240},()=>make(7,10))
const times={exact:[],greedy:[],uniform:[]}
function compare(d,key){
  const pairs={}
  for(const [name,fn] of Object.entries({exact:solve,greedy,uniform:model})){
    const t=performance.now(),r=fn(d)
    if(!key)times[name].push(performance.now()-t)
    pairs[name]=audit(d,name==='greedy'?r:bits(r))
    if(name==='exact')assert.deepEqual(pairs[name],r.mask?[r.cost,r.added]:null)
  }
  if(key){results.examples[key]=pairs;return}
  const opt=pairs.exact
  if(!opt){
    assert(!pairs.greedy&&!pairs.uniform);results.blocked++;return
  }
  assert(pairs.uniform)
  for(const name of ['greedy','uniform']){
    const v=pairs[name],stats=results[name]
    assert(!v||v[0]>opt[0]||v[0]===opt[0]&&v[1]>=opt[1])
    const kind=!v?'noPlan':v[0]>opt[0]?'costLoss':v[1]>opt[1]?'areaLossOnly':'tie'
    stats[kind]++
    if(v)stats.excessCost+=v[0]-opt[0]
    if(kind!=='tie')results.firstFailures[name+'_'+kind]??={input:d,pairs}
  }
}
const product={pitch:1,grid:Array.from({length:32},(_,y)=>y===31?'########':y%2?'.#.#.#.#':'!.!#!.!#')}
const stress=[{pitch:3,grid:Array(32).fill('........')},make(32,8),product]
const ms=[]
for(let i=0;i<30;i++){
  const t=performance.now(),r=solve(stress[i%3])
  JSON.stringify(r)
  ms.push(performance.now()-t)
  assert(r.mask)
  assert.deepEqual(audit(stress[i%3],bits(r)),[r.cost,r.added])
}
for(const [name,d] of Object.entries(examples))compare(d,name)
for(const d of samples)compare(d)
assert(results.greedy.costLoss>0&&results.uniform.costLoss>0)
writeFileSync('dist/baseline.json',JSON.stringify(results,null,2)+'\n')
const peakMiB=process.resourceUsage().maxRSS/1024,p95=ms.toSorted((a,b)=>a-b)[28]
console.log(JSON.stringify({node:process.version,platform:platform(),kernel:release(),arch:arch(),
  cpu:cpus()[0].model,p95,peakMiB,ms,stress,comparisonMs:times},null,2))
assert(p95<1000&&peakMiB<400)
