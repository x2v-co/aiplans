# 老板：12-14 晚报 cloudflare 目录更新

基于 `8e6b95e`，官方资料复核日期 2026-12-14。只开 PR，不合入、不部署、不连接生产库。

## 手工 seed

`npm run seed:catalog-2026-12-14-evening-cloudflare` 默认使用内存 fixture 输出离线预览，不读取 `.env`，不连接数据库。
本次已运行默认预览，没有执行 `--db` 或 `--apply`。新数据库条目由该手工 seed 单独维护，静态垂类条目设置 `deferredDbSeed: true`，部署 seed 会跳过。

需老板另行授权后，操作员才可提供显式 `DATABASE_URL` 进行数据库演练或 apply。数据库依赖的模型页、供应商页及渠道价格需 seed 生效后才会上线；本 PR 不执行。

代码内 `SEED_MODELS` 与 `EVENING_CATALOG` 列出精确价格、币种、单位和官方来源。中英垂类页使用已有路由，新增模型只增加 slug，不改 URL 结构。
