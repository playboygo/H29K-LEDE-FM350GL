#!/bin/bash
# OpenWrt / LEDE DIY script part 2 (After Update & Install feeds)
# Target: HinLink H29K (RK3528) + Fibocom FM350-GL-00 (F27)
set -e

REPO_ROOT="${1:-$GITHUB_WORKSPACE}"
[ -d "$REPO_ROOT/Files" ] || REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== [1/9] 基础系统配置（主机名 / 时区 / NTP / Shell / 版本信息） ==="
sed -i 's/LEDE/H29K/g' package/base-files/files/bin/config_generate

sed -i "s/timezone='.*'/timezone='CST-8'/g" package/base-files/files/bin/config_generate
if ! grep -q "zonename=" package/base-files/files/bin/config_generate; then
	sed -i "/timezone='CST-8'/a \ \ \ \ \ \ \ \ \ \ \ \ \ \ \ \ set system.@system[-1].zonename='Asia/Shanghai'" package/base-files/files/bin/config_generate
else
	sed -i "s/zonename='.*'/zonename='Asia\/Shanghai'/g" package/base-files/files/bin/config_generate
fi

sed -i 's/0.openwrt.pool.ntp.org/ntp.tencent.com/g' package/base-files/files/bin/config_generate
sed -i 's/1.openwrt.pool.ntp.org/ntp1.aliyun.com/g' package/base-files/files/bin/config_generate
sed -i 's/2.openwrt.pool.ntp.org/ntp.ntsc.ac.cn/g' package/base-files/files/bin/config_generate
sed -i 's/3.openwrt.pool.ntp.org/cn.ntp.org.cn/g' package/base-files/files/bin/config_generate

sed -i 's/\/bin\/ash/\/bin\/bash/g' package/base-files/files/etc/passwd

BUILD_DATE="$(TZ=UTC-8 date +'%y.%m.%d')"
BUILD_TIME="$(TZ=UTC-8 date '+%Y-%m-%d %H:%M')"
sed -i "s|DISTRIB_DESCRIPTION=.*|DISTRIB_DESCRIPTION=\"LEDE R${BUILD_DATE} H29K-FM350GL (build ${BUILD_TIME})\"|g" package/base-files/files/etc/openwrt_release
sed -i "s|OPENWRT_RELEASE=.*|OPENWRT_RELEASE=\"LEDE R${BUILD_DATE} H29K-FM350GL (build ${BUILD_TIME})\"|g" package/base-files/files/usr/lib/os-release

if [ -f package/lean/autocore/files/arm/index.htm ] && ! grep -q "Compile update" package/lean/autocore/files/arm/index.htm; then
	sed -i '/CPU usage/a\                <tr><td width="33%"><%:Compile update%></td><td><a target="_blank" href="https://github.com/playboygo/H29K-LEDE-FM350GL/releases">👇查看</a></td></tr>' package/lean/autocore/files/arm/index.htm
fi

echo "=== [2/9] 适配新版 mac80211.sh 默认 Wi-Fi（H29K / 11235813） ==="
MAC80211_SH="package/kernel/mac80211/files/lib/wifi/mac80211.sh"
if grep -q '\[ -n "\$ssid" \] || ssid="LEDE"' "$MAC80211_SH"; then
	sed -i 's#\[ -n "\$ssid" \] || ssid="LEDE"#[ -n "$ssid" ] || ssid="H29K"\n\t[ -n "$key" ] || key="11235813"#' "$MAC80211_SH"
	sed -i 's#\[ -n "\$encryption" \] || encryption="none"#[ -n "$encryption" ] || encryption="psk2"#' "$MAC80211_SH"
else
	sed -i 's/set wireless.default_radio${devidx}.ssid=LEDE/set wireless.default_radio${devidx}.ssid=H29K/g' "$MAC80211_SH"
	sed -i 's/set wireless.default_radio${devidx}.encryption=none/set wireless.default_radio${devidx}.encryption=psk2/' "$MAC80211_SH"
	sed -i '/set wireless.default_radio${devidx}.encryption=psk2/a \\t\tset wireless.default_radio${devidx}.key=11235813' "$MAC80211_SH"
fi

