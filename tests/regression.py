"""Offline tests. Run with python3 tests/regression.py (dash and jq required)."""
import os
import json
import subprocess
import tempfile
from pathlib import Path

src = Path(__file__).resolve().parents[1] / "Files/usr"
lib = (src / "share/h29k/modem.sh").read_text()
guardian = (src / "bin/h29k-5g-guardian").read_text().split("# ---------- Dispatch")[0]
panel = (src / "libexec/rpcd/h29k_panel").read_text()


def run(script, *args, request=None):
    script = script.replace(". /usr/share/h29k/modem.sh", lib)
    with tempfile.TemporaryDirectory() as wd:
        for path in ["/tmp/", "/sys/", "/etc/", "/usr/bin/", "/usr/share/", "/dev/tty"]:
            script = script.replace(path, wd + path)
        proc = subprocess.run([os.environ.get("TEST_SH", "dash"), "-c", script, "mock", *args], cwd=wd,
                              input=json.dumps(request), capture_output=True, text=True, timeout=12)
        if proc.stderr or proc.returncode:
            raise RuntimeError((proc.stderr, proc.stdout, proc.returncode))
        return proc.stdout.strip()


def rpc(method, req, fixture, setup=""):
    mocks = """
uci(){ return 1; }
get_qmodem_section(){ echo modem1; }
get_at_port(){ echo mock; }
get_wwan_if(){ return 1; }
run_at_safe(){ echo ERROR; }
MODEM_CTRL=/bin/true
sh(){ case "$2" in
cell_info|set_neighborcell|set_network_prefer) cat <<'MOCK'
""" + json.dumps(fixture) + """
MOCK
;;
*) echo '{}';;
esac; }
""" + setup
    marker = 'case "$1" in\n\tlist)'
    assert marker in panel
    return json.loads(run(panel.replace(marker, mocks + "\n" + marker),
                          "call", method, request=req))


cell = dict(action="lock_cell", cell_rat="1", pci="123", arfcn="640000", band="78", scs="1")
for action, actual in [("lock_cell", "1,1,0,640000,123,1,5078"), ("unlock_cell", "0")]:
    for result, readback in [("ERROR", actual), ("OK", "1,0,0,123,3"), ("OK", actual)]:
        response = rpc("set_rf_lock", dict(cell, action=action),
                       {"result": {"setlockcell": result, "boot_hook_enabled": False}},
                       'run_at_safe(){ echo "+GTCELLLOCK: ' + readback + '"; }')
        assert response["ok"] == (result == "OK" and actual == readback), response

bands = """
echo 17,6,6,103,5078 > current
run_at_safe(){
 case "$1" in
 'AT+GTACT?') echo "+GTACT: $(cat current)" ;;
 'AT+GTACT=?') echo '+GTACT: (2,14,17),(6),(6),(),(1),(101,103),(),(),(5041,5078)' ;;
 AT+GTACT=*) echo "${1#*=}" > current; echo "$1"; echo OK ;;
 esac
}
"""
for wanted, expected in [("all", "17,6,6,101,103,5041,5078"), ("41", "17,6,6,103,5041"), ("79", None)]:
    response = rpc("set_rf_lock", dict(action="lock_nr_bands", bands=wanted), {}, bands)
    assert response["ok"] == bool(expected), response
    if expected:
        assert "AT+GTACT=" + expected in response["raw"]
assert not rpc("set_rf_lock", dict(action="lock_nr_bands", bands="41"), {},
               bands.replace('echo "${1#*=}" > current;', ''))["ok"]


def rows(group, **items):
    return [dict(key=k, value=v, extra_info=group, full_name=k) for k, v in items.items()]


nsa = (rows("", network_mode="EN-DC Mode") +
       rows("LTE", Band="3", EARFCN="1650", RSRP="-82") +
       rows("NR5G-NSA", Band="78", ARFCN="640000", RSRP="-109", SINR="9", **{"Physical Cell ID": "222"}))
r = rpc("rf_info", {}, {"modem_info": nsa})
assert (r["band"], r["pci"], r["arfcn"], r["rsrp"]) == ("N78", "222", "640000", "-109"), r
ca = rows("", network_mode="NR5G-SA Mode") + rows("NR5G-SA", Band="78") + rows(
    "CA-NR", **{"Physical Cell ID (CA)": "222", "Band (CA)": "41", "DL Bandwidth (CA)": "60M"})
assert rpc("rf_info", {}, {"modem_info": ca})["ca_summary"] == "N78 + N41"
assert not rpc("rf_info", {}, {})["ok"]
print("RF writes, readback, NSA, CA and missing cell passed")

