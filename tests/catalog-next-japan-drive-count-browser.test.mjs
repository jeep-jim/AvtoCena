import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {deflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {JAPAN_DRIVE_COUNT_EXACT_SOURCE_PROOF as exact,JAPAN_DRIVE_COUNT_RETAINED_SERVING_PLAN as retained,
 JAPAN_DRIVE_COUNT_CODE_PATHS,japanDriveCountBindingReady,isJapanDriveCountProfile} from '../scripts/catalog-next/japan-drive-count-code-scope.mjs';
import {JAPAN_DRIVE_COUNT_FIXTURE_FLAGS as flags,JAPAN_DRIVE_COUNT_SCREENSHOTS as names,
 JAPAN_DRIVE_COUNT_FIXTURE_CASES as cases,japanDriveCountFixtureProofPassed,readJapanDriveCountFixtures}
 from '../scripts/catalog-next/japan-drive-count-code-browser.mjs';

const ROOT=fileURLToPath(new URL('../',import.meta.url)),hash=raw=>createHash('sha256').update(raw).digest('hex');
const plan={...retained,runtimeSha:exact.runtimeSha,runtimeTree:exact.runtimeTree,retainedRuntime:exact.retainedRuntime,
 runtimeDiffSha256:exact.runtimeDiffSha256,runtimeFiles:[...JAPAN_DRIVE_COUNT_CODE_PATHS]};
const ready=japanDriveCountBindingReady(),bound={skip:!ready};
// Synthetic parser inputs below are unit fixtures, never browser acceptance evidence.
const drawing=()=>({width:16,height:16,labelLeft:54,iconRight:48,aligned:true,rects:4,
 path:'M8.2 6.5h7.6M12 6.5v11M8.2 17.5h7.6',hidden:'true',stroke:'rgb(90, 109, 137)',ariaLabel:'Привод: полный'});
const observations=()=>cases.map(row=>({...row,passed:true,...({
 'unfiltered-source-count':{text:'600000'},
 'awd-unknown-count':{loaded:24,text:'',sourceCandidateCount:600000,status:'partial',visibleSourceTotal:null,visibleMarketTotal:null},
 'grid-drive-icon':{drawing:drawing()},'list-drive-icon':{drawing:drawing()},
 'filter-switch-and-back':{restoredSourceCount:600000},
 'exact-complete-awd-count':{total:3,loaded:3,status:'exact',visibleMarketTotal:'3'}
 }[row.name])}));
function png(width){
 const crc=raw=>{let value=0xffffffff;for(const byte of raw){value^=byte;for(let i=0;i<8;i++)value=value&1?(value>>>1)^0xedb88320:value>>>1;}return(value^0xffffffff)>>>0;};
 const chunk=(type,body)=>{const raw=Buffer.concat([Buffer.from(type),body]),size=Buffer.alloc(4),sum=Buffer.alloc(4);
  size.writeUInt32BE(body.length);sum.writeUInt32BE(crc(raw));return Buffer.concat([size,raw,sum]);};
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(1,4);header[8]=8;header[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
  chunk('IDAT',deflateSync(Buffer.alloc(width*3+1))),chunk('IEND',Buffer.alloc(0))]);
}
async function artifact(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'japan-drive-count-browser-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const directory=path.join(root,'artifacts/japan-drive-count');await fs.mkdir(directory,{recursive:true});
 const screenshots=[];
 for(const [i,name]of names.entries()){const raw=png([390,1280][i]);await fs.writeFile(path.join(directory,name),raw);
  screenshots.push({path:'artifacts/japan-drive-count/'+name,sha256:hash(raw),bytes:raw.length});}
 const report={version:1,kind:'japan-drive-count-browser-v1',mode:'controlled-runtime-fixture',runtimeSha:plan.runtimeSha,
  runtimeTree:plan.runtimeTree,runtimeDirty:false,baselineRef:null,passed:true,viewports:[390,1280],
  cases:observations(),checks:Object.fromEntries(flags.map(key=>[key,true])),externalRequests:0,unexpectedRequests:0,screenshots};
 const write=async value=>fs.writeFile(path.join(directory,'report.json'),JSON.stringify(value,null,2)+'\n');
 await write(report);return {root,directory,report,write,read:()=>readJapanDriveCountFixtures({runtimeRoot:root,plan})};
}
function hostProofs(values){
 const script=String.raw`import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('host',sys.argv[1]);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def forbidden(*a,**k):raise AssertionError('host/network/write forbidden')
m.docker=m.health=m.subprocess.run=m.socket.create_connection=forbidden
v=json.load(sys.stdin)
print(json.dumps([bool(m.japan_drive_count_fixture_passed(value,v['plan'])) for value in v['values']]))`;
 const result=spawnSync('python3',['-I','-B','-c',script,ROOT+'scripts/catalog-next/release-host.py'],
  {encoding:'utf8',timeout:20000,input:JSON.stringify({plan,values})});
 assert.equal(result.status,0,result.stderr||result.stdout);return JSON.parse(result.stdout);
}

