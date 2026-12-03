# 部署说明

InchKit 采用**单实例 Next.js + SQLite**，适合与现有服务一起运行在同一台服务器的 Docker Compose 中。本文档以“复用现有 Compose、宿主机端口 3010、Caddy 反代”为目标。

## 1. 资源判断

当前服务器：

- 内存 1.67 GiB，可用约 1.1 GiB
- Swap 4 GiB，空闲约 3.9 GiB
- 磁盘 40 GiB，可用约 28 GiB
- CPU 基本空闲

InchKit 运行时预计占用 150–250 MiB，限制 512 MiB 足够。真正的风险是 `next build` 的构建峰值，可能达到 700 MiB–1.5 GiB。

因此构建策略按优先级：

1. **推荐：本地/CI 构建镜像，服务器只拉取/加载镜像运行**，不占服务器构建内存。
2. 备选：在服务器构建，依赖 4 GiB swap；构建时不要同时跑其他重任务。

## 2. 目录与端口约定

```text
/root/inch-kit/          # git clone 的代码
/root/inchkit-data/      # SQLite 持久化目录
容器内部端口              # 3000
宿主机映射端口            # 127.0.0.1:3010 -> 3000
公网入口                  # 由现有 Caddy 提供，建议新域名或子域名
```

只把 3010 绑定到 `127.0.0.1`，公网通过 Caddy 访问；不要把 3010 直接暴露到公网。

## 3. 首次准备

```bash
cd /root
git clone https://github.com/shawn-ann/inch_kit.git inch-kit
cd inch-kit
git checkout master
mkdir -p /root/inchkit-data
```

## 4. Compose 服务

把下面服务加入现有 `/root/echo/deploy/docker-compose.prod.yml` 的 `services` 下。这样 InchKit 与 Caddy 在同一个 Compose 网络里，Caddy 可以直接访问 `inchkit:3000`。

```yaml
  inchkit:
    build:
      context: /root/inch-kit
      dockerfile: Dockerfile
    container_name: inchkit
    restart: unless-stopped
    environment:
      NODE_ENV: production
      PORT: "3000"
      HOSTNAME: 0.0.0.0
      DATABASE_PATH: /app/data/inchkit.db
      NODE_OPTIONS: --max-old-space-size=384
    ports:
      - "127.0.0.1:3010:3000"
    volumes:
      - /root/inchkit-data:/app/data
    mem_limit: 512m
    healthcheck:
      test:
        [
          "CMD",
          "node",
          "-e",
          "fetch('http://127.0.0.1:3000/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))",
        ]
      interval: 30s
      timeout: 5s
      retries: 3
```

如果现有 Compose 定义了自定义网络，把 `inchkit` 加入与 `proxy` 相同的网络；默认网络下无需额外配置。

检查端口是否被占用：

```bash
ss -ltnp | grep ':3010'
```

有输出说明端口已被占用，需要更换宿主机端口。

## 5. 构建与启动

### 方式 A：服务器构建（简单）

```bash
cd /root/echo/deploy
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml build inchkit
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml up -d inchkit
```

构建阶段已设置 `NODE_OPTIONS=--max-old-space-size=768`，并可使用服务器 swap。首次构建会比较慢（本地实测约 2–3 分钟，取决于网络和缓存）。

### 方式 B：本地/CI 构建后传到服务器（推荐）

本地构建：

```bash
cd inch-kit
# 如果服务器是 x86_64，而本机是 Apple Silicon，需要指定平台：
docker build --platform linux/amd64 -t inchkit:local .
docker save inchkit:local | gzip > inchkit-image.tar.gz
scp inchkit-image.tar.gz root@服务器:/root/
```

服务器加载：

```bash
gunzip -c /root/inchkit-image.tar.gz | docker load
```

然后把 Compose 中的 `build:` 改成：

```yaml
    image: inchkit:local
```

再启动：

```bash
cd /root/echo/deploy
docker compose -f docker-compose.prod.yml up -d inchkit
```

## 6. Caddy 反向代理

假设 InchKit 使用 `inchkit.example.com`，在现有 Caddyfile 中增加：

```caddyfile
inchkit.example.com {
    encode gzip
    reverse_proxy inchkit:3000
}
```

然后重载 Caddy：

```bash
cd /root/echo/deploy
docker compose exec proxy caddy reload --config /etc/caddy/Caddyfile
```

实际配置路径以现有 Caddy 容器挂载为准；如果 Caddy 使用其他配置文件，替换路径即可。

## 7. 数据与备份

SQLite 文件：

```text
/root/inchkit-data/inchkit.db
```

这是唯一需要持久化的数据。升级代码、重建容器都不会影响它。

低流量时备份：

```bash
mkdir -p /root/inchkit-backup
cp /root/inchkit-data/inchkit.db /root/inchkit-backup/inchkit-$(date +%F).db
```

更稳妥的 SQLite 备份方式：

```bash
sqlite3 /root/inchkit-data/inchkit.db ".backup '/root/inchkit-backup/inchkit-$(date +%F).db'"
```

需要服务器安装 `sqlite3`；没有安装时可以在低流量时直接复制文件。

## 8. 更新与回滚

更新：

```bash
cd /root/inch-kit
git pull --ff-only origin master
cd /root/echo/deploy
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml build inchkit
docker compose -f docker-compose.prod.yml -f docker-compose.build.yml up -d inchkit
```

回滚镜像：

```bash
docker tag inchkit:local inchkit:previous
docker tag inchkit:new inchkit:local
docker compose -f docker-compose.prod.yml up -d inchkit
```

## 9. 注意事项

- **只能运行一个实例**：SQLite 不适合多进程/多副本并发写。不要给这个服务开 `deploy.replicas` 或 PM2 cluster。
- 首次访问会从官网同步约 2096 期数据，之后按冷却策略增量更新。
- 容器内不要以 `pnpm dev` 启动，生产统一用 `next start`。
- 如果构建时出现 OOM，优先改用“本地/CI 构建后 `docker load`”的方式；运行时如果 512m 限制导致 OOM，可提高到 640m，同时把 `NODE_OPTIONS` 调整为 `--max-old-space-size=448`。
- `better-sqlite3` 是原生模块，构建阶段使用 `node:24-bookworm`（自带 `python3`、`make`、`g++`、`git`），运行阶段使用 slim 镜像，不需要编译器。
- 已在本地验证 `docker build`、容器启动、`3010` 访问首页/生成页/我的页均返回 200，SQLite 文件正常创建。
- 3010 只绑定 `127.0.0.1`，公网访问由 Caddy 负责；如需直接访问，再单独调整防火墙和绑定地址。

## 10. 待确认

- 现有 Compose 的实际网络名和 Caddyfile 路径；
- InchKit 使用的域名或子域名；
- 是否接受首次在服务器构建，还是采用“本地构建 + 服务器 load 镜像”。
