import os,subprocess,sys,json,hashlib,base64,pathlib,tempfile,ftplib,ssl,stat
from pathlib import Path
import fcntl
base=Path('/var/lib/avtocena-aleado')
target=base/'aleado.cred'
def check_owner():
    subprocess.run(['node','/opt/avtocena/aleado/owner.cjs'],check=True,timeout=15,stdout=subprocess.DEVNULL)
def command(argv,data=None):
    return subprocess.run(argv,input=data,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True).stdout
"""Inspect Aleado FTP without downloading images or executing supplier SQL."""
import bz2
import datetime
import re
from urllib.parse import urlencode

HOST = 'auctionsdata.aleado.com'
CURRENT = '/jp/auct_lots_xml_jp.sql.bz2'


"""Read-only discovery. Never print credentials, raw server replies or records."""
import ftplib
import json
import os
import re
import ssl
import sys
from contextlib import contextmanager

import stat
from pathlib import Path


@contextmanager
def connect(credentials):
    # Negotiate TLS first. Only use the supplier's documented FTP protocol
    # when AUTH TLS is explicitly unsupported, never on certificate errors.
    ftp = ftplib.FTP_TLS(context=ssl.create_default_context())
    try:
        ftp.connect(HOST, timeout=25)
        try:
            ftp.auth()
        except ftplib.error_perm as error:
            if str(error)[:3] not in ('500', '502', '504'):
                raise
            ftp.close()
            ftp = ftplib.FTP()
            ftp.connect(HOST, timeout=25)
        ftp.login(*credentials)
        if isinstance(ftp, ftplib.FTP_TLS):
            ftp.prot_p()
        yield ftp
    finally:
        ftp.close()


import bz2, re, collections, resource, datetime, shutil, time
from collections import Counter

paths=['/auct_results_xml.sql.bz2','/auct_auctions_xml.sql.bz2','/auct_companies_xml.sql.bz2','/auct_models_xml.sql.bz2','/auct_colors_xml.sql.bz2',CURRENT,'/stats_lots_full.sql.bz2']
def fetch(ftp,path,out):
    check_owner()
    ftp.voidcmd('TYPE I')
    size=ftp.size(path)
    if not size or size>512*1024**2:raise ValueError('size')
    def append(block):
        if out.tell()+len(block)>size:raise ValueError('size')
        out.write(block)
    ftp.retrbinary('RETR '+path,append,blocksize=128*1024)
    if out.tell()!=size or ftp.size(path)!=size:raise ValueError('truncated')
    out.flush()
    os.fsync(out.fileno())
    return size

ARCHIVE='/stats_lots_full.sql.bz2'
def feeds(mode):
    if mode not in ('all','sold','trades'):
        raise ValueError('unknown Aleado section')
    return [(stats,path) for stats,path in ((False,CURRENT),(True,ARCHIVE))
            if mode=='all' or mode==('sold' if stats else 'trades')]

def downloads(mode):
    return [p for p in paths if p not in (ARCHIVE,CURRENT)]+[p for _,p in feeds(mode)]

def collect(mode='all'):
    if shutil.disk_usage(base).free<16*1024**3:raise RuntimeError('space')
    data=json.loads(command(['systemd-creds','decrypt','--name=aleado.json',str(target),'-']))
    pair=data['login'],data['password']
    tmp=Path(tempfile.mkdtemp(dir=base,prefix='incoming-'))
    try:
        with connect(pair) as ftp:
            for path in downloads(mode):
                check_owner()
                with (tmp/Path(path).name).open('xb') as out:
                    print('aleado_fetched',path,fetch(ftp,path,out),flush=True)
        return tmp
    except Exception:
        shutil.rmtree(tmp)
        raise

field=re.compile(rb"""(?:'((?:[^'\\]++|\\.|'')*)'|([^,()']++))([,)])""")
def rows(path):
    cols=[]
    with bz2.open(path,'rb') as f:
        for line in f:
            if not line.startswith(b'INSERT '):
                m=re.match(rb'^\s*`(\w+)`',line)
                if m:cols.append(m[1].decode())
                continue
            at=line.find(b' VALUES')
            if at<0:raise ValueError('insert')
            names=re.findall(rb'`(\w+)`',line[:at])
            keys=[x.decode() for x in names[1:]] or cols
            pos=line.find(b'(',at)
            while pos>=0:
                values=[]
                pos+=1
                while True:
                    m=field.match(line,pos)
                    if not m:raise ValueError('token')
                    values.append(m[1] if m[1]!=None else (b'' if m[2]==b'NULL' else m[2]))
                    pos=m.end()
                    if m[3]==b')':break
                if len(values)!=len(keys):raise ValueError('columns')
                yield dict(zip(keys,values))
                pos=line.find(b'(',pos)
