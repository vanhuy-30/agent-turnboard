#!/bin/sh
# Records one raw hook event, only for sessions opened inside ~/turnboard-lab.
# Events of any other session are never written to disk.
# Always exits 0 and prints nothing, so it can never affect a session.
exec 2>/dev/null
umask 077
lab="$HOME/turnboard-lab"
out="$HOME/.turnboard-lab/events"
[ -d "$out" ] || exit 0
payload=$(cat)
cwd=$(printf '%s' "$payload" | /usr/bin/jq -r '.cwd // ""')
case "$cwd" in "$lab"|"$lab"/*) ;; *) exit 0 ;; esac
tmp=$(mktemp "$out/.tmp.XXXXXXXX") || exit 0
printf '%s' "$payload" > "$tmp" && mv "$tmp" "$out/$(basename "$tmp" | cut -c6-).json"
exit 0
