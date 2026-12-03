# 部署说明

InchKit 使用**独立 Docker Compose + 宿主机 Nginx**，与 echo 的部署方式一致：

```text
公网 80/443
  └─ 宿主机 Nginx
       ├─ echo.hootooa.com      -> 127.0.0.1:8080
       └─ inchkit.hootooa.com   -> 127.0.0.1:3010
```

InchKit 容器只绑定 `127.0.0.1:3010`，公网入口和 TLS 都由宿主机 Nginx 负责。

## 1. 资源判断

当前服务器：

- 内存 1.67 GiB，可用约 1.1 GiB
- Swap 4 GiB，空闲约 3.9 GiB
- 磁盘 40 GiB，可用约 28 GiB
- CPU 基本空闲

InchKit 运行时预计占用 150–250 MiB，限制 512 MiB 足够。真正的风险是 `next build` 的构建峰值，可能达到 700 MiB–1.5 GiB。

构建策略：

1. **推荐：本地/CI 构建镜像，服务器只加载镜像运行**，不占服务器构建内存。
2. 备选：在服务器构建，依赖 4 GiB swap；构建时不要同时跑其他重任务。

## 2. 目录与端口

```text
/root/inch-kit/          # InchKit 代码
/root/inchkit-data/      # SQLite 持久化目录
容器内部端口              # 3000
宿主机端口                # 127.0.0.1:3010 -> 3000
Nginx 站点配置            # /etc/nginx/conf.d/inchkit.conf
```

## 3. 前置条件

- `inchkit.hootooa.com` 的 DNS A 记录已指向服务器公网 IP
- 宿主机已安装 Nginx，且 80/443 由 Nginx 监听
- 已安装 certbot 与 nginx 插件；`deploy/setup-nginx.sh` 会尝试自动安装
- Caddy 不再运行，避免与 Nginx 抢 80/443

检查：

```bash
ss -ltnp | grep -E ':80|:443'
nginx -v
certbot --version
```

确认 DNS：

```bash
dig +short inchkit.hootooa.com
```

## 4. 首次部署

```bash
cd /root
git clone https://github.com/shawn-ann/inch_kit.git inch-kit
cd inch-kit
git checkout master

cp deploy/.env.example .env
# 确认 INCHKIT_DATA_DIR=/root/inchkit-data
mkdir -p /root/inchkit-data

./deploy/update.sh
```

`deploy/update.sh` 会：

1. 拉取 `origin/master` 并重置到最新提交
2. 构建 `inchkit` 镜像（`SKIP_BUILD=1` 可跳过）
3. `docker compose up -d`
4. 检查 `http://127.0.0.1:3010/`
5. 提示首次配置 Nginx

检查容器：

```bash
docker compose ps
curl -I http://127.0.0.1:3010/
```

数据文件位于 `/root/inchkit-data/inchkit.db`。

## 5. 配置 Nginx 与 HTTPS

首次执行：

```bash
cd /root/inch-kit
./deploy/setup-nginx.sh inchkit.hootooa.com you@example.com
```

或：

```bash
CERTBOT_EMAIL=you@example.com ./deploy/setup-nginx.sh
```

脚本行为（与 echo 的 `setup-nginx.sh` 一致）：

- 检查 root、nginx、certbot
- 检查 `127.0.0.1:3010` 是否有响应，无响应会警告并要求确认
- 从 `deploy/nginx/inchkit.http.conf` 复制 HTTP-only 配置到 `/etc/nginx/conf.d/inchkit.conf`
- 替换 `server_name` 和代理端口
- `nginx -t` + `systemctl reload nginx`
- 调用 `certbot --nginx -d inchkit.hootooa.com --redirect` 自动补 TLS
- 再次 `nginx -t` + reload
- 验证 `https://inchkit.hootooa.com/`

已经包含 `ssl_certificate` 的配置不会被覆盖，可重复执行。

## 6. 更新

```bash
cd /root/inch-kit
./deploy/update.sh
```

只重新构建并重启 InchKit，不影响 echo。首次加载镜像可跳过构建：

```bash
SKIP_BUILD=1 ./deploy/update.sh
```

## 7. 本地/CI 构建镜像

```bash
cd inch-kit
# 服务器是 x86_64、本机是 Apple Silicon 时：
docker build --platform linux/amd64 -t inchkit:local .
docker save inchkit:local | gzip > inchkit-image.tar.gz
scp inchkit-image.tar.gz root@服务器:/root/
```

服务器：

```bash
gunzip -c /root/inchkit-image.tar.gz | docker load
cd /root/inch-kit
SKIP_BUILD=1 ./deploy/update.sh
```

## 8. 数据备份

```bash
mkdir -p /root/inchkit-backup
sqlite3 /root/inchkit-data/inchkit.db \
  ".backup '/root/inchkit-backup/inchkit-$(date +%F).db'"
```

没有 `sqlite3` 时，低流量时直接复制数据库文件。

## 9. 注意事项

- **只能运行一个 InchKit 实例**：SQLite 不适合多进程/多副本并发写。
- **80/443 由宿主机 Nginx 统一占用**，不要再启动 Caddy。
- 首次访问会从官网同步约 2096 期数据，之后按冷却策略增量更新。
- 容器内不要以 `pnpm dev` 启动，生产统一用 `next start`。
- `better-sqlite3` 是原生模块，构建阶段使用 `node:24-bookworm`（自带编译工具），运行阶段使用 slim 镜像。
- 已在本地验证镜像构建、Compose 启动、健康检查、`3010` 页面访问和 SQLite 持久化。
- 如果构建时出现 OOM，优先改用“本地/CI 构建后 `docker load`”。
- 如果 Nginx 返回 502，先检查 `docker compose ps` 和 `curl http://127.0.0.1:3010/`。

## 10. 相关文件

```text
docker-compose.yml
Dockerfile
deploy/update.sh
deploy/setup-nginx.sh
deploy/nginx/inchkit.http.conf
deploy/.env.example
```
