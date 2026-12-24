"""Stage a mapped Aleado workbook as a private cross-market reference, never as owner edits."""
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import unicodedata

from openpyxl import load_workbook

IDENTITY = ('make','model','trim','chassisCode','year','engineCc','fuel')
FIELDS = IDENTITY + ('drive','engineCode','transmission','powerHp','powerKw','bodyType','powertrainKind','generation')
NUMERIC = {'year','engineCc','powerHp','powerKw'}

def norm(x):
    return ' '.join(unicodedata.normalize('NFKC',str(x)).upper().split()) if x is not None else ''

def key(row):
    return json.dumps([norm(row.get(k)) for k in IDENTITY],ensure_ascii=False)

def stage(book, destination, sheet, mapping):
    """Mapping is explicit: never infer model year from release month or PS from kW."""
    if not set(IDENTITY)<=mapping.keys() or set(mapping)-set(FIELDS) or len(set(mapping.values()))!=len(mapping):
        raise ValueError('invalid mapping')
    book,destination=Path(book),Path(destination)
    with book.open('rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
        f.seek(0)
        wb=load_workbook(f,read_only=True,data_only=False,keep_links=False)
        try:
            rows=wb[sheet].iter_rows()
            header=[c.value for c in next(rows)]
            if any(header.count(name)!=1 for name in mapping.values()): raise ValueError('ambiguous columns')
            columns={k:header.index(v) for k,v in mapping.items()}
            with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
                path=Path(tmp)/'reference.sqlite'
                db=sqlite3.connect(path)
                try:
                    with db:
                        db.execute('CREATE TABLE origin(provider TEXT, digest TEXT, sheet TEXT, mapping TEXT)')
                        db.execute('INSERT INTO origin VALUES(?,?,?,?)',('Aleado',digest,sheet,json.dumps(mapping)))
                        db.execute('CREATE TABLE facts(line INTEGER PRIMARY KEY, identity TEXT, payload TEXT, status TEXT)')
                        count=0
                        for line,cells in enumerate(rows,2):
                            facts={}
                            for field,i in columns.items():
                                c=cells[i]
                                if c.data_type in ('e','f'): raise ValueError(f'unresolved cell on line {line}')
                                if not norm(c.value):continue
                                value=str(c.value).strip()
                                if field in NUMERIC:
                                    if not value.isascii() or not value.isdigit() or int(value)<=0:raise ValueError(f'invalid {field} on line {line}')
                                    value=int(value)
                                facts[field]=value
                            if not facts:continue
                            identity=key(facts) if all(k in facts for k in IDENTITY) else None
                            db.execute('INSERT INTO facts VALUES(?,?,?,?)',(line,identity,json.dumps(facts,ensure_ascii=False),'review'))
                            count+=1
                        if not count:raise ValueError('empty workbook')
                        db.execute('CREATE INDEX lookup ON facts(identity)')
                    if db.execute('PRAGMA quick_check').fetchone()!=('ok',):raise ValueError('index damaged')
                finally:db.close()
                path.chmod(0o600)
                os.link(path,destination)
                return count
        finally:wb.close()

def proposal(db, vehicle):
    """Read-only review suggestion. Never substitute estimated or certified power."""
    if not all(norm(vehicle.get(k)) for k in IDENTITY) or vehicle.get('fuel') not in ('petrol','diesel'):return None
    if vehicle.get('powertrainKind') not in ('combustion',None) or vehicle.get('operational',{}).get('fuelDefault'):return None
    hits=db.execute('SELECT line,payload FROM facts WHERE identity=? LIMIT 2',(key(vehicle),)).fetchall()
    if len(hits)!=1:return None
    line,data=hits[0]
    row=json.loads(data)
    if row.get('powertrainKind')!='combustion' or not row.get('engineCode'):return None
    if any(norm(vehicle.get(k)) and norm(vehicle[k])!=norm(v) for k,v in row.items()):return None
    if row.get('powerKw') and row.get('powerHp') and abs(row['powerKw']-row['powerHp']*0.73549875)>1:return None
    missing={k:v for k,v in row.items() if not norm(vehicle.get(k))}
    if not missing:return None
    return dict(status='review',source='Aleado',digest=db.execute('SELECT digest FROM origin').fetchone()[0],line=line,values=missing)
