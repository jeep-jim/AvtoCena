# Pinned local retirement for verified China data rollbacks only.
# Loaded after the repository's release-host.py in an isolated SSH process.
import shutil
PINS = [["b9c71e31cb6ec1641dc6293a34559fca47b5f03be93ad481893f15a4795676d2","049c27d5b0a91a5f6313a1a902fd8cabece2654c2d0e1fd51e9992174bd9ff10","1447ca97af7d845f0aed3019bddee724d38f70133534f5c4d56796a6b1157ad7","7586dde880fbdb394df6118100f8345c82f3741675212d580b49981a802d057b"],["b721a90597d4c51d57afe4445d121c7499cdfc4084a499bf658c4ef3815fd105","7a24fa293c63cb24a65331aff1f227301599898693799f220ed6450986a596f4","4fdea6865984bbf79884d1f641fb694ff903a206525e3b76fa80e93e4ea70d01","619f3434f4a2651bdeb1dce04dbcc4968464c57f83779794be5f24c928070937"],["508107519cb5cca742d40fb472eb673ce9bb3c7d537cbfa848865cc8539f6cf8","5035405cd9e1abb3471e3aecc4fca672a7906568b55a18d0d5da74efb0352da0","d2c36f12c5bda117ecc5e286f52e07132896e3444e29318b66c6b1f716fa058f","fcbe0b90a4d6f778c9a459e5e504adae05d2987a67cd9fb1a2c2b5ba4ee790dc"],["a96d39d071953a21e3a588a71f2aacf494c13c16005794918f6ec01f8bd28903","6719a3bfcc76908044ae236d636b98bf6f83c08738039da4bb230450059dccab","9372877838d7f1e81ef4ef49a02b38eec95a35a35deeec48c35b9d9ae0da9c52","95d9c1f0c6281a609f6c22a2c4cf87257a7759706b235d1bd475543b825cd89c"],["98b9088ebabcbf004b64e00becad93e45b30d196cefad0b21d9c971b407c1d92","2cde3dcb5d2beaa8e2f147ea8cd8f99e2457ffb72a07106b7f99f7e0b6f130b4","1fd2c288778f8899cb7dab47bd394914ad41901cae87c6042d7a971553fb6134","07bf52b49115d8f7c8c804d86c0fd7df8857abcaf9d449f6a5ec7a5715fa4dd5"]]

def pin_digest(value):
    return sha(json.dumps(value,sort_keys=True,separators=(',',':')).encode())

def inspect_cut(directory, pin):
    for p in (BASE, directory.parent.parent, directory.parent, directory, directory/'generation'):
        private_directory(p)
    need(not os.path.lexists(directory/'ACCEPTED.json'), 'accepted_exists')
    plan,_ = diagnosis_json(directory/'PLAN.json')
    rb,_ = diagnosis_json(directory/'ROLLED_BACK.json')
    rt,nonce=directory.parent.parent.name,directory.name
    need([sha((rt+nonce).encode()),pin_digest(plan),pin_digest(rb),sha(plan['generationId'].encode())]==pin,'pin_changed')
    need(plan['runtimeSha']==rt and plan['nonce']==nonce and generation_update(plan),'data_cut')
    need(rb['version']==1 and rb['kind']=='china-host-rollback-v1' and rb['release']==rt
         and all(rb.get(k) is True for k in ('retainedRunning','candidateRemoved','ingressRestored'))
         and all(rb[k]==plan[k] for k in ('nonce','pricingRuntimeSha','generationId','generationManifestSha256',
         'privateGenerationReceiptSha256','sourceDescriptorSha256','imageId','previousAcceptedETag','previousAcceptedStateSha256')),'rollback_binding')
    need(read_outcome({'runtimeSha':rt,'nonce':nonce},verify_current=False)['status']=='rolled_back','outcome')
    prior,_,_=accepted_predecessor(plan)
    need(rb['retainedImageId']==prior['imageId'] and rb['retainedRuntimeSha']==prior['runtimeSha'],'predecessor')
    names=[x['name'] for x in plan['files']]
    need(len(set(names))==len(names) and set(names)==expected_files(plan),'files')
    return plan

def inventory():
    result={}
    for d in BASE.glob('*/china-next/*'):
        rt,n=d.parent.parent.name,d.name
        if re.fullmatch('[0-9a-f]{40}',rt) and re.fullmatch('[0-9a-f]{32}',n):
            result[sha((rt+n).encode())]=d
    return result