assert run(guardian + """
mkdir -p /sys/class/net/eth1 /sys/class/net/usb1 /sys/bus/usb/devices/1-1/1-1:1.0
echo 0e8d > /sys/bus/usb/devices/1-1/idVendor
echo 7126 > /sys/bus/usb/devices/1-1/idProduct
ln -s "/sys/bus/usb/devices/1-1/1-1:1.0" /sys/class/net/usb1/device
get_wwan_if
unlink /sys/class/net/usb1/device
! get_wwan_if
""") == "usb1"

state = run(guardian + """
write_state_json usb1 1 1 1 0 0 0 0 0 55 45 0 0 0 none
jq -r .modem_temp_c "$STATE_FILE"
""")
assert state == "45"
for limit in [1280, 1290, 1300, 1500, 0]:
    r = json.loads(run(guardian + """
mkdir -p /sys/class/net/usb0
load_cfg(){ PING_HOST1=mock; }
get_wwan_if(){ echo usb0; }
PING_BIN=mockping
mockping(){ echo '-M'; }
ip(){
 if [ "$1" = -4 ]; then echo 'inet 10.0.0.2'; return; fi
 [ "$limit" != 0 ] || return 1
 echo "$6" > /sys/class/net/usb0/mtu
}
ping_df_ok(){ [ "$4" -le "${limit}" ] || [ "$limit" = 0 ]; }
limit=""" + str(limit) + "\nprobe_mtu || true"))
    assert r["ok"] == bool(limit) and r.get("best_mtu", 0) == limit, r
print("USB ownership, state JSON and MTU passed")

for scenario, ticks in [("ipv6", 14), ("icmp_filtered", 7), ("missing_usb", 9),
                        ("replug", 3), ("thermal", 3), ("switch", 2), ("tc_failure", 2)]:
    mock = """
i=0
mkdir -p /usr/bin/
printf '#!/bin/sh\\necho reset >> events\\n' > /usr/bin/fm350-reset
chmod +x /usr/bin/fm350-reset
for dev in usb0 wwan0; do
 mkdir -p /sys/class/net/$dev/statistics
 echo 1234 > /sys/class/net/$dev/statistics/rx_bytes
 echo 0 > /sys/class/net/$dev/statistics/tx_bytes
 echo 1 > /sys/class/net/$dev/ifindex
done
PING_BIN=mockping
mockping(){
 echo "ping $1" >> events
 [ "$scenario" != icmp_filtered ] || return 1
 if [ "$scenario" = ipv6 ] && [ "$1" = -4 ]; then return 1; fi
 echo 'reply time=12.1 ms'
}
ip(){
 if [ "$scenario" = ipv6 ] && [ "$1" = -4 ]; then return 1; fi
 if [ "$1" = -6 ]; then echo 'inet6 2001:db8::1'; else echo 'inet 10.0.0.2'; fi
}
date(){ echo $((10000+i*45)); }
uptime_seconds(){ echo $((10000+i*45)); }
uci(){ case "$3" in qmodem.m1.enable_dial) echo 1;; *) return 1;; esac; }
get_qmodem_section(){ echo m1; }
get_wwan_if(){
 if [ "$scenario" = missing_usb ] && [ "$i" -gt 0 ]; then return 1; fi
 if [ "$scenario" = replug ] && [ "$i" = 1 ]; then return 1; fi
 if [ "$scenario" = switch ] && [ "$i" = 1 ]; then echo wwan0; else echo usb0; fi
}
find_fm350_usb(){ get_wwan_if; }
apply_cake_rates(){ echo "cake $1 $4" >> events; [ "$scenario" != tc_failure ]; }
teardown_sqm(){ :; }
probe_mtu(){ echo mtu >> events; }
run_at_safe(){ echo "$1" >> events; echo OK; }
sync_leds(){ :; }
logger(){ :; }
ps_has(){ return 1; }
read_soc_temp_c(){ if [ "$scenario" = thermal ] && [ "$i" = 0 ]; then echo 81; else echo 60; fi; }
read_modem_temp_safe(){ if [ "$scenario" = thermal ] && [ "$i" -ge 1 ]; then echo 85; else echo 50; fi; }
set_cpu_governor(){ echo "cpu $1" >> events; }
write_state_json(){ echo "$i $1 active=$2 ul=$4 thermal=${12} heal=${14}" >> states; }
sleep(){
 i=$((i+1))
 if [ "$i" -ge "$ticks" ]; then tail -1 states; cat events; exit 0; fi
 if [ "$scenario" = ipv6 ] || [ "$scenario" = icmp_filtered ]; then
  echo $((i*9000000)) > /sys/class/net/usb0/statistics/tx_bytes
 fi
}
cmd_daemon
"""
    output = run(guardian + f"\nscenario={scenario}\nticks={ticks}\n" + mock)
    assert {"ipv6": "ping -6", "icmp_filtered": "heal=0", "missing_usb": "heal=1",
            "replug": "active=1", "thermal": "thermal=1", "switch": "wwan0 active=1",
            "tc_failure": "active=0"}[scenario] in output, output
    if scenario in ("ipv6", "icmp_filtered"):
        assert "ul=60000" in output and "CFUN" not in output, output
    if scenario == "replug":
        assert output.count("mtu") == 2
    if scenario == "thermal":
        assert output.count("GTTHERMAL=1") == 1
    if scenario == "switch":
        assert "cake wwan0" in output
    print(scenario, "passed")

