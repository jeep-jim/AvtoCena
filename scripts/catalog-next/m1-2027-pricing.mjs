import {execFileSync} from 'node:child_process';
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const approved = new Map([
  ['9eaee7c0d85c2e6ef2d9124d3ab872158d6f2171',['bec25d36c9b0524b3c1bd0b8a382b11def5ec3d6','8dc0dfff4cf9b4977dfa04b3fa04abeec14ffcbe','57535c2299a63ee6406c93121366e1764ce143506ed2557de5f9145bb1e51f33']],
  ['64c6338e0db23c8999096bceefbf113c0136fe15',['934ebab06b9b9205f9d993e86843225c750228c1','9952e1efae38b9cf10cfda1f6ddf5f34015a4cf8','1cd7a9366153c98aad728f72275dffcbb193909c0a854c877aef49aa2bd460a2']],
  ['d507e2cf1b5821d47497023e79150a45ea57a8af',['bc6b468f5833879b229e14874a7254633088ea5b','5efaba9b876100c1d62b1e307cc31120f208a3fd','36ca262485fa5e6452240aff5d84c7fdc557d4de2848cad6a944f9b9ee2890cc']],
  ['a2305966a5144be2aa3410a3826520bc63b785d4',['52b63c0a32079c6ac79447f636dae91e82118265','f0be243a0f0364d670f42b8281d0ba10062bb18b','22aedc957a45ade98762933867faa62360a187360ced29673feca6d03c88c275']],
  ['1d5bb7455c162a65bf06e1b20f392122badfad66',['8eb63d283f35b7c83903dab2ef7c883c0b412baf','63c9a841acb5a21cd87491893ef10bb34655e203','f222c15f8a49c1eca701235072c1ef573bc03cd0250f0af32dce9ab5a3337037']],
  ['782f8ad661f1f2ba383231acf6600a404f5340f8',['091005f33609212809130fff878c1b0e449d89ba','f76c82145d1a837e37c2deea63d319a5057ccaea','7a038e2188f0213d297aea0ad54d73fef306720e1047cc765aa922ca58eb6049']],
  ['6721b3804bb3d0d5d5668678f90fc0f8b518bab3',['a8b30c0785099adc669fb7562765c1fbb7873d44','3e0d65dfe99eb83b37cba00e907480682cc1cd3f','989a97d3f132e9ea88f8e856649945b0204aa836d6a5b015e66c1993cb784ec9']],
  ['c867fbba0115baa8b4013ad40999cc782713e62e',['d919831182115d995c6e4e00ed062b820faa153e','8f7ec5ce523b91bc7bfe924b9b401ecacf25d33c','33e95e7f549838896e17b284a6f5990ad52f626581077917065683d489be81fe']],
]);

// Source and management receipts retain their original revision. The calculator
// has its own independently verified tree, version and input digest.
export function m1Binding(source) {
  const pin=approved.get(source);
  if(!pin) throw Error('m1_unreviewed_source');
  const [revision,tree,calculationVersion]=pin;
  return {source,revision,tree,calculationVersion};
}

