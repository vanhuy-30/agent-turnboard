#!/bin/sh
# Draft of the real hook, used here only to measure speed.
exec 2>/dev/null
umask 077
out="${TURNBOARD_HOME:-$HOME/.turnboard}/spool"
[ -d "$out" ] || exit 0
tmp=$(mktemp "$out/.tmp.XXXXXXXX") || exit 0
/usr/bin/jq -c '{session_id, cwd, hook_event_name, tool_name, agent_id, notification_type, last_assistant_message: ((.last_assistant_message // "") | .[-500:])}' > "$tmp" \
  && mv "$tmp" "$out/$(basename "$tmp" | cut -c6-).json" || rm -f "$tmp"
exit 0
