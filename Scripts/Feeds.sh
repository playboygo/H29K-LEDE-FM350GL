#!/bin/bash
# OpenWrt / LEDE DIY script part 1 (Before Update feeds)
set -e

# Add QModem feed (FUjr/QModem main branch with FM350-GL PDP=0 & QModem Next UI support)
if ! grep -q "FUjr/QModem" feeds.conf.default; then
	echo 'src-git qmodem https://github.com/FUjr/QModem.git;main' >> feeds.conf.default
fi
