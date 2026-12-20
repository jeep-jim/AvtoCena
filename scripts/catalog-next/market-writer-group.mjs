// Compare the actual writer locks. Georgia has an outer timer coalescer and
// a separate job lock shared by publication, manual recovery and retention.
export function marketWriterGroup(market,workflow){
 if(market!=='georgia')return workflow.match(/^  group: (\S+)$/m)?.[1];
 const lines=workflow.split('\n').filter(line=>!/^\s*#/.test(line)).join('\n');
 const wake="  group: catalog-next-georgia-wake-${{ github.event_name == 'schedule' && 'timer' || github.run_id }}";
 if(!lines.includes('\nconcurrency:\n'+wake+'\n  cancel-in-progress: false\njobs:\n  cycle:\n    concurrency:\n      group: catalog-next-georgia-state\n      cancel-in-progress: false\n      queue: max\n'))return undefined;
 return 'catalog-next-georgia-state';
}
