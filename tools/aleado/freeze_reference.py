"""Copy only independently complete model groups into a private immutable generation."""
import hashlib
import os
import sqlite3
import tempfile
from pathlib import Path

def freeze(folder: Path):
    if folder.is_symlink() or folder.stat().st_mode & 0o077:
        raise ValueError('private directory required')
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        path=Path(tmp)/'reference.sqlite'
        db=sqlite3.connect(path,uri=True,timeout=30)
        try:
            for name,filename in [('incoming','by-model-v1.sqlite'),('catalog','model-map-v1.sqlite')]:
                p=folder/filename
                if p.is_symlink() or not p.is_file():raise ValueError('invalid reference file')
                db.execute('attach database ? as '+name,(p.as_uri()+'?mode=ro',))
            db.execute('BEGIN')
            src,n=db.execute('select source,expected from incoming.meta').fetchone()
            if src!='https://cabinet.aleado.com/autocatalog/' or n!=db.execute('select sum(expected) from catalog.models').fetchone()[0]:
                raise ValueError('reference revision changed')
            db.execute('create table main.verified as select c.brand,c.model,c.n from incoming.covered c join catalog.models m on c.brand=m.brand and c.model=m.id where c.n=m.expected and c.n>0')
            db.execute('create unique index main.variant_group on verified(brand,model)')
            db.execute('create table main.facts as select f.* from incoming.facts f join main.verified v using(brand,model)')
            db.execute('create unique index main.supplier_identity on facts(id)')
            db.execute('create index main.by_model on facts(brand,model)')
            if db.execute('select 1 from main.verified v left join main.facts f using(brand,model) group by v.brand,v.model having count(f.id)<>v.n limit 1').fetchone():
                raise ValueError('incomplete model')
            total,with_hp=db.execute('select count(*),sum(cast(output as integer)>0) from main.facts').fetchone()
            if not 0<total<=n:raise ValueError('invalid coverage')
            db.execute('create table main.meta(source TEXT,expected INTEGER,supplier_total INTEGER,status TEXT)')
            db.execute("insert into main.meta values(?,?,?,'verified_groups')",(src,total,n))
            db.commit()
            if db.execute('pragma main.quick_check').fetchone()!=('ok',):raise ValueError('damaged database')
            groups=db.execute('select count(*) from main.verified').fetchone()[0]
        finally:db.close()
        path.chmod(0o400)
        with path.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
        dest=folder/('reference-'+digest+'.sqlite')
        if not dest.exists():os.link(path,dest)
        if dest.is_symlink() or hashlib.sha256(dest.read_bytes()).hexdigest()!=digest:raise ValueError('invalid destination')
        print('aleado_reference_saved',groups,total,with_hp,n,digest,flush=True)
        return dest
