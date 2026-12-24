"""Read-only discovery. Never print credentials, raw server replies or records."""
import ftplib
import json
import os
import re
import ssl
import sys
from contextlib import contextmanager
from aleado import HOST, schema


@contextmanager
def connect():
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
        ftp.login(os.environ['ALEADO_USER'], os.environ['ALEADO_PASSWORD'])
        if isinstance(ftp, ftplib.FTP_TLS):
            ftp.prot_p()
        yield ftp
    finally:
        ftp.close()


def discover(ftp):
    pending = ['/']
    seen = set()
    dumps = set()
    while pending:
        folder = pending.pop(0)
        if folder in seen:
            continue
        if len(seen) >= 32:
            raise ValueError('directory limit')
        seen.add(folder)
        ftp.cwd(folder)
        for item in ftp.nlst():
            name = item.rstrip('/').split('/')[-1]
            if not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,119}', name):
                continue
            path = folder.rstrip('/') + '/' + name
            if name.endswith(('.bz2', '.gz', '.zip', '.sql', '.csv')):
                dumps.add(path)
            elif '.' not in name and folder.count('/') < 3 and not re.search(
                    r'photo|image|picture|^pic|^img', name, re.I):
                try:
                    ftp.cwd(path)
                except ftplib.error_perm as error:
                    if not str(error).startswith('550'):
                        raise
                else:
                    pending.append(path)
                    ftp.cwd(folder)
    return sorted(dumps)


def main():
    if not all(os.getenv(key) for key in ('ALEADO_USER', 'ALEADO_PASSWORD')):
        sys.exit('Aleado credentials missing')
    with connect() as ftp:
        print('Transport:', 'FTPS' if isinstance(ftp, ftplib.FTP_TLS) else 'FTP')
        files = discover(ftp)
    print(json.dumps({'files': files}))
    if not files:
        sys.exit('No dumps discovered')
    for path in [p for p in files if p.endswith('.sql.bz2') and
                 re.search('lots|stat|result|sold|history', p, re.I) and
                 p != '/auct_lots_full.sql.bz2'][:12]:
        with connect() as ftp:
            print(json.dumps({'path': path, **schema(ftp, path)}))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        sys.exit('Aleado inspection failed: ' + type(error).__name__)
