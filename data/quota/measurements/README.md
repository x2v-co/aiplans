# Quota Measurement Ledgers (v2)

Store reviewed, per-batch raw quota measurement ledgers as `*.json` files in this directory conforming to `../measurement.schema.json`.

Rules:
- Every batch must record mutually exclusive 4-category tokens (`input`, `cacheRead`, `cacheWrite`, `output`), meter reading quantization (`round | floor | ceil | exact`), censoring status (`confirmed_capped | confirmed_not_capped | unknown_at_cap`), official list-price snapshot at measurement time, and verifiable evidence URLs.
- Legacy `quota_estimates` rows without raw ledgers remain on v1 display semantics and must not be retroactively recalculated into this directory.
- Do not commit secrets, API keys, cookies, or private account identifiers.
