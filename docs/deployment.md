# 部署说明（方案 A：Nginx 容器统一入口）

InchKit 使用**独立 Docker Compose**，不混入 echo 的 compose 项目。最外层由 **Nginx 容器**统一接管 80/443，替换现有 Caddy；echo 的 web/api/db 应用服务不需要改。

```text
公网 80/443
  └─ deploy-nginx（Nginx 容器，加入 deploy_default 网络）
       ├─ echo 域名        -> web:80 / api:8000
       └─ inchkit.hootooa.com -> inchkit:3000
```

InchKit 容器仍映射 `127.0.0.1:3010:3000` 用于本机调试，Nginx 通过 Docker 网络访问 `inchkit:3000`。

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

## 2. 目录

```text
/root/inch-kit/                 # InchKit 代码，独立 compose
/root/inchkit-data/             # InchKit SQLite 数据
/root/echo/deploy/              # 现有 echo compose
/root/echo/deploy/nginx/conf.d/ # Nginx 站点配置
/root/echo/deploy/certbot/conf/ # Let's Encrypt 证书
/root/echo/deploy/certbot/www/  # ACME HTTP 校验目录
```

## 3. 前置检查

```bash
docker network ls | grep deploy_default
docker inspect deploy-proxy-1 --format '{{json .Mounts}}'
docker exec deploy-proxy-1 cat /etc/caddy/Caddyfile
```

把 Caddyfile 内容保存下来。它是迁移 echo 域名的唯一依据；没有它无法准确复制现有路由。

确认 InchKit 的独立 compose 已加入外部网络：

```bash
cd /root/inch-kit
grep -A3 '^networks:' docker-compose.yml
```

应为：

```yaml
networks:
  default:
    name: deploy_default
    external: true
```

## 4. 启动 InchKit 独立服务

```bash
cd /root/inch-kit
cp deploy/.env.example .env
# 编辑 .env，确认 INCHKIT_DATA_DIR=/root/inchkit-data
mkdir -p /root/inchkit-data
docker compose build
docker compose up -d
curl -I http://127.0.0.1:3010/
```

此时 `inchkit` 容器应加入 `deploy_default`，Nginx 可以用服务名 `inchkit:3000` 访问它。

## 5. 迁移 echo：Caddy -> Nginx

### 5.1 备份

```bash
cd /root/echo/deploy
cp docker-compose.prod.yml docker-compose.prod.yml.bak-$(date +%F)
mkdir -p nginx/conf.d certbot/conf certbot/www
```

### 5.2 修改 echo compose

在 `/root/echo/deploy/docker-compose.prod.yml` 中：

1. 删除或注释原来的 `proxy` / Caddy 服务。
2. 增加 Nginx 服务：

```yaml
  nginx:
    image: nginx:1.27-alpine
    container_name: deploy-nginx
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./certbot/conf:/etc/letsencrypt:ro
      - ./certbot/www:/var/www/certbot:ro
    networks:
      - default
```

如果现有 compose 使用自定义网络名，把 `default` 换成 Caddy 原来的网络。Nginx 必须和 `web`、`api`、`inchkit` 在同一网络。

### 5.3 停掉 Caddy

```bash
cd /root/echo/deploy
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml stop proxy
docker rm -f deploy-proxy-1
```

确认 80/443 已释放：

```bash
ss -ltnp | grep -E ':80|:443'
```

### 5.4 准备 Nginx 站点配置

复制 InchKit 的配置：

```bash
cp /root/inch-kit/deploy/nginx/inchkit.hootooa.com.conf \
   /root/echo/deploy/nginx/conf.d/inchkit.hootooa.com.conf
```

为 echo 创建 `/root/echo/deploy/nginx/conf.d/echo.conf`。需要根据 Caddyfile 的 `reverse_proxy` 目标填写，模板：

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name <echo-domain>;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name <echo-domain>;

    ssl_certificate /etc/letsencrypt/live/<echo-domain>/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/<echo-domain>/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location / {
        proxy_pass http://web:80;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # 如果 Caddyfile 把 /api 转发给 api:8000，照原样补上：
    # location /api/ {
    #     proxy_pass http://api:8000;
    #     ...
    # }
}
```

如果 echo 有多个域名，每个域名一个 `server` 块；如果 API 使用独立子域名，也为它建一个站点文件。

### 5.5 申请证书

在 Caddy 停止、80 空闲的状态下，用 certbot standalone 首次签发。把域名替换成实际值：

```bash
docker run --rm \
  -v /root/echo/deploy/certbot/conf:/etc/letsencrypt \
  -v /root/echo/deploy/certbot/www:/var/www/certbot \
  certbot/certbot certonly --standalone \
  --email 你的邮箱 \
  --agree-tos --no-eff-email \
  -d inchkit.hootooa.com \
  -d <echo-domain>
```

如果 echo 还有其它域名，全部加到 `-d` 列表。证书会写入 `certbot/conf/live/<domain>/`。

### 5.6 启动 Nginx

```bash
cd /root/echo/deploy
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml up -d nginx
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml ps
docker exec deploy-nginx nginx -t
```

验证：

```bash
curl -I https://inchkit.hootooa.com
curl -I https://<echo-domain>
```

### 5.7 证书续期

Nginx 的 80 配置已经保留 ACME 校验目录，续期使用 webroot：

```bash
docker run --rm \
  -v /root/echo/deploy/certbot/conf:/etc/letsencrypt \
  -v /root/echo/deploy/certbot/www:/var/www/certbot \
  certbot/certbot renew --webroot -w /var/www/certbot --quiet
docker exec deploy-nginx nginx -s reload
```

建议加入 cron：

```cron
0 3 * * * docker run --rm -v /root/echo/deploy/certbot/conf:/etc/letsencrypt -v /root/echo/deploy/certbot/www:/var/www/certbot certbot/certbot renew --webroot -w /var/www/certbot --quiet && docker exec deploy-nginx nginx -s reload
```

## 6. DNS

在 DNS 服务商添加：

```text
inchkit.hootooa.com  A  服务器公网 IP
```

确认：

```bash
dig +short inchkit.hootooa.com
```

echo 现有域名保持不变，迁移期间不要改 DNS。

## 7. 更新与回滚

InchKit 更新：

```bash
cd /root/inch-kit
./deploy/deploy.sh
```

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

## 9. 注意事项

- **只能运行一个 InchKit 实例**：SQLite 不适合多进程/多副本并发写。
- **80/443 只能有一个入口**：迁移完成后不要再启动 Caddy，否则 Nginx 会启动失败。
- 首次访问会从官网同步约 2096 期数据，之后按冷却策略增量更新。
- 容器内不要以 `pnpm dev` 启动，生产统一用 `next start`。
- `better-sqlite3` 是原生模块，构建阶段使用 `node:24-bookworm`（自带编译工具），运行阶段使用 slim 镜像。
- 已在本地验证镜像构建、Compose 启动、健康检查、`3010` 页面访问和 SQLite 持久化。
- 如果构建时出现 OOM，优先改用“本地/CI 构建后 `docker load`”。

## 10. 待确认

- echo 的 Caddyfile 内容，用于生成准确的 `echo.conf`；
- 服务器 CPU 架构（`uname -m`），用于本地构建时选择 `--platform`；
- 是否已有其它域名/证书需要一并迁移。
