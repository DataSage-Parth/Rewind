import {createServer} from 'node:http'
import {existsSync,lstatSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {hash,plain} from './lab.ts'
import {read} from './store.ts'
import {verified} from './edition.ts'

const id=process.argv[2]
if(!id||!/^[a-z][a-z0-9-]{2,58}$/.test(id))throw Error('Pass a run ID')
const dir=resolve('.rewind',id)
const path=(name:string)=>join(dir,name)
const host='127.0.0.1:4187'
function snapshot(){
  const empty={id,state:'Awaiting a run',completed:[],events:[],next:[]}
  if(!existsSync(dir))return empty
  if(lstatSync(dir).isSymbolicLink()||lstatSync('.rewind').isSymbolicLink())throw Error('Invalid run path')
  const events=existsSync(path('events.jsonl'))?plain(path('events.jsonl')).trim().split('\n').slice(-100).map(line=>{
    const {utc,event,step,agent,decision,task}=JSON.parse(line)
    return {utc,event,step,agent,decision,task}
  }):[]
  let state='Interrupted'
  if(existsSync(path('worker.lock'))){
    const pid=Number(plain(path('worker.lock')))
    if(Number.isSafeInteger(pid)&&pid>0){
      try{process.kill(pid,0);state='Running'}catch{state='Worker stopped'}
    }
  }
  if(events.at(-1)?.event==='blocked')state='Blocked'
  if(existsSync(path('receipt.json'))){
    const raw=plain(path('receipt.json'))
    if(hash(raw)!==plain(path('receipt.sha256')))throw Error('Receipt mismatch')
    const result=verified(JSON.parse(raw))
    if(result.id!==id)throw Error('Run mismatch')
    state='Complete · '+result.decision
  }else if(existsSync(path('generation.json')))state='Test generated · awaiting review'
  const cp=existsSync(path('checkpoint.json'))?read<{completedNodeIds:string[],nextNodeIds:string[]}>(path('checkpoint.json')):null
  return {id,state,events,completed:cp?.completedNodeIds||[],next:cp?.nextNodeIds||[]}
}

createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'")
  if(req.method!=='GET'||req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){res.writeHead(403).end();return}
  if(req.url==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    res.end(plain('web/monitor.html'))
    return
  }
  if(req.url!=='/events'){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'})
  const tick=()=>{
    try{res.write('data: '+JSON.stringify(snapshot())+'\n\n')}
    catch{res.write('data: '+JSON.stringify({id,state:'Unreadable evidence',completed:[],events:[],next:[]})+'\n\n')}
  }
  tick()
  const timer=setInterval(tick,2000)
  res.on('close',()=>clearInterval(timer))
}).listen(4187,'127.0.0.1',()=>console.log('Read-only monitor for',id,'http://'+host))
