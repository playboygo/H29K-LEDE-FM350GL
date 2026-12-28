# H29K-LEDE-FM350GL

专为 **HinLink H29K（RK3528）+ Fibocom FM350-GL-00 (F27) 5G 模组** 深度优化的 `coolsnowwolf/lede` 自动编译仓库。

## 核心特性

### 1. Fibocom FM350-GL-00 (F27) 专项驱动与 5G 性能调优
- **最新 `FUjr/QModem` 核心**：内置 FM350-GL `pdp_index=0` 稳定拨号修复、`ip_change_fm350` IP/DNS 自动同步、点分十进制 IPv6 解析与 `0e8d:7126 / 0e8d:7127` 自动绑定。
- **全协议与原生内核兼容**：内置 `kmod-usb-net-rndis`、`kmod-usb-net-cdc-mbim`、`kmod-usb-net-cdc-ncm`、`kmod-usb-serial-option`、`umbim`、`luci-proto-mbim`、`picocom`、`iptables-mod-ipopt` 与 `iputils-ping`（支持 DF 路径 MTU 探测），并禁用 H29K 无需的 `kmod-mtk-t7xx` / `irqbalance`。
- **防断流 / 防休眠与硬软件协同**：热插拔脚本（`Files/etc/hotplug.d/usb/20-fm350gl-optimize`）自动禁用 `0e8d:7126 / 0e8d:7127` USB 自动挂起；硬件级 `fm350-reset`（USB + `rfkill-modem` GPIO 复位）；定向 SMP 中断绑核与 4 核 RPS（`Files/etc/hotplug.d/net/45-fm350gl-rps`）+ 原生 `packet_steering='2'`；`TCP BBR + fq_codel + 16MB 5G 缓冲区` + WAN `mtu_fix='1'`。

### 2. H29K 5G 智能增强引擎（`h29k-5g-guardian`）
- **空闲零开销自适应 CAKE SQM**：空闲状态（`rx < 1.5Mbps && tx < 0.5Mbps`）完全零 `ping`、零 `tc` 调用、5s 休眠；高负载时每 2s 动态探测 RTT 抖动并自适应限速（默认 `balanced` 采用 `ul_only` 上行整形，保留满速下行并压制上行 Bufferbloat）。
- **四场景一键切换**：支持 `电竞低延迟 (gaming)` / `智能均衡 (balanced)` / `狂暴极速 (turbo)` / `夜间静默 (eco)`，联动 RK3528 CPU 调速器（直接管理 `scaling_governor`，避开 `luci-app-cpufreq` 误限频至 1.5GHz 的问题）、CAKE 策略及 `blue:5g` / `red:4g` 指示灯。
- **一次性自动优化与双重保护**：开机/重连一次性 `AT+GTFCCLOCKMODE=0` FCC 解锁、二分法 DF 路径 MTU 自动探测、RK3528 SoC + FM350-GL 双温控降频保护、三段式无感看门狗（接收计数增长跳过探测 → 软重连 → `CFUN` 重启 → 冷却后硬件复位），全部运行态数据仅写入 `/tmp/run/`（tmpfs 零闪存磨损）。
- **SmartDNS 与 OpenClash 智能协同**：纯 C 轻量构建 SmartDNS（无 Rust/WebUI 依赖），监听 `6053` 端口并预置阿里/腾讯 DNS+DoH、`prefetch_domain` 与 `serve_expired`；检测 OpenClash 运行时自动让出 `dnsmasq` 上游控制避免端口冲突。

### 3. MaoFan v1.3.4 主题与 H29K 5G 控制台
- **MaoFan v1.3.4 默认主题（保留 Argon 备选）**：专项适配 FM350-GL（`rndis_host` / `usb0`）并内置明/暗色自适应样式。
- **H29K 5G 驾驶舱（`admin/status/h29k`）**：状态页置顶，支持一键 8 项智能体检弹窗、四场景快捷切换、实时 5G 上下行速率/RTT/MTU/CA 载波聚合与信号条（RSRP/SINR/RSRQ）、RAT 制式切换与 NR 频段/PCI+ARFCN 锁小区、QCI/5QI 与签约 AMBR 查询、RK3528 & FM350-GL 双温控遥测、一键软复位模组、核心服务状态与高级引擎调参。
- **QModem Next + F27 中文快捷 AT 面板**：集成 `luci-app-qmodem-next`、`luci-app-qmodem-monitor`、`luci-app-qmodem-ttl` 与修正 `PDP=0` 的 F27 快捷指令。

