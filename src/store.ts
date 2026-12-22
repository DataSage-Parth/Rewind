import { mkdirSync, existsSync, writeFileSync, renameSync, lstatSync, appendFileSync, unlinkSync, statfsSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { hash,plain } from './lab.ts'

export const now=()=>new Date().toISOString()
export function directory(path:string) {
  if(!existsSync(path))mkdirSync(path)
  const stat=lstatSync(path)
  if(stat.isSymbolicLink() || !stat.isDirectory())throw Error('Unsafe directory')
  return path
}
export function runDir(id:string){
  if(!/^[a-z][a-z0-9-]{2,58}$/.test(id))throw Error('Invalid run ID')
  return directory(join(directory(resolve('.rewind')),id))
}
export function atomic(path:string,body:string) {
  const tmp=path+'.'+randomUUID()
  writeFileSync(tmp,body,{flag:'wx',flush:true})
  renameSync(tmp,path)
}
export function save(file:string,value:unknown) {
  const body=JSON.stringify(value)
  atomic(file,JSON.stringify({hash:hash(body),body}))
}
export function read<T>(file:string):T {
  const item=JSON.parse(plain(file))
  if(hash(item.body)!==item.hash)throw Error('Corrupt checkpoint')
  return JSON.parse(item.body)
}
export function lease(dir:string) {
  const path=join(dir,'worker.lock')
  if(existsSync(path)){
    const pid=Number(plain(path))
    if(!Number.isSafeInteger(pid)||pid<=0)throw Error('Bad lease')
    try { process.kill(pid,0); throw Error('Worker active') }
    catch(e){if((e as NodeJS.ErrnoException).code!=='ESRCH')throw e}
    renameSync(path,path+'.stale-'+randomUUID())
  }
  writeFileSync(path,String(process.pid),{flag:'wx',flush:true})
  return ()=>{ if(plain(path)===String(process.pid))unlinkSync(path) }
}
export function capacity(dir:string){
  const s=statfsSync(dir)
  if(s.bavail*s.bsize<512*1024*1024)throw Error('Low disk')
}
export function log(dir:string,event:Record<string,unknown>) {
  const file=join(dir,'events.jsonl')
  if(existsSync(file)){
    const stat=lstatSync(file)
    if(!stat.isFile()||stat.isSymbolicLink())throw Error('Unsafe log')
    if(stat.size>4000000)renameSync(file,join(dir,'events-'+Date.now()+'.jsonl'))
  }
  const line=JSON.stringify({...event,utc:now()})
  appendFileSync(file,line+'\n',{flush:true})
  console.log(line)
}
