#!/usr/bin/env python3
"""Offline synthetic source-layout regressions; never downloads data."""
import hashlib,importlib.util,json,pathlib,tempfile,unittest
SPEC=importlib.util.spec_from_file_location('japan_drive_reference',pathlib.Path(__file__).with_name('build-japan-drive-reference-20261208.py'))
reference=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(reference)
extract_sheet=reference.extract_sheet
summarize_records=reference.summarize_records

SOURCE={'url':'https://example.invalid/synthetic-workbook.xlsx','sha256':'0'*64,
        'appearances':[{'editionYear':2026}]}

def cellrow(make=None,model=None,code=None,drive=None):
    return [make,model,code,None,None,None,None,None,drive]

def table(*rows):
    return [['車名','通称名','型式','原動機',None,None,None,None,'駆動形式'],[None]*9,*rows]

def read(rows,merges=(),title='mixed makers'):
    return extract_sheet(SOURCE,title,rows,list(merges))

class ExtractorRegressions(unittest.TestCase):
    def test_merged_vehicle_type_keeps_front_and_all_wheel_rows(self):
        result=read(table(cellrow('スズキ','Lapin','5BA-HE33S','F'),cellrow(None,None,None,'A')),
                    [(3,4,1,1,'A3:A4'),(3,4,2,2,'B3:B4'),(3,4,3,3,'C3:C4')])
        self.assertEqual([r['drives'] for r in result['evidence']],[['fwd'],['awd']])
        self.assertEqual(result['evidence'][1]['typeCell'],
                         {'cell':'C4','origin':'C3','mergedRange':'C3:C4','value':'5BA-HE33S'})
        group=summarize_records(result['evidence'],result['issues'])[0]
        self.assertEqual(group['drives'],['awd','fwd'])
        self.assertEqual(group['status'],'ambiguous')

    def test_two_distinct_merged_drive_blocks_do_not_turn_every_row_into_awd(self):
        result=read(table(cellrow('ホンダ','Step WGN','6BA-RP2','A'),cellrow(None,None,'6BA-RP4',None),
                          cellrow(None,None,'6BA-RP1','F'),cellrow(None,None,'6BA-RP3',None)),
                    [(3,4,9,9,'I3:I4'),(5,6,9,9,'I5:I6')])
        groups=summarize_records(result['evidence'],result['issues'])
        self.assertEqual({g['chassisCode']:g['drives'] for g in groups},
                         {'RP1':['fwd'],'RP2':['awd'],'RP3':['fwd'],'RP4':['awd']})
        self.assertEqual(result['evidence'][1]['driveCell']['origin'],'I3')
        self.assertEqual(result['evidence'][3]['driveCell']['origin'],'I5')

    def test_unmerged_blank_type_does_not_invent_a_code_and_taints_previous_group(self):
        result=read(table(cellrow('スズキ','Example','5BA-X1','F'),cellrow(None,None,None,'A')))
        self.assertEqual(len(result['evidence']),1)
        self.assertEqual(result['issues'][0]['reason'],'missing_or_nonliteral_vehicle_type')
        self.assertEqual(result['issues'][0]['possiblePrevious']['code'],'X1')
        group=summarize_records(result['evidence'],result['issues'])[0]
        self.assertEqual(group['drives'],['fwd'])
        self.assertTrue(group['hasUnclassifiedRows'])
        self.assertEqual(group['status'],'unresolved')

    def test_new_make_resets_model_and_same_code_stays_make_scoped(self):
        result=read(table(cellrow('ホンダ','Only Honda Model','5BA-X1','F'),
                          cellrow('スズキ',None,'5BA-X1','A')))
        self.assertIsNone(result['evidence'][1]['modelRaw'])
        groups=summarize_records(result['evidence'],result['issues'])
        self.assertEqual([(g['make'],g['drives']) for g in groups],[('Honda',['fwd']),('Suzuki',['awd'])])

    def test_repeated_header_and_new_sheet_cannot_inherit_make_or_model(self):
        rows=table(cellrow('ホンダ','Old Model','5BA-X1','F'))
        rows.append(rows[0].copy());rows.append(cellrow(None,None,'5BA-X2','A'))
        result=read(rows)
        self.assertEqual(len(result['evidence']),1)
        self.assertEqual(result['issues'][0]['reason'],'missing_make')
        next_sheet=read(table(cellrow(None,None,'5BA-X3','A')),title='unidentified sheet')
        self.assertEqual(next_sheet['evidence'],[])
        self.assertEqual(next_sheet['issues'][0]['reason'],'missing_make')

    def test_literal_mercedes_split_make_keeps_both_source_cells(self):
        result=read(table(cellrow('メルセデス・','A180','5BA-177084','F'),
                          cellrow('ベンツ','C220d','3CA-206214C','A')),title='Mercedes-Benz')
        self.assertEqual([r['make'] for r in result['evidence']],['Mercedes Benz','Mercedes Benz'])
        context=result['evidence'][0]['makeContext']
        self.assertEqual(context['kind'],'two_source_cells')
        self.assertEqual([p['origin'] for p in context['proofs']],['A3','A4'])
        self.assertEqual([r['drives'] for r in result['evidence']],[['fwd'],['awd']])

    def test_split_make_does_not_override_an_unrelated_next_make(self):
        result=read(table(cellrow('メルセデス・','Old','5BA-X1','F'),
                          cellrow('トヨタ',None,'5BA-X2','A')),title='Mercedes-Benz')
        self.assertFalse(result['evidence'][0]['makeMappingKnown'])
        self.assertEqual(result['evidence'][1]['make'],'Toyota')
        self.assertIsNone(result['evidence'][1]['modelRaw'])

    def test_ambiguous_drive_headers_are_rejected(self):
        rows=table(cellrow('ホンダ','Model','5BA-X1','A'))
        rows[0].append('駆動形式')
        result=read(rows)
        self.assertEqual(result['status'],'unsupported_headers')
        self.assertEqual(result['evidence'],[])

    def test_legacy_blank_bmw_make_header_requires_the_observed_layout(self):
        rows=[[None]*18 for _ in range(10)]
        rows[3][1]='通称名';rows[3][4]='原動機';rows[5][3]='型式';rows[5][14]='駆動形式'
        rows[8][0]='BMW';rows[8][2]='MINI One';rows[8][3]='CBA-ZA16';rows[8][14]='F'
        good=read(rows,title='BMW')
        self.assertTrue(good['legacyMakeTitleMissing'])
        self.assertEqual(good['evidence'][0]['drives'],['fwd'])
        self.assertEqual(read(rows,title='other')['status'],'unsupported_headers')

    def test_2wd_and_4ws_are_not_fra_enums(self):
        result=read(table(cellrow('ホンダ','Model','5BA-X1','2WD'),
                          cellrow(None,None,'5BA-X2','4WS')))
        groups=summarize_records(result['evidence'],result['issues'])
        self.assertEqual([g['drives'] for g in groups],[[],[]])
        self.assertTrue(all(g['status']=='unresolved' for g in groups))

    def test_modified_nonliteral_vehicle_type_is_not_silently_truncated(self):
        result=read(table(cellrow('ホンダ','Modified','5BA-RP7改','A')))
        self.assertEqual(result['evidence'],[])
        self.assertEqual(result['issues'][0]['reason'],'missing_or_nonliteral_vehicle_type')

    def test_conflicting_editions_stay_ambiguous_instead_of_latest_wins(self):
        before=read(table(cellrow('ホンダ','Model','5BA-X1','F')))
        after=read(table(cellrow('ホンダ','Model','5BA-X1','A')))
        group=summarize_records(before['evidence']+after['evidence'],[])[0]
        self.assertEqual(group['drives'],['awd','fwd'])
        self.assertEqual(group['status'],'ambiguous')

