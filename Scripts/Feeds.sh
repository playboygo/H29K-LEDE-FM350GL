#!/bin/bash
# OpenWrt / LEDE DIY script part 1 (Before Update feeds)
set -e

# Add QModem feed (FUjr/QModem main branch with FM350-GL PDP=0 & QModem Next UI support)
if ! grep -q "FUjr/QModem" feeds.conf.default; then
	echo 'src-git qmodem https://github.com/FUjr/QModem.git;main' >> feeds.conf.default
fi

# Integrate MaoFan (猫点饭) modern theme & home-network dashboard
rm -rf package/maofan /tmp/luci-theme-maofan-src
git clone --depth 1 https://github.com/huladabang/luci-theme-maofan.git /tmp/luci-theme-maofan-src
mkdir -p package/maofan
cp -a /tmp/luci-theme-maofan-src/packages/. package/maofan/
rm -rf /tmp/luci-theme-maofan-src

# Integrate Oray PgyVPN (蒲公英异地组网) LuCI UI (paired with LEDE's pgyvpn core)
rm -rf package/openoray /tmp/openoray-src
git clone --depth 1 https://github.com/OrayOS/OpenOray.git /tmp/openoray-src
mkdir -p package/openoray
cp -a /tmp/openoray-src/luci-app-pgyvpn package/openoray/
rm -rf /tmp/openoray-src