### 4. 全功能实用套件
- **网络与游戏加速**：FullCone NAT1、默认开启自动 UPnP + NAT-PMP（已兼容 5G CGNAT `ext_allow_private_ipv4='1'`）、OpenClash（预置 `MetaCubeX/mihomo` ARM64 核心）、SmartDNS、蒲公英组网（PgyVPN）、网易 UU 游戏加速/远程唤醒（WOL）。
- **运维与轻 NAS**：流量统计（nlbwmon / vnStat2）、Lucky（IPv6 DDNS/反代/SSL）、ZeroTier & Tailscale、网页终端（ttyd）、Samba4 + USB/TF 自动挂载、断网自愈（Watchcat，默认待命）、多线热备（MWAN3，默认待命）、定时重启。

## 默认登录与网络信息

| 项目 | 默认值 |
| --- | --- |
| 管理地址 | `http://192.168.1.1` |
| 用户名 | `root` |
| 密码 | `password` |
| 默认 Wi-Fi (SSID) | `H29K` |
| 默认 Wi-Fi 密码 | `11235813` |
| 默认主题 | `MaoFan v1.3.4`（备选 `Argon`） |
| 分区大小 | 内核 `128MB` / 根文件系统 `1024MB` |

## 刷机升级说明

### 方式一：LuCI 网页升级（推荐）
1. 前往本仓库 [Releases](https://github.com/playboygo/H29K-LEDE-FM350GL/releases) 下载最新的 `openwrt-rockchip-armv8-hinlink_opc-h29k-squashfs-sysupgrade.img.gz` 并核对 `sha256sums`。
2. 登录路由器 LuCI：`系统 → 备份/升级 → 刷写新的固件`，上传 `.img.gz` 文件。
3. 首次从旧版或原厂固件（`hinlink,h29k` / 旧内核）升级时：
   - **取消勾选**“保留当前配置”（避免旧配置与新引擎/主题参数冲突）；
   - 如提示机型代号不一致，**勾选**“强制升级”（原厂为 `hinlink,h29k`，LEDE 官方为 `hinlink,opc-h29k`，属同一主板且已做兼容）；
   - 点击继续并等待约 2–3 分钟自动重启，期间**切勿断电**。

### 方式二：RKDevTool 线刷（救砖 / 裸机刷写）
1. 解压 `.img.gz` 得到 `.img` 完整磁盘镜像，同时下载 Release 中的 `rk3528_spl_loader_v1.10.105.bin`。
2. H29K 进入 Maskrom/Loader 模式后，在 **RKDevTool** 中将 Loader 选为 `rk3528_spl_loader_v1.10.105.bin`，镜像地址填 `0x00000000` 并勾选写入解压后的 `.img` 文件。

## 自行编译（GitHub Actions）

1. Fork 本仓库。
2. 进入仓库 **Actions** 页面，选择 `LEDE-HinLink_H29K-FM350GL-Builder` 并点击 **Run workflow** 即可自动云编译并发布到你仓库的 Releases。

## 仓库结构

- `.github/workflows/LEDE-HinLink_H29K-FM350GL-Builder.yml`：Ubuntu 24.04 自动编译与发布工作流
- `Config/HinLink_H29K_FM350GL.config`：精简差异配置（`diffconfig`）
- `Scripts/Feeds.sh`：添加 `FUjr/QModem` 等订阅源
- `Scripts/Settings.sh`：系统基础配置、FM350-GL 专项优化、MaoFan 主题适配、`h29k-5g-guardian` 部署与 Mihomo ARM64 核心预置
- `Files/`：
  - `etc/config/h29k`、`etc/init.d/h29k-5g-guardian`、`usr/bin/h29k-5g-guardian`：5G 智能增强引擎
  - `usr/libexec/rpcd/h29k_panel`、`usr/share/rpcd/acl.d/luci-app-h29k-panel.json`、`www/luci-static/resources/view/h29k/`：H29K 5G 驾驶舱前后端
  - `etc/uci-defaults/99-h29k-ui-defaults`：首次启动默认值（MaoFan、SmartDNS、UPnP、WAN `mtu_fix`、引擎启用等）
  - `etc/hotplug.d/`、`usr/bin/fm350-reset`、`qmodem/`、`theme/`：USB 防休眠、4 核 RPS、硬复位、F27 中文快捷指令与样式微调

## 致谢

- [coolsnowwolf/lede](https://github.com/coolsnowwolf/lede)
- [FUjr/QModem](https://github.com/FUjr/QModem)
- [vernesong/OpenClash](https://github.com/vernesong/OpenClash)
- [MetaCubeX/mihomo](https://github.com/MetaCubeX/mihomo)
- [pymumu/smartdns](https://github.com/pymumu/smartdns)
- [puppyl/H29K-LEDE](https://github.com/puppyl/H29K-LEDE)
- [aaaol/OpenWrt](https://github.com/aaaol/OpenWrt)
- [P3TERX/Actions-OpenWrt](https://github.com/P3TERX/Actions-OpenWrt)

## 许可证

本项目采用 [MIT License](LICENSE) 开源。
