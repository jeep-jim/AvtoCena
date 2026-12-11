import concurrent.futures,urllib.request as u,urllib.parse as p,hashlib,json,time,datetime
targets=['ce838e07d08dde310aeef400','055be2faa31ceb527c5b1adc','a9f9b2275f8f66a1cc5a3d1c','7bdb7f2b63fd60351c1d80dd','541b3819536348dc6d16b1c7']
def find(row):
 params=row.get('parameters') or {}
 rate=row.get('currencyRate') or {}
 basis=row.get('deliveryPricingBasis') or {}
 return dict({k:row[k] for k in ['id','make','model','title','year','engineCc','powerHp','powerKw','power30MinKw','fuel','drive','sellerPriceRub','sourcePrice','totalRub','deliveryCity','city','fullPriceRub','priceMode','calculationStatus','priceStatus','catalogPricingMode','managementLearned','status','powerDataSource','catalogSaved'] if k in row},**({'params':{k:params[k] for k in ('fuel','power30MinKw','powerHp','engineCc') if k in params}} if params else {}),**({'foreign':{k:rate[k] for k in ('sourcePrice','currency') if k in rate}} if rate else {}),**({'delivery':{k:basis[k] for k in ('deliveryRub','subtotalRub','percents') if k in basis}} if basis else {}))
def query(kv):
 k,v=kv
 url='https://avtocena.com'+('/api/catalog/search?'+p.urlencode(v) if v else '/api/health')
 begin=time.monotonic()
 try:
  r=u.urlopen(url,timeout=25)
  raw=r.read()
  d=json.loads(raw)
  evidence=dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(),url=url,durationMs=round((time.monotonic()-begin)*1000),sha256=hashlib.sha256(raw).hexdigest(),httpStatus=r.status,headers={k:r.headers[k] for k in ['Date','Age','X-Cache'] if k in r.headers})
  evidence.update({key:d[key] for key in ['ok','generationId','releaseSha','calculationVersion','total','pageSize'] if key in d})
  if 'items' in d:
   evidence['pageLength']=len(d['items'])
   evidence['items']=[dict(find(row),preview=find(row.get('catalogSavedPreview') or {})) for row in d['items'] if row['id'] in targets]
  return k,evidence
 except Exception as e: return k,{'error':str(e)[:100],'url':url}
cases={'health':None,'Yaris':dict(market='europe',make='Toyota',model='Yaris Cross',yearFrom=2026,yearTo=2026,city='Владивосток',page=1,pageSize=48),'Fiat':dict(market='europe',make='Fiat',model='500X',yearFrom=2023,yearTo=2023,mileageFrom=99000,mileageTo=99000,page=1,pageSize=24)}
with concurrent.futures.ThreadPoolExecutor(3) as e:
 result=dict(e.map(query,cases.items()))
print(json.dumps(result,ensure_ascii=False,indent=2))
