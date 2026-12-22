import {join} from 'node:path'
import {existsSync} from 'node:fs'
import {type Generation} from './engineer.ts'
import {sample,verdict} from './calendar.ts'
import {hash,revisions,checkTest} from './lab.ts'
import {read,runDir,save,lease} from './store.ts'

const id=process.argv[2]
if(!id)throw Error('Pass a generation ID')
const dir=runDir(id)
const release=lease(dir)
try{
  const result=join(dir,'review.json')
  const record=read<Generation>(join(dir,'generation.json'))
  if(hash(record.test)!==record.digest)throw Error('Changed proposal')
  checkTest(record.test)
  if(existsSync(result)){
    const saved=read<{digest:string,decision:string}>(result)
    if(saved.digest!==record.digest)throw Error('Stale review')
    console.log(saved.decision,record.digest)
  }else{
    const rows=[]
    for(const rev of revisions){
      const samples=[]
      for(let trial=1;trial<=3;trial++)samples.push(await sample(rev,record.test,record.digest,trial))
      rows.push({rev,samples})
    }
    const decision=verdict(rows)
    save(result,{id,digest:record.digest,rows,decision,review:'human required'})
    console.log(decision,record.digest)
  }
}finally{release()}
