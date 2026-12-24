import datetime,sqlite3,tempfile,unittest,bz2
from pathlib import Path
from unittest.mock import patch
import prepare

class TestDump(unittest.TestCase):
    def test_isolation(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            def dump(name,records):
                keys=list(records[0])
                data='INSERT INTO `fixture` ('+','.join('`'+k+'`' for k in keys)+') VALUES '+','.join('('+','.join("'"+row[k]+"'" for k in keys)+')' for row in records)+';\n'
                (root/(name+'.sql.bz2')).write_bytes(bz2.compress(data.encode()))
            dump('auct_auctions_xml',[dict(id='1',name='Fixture')])
            dump('auct_companies_xml',[dict(company_id='1',name='HONDA')])
            day=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()
            for sold in [False,True]:
                sample=dict(auct_ref='1',company_ref='1',model_year_en='2018',bid='123',model_name_en='CR-V',model_type_en='RE4',
                    mileage_en='52',mileage_num='52',displacement_num='2000',awd='4',awd_num='4',truck='',truck_ref='',is_special='0',
                    special_num='0',pics_list='0,1',pictures='?number=1',result_num='1',result_en='sold',result_ref='5',
                    end_price_en='123',start_price_num='80000',date=day,lot_date=day)
                dump('stats_lots_full' if sold else 'auct_lots_xml_jp',[sample,dict(sample,bid='2',model_name_en='BOTTLE CAR'),
                    dict(sample,bid='3',truck='16',truck_ref='16'),dict(sample,bid='4',mileage_en='* 52'),
                    dict(sample,bid='5'),dict(sample,bid='5'),dict(sample,bid='6',pics_list='0',pictures='?number=0')])
            with patch.object(prepare,'check_owner'),patch.object(prepare,'base',root),patch.object(prepare.shutil,'disk_usage',return_value=type('Disk',(),{'free':20*1024**3})):
                prepare.build(root)
            db=sqlite3.connect(root/'passenger-v2.sqlite')
            self.assertEqual(db.execute('SELECT section,lot,mileageKm,priceJpy FROM lots ORDER BY section,lot').fetchall(),
                [('sold','123',52000,123000),('sold','4',None,123000),('trades','123',52000,80000),('trades','4',None,80000)])
            db.close()
            for mode,source,excluded in [('trades',prepare.CURRENT,prepare.ARCHIVE),('sold',prepare.ARCHIVE,prepare.CURRENT)]:
                self.assertIn(source,prepare.downloads(mode))
                self.assertNotIn(excluded,prepare.downloads(mode))
                part=root/mode
                part.mkdir()
                for name in ['auct_auctions_xml.sql.bz2','auct_companies_xml.sql.bz2',Path(source).name]:
                    (part/name).write_bytes((root/name).read_bytes())
                with patch.object(prepare,'check_owner'),patch.object(prepare,'base',root),patch.object(prepare.shutil,'disk_usage',return_value=type('Disk',(),{'free':20*1024**3})):
                    prepare.build(part,mode)
                db=sqlite3.connect(part/'passenger-v2.sqlite')
                self.assertEqual(db.execute('SELECT section,count(*) FROM lots GROUP BY section').fetchall(),[(mode,2)])
                db.close()
                accepted=root/'passenger-v2.sqlite'
                before=accepted.read_bytes()
                db=sqlite3.connect(part/'passenger-v2.sqlite')
                db.execute('UPDATE lots SET priceJpy=777')
                db.commit()
                db.close()
                with self.assertRaises(ValueError):
                    prepare.combine(part,mode,root/'missing.sqlite')
                prepare.combine(part,mode,accepted)
                self.assertEqual(accepted.read_bytes(),before)
                db=sqlite3.connect(part/'passenger-v2.sqlite')
                self.assertEqual(db.execute('SELECT section,count(*),min(priceJpy) FROM lots GROUP BY section ORDER BY section').fetchall(),
                    [('sold',2,777 if mode=='sold' else 123000),('trades',2,777 if mode=='trades' else 80000)])
                db.close()
    def test_invalid_section(self):
        with self.assertRaises(ValueError):
            prepare.downloads('invalid')
