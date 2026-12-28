'use strict';
'require view';
'require rpc';
'require poll';
'require ui';

var callH29kStatus = rpc.declare({
	object: 'h29k_panel',
	method: 'status',
	expect: {}
});

var callResetModem = rpc.declare({
	object: 'h29k_panel',
	method: 'reset_modem',
	expect: {}
});

var callQosInfo = rpc.declare({
	object: 'h29k_panel',
	method: 'qos_info',
	expect: {}
});

function fmtAmbr(kbps) {
	var k = Number(kbps) || 0;
	if (k <= 0) return '未返回';
	if (k >= 1000000) return (k / 1000000).toFixed(2).replace(/\.00$/, '') + ' Gbps (' + k + ' kbps)';
	if (k >= 1000) return (k / 1000).toFixed(0) + ' Mbps';
	return k + ' kbps';
}

function describeQci(qci) {
	var q = String(qci || '').trim();
	if (!q) return { text: '未获取', cls: '' };
	var map = {
		'5': { text: 'QCI / 5QI 5 · IMS 信令', cls: 'is-info' },
		'6': { text: 'QCI / 5QI 6 · 黄金 VIP 最高优先', cls: 'is-on' },
		'7': { text: 'QCI / 5QI 7 · 高优先级', cls: 'is-on' },
		'8': { text: 'QCI / 5QI 8 · 优享 / 中高优先', cls: 'is-info' },
		'9': { text: 'QCI / 5QI 9 · 普通默认等级', cls: '' }
	};
	return map[q] || { text: 'QCI / 5QI ' + q, cls: 'is-info' };
}

function describeAct(act) {
	var map = {
		'7': '4G LTE',
		'11': '5G NR (SA)',
		'12': '5G NR (SA)',
		'13': '5G NSA (EN-DC)'
	};
	return map[String(act || '')] || '';
}

function fmtBytes(bytes) {
	var b = Number(bytes) || 0;
	if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
	if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
	if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
	return b + ' B';
}

function fmtSpeed(bytesPerSec) {
	var bps = (Number(bytesPerSec) || 0) * 8;
	if (bps >= 1000000000) return (bps / 1000000000).toFixed(2) + ' Gbps';
	if (bps >= 1000000) return (bps / 1000000).toFixed(1) + ' Mbps';
	if (bps >= 1000) return (bps / 1000).toFixed(0) + ' Kbps';
	return Math.max(0, Math.round(bps)) + ' bps';
}

function fmtUptime(sec) {
	var s = Number(sec) || 0;
	var d = Math.floor(s / 86400);
	var h = Math.floor((s % 86400) / 3600);
	var m = Math.floor((s % 3600) / 60);
	if (d > 0) return d + '天 ' + h + '小时 ' + m + '分';
	if (h > 0) return h + '小时 ' + m + '分';
	return m + '分钟';
}

function svgIcon(pathD) {
	var ns = 'http://www.w3.org/2000/svg';
	var svg = document.createElementNS(ns, 'svg');
	svg.setAttribute('class', 'h29k-ico');
	svg.setAttribute('viewBox', '0 0 24 24');
	var p = document.createElementNS(ns, 'path');
	p.setAttribute('d', pathD);
	svg.appendChild(p);
	return svg;
}

function copyText(text, label) {
	if (!text || text === '-' || text === '未获取') return;
	var done = function() {
		ui.addNotification(null, E('p', label + ' 已复制：' + text), 'info');
	};
	if (navigator.clipboard && window.isSecureContext) {
		navigator.clipboard.writeText(text).then(done).catch(function() {});
	} else {
		var ta = document.createElement('textarea');
		ta.value = text;
		ta.style.position = 'fixed';
		ta.style.opacity = '0';
		document.body.appendChild(ta);
		ta.select();
		try { document.execCommand('copy'); done(); } catch (e) {}
		document.body.removeChild(ta);
	}
}

