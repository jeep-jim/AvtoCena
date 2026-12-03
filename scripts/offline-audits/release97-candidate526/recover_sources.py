#!/usr/bin/env python3
"""Restore exact public Git source bytes for the offline release97 auditor.

This program has no network client and never changes Git refs or tracked files.
Existing correct files are verified; mismatching or symlink paths are rejected.
"""
import argparse,hashlib,json,pathlib,subprocess,sys
BASE=pathlib.Path(__file__).resolve().parent
CONTROLLER='08310b61917f755a468a9d41ac69530cfcfca9db'
MANIFEST_SHA='2a1acf990b13d313cb50f5272d144516afb7bb92d58bb5fa6daeab58cc1a50a5'
def need(v,code):
 if not v:raise RuntimeError(code)
def digest(b):return hashlib.sha256(b).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--repo',required=True);p.add_argument('--destination');a=p.parse_args()
 mraw=(BASE/'frozen-source-manifest.json').read_bytes();need(digest(mraw)==MANIFEST_SHA,'manifest_changed')
 m=json.loads(mraw);need(m['sourceSha']==CONTROLLER,'source_identity')
 dest=pathlib.Path(a.destination) if a.destination else BASE/'frozen-source'
 need(not dest.is_symlink(),'destination_symlink');dest.mkdir(parents=True,exist_ok=True)
 for name,expected in m['files'].items():
  rel=pathlib.PurePosixPath(name);need(not rel.is_absolute() and all(x not in ['','.','..'] for x in rel.parts),'unsafe_path')
  f=dest/rel
  for parent in [f,*f.parents]:
   if parent==dest.parent:break
   need(not parent.is_symlink(),'symlink_path')
  if f.exists():need(f.is_file() and digest(f.read_bytes())==expected,'existing_file_changed');continue
  r=subprocess.run(['git','--no-optional-locks','--no-replace-objects','-C',a.repo,'show',CONTROLLER+':'+name],stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=45)
  need(r.returncode==0,'git_object_missing');need(digest(r.stdout)==expected,'git_source_digest')
  f.parent.mkdir(parents=True,exist_ok=True)
  with f.open('xb') as out:out.write(r.stdout)
 print(json.dumps({'passed':True,'sourceSha':CONTROLLER,'files':len(m['files']),'destination':str(dest),'manifestSha256':MANIFEST_SHA}))
if __name__=='__main__':
 try:main()
 except Exception as e:print(json.dumps({'passed':False,'errorCode':str(e) if type(e) is RuntimeError else type(e).__name__}));sys.exit(1)
