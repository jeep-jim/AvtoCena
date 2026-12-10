type WheelInput={deltaX:number;deltaY:number;deltaMode:number;shiftKey:boolean;ctrlKey:boolean};

/** Keep vertical page scroll and pinch zoom native. Shift-wheel may arrive on
 * either axis; line/page deltas are converted before applying the horizontal move. */
export function brandRailWheelDelta(event:WheelInput,pageWidth:number,lineHeight=16){
 if(event.ctrlKey||!Number.isFinite(event.deltaX)||!Number.isFinite(event.deltaY))return 0;
 if(!event.shiftKey&&Math.abs(event.deltaY)>=Math.abs(event.deltaX))return 0;
 const delta=event.shiftKey&&Math.abs(event.deltaY)>Math.abs(event.deltaX)?event.deltaY:event.deltaX;
 return delta*(event.deltaMode===1?lineHeight:event.deltaMode===2?pageWidth:1);
}

export function brandRailScrollTarget(current:number,scrollWidth:number,clientWidth:number,delta:number){
 return Math.max(0,Math.min(Math.max(0,scrollWidth-clientWidth),current+delta));
}