return view.extend({
	_prevSample: null,
	_rxHist: [],
	_txHist: [],

	load: function() {
		return callH29kStatus().catch(function() { return {}; });
	},

	_renderSparkline: function() {
		var svg = document.getElementById('h29k-spark-svg');
		if (!svg) return;
		var maxPts = 30;
		var rx = this._rxHist;
		var tx = this._txHist;
		var peak = 125000; /* 1 Mbps baseline scale */
		for (var i = 0; i < rx.length; i++) {
			if (rx[i] > peak) peak = rx[i];
			if (tx[i] > peak) peak = tx[i];
		}
		peak = peak * 1.15;

		var w = 600, h = 96;
		var buildPath = function(arr, fill) {
			if (!arr.length) return '';
			var step = w / Math.max(1, maxPts - 1);
			var offset = maxPts - arr.length;
			var pts = [];
			for (var j = 0; j < arr.length; j++) {
				var x = ((offset + j) * step).toFixed(1);
				var y = (h - 6 - (arr[j] / peak) * (h - 14)).toFixed(1);
				pts.push(x + ',' + y);
			}
			var d = 'M' + pts.join(' L');
			if (fill) {
				var firstX = (offset * step).toFixed(1);
				var lastX = ((offset + arr.length - 1) * step).toFixed(1);
				d += ' L' + lastX + ',' + h + ' L' + firstX + ',' + h + ' Z';
			}
			return d;
		};

		var setD = function(id, d) {
			var el = document.getElementById(id);
			if (el) el.setAttribute('d', d);
		};
		setD('h29k-rx-area', buildPath(rx, true));
		setD('h29k-rx-line', buildPath(rx, false));
		setD('h29k-tx-line', buildPath(tx, false));
	},

	_updateDom: function(data) {
		if (!data) return;

		var now = Date.now();
		var rxSpeed = 0, txSpeed = 0;
		var curRx = Number(data.wwan_rx_bytes) || 0;
		var curTx = Number(data.wwan_tx_bytes) || 0;

		if (this._prevSample && (now - this._prevSample.ts) > 500) {
			var dt = (now - this._prevSample.ts) / 1000;
			rxSpeed = Math.max(0, (curRx - this._prevSample.rx) / dt);
			txSpeed = Math.max(0, (curTx - this._prevSample.tx) / dt);
		}
		this._prevSample = { ts: now, rx: curRx, tx: curTx };

		this._rxHist.push(rxSpeed);
		this._txHist.push(txSpeed);
		if (this._rxHist.length > 30) this._rxHist.shift();
		if (this._txHist.length > 30) this._txHist.shift();
		this._renderSparkline();

		var setText = function(id, val) {
			var el = document.getElementById(id);
			if (el) el.textContent = val;
		};

		var online = (data.wwan_state === 'up' || data.wwan_state === 'unknown') && (data.wwan_ipv4 || data.wwan_ipv6);
		var badge = document.getElementById('h29k-link-badge');
		if (badge) {
			badge.className = 'h29k-badge ' + (online ? 'is-ok' : 'is-off');
			badge.innerHTML = '';
			badge.appendChild(E('span', { 'class': 'h29k-dot' }));
			badge.appendChild(document.createTextNode(online ? ('5G 在线 · ' + (data.wwan_if || 'usb0')) : '5G 未拨号'));
		}

		setText('h29k-rx-speed', fmtSpeed(rxSpeed));
		setText('h29k-tx-speed', fmtSpeed(txSpeed));
		setText('h29k-ipv4', data.wwan_ipv4 || '未获取');
		setText('h29k-ipv6', data.wwan_ipv6 ? data.wwan_ipv6.replace(/\/\d+$/, '') : '未获取');
		setText('h29k-total-traffic', '↓ ' + fmtBytes(curRx) + '  ·  ↑ ' + fmtBytes(curTx));

		var tempNum = parseFloat(data.temp_c) || 0;
		var tempEl = document.getElementById('h29k-temp');
		if (tempEl) {
			tempEl.textContent = tempNum.toFixed(1) + ' °C';
			tempEl.className = 'h29k-big-num ' + (tempNum >= 75 ? 'is-danger' : (tempNum >= 60 ? 'is-warn' : 'is-ok'));
		}
		var tempBar = document.getElementById('h29k-temp-bar');
		if (tempBar) {
			tempBar.style.width = Math.min(100, Math.max(8, Math.round(tempNum))) + '%';
			tempBar.className = 'h29k-bar-fill ' + (tempNum >= 75 ? 'is-danger' : (tempNum >= 60 ? 'is-warn' : ''));
		}
		setText('h29k-load', data.load || '-');
		setText('h29k-uptime', fmtUptime(data.uptime));

		var memTotal = Number(data.mem_total_kb) || 1;
		var memUsed = Number(data.mem_used_kb) || 0;
		var memPct = Math.min(100, Math.round((memUsed / memTotal) * 100));
		setText('h29k-mem-text', Math.round(memUsed / 1024) + ' / ' + Math.round(memTotal / 1024) + ' MB (' + memPct + '%)');
		var memBar = document.getElementById('h29k-mem-bar');
		if (memBar) {
			memBar.style.width = memPct + '%';
			memBar.className = 'h29k-bar-fill ' + (memPct >= 85 ? 'is-danger' : (memPct >= 70 ? 'is-warn' : ''));
		}

		setText('h29k-disk-text', (data.disk_used_mb || 0) + ' / ' + (data.disk_total_mb || 0) + ' MB (' + (data.disk_pct || '0%') + ')');
		setText('h29k-ext-storage', (data.ext_storage_count || 0) > 0 ? ('已挂载 ' + data.ext_storage_count + ' 个外接盘') : '未插入 U 盘 / TF 卡');

		setText('h29k-modem-usb', data.modem_usb && data.modem_usb !== 'offline' ? ('FM350-GL (' + data.modem_usb + ')') : '未检测到模组');
		setText('h29k-modem-pwr', data.modem_power === 'on' ? '防休眠锁定 (ON)' : (data.modem_power || '未知'));
		setText('h29k-led-5g', Number(data.led_5g) > 0 ? '蓝灯点亮 (联动 usb0)' : '待机 / 闪烁');
		setText('h29k-clients', String(data.clients || 0) + ' 台在线');

		var svcs = data.services || {};
		['openclash', 'lucky', 'pgyvpn', 'uugamebooster', 'zerotier', 'tailscale', 'samba', 'ttyd', 'mwan3'].forEach(function(key) {
			var dot = document.getElementById('h29k-svc-' + key);
			if (dot) dot.className = 'h29k-tag ' + (svcs[key] ? 'is-on' : '');
		});
	},

	_handleResetModem: function() {
		ui.showModal('软复位 FM350-GL 5G 模组', [
			E('p', {}, '将重新绑定 FM350-GL USB 通道（如无响应则触发 H29K 硬件 rfkill-modem GPIO 复位），期间 5G 网络中断约 10–20 秒，不会重启路由器。确认继续？'),
			E('div', { 'class': 'right' }, [
				E('button', { 'class': 'btn', 'click': ui.hideModal }, '取消'),
				' ',
				E('button', {
					'class': 'btn cbi-button-negative important',
					'click': function() {
						ui.hideModal();
						ui.addNotification(null, E('p', '正在执行 FM350-GL 软复位，请稍候...'), 'info');
						callResetModem().then(function(res) {
							if (res && res.code === 0) {
								ui.addNotification(null, E('p', 'FM350-GL 软复位成功，模组正在重新注册 5G 网络。'), 'info');
							} else {
								ui.addNotification(null, E('p', '复位失败：' + ((res && res.message) || '未知错误')), 'warning');
							}
						}).catch(function(err) {
							ui.addNotification(null, E('p', '调用失败：' + err.message), 'danger');
						});
					}
				}, '确认复位')
			])
		]);
	},

	_refreshQos: function(showToast) {
		var btn = document.getElementById('h29k-qos-btn');
		if (btn) {
			btn.disabled = true;
			btn.textContent = '查询中...';
		}
		callQosInfo().then(function(res) {
			var setText = function(id, val) {
				var el = document.getElementById(id);
				if (el) el.textContent = val;
			};
			if (!res || !res.ok) {
				setText('h29k-qci-badge', (res && res.error) ? res.error : '查询失败');
				if (showToast) ui.addNotification(null, E('p', (res && res.error) || 'QCI/签约信息查询失败'), 'warning');
				return;
			}
			var qInfo = describeQci(res.qci);
			var qEl = document.getElementById('h29k-qci-badge');
			if (qEl) {
				qEl.textContent = qInfo.text;
				qEl.className = 'h29k-tag ' + qInfo.cls;
			}
			setText('h29k-dl-ambr', fmtAmbr(res.dl_ambr_kbps));
			setText('h29k-ul-ambr', fmtAmbr(res.ul_ambr_kbps));
			var actStr = describeAct(res.act);
			var opStr = [res.operator || '未知运营商', actStr].filter(Boolean).join(' · ');
			setText('h29k-operator', opStr);
			setText('h29k-apn', (res.apn || '未返回') + (res.cid !== '' ? (' (PDP ' + res.cid + ')') : ''));
			var rawEl = document.getElementById('h29k-qos-raw');
			if (rawEl) {
				rawEl.textContent = [res.raw_qos, res.raw_pdp].filter(Boolean).join('\n') || '无原始报文返回';
			}
			if (showToast) ui.addNotification(null, E('p', '已更新 5G QCI 等级与签约速率信息。'), 'info');
		}).catch(function(err) {
			if (showToast) ui.addNotification(null, E('p', '查询失败：' + err.message), 'danger');
		}).finally(function() {
			if (btn) {
				btn.disabled = false;
				btn.textContent = '查询 QCI / 签约信息';
			}
		});
	},

	render: function(data) {
		var self = this;

		if (!document.getElementById('h29k-panel-css')) {
			var link = document.createElement('link');
			link.id = 'h29k-panel-css';
			link.rel = 'stylesheet';
			link.href = L.resource('view/h29k/panel.css');
			document.head.appendChild(link);
		}

		var quickLinks = [
			{ title: '5G 模组管理', desc: 'QModem · 锁频/信号/短信', url: L.url('admin/modem/qmodem'), ico: 'M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01' },
			{ title: 'OpenClash', desc: 'Mihomo 核心 · 分流规则', url: L.url('admin/services/openclash'), ico: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5' },
			{ title: '蒲公英组网', desc: '贝锐 SD-WAN 异地互联', url: L.url('admin/services/pgyvpn'), ico: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8 12h8M12 8v8' },
			{ title: '网易 UU 远程开机', desc: 'UU 辅助开机 · 游戏加速', url: L.url('admin/services/uugamebooster'), ico: 'M18.36 6.64a9 9 0 1 1-12.73 0M12 2v10' },
			{ title: '设备流量统计', desc: 'nlbwmon · 查偷跑流量', url: L.url('admin/services/nlbw'), ico: 'M18 20V10M12 20V4M6 20v-6' },
			{ title: '月度流量汇总', desc: 'vnStat · 5G 套餐统计', url: L.url('admin/status/vnstat2'), ico: 'M3 3v18h18M7 16l4-4 4 4 5-6' },
			{ title: 'Lucky 公网工具', desc: 'IPv6 DDNS / 反代 / SSL', url: L.url('admin/services/lucky'), ico: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' },
			{ title: 'ZeroTier 组网', desc: '异地内网穿透访问', url: L.url('admin/vpn/zerotier'), ico: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' },
			{ title: '多线热备 MWAN3', desc: '宽带 + 5G 自动切换', url: L.url('admin/network/mwan3'), ico: 'M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5' },
			{ title: 'SQM 抗延迟', desc: 'CAKE 智能流控降抖动', url: L.url('admin/network/sqm'), ico: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z' },
			{ title: '网页终端 ttyd', desc: '浏览器直连 Shell / AT', url: L.url('admin/system/ttyd'), ico: 'M4 17l6-6-6-6M12 19h8' },
			{ title: '文件管理', desc: '在线浏览与上传配置', url: L.url('admin/system/filebrowser'), ico: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z' },
			{ title: 'Samba4 轻 NAS', desc: 'U 盘 / TF 卡局域网共享', url: L.url('admin/nas/samba4'), ico: 'M2 12h20M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z' },
			{ title: 'UPnP 端口映射', desc: '自动 UPnP / NAT-PMP', url: L.url('admin/services/upnp'), ico: 'M8 17l4 4 4-4M12 12v9M20.88 18.09A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.29' },
			{ title: '断网守护 Watchcat', desc: '掉线自动重拨与自愈', url: L.url('admin/services/watchcat'), ico: 'M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' },
			{ title: 'MaoFan 仪表盘', desc: '连接流向图 / STUN NAT', url: L.url('admin/dashboard'), ico: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }
		];

		var ns = 'http://www.w3.org/2000/svg';
		var sparkSvg = document.createElementNS(ns, 'svg');
		sparkSvg.setAttribute('id', 'h29k-spark-svg');
		sparkSvg.setAttribute('class', 'h29k-chart-svg');
		sparkSvg.setAttribute('viewBox', '0 0 600 96');
		sparkSvg.setAttribute('preserveAspectRatio', 'none');

		var rxArea = document.createElementNS(ns, 'path');
		rxArea.setAttribute('id', 'h29k-rx-area');
		rxArea.setAttribute('fill', 'var(--h29k-down)');
		rxArea.setAttribute('fill-opacity', '0.12');

		var rxLine = document.createElementNS(ns, 'path');
		rxLine.setAttribute('id', 'h29k-rx-line');
		rxLine.setAttribute('fill', 'none');
		rxLine.setAttribute('stroke', 'var(--h29k-down)');
		rxLine.setAttribute('stroke-width', '2.2');
		rxLine.setAttribute('stroke-linejoin', 'round');

		var txLine = document.createElementNS(ns, 'path');
		txLine.setAttribute('id', 'h29k-tx-line');
		txLine.setAttribute('fill', 'none');
		txLine.setAttribute('stroke', 'var(--h29k-up)');
		txLine.setAttribute('stroke-width', '2');
		txLine.setAttribute('stroke-dasharray', '4 3');
		txLine.setAttribute('stroke-linejoin', 'round');

		sparkSvg.appendChild(rxArea);
		sparkSvg.appendChild(rxLine);
		sparkSvg.appendChild(txLine);

		var viewNode = E('div', { 'class': 'h29k-cockpit' }, [
			/* Top Bar */
			E('div', { 'class': 'h29k-top' }, [
				E('div', { 'class': 'h29k-top-left' }, [
					E('h2', { 'class': 'h29k-title' }, 'H29K 5G 控制台'),
					E('span', { 'id': 'h29k-link-badge', 'class': 'h29k-badge is-off' }, '检测中...'),
					E('span', { 'class': 'h29k-badge is-info' }, 'RK3528 · FM350-GL-00')
				]),
				E('div', { 'class': 'h29k-top-actions' }, [
					E('button', {
						'class': 'h29k-btn',
						'click': function() { self._handleResetModem(); }
					}, [
						svgIcon('M23 4v6h-6M20.49 15a9 9 0 1 1-2.12-9.36L23 10'),
						'软复位 5G 模组'
					]),
					E('a', {
						'class': 'h29k-btn is-primary',
						'href': L.url('admin/modem/qmodem')
					}, [
						svgIcon('M5 12.55a11 11 0 0 1 14.08 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01'),
						'进入 QModem'
					])
				])
			]),

			/* Row 1: Live 5G Speed Curve + IP/Address Card */
			E('div', { 'class': 'h29k-main-split' }, [
				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-speed-header' }, [
						E('div', { 'class': 'h29k-speed-pair' }, [
							E('div', { 'class': 'h29k-speed-item' }, [
								E('span', { 'class': 'h29k-speed-label' }, [
									E('span', { 'class': 'h29k-legend-dot is-down' }),
									'5G 实时下行'
								]),
								E('span', { 'id': 'h29k-rx-speed', 'class': 'h29k-speed-val is-down' }, '0 bps')
							]),
							E('div', { 'class': 'h29k-speed-item' }, [
								E('span', { 'class': 'h29k-speed-label' }, [
									E('span', { 'class': 'h29k-legend-dot is-up' }),
									'5G 实时上行'
								]),
								E('span', { 'id': 'h29k-tx-speed', 'class': 'h29k-speed-val is-up' }, '0 bps')
							])
						]),
						E('span', { 'id': 'h29k-total-traffic', 'class': 'h29k-badge is-info' }, '↓ 0 B · ↑ 0 B')
					]),
					E('div', { 'class': 'h29k-chart-box' }, [ sparkSvg ])
				]),

				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-card-title' }, [
						E('span', { 'class': 'h29k-card-title-left' }, [
							svgIcon('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20'),
							'5G 网络地址与加速'
						]),
						E('span', { 'class': 'h29k-tag is-on' }, 'NAT1 · BBR')
					]),
					E('div', { 'class': 'h29k-info-list' }, [
						E('div', { 'class': 'h29k-info-row' }, [
							E('span', { 'class': 'h29k-info-key' }, 'IPv4 地址'),
							E('span', {
								'id': 'h29k-ipv4',
								'class': 'h29k-info-val h29k-copyable',
								'title': '点击复制',
								'click': function(ev) { copyText(ev.target.textContent, 'IPv4'); }
							}, '-')
						]),
						E('div', { 'class': 'h29k-info-row' }, [
							E('span', { 'class': 'h29k-info-key' }, '公网 IPv6'),
							E('span', {
								'id': 'h29k-ipv6',
								'class': 'h29k-info-val h29k-copyable',
								'title': '点击复制',
								'click': function(ev) { copyText(ev.target.textContent, 'IPv6'); }
							}, '-')
						]),
						E('div', { 'class': 'h29k-info-row' }, [
							E('span', { 'class': 'h29k-info-key' }, '硬件加速'),
							E('span', { 'class': 'h29k-info-val' }, 'SMP绑核 · RPS · ARMv8 CE · UPnP')
						])
					])
				])
			]),

			/* Row 1.5: 5G QCI / 5QI & Subscription AMBR Card */
			E('div', { 'class': 'h29k-card' }, [
				E('div', { 'class': 'h29k-card-title' }, [
					E('span', { 'class': 'h29k-card-title-left' }, [
						svgIcon('M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'),
						'5G QCI / 5QI 优先级与套餐签约速率 (AMBR)'
					]),
					E('div', { 'style': 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [
						E('span', { 'id': 'h29k-qci-badge', 'class': 'h29k-tag' }, '读取中...'),
						E('button', {
							'id': 'h29k-qos-btn',
							'class': 'h29k-btn',
							'style': 'padding:4px 11px;font-size:12px',
							'click': function() { self._refreshQos(true); }
						}, '查询 QCI / 签约信息')
					])
				]),
				E('div', { 'class': 'h29k-grid-4' }, [
					E('div', { 'class': 'h29k-info-row' }, [
						E('span', { 'class': 'h29k-info-key' }, '签约下行 (DL-AMBR)'),
						E('span', { 'id': 'h29k-dl-ambr', 'class': 'h29k-info-val', 'style': 'color:var(--h29k-down)' }, '-')
					]),
					E('div', { 'class': 'h29k-info-row' }, [
						E('span', { 'class': 'h29k-info-key' }, '签约上行 (UL-AMBR)'),
						E('span', { 'id': 'h29k-ul-ambr', 'class': 'h29k-info-val', 'style': 'color:var(--h29k-up)' }, '-')
					]),
					E('div', { 'class': 'h29k-info-row' }, [
						E('span', { 'class': 'h29k-info-key' }, '运营商 / 制式'),
						E('span', { 'id': 'h29k-operator', 'class': 'h29k-info-val' }, '-')
					]),
					E('div', { 'class': 'h29k-info-row' }, [
						E('span', { 'class': 'h29k-info-key' }, '接入点 (APN / PDP)'),
						E('span', { 'id': 'h29k-apn', 'class': 'h29k-info-val' }, '-')
					])
				]),
				E('details', { 'style': 'font-size:12px;color:var(--h29k-muted)' }, [
					E('summary', { 'style': 'cursor:pointer;user-select:none' }, '查看原始 AT 签约报文 (AT+CGEQOSRDP / AT+CGCONTRDP)'),
					E('pre', {
						'id': 'h29k-qos-raw',
						'style': 'margin:8px 0 0;padding:10px 12px;border-radius:10px;background:var(--h29k-subtle);border:1px solid var(--h29k-border);overflow-x:auto;font-size:11.5px;line-height:1.45;color:var(--h29k-ink)'
					}, '点击“查询 QCI / 签约信息”获取原始报文')
				])
			]),

			/* Row 2: 4-Column Telemetry */
			E('div', { 'class': 'h29k-grid-4' }, [
				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-card-title' }, [
						E('span', { 'class': 'h29k-card-title-left' }, [
							svgIcon('M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z'),
							'RK3528 核心温度'
						])
					]),
					E('div', { 'id': 'h29k-temp', 'class': 'h29k-big-num' }, '-- °C'),
					E('div', { 'class': 'h29k-bar-track' }, [
						E('div', { 'id': 'h29k-temp-bar', 'class': 'h29k-bar-fill', 'style': 'width:20%' })
					]),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, '系统负载'), E('span', { 'id': 'h29k-load' }, '-') ]),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, '运行时间'), E('span', { 'id': 'h29k-uptime' }, '-') ])
				]),

				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-card-title' }, [
						E('span', { 'class': 'h29k-card-title-left' }, [
							svgIcon('M4 6h16v12H4zM8 2v4M16 2v4M8 18v4M16 18v4'),
							'内存与存储'
						])
					]),
					E('div', { 'id': 'h29k-mem-text', 'class': 'h29k-info-val', 'style': 'text-align:left;font-size:16px' }, '-'),
					E('div', { 'class': 'h29k-bar-track' }, [
						E('div', { 'id': 'h29k-mem-bar', 'class': 'h29k-bar-fill', 'style': 'width:0%' })
					]),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, '系统空间'), E('span', { 'id': 'h29k-disk-text' }, '-') ]),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, '外接存储'), E('span', { 'id': 'h29k-ext-storage' }, '-') ])
				]),

				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-card-title' }, [
						E('span', { 'class': 'h29k-card-title-left' }, [
							svgIcon('M5 12.55a11 11 0 0 1 14.08 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01'),
							'FM350-GL 硬件链路'
						])
					]),
					E('div', { 'id': 'h29k-modem-usb', 'class': 'h29k-info-val', 'style': 'text-align:left;font-size:15px' }, '-'),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, 'USB 电源'), E('span', { 'id': 'h29k-modem-pwr' }, '-') ]),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, '5G 指示灯'), E('span', { 'id': 'h29k-led-5g' }, '-') ])
				]),

				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-card-title' }, [
						E('span', { 'class': 'h29k-card-title-left' }, [
							svgIcon('M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'),
							'在线终端与服务'
						])
					]),
					E('div', { 'id': 'h29k-clients', 'class': 'h29k-big-num' }, '0 台在线'),
					E('div', { 'class': 'h29k-tags' }, [
						E('span', { 'id': 'h29k-svc-openclash', 'class': 'h29k-tag' }, 'OpenClash'),
						E('span', { 'id': 'h29k-svc-lucky', 'class': 'h29k-tag' }, 'Lucky'),
						E('span', { 'id': 'h29k-svc-pgyvpn', 'class': 'h29k-tag' }, '蒲公英'),
						E('span', { 'id': 'h29k-svc-uugamebooster', 'class': 'h29k-tag' }, '网易UU'),
						E('span', { 'id': 'h29k-svc-zerotier', 'class': 'h29k-tag' }, 'ZeroTier'),
						E('span', { 'id': 'h29k-svc-tailscale', 'class': 'h29k-tag' }, 'Tailscale'),
						E('span', { 'id': 'h29k-svc-samba', 'class': 'h29k-tag' }, 'Samba4'),
						E('span', { 'id': 'h29k-svc-ttyd', 'class': 'h29k-tag' }, 'ttyd'),
						E('span', { 'id': 'h29k-svc-mwan3', 'class': 'h29k-tag' }, 'MWAN3')
					])
				])
			]),

			/* Quick Launch Deck */
			E('div', { 'class': 'h29k-section-head' }, '常用功能直达'),
			E('div', { 'class': 'h29k-quick-grid' }, quickLinks.map(function(item) {
				return E('a', { 'class': 'h29k-quick-item', 'href': item.url }, [
					E('div', { 'class': 'h29k-quick-icon' }, [ svgIcon(item.ico) ]),
					E('div', { 'class': 'h29k-quick-body' }, [
						E('div', { 'class': 'h29k-quick-name' }, item.title),
						E('div', { 'class': 'h29k-quick-sub' }, item.desc)
					])
				]);
			}))
		]);

		requestAnimationFrame(function() {
			self._updateDom(data);
			self._refreshQos(false);
		});

		poll.add(function() {
			return callH29kStatus().then(function(res) {
				self._updateDom(res);
			}).catch(function() {});
		}, 3);

		return viewNode;
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