bad=re.compile(r'\b(TRUCKS?|BOTTLE|CANTER|ELF|DUTRO|TITAN|DYNA|TOYOACE|TOYO ACE|CONDOR|FORWARD|RANGER|GIGA|PROFIA|FIGHTER|SUPER GREAT|QUON|ATLAS|DUMP|CRANE|TANKER|FLAT ?BED|WING BODY|MIXER|REFRIGERATOR|CAR CARRIER|CARGO BOX|LIFT GATE|TRAILER|FORKLIFT|CAB OVER|W CAB|DOUBLE CAB|GARBAGE|UNIC|CEMENT|LOADER|TOWING|HAULER|BONGO BRAWNY TR|CARRY T|HIJET T)\b|トラック|ダンプ|クレーン',re.I)
import sqlite3
def val(r,k):
    return r.get(k,b'').decode('utf8','replace').replace("\\'","'").strip()[:256]
def number(v):
    return int(v) if v and len(v)<=12 and v.isdigit() else None
def build(snapshot,mode="all"):
    auctions={r['id']:val(r,'name') for r in rows(snapshot/'auct_auctions_xml.sql.bz2')}
    makes={r['company_id']:val(r,'name') for r in rows(snapshot/'auct_companies_xml.sql.bz2')}
    if not auctions or not makes:raise ValueError('dictionaries')
    if shutil.disk_usage(base).free<6*1024**3:raise ValueError('space')
    target=snapshot/'passenger-v2.sqlite'
    work=snapshot/('build-'+str(time.time_ns())+'.tmp')
    db=sqlite3.connect(work)
    db.executescript("""PRAGMA temp_store=FILE; PRAGMA cache_size=-32000;
    CREATE TABLE lots(section TEXT,day TEXT,auctionId TEXT,lot TEXT,auction TEXT,make TEXT,model TEXT,
    year INTEGER,trim TEXT,chassisCode TEXT,sourceDrive TEXT,grade TEXT,mileageRaw INTEGER,
    engineCc INTEGER,color TEXT,gearRaw TEXT,pictures TEXT,priceJpy INTEGER,timeRaw TEXT,sourceId TEXT,mileageKm INTEGER,
    PRIMARY KEY(section,day,auctionId,lot)) WITHOUT ROWID;
    CREATE TABLE conflicts(section TEXT,day TEXT,auctionId TEXT,lot TEXT,PRIMARY KEY(section,day,auctionId,lot)) WITHOUT ROWID;""")
    insert='INSERT OR IGNORE INTO lots VALUES('+','.join(['?']*21)+')'
    now=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date()
    for stats,p in feeds(mode):
        section='sold' if stats else 'trades'
        count=Counter()
        patterns=Counter()
        for i,r in enumerate(rows(snapshot/Path(p).name)):
            if i%100000==0:check_owner()
            if r['truck' if stats else 'truck_ref'] not in (b'',b'0') or r['special_num' if stats else 'is_special']!=b'0':
                continue
            result=r['result_num' if stats else 'result_ref']
            if stats:
                if (result,r['result_en']) not in [(b'1',b'sold'),(b'3',b'negotiate sold')]:continue
                price=number(r['end_price_en'])
                if not price:continue
                price*=1000
            else:
                if result!=b'5':continue
                price=number(r['start_price_num'])
            year=number(r['model_year_en'])
            if not year or not 2008<=year<=now.year+1:continue
            day=val(r,'lot_date' if stats else 'date')[:10]
            try:date=datetime.date.fromisoformat(day)
            except ValueError:
                count['invalid_day']+=1
                continue
            if (not stats and date<now) or (stats and date>now):continue
            auct=val(r,'auct_ref')
            lot=val(r,'bid')
            make=val(r,'company' if stats else 'company_en') or makes.get(r['company_ref'],'')
            model=val(r,'model_name_en')
            if not make or not model or not auct.isdigit() or not lot.isdigit():
                count['identity_gap']+=1
                continue
            if stats:
                pics=[int(x) for x in r['pics_list'].split(b',') if x.isdigit() and len(x)<=3]
            else:
                pics=[int(x) for x in re.findall(rb'[?&]number=(\d{1,3})(?!\d)',r['pictures'])]
                if len(patterns)<200:
                    shape=re.sub(r'\d+','N',val(r,'mileage'))[:16]
                    if re.fullmatch(r'[N. ,万千キロkmKM走行不明-]+',shape):patterns[shape]+=1
            trim=val(r,'grade_en' if stats else 'model_grade_en')
            auction=val(r,'auction_name') or auctions.get(r['auct_ref'],'')
            # USS omits photos even on confirmed priced results. Never infer a sale from availability.
            uss_sale=stats and result==b'1' and r['result_en']==b'sold' and auction.upper().startswith('USS ')
            if (not any(pics) and not uss_sale) or bad.search(' '.join([make,model,trim]).replace('_',' ')) or make.upper() in ('HINO','UD TRUCKS','MITSUBISHI FUSO','FUSO'):
                continue
            km=number(r['mileage_num'])
            distance=km*1000 if km and km<1000 and number(r['mileage_en'])==km else None
            code=val(r,'model_type_en').upper()
            awd=r['awd' if stats else 'awd_num']==b'4'
            key=(section,day,auct,lot)
            values=key+(auction,make,model,year,
              val(r,'grade_en' if stats else 'model_grade_en'),code,'4WD' if awd else None,val(r,'scores_en'),
              number(r['mileage_num']),number(r['displacement_num']),val(r,'color_en'),val(r,'transmission_en'),
              ','.join(map(str,dict.fromkeys(pics))),price,val(r,'datetime'),val(r,'lot_id' if stats else 'id'),distance)
            if not db.execute(insert,values).rowcount:
                db.execute('INSERT OR IGNORE INTO conflicts VALUES(?,?,?,?)',key)
                count['duplicate']+=1
        db.execute('DELETE FROM lots WHERE (section,day,auctionId,lot) IN (SELECT * FROM conflicts)')
        db.commit()
        print('USS accepted',section,db.execute("select count(*) from lots where section=? and upper(auction) like 'USS %'",(section,)).fetchone()[0],flush=True)
        print('aleado_processed',section,dict(count),patterns.most_common(5),flush=True)
    db.executescript("""CREATE INDEX by_drive ON lots(section,sourceDrive,day);
      CREATE INDEX by_code ON lots(section,chassisCode,sourceDrive,day);
      CREATE INDEX by_make ON lots(section,make,model,year);
      ANALYZE;""")
    totals=db.execute("""SELECT section,count(*),sum(chassisCode<>''),sum(sourceDrive='4WD'),sum(priceJpy>0),
    sum(pictures NOT IN ('','0')),min(day),max(day),sum(auction<>'') FROM lots GROUP BY section""").fetchall()
    print('aleado_staged',json.dumps(totals),flush=True)
    expected={'sold','trades'} if mode=='all' else {mode}
    if {x[0] for x in totals}!=expected or not all(x[2] and x[5] for x in totals) or db.execute('pragma quick_check').fetchone()!=('ok',):raise ValueError('quality')
    for section in sorted(expected):
        start=time.monotonic()
        n=db.execute("SELECT COUNT(*) FROM lots WHERE section=? AND chassisCode IN ('RP6','RP7','RP8') AND sourceDrive='4WD'",(section,)).fetchone()[0]
        print('aleado_index_test',section,n,round(1000*(time.monotonic()-start),2),flush=True)
    db.close()
    os.replace(work,target)
    print('aleado_private_bytes',target.stat().st_size,flush=True)