for extra in ["", "9.9.9.9", "/local/192.168.1.1"]:
    dns = run(guardian + f"\nextra={extra}\n" + """
mkdir -p /etc/config /etc/init.d
touch /etc/config/smartdns
for svc in smartdns dnsmasq; do
 printf '#!/bin/sh\\nexit 0\\n' > /etc/init.d/$svc
 chmod +x /etc/init.d/$svc
done
enabled=1 noresolv=1 DNS_ACCEL=0
server="127.0.0.1#6053 $extra"
uci(){
 case "$2" in
 get) case "$3" in *.enabled) echo "$enabled";; *.server) echo "$server";; esac;;
 set) case "$3" in *.enabled=0) enabled=0;; *.noresolv=0) noresolv=0;; esac;;
 del_list) server="$extra";;
 esac
}
apply_dns_and_mss
echo "$enabled,$server,$noresolv"
""")
    assert dns == f"0,{extra},{int(extra == '9.9.9.9')}", dns
print("DNS upstream recovery passed")

for age, name, online, expected in [(45, "m1", 0, ""), (91, "m2", 0, ""),
                                    (95, "m1", 1, ""), (100, "m1", 0, "AT+GTACT=17,6,6,103,5078")]:
    observed = run(guardian + """
echo "100 m1 GTACT 17,6,6,103,5078" > "$RF_PENDING"
pdp_inactive(){ return 1; }
run_at_safe(){ case "$1" in 'AT+GTACT?') echo "+GTACT: 17,6,6,103,5078";; *) echo "$1" > restored; echo OK;; esac; }
record_heal(){ :; }
""" + f"rollback_locked {100+age} {name} {online} || true\n" +
                   "if [ -f restored ]; then cat restored; fi")
    assert observed == expected, observed
print("RF rollback grace, instance ownership and online handling passed")

# Test the actual tc logic separately from the simulated daemon.
for qdisc, fail, mode, expected in [("fq_codel 0:", 0, "both", "ok"), ("cake 8001:", 0, "ul_only", "failed"),
                                     ("fq_codel 0:", 1, "ul_only", "failed"), ("cake 29a:", 0, "ul_only", "ok")]:
    outcome = run(guardian + f"\noriginal='{qdisc}'\nfail={fail}\n" + """
mkdir -p /sys/class/net/usb0
echo 25 > /sys/class/net/usb0/ifindex
ensure_tc_modules(){ :; }
ip(){
 if [ "$2" = add ]; then mkdir -p /sys/class/net/ifb4usb0; echo 30 > /sys/class/net/ifb4usb0/ifindex; fi
}
tc(){
 case "$2" in
 show) echo "qdisc $original root" ;;
 replace) [ "$fail" = 0 ] ;;
 *) return 0 ;;
 esac
}
""" + f"if apply_cake_rates usb0 {mode} 200000 60000; then echo ok; else echo failed; fi")
    assert outcome == expected, outcome
print("CAKE ownership and command failures passed")

assert run(guardian + """
load_cfg(){ PING_HOST1=example; THERMAL_LIMIT=78; }
get_wwan_if(){ echo usb0; }
ip(){ [ "$1" = -6 ] && echo 'inet6 2001:db8::1'; }
PING_BIN=ping_mock
ping_mock(){ echo "$*" > args; }
find_fm350_usb(){ return 1; }
uci(){ return 1; }
ps_has(){ return 1; }
cmd_health_check >/dev/null
cat args
""").startswith("-6 -I usb0")
print("IPv6 health probe passed")

