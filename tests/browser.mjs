import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {demo,shared,pinch,blocked,blank} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","parse.mjs","contour.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/bridgefoil/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".json")?"application/json":f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 await Promise.all([1280,390,320].map(async width=>{
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(45000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    if(r.url().startsWith("blob:"+new URL(url).origin+"/"))return
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function save(id){
    const [dl]=await Promise.all([page.waitForEvent("download"),get(id).click()])
    return dl
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    await (await save("json")).saveAs(file)
    const data=JSON.parse(readFileSync(file))
    assert.deepEqual(data.input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
    return data
  }
  const value=id=>get(id).textContent()
  const load=async()=>{
    await page.locator("#count",{hasText:"2704"}).waitFor()
    await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
    assert.equal(await page.locator("html").getAttribute("lang"),"en")
    assert.equal(await value("cost"),"4")
    assert.equal(await value("added"),"4")
  }
  await page.goto(url)
  await load();await audit();await shot("demo")
  const r=await download("demo",demo)
  for(const kind of ["csv","svg"]){
    const dl=await save(kind)
    assert(readFileSync(await dl.path()).equals(execFileSync(process.execPath,["cli.mjs","--"+kind,"-"],{input:JSON.stringify(demo)})))
  }
  await get("method").press("Enter")
  await get("guide").waitFor();await audit();await page.keyboard.press("Escape")
  await get("original").click()
  assert.equal(await page.locator("#preview path").count(),1)
  await get("cut").click()
  assert.equal(await page.locator('#preview path[fill="none"]').count(),r.loops.length)
  await get("paint").click()
  await get("next").click();assert.equal(await get("rank").inputValue(),"2")
  await get("prev").click();assert(await get("prev").isDisabled())
  await get("rank").fill("2705");await get("go").click()
  await get("rankError").waitFor()
  await get("rank").fill("2704");await get("rank").press("Enter")
  assert(await get("next").isDisabled())
  const last=await download("last",demo)
  assert.equal(last.rank,"2704");assert.notDeepEqual(last.mask,r.mask)
  const cells=page.locator("#grid .cell")
  assert.equal(await cells.count(),168)
  assert(await cells.evaluateAll(cs=>cs.every(c=>c.offsetWidth>=24&&c.offsetHeight>=24)))
  await get("tool").selectOption("#")
  await cells.first().press("ArrowRight")
  assert(await cells.nth(1).evaluate(c=>c===document.activeElement))
  await page.keyboard.press("Enter")
  const custom=structuredClone(demo)
  custom.grid[0]=".#"+custom.grid[0].slice(2)
  await download("edited",custom)
  await get("undo").click();assert.equal(await get("rank").inputValue(),"2704")
  await get("pitch").fill("9");await get("resize").click()
  assert.match(await value("dimensions"),/234 × 81/)
  await get("reset").click()
  assert.equal(await get("rank").inputValue(),"1")
  for(const [name,input] of Object.entries({shared,pinch,blocked,blank})){
    await get("example").selectOption(name)
    await audit();await shot(name);await download(name,input)
    if(name==="blocked"){
      assert.equal(await value("count"),"0")
      assert(await get("svg").isDisabled())
      assert.equal(await page.locator("#preview path").count(),0)
    }
  }
  await get("edit").click();await audit()
  await get("source").fill('{"pitch":1,"pitch":2,"grid":["#"]}')
  await get("apply").click();await get("invalid").waitFor()
  await get("source").fill(JSON.stringify({grid:["##"],pitch:7}))
  await get("apply").click()
  assert(await get("svg").isDisabled());assert.equal(await value("count"),"1")
  await get("import").setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")})
  await get("notice").waitFor()
  assert.equal(await value("count"),"1")
  const tall={grid:Array.from({length:32},(_,y)=>y===31?"########":y%2?".#.#.#.#":"!.!#!.!#"),pitch:1}
  await get("edit").click();await get("source").fill(JSON.stringify(tall));await get("apply").click()
  assert.equal(await value("count"),"167163045568562176")
  await get("rank").fill("9007199254740993");await get("go").click()
  assert.equal((await download("large",tall)).rank,"9007199254740993")
  await cells.first().press("Control+End");assert(await cells.last().evaluate(c=>c===document.activeElement))
  await audit()
  await get("import").setInputFiles(resolve(dir,width+"-last.json"))
  await get("notice").waitFor({state:"hidden"})
  assert.equal(await get("rank").inputValue(),"2704")
  await get("example").selectOption("demo")
  await get("lang").click()
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
  await audit();await shot("zh")
  await get("edit").click();await audit();await page.keyboard.press("Escape")
  await page.reload()
  await load()
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }))
} finally {await browser.close();server?.close()}