echo "=== [3/9] 安装 H29K 硬件脚本、FM350-GL 软复位、5G 智能增强引擎与定制控制台 ==="
mkdir -p package/base-files/files/etc/config \
         package/base-files/files/etc/init.d \
         package/base-files/files/etc/hotplug.d/usb \
         package/base-files/files/etc/hotplug.d/net \
         package/base-files/files/etc/uci-defaults \
         package/base-files/files/usr/bin \
         package/base-files/files/usr/libexec/rpcd \
         package/base-files/files/usr/share/rpcd/acl.d \
         package/base-files/files/usr/share/luci/menu.d \
         package/base-files/files/www/luci-static/resources/view/h29k

install -Dm644 "$REPO_ROOT/Files/usr/share/h29k/modem.sh" package/base-files/files/usr/share/h29k/modem.sh
cp -f "$REPO_ROOT/Files/etc/config/h29k" package/base-files/files/etc/config/
cp -f "$REPO_ROOT/Files/etc/init.d/h29k-5g-guardian" package/base-files/files/etc/init.d/
cp -f "$REPO_ROOT/Files/etc/hotplug.d/usb/20-fm350gl-optimize" package/base-files/files/etc/hotplug.d/usb/
cp -f "$REPO_ROOT/Files/etc/hotplug.d/net/45-fm350gl-rps" package/base-files/files/etc/hotplug.d/net/
cp -f "$REPO_ROOT/Files/etc/uci-defaults/99-h29k-ui-defaults" package/base-files/files/etc/uci-defaults/
cp -f "$REPO_ROOT/Files/usr/bin/fm350-reset" package/base-files/files/usr/bin/
cp -f "$REPO_ROOT/Files/usr/bin/h29k-5g-guardian" package/base-files/files/usr/bin/
cp -f "$REPO_ROOT/Files/usr/bin/h29k-ota" package/base-files/files/usr/bin/
cp -f "$REPO_ROOT/Files/usr/libexec/rpcd/h29k_panel" package/base-files/files/usr/libexec/rpcd/
cp -f "$REPO_ROOT/Files/usr/share/rpcd/acl.d/luci-app-h29k-panel.json" package/base-files/files/usr/share/rpcd/acl.d/
cp -f "$REPO_ROOT/Files/usr/share/luci/menu.d/luci-app-h29k-panel.json" package/base-files/files/usr/share/luci/menu.d/
cp -f "$REPO_ROOT/Files/www/luci-static/resources/view/h29k/panel.js" package/base-files/files/www/luci-static/resources/view/h29k/
cp -f "$REPO_ROOT/Files/www/luci-static/resources/view/h29k/panel.css" package/base-files/files/www/luci-static/resources/view/h29k/

chmod +x package/base-files/files/etc/init.d/h29k-5g-guardian \
         package/base-files/files/etc/hotplug.d/usb/20-fm350gl-optimize \
         package/base-files/files/etc/hotplug.d/net/45-fm350gl-rps \
         package/base-files/files/etc/uci-defaults/99-h29k-ui-defaults \
         package/base-files/files/usr/bin/fm350-reset \
         package/base-files/files/usr/bin/h29k-5g-guardian \
         package/base-files/files/usr/bin/h29k-ota \
         package/base-files/files/usr/libexec/rpcd/h29k_panel

# Stamp firmware version metadata for non-forced GitHub Releases OTA checker
H29K_VER="${H29K_RELEASE_TAG:-}"
if [ -z "$H29K_VER" ]; then
	H29K_VER=$(git -C "$REPO_ROOT" describe --tags --exact-match 2>/dev/null || git -C "$REPO_ROOT" describe --tags --abbrev=0 2>/dev/null || true)
fi
[ -n "$H29K_VER" ] || H29K_VER="LEDE-H29K-FM350GL-$(date +%Y.%m.%d)"
H29K_REV=$(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || echo "unknown")
cat <<EOF > package/base-files/files/etc/h29k_version
H29K_REPO="playboygo/H29K-LEDE-FM350GL"
H29K_VERSION="${H29K_VER}"
H29K_COMMIT="${H29K_REV}"
H29K_BUILD_DATE="$(date +%Y-%m-%d)"
EOF

echo "=== [4/9] 写入 5G BBR / 缓冲区 sysctl 与开机 rc.local 兜底 ==="
if ! grep -q "FM350-GL 5G" package/base-files/files/etc/sysctl.conf; then
cat <<'EOF' >> package/base-files/files/etc/sysctl.conf
net.netfilter.nf_conntrack_max=65535

