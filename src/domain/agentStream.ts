export type DebugEvent={type:string;text?:string;message?:string;[key:string]:unknown}

/** Streaming UTF-8 and SSE boundaries can split anywhere, including inside a Chinese character. */
export async function consumeDebugStream(response:Response,onEvent:(event:DebugEvent)=>void,signal:AbortSignal,limits:{maxBytes?:number;maxFrameChars?:number}={}):Promise<void> {
  if(!response.ok||!response.headers.get('content-type')?.includes('text/event-stream')){
    const statusMessages:Record<number,string>={
      401:'登录已失效，请重新登录后再试',
      403:'无权进行本次流式请求，请检查当前账号权限',
      404:'流式接口不存在，请联系管理员检查服务部署',
      413:'请求内容过大，被服务器或网关拒绝。请减小附件或联系管理员调整上传大小限制',
      429:'请求过于频繁，请稍后重试',
      502:'服务连接异常，请稍后重试',
      503:'服务暂不可用，请稍后重试',
      504:'服务响应超时，请稍后重试',
    }
    let message=`${statusMessages[response.status]||'服务器未返回流式响应，请稍后重试'}（HTTP ${response.status}）`
    try{const result=await response.json();const detail=result?.msg||result?.message;if(typeof detail==='string'&&detail.trim())message=detail}catch{/* Never echo arbitrary HTML/error bodies. */}
    throw new Error(message)
  }
  if(!response.body)throw new Error('浏览器未提供可读取的响应流')
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let buffer='',done=false,total=0
  function frame(text:string){const data=text.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).replace(/^ /,'')).join('\n');if(!data)return
    const event=JSON.parse(data) as DebugEvent
    if(event.type==='error')throw new Error(event.message||'流式输出中断，已接收内容不完整')
    if(event.type==='done')done=true
    onEvent(event)
  }
  try{while(!done){if(signal.aborted)throw new DOMException('Stopped','AbortError')
      const part=await reader.read();if(part.done)break
      total+=part.value.length;if(total>(limits.maxBytes??4*1024*1024))throw new Error('流式回复超过调试大小限制')
      buffer+=decoder.decode(part.value,{stream:true});buffer=buffer.replace(/\r\n/g,'\n')
      let boundary=buffer.indexOf('\n\n');while(boundary>=0){frame(buffer.slice(0,boundary));buffer=buffer.slice(boundary+2);if(done)break;boundary=buffer.indexOf('\n\n')}
      if(buffer.length>(limits.maxFrameChars??256*1024))throw new Error('流式数据帧超过限制')
    }
    if(!done)throw new Error('连接提前结束，已接收内容不完整，请重试')
  }finally{await reader.cancel().catch(()=>undefined);reader.releaseLock()}
}
