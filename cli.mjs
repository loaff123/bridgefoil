import {openSync,readSync,closeSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {solve,csv,svg,parse} from './engine.mjs'
import {demo} from './cases.mjs'

function read(path){
  const fd=path&&path!=='-'?openSync(path,'r'):0
  try{
    const b=Buffer.alloc(2**24+1)
    let size=0
    while(size<b.length){
      const n=readSync(fd,b,size,b.length-size)
      if(!n)break
      size+=n
    }
    if(size===b.length)throw Error('Input exceeds 16 MiB')
    return parse(new TextDecoder('utf8',{fatal:true}).decode(b.subarray(0,size)))
  }finally{if(fd!==0)closeSync(fd)}
}

try{
  const [op,file,...extra]=process.argv.slice(2)
  if(extra.length||file!==undefined&&!['--csv','--verify','--svg','--rank'].includes(op))
    throw Error('See --help')
  const show=x=>console.log(JSON.stringify(x))
  if(op==='--help')console.log(`Bridgefoil · 模板连接桥
node cli.mjs                 BOOK example / 示例
node cli.mjs --example       Example input / 示例输入
node cli.mjs file.json       Plan a sheet / 修复
node cli.mjs --rank 2 < file.json   Select by rank / 选择编号
node cli.mjs --csv file.json   Cell audit / 逐格代价
node cli.mjs --svg file.json   Opening outlines / 开孔轮廓
node cli.mjs --verify report.json   Replay / 重算核对
Use - for stdin / 用 - 从标准输入读取
node cli.mjs --batch < list.json   Up to 100 requests / 最多 100 组`)
  else if(op==='--batch'){
    const list=read()
    if(!Array.isArray(list)||list.length>100)throw Error('Up to 100 requests')
    show(list.map(r=>solve(r.input,r.rank)))
  }else if(op==='--verify'){
    const report=read(file)
    if(!isDeepStrictEqual(report,solve(report.input,report.rank)))throw Error('Report differs from replay')
    console.log('Verified')
  }else if(op==='--rank'){
    if(!file)throw Error('Missing rank')
    show(solve(read(),file))
  }else if(op==='--example')show(demo)
  else if(op==='--svg'||op==='--csv'){
    const raw=read(file)
    const r=Object.hasOwn(raw,'input')?solve(raw.input,raw.rank):solve(raw)
    process.stdout.write(op==='--svg'?svg(r):csv(r))
  }else if(!op){
    const {cost,added,count,mask}=solve(demo)
    console.log(JSON.stringify({cost,added,count,mask},null,2))
  }else show(solve(read(op)))
}catch(e){console.error(e.message);process.exitCode=1}
