import {parse,solve,csv,svg} from './engine.mjs'
import * as examples from './cases.mjs'

const $=id=>document.getElementById(id)
const set=(id,text)=>{$(id).textContent=text}
const warn=(id,message='')=>{set(id,message);$(id).hidden=!message}
for(let i=2;i<=9;i++){
  const option=new Option('Open · cost '+i,i)
  option.dataset.cn='开孔 · 权重 '+i
  $('tool').add(option)
}
const words=Array.from(document.querySelectorAll('[data-cn]'),e=>[e,e.textContent])
const history=[]
let cn=false,mode='paint',revision=0
const t=(en,zh)=>cn?zh:en
let report=solve(examples.demo),w,h,selected,preset='demo',source=preset
const board=$('grid')

function proof(){
  const {input:{pitch},loops,mask}=report
  const view=$('preview')
  const cut=mode==='cut',art=mode==='original'
  view.setAttribute('aria-label',art?t('Original artwork','原图'):cut?t('Opening outlines','开孔轮廓'):t('Print preview','印迹预览'))
  view.setAttribute('viewBox','0 0 '+(w+2)+' '+(h+2))
  view.style.aspectRatio=(w+2)+' / '+(h+2)
  view.replaceChildren()
  if(art){
    const dots=[]
    report.input.grid.forEach((row,y)=>[...row].forEach((c,x)=>{
      if(c!=='#')dots.push('M'+(x+1)+' '+(y+1)+'h1v1h-1Z')
    }))
    const path=document.createElementNS(view.namespaceURI,'path')
    path.setAttribute('d',dots.join(''))
    path.setAttribute('fill','#143a36')
    view.append(path)
  }else for(const loop of loops){
    const path=document.createElementNS(view.namespaceURI,'path')
    path.setAttribute('d','M'+loop.map(p=>p.join(' ')).join(' L')+' Z')
    path.setAttribute('fill',cut?'none':'#143a36')
    if(cut){
      path.setAttribute('stroke','#933519')
      path.setAttribute('stroke-width','.1')
    }
    view.append(path)
  }
  view.toggleAttribute('hidden',!loops.length&&!art)
  $('noPrint').hidden=!!loops.length||art
  set('noPrint',mask?t('No openings','没有开孔'):t('No feasible sheet','没有可行方案'))
  set('dimensions',(w+2)*pitch+' × '+(h+2)*pitch+t(' mm including frame',' 毫米（含外框）'))
  $('original').setAttribute('aria-pressed',art)
  $('paint').setAttribute('aria-pressed',!cut&&!art)
  $('cut').setAttribute('aria-pressed',cut)
}

