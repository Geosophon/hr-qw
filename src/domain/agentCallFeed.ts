export type CallRow=Record<string,any>
export function mergeCall(current:CallRow|undefined,change:CallRow,reset=false):CallRow {
 const frames=new Map<number,CallRow>()
 if(!reset)for(const frame of current?.streamEvents||[])frames.set(Number(frame.sequence),frame)
 for(const frame of change.streamEvents||[])frames.set(Number(frame.sequence),frame)
 return {...(reset?{}:current),...change,streamEvents:[...frames.values()].sort((a,b)=>Number(a.sequence)-Number(b.sequence))}
}
