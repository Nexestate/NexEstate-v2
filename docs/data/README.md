# Local reconciliation exports (not in git)

Place read-only production exports here (for example `vat-unknown-leases-20261213.json`).

These files may contain internal identifiers. **Do not commit.** Generate the redacted summary with:

```bash
node scripts/generate-vat-unknown-summary.mjs
```