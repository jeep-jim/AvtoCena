import unittest,sys,pathlib,tempfile,os
from unittest.mock import patch
import zone as z
app=b"""server {
    listen 443 ssl;
    location / {
        if ($req = bad) { return 429; }
        limit_req zone=clients;
        proxy_pass http://127.0.0.1:3006;
        proxy_set_header Host $host;
    }
}
"""
class Tests(unittest.TestCase):
 def test_storage_drivers(self):
    img={'Architecture':'amd64','Config':{'Labels':{'org.opencontainers.image.revision':z.WEB,'avtocena.zone':'accounts'}}}
    for ident,desc in [(z.IMAGE,None),(z.MANIFEST,z.MANIFEST),(z.IMAGE,z.MANIFEST)]:
        self.assertEqual(z.checked_image(dict(img,Id=ident,Descriptor={'digest':desc})),ident)
    for ident,desc in [(z.MANIFEST,None),(z.IMAGE,'unknown'),('unknown',z.MANIFEST)]:
        with self.assertRaises(z.Stop): z.checked_image(dict(img,Id=ident,Descriptor={'digest':desc}))
 def test_disconnected_login(self):
    import http.client
    interrupted=http.client.IncompleteRead(b'html')
    with patch.object(z.time,'sleep'),patch.object(z,'get',side_effect=[interrupted,(200,'text/html',b'complete')]):
        self.assertEqual(z.probe_login(1,False)[2],b'complete')
    with patch.object(z.time,'sleep'),patch.object(z,'get',side_effect=interrupted):
        with self.assertRaises(http.client.IncompleteRead):z.probe_login(1,False)
 def test_routes(self):
    raw=z.render(app)
    self.assertEqual(z.backend(raw),3006)
    self.assertIn(app[app.index(b'    location /'):],raw)
    self.assertEqual(raw.count(b'limit_req zone=clients;'),2*len(z.ROUTES)+2)
    self.assertIn(b'location = /login {',raw)
    self.assertIn(b'location = /api/account/beta {',raw)
    self.assertIn(b'location = /api/crm/beta-applications {',raw)
    self.assertIn(b'location ^~ /_account-ui/_next/static/',raw)
    for path in ('cars','api/health','api/auth/login','crm/settings','crm/markets'):
        self.assertNotIn(('location = /'+path+' {').encode(),raw)
    with self.assertRaises(z.Stop):z.render(raw)
    with self.assertRaises(z.Stop):z.routing(app)
    with self.assertRaises(z.Stop):z.render(app+app)
 def test_rollback(self):
    with tempfile.TemporaryDirectory() as d:
        p=pathlib.Path(d)/'ingress'
        p.write_bytes(app)
        with patch.object(z,'CONFIG',p),patch.object(z,'run') as run,patch.object(z,'health'),patch.object(z,'require',wraps=z.require):
            if os.geteuid()!=0:
                import types
                old=pathlib.Path.stat
                def stat(path,*args,**kwargs):
                    st=old(path,*args,**kwargs)
                    return types.SimpleNamespace(st_uid=0,st_mode=st.st_mode) if path==p else st
                self.enterContext(patch.object(pathlib.Path,'stat',stat))
            with self.assertRaises(z.Stop):z.change(b'wrong',z.render(app))
            self.assertEqual(p.read_bytes(),app)
            z.change(app,z.render(app))
            z.restore(app,z.render(app))
            self.assertEqual(p.read_bytes(),app)
            self.assertEqual(run.call_count,4)
if __name__=='__main__':unittest.main()