# FM350-GL 5G high-throughput & BBR tuning (also accelerates OpenClash local proxy)
net.core.default_qdisc=fq_codel
net.ipv4.tcp_congestion_control=bbr
net.core.rmem_max=16777216
net.core.wmem_max=16777216
net.ipv4.tcp_rmem=4096 87380 16777216
net.ipv4.tcp_wmem=4096 65536 16777216
net.core.netdev_max_backlog=8192
net.ipv4.tcp_fastopen=3
EOF
fi

if ! grep -q "0e8d" package/base-files/files/etc/rc.local; then
cat <<'EOF' > package/base-files/files/etc/rc.local
# Put your custom commands here that should be executed once
# the system init finished. By default this file does nothing.

# Ensure Fibocom FM350-GL (0e8d:7126 / 0e8d:7127) never enters USB autosuspend
for dev in /sys/bus/usb/devices/*; do
	[ -r "$dev/idVendor" ] && [ -r "$dev/idProduct" ] || continue
	vid=$(cat "$dev/idVendor" 2>/dev/null)
	pid=$(cat "$dev/idProduct" 2>/dev/null)
	if [ "$vid" = "0e8d" ] && { [ "$pid" = "7126" ] || [ "$pid" = "7127" ]; }; then
		echo on > "$dev/power/control" 2>/dev/null
		echo -1 > "$dev/power/autosuspend_delay_ms" 2>/dev/null
	fi
done

# Ensure 4-core RPS is active for 5G USB/WWAN interfaces present at boot
echo 32768 > /proc/sys/net/core/rps_sock_flow_entries 2>/dev/null
for iface in /sys/class/net/usb* /sys/class/net/wwan* /sys/class/net/eth*; do
	[ -d "$iface/queues" ] || continue
	for q in "$iface"/queues/rx-*/rps_cpus; do
		[ -e "$q" ] && echo f > "$q" 2>/dev/null
	done
	for q in "$iface"/queues/rx-*/rps_flow_cnt; do
		[ -e "$q" ] && echo 4096 > "$q" 2>/dev/null
	done
done

# Enable NIC hardware offload (checksum / GSO / GRO / TSO) where supported by RK3528 GMAC & USB3
if command -v ethtool >/dev/null 2>&1; then
	for nic in eth0 eth1 usb0; do
		[ -d "/sys/class/net/$nic" ] || continue
		ethtool -K "$nic" rx on tx on sg on tso on gso on gro on 2>/dev/null || true
	done
fi

# Safe fallback SMP IRQ pinning for RK3528 (eth0 -> CPU2, xhci-hcd -> CPU3)
for irq in $(awk -F: '/eth0$/ {gsub(/ /, "", $1); print $1}' /proc/interrupts 2>/dev/null); do
	[ -w "/proc/irq/$irq/smp_affinity" ] && echo 4 > "/proc/irq/$irq/smp_affinity" 2>/dev/null
done
for irq in $(awk -F: '/xhci-hcd:usb[0-9]+$/ {gsub(/ /, "", $1); print $1}' /proc/interrupts 2>/dev/null); do
	[ -w "/proc/irq/$irq/smp_affinity" ] && echo 8 > "/proc/irq/$irq/smp_affinity" 2>/dev/null
done

exit 0
EOF
fi

echo "=== [5/9] 修复 H29K 四核 SMP 中断绑核（含空 IRQ 保护与按接口过滤）与原厂 hinlink,h29k 升级兼容 ==="
SMP_SCRIPT="target/linux/rockchip/armv8/base-files/etc/hotplug.d/net/40-net-smp-affinity"
if [ -f "$SMP_SCRIPT" ]; then
	# Guard against writing to /proc/irq//smp_affinity when IRQ is not yet registered
	sed -i 's|^\techo "\${core_mask}" > /proc/irq/\${irq}/smp_affinity$|\t[ -n "${irq}" ] \&\& [ -w "/proc/irq/${irq}/smp_affinity" ] \&\& echo "${core_mask}" > "/proc/irq/${irq}/smp_affinity"|' "$SMP_SCRIPT"
	# Replace or insert per-interface scoped H29K entry so unrelated interfaces never stall hotplug
	sed -i '/^hinlink,opc-h29k)/,/^\t;;/d' "$SMP_SCRIPT"
	sed -i '/widora,mangopi-m28c)/i\hinlink,opc-h29k)\n\tcase "$INTERFACE" in\n\t\teth0) set_interface_core 4 "eth0" ;;\n\t\tusb0|eth1) set_interface_core 8 "$INTERFACE" "xhci-hcd:usb[0-9]+" ;;\n\tesac\n\t;;' "$SMP_SCRIPT"
