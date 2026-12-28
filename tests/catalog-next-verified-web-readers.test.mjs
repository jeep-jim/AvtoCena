import assert from 'node:assert/strict';
import test from 'node:test';
import {acceptsInvoiceWebReader, acceptsWebReader, CATALOG_SEARCH_RUNTIME} from '../scripts/catalog-next/catalog-search-readers.mjs';

test('verified web release and rollback require the reviewed multi-reader chain', () => {
  const previous = 'f6bfb1bf47223f7399e81c5df4c2ac2f36e1f296';
  const choices = [previous, CATALOG_SEARCH_RUNTIME];
  for (const reader of ['58b9f63171b221e52104981a0bb839db1f784260',
    'cc34bda98c52cc922a8ac9f48625d53c34655fd8', '758a17a9032348772ae8b12b82efb301177f2769',
    '36a04a9611c4389a112ba30e25991dcf8e37acbf', 'a96c7914679b4256b33f5b3474be6b85bf2cbea3',
    '61c95691298392332cf16987bd7a3d09f3595689', 'f9b2af5f42fe98c222592dcd06eec601e203e534', 'eef58928b89550c8a9e935441e91538d3191971f',
    '583fe72e081b42f4358b4c6a2e95bac7f0b5ac11',
    '1cf2a3d8b9c5a7c3c285d18ed8a03a71000274b1',
    'b074442b85a9a7efcd00d7d21daf8617d810e58d',
    '318a46d56d2589db8210427aa581473da73370a5',
    'd082325924a10f159f6aae3a3c0c58ef813e5d6c']) {
    assert.equal(acceptsInvoiceWebReader(choices, reader), true);
    assert.equal(acceptsInvoiceWebReader([CATALOG_SEARCH_RUNTIME], reader), false);
    assert.equal(acceptsInvoiceWebReader([...choices].reverse(), reader), false);
    assert.equal(acceptsWebReader(choices, reader), false);
  }
  assert.equal(acceptsInvoiceWebReader(choices, 'f'.repeat(40)), false);
});
