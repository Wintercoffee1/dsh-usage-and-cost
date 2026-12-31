# @local/dsh-usage-cost

DSH bundle that adds a cost/usage bar below the composer. It shows the latest turn's cost and today/week/month totals, with a popover for per-model, per-peak/off-peak cache-hit, cache-miss, cache-write, and output token counts, plus a quick editor for the current model's prices. The editor stores only model routes and numeric rates through the DSH profile config editor; it never reads or stores API keys.

See [docs/DETAIL.md](docs/DETAIL.md) for pricing configuration and counting rules.
