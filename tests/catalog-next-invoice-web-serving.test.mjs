import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import test from 'node:test';
import {SAFARI_WEB_RUNTIME,CHINA_PRICE_WEB_RUNTIME,acceptsInvoiceWebReader,acceptsWebReader,CATALOG_SEARCH_RUNTIME,CHINA_INVOICE_WEB_RUNTIME} from '../scripts/catalog-next/catalog-search-readers.mjs';

test('invoice web is an explicit market reader and leaves the original shared check intact', () => {
  const reviewed=['a'.repeat(40),CATALOG_SEARCH_RUNTIME];
  assert.equal(acceptsInvoiceWebReader(reviewed,CHINA_PRICE_WEB_RUNTIME),true);
  assert.equal(acceptsInvoiceWebReader(reviewed,SAFARI_WEB_RUNTIME),true);
  assert.equal(acceptsInvoiceWebReader([CATALOG_SEARCH_RUNTIME],SAFARI_WEB_RUNTIME),false);
  assert.equal(acceptsInvoiceWebReader([CATALOG_SEARCH_RUNTIME],CHINA_PRICE_WEB_RUNTIME),false);
  assert.equal(acceptsWebReader(reviewed,CHINA_INVOICE_WEB_RUNTIME),false);
  assert.equal(acceptsInvoiceWebReader(reviewed,CHINA_INVOICE_WEB_RUNTIME),true);
  assert.equal(acceptsInvoiceWebReader([CATALOG_SEARCH_RUNTIME],CHINA_INVOICE_WEB_RUNTIME),false);
  assert.equal(acceptsInvoiceWebReader(reviewed,'f'.repeat(40)),false);
});

const hostFixture=`
import importlib.util, pathlib, sys, tempfile
market, runtime = sys.argv[1:]
script = 'parser-market-data-host.py' if market in ('georgia','green') else market + '-data-host.py'
spec = importlib.util.spec_from_file_location('market_host','scripts/catalog-next/'+script)
host = importlib.util.module_from_spec(spec)
sys.argv = [script,market]
spec.loader.exec_module(host)
if market in ('georgia','green'):
    history = getattr(host,market.upper()+'_CATALOG_IDENTITY_SERVING_CHAIN') + (host.JAPAN_NATIONAL_INITIAL_RUNTIME,)
    history += (host.JAPAN_NATIONAL_RUNTIME,host.JAPAN_NATIONAL_SUCCESSOR_RUNTIME,host.JAPAN_LIFECYCLE_RUNTIME,host.JAPAN_FIRST_RESULTS_RUNTIME)
else:
    history = getattr(host,market.upper()+'_REVIEWED_JAPAN_FIRST_RESULTS_SERVING_CHAIN')
history += (host.JAPAN_ACCEPTED_RUNTIME,host.JAPAN_RECOVERY_RUNTIME,host.CATALOG_SEARCH_RUNTIME)
history = list(history)
active = dict(release=runtime,port=3000,container='b'*64)
host.running_runtime = lambda: dict(active)
def rejected(params, code):
    try:
        host.Session().observe(params)
    except RuntimeError as error:
        assert str(error).endswith(code), str(error)
    else:
        raise AssertionError('accepted invalid runtime or chain')
with tempfile.TemporaryDirectory() as folder:
    host.ROOT=pathlib.Path(folder)/'not-created'
    assert host.Session().observe(dict(runtimeShas=history))['runtimeSha']==runtime
    rejected(dict(runtimeShas=history[::-1]),'observe_input')
    rejected(dict(runtimeSha=host.CATALOG_SEARCH_RUNTIME),'runtime_changed')
    active['release']='f'*40
    rejected(dict(runtimeShas=history),'runtime_changed')
    assert not host.ROOT.exists()
`;

for (const market of ['georgia','korea','uae','green']) {
  test(`${market} accepts the exact invoice web on its own host while keeping exact pins`, () => {
    for (const revision of [CHINA_INVOICE_WEB_RUNTIME,CHINA_PRICE_WEB_RUNTIME,SAFARI_WEB_RUNTIME]) execFileSync('python3',['-I','-B','-c',hostFixture,market,revision],{stdio:'pipe'});
  });
}
