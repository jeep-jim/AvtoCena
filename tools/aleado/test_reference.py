import sqlite3,tempfile,unittest
from pathlib import Path
from openpyxl import Workbook
from reference import stage,proposal
class Reference(unittest.TestCase):
 def test_review(self):
    with tempfile.TemporaryDirectory() as d:
        x=Path(d)/'test.xlsx'
        out=Path(d)/'stage.sqlite'
        row=dict(make='Test',model='A',trim='B',chassisCode='AB1',year=2019,engineCc=1400,fuel='petrol',powertrainKind='combustion',engineCode='E1',powerHp=100)
        wb=Workbook()
        wb.active.append(list(row))
        wb.active.append(list(row.values()))
        wb.save(x)
        def run():return stage(x,out,'Sheet',{k:k for k in row})
        self.assertEqual(run(),1)
        with self.assertRaises(FileExistsError):run()
        db=sqlite3.connect(out)
        try:
            del row['powerHp']
            for market in ['china','japan','europe','uae','korea','georgia','green']:
                self.assertEqual(proposal(db,dict(row,market=market))['values'],{'powerHp':100})
            for patch in [dict(year=2020),dict(powerHp=98),dict(engineCode='E2'),dict(trim=''),dict(fuel='hybrid'),dict(operational={'fuelDefault':True})]:
                self.assertIsNone(proposal(db,row|patch))
            db.execute('INSERT INTO facts SELECT 3,identity,payload,status FROM facts')
            self.assertIsNone(proposal(db,row))
        finally:db.close()
