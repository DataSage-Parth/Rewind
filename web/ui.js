'use strict'
const byId=id=>document.getElementById(id)
const put=(id,s)=>{byId(id).textContent=s}
const {run,drill}=JSON.parse(byId('receipt').textContent)
const ok=run.decision==='verified fixture'
const date=new Date(run.started)
const ist={timeZone:'Asia/Kolkata'}
const clock=t=>new Date(t).toLocaleTimeString('en-GB',ist)
const duration=((Date.parse(run.ended)-date.getTime())/1000).toFixed(2)+' s'
put('run',run.id)
put('date',date.toLocaleDateString('en-GB',{...ist,day:'numeric',month:'short',year:'numeric'}))
put('duration',duration+' · recorded')
put('total',ok?'1 fixture verified':'0 verified')
const greeting='Good morning, Parth. '+(ok?'One test caught a seven-day mix-up.':'This run needs a closer look.')
put('greeting',greeting)
if(!ok){
  put('headline','The calendar needs a second look.')
  put('lead','The three versions did not establish stable protection. Review the observations before accepting any change.')
}
const tabs=[...document.querySelectorAll('[data-rev]')]
const digest=run.generation.digest
put('identity',digest.slice(0,14)+'…')
byId('identity').onclick=()=>put('identity',byId('identity').textContent===digest?digest.slice(0,14)+'…':digest)
put('assertion',run.generation.test.split('\n').find(line=>line.trim().startsWith('strictEqual(')).trim())
function select(index){
  tabs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===index)))
  const r=run.rows[index]
  const s=r.samples[0]
  const stable=r.samples.every(x=>x.observed===s.observed&&x.outcome===s.outcome)
  put('actual',stable?s.observed:'Varies')
  put('status',stable?s.outcome==='pass'?'Pass':'Fail':'Flaky')
  byId('status').className=stable&&s.outcome==='pass'?'pass':''
  put('trial',stable?'3 / 3 identical':'Mixed trials')
  put('detail',r.source+'\nSHA-256 '+r.sourceHash+'\n\n'+r.samples.map(t=>'Trial '+t.trial+' · '+t.observed+' · '+t.ms+' ms · '+t.outcome).join('\n'))
}
let timer
function end(){clearInterval(timer);timer=undefined;put('replay','↶  Replay the evidence')}
tabs.forEach((t,i)=>{
  t.onclick=()=>{end();select(i)}
  t.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    const next=tabs[(i+(e.key==='ArrowRight'?1:2))%3]
    next.focus();next.click()
  }
})
select(0)
byId('replay').onclick=()=>{
  if(timer){end();return}
  document.querySelector('.console').scrollIntoView({block:'nearest'})
  select(0)
  let n=0
  put('replay','Ⅱ  Stop replay')
  timer=setInterval(()=>{select(++n);if(n===2)end()},1600)
}
const complete=run.events.filter(e=>e.event==='completed')
put('summary','From '+clock(run.started)+' to '+clock(run.ended)+' IST, Omega recorded '+complete.length+' completed steps. Nine assertion trials ran across three controlled versions. This short run has no overnight claim.')
const line=(target,text)=>{const el=document.createElement('div');el.textContent=text;byId(target).append(el)}
for(const e of complete){
  if(['historian','engineer','quality','reporter'].includes(e.step))line('timeline',clock(e.utc)+'  ·  '+e.step+'  /  '+e.decision)
  const el=document.createElement('details')
  const title=document.createElement('summary')
  title.textContent=e.step+' → '+e.next
  const body=document.createElement('pre')
  body.textContent=JSON.stringify(e,null,2)
  el.append(title,body);byId('trace').append(el)
}
put('scope',ok?'The controlled test caught the wrong label three times and passed all six checks on fixed and current. No production repository gained a test.':'No stable result. The proposed test needs investigation.')
put('test','Tirion · '+run.generation.session+'\nProvider · '+run.generation.provider+'\nWorker · '+run.generation.worker+'\n\n'+run.generation.test)
put('patch',run.patch)
const wrong=run.notes.some(note=>/Wednesday|Tuesday/i.test(note))
put('lesson',wrong?'The analyst proposed Wednesday for June 17. We rejected that explanation. The recorded appointment is a Monday, seven days after the clock date.':'Matching weekdays can be seven days apart. Reuse the recorded test only while the test digest and fixture inputs match.')
put('advice',run.notes.length?run.notes.join('\n\n'):'No model notes. This was a deterministic replay.')
const rejection=run.coverage.decision+' Three passes, no evidence that this check can distinguish the bug.'
function search(){put('refusal',rejection.toLowerCase().includes(byId('find').value.trim().toLowerCase())?rejection:'No matching rejections.')}
byId('find').oninput=search
search()
put('recovery',drill?'Separate drill · '+drill.shots.length+' forced stops. The last restart took '+(drill.recoveryMs/1000).toFixed(2)+' seconds. All '+drill.completed.length+' completed steps were unique. The patch matched the clean run.':'No recovery drill attached to this edition.')
if(drill)for(const s of drill.shots)line('stops',clock(s.killedAt)+' IST  ·  '+s.point+'  →  '+s.next.join(', '))
function download(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type}))
  const a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
}
byId('download').onclick=()=>download(run.id+'.json',JSON.stringify(run,null,2),'application/json')
byId('save').onclick=()=>download('monday.patch',run.patch,'text/plain')
byId('print').onclick=()=>window.print()
const briefing=greeting+' '+byId('scope').textContent+' '+byId('refusal').textContent+' Please review the assertion over coffee.'
put('transcript',briefing)
const audio=window.speechSynthesis
function reset(){byId('pause').hidden=true;byId('stop').hidden=true;put('pause','Pause')}
byId('listen').onclick=()=>{
  byId('transcript').hidden=false
  if(!audio||!window.SpeechSynthesisUtterance)return
  audio.cancel()
  const u=new SpeechSynthesisUtterance(briefing)
  u.onend=reset;u.onerror=reset
  byId('pause').hidden=false;byId('stop').hidden=false
  audio.speak(u)
}
byId('pause').onclick=()=>{if(audio.paused){audio.resume();put('pause','Pause')}else{audio.pause();put('pause','Resume')}}
byId('stop').onclick=()=>{audio.cancel();reset();byId('transcript').hidden=true}
