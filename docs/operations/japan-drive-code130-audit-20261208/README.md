# Japan drive CODE130 audit checkpoint

This checkpoint preserves the reviewed offline auditor prepared before the next code publication. The earlier temporary package was lost when the execution environment restarted. This package has its own review and seal; historical auditor byte identity is not claimed.

- Controller: `a86ca982927f061f2905451b8dde8a791f79555e` (tree `7b5a42e39d8370dffe7f65cf3ad6adada12866de`).
- Japan native candidate: `8f04ee098658b4c0930f3c47e69a23040a8af462` (tree `113d4413d87795460f98605664c27cbcfd0233ef`).
- Required CI372: https://github.com/jeep-jim/AvtoCena/actions/runs/48086957920 — successful, with all four actual artifact archives independently checked.
- New seal SHA256: `2eb0557a228973ef9a06b6dbc450e3450dbb185687f90519b9e4426e55864e3c`.
- Archive SHA256: `9119df73d08e9f624339af69ab7c48eece69f2e1f48ea2a4f3b244cc7f602b48`; 4885242 bytes.
- The archive contains all 123 sealed files and SEAL.json. Its top-level directory is `avtocena-code130-recovered-audit`.

## Verification

Verify the archive SHA256 before extracting it. The package README documents source preflight, initial invocation binding and terminal audit. Its seal must precede the actual release run. Preserve the exact marker-only parent relationship and source bindings.

The included source-preflight receipt, root review and CI artifact audit record `productionAcceptance: false`. They prepare the next publication; the actual release and public 24-to-48 continuation still require their own evidence.

The permanent market rules are in docs/markets/japan.md and docs/markets/georgia.md on the controller commit. The native application and accepted Georgia gallery data were not changed by this checkpoint.
