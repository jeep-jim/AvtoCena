"""Isolated account zone. No catalog mount, no catalog publication, no migration."""
import contextlib,fcntl,hashlib,http.client,json,os,pathlib,re,socket,stat,subprocess,sys,tempfile,time,urllib.parse
P=pathlib.Path
CONFIG=P('/etc/nginx/conf.d/avtocena-prepare.conf')
BACKUP=P('/var/backups/avtocena-accounts-73d01e1c')
LOCK=P('/run/lock/avtocena-runtime-change.lock')
BASE='6721b3804bb3d0d5d5668678f90fc0f8b518bab3'
WEB='73d01e1c8b3025932a0f92a32db8481022303a3a'
IMAGE='sha256:5fafc2743d498655d91b124cfd348ac1528f416609ac04a12b4cf61cbb8ece80'
MANIFEST='sha256:8f0b823b2a7afc3e94cad03ae195501f14a9da6bbf945a067bb5f02a3fc11518'
def checked_image(image):
    ident=image['Id']
    descriptor=(image.get('Descriptor') or {}).get('digest')
    require((ident==IMAGE and descriptor in (None,MANIFEST)) or (ident==MANIFEST and descriptor==MANIFEST),'image_digest')
    labels=image['Config']['Labels']
    require(labels['org.opencontainers.image.revision']==WEB and labels['avtocena.zone']=='accounts' and image['Architecture']=='amd64','image')
    return ident
ARCHIVE='6593535c62ab9a954f4f2c8f2187321013d17561b84b0f8d4f9a28ce95eacb9d'
CALC='4654386ca34f04041effe31f38259d0fae9c396ecda35c364e3a18dd125a4b90'
ZONE='avtocena-accounts-73d01e1c'
PORT=43117
HOST='avtocena.com'
PRIVATE='/app/data/knowledge/encyclopedia/calculation-v1.json'
PRIVATE_HASH='66cc4ce64e0469daad2991251f88887dcd3a07cc26510ca1b58696bcea348a3c'
ROUTES=('login','partners','knowledge','account','partner','partner/api','partner/landing','crm/dealers','crm/site','api/account/beta','api/crm/beta-applications','api/crm/dealer-program','api/dealers/apply','api/crm/settings/site')
class Stop(Exception):pass
def require(test,reason):
    if not test: raise Stop(reason)
