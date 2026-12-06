# Frozen home UI acceptance fixtures

These eight files are byte-for-byte copies from reviewed controller commit
`444c4c844d84764980c282c5c58e295729997c03` (24 November 2026):
https://github.com/jeep-jim/AvtoCena/commit/444c4c844d84764980c282c5c58e295729997c03

They are inputs only for the historical home UI controller, activation and host
unit tests. The unchanged production controller validates every copy against its
existing `GATE_FILES` digest. No approval, source, baseline or production gate pin
is replaced. Tests of current release programs continue to use current files.

Keep this snapshot immutable. Its purpose is to exercise the original reviewed
contract even when the shared current release programs gain later functionality.
