import ftplib
import unittest
from probe import discover


class Directory:
    folders = {'/': ['jp', 'stats', 'photos', '..', 'results.sql.bz2', 'bad\nname', 'README'],
               '/jp': ['auct_lots_xml_jp.sql.bz2'], '/stats': ['sold.sql.bz2']}

    def cwd(self, path):
        if path == '/photos':
            raise AssertionError('photo directory accessed')
        if path not in self.folders:
            raise ftplib.error_perm('550 Not a directory')
        self.folder = path

    def nlst(self):
        return self.folders[self.folder]


class DiscoveryTest(unittest.TestCase):
    def test_separate_sources(self):
        self.assertEqual(discover(Directory()), ['/jp/auct_lots_xml_jp.sql.bz2',
                                                 '/results.sql.bz2', '/stats/sold.sql.bz2'])