def combine(snapshot,mode,accepted):
    # Only the deployment controller may select the accepted source.
    if mode not in ('sold','trades'):raise ValueError('invalid section')
    keep='sold' if mode=='trades' else 'trades'
    target=snapshot/'passenger-v2.sqlite'
    if not accepted.is_file() or accepted.samefile(target):raise ValueError('missing accepted source')
    db=sqlite3.connect(target.as_uri()+'?mode=rw',uri=True)
    try:
        db.execute('ATTACH DATABASE ? AS retained',(accepted.as_uri()+'?mode=ro',))
        with db:
            if db.execute('SELECT DISTINCT section FROM main.lots').fetchall()!=[(mode,)]:
                raise ValueError('wrong incoming section')
            total=db.execute('SELECT count(*) FROM retained.lots WHERE section=?',(keep,)).fetchone()[0]
            if not total:raise ValueError('empty retained section')
            n=db.execute('INSERT INTO main.lots SELECT * FROM retained.lots WHERE section=?',(keep,)).rowcount
            if n!=total or db.execute('PRAGMA main.quick_check').fetchone()!=('ok',):
                raise ValueError('retained section damaged')
            db.execute('ANALYZE main.lots')
    finally:
        db.close()

def main():
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--section',choices=['sold','trades','all'],default='all')
    mode=parser.parse_args().section
    os.umask(0o077)
    if base.is_symlink() or base.stat().st_uid or base.stat().st_mode & 0o077:sys.exit('unsafe directory')
    with (base/'import.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        resource.setrlimit(resource.RLIMIT_AS,(800*1024**2,800*1024**2))
        os.nice(12)
        check_owner()
        snapshot=collect(mode)
        try:
            build(snapshot,mode)
            check_owner()
            # Keep partial imports outside the complete-generation namespace.
            prefix='prepared-' if mode=='all' else 'partial-'+mode+'-'
            if mode!='all':
                combine(snapshot,mode,base/'accepted'/'passenger-v2.sqlite')
                check_owner()
            snapshot.rename(base/(prefix+str(time.time_ns())))
        except Exception:
            shutil.rmtree(snapshot)
            raise
if __name__=='__main__':main()