def closed_files(targets):
    ids={(i[0],i[1]) for _,i in targets}
    for proc in Path('/proc').glob('[0-9]*'):
        try:
            for fd in (proc/'fd').iterdir():
                try: info=fd.stat()
                except FileNotFoundError: continue
                need((info.st_dev,info.st_ino) not in ids,'reader')
            for line in (proc/'maps').read_text(errors='replace').splitlines():
                fields=line.split(None,5)
                if len(fields)>=5 and fields[4]!='0':
                    a,b=fields[3].split(':')
                    need((os.makedev(int(a,16),int(b,16)),int(fields[4])) not in ids,'mapping')
        except (FileNotFoundError,ProcessLookupError): continue

def fence(d,plan,pin,refs,guarded,expiry):
    need(time.time()+30<expiry,'lease_expired')
    need(inspect_cut(d,pin)==plan,'changed')
    need(all(ref['generationId']!=plan['generationId'] and deployment_identity(ref)!=(plan['runtimeSha'],plan['nonce']) for ref in refs),'protected')
    for row in docker('GET','/containers/json?all=1'):
        info=docker('GET','/containers/'+row['Id']+'/json')
        need((info['Config'].get('Labels') or {}).get('avtocena.china.nonce')!=plan['nonce'],'candidate')
        for mount in info['Mounts']:
            if not mount.get('Source'): continue
            src=Path(mount['Source'])
            need(src.is_absolute(),'mount')
            src=src.resolve()
            need(src!=d and src not in d.parents and d not in src.parents,'mounted')
    for ident,ref,nonce in guarded:
        check_mounted_reference(docker('GET','/containers/'+ident+'/json'),ref,nonce)
    health(backend(CONFIG.read_bytes()),refs[0]['runtimeSha'])

def process_cut(d,pin,apply):
    plan=inspect_cut(d,pin)
    targets=[]
    for row in plan['files']:
        if row['name'] not in {'details.sqlite','query.sqlite','DISPOSITIONS.ndjson','FILTER_SEMANTICS.json','FX_RECEIPT.json','RECONCILIATION.json'}: continue
        f=d/'generation'/row['name']
        if not os.path.lexists(f): continue
        ident=reuse_file_identity(f)
        need(ident[2]==row['bytes'] and file_sha(f)==row['sha256'] and reuse_file_identity(f)==ident,'payload')
        targets.append((f,ident))
    if not targets: return 0
    print('authority',flush=True)
    msg=json.loads(sys.stdin.buffer.readline())
    state,intent=checked_publication_view(msg['view'],committed=True)
    lease=checked_observation(msg['lease'])
    need(lease['status']=='held' and lease['market']=='china' and lease['kind']=='china-market-lease-v1','lease')
    expiry=datetime.datetime.fromisoformat(lease['expiresAt'].replace('Z','+00:00')).timestamp()
    refs=[state['current'],state['rollback']]
    need(all(refs) and intent['nonce']!=plan['nonce'],'protected')
    lock=reuse_lock()
    try:
        records=[verified_history(ref) for ref in refs]
        current=verify_live_reference(refs[0],records[0]['nonce'])
        rows=[docker('GET','/containers/'+r['Id']+'/json') for r in docker('GET','/containers/json?all=1')]
        guarded=[]
        for ref,receipt in zip(refs,records):
            matches=[r for r in rows if (r['Config'].get('Labels') or {}).get('avtocena.china.nonce')==receipt['nonce']]
            need(len(matches)==1,'container')
            guarded.append((matches[0]['Id'],ref,receipt['nonce']))
        need(current['Id']==guarded[0][0]!=guarded[1][0],'live')
        fence(d,plan,pin,refs,guarded,expiry)
        closed_files(targets)
        for f,ident in targets: need(reuse_file_identity(f)==ident,'identity')
        if apply:
            for f,ident in targets:
                fence(d,plan,pin,refs,guarded,expiry)
                need(reuse_file_identity(f)==ident and time.time()+15<expiry,'changed')
                f.unlink()
            fd=os.open(d/'generation',os.O_DIRECTORY|os.O_RDONLY)
            try: os.fsync(fd)
            finally: os.close(fd)
            fence(d,plan,pin,refs,guarded,expiry)
        return sum(i[2] for _,i in targets)
    finally: os.close(lock)

def run_retirement(apply):
    os.nice(15)
    dirs=inventory()
    for idx,pin in enumerate(PINS):
        before=shutil.disk_usage(BASE).free
        try:
            n=process_cut(dirs[pin[0]],pin,apply)
            print(json.dumps(dict(index=idx,verified=n,removed=n if apply else 0,free=shutil.disk_usage(BASE).free,before=before)),flush=True)
        except Exception as err:
            code=str(err) if isinstance(err,ReleaseError) and re.fullmatch('china_host_[a-z0-9_]+',str(err)) else type(err).__name__
            print(json.dumps(dict(index=idx,blocked=code,line=__import__('traceback').extract_tb(err.__traceback__)[-1].lineno)),flush=True)
            raise