test('count browser proof belongs only to its exact successor and cannot authorize the retained drive runtime',async()=>{
 assert.equal(isJapanDriveCountProfile(retained),false);
 assert.equal(japanDriveCountFixtureProofPassed({},retained),false);
 await assert.rejects(readJapanDriveCountFixtures({runtimeRoot:'/unavailable-retained-browser-proof',plan:retained}),/japan_drive_count_browser_scope/);
 assert.equal(cases.length,11);assert.equal(flags.length,8);
 if(!ready){assert.equal(isJapanDriveCountProfile(plan),false);
  await assert.rejects(readJapanDriveCountFixtures({runtimeRoot:'/unavailable-unbound-browser-proof',plan}),/japan_drive_count_browser_scope/);
 }else assert.equal(isJapanDriveCountProfile(plan),true);
});

test('reader hashes all actual report bytes and authenticates and decodes both width-specific PNGs',bound,async t=>{
 const fixture=await artifact(t),proof=await fixture.read();
 assert.equal(japanDriveCountFixtureProofPassed(proof,plan),true);assert.deepEqual(hostProofs([proof]),[true]);
 assert.equal(proof.reportSha256,hash(await fs.readFile(path.join(fixture.directory,'report.json'))));
 assert.equal(proof.baselineRef,null);assert.equal(proof.unexpectedRequests,0);assert.deepEqual(proof.caseObservations,fixture.report.cases);
 for(const [i,row]of proof.screenshots.entries()){
  const raw=await fs.readFile(path.join(fixture.directory,names[i]));
  assert.deepEqual(row,{name:names[i],sha256:hash(raw),bytes:raw.length,width:[390,1280][i],height:1,pngDecoded:true});
 }
});

test('JS and host reject changed count semantics, missing cases, flags, runtime bindings and icon measurements',bound,async t=>{
 const fixture=await artifact(t),proof=await fixture.read(),values=[];
 const change=fn=>{const value=structuredClone(proof);fn(value);values.push(value);};
 for(const patch of [{version:true},{runtimeSha:retained.runtimeSha},{runtimeTree:retained.runtimeTree},{reviewedManifestSha256:'f'.repeat(64)},
  {runtimeDirty:true},{baselineRef:retained.runtimeSha},{cases:10},{cases:true},{externalRequests:1},{unexpectedRequests:1},
  {reportSha256:'unhashed'},{viewports:[390]},{screenshots:[]},{caseObservations:[]}])change(value=>Object.assign(value,patch));
 change(value=>delete value.baselineRef);
 for(const key of flags)change(value=>{value.checks[key]=false;});
 change(value=>{value.checks.extra=true;});
 change(value=>{value.caseObservations[1]=value.caseObservations[0];});
 change(value=>{value.caseObservations.reverse();});
 change(value=>{value.caseObservations[0].text='600001';});
 for(const patch of [{text:'24'},{text:'600000'},{loaded:600000},{sourceCandidateCount:599999},{status:'exact'},
  {visibleSourceTotal:600000},{visibleMarketTotal:'24'},{total:600000}])change(value=>Object.assign(value.caseObservations[1],patch));
 for(const patch of [{total:4},{loaded:24},{status:'partial'},{visibleMarketTotal:'600000'}])
  change(value=>Object.assign(value.caseObservations.find(row=>row.name==='exact-complete-awd-count'),patch));
 for(const patch of [{width:0},{height:11},{width:'16'},{iconRight:54},{aligned:false},{rects:3},{path:'M0 0h1'},
  {hidden:'false'},{stroke:'none'},{stroke:''},{stroke:'x'.repeat(101)},{ariaLabel:'полный'},{extra:true}])
  change(value=>Object.assign(value.caseObservations[2].drawing,patch));
 change(value=>{value.caseObservations.find(row=>row.name==='list-drive-icon').drawing.aligned=false;});
 for(const patch of [{width:1280},{bytes:24},{bytes:8*1024**2+1},{height:0},{height:16001},{pngDecoded:false},{sha256:'broken'}])
  change(value=>Object.assign(value.screenshots[0],patch));
 assert.deepEqual(values.map(value=>japanDriveCountFixtureProofPassed(value,plan)),values.map(()=>false));
 assert.deepEqual(hostProofs(values),values.map(()=>false));
 const nonfinite=structuredClone(proof);nonfinite.caseObservations[2].drawing.width=Infinity;
 assert.equal(japanDriveCountFixtureProofPassed(nonfinite,plan),false);
 assert.equal(japanDriveCountFixtureProofPassed(proof,retained),false);
});