// Build a private index, never modify the original checkout or its index.
// The approved tree covers every file, including data and delivery policies.
export function stageM1(root,source,parent){
  const proof=m1Binding(source);
  const dir=fs.mkdtempSync(path.join(parent,'m1-price-'));
  const env={...process.env,GIT_INDEX_FILE:path.join(dir,'index')};
  const git=(args,input)=>execFileSync('git',['--no-replace-objects',...args],
    {cwd:root,env,input,maxBuffer:32*1024**2,stdio:['pipe','pipe','pipe']});
  try{
    assert.equal(git(['rev-parse','HEAD']).toString().trim(),source);
    git(['read-tree',source]);
    for(const name of ['russiaCustoms','russiaCustomsV2']){
      const file='packages/engine/src/calculation/'+name+'.ts';
      const body=fs.readFileSync(new URL('../../'+file,import.meta.url));
      const blob=git(['hash-object','-w','--stdin'],body).toString().trim();
      git(['update-index','--cacheinfo','100644,'+blob+','+file]);
    }
    const pricingFile='apps/web/lib/catalog/customs-pricing.ts';
    const original=git(['show',source+':'+pricingFile]).toString();
    const updated=original.replace('  const customsInput = {','  const customsInput = {\n    catalogYearEstimate: !commercial,')
      .replace('  const youngImportFreight = youngImportIncludesLogistics(offer.market, ageInput);',"  const yearOnly = !ageInput.productionDate || /^\\d{4}$/.test(String(ageInput.productionDate).trim());\n  const estimateYear = Number(ageInput.year || ageInput.productionDate);\n  const estimateDate = ageInput.importedAt || new Date();\n  const pricingYear = estimateDate.getTime() >= Date.UTC(2026, 11, 30)\n    ? Math.max(2027, estimateDate.getUTCFullYear()) : estimateDate.getUTCFullYear();\n  const youngImportFreight = !commercial && yearOnly && estimateYear >= 1900 && (offer.market === \"china\" || offer.market === \"korea\")\n    ? pricingYear - estimateYear < 3\n    : youngImportIncludesLogistics(offer.market, ageInput);");
    assert.ok(updated.includes('catalogYearEstimate: !commercial,') && updated.includes('pricingYear - estimateYear < 3'));
    const priceBlob=git(['hash-object','-w','--stdin'],updated).toString().trim();
    git(['update-index','--cacheinfo','100644,'+priceBlob+','+pricingFile]);
    const replay='apps/web/lib/catalog/live-business-pricing.ts';
    const replaySource=git(['show',source+':'+replay]).toString();
    const replayUpdated=[["    const includeTransport = commercial || youngImportIncludesLogistics(market, inputs);","    const estimateYear = Number(inputs.year || inputs.productionDate);\n    const yearOnly = !inputs.productionDate || /^\\d{4}$/.test(String(inputs.productionDate).trim());\n    const estimateDate = inputs.importedAt;\n    const pricingYear = estimateDate.getTime() >= Date.UTC(2026, 11, 30)\n      ? Math.max(2027, estimateDate.getUTCFullYear()) : estimateDate.getUTCFullYear();\n    const includeTransport = commercial || (yearOnly && estimateYear >= 1900 && (market === \"china\" || market === \"korea\")\n      ? pricingYear - estimateYear < 3 : youngImportIncludesLogistics(market, inputs));"],["const customs = calculateRussiaCustomsForIndividual(inputs);","const customs = calculateRussiaCustomsForIndividual({...inputs, catalogYearEstimate: !commercial});"],["...(snapshot.warnings || []),...customs.warnings","...(snapshot.warnings || []).filter((w:string)=>!w.startsWith(\"Месяц выпуска неизвестен\") && !w.startsWith(\"Предварительная цена по году выпуска\")),...customs.warnings"]].reduce((v,[a,b])=>v.replace(a,b),replaySource);
    assert.ok(replayUpdated.includes('catalogYearEstimate: !commercial'));
    const replayBlob=git(['hash-object','-w','--stdin'],replayUpdated).toString().trim();
    git(['update-index','--cacheinfo','100644,'+replayBlob+','+replay]);
    assert.equal(git(['write-tree']).toString().trim(),proof.tree,'m1_tree');
    const target=path.join(dir,'calculator');
    fs.mkdirSync(target);
    const files=git(['ls-files','-z','--','apps','packages','scripts','tests/helpers','package.json','tsconfig.json']);
    git(['checkout-index','--prefix='+target+'/','-z','--stdin'],files);
    for(const key of ['data','node_modules']){
      fs.symlinkSync(fs.realpathSync(path.join(root,key)),path.join(target,key),'dir');
    }
    process.once('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
    return {target,proof};
  }catch(error){fs.rmSync(dir,{recursive:true,force:true});throw error}
}

// An explicitly approved marker-only push may request a single early refresh.
// Scheduled runs, unrelated marker changes and pending publications keep normal cadence.
export function m1Requested(market,invocation,environment){
  if(invocation?.event!=='push'||invocation.markerPath!=='.github/market-runs/catalog-next-'+market+'-cycle.json'
    || !environment.GITHUB_EVENT_PATH) return false;
  const {head_commit:head}=JSON.parse(fs.readFileSync(environment.GITHUB_EVENT_PATH,'utf8'));
  return head?.id===invocation.sourceSha && head?.message==='Refresh M1 2027 '+market;
}
