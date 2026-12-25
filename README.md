# H29K-LEDE-FM350GL

专为 **HinLink H29K（RK3528）+ Fibocom FM350-GL-00 (F27) 5G 模组** 深度优化的 `coolsnowwolf/lede` 自动编译仓库。

## 核心特性

### 1. Fibocom FM350-GL-00 (F27) 专项驱动与 5G 性能调优
- **最新 `FUjr/QModem` 核心**：内置 FM350-GL `pdp_index=0` 稳定拨号修复、`ip_change_fm350` IP/DNS 自动同步、点分十进制 IPv6 解析与 `0e8d:7126 / 0e8d:7127` 自动绑定。
- **全协议与原生内核兼容**：内置 `kmod-usb-net-rndis`、`kmod-usb-net-cdc-mbim`、`kmod-usb-net-cdc-ncm`、`kmod-usb-serial-option`、`kmod-mtk-t7xx`、`umbim`、`luci-proto-mbim`、`picocom`、`iptables-mod-ipopt`，并切换为 Linux 6.18 原生 `kmod-usb-net-qmi-wwan` 避免外置高通 QMI 驱动兼容问题。
- **防断流 / 防休眠**：通过热插拔脚本（`Files/etc/hotplug.d/usb/20-fm350gl-optimize`）与开机脚本自动禁用 `0e8d:7126 / 0e8d:7127` USB 自动挂起。
- **H29K 四核多核转发优化**：
  - 补齐源码中 H29K 缺失的 SMP 绑核规则（`eth0` → CPU2、`xhci-hcd` USB 3.0 → CPU3）；
  - 通过 `Files/etc/hotplug.d/net/45-fm350gl-rps` 为 `usb*` / `wwan*` / `eth*` 开启 4 核 RPS 分流；
  - 默认启用 `irqbalance` 与 `TCP BBR + fq_codel + 16MB 5G 缓冲区`；
  - 关闭 H29K 无需的 PCIe 扫描并缩短热插拔延迟，加快开机搜卡拨号速度。

### 2. 现代控制界面与主题优化
- **QModem Next 现代 JS 界面（`luci-app-qmodem-next`）**：5 秒实时无刷新状态面板、信号进度条、服务小区/载波聚合（CA）信息、可视化锁频/锁小区、对话式短信收发与转发。
- **实时监控 + TTL 修改**：同步集成 `luci-app-qmodem-monitor`（断网监测看门狗）与解除旧版依赖的 `luci-app-qmodem-ttl`（适配 fw3/iptables）。
- **FM350-GL-00 (F27) 定制中文快捷 AT 面板**：修正上游 `PDP=3` 为 `PDP=0`，内置一键查型号/F27 固件、查小区/CA、查 5G 注册、仅 5G / 4G+5G / 仅 4G / 自动切网、查温控/解除温控降频、解锁 FCC、飞行模式重注网等指令。
- **默认 Argon 主题**：默认启用 `luci-theme-argon` + `luci-app-argon-config`，附带 QModem Next 暗/浅色主题样式微调。

### 3. 原生自带 OpenClash（开箱即用）
- 原生集成 `luci-app-openclash`（`v0.48.002`）及全套依赖（`kmod-tun`、`iptables-mod-tproxy`、`dnsmasq-full`、`ruby`、`ip-full`、`ca-bundle` 等）。
- 编译阶段自动拉取最新官方 **`MetaCubeX/mihomo` (`linux-arm64`)** 预置至 `/etc/openclash/core/clash_meta`，并自带 `GeoSite.dat` 与 `Country.mmdb`。

## 默认登录与网络信息

| 项目 | 默认值 |
| --- | --- |
| 管理地址 | `http://192.168.1.1` |
| 用户名 | `root` |
| 密码 | `password` |
| 默认 Wi-Fi (SSID) | `H29K` |
| 默认 Wi-Fi 密码 | `11235813` |
| 分区大小 | 内核 `128MB` / 根文件系统 `1024MB` |

## 刷机升级说明

1. 前往本仓库 [Releases](https://github.com/playboygo/H29K-LEDE-FM350GL/releases) 下载最新的 `openwrt-rockchip-armv8-hinlink_opc-h29k-squashfs-sysupgrade.img.gz` 并核对 `sha256sums`。
2. 登录路由器 LuCI：`系统 → 备份/升级 → 刷写新的固件`，上传 `.img.gz` 文件。
3. **如果你当前是原厂固件（`hinlink,h29k` / 旧内核如 `6.6.x`）**：
   - **取消勾选**“保留当前配置”（避免跨大版本内核与旧 QModem 配置冲突）；
   - **勾选**“强制升级”（原厂机型代号为 `hinlink,h29k`，LEDE 官方代号为 `hinlink,opc-h29k`，属于同一主板）；
   - 点击继续并等待约 2–3 分钟自动重启，期间**切勿断电**。

## 自行编译（GitHub Actions）

1. Fork 本仓库。
2. 进入仓库 **Actions** 页面，选择 `LEDE-HinLink_H29K-FM350GL-Builder` 并点击 **Run workflow** 即可自动云编译并发布到你仓库的 Releases。

## 仓库结构

- `.github/workflows/LEDE-HinLink_H29K-FM350GL-Builder.yml`：Ubuntu 24.04 自动编译与发布工作流
- `Config/HinLink_H29K_FM350GL.config`：精简差异配置（`diffconfig`）
- `Scripts/Feeds.sh`：添加 `FUjr/QModem` 订阅源
- `Scripts/Settings.sh`：系统基础配置、FM350-GL 专项优化、UI 样式与 Mihomo ARM64 核心预置脚本
- `Files/`：USB 防休眠热插拔脚本、4 核 RPS 分流脚本、Argon 默认主题与 `irqbalance` 初始化脚本、FM350-GL-00 (F27) AT 快捷指令与 CSS 样式

## 致谢

- [coolsnowwolf/lede](https://github.com/coolsnowwolf/lede)
- [FUjr/QModem](https://github.com/FUjr/QModem)
- [vernesong/OpenClash](https://github.com/vernesong/OpenClash)
- [MetaCubeX/mihomo](https://github.com/MetaCubeX/mihomo)
- [puppyl/H29K-LEDE](https://github.com/puppyl/H29K-LEDE)
- [aaaol/OpenWrt](https://github.com/aaaol/OpenWrt)
- [P3TERX/Actions-OpenWrt](https://github.com/P3TERX/Actions-OpenWrt)

## 许可证

本项目采用 [MIT License](LICENSE) 开源。
