# 部署说明

InchKit 使用**独立 Docker Compose 服务**，不混入现有 echo 的 Compose 项目。服务监听宿主机 `127.0.0.1:3010`，通过 Nginx 暴露 `inchkit.hootooa.com`。

## 1. 资源判断

当前服务器：

- 内存 1.67 GiB，可用约 1.1 GiB
- Swap 4 GiB，空闲约 3.9 GiB
- 磁盘 40 GiB，可用约 28 GiB
- CPU 基本空闲

InchKit 运行时预计占用 150–250 MiB，限制 512 MiB 足够。真正的风险是 `next build` 的构建峰值，可能达到 700 MiB–1.5 GiB。

构建策略按优先级：

1. **推荐：本地/CI 构建镜像，服务器只加载镜像运行**，不占服务器构建内存。
2. 备选：在服务器构建，依赖 4 GiB swap；构建时不要同时跑其他重任务。

## 2. 目录与端口约定

```text
/root/inch-kit/          # git clone 的代码
/root/inchkit-data/      # SQLite 持久化目录
容器内部端口              # 3000
宿主机映射端口            # 127.0.0.1:3010 -> 3000
公网入口                  # Nginx -> inchkit.hootooa.com
```

只把 3010 绑定到 `127.0.0.1`，公网通过 Nginx 访问；不要把 3010 直接暴露到公网。

## 3. 首次准备

```bash
cd /root
git clone https://github.com/shawn-ann/inch_kit.git inch-kit
cd inch-kit
git checkout master
mkdir -p /root/inchkit-data
cp deploy/.env.example .env
```

`.env`：

```bash
INCHKIT_DATA_DIR=/root/inchkit-data
```

## 4. 启动独立 Compose

```bash
cd /root/inch-kit
docker compose build
docker compose up -d
```

检查：

```bash
curl -I http://127.0.0.1:3010/
docker compose logs --tail 50 inchkit
```

数据文件位于 `/root/inchkit-data/inchkit.db`。重建容器、更新代码都不会影响它。

### 不在服务器构建

本地或 CI：

```bash
cd inch-kit
# 如果服务器是 x86_64，而本机是 Apple Silicon：
docker build --platform linux/amd64 -t inchkit:local .
docker save inchkit:local | gzip > inchkit-image.tar.gz
scp inchkit-image.tar.gz root@服务器:/root/
```

服务器：

```bash
gunzip -c /root/inchkit-image.tar.gz | docker load
cd /root/inch-kit
SKIP_BUILD=1 ./deploy/deploy.sh
```

## 5. Nginx 与域名

### 5.1 DNS

先在 DNS 服务商添加：

```text
inchkit.hootooa.com  A  服务器公网 IP
```

确认解析：

```bash
dig +short inchkit.hootooa.com
```

### 5.2 安装 Nginx

```bash
# Debian / Ubuntu
apt-get update
apt-get install -y nginx certbot python3-certbot-nginx
systemctl enable --now nginx
```

### 5.3 站点配置

把 `deploy/nginx/inchkit.hootooa.com.conf` 复制到：

```bash
cp /root/inch-kit/deploy/nginx/inchkit.hootooa.com.conf \
   /etc/nginx/sites-available/inchkit.hootooa.com.conf
ln -sf /etc/nginx/sites-available/inchkit.hootooa.com.conf \
   /etc/nginx/sites-enabled/inchkit.hootooa.com.conf
```

检查并重载：

```bash
nginx -t
systemctl reload nginx
```

### 5.4 HTTPS 证书

首次申请：

```bash
certbot --nginx -d inchkit.hootooa.com
```

按提示选择自动跳转 HTTPS。证书会写入：

```text
/etc/letsencrypt/live/inchkit.hootooa.com/fullchain.pem
/etc/letsencrypt/live/inchkit.hootooa.com/privkey.pem
```

如果先使用 HTTP 验证域名，可以暂时注释掉 443 的 server 块，申请证书后再启用。

## 6. 重要：80/443 端口冲突

当前服务器上的 Caddy 容器已经占用了 `0.0.0.0:80` 和 `0.0.0.0:443`：

```text
deploy-proxy-1  caddy:2-alpine  0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp
```

因此 **Nginx 不能直接监听 80/443**，需要先决定边界代理方案：

### 方案 A：Nginx 接管 80/443（迁移 Caddy）

停止 Caddy，把现有 echo 站点的反向代理规则迁移到 Nginx，然后启用 InchKit 的 Nginx 配置。

影响：会同时影响现有 echo 服务，需要一次性迁移，风险较高。

### 方案 B：保留 Caddy 作为统一入口（推荐，若不想迁移）

不启用 Nginx，直接在 Caddy 配置中增加：

```caddyfile
inchkit.hootooa.com {
    encode gzip
    reverse_proxy inchkit:3000
}
```

但 InchKit 是独立 Compose，Caddy 需要能访问 InchKit 容器网络，或者把 InchKit 端口改为 Caddy 可达的地址。需要按现有网络结构调整。

### 方案 C：Nginx 在非 80/443 端口，Caddy 转发到 Nginx

例如 Nginx 监听 `127.0.0.1:8080`，Caddy 再把域名转发给 Nginx。可用，但多一层代理，不推荐。

**在确认方案前，请不要直接启动 Nginx 的 80/443 站点，否则会与 Caddy 冲突。**

## 7. 更新与回滚

```bash
cd /root/inch-kit
./deploy/deploy.sh
```

脚本会执行：

1. `git pull --ff-only origin master`
2. `docker compose build`（可用 `SKIP_BUILD=1` 跳过）
3. `docker compose up -d`
4. 检查 `http://127.0.0.1:3010/`

回滚：

```bash
docker tag inchkit:local inchkit:previous
# 加载旧镜像后
docker compose up -d
```

## 8. 数据备份

```bash
mkdir -p /root/inchkit-backup
sqlite3 /root/inchkit-data/inchkit.db \
  ".backup '/root/inchkit-backup/inchkit-$(date +%F).db'"
```

没有安装 `sqlite3` 时，在低流量时直接复制数据库文件。

## 9. 注意事项

- **只能运行一个实例**：SQLite 不适合多进程/多副本并发写。
- 首次访问会从官网同步约 2096 期数据，之后按冷却策略增量更新。
- 容器内不要以 `pnpm dev` 启动，生产统一用 `next start`。
- `better-sqlite3` 是原生模块，构建阶段使用 `node:24-bookworm`（自带编译工具），运行阶段使用 slim 镜像。
- 已在本地验证镜像构建、容器启动、`3010` 访问首页/生成页/我的页均返回 200，SQLite 文件正常创建。
- 如果构建时出现 OOM，优先改用“本地/CI 构建后 `docker load`”的方式。

## 10. 待确认

- 是否停止/迁移 Caddy，让 Nginx 接管 80/443；
- 或者保留 Caddy，改为 Caddy 反向代理 InchKit；
- 服务器 CPU 架构（`uname -m`），用于本地构建镜像时选择 `--platform`。
