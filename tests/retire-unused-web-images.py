import runpy,unittest
ok=runpy.run_path('.github/maintenance/retire-unused-web-images.py')['eligible']
class TestRetention(unittest.TestCase):
 def test_scope(self):
  cfg=dict(WorkingDir='/app',Cmd=['node','apps/web/server.js'],Labels={'org.opencontainers.image.revision':'a'*40})
  i=dict(Id='sha256:'+'1'*64,Config=cfg,Created='2026-01-01T00:00:00Z',RepoTags=[],RepoDigests=[])
  now=1767225600+3*86400
  self.assertTrue(ok(i,set(),now))
  self.assertFalse(ok(i,{i['Id']},now))
  self.assertFalse(ok(i,set(),now-86400))
  for override in [dict(RepoTags=['live']),dict(RepoDigests=['digest']),dict(Config={}),dict(Config=dict(cfg,Cmd=['other'])),dict(Id='bad')]:
   self.assertFalse(ok({**i,**override},set(),now))
  retained=runpy.run_path('.github/maintenance/retire-unused-web-images.py')['retained_images']
  for record in [[],['bad'],[i['Id']],['bad',i['Id']]]:
   with self.assertRaises(ValueError): retained(record)
  for record in [[i['Id'],'sha256:'+'2'*64],['sha256:'+'2'*64,i['Id']]]:
   self.assertFalse(ok(i,retained(record),now))
unittest.main()
