import {resolvedLot,effectiveFuelSql,type FuelRules,fuelKey} from './aleado-fuel';
import {matchesCatalogModel} from './model-filter';
import {filterName} from './filter-display';
import {inventorySpellings} from './model-discovery-spelling';
import {modelSearchName} from './model-search-name';
import {canonicalCatalogBrand} from './brands';
import {seriesMatcher} from './model-discovery-series';
import {deliveryAdjustment,type DeliveryPricingBasis} from './card-city-delivery';
import {quoteCityDelivery} from './city-delivery';
import {parseCatalogSort} from './catalog-sort';
import type {DatabaseSync,SQLInputValue} from 'node:sqlite';
import type {VehicleOffer} from './types';
import {ajesResultFilter} from './ajes-result-filter';
import {ajesCatalogQuery} from './ajes-query';
import {auctionSaleRange} from './auction-sale-period';
import {auctionGradeSelections} from './auction-grade-filter';
import {auctionGradeLabel} from './japan-export-restriction';
import {catalogBodyType} from './pickup-body';
import {filterSelections} from './filter-selections';
import {catalogChassisSelections} from './catalog-filter-query';
import {validateJapanDriveSelection} from './japan-drive';

// Always build a fresh private DB. The caller publishes only a verified generation.
export function buildAleadoIndex(db:DatabaseSync,rows:Iterable<VehicleOffer>){
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec(`CREATE TABLE lots(id TEXT PRIMARY KEY,section TEXT,day TEXT,expiry INTEGER,
    make TEXT,model TEXT,drive TEXT,chassis TEXT,lot TEXT,year INTEGER,mileage INTEGER,
    cc INTEGER,gear TEXT,grade TEXT,price INTEGER,body TEXT,fuel TEXT,allowed INTEGER,offer TEXT NOT NULL)`);
  const insert=db.prepare('INSERT INTO lots VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  db.exec('CREATE TABLE aleado_power160(id TEXT PRIMARY KEY) WITHOUT ROWID');
  const includePower=db.prepare('INSERT INTO aleado_power160 VALUES(?)');
  const power=ajesResultFilter({market:'japan',powerTo:'160'});
  const exportFilter=ajesResultFilter({market:'japan',hideSanctioned:'1'});
  let sales=0,trades=0,codes=0;
  for(const o of rows){
   if(o.market!=='japan'||o.sourceId!=='aleado_japan'||!o.auctionDate)throw Error('aleado_source');
   const sold=o.status==='sold';
   if(sold?(o.auctionResult!=='sold'||!(Number(o.sourcePrice)>0)):(o.status!=='active'||o.priceMode!=='auction_start'))throw Error('aleado_section');
   const code=String(o.operational.chassisCode||'');
   insert.run(o.id,sold?'sold':'trades',o.auctionDate,o.expiresAt?Date.parse(o.expiresAt):null,
    o.make.toUpperCase(),o.model.toUpperCase(),o.drive??null,code,o.lotNumber??null,o.year,
    o.mileageKm??null,o.engineCc??null,o.transmission??null,auctionGradeLabel(o.auctionGrade)??null,o.sourcePrice,
    catalogBodyType(o)??null,o.fuel??null,Number(exportFilter.matchesSanctions(o)),JSON.stringify(o));
   if(power.matchesPower(o))includePower.run(o.id);
   if(sold)sales++;else trades++;
   if(code)codes++;
  }
  if(!sales||!trades||!codes)throw Error('aleado_incomplete');
  db.exec(`CREATE INDEX by_day ON lots(section,day,id);
    CREATE INDEX by_drive ON lots(section,drive,day,id);
    CREATE INDEX by_code ON lots(section,chassis,drive,day,id);
    CREATE INDEX by_make ON lots(section,make,model,day,id);
    CREATE INDEX by_mileage ON lots(section,mileage,day,id,expiry);
    CREATE INDEX by_year ON lots(section,year,day,id,expiry);
    CREATE INDEX by_volume ON lots(section,cc,day,id,expiry);
    CREATE INDEX by_gear ON lots(section,gear,day,id,expiry);
    CREATE INDEX by_allowed ON lots(section,allowed,day,id);
    CREATE INDEX by_grade ON lots(section,grade,day,id);
    CREATE INDEX by_body ON lots(section,body,day,id);
    CREATE INDEX by_fuel ON lots(section,fuel,day,id);
    CREATE INDEX by_lot ON lots(section,lot); COMMIT`);
  return {sales,trades,codes};
 }catch(error){db.exec('ROLLBACK');throw error}
}

