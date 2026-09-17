<div align="center">

# CSG-PM

CSG-IOT 项目管理平台。飞书登录，自托管 Postgres，附件走 Cloudflare R2。

[仓库](https://iteam-gitlab.seeed.cn/csg-public/csg-pm) · Next.js 16 · Postgres 16 · Helm + Istio

</div>

![List view](screenshots/list.png)

---

## 仓库

```bash
git clone git@iteam-gitlab.seeed.cn:csg-public/csg-pm.git
cd csg-pm
```

- GitLab：`https://iteam-gitlab.seeed.cn/csg-public/csg-pm`
- 镜像：`iteam-harbor.seeed.cn/csg-pm/csg-pm:latest`

默认 `origin` 指向上述 GitLab。

---

## 本地开发

**环境：** Node 20+、pnpm、Docker（本地 Postgres）。

```bash
pnpm install
docker compose up -d          # Postgres → localhost:5544
cp .env.example .env          # 填飞书应用、R2、DATABASE_URL
pnpm prisma migrate dev
pnpm dev                      # http://127.0.0.1:8090
```

登录只用飞书。`FEISHU_REDIRECT_URI` 必须和飞书应用「重定向 URL」完全一致（`localhost` ≠ `127.0.0.1`）。

主要环境变量见 `.env.example`：

| 变量 | 用途 |
|---|---|
| `DATABASE_URL` | Postgres 连接串 |
| `FEISHU_APP_ID` / `FEISHU_APP_SECRET` | 飞书网页应用 |
| `FEISHU_REDIRECT_URI` | OAuth 回调 |
| `FEISHU_OWNER_OPEN_IDS` | 加入工作区时设为 OWNER 的 open_id |
| `R2_*` | 附件 / 头像存储 |

---

## 构建镜像

集群是 `linux/amd64`。在 ARM Mac 上交叉编译会走模拟，会很慢，优先在 x86 构建机或 CI 上构建。

```bash
docker build --platform linux/amd64 \
  -t iteam-harbor.seeed.cn/csg-pm/csg-pm:latest .
docker push iteam-harbor.seeed.cn/csg-pm/csg-pm:latest
```

Harbor 拉不到 Docker Hub 时，Dockerfile 使用 `iteam-harbor.seeed.cn/csg-public/node:20-alpine`。

---

## Kubernetes（Helm + Istio）

Chart 在 `charts/csg-pm/`。命名空间 `csg-pm`，镜像策略 `Always`。

```bash
kubectl create namespace csg-pm
kubectl label namespace csg-pm istio-injection=enabled --overwrite
# 复制 Harbor 拉取密钥到该 ns，名称需为 harbor-registry

# 密钥不要提交仓库：复制 values.yaml 结构，写入 charts/csg-pm/values-secret.yaml
helm upgrade --install csg-pm ./charts/csg-pm -n csg-pm \
  -f ./charts/csg-pm/values.yaml \
  -f ./charts/csg-pm/values-secret.yaml
```

默认网关域名：`iteam-test-csg-pm.seeed.cc`（Istio ingress `192.168.201.128`）。改域名时同步 `istio.gateway.hosts` 和飞书回调：

`http://<host>/api/auth/feishu/callback`

健康检查：`GET /api/health`（库通返回 200）。

---

## 功能

工作区 → Space → Folder → List → Task。列表 / 看板 / 日历 / 甘特 / 表格；模块与工时；飞书 SSO；R2 附件。

工作区名称：**CSG-IOT**。

---

## 脚本

| 命令 | 说明 |
|---|---|
| `pnpm dev` | 开发服务（默认 8090） |
| `pnpm build` / `pnpm start` | 生产构建 / 启动 |
| `pnpm prisma migrate deploy` | 应用迁移（镜像启动时也会跑） |
| `pnpm db:seed` | 写入演示数据（会创建 CSG-IOT 工作区） |
| `pnpm test` | 单元测试 |

---

## License

MIT。
