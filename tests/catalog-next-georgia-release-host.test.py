"""Georgia release-host contract tests against real builder output and temp files.

No Docker, SSH, provider, REG, public HTTP or real host paths are used. The
synthetic unpriced rows deliberately have no computed monetary values.
"""
import base64
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import tarfile
import time
import types
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs,urlsplit

REPOSITORY=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('georgia_release_host',REPOSITORY/'scripts/catalog-next/release-host.py')
host=importlib.util.module_from_spec(spec);spec.loader.exec_module(host)


BUILDER=r"""
import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';
import {buildGeorgiaGeneration,georgiaSourceDescriptor} from './scripts/catalog-next/georgia-generation.mjs';
import {completeGeorgiaPreparedPresentation} from './scripts/catalog-next/georgia-prepared-presentation.mjs';
import {buildGeorgiaPreparedPresentationGeneration,buildGeorgiaPreparedPriceComparisonGeneration,buildGeorgiaPriceComparisonGeneration,
 buildGeorgiaPartialPresentationGeneration} from './scripts/catalog-next/georgia-presentation-generation.mjs';
import {captureGeorgiaPresentationSources,verifiedGeorgiaGalleryRecords} from './scripts/catalog-next/georgia-presentation-capture.mjs';
import {createPrivateParserGenerationStorage} from './scripts/catalog-next/parser-market-private-storage.mjs';
import {savePrivateParserGeneration} from './scripts/catalog-next/parser-market-private-generation.mjs';
const input=JSON.parse(await new Promise(resolve=>{let value='';process.stdin.on('data',part=>value+=part);process.stdin.on('end',()=>resolve(value));}));
const hash=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const at='2026-12-05T00:00:00.000Z',runtime='1d5bb7455c162a65bf06e1b20f392122badfad66',collection='a'.repeat(64),sources=['autopapa_georgia_open','myauto_georgia_list'];
const cover='https://autopapa.ge/system/car/photos/008/613/855/medium.jpg?1749760374';let presentationInput,emptyInput;
for(const {count,preserving} of [{count:0,preserving:false},{count:2,preserving:false},{count:0,preserving:true},{count:2,preserving:true}]){
 const items=Array.from({length:count},(_,index)=>({id:hash(sources[index]+':'+(900410+index)).slice(0,24),sourceOfferId:String(900410+index),sourceId:sources[index],
  market:'georgia',offerType:'fixed',status:'active',make:'Synthetic',model:'Unpriced',year:index?2014:2015,sourcePrice:null,
  sourceCurrency:null,totalRub:null,catalogPricingMode:'seller',images:[{id:hash(cover),url:cover,objectKey:'',checksum:'',size:0,mimeType:''}],
  cardImageUrl:cover,operational:{sourceUrl:'https://autopapa.ge/en/usd/chevrolet/trailblazer/'+(900410+index)},updatedAt:at,firstSeenAt:at}));
 const identity={runId:'17',attempt:'1',revision:'b'.repeat(40)},root='catalog/market-rebuild/v1/georgia/runs/17/1/source/';
 const providerReferences=sources.map((sourceId,index)=>({sourceId,identity,sourceRoot:root+'providers/'+sourceId+'/',collectionSha256:String(index+3).repeat(64)}));
 const providers=sources.map((sourceId,index)=>{const n=items.filter(row=>row.sourceId===sourceId).length;
  const paginationProof={version:1,kind:'synthetic-own-provider-pagination-v1',scopeSha256:'c'.repeat(64),pageCount:1,rawRows:n,uniqueSourceIds:n,duplicateRows:0,
   allCanonicalRowsAccountedFor:true,upstreamAtomicSnapshot:false};
  return {sourceId,status:'captured_complete',sourceCount:n,pageCount:1,rawRows:n,paginationProof,providerReference:providerReferences[index],
   sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at};});
 const scope={version:1,kind:'georgia-complete-own-provider-bindings-v1',requiredSourceIds:sources,providerReferences};
 const source={identity,sourceRoot:root,collection:{key:root+'collection.json',bytes:1000,sha256:collection},
  sourceStartedAt:at,sourceObservedAt:at,sourceFinishedAt:at,sourceCount:count,captureComplete:true,marketCoverageComplete:true,
  requiredSourceIds:sources,providerReferences,providers,paginationProof:{version:1,kind:'georgia-provider-pagination-proof-v1',scopeSha256:hash(JSON.stringify(scope)+'\n'),rawRows:count,uniqueSourceIds:count,providers}};
 if(preserving){
  const old='2026-11-24T00:00:00.000Z',retainedRows=items.filter(row=>row.sourceId===sources[1]);
  for(const row of items){row.sourceObservedAt=row.sourceId===sources[1]?old:at;
   if(row.sourceId===sources[1])row.updatedAt=row.firstSeenAt=old;}
  const baseline={version:1,kind:'georgia-retained-published-provider-v1',sourceId:sources[1],rowCount:retainedRows.length,
   snapshotUpdatedAt:old,sourceObservedAt:retainedRows.length?old:null,
   availability:retainedRows.length?'published_provider_available':'published_provider_empty',
   publishedManifestSha256:'d'.repeat(64),publishedMarketEntrySha256:'e'.repeat(64),retainedRowsSha256:hash(retainedRows),
   objectInventorySha256:'f'.repeat(64),objectCount:2,verifiedAt:at,upstreamComplete:false,storageReadbackVerified:true};
  const fresh=providers[0];Object.assign(fresh.paginationProof,{kind:'autopapa-observed-next-chain-proof-v2',
   firstPage:1,terminalPage:1,terminalReceiptSha256:'6'.repeat(64),fixedRequestScope:true,continuousObservedNext:true,
   terminalPagerProven:true,canonicalSelection:'latest_source_observation',terminalReachedAllAdvertisedPages:true,
   requestCount:1,highestAdvertisedPage:1});
  const retained={sourceId:sources[1],status:'retained_previous',sourceCount:baseline.rowCount,rawRows:null,pageCount:null,
   paginationProof:null,sourceObservedAt:baseline.sourceObservedAt,snapshotUpdatedAt:old,baselineSha256:hash(baseline)};
  Object.assign(source,{version:2,kind:'georgia-provider-preserving-source-v2',market:'georgia',sourceCollectionSha:collection,
   totalPageCount:1,assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,freshSourceIds:[sources[0]],
   providerReferences:[providerReferences[0]],providers:[fresh,retained],retainedBaseline:baseline,
   paginationProof:{version:2,kind:'georgia-provider-preserving-proof-v2',freshProviderProofSha256:hash(fresh.paginationProof),
    retainedBaselineSha256:hash(baseline),sourceCount:count},publicationAuthority:false,withdrawalAuthority:false});
 }
 const snapshot={version:1,updatedAt:at,sourceCount:count,items},fx={version:1,market:'georgia',pricingAsOf:at,observedAt:at,
  rates:{USD:{currency:'USD',cbrRate:83.3782,nominal:1,effectiveRate:83.3782,rateDate:'2026-12-05',rateSource:'cbr_live'}}},semanticModels=[];
 const receipt={version:1,kind:'georgia-pricing-context-v1',market:'georgia',pricingMarket:'georgia',runtimeSha:runtime,georgiaBundledKnowledgeReceiptSha256:'a'.repeat(64),
  sourceObservedAt:at,pricingAsOf:at,sourceBinding:{sourceCollectionSha:collection,sourceDescriptorSha256:hash(georgiaSourceDescriptor(source))},sourceSnapshotSha256:hash(snapshot),
  semanticModelsSha256:hash(semanticModels),counts:{sourceOffers:count},fxBatch:{receipt:fx,receiptSha256:hash(fx)}};
 const context={receipt,receiptSha256:hash(receipt)},cityPrices=Object.fromEntries(items.map(row=>[row.id,{baseRub:null,
  values:{'Красноярск':null,__unquoted__:null},quoteStatuses:{'Красноярск':'estimated',__unquoted__:'needs_quote'},patches:{}}]));
 const batch={completed:true,kind:'georgia-pricing-batch-v1',market:'georgia',pricingMarket:'georgia',contextReceiptSha256:context.receiptSha256,
  sourceCollectionSha:collection,runtimeSha:runtime,sourceObservedAt:at,pricingAsOf:at,networkAttempts:0,storageWrites:0,unsealedReads:0,
  deliveryCities:['Красноярск'],deliveryTariffVersion:'synthetic-schema-fixture',deliveryQuoteStatuses:{'Красноярск':'estimated'},offers:items,
  dispositions:items.map((row,index)=>({id:row.id,sourceOfferId:row.sourceOfferId,state:'unpriced',admitted:index===0,
   reason:index===0?'needs_data':'before_2015',missing:['source_price']})),cityPrices,calculations:{}};
 const args={source,context,normalizedSnapshot:snapshot,semanticModels,preparedBatch:batch};
 const generation=await buildGeorgiaGeneration({...args,generationId:'gen_georgia_'+(count+(preserving?110:10))+'_1',outputDirectory:path.join(input.directory,(preserving?'preserving-':'')+count)});
 if(preserving&&count===2)presentationInput={args,generation,fxBatch:receipt.fxBatch};
 if(!preserving&&count===0)emptyInput={args,generation,fxBatch:receipt.fxBatch};
}
// Real production producers, genuine refusal/retention proofs and SQLite are
// exercised with explicit offline HTTP responses and private in-memory bytes.
const objects=new Map(),rawStorage={market:'georgia',assertPrivateBucket:async()=>({verified:true}),
 read:async key=>objects.has(key)?{found:true,data:Buffer.from(objects.get(key))}:{found:false,data:null},
 write:async(key,bytes,condition)=>{if(condition.ifNoneMatch!=='*'||objects.has(key))throw Error('fixture_immutable');objects.set(key,Buffer.from(bytes));}};
const html=await fs.readFile('tests/fixtures/catalog-next/autopapa-gallery-900410.html');
const xml='<ValCurs Date="04.12.2026"><Valute ID="R01235"><CharCode>USD</CharCode><Nominal>1</Nominal><Value>82,3782</Value></Valute></ValCurs>';
const now=()=> '2026-12-07T00:00:00.000Z',assertAuthority=async()=>true;
const request=status=>async url=>{const gallery=url.startsWith('https://autopapa.ge/');
 const response=new Response(gallery?(status===200?html:'source unavailable'):xml,{status:gallery?status:200,
  headers:{'content-type':gallery?'text/html':'application/xml'}});Object.defineProperty(response,'url',{value:url});return response;};
async function fixture(runId,generation,selected=presentationInput){
 const directory=path.join(input.directory,'work-'+runId);await fs.mkdir(directory);
 const owner={runId:String(runId),attempt:'1',revision:'b'.repeat(40)};
 generation??=await buildGeorgiaGeneration({...selected.args,generationId:'gen_georgia_'+runId+'_1',outputDirectory:path.join(directory,'base')});
 const pricingContextArchive=path.join(directory,'PRICING_CONTEXT.tar.gz');await fs.writeFile(pricingContextArchive,'explicit offline archive bytes');
 const prepared={...selected.args,generation,fxBatch:selected.fxBatch,
  paths:{directory,generation:path.dirname(generation.manifestPath)}};
 const storage=createPrivateParserGenerationStorage({market:'georgia',owner,storage:rawStorage});
 return {prepared,pricingContextArchive,owner,storage,assertAuthority,now};
}
async function save(f,generation,files){
 const saved=await savePrivateParserGeneration({market:'georgia',owner:f.owner,storage:f.storage,files,
  binding:{market:'georgia',generationId:generation.manifest.generationId,runtimeSha:runtime,
   sourceDescriptorSha256:generation.manifest.files.source.sha256,generationManifestSha256:generation.manifestSha256}});
 const m=generation.manifest,reference={generationId:m.generationId,manifestSha256:generation.manifestSha256,runtimeSha:runtime,
  sourceObservedAt:m.sourceObservedAt,pricingAsOf:m.pricingAsOf,sourceRoot:m.source.sourceRoot,
  sourceReceiptSha256:m.source.sourceCollectionSha,receiptSha256:saved.receiptSha256,owner:f.owner};
 return {...saved,reference,previousGeneration:{reference,storage:rawStorage}};
}
const fullFixture=await fixture(112,presentationInput.generation);
const full=await completeGeorgiaPreparedPresentation({...fullFixture,request:request(200)});
await fs.cp(path.dirname(full.generation.manifestPath),path.join(input.directory,'presentation-full'),{recursive:true});
const saved=await save(fullFixture,full.generation,full.files);
const retainedFixture=await fixture(113);
const retained=await completeGeorgiaPreparedPresentation({...retainedFixture,request:request(403),previousGeneration:saved.previousGeneration});
await fs.cp(path.dirname(retained.generation.manifestPath),path.join(input.directory,'presentation-retained'),{recursive:true});
const base=fullFixture.prepared.generation,historicalFx=full.generation.presentation.historicalFx;
const comparison=await buildGeorgiaPreparedPriceComparisonGeneration({preparedGeneration:base,pricingContextArchive:fullFixture.pricingContextArchive,
 context:fullFixture.prepared.context,source:fullFixture.prepared.source,generationId:base.manifest.generationId,
 outputDirectory:path.join(input.directory,'presentation-price'),historicalFx});
const baseFiles=Object.fromEntries(Object.values(base.manifest.files).map(pin=>[pin.name,path.join(fullFixture.prepared.paths.generation,pin.name)]));
baseFiles['GENERATION.json']=base.manifestPath;baseFiles['PRICING_CONTEXT.tar.gz']=fullFixture.pricingContextArchive;
// The base has not been privately saved under run112, whose completed derivative
// already owns that prefix; this exact local parent receipt is the builder input.
const basePins=await Promise.all(Object.entries(baseFiles).map(async([name,file])=>{const bytes=await fs.readFile(file);return {name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),parts:[]};}));
const parentReceipt={version:1,kind:'georgia-private-generation-v1',market:'georgia',owner:fullFixture.owner,
 root:fullFixture.storage.root,binding:{market:'georgia',generationId:base.manifest.generationId,runtimeSha:runtime,
  sourceDescriptorSha256:base.files.source.sha256,generationManifestSha256:base.manifestSha256},files:basePins,
 totalBytes:basePins.reduce((sum,pin)=>sum+pin.bytes,0),storedBytes:0,published:false,liveCatalogWrites:0,deletions:0};
const expectedParentReference={...saved.reference,manifestSha256:base.manifestSha256,receiptSha256:hash(parentReceipt)};
await fs.copyFile(fullFixture.pricingContextArchive,path.join(fullFixture.prepared.paths.generation,'PRICING_CONTEXT.tar.gz'));
const derivativeArgs={parentDirectory:fullFixture.prepared.paths.generation,parentReceipt,expectedParentReference,historicalFx};
await buildGeorgiaPriceComparisonGeneration({...derivativeArgs,generationId:'gen_georgia_114_1',outputDirectory:path.join(input.directory,'presentation-saved-price')});
const partialFixture=await fixture(115),captureDirectory=path.join(partialFixture.prepared.paths.directory,'capture');await fs.mkdir(captureDirectory);
const captured=await captureGeorgiaPresentationSources({offers:partialFixture.prepared.normalizedSnapshot.items,currentFxBatch:presentationInput.fxBatch,
 directory:captureDirectory,storage:partialFixture.storage,assertAuthority,request:request(200),now});
const records=[];for await(const record of verifiedGeorgiaGalleryRecords(captured.gallerySourceFile))records.push(record);
const row=records[0],expectedGallery={sourceId:sources[0],sourceOfferId:row.sourceOfferId,offerId:row.offerId,sourceUrl:row.sourceUrl,
 observedAt:row.observedAt,body:row.body,imageCount:row.gallery.images.length,gallerySha256:row.gallery.gallerySha256};
await buildGeorgiaPartialPresentationGeneration({...derivativeArgs,generationId:'gen_georgia_115_1',outputDirectory:path.join(input.directory,'presentation-partial'),
 galleryRecords:records,gallerySourceFile:captured.gallerySourceFile,expectedGallery});
const emptyFixture=await fixture(116,null,emptyInput),emptyDirectory=path.join(emptyFixture.prepared.paths.directory,'capture');await fs.mkdir(emptyDirectory);
const emptyJournal=path.join(emptyDirectory,'GALLERY_SOURCE.ndjson');await fs.writeFile(emptyJournal,'');
// The low-level producer accepts an empty, sealed full census. The ordinary
// capture path refuses an empty census and the cycle skips empty sources.
const emptySource={filename:emptyJournal,name:'GALLERY_SOURCE.ndjson',bytes:0,sha256:hash(''),parts:[],durableReadbackVerified:true};
await buildGeorgiaPreparedPresentationGeneration({preparedGeneration:emptyFixture.prepared.generation,pricingContextArchive:emptyFixture.pricingContextArchive,
 context:emptyFixture.prepared.context,source:emptyFixture.prepared.source,generationId:'gen_georgia_116_1',
 outputDirectory:path.join(input.directory,'presentation-empty'),galleryRecords:[],gallerySourceFile:emptySource,historicalFx});
console.log('built');
"""


class GeorgiaReleaseHostTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # The source pin remains null until a real Green acceptance exists.
        # Only this isolated schema-test module gets an in-memory unit image.
        if host.GEORGIA_LOCAL_RETAINED_IMAGE is None:
            assert host.georgia_local_binding_ready() is False
            image_patch=patch.object(host,'GEORGIA_LOCAL_RETAINED_IMAGE','sha256:'+'a'*64)
            image_patch.start();cls.addClassCleanup(image_patch.stop)
        cls.builder_temp=tempfile.TemporaryDirectory(prefix='georgia-release-builder-')
        result=subprocess.run(['node','--import','tsx','--input-type=module','-e',BUILDER],cwd=REPOSITORY,
            input=json.dumps({'directory':cls.builder_temp.name,'scope':'c'*64}),text=True,
            stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
        if result.returncode: raise AssertionError(result.stderr)
        assert result.stdout.strip()=='built',result.stdout

    @classmethod
    def tearDownClass(cls): cls.builder_temp.cleanup()

    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='georgia-release-host-');self.base=Path(self.temp.name)
        self.addCleanup(self.temp.cleanup)
        original=Path.lstat
        def root_owned(path,*args,**kwargs):
            info=original(path,*args,**kwargs)
            if path.is_relative_to(self.base):
                values=list(info);values[4]=0;return os.stat_result(values)
            return info
        self.patch=patch.object(Path,'lstat',root_owned);self.patch.start();self.addCleanup(self.patch.stop)
        self.georgia_root=self.base/'georgia';self.georgia_root.mkdir(mode=0o755);(self.georgia_root/'generations').mkdir(mode=0o755)
        self.georgia_patch=patch.object(host,'GEORGIA_LOCAL_ROOT',self.georgia_root);self.georgia_patch.start();self.addCleanup(self.georgia_patch.stop)
        self.target,self.manifest=self.install(2)
        self.korea={'generationId':'gen_korea_100_1','manifestSha256':'c'*64}
        self.uae={'generationId':'gen_uae_100_1','manifestSha256':'d'*64}
        self.green={'generationId':'gen_green_100_1','manifestSha256':'8'*64}
        self.knowledge={'version':1,'kind':'georgia-accepted-bundled-knowledge-v1','runtimeSha':host.GEORGIA_BUNDLED_RUNTIME,
            'runtimeTree':host.GEORGIA_BUNDLED_RUNTIME_TREE,'imageId':host.GEORGIA_LOCAL_RETAINED_IMAGE,
            'gitInventorySha256':host.GEORGIA_BUNDLED_GIT_INVENTORY_SHA256,'receiptSha256':'a'*64,
            'files':250,'bytes':250,'verifiedArchiveFiles':270,'verifiedArchiveBytes':270,'archivesRead':7,
            'rootFilesystemReadOnly':False,'mountOverridesPresent':False,'filesystemEqualityVerified':True}
        self.plan={**host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF,'mode':'code-update','codeScope':host.GEORGIA_LOCAL_CODE_SCOPE,
            'runtimeFiles':sorted(host.GEORGIA_LOCAL_CODE_FILES),'acceptancePolicy':host.GEORGIA_LOCAL_TIMING_POLICY,
            'georgiaTarget':self.target,'preservedKoreaTarget':self.korea,'preservedUaeTarget':self.uae,'preservedGreenTarget':self.green,
            'georgiaBundledKnowledge':self.knowledge,
            'nonce':'e'*32,'generationManifestSha256':'f'*64}
        self.oracle={'version':1,'runtimeSha':self.plan['runtimeSha'],'generationManifestSha256':self.plan['generationManifestSha256'],
            'cases':[{'name':'retained-'+str(n),'path':'/api/catalog/search?market=china&fixture='+str(n),'total':0,'ids':[],'totalRub':[]} for n in range(8)]}
        for name,target in [('read_korea_local_target',self.korea),('read_uae_local_target',self.uae),('read_green_local_target',self.green)]:
            p=patch.object(host,name,side_effect=lambda target=target:copy.deepcopy(target));p.start();self.addCleanup(p.stop)

    def install(self,count):
        source=Path(self.builder_temp.name)/str(count);manifest=json.loads((source/'GENERATION.json').read_bytes())
        directory=self.georgia_root/'generations'/manifest['generationId'];directory.mkdir(mode=0o755)
        for name in host.GENERATION_FILES:
            shutil.copyfile(source/name,directory/name);(directory/name).chmod(0o400)
        target={'generationId':manifest['generationId'],'manifestSha256':host.file_sha(directory/'GENERATION.json')}
        self.accept(target);return target,manifest

    def accept(self,target):
        pointer=self.georgia_root/'accepted.json'
        if pointer.exists():pointer.chmod(0o600)
        pointer.write_bytes(host.json_bytes({'version':1,'kind':'georgia-local-accepted-v1','market':'georgia','current':target,'rollback':None}));pointer.chmod(0o600)

    def assert_refused(self,call,reason):
        with self.assertRaisesRegex(host.ReleaseError,'^china_host_'+reason+'$'):call()

    def container(self):
        return {'Id':'c'*64,'Image':host.GEORGIA_LOCAL_RETAINED_IMAGE,
            'Config':{'Env':['AVTOCENA_RELEASE_SHA='+host.GEORGIA_LOCAL_RETAINED],'Volumes':{}},
            'HostConfig':{'ReadonlyRootfs':False,'Binds':[],'Mounts':[],'Tmpfs':{},'VolumesFrom':[]},'Mounts':[]}

    def archives(self,mutation=None,mutation_archive=None):
        """Real tar parsing with all exact 270 paths and synthetic JSON bodies.
        Only expected Git blob OIDs are replaced; no host or Docker I/O occurs."""
        selected=copy.deepcopy(host.GEORGIA_BUNDLED_GIT_FILES);ancillary=copy.deepcopy(host.GEORGIA_BUNDLED_ANCILLARY_GIT_FILES)
        bodies={row['path']:host.json_bytes({'syntheticPath':row['path']}) for row in selected+ancillary}
        for row in selected+ancillary:
            raw=bodies[row['path']];row['gitBlobSha1']=hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
        inventory=sorted(selected+ancillary,key=lambda row:row['path']);calls=[];archives={}
        for filename in host.GEORGIA_BUNDLED_ARCHIVES:
            relative=filename.removeprefix('/app/');directory=filename in host.GEORGIA_BUNDLED_DIRECTORY_ARCHIVES;root=Path(filename).name
            rows=[(name,body) for name,body in bodies.items() if name.startswith(relative+'/')] if directory else [(relative,bodies[relative])]
            stream=io.BytesIO()
            with tarfile.open(fileobj=stream,mode='w',format=tarfile.PAX_FORMAT) as archive:
                if directory:
                    directories={relative}|{str(parent) for name,_ in rows for parent in Path(name).parents if str(parent).startswith(relative+'/')}
                    for folder in sorted(directories):
                        member=tarfile.TarInfo(root+folder[len(relative):]);member.type=tarfile.DIRTYPE;member.mode=0o755;archive.addfile(member)
                for name,body in rows:
                    member=tarfile.TarInfo(root+'/'+name[len(relative)+1:] if directory else root);member.size=len(body);member.mode=0o644
                    member.mtime=1.25
                    if mutation and filename==(mutation_archive or host.GEORGIA_BUNDLED_ARCHIVES[0]) and name==rows[0][0]:
                        value=mutation(archive,member,body)
                        if value is None:continue
                        member,body=value
                    archive.addfile(member,io.BytesIO(body))
            archives[filename]=stream.getvalue()
        class Response:
            status=200
            def __init__(self,method,filename):
                self.stream=io.BytesIO(b'' if method=='HEAD' else archives[filename]);self.filename=filename
            def read(self,size):return self.stream.read(size)
            def getheader(self,name):
                if name!='X-Docker-Container-Path-Stat':return None
                file=self.filename.removeprefix('/app/');directory=file not in bodies
                value={'name':Path(self.filename).name,'size':0 if directory else len(bodies[file]),
                       'mode':(1<<31)|0o755 if directory else 0o644,'linkTarget':'','mtime':'fixed-fixture'}
                return base64.b64encode(host.json_bytes(value)).decode()
        class Docker:
            def request(self,method,target):
                filename=parse_qs(urlsplit(target).query)['path'][0];calls.append((method,filename));self.response=Response(method,filename)
            def getresponse(self):return self.response
            def close(self):pass
        return selected,ancillary,inventory,bodies,calls,archives,Docker

    def verify_archives(self,fixture):
        selected,ancillary,inventory,bodies,calls,archives,docker=fixture
        with patch.object(host,'GEORGIA_BUNDLED_GIT_FILES',selected),patch.object(host,'GEORGIA_BUNDLED_ANCILLARY_GIT_FILES',ancillary),\
             patch.object(host,'GEORGIA_BUNDLED_GIT_INVENTORY_SHA256',host.canonical_sha(inventory)),patch.object(host,'Docker',docker):
            return host.verify_georgia_bundled_knowledge(self.container())

    def live(self,empty=False):
        return {'version':1,'kind':'georgia-local-browser-v1','codeScope':host.GEORGIA_LOCAL_CODE_SCOPE,'release':self.plan['runtimeSha'],
            'nonce':self.plan['nonce'],'generationManifestSha256':self.plan['generationManifestSha256'],
            'oracleSha256':host.sha(host.json_bytes(self.oracle)),'georgiaTarget':self.target,
            'timingPolicy':host.GEORGIA_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,'passed':True,
            **{key:True for key in ('catalogPassed','filterPassed','paginationPassed','identityPassed','readOnlyBrowserFence','generationPinnedPassed','backNavigationPassed')},
            'emptyComplete':empty,'detailCase':'not_applicable_complete_empty' if empty else 'unpriced','sameCityDetailPassed':None if empty else True,
            'productionMutations':0,'directSupplierApiRequests':0,'unexpectedRequests':0,'apiRequests':6,'siteRequests':9,'elapsedMs':1000,
            'checkedAt':'2026-12-05T01:00:00.000Z'}

    def instance(self):
        obj=object.__new__(host.Host);obj.plan=copy.deepcopy(self.plan);obj.directory=self.base/'release';obj.directory.mkdir(exist_ok=True)
        obj.port=3010;obj.verify_candidate=lambda:None;obj.switched=True;obj.accepted=False;obj.verdict_deadline=time.monotonic()+60
        (obj.directory/'acceptance.json').write_bytes(host.json_bytes(self.oracle))
        return obj

    def envelope(self,obj,live=None):
        live=live or self.live();raw=host.json_bytes(live)
        timing={'version':1,'kind':'georgia-server-timing-observation-v1','release':self.plan['runtimeSha'],'nonce':self.plan['nonce'],
            'timingPolicy':host.GEORGIA_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,'healthSeconds':0.1}
        (obj.directory/'SERVER_TIMING.json').write_bytes(host.json_bytes(timing))
        details={'version':1,'kind':'georgia-code-browser-details-v1','release':self.plan['runtimeSha'],'nonce':self.plan['nonce'],
            'generationManifestSha256':self.plan['generationManifestSha256'],'precedingSpeedReportSha256':host.sha(raw),'passed':True,
            'timingPolicy':host.GEORGIA_LOCAL_TIMING_POLICY,'speedGateRequired':False,'speedPassed':None,'timingObserved':True,
            'oracleSha256':live['oracleSha256'],'georgiaReport':base64.b64encode(raw).decode(),'georgiaReportSha256':host.sha(raw),
            'georgiaTarget':self.target,'preservedKoreaTarget':self.korea,'preservedUaeTarget':self.uae,'preservedGreenTarget':self.green,
            'retainedChinaOraclePassed':True,'retainedKoreaPointerPassed':True,'retainedUaePointerPassed':True,'retainedGreenPointerPassed':True,
            'unrelatedBrowserBenchmarksExecuted':False,'serverTiming':timing}
        return {'speedBase64':base64.b64encode(raw).decode(),'detailsBase64':base64.b64encode(host.json_bytes(details)).decode()},details

    def test_bound_source_pricing_and_fixture_proofs_reject_changed_bytes_or_missing_market_preservation(self):
        self.assertTrue(host.georgia_local_binding_ready());self.assertEqual(len(host.GEORGIA_LOCAL_CODE_FILES),72)
        self.assertTrue(host.georgia_local_plan(self.plan));self.assertTrue(host.georgia_local_source_passed(host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF,self.plan))
        for fields in ({'runtimeSha':'0'*40},{'retainedRuntime':'f'*40},{'runtimeFiles':[]},{'countAcceptance':'invented'}):
            self.assertFalse(host.georgia_local_plan({**self.plan,**fields}))
        projection={'version':1,'kind':'georgia-local-pricing-projection-v1','retainedRuntime':host.GEORGIA_LOCAL_RETAINED,
            'runtimeSha':self.plan['runtimeSha'],'reviewedManifestSha256':host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
            'originalPricingFiles':host.GEORGIA_LOCAL_PRICING_ORIGINALS,
            **{key:True for key in ('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')}}
        proof={'georgiaLocalPricingProjection':projection,'protectedPricingPathsUnchanged':False,'otherProtectedPricingPathsUnchanged':True,
            'runtimeSha':self.plan['runtimeSha'],'runtimeTree':self.plan['runtimeTree'],'pricingRuntimeSha':'64c6338e0db23c8999096bceefbf113c0136fe15',
            'pricingRuntimeTree':'d2fc1f171316bfb0dc76f09e90409d4d7336f6b3','retainedPricingToServingDiffSha256':'4d74bc26bc0c756384c6a0c4c055b0959c188e1384c075fc54676a5f40ba6957'}
        self.assertTrue(host.serving_pricing_compatibility_passed(proof,self.plan))
        self.assertFalse(host.serving_pricing_compatibility_passed({**proof,
            'retainedPricingToServingDiffSha256':'2ce15638a88c834052e6f8ffd76078cb296289c8bd7ddaabb4feacbf61807846'},self.plan))
        for key in ('formulasUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved'):
            changed=copy.deepcopy(proof);changed['georgiaLocalPricingProjection'][key]=False
            self.assertFalse(host.serving_pricing_compatibility_passed(changed,self.plan))
        fixture={'version':1,'kind':'georgia-local-fixtures-v1','mode':'controlled-runtime-fixture','runtimeSha':self.plan['runtimeSha'],
            'runtimeTree':self.plan['runtimeTree'],'reviewedManifestSha256':host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
            'passed':True,'reportSha256':'f'*64,'cases':6,'screenshots':[{'name':str(width)+'-'+kind+'.png','sha256':'d'*64,'bytes':100}
             for width in (390,1440) for kind in ('catalog','detail')]}
        self.assertTrue(host.georgia_local_fixture_passed(fixture,self.plan))
        self.assertFalse(host.georgia_local_fixture_passed({**fixture,'cases':5},self.plan))
        self.assertFalse(host.georgia_local_fixture_passed({**fixture,'passed':False},self.plan))
        image={**self.plan,'protectedPathExceptions':copy.deepcopy(host.GEORGIA_LOCAL_PROTECTED_EXCEPTIONS),
            'georgiaLocalReviewedSource':host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF,'georgiaLocalFixtures':fixture,'servingCompatibility':proof}
        self.assertTrue(host.georgia_local_image_passed(image,self.plan))
        self.assertEqual(host.GEORGIA_LOCAL_PROTECTED_EXCEPTIONS,['apps/web/lib/encyclopedia/calculation-index.ts'])
        for exceptions in (None,[],host.GEORGIA_LOCAL_PROTECTED_EXCEPTIONS*2,
                           host.GEORGIA_LOCAL_PROTECTED_EXCEPTIONS+['packages/engine/src/index.ts'],
                           ['apps/web/lib/catalog/live-business-pricing.ts']):
            self.assertFalse(host.georgia_local_image_passed({**image,'protectedPathExceptions':exceptions},self.plan))
        changed=copy.deepcopy(image);changed['servingCompatibility']['georgiaLocalPricingProjection']['encyclopediaBytesPreserved']=False
        self.assertFalse(host.georgia_local_image_passed(changed,self.plan))
        self.assertFalse(host.georgia_local_image_passed(image,{**self.plan,'codeScope':host.UAE_LOCAL_CODE_SCOPE}))

    def test_exact_image_proofs_bind_to_transport_identity_without_duplicating_reviewed_files(self):
        # The CODE106 image passed the controller and full image-receipt gate,
        # but the native transport plan intentionally has no runtimeFiles.
        # Explicit synthetic receipt exercises the independent source, fixture
        # and pricing validators. It is never saved or used as native evidence.
        plan=json.loads(subprocess.run(['node','--input-type=module','-e',
            "import {GEORGIA_PRESENTATION_RETAINED_SERVING_PLAN as p} from './scripts/catalog-next/georgia-presentation-code-scope.mjs';console.log(JSON.stringify(p));"],
            cwd=REPOSITORY,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True).stdout)
        image={**plan,'protectedPathExceptions':host.GEORGIA_LOCAL_PROTECTED_EXCEPTIONS,
            'georgiaLocalReviewedSource':copy.deepcopy(host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF),
            'georgiaLocalFixtures':{'version':1,'kind':'georgia-local-fixtures-v1','mode':'controlled-runtime-fixture',
                'runtimeSha':plan['runtimeSha'],'runtimeTree':plan['runtimeTree'],'reviewedManifestSha256':host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
                'passed':True,'reportSha256':'a'*64,'cases':6,'screenshots':[{'name':str(width)+'-'+kind+'.png','sha256':'b'*64,'bytes':100}
                    for width in (390,1440) for kind in ('catalog','detail')]},
            'servingCompatibility':{'runtimeSha':plan['runtimeSha'],'runtimeTree':plan['runtimeTree'],
                'pricingRuntimeSha':plan['pricingRuntimeSha'],'pricingRuntimeTree':plan['pricingRuntimeTree'],
                'retainedPricingToServingDiffSha256':json.loads(subprocess.check_output(['node','--input-type=module','-e',
                    "import {GEORGIA_LOCAL_RETAINED_SERVING_PLAN as p} from './scripts/catalog-next/georgia-local-code-scope.mjs';console.log(JSON.stringify(p.pricingToServingDiffSha256))"],cwd=REPOSITORY)),
                'protectedPricingPathsUnchanged':False,'otherProtectedPricingPathsUnchanged':True,
                'georgiaLocalPricingProjection':{'version':1,'kind':'georgia-local-pricing-projection-v1','runtimeSha':plan['runtimeSha'],
                    'retainedRuntime':host.GEORGIA_LOCAL_RETAINED,'reviewedManifestSha256':host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256'],
                    'originalPricingFiles':host.GEORGIA_LOCAL_PRICING_ORIGINALS,
                    **{key:True for key in ('formulasUnchanged','chinaPricingUnchanged','koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')}}}}
        identity_keys=('codeScope','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')
        transport={key:image[key] for key in identity_keys}
        self.assertNotIn('runtimeFiles',transport)
        self.assertFalse(host.georgia_local_plan(transport))
        self.assertTrue(host.georgia_local_image_passed(image,transport))
        for key in identity_keys:
            changed=copy.deepcopy(transport);changed[key]='different'
            self.assertFalse(host.georgia_local_image_passed(image,changed),key)
        for files in (None,[],image['runtimeFiles'][:-1],image['runtimeFiles']+[image['runtimeFiles'][0]]):
            changed=copy.deepcopy(image)
            if files is None:changed.pop('runtimeFiles')
            else:changed['runtimeFiles']=files
            self.assertFalse(host.georgia_local_image_passed(changed,transport))
        self.assertFalse(host.georgia_local_image_passed(image,{**transport,'runtimeFiles':[]}))
        changed=copy.deepcopy(image);changed['georgiaLocalReviewedSource']['files']-=1
        self.assertFalse(host.georgia_local_image_passed(changed,transport))
        changed=copy.deepcopy(image);changed['georgiaLocalFixtures']['runtimeTree']='f'*40
        self.assertFalse(host.georgia_local_image_passed(changed,transport))
        changed=copy.deepcopy(image);changed['servingCompatibility']['georgiaLocalPricingProjection']['formulasUnchanged']=False
        self.assertFalse(host.georgia_local_image_passed(changed,transport))

    def test_presentation_image_transport_requires_exact_new_source_fixture_and_unchanged_accepted_pricing(self):
        plan=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            "import {GEORGIA_UI_RETAINED_SERVING_PLAN as p} from './scripts/catalog-next/georgia-ui-code-scope.mjs';console.log(JSON.stringify(p));"],cwd=REPOSITORY))
        self.assertTrue(host.georgia_presentation_plan(plan))
        exact=host.GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF
        projection={'version':1,'kind':'georgia-presentation-pricing-projection-v1',
            'runtimeSha':plan['runtimeSha'],'retainedRuntime':plan['retainedRuntime'],
            'reviewedManifestSha256':exact['manifestSha256'],
            'originalPricingFiles':copy.deepcopy(host.GEORGIA_PRESENTATION_PRICING_ORIGINALS),
            **{key:True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
                'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')}}
        fixture={'version':1,'kind':'georgia-local-fixtures-v1','mode':'controlled-runtime-fixture',
            'runtimeSha':plan['runtimeSha'],'runtimeTree':plan['runtimeTree'],'reviewedManifestSha256':exact['manifestSha256'],
            'passed':True,'reportSha256':'a'*64,'cases':6,'screenshots':[{'name':str(width)+'-'+kind+'.png','sha256':'b'*64,'bytes':100}
                for width in (390,1440) for kind in ('catalog','detail')]}
        image={**plan,'protectedPathExceptions':[],'georgiaLocalReviewedSource':copy.deepcopy(exact),
            'georgiaLocalFixtures':fixture,'servingCompatibility':{
                'runtimeSha':plan['runtimeSha'],'runtimeTree':plan['runtimeTree'],
                'pricingRuntimeSha':plan['pricingRuntimeSha'],'pricingRuntimeTree':plan['pricingRuntimeTree'],
                'retainedPricingToServingDiffSha256':'eca9ca71c2472ba155476b494ce9f08189da97e9072b3e2310da0810d43bb7ea',
                'protectedPricingPathsUnchanged':False,'otherProtectedPricingPathsUnchanged':True,
                'georgiaLocalPricingProjection':projection}}
        transport={key:plan[key] for key in ('codeScope','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')}
        self.assertNotIn('runtimeFiles',transport)
        self.assertTrue(host.georgia_local_image_passed(image,transport))
        for field,value in [('georgiaLocalReviewedSource',host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF),
                            ('protectedPathExceptions',host.GEORGIA_LOCAL_PROTECTED_EXCEPTIONS),
                            ('runtimeFiles',host.GEORGIA_LOCAL_CODE_FILES)]:
            changed=copy.deepcopy(image);changed[field]=copy.deepcopy(value)
            self.assertFalse(host.georgia_local_image_passed(changed,transport),field)
        for field,value in [('acceptedPricingPathsUnchanged',False),('originalPricingFiles',{}),
                            ('retainedRuntime',host.GEORGIA_LOCAL_RETAINED),('encyclopediaBytesPreserved',False)]:
            changed=copy.deepcopy(image);changed['servingCompatibility']['georgiaLocalPricingProjection'][field]=value
            self.assertFalse(host.georgia_local_image_passed(changed,transport),field)
        changed=copy.deepcopy(image);changed['georgiaLocalFixtures']['reviewedManifestSha256']=host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256']
        self.assertFalse(host.georgia_local_image_passed(changed,transport))
        changed=copy.deepcopy(image);changed['servingCompatibility']['retainedPricingToServingDiffSha256']='f'*64
        self.assertFalse(host.georgia_local_image_passed(changed,transport))

    def test_ui_image_transport_requires_exact_new_source_fixture_and_unchanged_accepted_pricing(self):
        plan=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            "import {GEORGIA_FILTER_RETAINED_SERVING_PLAN as p} from './scripts/catalog-next/georgia-filter-code-scope.mjs';console.log(JSON.stringify(p));"],cwd=REPOSITORY))
        self.assertTrue(host.georgia_ui_plan(plan))
        exact=host.GEORGIA_UI_EXACT_SOURCE_PROOF
        projection={'version':1,'kind':'georgia-ui-pricing-projection-v1',
            'runtimeSha':plan['runtimeSha'],'retainedRuntime':plan['retainedRuntime'],
            'reviewedManifestSha256':exact['manifestSha256'],
            'originalPricingFiles':copy.deepcopy(host.GEORGIA_UI_PRICING_ORIGINALS),
            **{key:True for key in ('acceptedPricingPathsUnchanged','formulasUnchanged','chinaPricingUnchanged',
                'koreaPricingUnchanged','uaePricingUnchanged','greenPricingUnchanged','encyclopediaBytesPreserved')}}
        fixture={'version':1,'kind':'georgia-local-fixtures-v1','mode':'controlled-runtime-fixture',
            'runtimeSha':plan['runtimeSha'],'runtimeTree':plan['runtimeTree'],'reviewedManifestSha256':exact['manifestSha256'],
            'passed':True,'reportSha256':'a'*64,'cases':6,'screenshots':[{'name':str(width)+'-'+kind+'.png','sha256':'b'*64,'bytes':100}
                for width in (390,1440) for kind in ('catalog','detail')]}
        fixture.update({key:True for key in host.GEORGIA_UI_FIXTURE_FLAGS})
        image={**plan,'protectedPathExceptions':[],'georgiaLocalReviewedSource':copy.deepcopy(exact),
            'georgiaLocalFixtures':fixture,'servingCompatibility':{
                'runtimeSha':plan['runtimeSha'],'runtimeTree':plan['runtimeTree'],
                'pricingRuntimeSha':plan['pricingRuntimeSha'],'pricingRuntimeTree':plan['pricingRuntimeTree'],
                'retainedPricingToServingDiffSha256':host.GEORGIA_UI_RETAINED_PRICING_DIFF,
                'protectedPricingPathsUnchanged':False,'otherProtectedPricingPathsUnchanged':True,
                'georgiaLocalPricingProjection':projection}}
        transport={key:plan[key] for key in ('codeScope','retainedRuntime','runtimeSha','runtimeTree','runtimeDiffSha256','acceptancePolicy')}
        self.assertNotIn('runtimeFiles',transport)
        self.assertTrue(host.georgia_local_image_passed(image,transport))
        for field,value in [('georgiaLocalReviewedSource',host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF),
                            ('protectedPathExceptions',host.GEORGIA_LOCAL_PROTECTED_EXCEPTIONS),
                            ('runtimeFiles',host.GEORGIA_LOCAL_CODE_FILES)]:
            changed=copy.deepcopy(image);changed[field]=copy.deepcopy(value)
            self.assertFalse(host.georgia_local_image_passed(changed,transport),field)
        for field,value in [('acceptedPricingPathsUnchanged',False),('originalPricingFiles',{}),
                            ('retainedRuntime',host.GEORGIA_LOCAL_RETAINED),('encyclopediaBytesPreserved',False)]:
            changed=copy.deepcopy(image);changed['servingCompatibility']['georgiaLocalPricingProjection'][field]=value
            self.assertFalse(host.georgia_local_image_passed(changed,transport),field)
        changed=copy.deepcopy(image);changed['georgiaLocalFixtures']['reviewedManifestSha256']=host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['manifestSha256']
        self.assertFalse(host.georgia_local_image_passed(changed,transport))
        changed=copy.deepcopy(image);changed['servingCompatibility']['retainedPricingToServingDiffSha256']='f'*64
        self.assertFalse(host.georgia_local_image_passed(changed,transport))

        for key in host.GEORGIA_UI_FIXTURE_FLAGS:
            changed=copy.deepcopy(image);del changed['georgiaLocalFixtures'][key]
            self.assertFalse(host.georgia_local_image_passed(changed,transport),key)
            changed['georgiaLocalFixtures'][key]=False
            self.assertFalse(host.georgia_local_image_passed(changed,transport),key)

    def test_actual_builder_nonempty_and_empty_manifests_source_descriptor_and_zero_dispositions(self):
        self.assertEqual(host.read_georgia_local_target(),self.target)
        manifest=host.read_georgia_generation_manifest(self.target);self.assertEqual((manifest['rows'],manifest['sourceRows']),(1,2))
        self.assertEqual(host.checked_georgia_knowledge_binding(self.target,self.knowledge),manifest)
        self.assert_refused(lambda:host.checked_georgia_knowledge_binding(self.target,{**self.knowledge,'receiptSha256':'f'*64}),
                            'georgia_knowledge_generation_binding')
        empty,manifest=self.install(0);self.assertEqual(host.read_georgia_local_target(),empty)
        self.assertEqual((manifest['rows'],manifest['sourceRows']),(0,0))
        self.assertEqual((self.georgia_root/'generations'/empty['generationId']/'DISPOSITIONS.ndjson').read_bytes(),b'')
        self.assertEqual(manifest['files']['dispositions']['sha256'],host.sha(b''))

    def presentation_manifest(self,name='full'):
        raw=(Path(self.builder_temp.name)/('presentation-'+name)/'GENERATION.json').read_bytes()
        manifest=json.loads(raw)
        return manifest,{'generationId':manifest['generationId'],'manifestSha256':host.sha(raw)}

    def test_real_presentation_builders_pass_the_code_release_manifest_contract(self):
        expected={'full':11,'retained':12,'price':10,'saved-price':10,'partial':11,'empty':11}
        for name,count in expected.items():
            with self.subTest(name=name):
                manifest,target=self.presentation_manifest(name)
                self.assertEqual(len(manifest['files']),count)
                self.assertEqual(host.checked_georgia_manifest(manifest,target),manifest)
                self.assertEqual(manifest['presentationEnrichment']['evidence'],manifest['files']['presentation'])
                if name!='empty':
                    self.assertEqual(manifest['source'],self.preserving_manifest()[0]['source'])
                    self.assertEqual((manifest['rows'],manifest['sourceRows']),(1,2))
        # The host installs only its existing serving subset, not private raw
        # gallery evidence. Manifest acceptance must also work through the
        # repeated pointer/knowledge/mount checks used by the real release.
        for name in ['full','partial','retained','empty']:
            target,manifest=self.install('presentation-'+name)
            self.assertEqual(host.read_georgia_local_target(),target)
            self.assertEqual(host.read_georgia_generation_manifest(target),manifest)
            directory=self.georgia_root/'generations'/target['generationId']
            self.assertFalse((directory/'PRESENTATION.json').exists())
            self.assertFalse((directory/'GALLERY_SOURCE.ndjson').exists())

    def test_prepared_presentation_inherited_by_saved_fields(self):
        manifest,target=self.presentation_manifest('full')
        parent=manifest['presentationEnrichment']['preparedInput']['generationId']
        files=manifest['files']
        files['fieldEnrichment']={'name':'FIELD_ENRICHMENT.json','bytes':100,'sha256':'a'*64}
        original=manifest['generationId']
        manifest['generationId']='gen_georgia_981234_1'
        target={**target,'generationId':manifest['generationId']}
        field=manifest['fieldEnrichment']=dict(version=1,kind='georgia-saved-field-derivative-v1',
            parent=dict(generationId=parent,manifestSha256='b'*64,receiptSha256='c'*64),
            evidence=files['fieldEnrichment'],sourceDescriptorSha256=files['source']['sha256'],
            providerCollectionSha256=manifest['source']['providerReferences'][0]['collectionSha256'],
            policy='fill_missing_preserve_existing_v1',monetaryFieldsPreserved=True,cityLedgersPreserved=True,
            sourceAndPricingDatesPreserved=True,galleriesPreserved=True,pricingInputsPreserved=True,
            inheritedPresentation=dict(generationId=parent,manifestSha256='b'*64,
                enrichmentSha256=host.sha(host.json_bytes(manifest['presentationEnrichment'])),
                evidence=files['presentation'],gallerySource=files['gallerySource']))
        def rebind(obj):
            for key,val in obj.items():
                if isinstance(val,dict):rebind(val)
                elif val==original:obj[key]=target['generationId']
        rebind(manifest['queryIndex'])
        rebind(manifest['reconciliation'])
        host.checked_georgia_manifest(manifest,target)
        field['inheritedPresentation']['enrichmentSha256']='e'*64
        self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_field_inherited_binding')

    def test_presentation_file_set_remains_closed_and_bound_to_enrichment(self):
        original,target=self.presentation_manifest()
        for name in ['presentation','gallerySource','source']:
            bad=copy.deepcopy(original);del bad['files'][name]
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_files')
        for name in ['unexpected','pricingContext','retainedGallerySource']:
            bad=copy.deepcopy(original);bad['files'][name]=bad['files']['presentation']
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_files')
        bad=copy.deepcopy(original);del bad['presentationEnrichment']
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_files')
        bad=copy.deepcopy(original);del bad['presentationEnrichment']['gallerySource'];del bad['files']['gallerySource']
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_scope')
        for name in ['presentation','gallerySource']:
            bad=copy.deepcopy(original);bad['files'][name]['sha256']='f'*64
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_file_binding')

    def test_presentation_descriptors_reject_paths_types_sizes_and_hashes(self):
        original,target=self.presentation_manifest()
        changes=[('name','../PRESENTATION.json'),('name','/PRESENTATION.json'),('name','PRESENTATION.json/extra'),
                 ('bytes',False),('bytes',True),('bytes',-1),('bytes',0),('bytes',1.5),('bytes',9007199254740992),
                 ('bytes','10'),('sha256','f'*63),('sha256','F'*64),('sha256',None)]
        for field,value in changes:
            with self.subTest(field=field,value=value):
                bad=copy.deepcopy(original);bad['files']['presentation'][field]=value
                bad['presentationEnrichment']['evidence']=copy.deepcopy(bad['files']['presentation'])
                self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_file')
        bad=copy.deepcopy(original);bad['files']['gallerySource']['key']='private/extra'
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_file')

    def test_presentation_kind_provenance_scope_and_preservation_are_required(self):
        original,target=self.presentation_manifest('partial')
        for field,value in [('version',True),('version',2),('kind','unverified'),('monetaryFieldsPreserved',False),
                            ('cityLedgersPreserved',False),('sourceAndPricingDatesPreserved',False),
                            ('parentFxReceiptSha256','f'*64),('gallery',None),('normalizedHistoricalRates',[])]:
            bad=copy.deepcopy(original);bad['presentationEnrichment'][field]=value
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_manifest')
        for field,value in [('parent',None),('parent',target),('preparedInput',{}),('unexpected',True)]:
            bad=copy.deepcopy(original);bad['presentationEnrichment'][field]=value
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_binding')
        for value in [None,'arbitrary',False]:
            bad=copy.deepcopy(original);bad['presentationEnrichment']['scope']=value
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_scope')
        original,target=self.presentation_manifest('full')
        for field,value in [('generationId','gen_georgia_999_1'),('manifestSha256','bad'),('contextReceiptSha256','f'*64)]:
            bad=copy.deepcopy(original);bad['presentationEnrichment']['preparedInput'][field]=value
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_binding')
        bad=copy.deepcopy(original);bad['presentationEnrichment']['scope']='partial_saved_gallery'
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_scope')
        bad=copy.deepcopy(original);bad['files']['source']['sha256']='f'*64
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_source_descriptor')

    def test_retained_gallery_evidence_cannot_be_orphaned_or_relabelled(self):
        original,target=self.presentation_manifest('retained')
        for value in [None,{},[],False]:
            bad=copy.deepcopy(original);bad['presentationEnrichment']['retainedGalleries']=value
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_retained_binding')
        for field,value in [('version',True),('kind','unknown'),('sourceSnapshotSha256','f'*64),('retainedRows',-1),
                            ('currentCaptureRows',True),('sourceRequests',1),('historicalFxRequests',False),('previous',{})]:
            bad=copy.deepcopy(original);bad['presentationEnrichment']['retainedGalleries'][field]=value
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_retained_binding')
        bad=copy.deepcopy(original);bad['presentationEnrichment']['scope']='price_comparison_only'
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_retained_binding')
        bad=copy.deepcopy(original);bad['presentationEnrichment']['retainedGalleries']['file']['sha256']='f'*64
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_presentation_file_binding')

    def test_zero_raw_gallery_requires_the_real_empty_full_census_and_empty_digest(self):
        original,target=self.presentation_manifest('empty')
        self.assertEqual(original['files']['gallerySource']['bytes'],0)
        self.assertEqual(original['files']['gallerySource']['sha256'],host.sha(b''))
        self.assertNotIn('scope',original['presentationEnrichment'])
        self.assertTrue(original['presentationEnrichment']['gallery']['galleryComplete'])
        self.assertEqual(host.checked_georgia_manifest(original,target),original)
        for field,value in [('eligibleRows',1),('attemptedRows',False),('completeRows',1),('images',1),('galleryComplete',False)]:
            bad=copy.deepcopy(original);bad['presentationEnrichment']['gallery'][field]=value
            self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_file')
        bad=copy.deepcopy(original);bad['files']['gallerySource']['sha256']='f'*64
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_file')
        bad=copy.deepcopy(original);bad['presentationEnrichment']['scope']='price_comparison_only'
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,target),'georgia_manifest_file')

    def test_presentation_manifest_bytes_remain_hash_pinned_before_metadata_validation(self):
        target,manifest=self.install('presentation-partial')
        filename=self.georgia_root/'generations'/target['generationId']/'GENERATION.json'
        filename.chmod(0o600)
        with filename.open('ab') as stream:stream.write(b' ')
        filename.chmod(0o400)
        self.assert_refused(lambda:host.read_georgia_generation_manifest(target),'georgia_manifest_hash')

    def preserving_manifest(self,count=2):
        manifest=json.loads((Path(self.builder_temp.name)/('preserving-'+str(count))/'GENERATION.json').read_bytes())
        target={'generationId':manifest['generationId'],'manifestSha256':host.sha(host.json_bytes(manifest))}
        return manifest,target

    def reseal_preserving_source(self,manifest):
        source=manifest['source'];baseline=source['retainedBaseline'];retained=source['providers'][1]
        retained['baselineSha256']=source['paginationProof']['retainedBaselineSha256']=host.sha(host.json_bytes(baseline))
        source['paginationProof']['freshProviderProofSha256']=host.sha(host.json_bytes(source['providers'][0]['paginationProof']))
        raw=host.json_bytes(source);manifest['files']['source']={'name':'SOURCE.json','bytes':len(raw),'sha256':host.sha(raw)}

    def test_actual_provider_preserving_builder_is_mountable_without_claiming_myauto_freshness(self):
        target,manifest=self.install('preserving-2')
        self.assertEqual(host.read_georgia_local_target(),target)
        self.assertEqual(host.read_georgia_generation_manifest(target),manifest)
        source=manifest['source'];fresh,retained=source['providers']
        self.assertEqual((manifest['sourceRows'],manifest['rows']),(2,1))
        self.assertEqual((manifest['reconciliation']['sourceRawRows'],manifest['reconciliation']['retainedInputRows']),(1,1))
        self.assertFalse(source['captureComplete']);self.assertFalse(source['marketCoverageComplete'])
        self.assertEqual(manifest['sourceObservedAt'],fresh['sourceObservedAt'])
        self.assertEqual(retained['sourceObservedAt'],'2026-11-24T00:00:00.000Z')
        self.assertIsNone(retained['pageCount']);self.assertIsNone(retained['paginationProof'])
        self.assertLess(retained['sourceObservedAt'],manifest['sourceObservedAt'])

    def test_confirmed_empty_or_absent_published_provider_is_distinct_from_a_missing_manifest(self):
        target,manifest=self.install('preserving-0');self.assertEqual(host.read_georgia_local_target(),target)
        self.assertEqual(manifest['source']['retainedBaseline']['availability'],'published_provider_empty')
        absent=copy.deepcopy(manifest);baseline=absent['source']['retainedBaseline'];retained=absent['source']['providers'][1]
        baseline.update(availability='published_georgia_absent',snapshotUpdatedAt=None,publishedMarketEntrySha256=None)
        retained['snapshotUpdatedAt']=None;self.reseal_preserving_source(absent)
        self.assertEqual(host.checked_georgia_manifest(absent,target),absent)
        for missing in [None,'']:
            broken=copy.deepcopy(absent);broken['source']['retainedBaseline']['publishedManifestSha256']=missing
            self.reseal_preserving_source(broken)
            self.assert_refused(lambda:host.checked_georgia_manifest(broken,target),'georgia_preserving_baseline')
        broken=copy.deepcopy(absent);broken['source']['retainedBaseline']['availability']='published_manifest_missing'
        self.reseal_preserving_source(broken)
        self.assert_refused(lambda:host.checked_georgia_manifest(broken,target),'georgia_preserving_baseline_absent')

    def test_unknown_retained_observation_stays_unknown_and_is_not_replaced_with_the_fresh_clock(self):
        manifest,target=self.preserving_manifest();source=manifest['source']
        source['retainedBaseline']['sourceObservedAt']=source['providers'][1]['sourceObservedAt']=None
        self.reseal_preserving_source(manifest)
        self.assertEqual(host.checked_georgia_manifest(manifest,target),manifest)
        source['providers'][1]['sourceObservedAt']=source['sourceObservedAt'];self.reseal_preserving_source(manifest)
        self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_retained_binding')

    def test_provider_preserving_manifest_rejects_false_completeness_and_retained_pagination(self):
        for key in ['captureComplete','marketCoverageComplete','publicationAuthority','withdrawalAuthority']:
            manifest,target=self.preserving_manifest();manifest['source'][key]=True;self.reseal_preserving_source(manifest)
            self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_source')
        for key,value in [('status','captured_complete'),('pageCount',1),('paginationProof',{})]:
            manifest,target=self.preserving_manifest();manifest['source']['providers'][1][key]=value;self.reseal_preserving_source(manifest)
            self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_retained_binding')
        manifest,target=self.preserving_manifest();manifest['reconciliation']['marketCoverageComplete']=True
        self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_reconciliation')

    def test_provider_preserving_host_requires_the_complete_fresh_terminal_proof(self):
        for key,value,reason in [('terminalReceiptSha256',None,'fresh_proof'),('canonicalSelection','first','fresh_proof'),
                ('fixedRequestScope',False,'fresh_proof'),('continuousObservedNext',False,'fresh_proof'),
                ('terminalPagerProven',False,'fresh_proof'),('terminalPage',2,'fresh_proof'),
                ('terminalReachedAllAdvertisedPages',False,'terminal'),('highestAdvertisedPage',2,'terminal'),
                ('requestCount',0,'terminal')]:
            manifest,target=self.preserving_manifest();manifest['source']['providers'][0]['paginationProof'][key]=value
            self.reseal_preserving_source(manifest)
            self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_'+reason)
        manifest,target=self.preserving_manifest();source=manifest['source'];source['paginationProof']['freshProviderProofSha256']='f'*64
        raw=host.json_bytes(source);manifest['files']['source'].update(bytes=len(raw),sha256=host.sha(raw))
        self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_reconciliation')

    def test_preserving_reconciliation_counts_raw_fresh_pages_and_retained_rows_separately(self):
        for key,value in [('retainedInputRows',0),('sourceRawRows',2),('assemblyComplete',False)]:
            manifest,target=self.preserving_manifest();manifest['reconciliation'][key]=value
            self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_reconciliation')
        manifest,target=self.preserving_manifest();source=manifest['source']
        source['retainedBaseline']['verifiedAt']='2026-12-06T00:00:00.000Z';self.reseal_preserving_source(manifest)
        self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_time')
        manifest,target=self.preserving_manifest();manifest['source']['sourceObservedAt']='2026-11-24T00:00:00.000Z'
        self.reseal_preserving_source(manifest)
        self.assert_refused(lambda:host.checked_georgia_manifest(manifest,target),'georgia_preserving_time')

    def test_real_plan_validator_requires_the_bound_georgia_profile_and_all_four_targets(self):
        plan={**self.plan,'version':1,'market':'china','servingCalculationVersion':host.CALCULATION,
            'pricingRuntimeSha':'64c6338e0db23c8999096bceefbf113c0136fe15','controllerSha':'a'*40,
            'privateGenerationReceiptSha256':'b'*64,'sourceDescriptorSha256':'c'*64,'generationId':'gen_china_100_1',
            'imageId':'sha256:'+'d'*64,'previousAcceptedETag':'"synthetic"','previousAcceptedStateSha256':'e'*64,
            'previousAcceptedState':{'current':{'imageId':host.GEORGIA_LOCAL_RETAINED_IMAGE}},
            'codeSourcePlanSha256':'f'*64,'codeSourceOracleSha256':'a'*64}
        plan['files']=[{'name':name,'bytes':1,'sha256':plan['generationManifestSha256'] if name=='GENERATION.json' else
                       '32fba449b77e40983803483ea7b6cb4ece09afa997c2ae08dd968c675f528c59' if name=='accepted-speed-baseline.json' else 'b'*64,
                       'compressedBytes':1,'compressedSha256':'c'*64} for name in host.described_files(plan)]
        with patch.object(host,'accepted_predecessor',return_value=({}, {}, b'')):
            host.validate_plan(plan)
            self.assert_refused(lambda:host.validate_plan({**plan,'runtimeSha':'0'*40}),'georgia_code_identity')
            self.assert_refused(lambda:host.validate_plan({**plan,'preservedUaeTarget':self.korea}),'uae_target')
            self.assert_refused(lambda:host.validate_plan({**plan,'previousAcceptedState':{'current':{'imageId':'sha256:'+'0'*64}}}),'georgia_retained_image')
            self.assert_refused(lambda:host.validate_plan({**plan,'uaeTarget':self.uae}),'uae_target_scope')

    def test_invalid_scopes_counts_incomplete_sources_and_stale_pointer_fail_closed(self):
        changes=[({'minimumYear':2008},'georgia_manifest'),({'vehicleMarket':'uae'},'georgia_manifest'),({'rows':3},'georgia_manifest'),
                 ({'rows':False},'georgia_manifest'),({'sourceRows':-1},'georgia_manifest'),({'pricingRuntimeSha':'0'*40},'georgia_manifest')]
        for fields,reason in changes:self.assert_refused(lambda fields=fields:host.checked_georgia_manifest({**self.manifest,**fields},self.target),reason)
        for key,value in [('captureComplete',False),('sourceRoot','catalog/market-rebuild/v1/georgia/runs/17/1/source')]:
            bad=copy.deepcopy(self.manifest);bad['source'][key]=value;self.assert_refused(lambda:host.checked_georgia_manifest(bad,self.target),'georgia_source')
        bad=copy.deepcopy(self.manifest);bad['source']['paginationProof']['scopeSha256']='f'*64
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,self.target),'georgia_source_pagination')
        bad=copy.deepcopy(self.manifest);bad['source']['marketCoverageComplete']=False
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,self.target),'georgia_source')
        bad=copy.deepcopy(self.manifest);bad['source']['providers'][1]['status']='not_collected'
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,self.target),'georgia_provider_pagination')
        bad=copy.deepcopy(self.manifest);bad['source']['providers'][1]['paginationProof']['duplicateRows']=1
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,self.target),'georgia_provider_pagination')
        bad=copy.deepcopy(self.manifest);bad['files']['source']['sha256']='f'*64
        self.assert_refused(lambda:host.checked_georgia_manifest(bad,self.target),'georgia_source_descriptor')
        self.accept({**self.target,'manifestSha256':'f'*64});self.assert_refused(host.read_georgia_local_target,'georgia_manifest_hash')
        self.accept(self.target);pointer=self.georgia_root/'accepted.json';pointer.unlink();pointer.symlink_to(self.base/'unrelated.json')
        self.assert_refused(host.read_georgia_local_target,'georgia_pointer')

    def test_knowledge_mount_guard_checks_effective_and_requested_ancestor_descendant_overrides(self):
        container=self.container()
        private='/app/data/knowledge/encyclopedia/calculation-v1.json'
        container['Mounts']=[{'Type':'bind','Destination':private,'Source':'/private/index.json','RW':False}]
        container['HostConfig']['Binds']=['/private/index.json:'+private+':ro']
        self.assertIs(host.georgia_knowledge_mount_guard(container),False)
        for target in [*host.GEORGIA_BUNDLED_SCOPES,'/','/app','/app/data','/app/data/catalog',
                       host.GEORGIA_BUNDLED_SCOPES[0]+'/chunks/variants-9999.json']:
            for representation in ['effective','bind','mount','tmpfs','volume']:
                broken=copy.deepcopy(container)
                if representation=='effective':broken['Mounts'].append({'Type':'volume','Destination':target,'RW':False})
                elif representation=='bind':broken['HostConfig']['Binds'].append('/private/override:'+target+':ro')
                elif representation=='mount':broken['HostConfig']['Mounts']=[{'Type':'bind','Target':target,'ReadOnly':True}]
                elif representation=='tmpfs':broken['HostConfig']['Tmpfs']={target:'ro'}
                else:broken['Config']['Volumes']={target:{}}
                self.assert_refused(lambda:host.georgia_knowledge_mount_guard(broken),'georgia_knowledge_mount_override')
        container['Mounts'].append({'Destination':'/app/data/catalog/knowledge-core-other','Type':'bind','RW':False})
        self.assertIs(host.georgia_knowledge_mount_guard(container),False)
        container['HostConfig']['VolumesFrom']=['unbound-container:ro']
        self.assert_refused(lambda:host.georgia_knowledge_mount_guard(container),'georgia_knowledge_mounts')
        for field,value in [('Binds',{}),('Mounts',{}),('Tmpfs',[])]:
            broken=self.container();broken['HostConfig'][field]=value
            self.assert_refused(lambda:host.georgia_knowledge_mount_guard(broken),'georgia_knowledge_mounts')
        broken=self.container();broken['Mounts']=[{'Destination':'//app/data/catalog/knowledge-core','Type':'bind','RW':False}]
        self.assert_refused(lambda:host.georgia_knowledge_mount_guard(broken),'georgia_knowledge_path')

    def test_real_tar_gate_hashes_full_chunk_sets_and_matches_selected_canonical_receipt_with_writable_rootfs(self):
        fixture=self.archives();selected,_,inventory,bodies,calls,_,_=fixture
        proof=self.verify_archives(fixture)
        files=[{**row,'bytes':len(bodies[row['path']]),'sha256':host.sha(bodies[row['path']])} for row in selected]
        receipt={'version':1,'kind':'georgia-bundled-knowledge-v1','runtimeSha':host.GEORGIA_BUNDLED_RUNTIME,
                 'runtimeTree':host.GEORGIA_BUNDLED_RUNTIME_TREE,'files':files}
        self.assertEqual(proof['receiptSha256'],host.canonical_sha(receipt))
        self.assertEqual(proof['gitInventorySha256'],host.canonical_sha(inventory))
        self.assertEqual((proof['files'],proof['verifiedArchiveFiles'],proof['archivesRead']),(250,270,7))
        self.assertEqual(proof['bytes'],sum(len(bodies[row['path']]) for row in selected))
        self.assertEqual(proof['verifiedArchiveBytes'],sum(map(len,bodies.values())))
        self.assertIs(proof['rootFilesystemReadOnly'],False);self.assertIs(proof['filesystemEqualityVerified'],True)
        self.assertEqual([filename for method,filename in calls if method=='GET'],list(host.GEORGIA_BUNDLED_ARCHIVES))
        self.assertTrue(all(method in ('GET','HEAD') for method,_ in calls))

    def test_host_selected_files_match_the_actual_georgia_reader_in_an_isolated_git_fixture(self):
        # This uses the production selector, not a copied regex. Synthetic Git
        # bytes stay inside a temporary repository and are never release pins.
        fixture=self.archives();selected,_,_,bodies,_,_,_=fixture
        legacy=[row for row in selected if row['path'].startswith('data/catalog/vehicle-knowledge/')]
        self.assertEqual(len(legacy),107)
        source=r"""
import fs from 'node:fs/promises';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {createGeorgiaBundledReader} from './scripts/catalog-next/georgia-runtime-context.mjs';
const input=JSON.parse(await new Promise(resolve=>{let text='';process.stdin.on('data',part=>text+=part);process.stdin.on('end',()=>resolve(text));}));
const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:input.root,encoding:'utf8',env:{PATH:'/usr/local/bin:/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1'}}).trim();
git('init','-q');
for(const [name,encoded] of Object.entries(input.bodies)){
 const filename=path.join(input.root,name);await fs.mkdir(path.dirname(filename),{recursive:true});await fs.writeFile(filename,Buffer.from(encoded,'base64'));
}
git('add','data');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','synthetic Georgia knowledge unit fixture');
const reader=await createGeorgiaBundledReader({runtimeRoot:input.root,runtimeSha:git('rev-parse','HEAD'),runtimeTree:git('rev-parse','HEAD^{tree}')});
const proof=await reader.inventory();console.log(JSON.stringify(proof.receipt.files));
"""
        with tempfile.TemporaryDirectory(prefix='georgia-reader-git-') as root:
            result=subprocess.run(['node','--input-type=module','-e',source],cwd=REPOSITORY,
                input=json.dumps({'root':root,'bodies':{name:base64.b64encode(body).decode() for name,body in bodies.items()}}),
                text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=60)
        self.assertEqual(result.returncode,0,result.stderr)
        expected=[{**row,'bytes':len(bodies[row['path']]),'sha256':host.sha(bodies[row['path']])} for row in selected]
        self.assertEqual(json.loads(result.stdout),expected)

    def test_legacy_knowledge_archive_rejects_foreign_or_duplicate_nested_directories(self):
        def directory(name):
            def mutation(archive,member,body):
                extra=tarfile.TarInfo(name);extra.type=tarfile.DIRTYPE;extra.mode=0o755;archive.addfile(extra);return member,body
            return mutation
        for name in ['vehicle-knowledge/unbound','vehicle-knowledge/encyclopedia-verified']:
            with self.subTest(directory=name):
                fixture=self.archives(directory(name),host.GEORGIA_BUNDLED_ARCHIVES[6])
                self.assert_refused(lambda:self.verify_archives(fixture),'georgia_knowledge_archive_member')

    def test_knowledge_archives_reject_changed_missing_extra_duplicate_and_link_members(self):
        def changed(archive,member,body):return member,b'x'*len(body)
        def missing(archive,member,body):return None
        def extra(archive,member,body):
            row=tarfile.TarInfo('chunks/variants-9999.json');row.size=2;archive.addfile(row,io.BytesIO(b'{}'));return member,body
        def duplicate(archive,member,body):archive.addfile(member,io.BytesIO(body));return member,body
        def symlink(archive,member,body):member.type=tarfile.SYMTYPE;member.linkname='outside.json';member.size=0;return member,b''
        def hardlink(archive,member,body):member.type=tarfile.LNKTYPE;member.linkname='outside.json';member.size=0;return member,b''
        def traversal(archive,member,body):member.name='chunks/../outside.json';return member,body
        for mutation,reason in [(changed,'georgia_knowledge_file_hash'),(missing,'georgia_knowledge_file_set'),
             (extra,'georgia_knowledge_archive_member'),(duplicate,'georgia_knowledge_archive_member'),
             (symlink,'georgia_knowledge_archive_member'),(hardlink,'georgia_knowledge_archive_member'),(traversal,'georgia_knowledge_archive_member')]:
            with self.subTest(mutation=mutation.__name__):self.assert_refused(lambda:self.verify_archives(self.archives(mutation)),reason)
        fixture=self.archives();fixture[5][host.GEORGIA_BUNDLED_ARCHIVES[0]]+=b'nonzero concatenated payload'
        self.assert_refused(lambda:self.verify_archives(fixture),'georgia_knowledge_archive_trailer')
        fixture=self.archives()
        with patch.object(host,'GEORGIA_BUNDLED_MAX_BYTES',1024):
            self.assert_refused(lambda:self.verify_archives(fixture),'georgia_knowledge_archive_bound')

    def test_knowledge_proof_and_docker_path_stat_refuse_unknown_rootfs_or_symlink_ancestors(self):
        self.assertEqual(host.checked_georgia_bundled_knowledge(self.knowledge),self.knowledge)
        for change in ({'rootFilesystemReadOnly':None},{'files':141},{'verifiedArchiveFiles':143},{'bytes':0},
             {'filesystemEqualityVerified':False},{'gitInventorySha256':'f'*64},{'runtimeSha':'f'*40}):
            self.assert_refused(lambda:host.checked_georgia_bundled_knowledge({**self.knowledge,**change}),'georgia_knowledge_proof')
        filename='/app/data/catalog';base={'name':'catalog','size':0,'mode':(1<<31)|0o755,'linkTarget':''}
        for change in ({'mode':1<<27,'linkTarget':'/other'},{'mode':0o755},{'name':'other'},{'mode':True}):
            response=types.SimpleNamespace(getheader=lambda key:base64.b64encode(host.json_bytes({**base,**change})).decode())
            self.assert_refused(lambda:host.georgia_archive_stat(response,filename,True),'georgia_knowledge_stat')

    def test_new_mount_keeps_three_existing_market_bindings_and_refuses_stale_or_writable_paths(self):
        mounts=[{'Type':'bind','Source':str(root),'Destination':mount,'RW':False} for root,mount in
            [(host.KOREA_LOCAL_ROOT,host.KOREA_LOCAL_MOUNT),(host.UAE_LOCAL_ROOT,host.UAE_LOCAL_MOUNT),(host.GREEN_LOCAL_ROOT,host.GREEN_LOCAL_MOUNT)]]
        binds=['/private/encyclopedia:/app/private/encyclopedia:ro']+[row['Source']+':'+row['Destination']+':ro' for row in mounts]
        env={'RETAINED':'unchanged','CATALOG_KOREA_LOCAL_ROOT':host.KOREA_LOCAL_MOUNT,'CATALOG_UAE_LOCAL_ROOT':host.UAE_LOCAL_MOUNT,'CATALOG_GREEN_LOCAL_ROOT':host.GREEN_LOCAL_MOUNT}
        entries=[key+'='+value for key,value in env.items()];before=copy.deepcopy((mounts,binds,env,entries));pointer=(self.georgia_root/'accepted.json').read_bytes()
        actual_binds,actual_env=host.add_georgia_local_mount(self.plan,env,mounts,binds,entries)
        self.assertEqual(actual_binds,binds+[str(self.georgia_root)+':'+host.GEORGIA_LOCAL_MOUNT+':ro'])
        self.assertEqual(actual_env,entries+['CATALOG_GEORGIA_LOCAL_ROOT='+host.GEORGIA_LOCAL_MOUNT]);self.assertEqual(before,(mounts,binds,env,entries))
        for index,market in [(0,'korea'),(1,'uae'),(2,'green')]:
            broken=copy.deepcopy(mounts);broken[index]['RW']=True
            self.assert_refused(lambda:host.add_georgia_local_mount(self.plan,env,broken,binds,entries),'georgia_'+market+'_mount')
            key='preserved'+('Korea' if market=='korea' else 'Uae' if market=='uae' else 'Green')+'Target';bad={**self.plan,key:{**self.plan[key],'manifestSha256':'f'*64}}
            self.assert_refused(lambda:host.add_georgia_local_mount(bad,env,mounts,binds,entries),'georgia_'+market+'_target_changed')
        self.assert_refused(lambda:host.add_georgia_local_mount(self.plan,{**env,'CATALOG_GEORGIA_LOCAL_ROOT':'other'},mounts,binds,entries),'georgia_mount_collision')
        self.assertEqual((self.georgia_root/'accepted.json').read_bytes(),pointer)

    def test_presentation_profile_reuses_exact_georgia_mount_and_preserves_historical_c4(self):
        self.assertTrue(host.georgia_local_plan(self.plan))
        plan={**self.plan,**host.GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,
            'runtimeFiles':sorted(host.GEORGIA_PRESENTATION_CODE_FILES),
            'georgiaBundledKnowledge':{**self.knowledge,'imageId':host.GEORGIA_PRESENTATION_RETAINED_IMAGE}}
        self.assertTrue(host.georgia_local_plan(plan))
        self.assertFalse(host.georgia_local_plan({**plan,'runtimeFiles':self.plan['runtimeFiles']}))
        self.assertTrue(host.georgia_local_source_passed(host.GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF,plan))
        self.assertFalse(host.georgia_local_source_passed(host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF,plan))
        mounts=[{'Type':'bind','Source':str(root),'Destination':mount,'RW':False} for root,mount in
            [(host.KOREA_LOCAL_ROOT,host.KOREA_LOCAL_MOUNT),(host.UAE_LOCAL_ROOT,host.UAE_LOCAL_MOUNT),
             (host.GREEN_LOCAL_ROOT,host.GREEN_LOCAL_MOUNT),(host.GEORGIA_LOCAL_ROOT,host.GEORGIA_LOCAL_MOUNT)]]
        binds=[row['Source']+':'+row['Destination']+':ro' for row in mounts]
        env={'CATALOG_'+market+'_LOCAL_ROOT':getattr(host,market+'_LOCAL_MOUNT') for market in ('KOREA','UAE','GREEN','GEORGIA')}
        entries=[key+'='+value for key,value in env.items()]
        before=copy.deepcopy((env,mounts,binds,entries))
        self.assertEqual(host.add_georgia_local_mount(plan,env,mounts,binds,entries),(binds,entries))
        self.assertEqual(before,(env,mounts,binds,entries))
        bad=copy.deepcopy(mounts);bad[-1]['RW']=True
        for broken_mounts,broken_binds,broken_entries in [(bad,binds,entries),(mounts[:-1],binds,entries),
             (mounts+[mounts[-1]],binds,entries),(mounts,binds+[binds[-1]],entries),(mounts,binds,entries+[entries[-1]])]:
            self.assert_refused(lambda:host.add_georgia_local_mount(plan,env,broken_mounts,broken_binds,broken_entries),'georgia_presentation_mount')
        self.assert_refused(lambda:host.add_georgia_local_mount(self.plan,env,mounts,binds,entries),'georgia_mount_collision')

    def test_ui_profile_reuses_exact_georgia_mount_and_preserves_historical_c4_c5(self):
        self.assertTrue(host.georgia_local_plan(self.plan))
        plan={**self.plan,**host.GEORGIA_UI_EXACT_SOURCE_PROOF,
            'runtimeFiles':sorted(host.GEORGIA_UI_CODE_FILES),
            'georgiaBundledKnowledge':{**self.knowledge,'imageId':host.GEORGIA_UI_RETAINED_IMAGE}}
        self.assertTrue(host.georgia_local_plan(plan))
        self.assertFalse(host.georgia_local_plan({**plan,'runtimeFiles':self.plan['runtimeFiles']}))
        self.assertTrue(host.georgia_local_source_passed(host.GEORGIA_UI_EXACT_SOURCE_PROOF,plan))
        self.assertFalse(host.georgia_local_source_passed(host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF,plan))
        mounts=[{'Type':'bind','Source':str(root),'Destination':mount,'RW':False} for root,mount in
            [(host.KOREA_LOCAL_ROOT,host.KOREA_LOCAL_MOUNT),(host.UAE_LOCAL_ROOT,host.UAE_LOCAL_MOUNT),
             (host.GREEN_LOCAL_ROOT,host.GREEN_LOCAL_MOUNT),(host.GEORGIA_LOCAL_ROOT,host.GEORGIA_LOCAL_MOUNT)]]
        binds=[row['Source']+':'+row['Destination']+':ro' for row in mounts]
        env={'CATALOG_'+market+'_LOCAL_ROOT':getattr(host,market+'_LOCAL_MOUNT') for market in ('KOREA','UAE','GREEN','GEORGIA')}
        entries=[key+'='+value for key,value in env.items()]
        before=copy.deepcopy((env,mounts,binds,entries))
        self.assertEqual(host.add_georgia_local_mount(plan,env,mounts,binds,entries),(binds,entries))
        self.assertEqual(before,(env,mounts,binds,entries))
        bad=copy.deepcopy(mounts);bad[-1]['RW']=True
        for broken_mounts,broken_binds,broken_entries in [(bad,binds,entries),(mounts[:-1],binds,entries),
             (mounts+[mounts[-1]],binds,entries),(mounts,binds+[binds[-1]],entries),(mounts,binds,entries+[entries[-1]])]:
            self.assert_refused(lambda:host.add_georgia_local_mount(plan,env,broken_mounts,broken_binds,broken_entries),'georgia_presentation_mount')
        self.assert_refused(lambda:host.add_georgia_local_mount(self.plan,env,mounts,binds,entries),'georgia_mount_collision')

    def test_presentation_receipt_cannot_exchange_the_accepted_c4_and_b5_images(self):
        common=dict(transition='code-update',codeScope=host.GEORGIA_LOCAL_CODE_SCOPE,acceptancePolicy=host.GEORGIA_LOCAL_TIMING_POLICY)
        new=dict(common,release=host.GEORGIA_PRESENTATION_EXACT_SOURCE_PROOF['runtimeSha'],
            retainedRuntimeSha=host.GEORGIA_PRESENTATION_RETAINED,retainedImageId=host.GEORGIA_PRESENTATION_RETAINED_IMAGE)
        old=dict(common,release=host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF['runtimeSha'],
            retainedRuntimeSha=host.GEORGIA_LOCAL_RETAINED,retainedImageId=host.GEORGIA_LOCAL_RETAINED_IMAGE)
        self.assertTrue(host.georgia_receipt_identity(new));self.assertTrue(host.georgia_receipt_identity(old))
        self.assertFalse(host.georgia_receipt_identity(dict(new,retainedImageId=old['retainedImageId'])))
        self.assertFalse(host.georgia_receipt_identity(dict(old,retainedImageId=new['retainedImageId'])))
        self.assertFalse(host.georgia_receipt_identity(dict(new,retainedRuntimeSha=old['retainedRuntimeSha'])))

    def test_response_headers_must_match_the_georgia_target(self):
        headers={'x-avtocena-georgia-generation':self.target['generationId'],'x-avtocena-georgia-manifest':self.target['manifestSha256']}
        response=types.SimpleNamespace(status=200,read=lambda maximum:b'{"ok":true}',getheader=lambda key:headers.get(key))
        connection=types.SimpleNamespace(request=lambda *a,**k:None,getresponse=lambda:response,close=lambda:None)
        with patch.object(host.http.client,'HTTPConnection',return_value=connection):
            self.assertEqual(host.response_json(3010,'/api/catalog/georgia',georgia_target=self.target),{'ok':True})
            headers['x-avtocena-georgia-generation']='gen_georgia_999_1'
            self.assert_refused(lambda:host.response_json(3010,'/api/catalog/georgia',georgia_target=self.target),'georgia_response_generation')

    def test_public_lot_hash_binds_both_providers_without_exposing_source_id(self):
        for source in ('autopapa_georgia_open','myauto_georgia_list'):
            row={'id':host.sha((source+':123').encode())[:24],'sourceOfferId':'123','market':'georgia','offerType':'fixed','year':2015,
                 'preparedGeorgiaSelection':{'version':1,'generationId':self.target['generationId'],'city':'Красноярск'}}
            self.assertEqual(host.checked_georgia_public_row(row,self.target),row)
            self.assertEqual(host.checked_georgia_public_row({**row,'sourceId':source},self.target),{**row,'sourceId':source})
            for change in ({'sourceOfferId':'124'},{'sourceId':'foreign'},{'sourceId':None},{'id':'f'*24},{'year':2014},
                           {'sourceOfferId':123},{'preparedGeorgiaSelection':None}):
                self.assert_refused(lambda:host.checked_georgia_public_row({**row,**change},self.target),'georgia_candidate_admission')

    def test_functional_http_status_and_size_failures_identify_only_the_georgia_stage(self):
        stages=[('candidate',1),('china_oracle',1),('catalog',9)]
        maximum=20*1024*1024+1
        for stage,expected_calls in stages:
            for failure in ('status','size'):
                with self.subTest(stage=stage,failure=failure):
                    obj=self.instance();calls=[];closed=[]
                    if stage=='candidate':obj.verify_candidate=lambda:host.health(obj.port,obj.plan['runtimeSha'])
                    def connection(*args,**kwargs):
                        request={}
                        def get_response():
                            route=request['route']
                            fails=(stage=='candidate' and route=='/api/health' or
                                   stage=='china_oracle' and route.startswith('/api/catalog/search?') or
                                   stage=='catalog' and route.startswith('/api/catalog/georgia?'))
                            raw=(b'x'*maximum if failure=='size' else b'private response body') if fails else b'{"ok":true,"total":0,"items":[]}'
                            def read(limit):self.assertEqual(limit,maximum);return raw
                            return types.SimpleNamespace(status=503 if fails and failure=='status' else 200,
                                read=read,getheader=lambda name:None)
                        def request_get(method,route,headers):
                            self.assertEqual(method,'GET');request['route']=route;calls.append(route)
                        return types.SimpleNamespace(request=request_get,getresponse=get_response,close=lambda:closed.append(True))
                    with patch.object(host.http.client,'HTTPConnection',side_effect=connection):
                        with self.assertRaises(host.ReleaseError) as caught:obj.functional()
                    self.assertEqual(str(caught.exception),'china_host_georgia_functional_'+stage+'_http_response')
                    self.assertTrue(caught.exception.__suppress_context__)
                    self.assertEqual(len(calls),expected_calls);self.assertEqual(len(closed),expected_calls)
                    self.assertFalse(getattr(obj,'functional_passed',False))

    def test_functional_non_http_errors_keep_the_original_exception_at_every_georgia_stage(self):
        for stage in ('candidate','china_oracle','catalog'):
            for error in (host.ReleaseError('china_host_georgia_response_manifest'),
                          json.JSONDecodeError('invalid','',0),TimeoutError('synthetic timeout')):
                with self.subTest(stage=stage,error=type(error).__name__):
                    obj=self.instance()
                    def fail():raise error
                    if stage=='candidate':obj.verify_candidate=fail
                    def reply(port,route,**kwargs):
                        if stage=='china_oracle' or stage=='catalog' and route.startswith('/api/catalog/georgia?'):fail()
                        return {'ok':True,'total':0,'items':[]}
                    with patch.object(host,'response_json',side_effect=reply):
                        with self.assertRaises(type(error)) as caught:obj.functional()
                    self.assertIs(caught.exception,error)
                    self.assertFalse(getattr(obj,'functional_passed',False))

    def test_functional_other_profiles_and_inexact_georgia_keep_the_original_http_error(self):
        profiles=[]
        for market in ('KOREA','UAE','GREEN'):
            prefix=market+'_LOCAL_'
            plan={**self.plan,**getattr(host,prefix+'EXACT_SOURCE_PROOF'),
                  'codeScope':getattr(host,prefix+'CODE_SCOPE'),'acceptancePolicy':getattr(host,prefix+'TIMING_POLICY')}
            self.assertTrue(getattr(host,market.lower()+'_observed_timing')(plan))
            profiles.append((market,plan))
        profiles.extend([('generation-update',{**self.plan,'mode':'generation-update'}),
                         ('inexact-georgia',{**self.plan,'runtimeTree':'0'*40})])
        for name,plan in profiles:
            for stage in ('candidate','china_oracle'):
                with self.subTest(profile=name,stage=stage):
                    obj=self.instance();obj.plan=copy.deepcopy(plan)
                    self.assertFalse(host.georgia_observed_timing(obj.plan))
                    oracle={**self.oracle,'runtimeSha':obj.plan['runtimeSha']}
                    (obj.directory/'acceptance.json').write_bytes(host.json_bytes(oracle))
                    error=host.ReleaseError('china_host_http_response')
                    def fail():raise error
                    if stage=='candidate':obj.verify_candidate=fail
                    with patch.object(host,'response_json',side_effect=error):
                        with self.assertRaises(host.ReleaseError) as caught:obj.functional()
                    self.assertIs(caught.exception,error)
                    self.assertFalse(getattr(obj,'functional_passed',False))

    def test_candidate_functional_check_accepts_unknown_values_and_genuine_empty_but_no_total_mismatch(self):
        for count in [2,0]:
            if count==0:self.target,self.manifest=self.install(0);self.plan['georgiaTarget']=self.target
            obj=self.instance();calls=[]
            value={'ok':True,'generationId':self.target['generationId'],'preparedGeorgia':self.target,'total':self.manifest['rows'],
                'items':[] if count==0 else [{'id':host.sha(b'autopapa_georgia_open:1')[:24],'sourceOfferId':'1','market':'georgia',
                    'offerType':'fixed','year':2015,'preparedGeorgiaSelection':{'version':1,'generationId':self.target['generationId'],'city':'Красноярск'}}]}
            def reply(port,route,**kwargs):
                calls.append((route,kwargs));return copy.deepcopy(value) if route.startswith('/api/catalog/georgia?') else {'ok':True,'total':0,'items':[]}
            with patch.object(host,'response_json',side_effect=reply):
                report=obj.functional();self.assertTrue(report['functionalPassed']);self.assertEqual(report['georgia']['emptyComplete'],count==0)
                self.assertEqual(set(report),{'functionalPassed','cases','georgia'})
                self.assertEqual([row['name'] for row in report['cases']],[row['name'] for row in self.oracle['cases']])
                self.assertEqual(calls[-1][1],{'georgia_target':self.target});self.assertEqual(len(calls),9)
                value['total']+=1;self.assert_refused(obj.functional,'georgia_candidate_search')

    def test_live_report_empty_detail_semantics_request_fence_and_manifest_count_are_enforced(self):
        report=self.live();oracle=report['oracleSha256'];self.assertTrue(host.georgia_live_passed(report,self.plan,oracle,rows=1))
        for key in ('readOnlyBrowserFence','backNavigationPassed','identityPassed','sameCityDetailPassed'):
            self.assertFalse(host.georgia_live_passed({**report,key:False},self.plan,oracle,rows=1),key)
        for key in ('productionMutations','directSupplierApiRequests','unexpectedRequests'):
            self.assertFalse(host.georgia_live_passed({**report,key:1},self.plan,oracle,rows=1),key)
        for changed in ({'apiRequests':33},{'elapsedMs':240001},{'checkedAt':'invalid'},{'speedPassed':True},{'timingPolicy':host.UAE_LOCAL_TIMING_POLICY}):
            self.assertFalse(host.georgia_live_passed({**report,**changed},self.plan,oracle,rows=1))
        empty=self.live(True);self.assertTrue(host.georgia_live_passed(empty,self.plan,oracle,rows=0))
        self.assertFalse(host.georgia_live_passed(empty,self.plan,oracle,rows=1))
        self.assertFalse(host.georgia_live_passed({**empty,'sameCityDetailPassed':True},self.plan,oracle,rows=0))
        self.assertFalse(host.georgia_live_passed({**empty,'detailCase':'priced'},self.plan,oracle,rows=0))

    def test_browser_evidence_binds_three_retained_markets_and_exact_report_bytes(self):
        obj=self.instance();params,details=self.envelope(obj);result=obj.browser_evidence(params)
        self.assertTrue(result['saved']);self.assertEqual(result['speedReportSha256'],host.sha(base64.b64decode(params['speedBase64'])))
        self.assertEqual((obj.directory/'BROWSER_SPEED.json').read_bytes(),base64.b64decode(params['speedBase64']))
        for key in ('retainedKoreaPointerPassed','retainedUaePointerPassed','retainedGreenPointerPassed'):
            bad={**details,key:False};changed={**params,'detailsBase64':base64.b64encode(host.json_bytes(bad)).decode()}
            self.assert_refused(lambda:obj.browser_evidence(changed),'georgia_browser_binding')
        bad={**details,'georgiaReport':'not the verified report'};changed={**params,'detailsBase64':base64.b64encode(host.json_bytes(bad)).decode()}
        self.assert_refused(lambda:obj.browser_evidence(changed),'georgia_browser_binding')
        params,_=self.envelope(obj,self.live(True));self.assert_refused(lambda:obj.browser_evidence(params),'browser_evidence_binding')

    def test_genuine_empty_browser_evidence_records_no_fictitious_detail_success(self):
        self.target,self.manifest=self.install(0);self.plan['georgiaTarget']=self.target
        obj=self.instance();params,_=self.envelope(obj,self.live(True));self.assertTrue(obj.browser_evidence(params)['saved'])
        saved=json.loads((obj.directory/'BROWSER_SPEED.json').read_bytes())
        self.assertTrue(saved['emptyComplete']);self.assertIsNone(saved['sameCityDetailPassed'])
        self.assertEqual(saved['detailCase'],'not_applicable_complete_empty')


class GeorgiaProductionBindingTests(unittest.TestCase):
    def test_production_readiness_requires_the_real_retained_image_pin(self):
        if host.GEORGIA_LOCAL_RETAINED_IMAGE is None:
            self.assertFalse(host.georgia_local_binding_ready())
            plan={**host.GEORGIA_LOCAL_EXACT_SOURCE_PROOF,'mode':'code-update','codeScope':host.GEORGIA_LOCAL_CODE_SCOPE,
                'runtimeFiles':sorted(host.GEORGIA_LOCAL_CODE_FILES),'acceptancePolicy':host.GEORGIA_LOCAL_TIMING_POLICY}
            self.assertFalse(host.georgia_local_identity(plan));self.assertFalse(host.georgia_local_plan(plan))
        else:
            self.assertRegex(host.GEORGIA_LOCAL_RETAINED_IMAGE,r'^sha256:[a-f0-9]{64}$')
            self.assertTrue(host.georgia_local_binding_ready())


if __name__=='__main__': unittest.main()