// Filter and count against one immutable snapshot. Never expose the private rows as API JSON.
export function aleadoPage(db:DatabaseSync,params:Record<string,string>,now=new Date(),memoryPower=false,rules?:FuelRules){
 if(params.market!=='japan'||!['','trades','auction'].includes(params.stock||''))throw Error('aleado_market');
 const trades=params.stock==='trades';
 const q=ajesCatalogQuery(params);
 const filter=ajesResultFilter(params);
 const where=['section=?'],args:SQLInputValue[]=[trades?'trades':'sold'];
 function select(field:string,values:string[]){
  if(!values.length||values.length>(field==='model'?2048:field==='make'?400:100))throw Error('aleado_selection');
  where.push(field+' IN ('+values.map(()=>'?').join(',')+')');args.push(...values);
 }
 if(trades){
  where.push('day>=? AND (expiry IS NULL OR expiry>?)');
  args.push(new Date(now.getTime()+9*3600000).toISOString().slice(0,10),now.getTime());
  if(params.tradeDay){where.push('day=?');args.push(params.tradeDay)}
 }else if(q.salePeriod){
  const range=auctionSaleRange(q.salePeriod,now);
  if(range){where.push('day>=? AND day<?');args.push(range.from,range.toExclusive)}
 }
 const indexedPower=memoryPower||params.powerTo==='160'&&!params.powerFrom&&
   !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='aleado_power160'").get();
 if(indexedPower)where.push(memoryPower?'ac_power160(rowid)=1':'id IN (SELECT id FROM aleado_power160)');
 if(filter.hideSanctioned)where.push('allowed=1');
 if(q.auctionGrade)select('grade',auctionGradeSelections(q.auctionGrade));
 if(params.bodyType||params.body)select('body',filterSelections(params.bodyType||params.body));
 let fuelColumn=effectiveFuelSql;
 if(params.fuel&&rules?.size){
  const makes=[...new Set([...rules.keys()].map(key=>key.split('|')[0]))];
  args.push(JSON.stringify(makes));
  (db as DatabaseSync&{function(name:string,opts:{deterministic:boolean},fn:(...args:unknown[])=>string|null):void}).function('ac_confirmed_fuel',{deterministic:true},(make,model,year,chassis,cc)=>rules.get(fuelKey(make,model,year,chassis,cc))??null);
  fuelColumn="COALESCE(CASE WHEN make IN (SELECT value FROM json_each(?)) THEN ac_confirmed_fuel(make,model,year,chassis,cc) END,"+effectiveFuelSql+")";
 }
 if(params.fuel)select(fuelColumn,filterSelections(params.fuel.replaceAll('electrified','hybrid|electric')));
 if(q.frameNumber)throw Error('aleado_frame_unavailable');
 const makes=q.make?.split(/[,|]/).map(v=>v.trim().toUpperCase())||[];
 const selectedMakes=[...new Set(makes.flatMap(v=>{
  const canonical=canonicalCatalogBrand(v).toUpperCase();
  return [v,canonical,v.replace(/-/g,' '),canonical.replace(/-/g,' ')];
 }))];
 if(q.make)select('make',selectedMakes);
 if(q.model){
  const requested=q.model.toUpperCase().split('|');
  const names=new Set(requested);
  if(makes.length!==1){
   const sql="SELECT DISTINCT make,model FROM lots WHERE section=?"+(selectedMakes.length?" AND make IN ("+selectedMakes.map(()=>'?').join(',')+")":"");
   for(const row of db.prepare(sql).all(trades?'trades':'sold',...selectedMakes)){
    if(requested.some(name=>matchesCatalogModel(row.model,name,row.make)))names.add(String(row.model));
   }
  }
  if(makes.length===1){
   const families=requested.map(value=>seriesMatcher(makes[0],value));
   if(requested.length){
    const ru=requested.some(s=>/[а-яё]/i.test(s));
    const compact=(s:string)=>modelSearchName(makes[0],filterName(makes[0],s)).normalize('NFKC').toUpperCase().replace(/Ё/g,'Е').replace(/[–—\s-]+/g,'');
    const literals=new Set(requested.map(compact));
    const sql='SELECT DISTINCT model FROM lots WHERE section=? AND make IN ('+selectedMakes.map(()=>'?').join(',')+')';
    for(const row of db.prepare(sql).all(trades?'trades':'sold',...selectedMakes)){
     const model=String(row.model);
     if(literals.has(compact(model))||requested.some(name=>matchesCatalogModel(model,name,makes[0]))||families.some(match=>match?.(model))||
        (ru&&inventorySpellings(model).some(alias=>literals.has(compact(alias)))))names.add(model);
    }
   }
  }
  select('model',[...names]);
 }
 if(q.drive)select('drive',validateJapanDriveSelection(q.drive));
 if(q.chassis)select('chassis',catalogChassisSelections(q.chassis)||[]);
 if(q.lotNumber)select('lot',[q.lotNumber]);
 if(q.transmission)select('gear',q.transmission.split('|'));
 for(const [field,lo,hi] of [['year',q.yearFrom,q.yearTo],['mileage',q.mileageFrom,q.mileageTo],['cc',q.engineFrom,q.engineTo]] as const){
  if(lo!==undefined){where.push(field+'>=?');args.push(lo)}
  if(hi!==undefined){where.push(field+'<=?');args.push(hi)}
 }
 const page=q.page??1,size=q.pageSize??24;
 if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(size)||size<1||size>100)throw Error('aleado_page');
 const offset=(page-1)*size,items:VehicleOffer[]=[];
 // Only a prepared sold price qualifies. A bid is not a delivered price.
 const pricedSales=!trades&&filter.priceFilter&&params.hasPrice!=='no'&&
  Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE name='aleado_sold_budget' AND type='index'").get());
 if(pricedSales)where.push('price>0');
 const rangeIndex=pricedSales?' INDEXED BY aleado_sold_budget':where.every(c=>/^(section=|mileage[<>]|day>=|day<|\(expiry)/.test(c))&&where.some(c=>c.startsWith('mileage'))?' INDEXED BY by_mileage':'';
 const from=' FROM lots'+rangeIndex+' WHERE '+where.join(' AND ');
 const sort=parseCatalogSort(q.sort);
 if(!sort)throw Error('aleado_sort');
 const columns={auctionDateDesc:'day DESC',auctionDateAsc:'day ASC',year:'year DESC',yearAsc:'year ASC',
  mileage:'mileage ASC NULLS LAST',mileageDesc:'mileage DESC NULLS LAST',
  totalRub:'price ASC NULLS LAST',totalRubDesc:'price DESC NULLS LAST'};
 const terms=sort.map(k=>columns[k]);
 if(!sort.some(k=>k.startsWith('auctionDate')))terms.push(trades?'day ASC':'day DESC');
 const order=' ORDER BY '+[...terms,'id'].join(',');
 // Keep the full predicates on the lots table. Only ordered identifiers,
 // totals and the compact delivery ledger cross SQLite until a card is visible.
 if(pricedSales&&!params.color&&(!filter.powerFilter||indexedPower)&&params.hasPrice!=='no'&&
   db.prepare("SELECT 1 FROM sqlite_master WHERE name='aleado_delivery' AND type='table'").get()){
  const city=filter.priceCity?quoteCityDelivery(filter.priceCity,'japan'):null;
  const read=db.prepare('SELECT offer FROM lots WHERE id=?');
  const card=(id:string)=>resolvedLot(JSON.parse(String(read.get(id)!.offer)) as VehicleOffer,rules);
  const sql='SELECT id,price,(SELECT basis FROM aleado_delivery d WHERE d.id=lots.id) AS basis'+from+order;
  let total=0;
  for(const row of db.prepare(sql).iterate(...args)){
   let value=Number(row.price),loaded:VehicleOffer|undefined;
   if(city){
    if(!row.basis){
     loaded=card(String(row.id));
     if(!filter.matches(loaded))continue;
    }else{
     if(city.status!=='estimated')continue;
     value+=deliveryAdjustment(JSON.parse(String(row.basis)) as DeliveryPricingBasis,city.amountRub);
    }
   }
   if(!loaded&&(!(value>0)||filter.budgetMinimum!==undefined&&value<filter.budgetMinimum||
     filter.budgetMaximum!==undefined&&value>filter.budgetMaximum))continue;
   if(total>=offset&&items.length<size)items.push(loaded||card(String(row.id)));
   total++;
  }
  return {total,items};
 }
 const residual=Boolean(params.color||(filter.powerFilter&&!indexedPower)||filter.priceFilter);
 if(!residual){
  const total=Number(db.prepare('SELECT count(*) AS n'+from).get(...args)?.n);
  const keys=db.prepare('SELECT id'+from+order+' LIMIT ? OFFSET ?').all(...args,size,offset);
  const read=db.prepare('SELECT offer FROM lots WHERE id=?');
  const rows=keys.map(key=>read.get(String(key.id))!);
  return {total,items:rows.map(r=>resolvedLot(JSON.parse(String(r.offer)) as VehicleOffer,rules))};
 }
 let total=0;
 for(const r of db.prepare('SELECT offer'+from+order).iterate(...args)){
  const offer=resolvedLot(JSON.parse(String(r.offer)) as VehicleOffer,rules);
  if(!filter.matches(offer))continue;
  if(total>=offset&&items.length<size)items.push(offer);
  total++;
 }
 return {total,items};
}