class ReferenceUnionRegressions(unittest.TestCase):
    names={'HONDA':'Honda','SUZUKI':'Suzuki','PORSCHE':'Porsche','TOYOTA':'Toyota','CITROEN':'Citroen',
           'BMW':'BMW','MINI':'Mini','CHRYSLER':'Chrysler','JEEP':'Jeep'}

    def compile(self,prior=(),old=(),supplement=(),groups=(),aliases=(),manufacturer=(),qualified=()):
        return reference.compile_reference(prior,old,supplement,groups,aliases,manufacturer,self.names,qualified)

    def group(self,make='Honda',code='RP7',drives=('awd',),incomplete=False,known=True):
        return {'make':make,'chassisCode':code,'drives':list(drives),'hasUnclassifiedRows':incomplete,'makeMappingKnown':known}

    def test_historical_manufacturer_conflict_cannot_be_resolved_by_newer_mlit_awd(self):
        prior=[{'make':'Porsche','chassisCode':'G2ML1','drives':['awd','rwd']}]
        new=[self.group('Porsche','G2ML1')]
        rows,audit=self.compile(prior=prior,groups=new)
        self.assertEqual(rows[0]['drives'],['awd','rwd'])
        self.assertEqual(audit[0]['status'],'ambiguous')

    def test_unclassified_source_row_blocks_a_single_drive_without_erasing_evidence(self):
        rows,audit=self.compile(groups=[self.group(incomplete=True)])
        self.assertEqual(rows[0]['drives'],['awd'])
        self.assertIs(rows[0]['complete'],False)
        self.assertEqual(audit[0]['status'],'unresolved')

    def test_historical_empty_lookup_without_evidence_does_not_veto_verified_new_fact(self):
        empty={'make':'HONDA','chassisCode':'RP7','drives':[]}
        rows,audit=self.compile(prior=[empty],old=[{**empty,'status':'unresolved','evidence':[]}],groups=[self.group()])
        self.assertEqual(rows,[{'make':'Honda','chassisCode':'RP7','drives':['awd']}])
        self.assertEqual(audit[0]['status'],'confirmed')

    def test_reviewed_alias_unions_existing_conflict_and_is_scoped_to_one_exact_code(self):
        alias={'sourceMake':'TMUK','chassisCode':'EX1','canonicalMake':'Toyota','reclassifiesDrive':False}
        rows,audit=self.compile(prior=[{'make':'TOYOTA','chassisCode':'EX1','drives':['awd']}],
            groups=[self.group('TMUK','EX1',('fwd',),known=False)],aliases=[alias])
        self.assertEqual(rows[0]['drives'],['awd','fwd'])
        self.assertEqual(audit[0]['status'],'ambiguous')
        with self.assertRaisesRegex(ValueError,'unreviewed MLIT make alias'):
            self.compile(groups=[self.group('TMUK','EX2',known=False)],aliases=[alias])

    def test_same_code_under_another_make_is_a_separate_identity(self):
        rows,_=self.compile(groups=[self.group('Honda','X1'),self.group('Suzuki','X1',('rwd',))])
        self.assertEqual([(r['make'],r['drives']) for r in rows],[('Honda',['awd']),('Suzuki',['rwd'])])

    def test_case_and_diacritic_aliases_union_without_duplicate_runtime_keys(self):
        rows,audit=self.compile(prior=[{'make':'Citroën','chassisCode':'X1','drives':['fwd']}],
            groups=[self.group('CITROEN','X1',('awd',))])
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]['make'],'Citroen')
        self.assertEqual(audit[0]['status'],'ambiguous')

    def test_unchanged_part_limit_raises_instead_of_truncating_verified_rows(self):
        groups=[self.group('Honda','X'+str(i)) for i in range(4097)]
        with self.assertRaisesRegex(ValueError,'no truncation permitted'):
            self.compile(groups=groups)

    def test_altered_compact_evidence_fails_its_recorded_hash(self):
        with tempfile.TemporaryDirectory() as folder:
            root=pathlib.Path(folder);doc=root/'docs/encyclopedia/test';doc.mkdir(parents=True)
            evidence=doc/'evidence.json';original=b'[]\n';evidence.write_bytes(original)
            manifest={'kind':'japan-drive-reviewed-inputs-v1','files':[{'path':str(evidence.relative_to(root)),
                'bytes':len(original),'sha256':hashlib.sha256(original).hexdigest()}]}
            (doc/'inputs.json').write_text(json.dumps(manifest))
            reference.checked_inputs(root,doc)
            evidence.write_bytes(b'{}\n')
            with self.assertRaisesRegex(ValueError,'input digest mismatch'):
                reference.checked_inputs(root,doc)

    def test_exact_mini_link_preserves_source_group_conflicts_and_incomplete_evidence(self):
        group=self.group('BMW','X1',('awd','fwd'),incomplete=True)
        proof={'fullCode':'5BA-X1','modelContext':{'raw':'MINI Cooper'}}
        group['evidence']=[proof]
        link={'sourceMake':'BMW','canonicalMake':'Mini','chassisCode':'X1','registryEvidence':proof}
        rows,_=self.compile(groups=[group],qualified=[link])
        self.assertEqual([(r['make'],r['drives'],r.get('complete')) for r in rows],
            [('BMW',['awd','fwd'],False),('Mini',['awd','fwd'],False)])

    def test_unconfirmed_cross_make_and_different_code_witness_are_rejected(self):
        group=self.group('BMW','X1')
        proof={'fullCode':'5BA-X1','modelContext':{'raw':'BMW 3 Series'}}
        group['evidence']=[proof]
        link={'sourceMake':'BMW','canonicalMake':'Mini','chassisCode':'X1','registryEvidence':proof}
        with self.assertRaisesRegex(ValueError,'no source-backed canonical model identity'):
            self.compile(groups=[group],qualified=[link])
        with self.assertRaisesRegex(ValueError,'lacks its exact retained source witness'):
            self.compile(groups=[group],qualified=[{**link,'chassisCode':'X2'}])

    def test_historical_jeep_alias_does_not_transform_chrysler_300_lx36(self):
        group=self.group('Chrysler','LX36',('rwd',))
        proof={'fullCode':'ABA-LX36','modelContext':{'raw':'300.0'}}
        group['evidence']=[proof]
        link={'sourceMake':'Chrysler','canonicalMake':'Jeep','chassisCode':'LX36','registryEvidence':proof}
        with self.assertRaisesRegex(ValueError,'no source-backed canonical model identity'):
            self.compile(groups=[group],qualified=[link])

    def test_all_44_reviewed_runtime_links_preserve_drives_and_no_global_alias_is_added(self):
        root=pathlib.Path(__file__).resolve().parents[2]
        rows=[r for p in sorted((root/reference.RUNTIME_REL).glob('part-*.json')) for r in json.loads(p.read_text())]
        by_key={(reference.make_key(r['make']),r['chassisCode']):r for r in rows}
        links=json.loads((root/reference.DOC_REL/'qualified-brand-code-evidence.json').read_text())['links']
        self.assertEqual(len(links),44)
        for link in links:
            with self.subTest(make=link['canonicalMake'],code=link['chassisCode']):
                before=by_key[(reference.make_key(link['sourceMake']),link['chassisCode'])]
                after=by_key[(reference.make_key(link['canonicalMake']),link['chassisCode'])]
                self.assertEqual(before['drives'],after['drives'])
                self.assertEqual(before.get('complete'),after.get('complete'))
        self.assertNotIn(('JEEP','LX36'),by_key)
        self.assertEqual(by_key[('CHRYSLER','LX36')]['drives'],['rwd'])
        self.assertIs(by_key[('MINI','XN20')]['complete'],False)

    def test_reviewed_registry_keeps_real_honda_and_suzuki_variant_boundaries(self):
        root=pathlib.Path(__file__).resolve().parents[2]
        rows=[r for p in sorted((root/reference.RUNTIME_REL).glob('part-*.json')) for r in json.loads(p.read_text())]
        by_key={(reference.make_key(r['make']),r['chassisCode']):r for r in rows}
        self.assertEqual(len(rows),len(by_key))
        expected={'RP1':'fwd','RP2':'awd','RP3':'fwd','RP4':'awd','RP5':'fwd','RP6':'fwd','RP7':'awd','RP8':'fwd'}
        for code,drive in expected.items():
            with self.subTest(code=code):
                self.assertEqual(by_key[('HONDA',code)]['drives'],[drive])
                self.assertIsNot(by_key[('HONDA',code)].get('complete'),False)
        self.assertEqual(by_key[('SUZUKI','DA17V')]['drives'],['awd','rwd'])
        for code in ['G2ML1','G2NL1']:
            self.assertEqual(by_key[('PORSCHE',code)]['drives'],['awd','rwd'])
        self.assertEqual(by_key[('SUZUKI','HE33S')]['drives'],['awd','fwd','rwd'])
        self.assertTrue(any(r.get('complete') is False and len(r['drives'])==1 for r in rows))

if __name__=='__main__':unittest.main(verbosity=2)
