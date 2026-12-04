import type { ResumeFile, ResumeFileContent } from './resumePreview'

type LoadFile = (file:ResumeFile, signal:AbortSignal)=>Promise<ResumeFileContent>
export interface ResumeDownload { blob:Blob; fileName:string }

// Images are already compressed. Store them unchanged in a UTF-8 ZIP archive.
function archive(files:(ResumeDownload & {bytes:Uint8Array<ArrayBuffer>})[]):Blob {
 const encoder=new TextEncoder(),parts:BlobPart[]=[],directory:Uint8Array<ArrayBuffer>[]=[]
 let offset=0
 const crcTable=Array.from({length:256},(_,value)=>{
  for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0)
  return value>>>0
 })
 for(const [index,file] of files.entries()){
  const bytes=file.bytes,name=encoder.encode(`${String(index+1).padStart(2,'0')}-${file.fileName.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')}`)
  let crc=0xffffffff
  for(const byte of bytes)crc=(crc>>>8)^crcTable[(crc^byte)&255]!
  crc=(crc^0xffffffff)>>>0
  const header=new Uint8Array(30+name.length),view=new DataView(header.buffer)
  view.setUint32(0,0x04034b50,true);view.setUint16(4,20,true);view.setUint16(6,0x800,true)
  view.setUint16(12,33,true);view.setUint32(14,crc,true);view.setUint32(18,bytes.length,true);view.setUint32(22,bytes.length,true);view.setUint16(26,name.length,true);header.set(name,30)
  parts.push(header,bytes)
  const entry=new Uint8Array(46+name.length),central=new DataView(entry.buffer)
  central.setUint32(0,0x02014b50,true);central.setUint16(4,20,true);central.setUint16(6,20,true);central.setUint16(8,0x800,true)
  central.setUint16(14,33,true);central.setUint32(16,crc,true);central.setUint32(20,bytes.length,true);central.setUint32(24,bytes.length,true);central.setUint16(28,name.length,true);central.setUint32(42,offset,true);entry.set(name,46)
  directory.push(entry);offset+=header.length+bytes.length
 }
 const size=directory.reduce((sum,entry)=>sum+entry.length,0),end=new Uint8Array(22),view=new DataView(end.buffer)
 view.setUint32(0,0x06054b50,true);view.setUint16(8,files.length,true);view.setUint16(10,files.length,true);view.setUint32(12,size,true);view.setUint32(16,offset,true)
 return new Blob([...parts,...directory,end],{type:'application/zip'})
}

export async function prepareResumeDownload(files:ResumeFile[],loadFile:LoadFile,signal:AbortSignal):Promise<ResumeDownload>{
 if(!files.length)throw new Error('暂无原文件')
 const pending=[...files],seen=new Set<string>(),loaded:(ResumeDownload & {bytes:Uint8Array<ArrayBuffer>})[]=[]
 for(let index=0;index<pending.length;index++){
  signal.throwIfAborted()
  const file=pending[index]!
  if(seen.has(file.assetId))continue
  seen.add(file.assetId)
  const result=await loadFile(file,signal)
  signal.throwIfAborted()
  if(result.blob.type.includes('json'))throw new Error(JSON.parse(await result.blob.text()).msg||'原文件不可用')
  // Historical records may only contain the first page; the permit supplies the full group.
  if(index===0&&files.length===1&&result.files?.[0]?.assetId===file.assetId)pending.push(...result.files)
  loaded.push({blob:result.blob,fileName:result.fileName||file.fileName,bytes:new Uint8Array(await result.blob.arrayBuffer())})
 }
 signal.throwIfAborted()
 if(loaded.length===1)return loaded[0]!
 return {blob:archive(loaded),fileName:'简历原文件.zip'}
}

export function saveResumeDownload(file:ResumeDownload){
 const url=URL.createObjectURL(file.blob),link=document.createElement('a')
 link.href=url;link.download=file.fileName;document.body.appendChild(link)
 try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000)}
}
