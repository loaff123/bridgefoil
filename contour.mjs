// Walk directed aperture edges clockwise in screen coordinates.
// No alternating 2×2 block means every boundary vertex has one successor.
export function trace(mask){
  const stride=mask[0].length+3,edges=new Map()
  function add(a,b){
    if(edges.has(a))throw Error('Branched outline')
    edges.set(a,b)
  }
  mask.forEach((row,y)=>{
    for(let x=0;x<row.length;x++)if(row[x]==='.'){
      const k=(y+1)*stride+x+1
      if(mask[y-1]?.[x]!=='.')add(k,k+1)
      if(row[x+1]!=='.')add(k+1,k+1+stride)
      if(mask[y+1]?.[x]!=='.')add(k+1+stride,k+stride)
      if(row[x-1]!=='.')add(k+stride,k)
    }
  })
  const loops=[]
  while(edges.size){
    const first=edges.keys().next().value,walk=[]
    let k=first
    do{
      walk.push(k)
      const next=edges.get(k)
      if(next===undefined)throw Error('Open outline')
      edges.delete(k)
      k=next
    }while(k!==first)
    const n=walk.length
    loops.push(walk.filter((v,i)=>2*v!==walk[(i+1)%n]+walk[(i+n-1)%n])
      .map(v=>[v%stride,Math.floor(v/stride)]))
  }
  return loops
}

export function svg({input:{pitch,grid},loops,mask}){
  if(!mask)throw Error('No feasible sheet')
  const w=grid[0].length+2,h=grid.length+2
  const paths=loops.map(loop=>'  <path d="M'+loop.map(([x,y])=>x+' '+y).join(' L')+' Z"/>')
  return ['<svg xmlns="http://www.w3.org/2000/svg" width="'+pitch*w+'mm" height="'+pitch*h+
    'mm" viewBox="0 0 '+w+' '+h+'">',
    '  <title>Bridgefoil | opening contours only</title>',
    '<g fill="none" stroke="#000" stroke-width="'+ +(0.15/pitch).toPrecision(10)+'">',
    ...paths,'</g>','</svg>',''].join('\n')
}
