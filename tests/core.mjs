import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {parse,solve,svg,csv} from '../engine.mjs'
import * as cases from '../cases.mjs'
const {demo,blocked}=cases
const sheet=(...grid)=>({pitch:1,grid})
let rejected=0,rotations=0,paths=0
function rejects(fn){assert.throws(fn);rejected++}
for(const input of [null,{},[],{...demo,extra:1},...['2',0,21,1.01].map(pitch=>({...demo,pitch})),
  sheet(),sheet(''),sheet('..','.'),sheet(' '.repeat(3)),sheet('1'),sheet('0'),sheet('#\n'),
  sheet('x'),sheet('..💠'),sheet('.'.repeat(33)),sheet(...Array(9).fill('.........'))])
  rejects(()=>solve(input))
for(const r of [0,1,'','01','0','+1','1.0','1e0','2705','1'.repeat(79)])rejects(()=>solve(demo,r))
for(const text of ['{"a":5,"\\u0061":1}','[{"d":1,"d":3}]','-0','1.0','1e-400','9007199254740993','{"input":{},"cost":1e-400}'])
  rejects(()=>parse(text))
const no=solve(blocked)
assert.equal(no.mask,null);assert.equal(no.count,'0')
assert(no.cells.every(c=>!c.solid&&!c.open&&c.uses==='0'))
rejects(()=>svg(no));rejects(()=>solve(blocked,'2'))
assert.equal(solve(sheet('#')).loops.length,0)
assert.deepEqual(solve(sheet('!')).loops,[[[1,1],[2,1],[2,2],[1,2]]])
assert.equal(solve(demo).count,'2704')
function turn(grid){return Array.from(grid[0],(_,i)=>grid.map(r=>r[i]).reverse().join(''))}
for(const d of [...Object.values(cases),sheet('2!!','9##','.!.')]){
  let {grid,pitch}=d
  let r=solve(d)
  for(let a=0;a<4;a++){
    if(r.mask){
      const s=svg(r)
      assert(s.includes('width="'+(grid[0].length+2)*pitch+'mm" height="'+(grid.length+2)*pitch+'mm"'))
      assert(Math.abs(Number(s.match(/stroke-width="([\d.]+)"/)[1])*pitch-.15)<1e-9)
      const shapes=Array.from(s.matchAll(/<path d="M([L\d ]+) Z"\/>/g),m=>
        m[1].split(' L').map(p=>p.split(' ').map(Number)))
      assert.deepEqual(shapes,r.loops)
      paths+=shapes.length
    }
    assert.equal(csv(r).trim().split('\n').length,r.cells.length+1)
    const next=solve({grid:turn(grid),pitch})
    assert.deepEqual([next.cost,next.added,next.count],[r.cost,r.added,r.count])
    r.cells.forEach((c,i)=>assert.deepEqual(c,next.cells[(i%grid[0].length)*grid.length+grid.length-1-Math.floor(i/grid[0].length)]))
    grid=next.input.grid;r=next;rotations++
  }
}
for(const [op,input] of [['-',Buffer.of(255)],['-',Buffer.alloc(2**24+1,32)],['--batch',JSON.stringify(Array(101).fill({input:demo}))],
  ['--verify',JSON.stringify(solve(sheet('#'))).replace('"cost":0','"cost":1e-400')],['--svg',JSON.stringify(blocked)]]){
  const r=spawnSync(process.execPath,['cli.mjs',op],{input})
  assert.equal(r.status,1);assert.equal(r.stdout.length,0);assert(r.stderr.length);rejected++
}
// Exercise near-capacity frontiers in a different scan direction.
const seed=30123
let state=seed
function cell(){
  state=(Math.imul(state,1664525)+1013904223)>>>0
  return '###......23!9.'[Math.floor(state*14/2**32)]
}
let tied=0,blockedLarge=0
for(let i=0;i<310;i++){
  const grid=Array.from({length:8+i%25},()=>Array.from({length:8},cell).join(''))
  const a=solve(sheet(...grid)),b=solve(sheet(...turn(turn(grid))))
  if(a.count==='0')blockedLarge++
  if(BigInt(a.count)>1n)tied++
  assert.deepEqual([a.cost,a.added,a.count,a.cells],[b.cost,b.added,b.count,b.cells.reverse()])
}
console.log(JSON.stringify({rejected,rotations,paths,halfTurns:310,seed,tied,blockedLarge}))
