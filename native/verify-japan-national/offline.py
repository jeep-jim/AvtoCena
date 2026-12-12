# Test a prospective successor with a clearly non-production parent receipt.
# The files are ephemeral, not suitable for activation, never uploaded.
from pathlib import Path
import os, shutil
import generate as g
import bindings
assert os.getenv('GITHUB_REF') == 'refs/heads/ci/japan-national-rehearsal-20261212'
assert os.getenv('GITHUB_EVENT_NAME') == 'push'
assert os.getenv('GITHUB_JOB') in ('source','controller')
g.src = Path.cwd()
prior=g.load(g.src/g.planfile)
candidate,rows,wit=g.evidence(g.here/'evidence-v5',prior)
assert candidate['runtimeSha']=='099b0bdd69ed97b6cfd8e98a969c2fcd2b5c6607'
receipt={**g.parentdata()['PARENT_ACCEPTANCE'],'runtimeSha':g.parent,'reportSha256':'1'*64}
b=g.bind(prior,candidate,rows,wit,receipt)
print('OFFLINE SIMULATION ONLY. Parent receipt is simulated. No permission for release.')
dest=Path(os.environ['RUNNER_TEMP'])/'dry-run'
g.generate(b,candidate,dest,bindings.transform)
shutil.copytree(dest,g.src,dirs_exist_ok=True)
