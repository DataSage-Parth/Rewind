import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'
import { directory } from './store.ts'

directory('.rewind')
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  for(const width of [1440,768,360]){
    const page=await browser.newPage({viewport:{width,height:width===360?800:960},offline:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(7000)
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Remote request')})
    await page.goto(pathToFileURL(resolve('edition/index.html')).href)
    const fit=async()=>assert.equal(await page.locator('body').evaluate(e=>e.scrollWidth),width)
    await fit()
    await page.screenshot({path:'.rewind/'+width+'.png'})
    const assertion=await page.textContent('#assertion')
    assert(assertion?.includes('strictEqual'))
    for(const [i,word] of ['Today','Monday','Monday'].entries()){
      await page.click('[data-rev="'+i+'"]')
      assert.equal(await page.textContent('#actual'),word)
      assert.equal(await page.textContent('#assertion'),assertion)
    }
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.textContent('#actual'),'Today')
    await page.click('#identity')
    assert.equal((await page.textContent('#identity'))!.length,64)
    await fit()
    await page.click('#identity')
    await page.click('#replay')
    await page.waitForSelector('[data-rev="2"][aria-pressed="true"]')
    await page.click('a[href="#coffee"]')
    assert(page.url().endsWith('#coffee'))
    for(const section of ['protected','refused','coffee'])await page.click('.strip a[href="#'+section+'"]')
    await page.fill('#find','unmatched')
    assert.match((await page.textContent('#refusal'))!,/No matching/)
    await page.fill('#find','two-day')
    assert.match((await page.textContent('#refusal'))!,/Reject/)
    for(const item of await page.locator('summary').all())await item.click()
    await fit()
    for(const selector of ['#download','#save']){
      const [dl]=await Promise.all([page.waitForEvent('download'),page.click(selector)])
      assert.equal(await dl.failure(),null)
    }
    await page.click('#listen')
    assert(await page.isVisible('#transcript'))
    if(await page.isVisible('#stop')){await page.click('#pause');await page.click('#stop')}
    await page.emulateMedia({media:'print'})
    if(width===1440)await page.pdf({path:'.rewind/print.pdf',format:'A4'})
    assert.deepEqual(errors,[])
    console.log(width,'offline interactions passed')
    await page.close()
  }
}finally{await browser.close()}
