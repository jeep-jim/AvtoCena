import {parseCatalogSort} from './catalog-sort';
import type {DatabaseSync,SQLInputValue} from 'node:sqlite';
import type {VehicleOffer} from './types';
import {ajesResultFilter} from './ajes-result-filter';
import {ajesCatalogQuery} from './ajes-query';
import {auctionSaleRange} from './auction-sale-period';
import {matchesAuctionGrades} from './auction-grade-filter';
import {catalogChassisSelections} from './catalog-filter-query';
import {validateJapanDriveSelection} from './japan-drive';

// Always build a fresh private DB. The caller publishes only a verified generation.
export function buildAleadoIndex(db:DatabaseSync,rows:Iterable<VehicleOffer>){
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec(`CREATE TABLE lots(id TEXT PRIMARY KEY,section TEXT,day TEXT,expiry INTEGER,
    make TEXT,model TEXT,drive TEXT,chassis TEXT,lot TEXT,year INTEGER,mileage INTEGER,
    cc INTEGER,gear TEXT,grade TEXT,price INTEGER,offer TEXT NOT NULL)`);
  const insert=db.prepare('INSERT INTO lots VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  let sales=0,trades=0,codes=0;
  for(const o of rows){
   if(o.market!=='japan'||o.sourceId!=='aleado_japan'||!o.auctionDate)throw Error('aleado_source');
   const sold=o.status==='sold';
   if(sold?(o.auctionResult!=='sold'||!(Number(o.sourcePrice)>0)):(o.status!=='active'||o.priceMode!=='auction_start'))throw Error('aleado_section');
   const code=String(o.operational.chassisCode||'');
   insert.run(o.id,sold?'sold':'trades',o.auctionDate,o.expiresAt?Date.parse(o.expiresAt):null,
    o.make.toUpperCase(),o.model.toUpperCase(),o.drive??null,code,o.lotNumber??null,o.year,
    o.mileageKm??null,o.engineCc??null,o.transmission??null,o.auctionGrade??null,o.sourcePrice,JSON.stringify(o));
   if(sold)sales++;else trades++;
   if(code)codes++;
  }
  if(!sales||!trades||!codes)throw Error('aleado_incomplete');
  db.exec(`CREATE INDEX by_day ON lots(section,day,id);
    CREATE INDEX by_drive ON lots(section,drive,day,id);
    CREATE INDEX by_code ON lots(section,chassis,drive,day,id);
    CREATE INDEX by_make ON lots(section,make,model,day,id);
    CREATE INDEX by_lot ON lots(section,lot); COMMIT`);
  return {sales,trades,codes};
 }catch(error){db.exec('ROLLBACK');throw error}
}

// Filter and count against one immutable snapshot. Never expose the private rows as API JSON.
export function aleadoPage(db:DatabaseSync,params:Record<string,string>,now=new Date()){
 if(params.market!=='japan'||!['','trades','auction'].includes(params.stock||''))throw Error('aleado_market');
 const trades=params.stock==='trades';
 const q=ajesCatalogQuery(params);
 const filter=ajesResultFilter(params);
 const where=['section=?'],args:SQLInputValue[]=[trades?'trades':'sold'];
 function select(field:string,values:string[]){
  if(!values.length||values.length>100)throw Error('aleado_selection');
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
 if(q.frameNumber)throw Error('aleado_frame_unavailable');
 if(q.make)select('make',q.make.toUpperCase().split(/[,|]/));
 if(q.model)select('model',q.model.toUpperCase().split('|'));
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
 const from=' FROM lots WHERE '+where.join(' AND ');
 const sort=parseCatalogSort(q.sort);
 if(!sort)throw Error('aleado_sort');
 const columns={auctionDateDesc:'day DESC',auctionDateAsc:'day ASC',year:'year DESC',yearAsc:'year ASC',
  mileage:'mileage ASC NULLS LAST',mileageDesc:'mileage DESC NULLS LAST',
  totalRub:'price ASC NULLS LAST',totalRubDesc:'price DESC NULLS LAST'};
 const terms=sort.map(k=>columns[k]);
 if(!sort.some(k=>k.startsWith('auctionDate')))terms.push(trades?'day ASC':'day DESC');
 const order=' ORDER BY '+[...terms,'id'].join(',');
 const residual=Boolean(q.auctionGrade||q.fuel||q.color||filter.powerFilter||filter.priceFilter||filter.hideSanctioned||params.bodyType||params.body);
 if(!residual){
  const total=Number(db.prepare('SELECT count(*) AS n'+from).get(...args)?.n);
  const rows=db.prepare('SELECT offer'+from+order+' LIMIT ? OFFSET ?').all(...args,size,offset);
  return {total,items:rows.map(r=>JSON.parse(String(r.offer)) as VehicleOffer)};
 }
 let total=0;
 for(const r of db.prepare('SELECT offer'+from+order).iterate(...args)){
  const offer=JSON.parse(String(r.offer)) as VehicleOffer;
  if(!filter.matches(offer)||!matchesAuctionGrades(offer.auctionGrade,q.auctionGrade))continue;
  if(total>=offset&&items.length<size)items.push(offer);
  total++;
 }
 return {total,items};
}