function size(){
  const mat=$('mat')
  const available=mat.clientWidth-2*parseFloat(getComputedStyle(mat).paddingLeft)
  const px=Math.floor(Math.min(available/(w+2),410/(h+2)))
  board.style.setProperty('--cell',Math.max(27,Math.min(56,px))+'px')
}
function details(i){
  const y=Math.floor(i/w),x=i%w
  const c=report.input.grid[y][x]
  const kind=c==='#'?'sheet':report.mask?.[y][x]==='#'?'bridge':'ink'
  const pos=t('Row '+(y+1)+' · Col '+(x+1),'第 '+(y+1)+' 行 · 第 '+(x+1)+' 列')
  const type=c==='#'?t('Sheet','实体'):c==='!'?t('Locked open','锁定开孔'):
    (kind==='bridge'?t('Added','新增连接'):t('Opening','开孔'))+t(' · cost ',' · 权重 ')+(c==='.'?1:c)
  return {x,y,c,kind,pos,type}
}
function inspect(i){
  const {pos,type}=details(i)
  const {uses,open,solid}=report.cells[i]
  selected=i
  for(const button of board.children){
    const active=button===board.children[i]
    button.tabIndex=active?0:-1
    button.setAttribute('aria-pressed',active)
  }
  set('cell',pos)
  set('type',type)
  set('uses',report.mask?t('Solid in '+uses+' of '+report.count+' best layouts.',
    '在 '+report.count+' 个最优方案中，有 '+uses+' 个保留此格为实体。'):t('No layout satisfies the constraints.','无方案满足约束。'))
  const pair=p=>p?t('Loss '+p[0]+' · +'+p[1],'损失 '+p[0]+' · 新增 '+p[1]):t('Impossible','不可行')
  set('open',pair(open))
  set('solid',pair(solid))
}
function render(){
  const {input:{grid,pitch},mask,cost,added,count,rank}=report
  w=grid[0].length
  h=grid.length
  $('example').value=source
  $('pitch').value=pitch
  set('size',w+' × '+h)
  set('status',!mask?t('No solution. Try unlocking an opening.','无解。试试解除开孔锁定。'):
    !added?t('Already connected with no corner conflicts.','已经连通，无对角冲突。'):
    t('Connected sheet · Layout '+rank,'模板已连通 · 方案 '+rank))
  $('status').classList.toggle('warn',!mask)
  set('cost',cost??'—')
  set('added',added??'—')
  set('count',count)
  $('rank').value=mask?rank:''
  $('rank').disabled=$('go').disabled=!mask
  $('prev').disabled=rank==='1'
  $('next').disabled=!mask||rank===count
  $('svg').disabled=!mask||!report.loops.length
  $('undo').disabled=!history.length
  warn('rankError')
  warn('notice')
  warn('loaded')
  proof()
  size()
  board.style.gridTemplateColumns='repeat('+w+',var(--cell))'
  if(board.children.length!==w*h){
    board.replaceChildren(...report.cells.map((_,i)=>{
      const b=document.createElement('button')
      b.dataset.index=i
      return b
    }))
  }
  for(let i=0;i<w*h;i++){
    const {c,pos,type,kind}=details(i)
    const b=board.children[i]
    b.className='cell '+kind
    b.textContent=c==='#'||c==='.'?'':c
    b.setAttribute('aria-label',pos+' · '+type)
  }
  if(selected===undefined){
    selected=Math.max(0,Array.from(board.children).findIndex(b=>b.classList.contains('bridge')))
    $('mat').scrollTo(0,0)
  }
  inspect(selected)
}