test('report assertions cannot replace actual substantive count and drawing evidence or a clean exact runtime',bound,async t=>{
 const fixture=await artifact(t),bad=[];
 const change=fn=>{const report=structuredClone(fixture.report);fn(report);bad.push(report);};
 for(const patch of [{runtimeDirty:true},{runtimeSha:retained.runtimeSha},{baselineRef:retained.runtimeSha},{externalRequests:1},{unexpectedRequests:1}])
  change(report=>Object.assign(report,patch));
 change(report=>{report.cases[1].text='600000';});
 change(report=>{report.cases[1].visibleSourceTotal=600000;});
 change(report=>{delete report.cases[1].visibleMarketTotal;});
 change(report=>{report.cases[2].drawing.width=0;});
 change(report=>{delete report.cases[2].drawing.ariaLabel;});
 change(report=>{report.cases.pop();});
 change(report=>{report.cases[0]=report.cases[1];});
 change(report=>{report.checks.mobileCount=false;});
 for(const report of bad){await fixture.write(report);await assert.rejects(fixture.read(),/japan_drive_count_browser_report/);}
 await fixture.write(fixture.report);assert.equal((await fixture.read()).passed,true);
});

test('PNG hashes, decoded dimensions, chunk CRC and file manifest are verified independently',bound,async t=>{
 const fixture=await artifact(t),file=path.join(fixture.directory,names[0]),original=await fs.readFile(file);
 await fs.writeFile(file,Buffer.concat([original,Buffer.from('changed')]));
 await assert.rejects(fixture.read(),/japan_drive_count_browser_screenshot/);
 const corrupt=Buffer.from(original);corrupt[corrupt.length-1]^=1;
 await fs.writeFile(file,corrupt);
 const resigned=structuredClone(fixture.report);resigned.screenshots[0].sha256=hash(corrupt);await fixture.write(resigned);
 await assert.rejects(fixture.read(),/japan_drive_browser_png_crc/);
 const wrongWidth=png(1280);await fs.writeFile(file,wrongWidth);
 resigned.screenshots[0]={...resigned.screenshots[0],sha256:hash(wrongWidth),bytes:wrongWidth.length};await fixture.write(resigned);
 await assert.rejects(fixture.read(),/japan_drive_browser_png_header/);
 await fs.writeFile(file,original);const duplicate=structuredClone(fixture.report);duplicate.screenshots[1]=duplicate.screenshots[0];await fixture.write(duplicate);
 await assert.rejects(fixture.read(),/japan_drive_count_browser_screenshot_manifest/);
 await fixture.write(fixture.report);assert.equal((await fixture.read()).passed,true);
});

test('symlinked report, screenshot or artifact directory cannot supply release evidence',bound,async t=>{
 const fixture=await artifact(t),file=path.join(fixture.directory,'report.json'),outside=path.join(fixture.root,'report.json');
 await fs.rename(file,outside);await fs.symlink(outside,file);await assert.rejects(fixture.read(),/japan_drive_count_browser_file/);
 await fs.unlink(file);await fs.rename(outside,file);
 const screenshot=path.join(fixture.directory,names[0]),outsideScreenshot=path.join(fixture.root,names[0]);
 await fs.rename(screenshot,outsideScreenshot);await fs.symlink(outsideScreenshot,screenshot);await assert.rejects(fixture.read(),/japan_drive_count_browser_file/);
 await fs.unlink(screenshot);await fs.rename(outsideScreenshot,screenshot);
 const moved=path.join(fixture.root,'moved');await fs.rename(fixture.directory,moved);await fs.symlink(moved,fixture.directory);
 await assert.rejects(fixture.read(),/japan_drive_count_browser_directory/);
});
