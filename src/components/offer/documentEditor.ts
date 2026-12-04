import { Extension, Node, mergeAttributes, type JSONContent } from '@tiptap/core'
import DOMPurify from 'dompurify'
import {Plugin} from '@tiptap/pm/state'
import type {Mark} from '@tiptap/pm/model'
export const variableNames:Record<string,string>={candidateName:'候选人姓名',company:'录用主体',department:'部门',position:'录用岗位',location:'工作地点',salary:'薪资',currency:'币种',salaryPeriod:'薪资周期',salaryNote:'薪资说明',startDate:'预计入职日期',expiresAt:'回复截止时间',contactName:'联系人',contactPhone:'联系电话'}
export const plainDocument=(s=''):JSONContent=>({type:'doc',content:s.split('\n').map(text=>({type:'paragraph',...(text?{content:[{type:'text',text}]}:{})}))})
export function normaliseVariables(n:JSONContent):JSONContent {
 const content=n.content?.map(normaliseVariables)
 if(!content)return n
 const result:JSONContent[]=[]
 for(let i=0;i<content.length;){
  if(content[i].type!=='text'){result.push(content[i++]);continue}
  const group:JSONContent[]=[];while(i<content.length&&content[i].type==='text')group.push(content[i++])
  const combined=group.map(c=>c.text||'').join('');let cursor=0
  const slice=(from:number,to:number)=>{let offset=0;for(const c of group){const text=c.text||'',start=Math.max(from-offset,0),end=Math.min(to-offset,text.length);if(end>start)result.push({...c,text:text.slice(start,end)});offset+=text.length}}
  for(const m of combined.matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*}}/g)){if(!(m[1] in variableNames))continue;const start=m.index!;slice(cursor,start);let position=0;const marks=group.find(c=>{const end=position+(c.text||'').length;const hit=start<end;position=end;return hit})?.marks;result.push({type:'offerVariable',attrs:{key:m[1]},...(marks?{marks}:{})});cursor=start+m[0].length}
  slice(cursor,combined.length)
 }
 return {...n,content:result}
}
export const OfferVariable=Node.create({name:'offerVariable',group:'inline',inline:true,atom:true,addAttributes:()=>({key:{default:'candidateName',parseHTML:element=>element.getAttribute('data-offer-variable')||'candidateName'}}),parseHTML:()=>[{tag:'span[data-offer-variable]'}],renderHTML:({node,HTMLAttributes})=>['span',mergeAttributes(HTMLAttributes,{'data-offer-variable':node.attrs.key,class:'offer-variable',contenteditable:'false'}),`〔${variableNames[node.attrs.key]||node.attrs.key}〕`],renderText:({node})=>`{{${node.attrs.key}}}`,renderMarkdown:(node)=>`{{${node.attrs?.key}}}`})
export const PageBreak=Node.create({name:'pageBreak',group:'block',atom:true,parseHTML:()=>[{tag:'div[data-page-break]'}],renderHTML:()=>['div',{'data-page-break':'true',class:'offer-page-break'}],renderMarkdown:()=> '\n\n---\n\n'})
export const Indent=Extension.create({name:'offerIndent',addGlobalAttributes:()=>[{types:['paragraph','heading'],attributes:{indent:{default:0,parseHTML:el=>Math.min(6,Math.round((parseInt(el.style.marginLeft)||0)/24)),renderHTML:attrs=>attrs.indent?{style:`margin-left:${Number(attrs.indent)*24}px`}:{}}}}]})
export function cleanPaste(html:string):string {
 const doc=new DOMParser().parseFromString(DOMPurify.sanitize(html,{FORBID_TAGS:['style','script','iframe','object','svg'],FORBID_ATTR:['id']}),'text/html')
 for(const image of doc.querySelectorAll('img'))if(!/^data:image\/(png|jpeg);base64,/i.test(image.getAttribute('src')||''))image.remove()
 // Word uses mso-list paragraphs rather than semantic lists in some clipboard formats.
 for(const p of doc.querySelectorAll('p'))if(/mso-list:/i.test(p.getAttribute('style')||'')){
  const value=p.textContent||'',ordered=/^\s*\d+[.)、]/.test(value),list=doc.createElement(ordered?'ol':'ul'),li=doc.createElement('li')
  li.innerHTML=p.innerHTML.replace(/^\s*(?:<[^>]+>)*\s*(?:\d+[.)、]|[•·●○▪\uF0B7])\s*(?:&nbsp;|\s)*/,'');list.append(li);p.replaceWith(list)
 }
 for(const element of doc.querySelectorAll<HTMLElement>('[style]')){
  element.style.removeProperty('position');element.style.removeProperty('background-image')
  for(const key of ['color','backgroundColor'] as const){const value=element.style[key];const m=value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);if(m)element.style[key]='#'+m.slice(1).map(x=>Number(x).toString(16).padStart(2,'0')).join('')}
 }
 return doc.body.innerHTML
}
export function lossyStyles(n:JSONContent):string[]{const found=new Set<string>();function visit(node:JSONContent){if(node.type==='image')found.add('图片尺寸');if(node.type==='pageBreak')found.add('分页符');if(node.attrs?.textAlign&&node.attrs.textAlign!=='left')found.add('段落对齐');if(node.attrs?.indent)found.add('段落缩进');if(Number(node.attrs?.colspan)>1||Number(node.attrs?.rowspan)>1)found.add('合并单元格');for(const m of node.marks||[])if(['textStyle','highlight','underline'].includes(m.type))found.add('字体、颜色或下划线');node.content?.forEach(visit)}visit(n);return [...found]}

export const VariableNormaliser=Extension.create({name:'offerVariableNormaliser',addProseMirrorPlugins(){return [new Plugin({appendTransaction(transactions,_old,state){
 if(!transactions.some(t=>t.docChanged))return null
 const replacements:{from:number;to:number;key:string;marks:readonly Mark[]}[]=[]
 state.doc.descendants((node,pos)=>{if(!node.isTextblock)return true
  let group:{position:number;text:string;marks:readonly Mark[]}[]=[]
  const flush=()=>{if(!group.length)return;const value=group.map(n=>n.text).join('');for(const match of value.matchAll(/\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*}}/g)){if(!(match[1] in variableNames))continue;const from=group[0].position+match.index!;replacements.push({from,to:from+match[0].length,key:match[1],marks:group.find(n=>from<n.position+n.text.length)?.marks||[]})}group=[]}
  node.forEach((child,offset)=>{if(child.isText)group.push({position:pos+1+offset,text:child.text||'',marks:child.marks});else flush()});flush();return false
 })
 if(!replacements.length)return null
 const transaction=state.tr;for(const item of replacements.sort((a,b)=>b.from-a.from))transaction.replaceWith(item.from,item.to,state.schema.nodes.offerVariable.create({key:item.key},undefined,item.marks));return transaction
 }})]}})