function change(next,name='custom',index,base=preset){
  history.push({report,preset,source,selected})
  if(history.length>50)history.shift()
  report=next
  source=name
  preset=base
  selected=index
  revision++
  render()
}
$('undo').onclick=()=>{
  if(!history.length)return
  ;({report,preset,source,selected}=history.pop())
  revision++
  render()
}
$('example').onchange=e=>{
  const key=e.target.value
  $('tool').value='inspect'
  change(solve(examples[key]),key,undefined,key)
}
$('reset').onclick=()=>{
  $('tool').value='inspect'
  change(solve(examples[preset]),preset)
}
board.onclick=e=>{
  if(!e.target.matches('.cell'))return
  const i=Number(e.target.dataset.index)
  const {x,y,c}=details(i),tool=$('tool').value
  if(tool==='inspect'||tool===c)return inspect(i)
  const {grid,pitch}=structuredClone(report.input)
  grid[y]=grid[y].slice(0,x)+tool+grid[y].slice(x+1)
  change(solve({grid,pitch}),'custom',i)
}
board.onkeydown=e=>{
  if(e.altKey||e.metaKey||!e.target.matches('.cell'))return
  const i=Number(e.target.dataset.index),x=i%w,y=Math.floor(i/w)
  const dest={
    ArrowLeft:i-Number(x>0),ArrowRight:i+Number(x<w-1),
    ArrowUp:y?i-w:i,ArrowDown:y<h-1?i+w:i,
    Home:e.ctrlKey?0:i-x,End:e.ctrlKey?w*h-1:i-x+w-1
  }[e.key]
  if(dest===undefined)return
  e.preventDefault()
  inspect(dest)
  board.children[dest].focus()
}
function jump(rank){
  try{
    report=solve(report.input,rank)
    revision++
    render()
  }catch{
    warn('rankError',t('Enter a layout number from 1 to ','请输入方案序号，范围为 1 到 ')+report.count)
  }
}
$('prev').onclick=()=>jump(String(BigInt(report.rank)-1n))
$('next').onclick=()=>jump(String(BigInt(report.rank)+1n))
$('paging').onsubmit=e=>{e.preventDefault();jump($('rank').value)}
$('scaling').onsubmit=e=>{
  e.preventDefault()
  const pitch=$('pitch').valueAsNumber
  if(pitch!==report.input.pitch)
    change(solve({...report.input,pitch},report.rank),'custom',selected)
}
for(const id of ['paint','cut','original'])$(id).onclick=()=>{mode=id;proof()}
$('lang').onclick=()=>{
  cn=!cn
  document.documentElement.lang=t('en','zh-CN')
  document.title='Bridgefoil · '+t('Stencil workshop','单张漏印模板工坊')
  $('lang').lang=t('zh-CN','en')
  set('lang',t('简中','EN'))
  for(const [el,en] of words)el.textContent=t(en,el.dataset.cn)
  board.setAttribute('aria-label',t('Editable stencil','编辑模板'))
  $('prev').setAttribute('aria-label',t('Previous layout','上一个方案'))
  $('next').setAttribute('aria-label',t('Next layout','下一个方案'))
  render()
}
$('method').onclick=()=>$('guide').showModal()
$('edit').onclick=()=>{
  $('source').value=JSON.stringify(report.input,null,2)
  warn('invalid')
  $('editor').showModal()
}
$('cancel').onclick=()=>$('editor').close()
function load(text){
  const raw=parse(text)
  const next=raw&&Object.hasOwn(raw,'input')?solve(raw.input,raw.rank):solve(raw)
  $('tool').value='inspect'
  change(next)
  warn('loaded',t('Recalculated. ','已重算。')+$('status').textContent)
}
const translations={
  'Expected grid and pitch':'只可包含 grid 和 pitch。',
  'Pitch must be 1–20 mm':'pitch 应为 1–20 毫米。',
  'Use a rectangular grid up to 8 × 32 either way, with # . ! and 2–9':'须为 8 × 32 以内的矩形，可旋转。字符仅限 # . ! 和 2–9。',
  'Duplicate key':'键名重复。',
  'Use plain integers':'请使用普通整数。',
  'Rank must be a positive integer string':'序号须为正整数字符串。',
  'Rank exceeds the number of layouts':'序号超过方案总数。'
}
function invalid(error){
  return t('Check JSON, grid, pitch and rank. ','请检查 JSON 格式、格子、格宽和序号。')+
    (error instanceof SyntaxError?t('Invalid JSON.','JSON 格式有误。'):t(error.message,translations[error.message]??error.message))
}
$('apply').onclick=()=>{
  try{load($('source').value);$('editor').close()}
  catch(error){warn('invalid',invalid(error))}
}
$('import').onchange=async e=>{
  const [file]=e.target.files
  e.target.value=''
  if(!file)return
  warn('loaded')
  const id=++revision
  try{
    if(file.size>2**24)throw Error(t('Limit 16 MiB.','文件上限 16 MiB。'))
    const bytes=await file.arrayBuffer()
    if(id===revision)load(new TextDecoder('utf8',{fatal:true}).decode(bytes))
  }catch(error){if(id===revision)warn('notice',invalid(error))}
}
function download(extension,type,text){
  const a=document.createElement('a')
  a.download='bridgefoil.'+extension
  a.href=URL.createObjectURL(new Blob([text],{type}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('json').onclick=()=>download('json','application/json',JSON.stringify(report,null,2)+'\n')
$('csv').onclick=()=>download('csv','text/csv',csv(report))
$('svg').onclick=()=>download('svg','image/svg+xml',svg(report))
render()
new ResizeObserver(size).observe($('mat'))
