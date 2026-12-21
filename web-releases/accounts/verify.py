import json,subprocess,re,hashlib,sys,pathlib
def check(ok):
    if not ok: raise ValueError("unreviewed account change")
def git(*args):
    return subprocess.check_output(["git","-C","runtime",*args])
def validate(m):
    check(set(m)=={"base","revision","paths","diff"})
    for key in ("base","revision","diff"):
        check(re.fullmatch("[0-9a-f]{"+str(64 if key=="diff" else 40)+"}",m[key]))
    allowed=set(["apps/web/app/(crm)/api/crm/beta-applications/route.ts","apps/web/app/(crm)/api/crm/dealer-program/route.ts","apps/web/app/(crm)/crm/dealers/page.tsx","apps/web/app/(public)/api/dealers/apply/route.ts","apps/web/app/api/account/beta/route.ts","apps/web/components/account/AccountEntrance.tsx","apps/web/components/account/AccountScenes.tsx","apps/web/components/account/BetaApplication.tsx","apps/web/components/account/account-entrance.css","apps/web/components/account/scene-content.ts","apps/web/components/dealers/DealerPlatformManager.tsx","apps/web/components/partner/TrafficSourceSelect.tsx","apps/web/components/partners/PartnerPages.tsx","apps/web/components/site/AccountAppearanceEditor.tsx","apps/web/components/site/BetaApplications.tsx","apps/web/lib/account-appearance.ts","apps/web/lib/partners/content.ts","apps/web/lib/site-controls.ts","tests/account-appearance.test.ts","tests/browser/account-entrance.mjs","tests/dealer-only-applications.test.mjs","tests/dealer-program.test.ts"])
    check(m["paths"] and m["paths"]==sorted(set(m["paths"])) and set(m["paths"])<=allowed)
    check(git("rev-list","--parents","-n1","HEAD").decode().split()==[m["revision"],m["base"]])
    check(git("diff","--name-only","--no-renames","HEAD^","HEAD").decode().splitlines()==m["paths"])
    for row in git("diff","--raw","--no-renames","HEAD^","HEAD").splitlines():
        check(row.split()[:2] in ([b":100644",b"100644"],[b":100644",b"000000"],[b":000000",b"100644"]))
    diff=git("diff","--binary","--full-index","--no-ext-diff","--no-renames","HEAD^","HEAD")
    check(hashlib.sha256(diff).hexdigest()==m["diff"])
if __name__=="__main__":
    candidate=json.loads(pathlib.Path(__file__).with_name("candidate.json").read_text())
    validate(candidate)
    for bad in (dict(candidate,paths=["apps/web/app/(public)/cars/page.tsx"]),dict(candidate,diff="0"*64),dict(candidate,base=candidate["revision"])):
        try: validate(bad)
        except ValueError: continue
        raise RuntimeError("invalid candidate accepted")
