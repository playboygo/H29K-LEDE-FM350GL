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

var callRfInfo = rpc.declare({
	object: 'h29k_panel',
	method: 'rf_info',
	params: ['force'],
	expect: {}
});

var callEngineStatus = rpc.declare({
	object: 'h29k_panel',
	method: 'engine_status',
	expect: {}
});

var callHealthCheck = rpc.declare({
	object: 'h29k_panel',
	method: 'health_check',
	expect: {}
});

var callProbeMtu = rpc.declare({
	object: 'h29k_panel',
	method: 'probe_mtu',
	expect: {}
});

var callSetScene = rpc.declare({
	object: 'h29k_panel',
	method: 'set_scene',
	params: ['scene'],
	expect: {}
});

var callSaveEngine = rpc.declare({
	object: 'h29k_panel',
	method: 'save_engine',
	params: [
		'fcc_unlock', 'thermal_guard', 'thermal_limit', 'watchdog',
		'auto_mtu', 'custom_mtu', 'stealth_led', 'dns_accel',
		'autorate_mode', 'base_dl', 'min_dl', 'max_dl',
		'base_ul', 'min_ul', 'max_ul', 'max_delta_ms'
	],
	expect: {}
});

var callSetRfLock = rpc.declare({
	object: 'h29k_panel',
	method: 'set_rf_lock',
	params: ['action', 'rat', 'bands', 'cell_rat', 'pci', 'arfcn', 'band', 'scs'],
	expect: {}
});

var callOtaCheck = rpc.declare({
	object: 'h29k_panel',
	method: 'ota_check',
	params: ['force'],
	expect: {}
});

var callOtaStatus = rpc.declare({
	object: 'h29k_panel',
	method: 'ota_status',
	expect: {}
});

var callOtaUpgrade = rpc.declare({
	object: 'h29k_panel',
	method: 'ota_upgrade',
	params: ['keep_config'],
	expect: {}
});

var callOtaCancel = rpc.declare({
	object: 'h29k_panel',
	method: 'ota_cancel',
	expect: {}
});

var NR_BANDS = [
	{ b: '1', label: 'N1', note: '2.1G' },
	{ b: '3', label: 'N3', note: '1.8G' },
	{ b: '5', label: 'N5', note: '850M' },
	{ b: '8', label: 'N8', note: '900M' },
	{ b: '28', label: 'N28', note: '700M' },
	{ b: '41', label: 'N41', note: '2.6G' },
	{ b: '77', label: 'N77', note: '3.7G' },
	{ b: '78', label: 'N78', note: '3.5G' },
	{ b: '79', label: 'N79', note: '4.9G' }
];