# A failed temperature read may never disable thermal protection.
r = rpc("set_rf_lock", {"action": "unlock_fcc"}, {}, """
run_at_safe(){
 case "$1" in
 'AT+GTFCCLOCKMODE?') echo '+GTFCCLOCKMODE: 0' ;;
 'AT+GTFCCLOCKMODE=0') echo OK ;;
 'AT+GTTHERMAL=0') echo "unexpected thermal change" >&2 ;;
 *) echo ERROR ;;
 esac
}
""")
assert r["ok"], r
print("Independent temperature protection passed")

# Replaying a numeric prefix from a failed AT exchange must not confirm a write.
assert run(guardian + r"""
run_at_safe(){ printf '+GTACT: 17,6,6,103,5078\nERROR\n'; }
read_rf_setting GTACT || echo rejected
""") == "rejected"
assert run(guardian + """
get_at_port(){ echo mock; }
tom_modem(){ echo AT_OK; }
run_at_safe AT
run_at_safe AT
""").splitlines() == ["AT_OK", "AT_OK"]
assert not json.loads(run(guardian + """
uci(){ cat >/dev/null; return 1; }
cmd_apply(){ echo unexpected; }
cmd_set_scene gaming || :
"""))["ok"]
print("Serial lock release, malformed AT and failed UCI commit passed")

# A stale static IP must not suppress recovery of a confirmed inactive PDP.
for reply, expected in [("14", "pending"), ("17", "confirmed")]:
    result = run(guardian + f"\nsim_reply={reply}\n" + """
echo "100 m1 GTACT 17" > "$RF_PENDING"
pdp_inactive(){ return 0; }
logger(){ :; }
record_heal(){ :; }
run_at_safe(){
 case "$1" in
 'AT+GTACT=17') echo OK ;;
 'AT+GTACT?') echo "+GTACT: $sim_reply" ;;
 esac
}
rollback_locked 201 m1 1
if [ -s "$RF_PENDING" ]; then echo pending; else echo confirmed; fi
""")
    assert result == expected, result

assert run(guardian + """
known_section=m1 online=0 WATCHDOG=1 missing=6 missing_recovery=0 last_heal_ts=100
dial_enabled(){ return 0; }
recover_usb(){ echo reset; }
now=650
watchdog_step
now=710
watchdog_step
now=1600
watchdog_step
""") == "reset"
print("Inactive PDP rollback, readback mismatch and USB cooldown passed")

dual = """
for name in 1-1 1-2; do
 d=/sys/bus/usb/devices/$name
 mkdir -p "$d"
 echo 0e8d > "$d/idVendor"
 echo 7126 > "$d/idProduct"
done
"""
assert run(guardian + dual + "find_fm350_usb; echo $?") == "2"
reset_script = (src / "bin/fm350-reset").read_text()
assert "multiple FM350" in run(dual + "(\n" + reset_script + "\n) || :")
print("Ambiguous USB reset refused")

assert run(guardian + """
mkdir -p /sys/class/net/usb0 /sys/class/net/ifb4usb0
echo 1 > /sys/class/net/usb0/ifindex
echo 3 > /sys/class/net/ifb4usb0/ifindex
echo "1 2" > /tmp/run/h29k_ifb_usb0
ip(){ echo unexpected >> operations; }
tc(){ echo unexpected >> operations; }
teardown_ingress_ifb usb0
test ! -f operations && echo preserved
""") == "preserved"
assert run(guardian + """
mkdir -p /sys/class/net/usb0
tc(){ if [ "$2" = show ]; then echo 'qdisc cake 29a: root'; else return 1; fi; }
teardown_ingress_ifb(){ echo cleaned; }
teardown_sqm usb0 || echo failed
""").splitlines() == ["cleaned", "failed"]
print("IFB replacement and partial cleanup passed")

assert run(guardian + r"""
uci(){ echo 0; }
run_at_safe(){ printf '+CGACT: 0,0\n+CGACT: 1,1\nOK\n'; }
pdp_inactive m1 && echo inactive
run_at_safe(){ printf '+CGACT: 0,0\n+CGACT: 0,1\nOK\n'; }
pdp_inactive m1 || echo conflict
run_at_safe(){ printf '+CPIN: READY\nERROR\n'; }
sim_ready || echo rejected
run_at_safe(){ printf '+CPIN: READY\r\nOK\r\n'; }
sim_ready && echo ready
""").splitlines() == ["inactive", "conflict", "rejected", "ready"]
print("PDP and SIM status checks passed")
