# Shared by Guardian and rpcd. Never guess an Ethernet interface or serial port.
find_fm350_usb() {
	local dev found=""
	for dev in /sys/bus/usb/devices/*; do
		[ -r "$dev/idVendor" ] && [ "$(cat "$dev/idVendor")" = 0e8d ] || continue
		case "$(cat "$dev/idProduct")" in 7126|7127) ;; *) continue ;; esac
		[ -z "$found" ] || return 2
		found=$(readlink -f "$dev") || return 1
	done
	[ -n "$found" ] && printf '%s\n' "$found"
}

get_qmodem_section() {
	local usb s path found=""
	usb=$(find_fm350_usb) || return 1
	for s in $(uci -q show qmodem | awk -F'[.=]' '/=modem-device$/{print $2}'); do
		[ "$(uci -q get "qmodem.$s.state")" != disabled ] || continue
		path=$(uci -q get "qmodem.$s.path") || continue
		[ "$(readlink -f "$path")" = "$usb" ] || continue
		[ -z "$found" ] || return 1
		found="$s"
	done
	[ -n "$found" ] && printf '%s\n' "$found"
}

get_at_port() {
	local s port usb
	s=$(get_qmodem_section) || return 1
	port=$(uci -q get "qmodem.$s.override_at_port")
	[ -n "$port" ] || port=$(uci -q get "qmodem.$s.at_port")
	case "$port" in /dev/ttyUSB*|/dev/ttyACM*) ;; *) return 1 ;; esac
	[ -c "$port" ] || return 1
	usb=$(find_fm350_usb) || return 1
	case "$(readlink -f "/sys/class/tty/${port##*/}/device")" in
		"$usb"/*) printf '%s\n' "$port" ;;
		*) return 1 ;;
	esac
}

get_wwan_if() {
	local usb d found=""
	usb=$(find_fm350_usb) || return 1
	for d in /sys/class/net/*; do
		[ -L "$d/device" ] || continue
		case "$(readlink -f "$d/device")" in
			"$usb"/*) [ -z "$found" ] || return 1; found=${d##*/} ;;
		esac
	done
	[ -n "$found" ] && printf '%s\n' "$found"
}

at_ok() {
	printf '%s\n' "$1" | tr -d '\r' | awk '/ERROR/{bad=1} /^[[:space:]]*OK[[:space:]]*$/{ok=1} END{exit (!ok || bad)}'
}

RF_PENDING=/tmp/run/h29k_rf_pending

wwan_has_global_ip() {
	[ -n "$1" ] || return 1
	ip -4 -o addr show dev "$1" scope global 2>/dev/null | grep -q 'inet ' ||
		ip -6 -o addr show dev "$1" scope global 2>/dev/null | grep -q 'inet6 '
}

# Only accept numeric response fields. A transport OK alone is insufficient.
read_rf_setting() {
	local reply
	reply=$(run_at_safe "AT+$1?") || return 1
	printf '%s\n' "$reply" | tr -d ' \r' | awk -F: -v key="+$1" '
		/ERROR/ {bad=1}
		$1==key && NF==2 && $2~/^[0-9][0-9,]*$/ {value=$2; count++}
		END {if (bad || count!=1) exit 1; print value}'
}

# Kernel locks survive clock corrections and release automatically on process exit.
# FD 7 serializes whole radio changes, FD 8 serializes individual AT commands.
RF_LOCK=/tmp/lock/h29k_rf.flock
run_at_safe() (
	local port ubus_flag=""
	command -v tom_modem >/dev/null 2>&1 || return 1
	exec 8>/tmp/lock/h29k_at.flock
	flock -w 3 8 || return 1
	port=$(get_at_port) || return 1
	if (ps w 2>/dev/null || ps) | grep -Eq '[u]bus_at_daemon|[u]bus-at-daemon'; then
		ubus_flag=-u
	fi
	tom_modem $ubus_flag -d "$port" -o a -c "$1" -t 2 2>/dev/null
)

uptime_seconds() {
	local up rest
	read -r up rest < /proc/uptime || return 1
	printf '%s\n' "${up%%.*}"
}
