set -euo pipefail
cd "$RUNNER_TEMP"
gh api repos/jeep-jim/AvtoCena/actions/artifacts/17423448426/zip > accounts.zip
echo '316bd638bd9a918a0fc42483ae127e8fd0ff08daafe220ab9138707b3795b2b7  accounts.zip' | sha256sum -c -
unzip -p accounts.zip accounts.tar.gz > accounts.tar.gz
echo '6593535c62ab9a954f4f2c8f2187321013d17561b84b0f8d4f9a28ce95eacb9d  accounts.tar.gz' | sha256sum -c -
echo 'sha256:5fafc2743d498655d91b124cfd348ac1528f416609ac04a12b4cf61cbb8ece80' > image.id
