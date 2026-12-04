import type {Row} from '@skzz/libs-base'

export type EvaluationAIContext={menu:string;model:'schedule'|'recruitment';appointmentId:string|number;revision:string|number;rtcTranscript?:string;rtcNotes?:string}
const generatedDetailKeys=['jobResponsibilities','communication','personality','professionalSkills','jobMatch','learningAbility','suggestedLevel','suggestedSalaryAmount','suggestedSalaryPeriod']

/** Generated content may replace editable assessment fields, never assignment or identity metadata. */
export function applyGeneratedEvaluation(form:Row,evaluation:Row):Row {
  const details=typeof form.evaluationDetails==='string'?JSON.parse(form.evaluationDetails):form.evaluationDetails||{}
  return {...form,recommendation:evaluation.recommendation,score:evaluation.score,content:evaluation.content,evaluationDetails:{...details,version:1,suggestedSalary:'',...Object.fromEntries(generatedDetailKeys.map(key=>[key,evaluation.evaluationDetails[key]]))}}
}

export async function readInterviewTranscript(file:Pick<File,'name'|'size'|'arrayBuffer'>):Promise<string> {
  if(!/\.(txt|md)$/i.test(file.name))throw new Error('请选择 UTF-8 编码的 TXT 或 MD 文字文件')
  if(file.size>512*1024)throw new Error('文字文件不能超过512KB')
  let text:string
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).replace(/^\uFEFF/,'')}
  catch{throw new Error('文字文件须使用 UTF-8 编码，请转换编码后重试')}
  if(!text.trim()||text.includes('\0'))throw new Error('文件为空或不是有效的面试文字记录')
  if(text.length>60000)throw new Error('面试文字记录不能超过60000字')
  return text
}
