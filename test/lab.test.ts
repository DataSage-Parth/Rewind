import { expect, it, describe } from 'vitest'
import { directory } from '../src/store.ts'
import { join } from 'node:path'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { isolated,hash,plain,revisions } from '../src/lab.ts'
import { sample,control,verdict } from '../src/calendar.ts'
import { read,save,lease,runDir } from '../src/store.ts'
import { embed,verified } from '../src/edition.ts'

const record=()=>verified(JSON.parse(plain('evidence/sunrise-01.json')))
describe('owned fixtures',()=>{
  it('has no host file or process APIs',async()=>{
    expect(await isolated('[typeof process,typeof require,typeof fetch,typeof std].join()')).toBe('undefined,undefined,undefined,undefined')
  })
  it('rejects a nearby-day test that misses the bug',async()=>{
    expect(await control(2)).toEqual([true,true,true])
  })
  it('repeats the recorded assertion against all three versions',async()=>{
    const d=record()
    for(const rev of revisions){
      const row=d.rows.find(r=>r.rev===rev)!
      for(const {trial,observed,outcome} of row.samples){
        const actual=await sample(rev,d.generation.test,d.generation.digest,trial)
        expect(actual).toMatchObject({observed,outcome,trial})
      }
    }
    expect(verdict(d.rows)).toBe('verified fixture')
  })
  it('refuses changed bytes',async()=>{
    const d=record()
    await expect(sample('parent',d.generation.test+' ',d.generation.digest,1)).rejects.toThrow('Hash mismatch')
  })
  it('refuses an unconditional assertion',async()=>{
    const test="it('skip',()=>strictEqual('Monday','Monday'))"
    await expect(sample('parent',test,hash(test),1)).rejects.toThrow('Wrong assertion')
  })
  it('quarantines a variable output',()=>{
    const d=record()
    d.rows[0]!.samples[1]!.observed='Thursday'
    expect(verdict(d.rows)).toBe('quarantined')
    expect(()=>verified(d)).toThrow()
  })
  it('spots a recurrence',()=>{
    const d=record()
    d.rows[2]!.samples=d.rows[0]!.samples
    expect(verdict(d.rows)).toBe('possible recurrence')
  })
  it('never treats an unrelated exception as proof',()=>{
    const d=record()
    for(const s of d.rows[0]!.samples)s.outcome='ImportError'
    expect(verdict(d.rows)).toBe('inconclusive')
  })
  it('rejects a passing parent',()=>{
    const d=record()
    d.rows[0]!.samples=d.rows[1]!.samples
    expect(verdict(d.rows)).toBe('rejected')
  })
})
describe('durability and reporting',()=>{
  it('blocks a second lease until released',()=>{
    const dir=mkdtempSync(join(directory('.rewind'),'unit-'))
    const release=lease(dir)
    expect(()=>lease(dir)).toThrow('active')
    release()
    lease(dir)()
  })
  it('detects corruption',()=>{
    const file=join(mkdtempSync(join(directory('.rewind'),'unit-')),'cp')
    save(file,{value:12})
    expect(read(file)).toEqual({value:12})
    writeFileSync(file,plain(file).replace('12}','13}'))
    expect(()=>read(file)).toThrow('Corrupt')
  })
  it('rejects traversal',()=>expect(()=>runDir('../other')).toThrow('Invalid'))
  it('escapes embedded data',()=>{
    const payload='</script><img src=x onerror=alert(1)>'
    expect(embed(payload)).not.toContain('<')
    expect(JSON.parse(embed(payload))).toBe(payload)
  })
  it('rejects an unrelated gate',()=>{
    const d=record()
    d.quality.gate='passed'
    expect(()=>verified(d)).toThrow()
  })
  it('refuses a modified patch or missing evidence',()=>{
    const d=record()
    d.patch+='x'
    expect(()=>verified(d)).toThrow()
    expect(()=>verified({})).toThrow()
  })
})
