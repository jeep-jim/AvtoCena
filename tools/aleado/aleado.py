"""Inspect Aleado FTP without downloading images or executing supplier SQL."""
import bz2
import datetime
import re
from urllib.parse import urlencode

HOST = 'auctionsdata.aleado.com'
CURRENT = '/jp/auct_lots_xml_jp.sql.bz2'


def picture(day, auction, bid, number, thumbnail=False):
    """0 = auction sheet, 1..N = photos. Return only a direct supplier URL."""
    date = datetime.date.fromisoformat(day)
    if not all(re.fullmatch(r'[0-9]+', str(v)) for v in (auction, bid, number)):
        raise ValueError('Invalid picture key')
    params = dict(system='auto', date=date.isoformat(), auct=auction,
                  bid=bid, number=number)
    if thumbnail:
        params['h'] = 96
    return 'https://i.aleado.ru/pic/?' + urlencode(params)


def inventory(ftp):
    entries = []
    for folder in ('/', '/jp'):
        for item in ftp.nlst(folder):
            name = item.rstrip('/').split('/')[-1]
            if re.fullmatch(r'[A-Za-z0-9_-][A-Za-z0-9_.-]*', name):
                entries.append(folder.rstrip('/') + '/' + name)
    return sorted(set(entries))


def schema(ftp, path):
    # Inspect only the first CREATE TABLE. Never emit data rows or raw SQL.
    if not re.fullmatch(r'/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\.sql\.bz2', path):
        raise ValueError('Invalid dump path')
    ftp.voidcmd('TYPE I')
    decoder = bz2.BZ2Decompressor()
    prefix = bytearray()
    limit = 2**20
    with ftp.transfercmd('RETR ' + path) as stream:
        for _ in range(64):
            block = stream.recv(32768)
            if not block:
                break
            prefix.extend(decoder.decompress(block, max_length=limit-len(prefix)))
            if decoder.eof or len(prefix) >= limit or b'\n)' in prefix:
                break
    # The partial download ends this connection.
    match = re.search(rb'CREATE TABLE\s+(?:IF NOT EXISTS\s+)?`?(\w+)`?\s*\((.*?)\n\)',
                      prefix, re.I | re.S)
    if not match:
        raise ValueError('Unsupported SQL header')
    return dict(table=match[1].decode('ascii'), columns=[
        col.decode('ascii') for col in re.findall(rb'(?m)^\s*`(\w+)`', match[2])])