var SCENES = [
	{ id: 'gaming', name: '电竞低延迟', desc: '双向 CAKE · 性能满血', ico: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z' },
	{ id: 'balanced', name: '智能均衡', desc: '上行 CAKE · 低开销', ico: 'M12 3v18M5 8l7-5 7 5M3 16l4-8 4 8M13 16l4-8 4 8' },
	{ id: 'turbo', name: '狂暴极速', desc: '关流控直通 · 2.0GHz', ico: 'M12 2c3 4 4 8 4 12l-4 4-4-4c0-4 1-8 4-12zM8 18l-2 4M16 18l2 4' },
	{ id: 'eco', name: '夜间静默', desc: '关灯免打扰 · 节能调度', ico: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' }
];

function sceneLabel(id) {
	for (var i = 0; i < SCENES.length; i++) {
		if (SCENES[i].id === id) return SCENES[i].name;
	}
	return id || '智能均衡';
}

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

function sigQuality(val, lo, hi) {
	var n = parseFloat(val);
	if (isNaN(n)) return { pct: 0, cls: '' };
	var pct = Math.max(4, Math.min(100, Math.round(((n - lo) / (hi - lo)) * 100)));
	var cls = pct >= 65 ? 'is-ok' : (pct >= 35 ? 'is-warn' : 'is-danger');
	return { pct: pct, cls: cls };
}

return view.extend({
	_prevSample: null,
	_rxHist: [],
	_txHist: [],
	_lastRf: null,

	load: function() {
		return Promise.all([
			callH29kStatus().catch(function() { return {}; }),
			callEngineStatus().catch(function() { return {}; })
		]);
	},

	_renderSparkline: function() {
		var svg = document.getElementById('h29k-spark-svg');
		if (!svg) return;
		var maxPts = 30;
		var rx = this._rxHist;
		var tx = this._txHist;
		var peak = 125000;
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

	_updateSceneHighlight: function(sceneId) {
		SCENES.forEach(function(sc) {
			var el = document.getElementById('h29k-scene-' + sc.id);
			if (el) {
				el.className = 'h29k-scene-card' + (sc.id === sceneId ? ' is-active' : '');
			}
		});
		var badge = document.getElementById('h29k-scene-badge');
		if (badge) badge.textContent = '模式 · ' + sceneLabel(sceneId);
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

		if (data.scene) this._updateSceneHighlight(data.scene);

		var cpuFreq = Number(data.cpu_freq_mhz) || 0;
		setText('h29k-cpu-badge', 'CPU ' + (cpuFreq > 0 ? cpuFreq + ' MHz' : '-') + ' · ' + (data.cpu_gov || '-'));

		setText('h29k-rx-speed', fmtSpeed(rxSpeed));
		setText('h29k-tx-speed', fmtSpeed(txSpeed));
		setText('h29k-ipv4', data.wwan_ipv4 || '未获取');
		setText('h29k-ipv6', data.wwan_ipv6 ? data.wwan_ipv6.replace(/\/\d+$/, '') : '未获取');
		setText('h29k-total-traffic', '↓ ' + fmtBytes(curRx) + '  ·  ↑ ' + fmtBytes(curTx));

		/* Adaptive CAKE & MTU telemetry strip */
		var arMode = data.autorate_mode || 'ul_only';
		var curDlM = Math.round((Number(data.cur_dl_kbps) || 0) / 1000);
		var curUlM = Math.round((Number(data.cur_ul_kbps) || 0) / 1000);
		var cakeTxt = 'CAKE：直通关闭';
		if (arMode === 'ul_only') cakeTxt = 'CAKE：下行直通 / 上行 ' + (curUlM > 0 ? curUlM + ' Mbps' : '自适应');
		else if (arMode === 'both') cakeTxt = 'CAKE：双向 ' + (curDlM > 0 ? curDlM : '-') + ' / ' + (curUlM > 0 ? curUlM : '-') + ' Mbps';
		if (arMode !== 'off' && !data.autorate_active) cakeTxt = 'CAKE：未生效，请检查接口和队列';
		setText('h29k-cake-status', cakeTxt);
		var baseRtt = parseFloat(data.base_rtt_ms) || 0;
		var deltaRtt = parseFloat(data.delta_rtt_ms) || 0;
		setText('h29k-rtt-status', baseRtt > 0 ? ('基线 ' + baseRtt.toFixed(1) + 'ms · Δ' + deltaRtt.toFixed(1) + 'ms') : '等待有效 RTT 样本');
		setText('h29k-mtu-status', 'MTU ' + ((Number(data.wwan_mtu) > 0) ? data.wwan_mtu : '-'));

		/* RK3528 + FM350-GL dual thermal */
		var tempNum = parseFloat(data.temp_c) || 0;
		var tempEl = document.getElementById('h29k-temp');
		if (tempEl) {
			tempEl.textContent = tempNum.toFixed(1) + ' °C' + (data.thermal_throttled ? ' (温控保护)' : '');
			tempEl.className = 'h29k-big-num ' + (tempNum >= 75 ? 'is-danger' : (tempNum >= 60 ? 'is-warn' : 'is-ok'));
		}
		var tempBar = document.getElementById('h29k-temp-bar');
		if (tempBar) {
			tempBar.style.width = Math.min(100, Math.max(8, Math.round(tempNum))) + '%';
			tempBar.className = 'h29k-bar-fill ' + (tempNum >= 75 ? 'is-danger' : (tempNum >= 60 ? 'is-warn' : ''));
		}
		setText('h29k-modem-temp-inline', data.modem_temp_c ? (data.modem_temp_c + ' °C') : '待读取');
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
		setText('h29k-modem-pwr', (data.modem_power === 'on' ? '防休眠(ON)' : (data.modem_power || '未知')) + (data.fcc_unlocked ? ' · FCC已解' : ''));
		setText('h29k-led-5g', Number(data.led_5g) > 0 ? '蓝灯点亮 (联动 usb0)' : '待机 / 静默');
		setText('h29k-clients', String(data.clients || 0) + ' 台在线');

		var healCnt = Number(data.heal_count) || 0;
		setText('h29k-heal-badge', healCnt > 0 ? ('已自愈 ' + healCnt + ' 次 · ' + (data.last_heal_action || '')) : '守护正常 · 0 次异常');

		var svcs = data.services || {};
		['guardian', 'smartdns', 'openclash', 'lucky', 'pgyvpn', 'uugamebooster', 'zerotier', 'tailscale', 'samba', 'ttyd', 'mwan3'].forEach(function(key) {
			var dot = document.getElementById('h29k-svc-' + key);
			if (dot) dot.className = 'h29k-tag ' + (svcs[key] ? 'is-on' : '');
		});
	},

	_populateEngineForm: function(eng) {
		var cfg = (eng && eng.config) || {};
		var setChk = function(id, v) {
			var el = document.getElementById(id);
			if (el) el.checked = (String(v) === '1');
		};
		var setVal = function(id, v) {
			var el = document.getElementById(id);
			if (el && v !== undefined && v !== null) el.value = String(v);
		};
		setChk('h29k-cfg-fcc', cfg.fcc_unlock !== undefined ? cfg.fcc_unlock : '1');
		setChk('h29k-cfg-thermal', cfg.thermal_guard !== undefined ? cfg.thermal_guard : '1');
		setChk('h29k-cfg-watchdog', cfg.watchdog !== undefined ? cfg.watchdog : '1');
		setChk('h29k-cfg-automtu', cfg.auto_mtu !== undefined ? cfg.auto_mtu : '1');
		setChk('h29k-cfg-stealth', cfg.stealth_led !== undefined ? cfg.stealth_led : '0');
		setChk('h29k-cfg-dns', cfg.dns_accel !== undefined ? cfg.dns_accel : '1');

		setVal('h29k-cfg-tlimit', cfg.thermal_limit || '78');
		setVal('h29k-cfg-custom-mtu', cfg.custom_mtu || '0');
		setVal('h29k-cfg-armode', cfg.autorate_mode || 'ul_only');
		setVal('h29k-cfg-basedl', Math.round((Number(cfg.base_dl) || 350000) / 1000));
		setVal('h29k-cfg-mindl', Math.round((Number(cfg.min_dl) || 60000) / 1000));
		setVal('h29k-cfg-maxdl', Math.round((Number(cfg.max_dl) || 900000) / 1000));
		setVal('h29k-cfg-baseul', Math.round((Number(cfg.base_ul) || 60000) / 1000));
		setVal('h29k-cfg-minul', Math.round((Number(cfg.min_ul) || 10000) / 1000));
		setVal('h29k-cfg-maxul', Math.round((Number(cfg.max_ul) || 200000) / 1000));
		setVal('h29k-cfg-delta', cfg.max_delta_ms || '35');
		if (cfg.scene) this._updateSceneHighlight(cfg.scene);
	},

	_saveEngineConfig: function() {
		var self = this;
		var btn = document.getElementById('h29k-save-eng-btn');
		var getChk = function(id) { var e = document.getElementById(id); return (e && e.checked) ? '1' : '0'; };
		var getVal = function(id, def) { var e = document.getElementById(id); return (e && e.value !== '') ? String(e.value) : def; };
		var toKbps = function(id, defMbps) {
			var m = parseInt(getVal(id, String(defMbps)), 10);
			if (isNaN(m) || m < 1) m = defMbps;
			return String(m * 1000);
		};

		if (btn) { btn.disabled = true; btn.textContent = '应用中...'; }
		callSaveEngine(
			getChk('h29k-cfg-fcc'),
			getChk('h29k-cfg-thermal'),
			getVal('h29k-cfg-tlimit', '78'),
			getChk('h29k-cfg-watchdog'),
			getChk('h29k-cfg-automtu'),
			getVal('h29k-cfg-custom-mtu', '0'),
			getChk('h29k-cfg-stealth'),
			getChk('h29k-cfg-dns'),
			getVal('h29k-cfg-armode', 'ul_only'),
			toKbps('h29k-cfg-basedl', 350),
			toKbps('h29k-cfg-mindl', 60),
			toKbps('h29k-cfg-maxdl', 900),
			toKbps('h29k-cfg-baseul', 60),
			toKbps('h29k-cfg-minul', 10),
			toKbps('h29k-cfg-maxul', 200),
			getVal('h29k-cfg-delta', '35')
		).then(function(res) {
			if (res && res.ok) {
				ui.addNotification(null, E('p', res.message || '引擎配置已保存并生效。'), 'info');
				return callH29kStatus().then(function(st) { self._updateDom(st); });
			}
			ui.addNotification(null, E('p', '保存失败：' + ((res && res.error) || '未知错误')), 'warning');
		}).catch(function(err) {
			ui.addNotification(null, E('p', '调用失败：' + err.message), 'danger');
		}).finally(function() {
			if (btn) { btn.disabled = false; btn.textContent = '保存并立即应用'; }
		});
	},

	_switchScene: function(sceneId) {
		var self = this;
		self._updateSceneHighlight(sceneId);
		callSetScene(sceneId).then(function(res) {
			if (res && res.ok) {
				ui.addNotification(null, E('p', '已切换情景模式：' + sceneLabel(sceneId)), 'info');
				return Promise.all([callH29kStatus(), callEngineStatus()]).then(function(arr) {
					self._updateDom(arr[0]);
					self._populateEngineForm(arr[1]);
				});
			}
			ui.addNotification(null, E('p', '切换失败：' + ((res && res.error) || '未知错误')), 'warning');
		}).catch(function(err) {
			ui.addNotification(null, E('p', '调用失败：' + err.message), 'danger');
		});
	},

	_runProbeMtu: function() {
		var self = this;
		var btn = document.getElementById('h29k-mtu-btn');
		if (btn) { btn.disabled = true; btn.textContent = '探测中...'; }
		callProbeMtu().then(function(res) {
			if (res && res.ok) {
				ui.addNotification(null, E('p', '最优 MTU 探测完成：' + res.iface + ' MTU=' + res.best_mtu + ' (MSS=' + res.mss_v4 + ', ' + res.family + ')，已自动生效！'), 'info');
				return callH29kStatus().then(function(st) { self._updateDom(st); });
			}
			ui.addNotification(null, E('p', 'MTU 探测失败：' + ((res && res.error) || '请检查 5G 网络连通性')), 'warning');
		}).catch(function(err) {
			ui.addNotification(null, E('p', '探测失败：' + err.message), 'danger');
		}).finally(function() {
			if (btn) { btn.disabled = false; btn.textContent = '探测最优 MTU'; }
		});
	},

	_runHealthCheck: function() {
		ui.showModal('正在执行 8 项 5G 智能体检...', [
			E('p', {}, '正在检测双温控、USB 链路、FCC 解锁、射频信号、延迟抖动、MTU/NAT1/UPnP、自适应 CAKE、SmartDNS 及四核 RPS 状态...')
		]);
		callHealthCheck().then(function(res) {
			var score = (res && res.score) !== undefined ? res.score : 0;
			var grade = (res && res.grade) || '-';
			var items = (res && res.items) || [];
			var sColor = score >= 90 ? '#1d8f4c' : (score >= 70 ? '#d48806' : '#cf222e');
			var rows = items.map(function(it) {
				var stCls = it.status === 'ok' ? 'is-on' : (it.status === 'warn' ? 'is-warn' : 'is-off');
				var stTxt = it.status === 'ok' ? '正常' : (it.status === 'warn' ? '注意' : '异常');
				return E('div', { 'class': 'h29k-health-row' }, [
					E('div', { 'style': 'min-width:0' }, [
						E('div', { 'style': 'font-weight:700;margin-bottom:2px' }, it.name),
						E('div', { 'style': 'opacity:0.85' }, it.detail),
						E('div', { 'style': 'opacity:0.65;font-size:11.5px;margin-top:2px' }, it.advice)
					]),
					E('span', { 'class': 'h29k-tag ' + stCls, 'style': 'flex:none' }, stTxt)
				]);
			});
			ui.showModal('H29K 5G 智能体检报告', [
				E('div', { 'class': 'h29k-health-head' }, [
					E('div', { 'class': 'h29k-health-score', 'style': 'color:' + sColor }, String(score)),
					E('div', {}, [
						E('div', { 'style': 'font-size:15px;font-weight:700' }, '综合健康评级：' + grade),
						E('div', { 'style': 'font-size:12px;opacity:0.75' }, '涵盖硬件温控、射频、协议栈、CAKE、DNS 与四核中断')
					])
				]),
				E('div', { 'class': 'h29k-health-list' }, rows),
				E('div', { 'class': 'right', 'style': 'margin-top:12px' }, [
					E('button', { 'class': 'btn cbi-button-positive', 'click': ui.hideModal }, '完成')
				])
			]);
		}).catch(function(err) {
			ui.showModal('体检失败', [
				E('p', {}, '调用失败：' + err.message),
				E('div', { 'class': 'right' }, [ E('button', { 'class': 'btn', 'click': ui.hideModal }, '关闭') ])
			]);
		});
	},

	_refreshRf: function(force, showToast) {
		var self = this;
		var btn = document.getElementById('h29k-rf-btn');
		if (btn) { btn.disabled = true; btn.textContent = '读取中...'; }
		callRfInfo(!!force).then(function(res) {
			self._lastRf = res;
			var setText = function(id, val) {
				var el = document.getElementById(id);
				if (el) el.textContent = val;
			};
			if (!res || !res.ok) {
				self._lastRf = null;
				['band', 'cell', 'rsrp', 'sinr', 'rsrq'].forEach(function(k) { setText('h29k-rf-' + k, '-'); });
				setText('h29k-rf-rat', (res && res.error) || '未获取');
				if (showToast) ui.addNotification(null, E('p', (res && res.error) || '射频读取失败'), 'warning');
				return;
			}
			setText('h29k-rf-rat', res.rat || '未知制式');
			setText('h29k-rf-band', (res.ca_summary || res.band || '-') + (res.dl_bw ? (' (' + res.dl_bw + ')') : ''));
			setText('h29k-rf-cell', 'PCI ' + (res.pci || '-') + ' · ARFCN ' + (res.arfcn || '-') + (res.cell_id ? (' · CID ' + res.cell_id) : ''));

			var rsrpEl = document.getElementById('h29k-rf-rsrp');
			if (rsrpEl) rsrpEl.textContent = res.rsrp ? (String(res.rsrp).replace(/dBm/i, '').trim() + ' dBm') : '-';
			var rsrpQ = sigQuality(res.rsrp, -125, -75);
			var rsrpBar = document.getElementById('h29k-rf-rsrp-bar');
			if (rsrpBar) { rsrpBar.style.width = rsrpQ.pct + '%'; rsrpBar.className = 'h29k-bar-fill ' + rsrpQ.cls; }

			var sinrEl = document.getElementById('h29k-rf-sinr');
			if (sinrEl) sinrEl.textContent = res.sinr ? (String(res.sinr).replace(/dB/i, '').trim() + ' dB') : '-';
			var sinrQ = sigQuality(res.sinr, -5, 25);
			var sinrBar = document.getElementById('h29k-rf-sinr-bar');
			if (sinrBar) { sinrBar.style.width = sinrQ.pct + '%'; sinrBar.className = 'h29k-bar-fill ' + sinrQ.cls; }

			var rsrqEl = document.getElementById('h29k-rf-rsrq');
			if (rsrqEl) rsrqEl.textContent = res.rsrq ? (String(res.rsrq).replace(/dB/i, '').trim() + ' dB') : '-';
			var rsrqQ = sigQuality(res.rsrq, -20, -3);
			var rsrqBar = document.getElementById('h29k-rf-rsrq-bar');
			if (rsrqBar) { rsrqBar.style.width = rsrqQ.pct + '%'; rsrqBar.className = 'h29k-bar-fill ' + rsrqQ.cls; }

			var fccEl = document.getElementById('h29k-fcc-badge');
			if (fccEl) {
				if (res.fcc_state === 'unlocked') {
					fccEl.textContent = 'FCC 功率已解锁';
					fccEl.className = 'h29k-tag is-on';
				} else if (res.fcc_state === 'locked') {
					fccEl.textContent = 'FCC 限功中';
					fccEl.className = 'h29k-tag is-warn';
				} else {
					fccEl.textContent = 'FCC 未知';
					fccEl.className = 'h29k-tag';
				}
			}

			if (res.modem_temp_c) setText('h29k-modem-temp-inline', res.modem_temp_c + ' °C');

			/* Highlight active RAT mode button */
			['sa_only', '4g5g', '4g_only', 'auto'].forEach(function(m) {
				var b = document.getElementById('h29k-rat-btn-' + m);
				if (b) b.className = 'h29k-btn is-sm' + (res.rat_mode === m ? ' is-active' : '');
			});

			/* Highlight locked NR bands */
			var locked = Array.isArray(res.locked_nr) ? res.locked_nr.map(String) : [];
			NR_BANDS.forEach(function(item) {
				var chk = document.getElementById('h29k-band-chk-' + item.b);
				var lbl = document.getElementById('h29k-band-lbl-' + item.b);
				var isLk = locked.indexOf(item.b) >= 0;
				if (chk) chk.checked = isLk;
				if (lbl) lbl.className = 'h29k-band-chip' + (isLk ? ' is-locked' : '');
			});

			/* Cell lock status */
			var cl = res.cell_lock || {};
			var clBadge = document.getElementById('h29k-cell-lock-badge');
			if (clBadge) {
				if (cl.locked) {
					clBadge.textContent = '已锁小区：' + (cl.rat || '') + ' PCI=' + (cl.pci || '-') + ' ARFCN=' + (cl.arfcn || '-');
					clBadge.className = 'h29k-tag is-info';
				} else {
					clBadge.textContent = '小区未锁定（自动选站）';
					clBadge.className = 'h29k-tag';
				}
			}

			if (showToast) ui.addNotification(null, E('p', '已更新 5G 射频信号、CA 与锁频状态。'), 'info');
		}).catch(function(err) {
			if (showToast) ui.addNotification(null, E('p', '射频查询失败：' + err.message), 'danger');
		}).finally(function() {
			if (btn) { btn.disabled = false; btn.textContent = '刷新射频'; }
		});
	},

	_applyRfAction: function(payload, confirmMsg) {
		var self = this;
		var run = function() {
			ui.addNotification(null, E('p', '正在向 FM350-GL 下发指令...'), 'info');
			callSetRfLock(
				payload.action || '',
				payload.rat || '',
				payload.bands || '',
				payload.cell_rat || '',
				payload.pci || '',
				payload.arfcn || '',
				payload.band || '',
				payload.scs || ''
			).then(function(res) {
				if (res && res.ok) {
					ui.addNotification(null, E('p', res.message || '操作成功。'), 'info');
					setTimeout(function() { self._refreshRf(true, false); }, 1500);
				} else {
					ui.addNotification(null, E('p', (res && (res.message || res.error)) || '操作失败'), 'warning');
				}
			}).catch(function(err) {
				ui.addNotification(null, E('p', '调用失败：' + err.message), 'danger');
			});
		};

		if (confirmMsg) {
			ui.showModal('确认射频操作', [
				E('p', {}, confirmMsg),
				E('div', { 'class': 'right' }, [
					E('button', { 'class': 'btn', 'click': ui.hideModal }, '取消'),
					' ',
					E('button', { 'class': 'btn cbi-button-negative important', 'click': function() { ui.hideModal(); run(); } }, '确认执行')
				])
			]);
		} else {
			run();
		}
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

	_lastOta: null,
	_otaTimer: null,

	_checkOta: function(force, openModal) {
		var self = this;
		var btn = document.getElementById('h29k-ota-btn');
		if (btn && force) {
			btn.disabled = true;
			btn.textContent = '检查中...';
		}
		callOtaCheck(!!force).then(function(res) {
			self._lastOta = res || {};
			var banner = document.getElementById('h29k-ota-banner');
			var bText = document.getElementById('h29k-ota-banner-text');
			var dismissed = '';
			try { dismissed = localStorage.getItem('h29k_ota_dismissed') || ''; } catch (e) {}

			if (btn) {
				btn.disabled = false;
				if (res && res.has_update) {
					btn.className = 'h29k-btn has-update';
					btn.innerHTML = '';
					btn.appendChild(svgIcon('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'));
					btn.appendChild(document.createTextNode('发现新版本'));
				} else {
					btn.className = 'h29k-btn';
					btn.innerHTML = '';
					btn.appendChild(svgIcon('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'));
					btn.appendChild(document.createTextNode('检查更新'));
				}
			}

			if (banner && res && res.ok && res.has_update && dismissed !== res.latest_version) {
				if (bText) {
					bText.textContent = '发现 GitHub 新固件：' + res.latest_version + '（当前：' + (res.current_version || '未知') + '），可一键在线更新（非强制）';
				}
				banner.className = 'h29k-ota-banner is-show';
			} else if (banner) {
				banner.className = 'h29k-ota-banner';
			}

			if (openModal) {
				if (!res || !res.ok) {
					ui.addNotification(null, E('p', (res && res.error) || '检查更新失败，请检查网络连接。'), 'warning');
				} else {
					self._showOtaModal(res);
				}
			}
		}).catch(function(err) {
			if (btn) {
				btn.disabled = false;
				btn.innerHTML = '';
				btn.appendChild(svgIcon('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'));
				btn.appendChild(document.createTextNode('检查更新'));
			}
			if (openModal) ui.addNotification(null, E('p', '检查更新失败：' + err.message), 'danger');
		});
	},

	_dismissOtaBanner: function() {
		var ver = (this._lastOta && this._lastOta.latest_version) || '';
		if (ver) {
			try { localStorage.setItem('h29k_ota_dismissed', ver); } catch (e) {}
		}
		var banner = document.getElementById('h29k-ota-banner');
		if (banner) banner.className = 'h29k-ota-banner';
	},

	_showOtaModal: function(info) {
		var self = this;
		info = info || self._lastOta || {};
		var sizeMb = info.firmware_size ? (info.firmware_size / 1048576).toFixed(1) + ' MB' : '未知';
		var pubDate = info.published_at ? info.published_at.replace('T', ' ').replace('Z', ' UTC') : '-';

		if (!info.has_update) {
			ui.showModal('固件已是最新版本', [
				E('div', { 'class': 'h29k-ota-meta' }, [
					E('span', {}, '当前版本：' + (info.current_version || '未知')),
					E('span', {}, '最新正式版：' + (info.latest_version || '-')),
					E('span', {}, '提交：' + (info.current_commit || '-'))
				]),
				E('p', {}, '当前已运行 GitHub 仓库最新正式版固件，无需更新。'),
				E('div', { 'class': 'right', 'style': 'margin-top:12px' }, [
					info.html_url ? E('a', { 'class': 'btn', 'href': info.html_url, 'target': '_blank', 'rel': 'noopener' }, '查看 GitHub 发布页') : '',
					' ',
					E('button', { 'class': 'btn cbi-button-positive', 'click': ui.hideModal }, '好的')
				])
			]);
			return;
		}

		var keepChkId = 'h29k-ota-keep-cfg';
		ui.showModal('发现新版本固件（非强制更新）', [
			E('div', { 'class': 'h29k-ota-meta' }, [
				E('span', {}, '当前版本：' + (info.current_version || '未知')),
				E('span', { 'style': 'color:var(--h29k-accent);font-weight:700' }, '最新版本：' + info.latest_version),
				E('span', {}, '体积：' + sizeMb),
				E('span', {}, '发布时间：' + pubDate)
			]),
			E('div', { 'class': 'h29k-ota-notes' }, info.notes || '暂无更新说明'),
			E('label', { 'class': 'h29k-switch', 'style': 'margin:10px 0' }, [
				E('input', { 'type': 'checkbox', 'id': keepChkId, 'checked': 'checked' }),
				E('span', {}, '保留当前配置升级（同系列小版本推荐勾选；跨大版本建议取消勾选）')
			]),
			E('p', { 'style': 'font-size:12px;color:var(--h29k-muted);margin:6px 0 0' },
				'安全机制：仅从官方 GitHub 仓库下载，自动核验 SHA-256 哈希与 sysupgrade 机型兼容性，全部通过后才开始刷写；升级期间约 2–3 分钟请勿断电。'),
			E('div', { 'class': 'right', 'style': 'margin-top:14px;display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap' }, [
				info.html_url ? E('a', { 'class': 'btn', 'href': info.html_url, 'target': '_blank', 'rel': 'noopener' }, 'GitHub 详情') : '',
				E('button', { 'class': 'btn', 'click': function() { ui.hideModal(); } }, '暂不更新'),
				E('button', {
					'class': 'btn cbi-button-positive important',
					'click': function() {
						var chk = document.getElementById(keepChkId);
						var keep = (chk && chk.checked) ? '1' : '0';
						self._startOtaUpgrade(keep, info.latest_version);
					}
				}, '一键下载并更新')
			])
		]);
	},

	_startOtaUpgrade: function(keepCfg, targetVer) {
		var self = this;
		if (self._otaTimer) {
			clearInterval(self._otaTimer);
			self._otaTimer = null;
		}
		self._renderOtaProgressModal({
			state: 'downloading',
			progress_pct: 1,
			downloaded_mb: '0.0',
			total_mb: '0.0',
			target_version: targetVer || '',
			message: '正在启动在线更新任务...'
		});
		callOtaUpgrade(keepCfg).then(function(res) {
			if (!res || !res.ok) {
				self._renderOtaProgressModal({
					state: 'error',
					progress_pct: 0,
					target_version: targetVer || '',
					message: (res && res.error) || '启动更新失败'
				});
				return;
			}
			self._otaTimer = setInterval(function() {
				callOtaStatus().then(function(st) {
					if (!st) return;
					self._renderOtaProgressModal(st);
					if (st.state === 'error' || st.state === 'idle') {
						clearInterval(self._otaTimer);
						self._otaTimer = null;
					} else if (st.state === 'flashing') {
						clearInterval(self._otaTimer);
						self._otaTimer = null;
					}
				}).catch(function() {
					/* Router is likely rebooting into new firmware */
				});
			}, 1500);
		}).catch(function(err) {
			self._renderOtaProgressModal({
				state: 'error',
				progress_pct: 0,
				target_version: targetVer || '',
				message: '调用失败：' + err.message
			});
		});
	},

	_renderOtaProgressModal: function(st) {
		var self = this;
		var pct = Number(st.progress_pct) || 0;
		var state = st.state || 'idle';
		var isFlashing = (state === 'flashing');
		var isError = (state === 'error');
		var isDownloading = (state === 'downloading' || state === 'verifying');
		var barCls = 'h29k-bar-fill' + (isError ? ' is-danger' : (isFlashing ? ' is-ok' : ''));
		var title = isFlashing ? '正在刷写固件并重启（切勿断电）' : (isError ? '在线更新已安全中止' : '正在一键在线更新固件...');

		var actions = [];
		if (isDownloading) {
			actions.push(E('button', {
				'class': 'btn cbi-button-negative',
				'click': function() {
					callOtaCancel().then(function(r) {
						if (self._otaTimer) { clearInterval(self._otaTimer); self._otaTimer = null; }
						ui.hideModal();
						ui.addNotification(null, E('p', (r && (r.message || r.error)) || '已取消下载'), 'info');
					}).catch(function() {});
				}
			}, '取消下载'));
		} else if (isError || state === 'idle') {
			actions.push(E('button', { 'class': 'btn', 'click': ui.hideModal }, '关闭'));
		} else if (isFlashing) {
			actions.push(E('button', {
				'class': 'btn cbi-button-positive',
				'click': function() { window.location.reload(); }
			}, '稍后刷新页面'));
		}

		ui.showModal(title, [
			E('p', { 'style': 'font-weight:600;margin-bottom:6px' }, st.message || '处理中...'),
			E('div', { 'class': 'h29k-ota-progress' }, [
				E('div', { 'class': 'h29k-bar-track', 'style': 'height:10px' }, [
					E('div', { 'class': barCls, 'style': 'width:' + Math.max(0, Math.min(100, pct)) + '%' })
				]),
				E('div', { 'class': 'h29k-kv', 'style': 'margin-top:6px' }, [
					E('span', {}, '目标版本：' + (st.target_version || '-')),
					E('span', {}, pct + '% (' + (st.downloaded_mb || '0.0') + ' / ' + (st.total_mb || '0.0') + ' MB)')
				])
			]),
			isFlashing ? E('p', { 'style': 'font-size:12px;color:var(--h29k-warn-fg)' }, '路由器正在写入新固件并自动重启，期间网页短暂断连属正常现象，请等待 2–3 分钟后重新登录。') : '',
			E('div', { 'class': 'right', 'style': 'margin-top:12px' }, actions)
		]);
	},

	render: function(loaded) {
		var self = this;
		var data = (loaded && loaded[0]) || {};
		var engData = (loaded && loaded[1]) || {};

		if (!document.getElementById('h29k-panel-css')) {
			var link = document.createElement('link');
			link.id = 'h29k-panel-css';
			link.rel = 'stylesheet';
			link.href = L.resource('view/h29k/panel.css');
			document.head.appendChild(link);
		}

		var quickLinks = [
			{ title: '5G 模组管理', desc: 'QModem · 锁频/信号/短信', url: L.url('admin/modem/qmodem'), ico: 'M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01' },
			{ title: 'SmartDNS 加速', desc: '多上游并发优选 / 乐观缓存', url: L.url('admin/services/smartdns'), ico: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z' },
			{ title: 'OpenClash', desc: 'Mihomo 核心 · 分流规则', url: L.url('admin/services/openclash'), ico: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5' },
			{ title: '蒲公英组网', desc: '贝锐 SD-WAN 异地互联', url: L.url('admin/services/pgyvpn'), ico: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8 12h8M12 8v8' },
			{ title: '网易 UU 远程开机', desc: 'UU 辅助开机 · 游戏加速', url: L.url('admin/services/uugamebooster'), ico: 'M18.36 6.64a9 9 0 1 1-12.73 0M12 2v10' },
			{ title: '设备流量统计', desc: 'nlbwmon · 查偷跑流量', url: L.url('admin/services/nlbw'), ico: 'M18 20V10M12 20V4M6 20v-6' },
			{ title: '月度流量汇总', desc: 'vnStat · 5G 套餐统计', url: L.url('admin/status/vnstat2'), ico: 'M3 3v18h18M7 16l4-4 4 4 5-6' },
			{ title: 'Lucky 公网工具', desc: 'IPv6 DDNS / 反代 / SSL', url: L.url('admin/services/lucky'), ico: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' },
			{ title: 'ZeroTier 组网', desc: '异地内网穿透访问', url: L.url('admin/vpn/zerotier'), ico: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' },
			{ title: '多线热备 MWAN3', desc: '宽带 + 5G 自动切换', url: L.url('admin/network/mwan3'), ico: 'M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5' },
			{ title: 'SQM 静态流控', desc: 'CAKE 智能流控降抖动', url: L.url('admin/network/sqm'), ico: 'M4 20h16M4 14h10M4 8h16' },
			{ title: '网页终端 ttyd', desc: '浏览器直连 Shell / AT', url: L.url('admin/system/ttyd'), ico: 'M4 17l6-6-6-6M12 19h8' },
			{ title: '文件管理', desc: '在线浏览与上传配置', url: L.url('admin/system/filebrowser'), ico: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z' },
			{ title: 'Samba4 轻 NAS', desc: 'U 盘 / TF 卡局域网共享', url: L.url('admin/nas/samba4'), ico: 'M2 12h20M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z' },
			{ title: 'UPnP 端口映射', desc: '自动 UPnP / NAT-PMP', url: L.url('admin/services/upnp'), ico: 'M8 17l4 4 4-4M12 12v9M20.88 18.09A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.29' },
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
			/* Top Action Bar */
			E('div', { 'class': 'h29k-top' }, [
				E('div', { 'class': 'h29k-top-left' }, [
					E('h2', { 'class': 'h29k-title' }, 'H29K 5G 控制台'),
					E('span', { 'id': 'h29k-link-badge', 'class': 'h29k-badge is-off' }, '检测中...'),
					E('span', { 'id': 'h29k-scene-badge', 'class': 'h29k-badge is-info' }, '模式 · 智能均衡'),
					E('span', { 'id': 'h29k-cpu-badge', 'class': 'h29k-badge is-info' }, 'CPU -')
				]),
				E('div', { 'class': 'h29k-top-actions' }, [
					E('button', {
						'id': 'h29k-ota-btn',
						'type': 'button',
						'class': 'h29k-btn',
						'click': function() { self._checkOta(true, true); }
					}, [
						svgIcon('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'),
						'检查更新'
					]),
					E('button', {
						'class': 'h29k-btn is-accent',
						'click': function() { self._runHealthCheck(); }
					}, [
						svgIcon('M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3'),
						'一键智能体检'
					]),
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

			/* Non-Forced GitHub OTA Update Banner (hidden unless new release exists) */
			E('div', { 'id': 'h29k-ota-banner', 'class': 'h29k-ota-banner' }, [
				E('div', { 'class': 'h29k-ota-banner-left' }, [
					svgIcon('M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3'),
					E('span', { 'id': 'h29k-ota-banner-text' }, '')
				]),
				E('div', { 'class': 'h29k-ota-banner-actions' }, [
					E('button', {
						'type': 'button',
						'class': 'h29k-btn is-sm is-primary',
						'click': function() { self._showOtaModal(self._lastOta); }
					}, '查看更新 / 一键升级'),
					E('button', {
						'type': 'button',
						'class': 'h29k-btn is-sm',
						'click': function() { self._dismissOtaBanner(); }
					}, '暂不更新')
				])
			]),

			/* 4 Interactive Hardware-Software Scene Cards */
			E('div', { 'class': 'h29k-scene-grid' }, SCENES.map(function(sc) {
				return E('button', {
					'type': 'button',
					'id': 'h29k-scene-' + sc.id,
					'class': 'h29k-scene-card',
					'click': function() { self._switchScene(sc.id); }
				}, [
					E('div', { 'class': 'h29k-scene-ico' }, [ svgIcon(sc.ico) ]),
					E('div', { 'class': 'h29k-scene-meta' }, [
						E('span', { 'class': 'h29k-scene-name' }, sc.name),
						E('span', { 'class': 'h29k-scene-desc' }, sc.desc)
					])
				]);
			})),

			/* Row 1: Live 5G Speed Curve + Adaptive CAKE/MTU Bar & IP Card */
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
					E('div', { 'class': 'h29k-chart-box' }, [ sparkSvg ]),
					E('div', { 'class': 'h29k-cake-strip' }, [
						E('div', { 'class': 'h29k-cake-pills' }, [
							E('span', { 'id': 'h29k-cake-status', 'class': 'h29k-tag is-info' }, 'CAKE 检测中'),
							E('span', { 'id': 'h29k-rtt-status', 'class': 'h29k-tag' }, '等待有效 RTT 样本'),
							E('span', { 'id': 'h29k-mtu-status', 'class': 'h29k-tag' }, 'MTU -')
						]),
						E('button', {
							'id': 'h29k-mtu-btn',
							'type': 'button',
							'class': 'h29k-btn is-sm is-accent',
							'click': function() { self._runProbeMtu(); }
						}, '探测最优 MTU')
					])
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
						]),
						E('div', { 'class': 'h29k-info-row' }, [
							E('span', { 'class': 'h29k-info-key' }, '三级自愈守护'),
							E('span', { 'id': 'h29k-heal-badge', 'class': 'h29k-info-val' }, '守护正常 · 0 次异常')
						])
					])
				])
			]),

			/* Row 1.5: 5G RF Signal, CA, RAT Switch, Band Lock & Cell Lock */
			E('div', { 'class': 'h29k-card' }, [
				E('div', { 'class': 'h29k-card-title' }, [
					E('span', { 'class': 'h29k-card-title-left' }, [
						svgIcon('M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16'),
						'5G 射频信号 · 载波聚合 · 可视化锁频锁小区'
					]),
					E('div', { 'style': 'display:flex;align-items:center;gap:7px;flex-wrap:wrap' }, [
						E('span', { 'id': 'h29k-fcc-badge', 'class': 'h29k-tag' }, 'FCC 未知'),
						E('button', {
							'type': 'button',
							'class': 'h29k-btn is-sm',
							'click': function() { self._applyRfAction({ action: 'unlock_fcc' }); }
						}, '解锁 FCC 功率'),
						E('button', {
							'id': 'h29k-rf-btn',
							'type': 'button',
							'class': 'h29k-btn is-sm is-accent',
							'click': function() { self._refreshRf(true, true); }
						}, '刷新射频')
					])
				]),
				E('div', { 'class': 'h29k-info-row', 'style': 'flex-wrap:wrap' }, [
					E('span', {}, [ E('strong', { 'id': 'h29k-rf-rat' }, '读取中...'), '  ·  ', E('span', { 'id': 'h29k-rf-band', 'style': 'color:var(--h29k-accent);font-weight:700' }, '-') ]),
					E('span', { 'id': 'h29k-rf-cell', 'style': 'color:var(--h29k-muted);font-size:12px' }, 'PCI - · ARFCN -')
				]),
				E('div', { 'class': 'h29k-rf-metrics' }, [
					E('div', { 'class': 'h29k-sig-box' }, [
						E('div', { 'class': 'h29k-sig-head' }, [ E('span', {}, 'RSRP 接收功率'), E('span', { 'id': 'h29k-rf-rsrp', 'class': 'h29k-sig-val' }, '-') ]),
						E('div', { 'class': 'h29k-bar-track' }, [ E('div', { 'id': 'h29k-rf-rsrp-bar', 'class': 'h29k-bar-fill', 'style': 'width:0%' }) ])
					]),
					E('div', { 'class': 'h29k-sig-box' }, [
						E('div', { 'class': 'h29k-sig-head' }, [ E('span', {}, 'SINR 信噪比'), E('span', { 'id': 'h29k-rf-sinr', 'class': 'h29k-sig-val' }, '-') ]),
						E('div', { 'class': 'h29k-bar-track' }, [ E('div', { 'id': 'h29k-rf-sinr-bar', 'class': 'h29k-bar-fill', 'style': 'width:0%' }) ])
					]),
					E('div', { 'class': 'h29k-sig-box' }, [
						E('div', { 'class': 'h29k-sig-head' }, [ E('span', {}, 'RSRQ 信号质量'), E('span', { 'id': 'h29k-rf-rsrq', 'class': 'h29k-sig-val' }, '-') ]),
						E('div', { 'class': 'h29k-bar-track' }, [ E('div', { 'id': 'h29k-rf-rsrq-bar', 'class': 'h29k-bar-fill', 'style': 'width:0%' }) ])
					])
				]),
				E('div', { 'style': 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px' }, [
					E('div', { 'class': 'h29k-rat-group' }, [
						E('span', { 'style': 'font-size:12px;color:var(--h29k-muted);align-self:center' }, '制式切换：'),
						E('button', { 'id': 'h29k-rat-btn-sa_only', 'type': 'button', 'class': 'h29k-btn is-sm', 'click': function() { self._applyRfAction({ action: 'set_rat', rat: 'sa_only' }, '仅 5G SA 需要当地网络支持，切换可能导致断网，确认切换？'); } }, '仅 5G SA'),
						E('button', { 'id': 'h29k-rat-btn-4g5g', 'type': 'button', 'class': 'h29k-btn is-sm', 'click': function() { self._applyRfAction({ action: 'set_rat', rat: '4g5g' }); } }, '4G+5G 自动'),
						E('button', { 'id': 'h29k-rat-btn-4g_only', 'type': 'button', 'class': 'h29k-btn is-sm', 'click': function() { self._applyRfAction({ action: 'set_rat', rat: '4g_only' }); } }, '仅 4G'),
						E('button', { 'id': 'h29k-rat-btn-auto', 'type': 'button', 'class': 'h29k-btn is-sm', 'click': function() { self._applyRfAction({ action: 'set_rat', rat: 'auto' }); } }, '全网自动')
					]),
					E('span', { 'id': 'h29k-cell-lock-badge', 'class': 'h29k-tag' }, '小区未锁定')
				]),
				E('div', { 'style': 'display:flex;flex-direction:column;gap:8px' }, [
					E('div', { 'style': 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px' }, [
						E('span', { 'style': 'font-size:12px;color:var(--h29k-muted);font-weight:600' }, '5G NR 频段锁定（建议勾选 N41 / N78 大带宽主频）：'),
						E('div', { 'style': 'display:flex;gap:7px' }, [
							E('button', {
								'type': 'button',
								'class': 'h29k-btn is-sm is-primary',
								'click': function() {
									var picked = [];
									NR_BANDS.forEach(function(item) {
										var c = document.getElementById('h29k-band-chk-' + item.b);
										if (c && c.checked) picked.push(item.b);
									});
									if (!picked.length) {
										ui.addNotification(null, E('p', '请先勾选至少一个 5G NR 频段。'), 'warning');
										return;
									}
									self._applyRfAction({ action: 'lock_nr_bands', bands: picked.join(',') }, '限制频段可能导致失联，确认应用所选 NR 频段？');
								}
							}, '锁定所选频段'),
							E('button', {
								'type': 'button',
								'class': 'h29k-btn is-sm',
								'click': function() { self._applyRfAction({ action: 'lock_nr_bands', bands: 'all' }); }
							}, '恢复 4G+5G 全频段')
						])
					]),
					E('div', { 'class': 'h29k-band-grid' }, NR_BANDS.map(function(item) {
						return E('label', { 'id': 'h29k-band-lbl-' + item.b, 'class': 'h29k-band-chip' }, [
							E('input', { 'type': 'checkbox', 'id': 'h29k-band-chk-' + item.b }),
							E('span', {}, item.label),
							E('span', { 'style': 'font-weight:400;opacity:0.7;font-size:11px' }, item.note)
						]);
					}))
				]),
				E('details', { 'class': 'h29k-details' }, [
					E('summary', {}, '基站小区 / PCI 精准锁定（防止基站频繁切换导致游戏跳 ping）'),
					E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px' }, [
						E('button', {
							'type': 'button',
							'class': 'h29k-btn is-sm is-accent',
							'click': function() {
								var rf = self._lastRf || {};
								if (!rf.ok || !rf.pci || !rf.arfcn || Date.now() / 1000 - rf.updated_at > 60) {
									ui.addNotification(null, E('p', '当前没有可用的服务小区信息，请先刷新射频。'), 'warning');
									return;
								}
								var isNr = String(rf.rat || '').toUpperCase().indexOf('NR') >= 0 || String(rf.band || '').charAt(0) === 'N';
								document.getElementById('h29k-cl-rat').value = isNr ? '1' : '0';
								document.getElementById('h29k-cl-arfcn').value = rf.arfcn || '';
								document.getElementById('h29k-cl-pci').value = rf.pci || '';
								document.getElementById('h29k-cl-band').value = String(rf.band || '').replace(/[^0-9]/g, '');
							}
						}, '填入当前服务小区'),
						E('button', {
							'type': 'button',
							'class': 'h29k-btn is-sm is-primary',
							'click': function() {
								self._applyRfAction({
									action: 'lock_cell',
									cell_rat: document.getElementById('h29k-cl-rat').value,
									arfcn: document.getElementById('h29k-cl-arfcn').value.trim(),
									pci: document.getElementById('h29k-cl-pci').value.trim(),
									band: document.getElementById('h29k-cl-band').value.trim(),
									scs: document.getElementById('h29k-cl-scs').value
								}, '锁定指定基站小区后，若该小区维护或停机可能会断网，确认锁定？');
							}
						}, '锁定小区'),
						E('button', {
							'type': 'button',
							'class': 'h29k-btn is-sm',
							'click': function() { self._applyRfAction({ action: 'unlock_cell' }); }
						}, '解除小区锁')
					]),
					E('div', { 'class': 'h29k-cell-form' }, [
						E('label', { 'class': 'h29k-field' }, [ E('span', {}, '制式'), E('select', { 'id': 'h29k-cl-rat' }, [ E('option', { 'value': '1' }, '5G NR'), E('option', { 'value': '0' }, '4G LTE') ]) ]),
						E('label', { 'class': 'h29k-field' }, [ E('span', {}, 'ARFCN 频点'), E('input', { 'id': 'h29k-cl-arfcn', 'type': 'text', 'placeholder': '如 633984' }) ]),
						E('label', { 'class': 'h29k-field' }, [ E('span', {}, 'PCI 物理小区'), E('input', { 'id': 'h29k-cl-pci', 'type': 'text', 'placeholder': '如 123' }) ]),
						E('label', { 'class': 'h29k-field' }, [ E('span', {}, 'Band 号'), E('input', { 'id': 'h29k-cl-band', 'type': 'text', 'placeholder': '如 78 / 41' }) ]),
						E('label', { 'class': 'h29k-field' }, [ E('span', {}, 'SCS 子载波'), E('select', { 'id': 'h29k-cl-scs' }, [ E('option', { 'value': '1' }, '30kHz (默认)'), E('option', { 'value': '0' }, '15kHz') ]) ])
					])
				])
			]),

			/* Row 1.75: 5G QCI / 5QI & Subscription AMBR Card */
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
							'type': 'button',
							'class': 'h29k-btn is-sm',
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
				E('details', { 'class': 'h29k-details' }, [
					E('summary', {}, '查看原始 AT 签约报文 (AT+CGEQOSRDP / AT+CGCONTRDP)'),
					E('pre', {
						'id': 'h29k-qos-raw',
						'style': 'margin:6px 0 0;padding:10px 12px;border-radius:10px;background:var(--h29k-subtle);border:1px solid var(--h29k-border);overflow-x:auto;font-size:11.5px;line-height:1.45;color:var(--h29k-ink)'
					}, '点击“查询 QCI / 签约信息”获取原始报文')
				])
			]),

			/* Row 2: 4-Column Hardware & Service Telemetry */
			E('div', { 'class': 'h29k-grid-4' }, [
				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-card-title' }, [
						E('span', { 'class': 'h29k-card-title-left' }, [
							svgIcon('M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z'),
							'RK3528 双温控状态'
						])
					]),
					E('div', { 'id': 'h29k-temp', 'class': 'h29k-big-num' }, '-- °C'),
					E('div', { 'class': 'h29k-bar-track' }, [
						E('div', { 'id': 'h29k-temp-bar', 'class': 'h29k-bar-fill', 'style': 'width:20%' })
					]),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, 'FM350-GL 温度'), E('span', { 'id': 'h29k-modem-temp-inline' }, '待读取') ]),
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
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, 'USB / FCC'), E('span', { 'id': 'h29k-modem-pwr' }, '-') ]),
					E('div', { 'class': 'h29k-kv' }, [ E('span', {}, '5G 指示灯'), E('span', { 'id': 'h29k-led-5g' }, '-') ])
				]),

				E('div', { 'class': 'h29k-card' }, [
					E('div', { 'class': 'h29k-card-title' }, [
						E('span', { 'class': 'h29k-card-title-left' }, [
							svgIcon('M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'),
							'在线终端与核心服务'
						])
					]),
					E('div', { 'id': 'h29k-clients', 'class': 'h29k-big-num' }, '0 台在线'),
					E('div', { 'class': 'h29k-tags' }, [
						E('span', { 'id': 'h29k-svc-guardian', 'class': 'h29k-tag' }, '5G引擎'),
						E('span', { 'id': 'h29k-svc-smartdns', 'class': 'h29k-tag' }, 'SmartDNS'),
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

			/* Row 3: Smart Engine & Hardware Overhead Settings (Collapsible) */
			E('div', { 'class': 'h29k-card' }, [
				E('details', { 'class': 'h29k-details' }, [
					E('summary', {}, '5G 智能引擎与硬件开销高级设置（自适应 CAKE · 双温控 · 三级自愈 · MTU · SmartDNS · 静默灯）'),
					E('div', { 'style': 'display:flex;flex-direction:column;gap:12px;margin-top:8px' }, [
						E('div', { 'class': 'h29k-switch-grid' }, [
							E('label', { 'class': 'h29k-switch' }, [ E('input', { 'type': 'checkbox', 'id': 'h29k-cfg-fcc' }), E('span', {}, '开机自动解锁 FCC 发射功率') ]),
							E('label', { 'class': 'h29k-switch' }, [ E('input', { 'type': 'checkbox', 'id': 'h29k-cfg-thermal' }), E('span', {}, '启用软硬双温控过热保护') ]),
							E('label', { 'class': 'h29k-switch' }, [ E('input', { 'type': 'checkbox', 'id': 'h29k-cfg-watchdog' }), E('span', {}, '5G 三级无感自愈守护') ]),
							E('label', { 'class': 'h29k-switch' }, [ E('input', { 'type': 'checkbox', 'id': 'h29k-cfg-automtu' }), E('span', {}, '拨号后自动探测最优 MTU') ]),
							E('label', { 'class': 'h29k-switch' }, [ E('input', { 'type': 'checkbox', 'id': 'h29k-cfg-dns' }), E('span', {}, 'SmartDNS 并发优选加速') ]),
							E('label', { 'class': 'h29k-switch' }, [ E('input', { 'type': 'checkbox', 'id': 'h29k-cfg-stealth' }), E('span', {}, '机身指示灯夜间静默关闭') ])
						]),
						E('div', { 'class': 'h29k-form-grid' }, [
							E('label', { 'class': 'h29k-field' }, [
								E('span', {}, '自适应 CAKE 流控模式'),
								E('select', { 'id': 'h29k-cfg-armode' }, [
									E('option', { 'value': 'off' }, '关闭（零流控开销）'),
									E('option', { 'value': 'ul_only' }, '仅上行抗膨胀（低开销推荐）'),
									E('option', { 'value': 'both' }, '双向全流控（电竞抗延迟）')
								])
							]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '最大允许延迟增量 ΔRTT (ms)'), E('input', { 'id': 'h29k-cfg-delta', 'type': 'number', 'min': '10', 'max': '200' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '双温控保护阈值 (°C)'), E('input', { 'id': 'h29k-cfg-tlimit', 'type': 'number', 'min': '60', 'max': '90' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '手动固定 MTU (0=自动)'), E('input', { 'id': 'h29k-cfg-custom-mtu', 'type': 'number', 'min': '0', 'max': '1500' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '基准下行速率 (Mbps)'), E('input', { 'id': 'h29k-cfg-basedl', 'type': 'number', 'min': '10', 'max': '2000' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '最小 / 最大下行 (Mbps) · 最小'), E('input', { 'id': 'h29k-cfg-mindl', 'type': 'number', 'min': '5', 'max': '1000' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '最大下行上限 (Mbps)'), E('input', { 'id': 'h29k-cfg-maxdl', 'type': 'number', 'min': '20', 'max': '2500' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '基准上行速率 (Mbps)'), E('input', { 'id': 'h29k-cfg-baseul', 'type': 'number', 'min': '5', 'max': '500' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '最小上行下限 (Mbps)'), E('input', { 'id': 'h29k-cfg-minul', 'type': 'number', 'min': '2', 'max': '300' }) ]),
							E('label', { 'class': 'h29k-field' }, [ E('span', {}, '最大上行上限 (Mbps)'), E('input', { 'id': 'h29k-cfg-maxul', 'type': 'number', 'min': '10', 'max': '1000' }) ])
						]),
						E('div', { 'style': 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px' }, [
							E('span', { 'style': 'font-size:12px;color:var(--h29k-muted)' }, '低流量时暂停调速探测，保留温控和连接检查。'),
							E('button', {
								'id': 'h29k-save-eng-btn',
								'type': 'button',
								'class': 'h29k-btn is-primary',
								'click': function() { self._saveEngineConfig(); }
							}, '保存并立即应用')
						])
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
			self._populateEngineForm(engData);
			self._refreshRf(false, false);
			self._refreshQos(false);
			self._checkOta(false, false);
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