fi

# Add hinlink,h29k to SUPPORTED_DEVICES so sysupgrade from vendor firmware works cleanly
ARMV8_MK="target/linux/rockchip/image/armv8.mk"
if [ -f "$ARMV8_MK" ] && ! grep -q "SUPPORTED_DEVICES += hinlink,h29k" "$ARMV8_MK"; then
	sed -i '/define Device\/hinlink_opc-h29k/,/endef/ {
		/DEVICE_MODEL := OPC-H29K/a\  SUPPORTED_DEVICES += hinlink,h29k
	}' "$ARMV8_MK"
fi

echo "=== [6/9] 优化 QModem 默认配置与 FM350-GL-00 (F27) UI / TTL 兼容 ==="
QMODEM_DIR="feeds/qmodem/application/qmodem/files/usr/share/qmodem"
if ! grep -q "FM350: no IPv4 lease" "$QMODEM_DIR/modem_dial.sh"; then
	patch --batch --forward -d "$QMODEM_DIR" -p1 < "$REPO_ROOT/Scripts/fm350-ip.patch" || exit 1
elif grep -q '\[ "\$apn" = "auto" \] || \[ -z "\$apn" \] && apn="cbnet"' "$QMODEM_DIR/modem_dial.sh"; then
	sed -i 's#\[ "\$apn" = "auto" \] || \[ -z "\$apn" \] && apn="cbnet"#[ "$apn" = "auto" ] \&\& apn=""#' "$QMODEM_DIR/modem_dial.sh"
fi
# FM350-GL (F27) in USB RNDIS mode binds data plane to CID 3 (CID 0 stays rx_packets=0)
MODEM_JSON="$QMODEM_DIR/modem_support.json"
if [ -f "$MODEM_JSON" ]; then
	jq '
		.modem_support.usb |= with_entries(
			if (.key | test("^(fm350|rw350)")) and .value.platform == "mediatek" and .value.data_interface == "usb" then
				.value.pdp_index = "3"
			else . end
		)
	' "$MODEM_JSON" > "${MODEM_JSON}.tmp" && mv "${MODEM_JSON}.tmp" "$MODEM_JSON"
fi
QMODEM_CFG="feeds/qmodem/application/qmodem/files/etc/config/qmodem"
if [ -f "$QMODEM_CFG" ]; then
	sed -i "s/option try_preset_pcie \"1\"/option try_preset_pcie \"0\"/" "$QMODEM_CFG"
	sed -i "s/option enable_pcie_scan '1'/option enable_pcie_scan '0'/" "$QMODEM_CFG"
	sed -i "s/option hotplug_add_delay '8'/option hotplug_add_delay '6'/" "$QMODEM_CFG"
fi

# Decouple luci-app-qmodem-ttl from legacy Lua luci-app-qmodem so it works with luci-app-qmodem-next
TTL_MK="feeds/qmodem/luci/luci-app-qmodem-ttl/Makefile"
if [ -f "$TTL_MK" ]; then
	sed -i 's/^LUCI_DEPENDS:=+luci-app-qmodem$/LUCI_DEPENDS:=+qmodem +luci-compat +iptables-mod-ipopt/' "$TTL_MK"
	rm -rf tmp/.packageinfo tmp/info/.packageinfo-feeds_qmodem*
fi

# Patch fibocom.mediatek quick AT presets in at_commands_zh.json for FM350-GL-00 (F27, PDP=0)
AT_ZH="feeds/qmodem/application/qmodem/files/usr/share/qmodem/at_commands_zh.json"
if [ -f "$AT_ZH" ] && [ -f "$REPO_ROOT/Files/qmodem/fm350gl_at_commands_zh.json" ]; then
	jq --slurpfile fm350 "$REPO_ROOT/Files/qmodem/fm350gl_at_commands_zh.json" \
		'.fibocom.mediatek = $fm350[0]' "$AT_ZH" > "${AT_ZH}.tmp" && mv "${AT_ZH}.tmp" "$AT_ZH"
fi

