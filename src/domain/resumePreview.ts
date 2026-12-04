export interface ResumeFile { assetId:string; fileName:string }
export interface ResumeFileContent { blob:Blob; fileName?:string; files?:ResumeFile[] }

function object(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{}}

export function resumePreviewFiles(record?:unknown):ResumeFile[]{
 const data=object(record),snapshot=object(data.snapshot)
 const source=snapshot.assetId?snapshot:data
 const files=source.files||source.pages
 if(Array.isArray(files)&&files.length){
  const pages=files.map(object).filter(file=>file.assetId).map(file=>({assetId:String(file.assetId),fileName:String(file.fileName||'简历原文件')}))
  if(pages.length)return pages
 }
 return source.assetId?[{assetId:String(source.assetId),fileName:String(source.fileName||'简历原文件')}]:[]
}
