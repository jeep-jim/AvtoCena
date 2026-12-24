import io
import unittest
from aleado import CURRENT, inventory, schema, picture, bz2


class Stream(io.BytesIO):
    recv = io.BytesIO.read


class Mock:
    def nlst(self, folder):
        return ['auct_models_xml.sql.bz2'] if folder == '/' else [CURRENT]

    def voidcmd(self, command):
        pass

    def transfercmd(self, command):
        return Stream(bz2.compress(b'CREATE TABLE `lots` (\n `bid` int,\n `date` date\n) ENGINE=InnoDB;\nINSERT INTO ...'))


class AleadoTest(unittest.TestCase):
    def test_inventory(self):
        self.assertEqual(inventory(Mock()), ['/auct_models_xml.sql.bz2', CURRENT])

    def test_schema(self):
        self.assertEqual(schema(Mock(), CURRENT), dict(table='lots', columns=['bid', 'date']))

    def test_photo(self):
        self.assertEqual(picture('2026-06-05', 73, 3041, 1, True),
                         'https://i.aleado.ru/pic/?system=auto&date=2026-06-05&auct=73&bid=3041&number=1&h=96')

    def test_sheet(self):
        self.assertTrue(picture('2026-06-05', 73, 3041, 0).endswith('&number=0'))

    def test_invalid_path(self):
        with self.assertRaises(ValueError):
            schema(Mock(), '/../lots.sql.bz2')