echo "=== [7/9] 注入 H29K Obsidian UI 皮肤、MaoFan FM350-GL 专项适配与 QModem Next 样式 ==="
MAOFAN_SNAP="package/maofan/maofan-data/root/usr/share/maofan/snapshot.uc"
if [ -f "$MAOFAN_SNAP" ]; then
	sed -i "s/match(dev, \/\^(usb4g|wwan|rmnet|qmi|ccmni)\/)/match(dev, \/\^(usb[0-9]+|usb4g|wwan|rmnet|qmi|ccmni)\/)/g" "$MAOFAN_SNAP"
	sed -i "s/dname == 'sierra')/dname == 'sierra' || dname == 'rndis_host')/g" "$MAOFAN_SNAP"
	sed -i "s/match(nname, \/\^(wwan|rmnet|qmi|ccmni|usb4g)\/)/match(nname, \/\^(wwan|rmnet|qmi|ccmni|usb4g|usb[0-9]+)\/)/g" "$MAOFAN_SNAP"
fi

ARGON_CSS="feeds/luci/themes/luci-theme-argon/htdocs/luci-static/argon/css/cascade.css"
if [ -f "$ARGON_CSS" ] && [ -f "$REPO_ROOT/Files/theme/h29k-ui.css" ] && ! grep -q "H29K Obsidian / Cyber-Glass" "$ARGON_CSS"; then
	printf "\n" >> "$ARGON_CSS"
	cat "$REPO_ROOT/Files/theme/h29k-ui.css" >> "$ARGON_CSS"
fi

QMODEM_CSS="feeds/qmodem/luci/luci-app-qmodem-next/htdocs/luci-static/resources/qmodem/qmodem-next.css"
if [ -f "$QMODEM_CSS" ] && [ -f "$REPO_ROOT/Files/qmodem/qmodem-next-custom.css" ] && ! grep -q "H29K" "$QMODEM_CSS"; then
	cat "$REPO_ROOT/Files/qmodem/qmodem-next-custom.css" >> "$QMODEM_CSS"
fi

echo "=== [8/9] 预置 OpenClash ARM64 Mihomo (clash_meta) 核心（支持 Token 防限流与 ELF 校验） ==="
OC_CORE_DIR="feeds/luci/applications/luci-app-openclash/root/etc/openclash/core"
if [ -d "feeds/luci/applications/luci-app-openclash/root/etc/openclash" ]; then
	mkdir -p "$OC_CORE_DIR"
	if [ -s "$OC_CORE_DIR/clash_meta" ] && file "$OC_CORE_DIR/clash_meta" 2>/dev/null | grep -q "ARM aarch64"; then
		echo "Existing valid ARM64 clash_meta found, keeping it."
	else
		AUTH_ARGS=()
		[ -n "${GITHUB_TOKEN:-}" ] && AUTH_ARGS=(-H "Authorization: Bearer ${GITHUB_TOKEN}")
		CORE_URL=$(curl -fsSL "${AUTH_ARGS[@]}" https://api.github.com/repos/MetaCubeX/mihomo/releases/latest \
			| jq -r '.assets[] | select(.name | test("^mihomo-linux-arm64-v.*\\.gz$")) | .browser_download_url' \
			| grep -v 'compatible\|go12' | head -n 1 || true)
		if [ -n "$CORE_URL" ]; then
			echo "Downloading Mihomo ARM64 core: $CORE_URL"
			curl -fsSL "${AUTH_ARGS[@]}" "$CORE_URL" | gunzip > "${OC_CORE_DIR}/clash_meta.tmp"
			if [ -s "${OC_CORE_DIR}/clash_meta.tmp" ] && head -c 4 "${OC_CORE_DIR}/clash_meta.tmp" | grep -q $'\x7fELF'; then
				mv "${OC_CORE_DIR}/clash_meta.tmp" "$OC_CORE_DIR/clash_meta"
				chmod 0755 "$OC_CORE_DIR/clash_meta"
				ls -lh "$OC_CORE_DIR/clash_meta"
			else
				rm -f "${OC_CORE_DIR}/clash_meta.tmp"
				echo "WARNING: Downloaded Mihomo core failed ELF validation; skipping."
			fi
		else
			echo "WARNING: Failed to resolve Mihomo ARM64 download URL; skipping pre-bundled core."
		fi
	fi
fi

echo "=== [9/9] 检查完成 ==="
echo "========================="
echo " H29K + FM350-GL 专项硬件适配与全功能 UI 优化完成"
echo "========================="
