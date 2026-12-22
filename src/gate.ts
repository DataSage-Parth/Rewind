import {z} from 'zod'
const revision=z.string().regex(/^[a-f0-9]{40}$/)
const analysis=z.object({key:z.string().regex(/^[A-Za-z0-9_-]+$/),revision})
const branch=z.object({name:z.literal('main'),isMain:z.literal(true),commit:z.object({sha:revision})})
export const project='DataSage-Parth_Rewind'
export const gateSchema=z.object({project:z.literal(project),branch,analysis,analysisId:z.string(),status:z.enum(['OK','ERROR','WARN','NONE'])})
export function evaluate(input:unknown,head:string){
  const result=gateSchema.safeParse(input)
  if(!result.success)return 'unverified'
  const {branch,analysis,analysisId,status}=result.data
  if(branch.commit.sha!==head||analysis.revision!==head||analysis.key!==analysisId)return 'stale'
  if(status==='OK')return 'pass'
  if(status==='ERROR')return 'fail'
  return 'pending'
}
async function get(url:string){
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'})
  if(!response.ok)throw Error('Public provider HTTP '+response.status)
  return response.json()
}
export async function checkMain(){
  const base='https://sonarcloud.io/api/'
  const head=z.object({sha:revision}).parse(await get('https://api.github.com/repos/DataSage-Parth/Rewind/commits/main')).sha
  const branches=z.object({branches:z.array(z.unknown())}).parse(await get(base+'project_branches/list?project='+project))
  const main=branches.branches.find(b=>branch.safeParse(b).success)
  const latest=z.object({analyses:z.array(analysis).nonempty()}).parse(await get(base+'project_analyses/search?project='+project+'&ps=1')).analyses[0]!
  const result=z.object({projectStatus:z.object({status:z.string()})}).parse(await get(base+'qualitygates/project_status?analysisId='+latest.key))
  const data={project,branch:branch.parse(main),analysis:latest,analysisId:latest.key,status:result.projectStatus.status}
  return {checkedAt:new Date().toISOString(),head,...data,decision:evaluate(data,head),scope:'REWIND main only'}
}