def digest(data): return hashlib.sha256(data).hexdigest()
def run(*args,body=None,timeout=20):
    proc=subprocess.run(args,input=body,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
    if proc.returncode:
        import traceback
        caller=traceback.extract_stack()[-3 if P(args[0]).name=='docker' else -2]
        print('command_failed_at',caller.name,caller.lineno,flush=True)
    require(proc.returncode==0,'command_'+P(args[0]).name+'_'+(args[1] if len(args)>1 and args[1].isalpha() else 'failed'))
    return proc.stdout
def docker(*args,**kw):return run('/usr/bin/docker',*args,**kw)
def inspect(name):return json.loads(docker('inspect',name))[0]
def get(port,path,tls=False,rsc=False):
    conn=http.client.HTTPSConnection('127.0.0.1',443,timeout=12) if tls else http.client.HTTPConnection('127.0.0.1',port,timeout=12)
    if tls:
        import ssl
        conn.sock=ssl.create_default_context().wrap_socket(socket.create_connection(('127.0.0.1',443),timeout=12),server_hostname=HOST)
    with contextlib.closing(conn):
        headers={'Host':HOST,'Connection':'keep-alive','Accept':'text/html' if path.startswith('/login') else '*/*','Cache-Control':'no-cache'}
        if rsc:headers['RSC']='1'
        conn.request('GET',path,headers=headers)
        r=conn.getresponse()
        return r.status,r.getheader('Content-Type',''),r.read(6000000)
def health(port,expected,tls=False):
    status,_,raw=get(port,'/api/health',tls)
    record=json.loads(raw)
    require(status==200 and record['ok'] is True and record['releaseSha']==expected and record['calculationVersion']==CALC,'release_health')
def probe_login(port,tls):
    for attempt in range(3):
        try:return get(port,'/login',tls)
        except (OSError,http.client.HTTPException) as e:
            print('transport',type(e).__name__,'attempt',attempt+1,'partial',len(getattr(e,'partial',b'')),flush=True)
            if attempt==2:raise
            time.sleep(attempt+1)
def login(port,tls=False):
    status,mime,raw=probe_login(port,tls)
    require(status==200 and 'text/html' in mime,'login_status')
    html=raw.decode()
    require(all(x in html for x in ('Автодилер','Пользователь')) and all(x not in html for x in ('Автоблогер','Автопоставщик')),'role_labels')
    assets=set(re.findall('(?:src|href)="(/_account-ui/_next/static/[^"]+)"',html))
    require(any('.js' in a for a in assets) and any('.css' in a for a in assets) and len(assets)<200,'asset_list')
    for a in assets:
        require('..' not in urllib.parse.unquote(a) and not re.search('[\r\n]',a),'asset_path')
        status,mime,raw=get(port,a if tls else a.removeprefix('/_account-ui'),tls)
        require(status==200 and raw and 'text/html' not in mime,'asset_status')
    if tls:
        status,mime,_=get(port,'/login?_rsc=zone',True,True)
        require(status==200 and 'text/html' in mime,'zone_navigation')
    print('verified_login_assets',len(assets),flush=True)
def backend(raw):
    ports=re.findall(rb'proxy_pass\s+http://127\.0\.0\.1:(\d+);',raw)
    require(len(ports)==1 and 3000<=int(ports[0])<4000,'catalog_backend')
    return int(ports[0])
def current(port):
    ids=[line.split()[0] for line in docker('ps','--no-trunc','--format','{{.ID}} {{.Ports}}').decode().splitlines() if '127.0.0.1:'+str(port)+'->3000/tcp' in line]
    require(len(ids)==1,'catalog_container')
    c=inspect(ids[0])
    require(c['State']['Running'] and not c['HostConfig']['Privileged'] and any(b['HostPort']==str(port) and b['HostIp']=='127.0.0.1' for b in c['NetworkSettings']['Ports']['3000/tcp']),'catalog_binding')
    health(port,BASE)
    return c
def deploy_zone(c):
    env=dict(x.split('=',1) for x in c['Config']['Env'])
    require(len(env)==len(c['Config']['Env']) and env['AVTOCENA_RELEASE_SHA']==BASE and env['AVTOCENA_CALCULATION_VERSION']==CALC and env['JSON_STORAGE_DRIVER']=='object','environment')
    mount,=[m for m in c['Mounts'] if m['Destination']==PRIVATE]
    require(mount['Type']=='bind' and not mount['RW'] and digest(P(mount['Source']).read_bytes())==PRIVATE_HASH,'private_index')
    for k in list(env):
        if k.startswith('CATALOG_') and '_LOCAL_' in k: del env[k]
    env.update(AVTOCENA_RELEASE_SHA=WEB,HOSTNAME='0.0.0.0',PORT='3000')
    require(all(re.fullmatch('[A-Za-z_][A-Za-z_0-9]*',k) and '\n' not in v and '\r' not in v for k,v in env.items()),'environment_format')
    pinned=checked_image(inspect('accounts:review'))
    stream=''.join(k+'='+v+'\n' for k,v in env.items()).encode()
    ident=docker('create','--name',ZONE,'--env-file','/dev/stdin','--publish','127.0.0.1:'+str(PORT)+':3000','--mount','type=bind,src='+mount['Source']+',dst='+PRIVATE+',readonly','--memory','1536m','--cpus','1','--pids-limit','256','--security-opt','no-new-privileges','--log-opt','max-size=10m','--log-opt','max-file=2',pinned,body=stream).decode().strip()
    require(re.fullmatch('[a-f0-9]{64}',ident),'created_identity')
    return ident
def check_zone(ident):
    c=inspect(ident)
    require(c['Image']==checked_image(inspect('accounts:review')) and c['Name']=='/'+ZONE and c['State']['Running'] and len(c['Mounts'])==1 and c['Mounts'][0]['Destination']==PRIVATE and not c['Mounts'][0]['RW'] and c['NetworkSettings']['Ports']['3000/tcp']==[{'HostIp':'127.0.0.1','HostPort':str(PORT)}],'zone_identity')
    health(PORT,WEB)
def write_atomic(path,data,mode):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        os.fchmod(f.fileno(),mode)
        f.write(data); f.flush();os.fsync(f.fileno())
    os.replace(f.name,path)
def change(before,after):
    require(not CONFIG.is_symlink() and CONFIG.stat().st_uid==0 and CONFIG.read_bytes()==before,'ingress_changed')
    write_atomic(CONFIG,after,stat.S_IMODE(CONFIG.stat().st_mode))
    run('/usr/sbin/nginx','-t')
    run('/usr/bin/systemctl','reload','nginx')

def lock():
    f=os.open(LOCK,os.O_RDONLY|os.O_NOFOLLOW|os.O_CLOEXEC)
    st=os.fstat(f)
    require(stat.S_ISREG(st.st_mode) and st.st_uid==0 and not st.st_mode&2,'runtime_lock')
    fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
    return f
def verify_live(original,ident):
    require(current(backend(original))['Id']==ident,'catalog_changed')
    health(None,BASE,True)
def restore(original,proposed):
    if CONFIG.read_bytes()!=original:change(proposed,original)
    health(None,BASE,True)
    print('catalog_retained',flush=True)
def diagnostics(ident):
    try:
        state=inspect(ident)['State']
        log=subprocess.run(['/usr/bin/docker','logs','--tail','100',ident],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=6).stdout.lower()
        labels=('out of memory','heap limit','cannot find module','eacces','no such file','enoent','invalid','error','failed','timeout','denied','econnreset','storage','chassis','critical','unhandled','s3','fetch failed','abort','stream','sqlite','not found','missing','undefined','unavailable','request failed')
        print('diagnostic',state['Running'],state['OOMKilled'],state['ExitCode'],[x for x in labels if x.encode() in log],flush=True)
    except Exception:print('diagnostic unavailable',flush=True)
def rotate():
    original=CONFIG.read_bytes()
    proposed=routing(original)
    port=backend(original)
    require(backend(proposed)==port,'market_route_changed')
    require(not BACKUP.exists() and not BACKUP.is_symlink(),'prior_attempt')
    retained=current(port)
    verify_live(original,retained['Id'])
    ident=None
    try:
        ident=deploy_zone(retained)
        docker('start',ident)
        for i in range(40):
            try:health(PORT,WEB);break
            except (OSError,http.client.HTTPException):time.sleep(1)
        check_zone(ident)
        time.sleep(2)
        login(PORT)
        check_zone(ident)
        print('private_checks_passed',flush=True)
        lease=lock()
        try:
            verify_live(original,retained['Id'])
            require(CONFIG.read_bytes()==original,'concurrent_ingress')
            BACKUP.mkdir(mode=0o700)
            write_atomic(BACKUP/'original',original,0o600)
            write_atomic(BACKUP/'proposed',proposed,0o600)
            write_atomic(BACKUP/'zone',ident.encode(),0o600)
            # A bounded secondary rollback check survives a lost runner or session.
            pid=os.fork()
            if pid==0:
                try:
                    os.close(lease)
                    os.setsid()
                    null=os.open('/dev/null',os.O_RDWR)
                    for fd in (0,1,2):os.dup2(null,fd)
                    for _ in range(180):
                        if (BACKUP/'accepted').exists():os._exit(0)
                        time.sleep(1)
                    if CONFIG.read_bytes()==proposed and not (BACKUP/'accepted').exists():
                        backup_lock=lock()
                        if not (BACKUP/'accepted').exists():restore(original,proposed)
                        os.close(backup_lock)
                finally:os._exit(0)
            docker('update','--restart','unless-stopped',ident)
            try:
                change(original,proposed)
                time.sleep(2)
                login(None,True)
                verify_live(original,retained['Id'])
                check_zone(ident)
                require(CONFIG.read_bytes()==proposed,'ingress_final')
                write_atomic(BACKUP/'accepted',digest(proposed).encode(),0o600)
            except BaseException:
                restore(original,proposed)
                raise
        finally:os.close(lease)
    except BaseException:
        if ident and CONFIG.read_bytes()==original:
            diagnostics(ident)
            row=inspect(ident)
            if row['Image'] in (IMAGE,MANIFEST) and row['Name']=='/'+ZONE:docker('rm','-f',ident)
        raise
    print('accounts_active_catalog_retained',flush=True)
def rollback():
    lease=lock()
    try:
        original=(BACKUP/'original').read_bytes()
        proposed=(BACKUP/'proposed').read_bytes()
        require(routing(original)==proposed,'rollback_identity')
        restore(original,proposed)
        ident=(BACKUP/'zone').read_text()
        require(re.fullmatch('[0-9a-f]{64}',ident),'rollback_zone')
        row=inspect(ident)
        require(row['Image'] in (IMAGE,MANIFEST) and row['Name']=='/'+ZONE,'zone_changed')
        docker('update','--restart','no',ident)
        docker('stop',ident)
    finally:os.close(lease)

EXPECTED='47ebec85890656ee19793f04ec3316831df3ae480562d42dbd861c1c88282536'
def render(raw):
    app=raw.decode()
    mark='avtocena_account_zone_v1'
    require(mark not in app,'existing_zone')
    # Find the one root handler containing the currently active catalog upstream.
    proxy='proxy_pass http://127.0.0.1:%s;'%backend(raw)
    offset=app.index(proxy)
    start=list(re.finditer(r'(?m)^[ \t]*location\s+/\s*\{',app[:offset]))[-1]
    body_start=start.end()
    depth=1
    for end in range(body_start,len(app)):
        if app[end]=='{':depth+=1
        elif app[end]=='}':depth-=1
        if depth==0:break
    require(depth==0 and end>offset,'location_boundary')
    body=app[body_start:end]
    require(body.count(proxy)==1 and not re.search(r'(?m)^\s*location\s',body),'location_shape')
    def block(location,suffix='',html=False):
        target='proxy_pass http://'+mark+suffix+';'
        if html:target='proxy_set_header RSC "";\n        '+target
        return '    location '+location+' {'+body.replace(proxy,target)+'}\n'
    extra=''.join(block('= /'+route+slash,html=not route.startswith('api/')) for route in ROUTES for slash in ('','/'))
    extra+=block('^~ /_account-ui/_next/static/','/_next/static/')
    upstream='upstream '+mark+' { server 127.0.0.1:'+str(PORT)+'; }\n'
    result=(upstream+app[:start.start()]+extra+app[start.start():]).encode()
    require(backend(result)==backend(raw) and result.count(proxy.encode())==1,'catalog_unchanged')
    return result
def routing(raw):
    require(digest(raw)==EXPECTED,'changed_configuration')
    return render(raw)
def load_archive():
    import shutil
    require(shutil.disk_usage('/var/lib/docker').free>20*1024**3,'disk_capacity')
    require(int(re.search(r'MemAvailable:\s+(\d+)',P('/proc/meminfo').read_text()).group(1))>2300000,'memory_capacity')
    require(not docker('ps','-aq','--filter','name=^/'+ZONE+'$').strip(),'zone_exists')
    with tempfile.TemporaryFile() as f:
        h=hashlib.sha256()
        while chunk:=sys.stdin.buffer.read(1024**2):
            require(f.tell()+len(chunk)<500*1024**2,'archive_size')
            f.write(chunk);h.update(chunk)
        require(h.hexdigest()==ARCHIVE,'archive_digest')
        f.seek(0)
        tag=docker('image','ls','--no-trunc','--quiet','accounts:review').decode().strip()
        require(not tag or tag in (IMAGE,MANIFEST),'tag_conflict')
        require(subprocess.run(['/usr/bin/docker','load'],stdin=f,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=180).returncode==0,'load_image')
def main():
    import signal
    def shutdown(*_):raise Stop('interrupted')
    signal.signal(signal.SIGHUP,shutdown)
    signal.signal(signal.SIGTERM,shutdown)
    if sys.argv[1:] == ['rollback']:
        rollback();return
    require(sys.argv[1:]==['install'],'operation')
    routing(CONFIG.read_bytes())
    current(backend(CONFIG.read_bytes()))
    load_archive()
    rotate()
if __name__=='__main__':
    try:main()
    except Stop as e:
        import traceback
        print('stopped',str(e),[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__) if x.filename==__file__],flush=True);sys.exit(1)
    except BaseException as e:
        import traceback
        print('stopped',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__) if x.filename==__file__],flush=True)
        sys.exit(1)
