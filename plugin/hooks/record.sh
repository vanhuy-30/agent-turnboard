#!/bin/sh
# Hands one slimmed-down event to Turnboard. It must never slow or stop a session, so it stays
# silent, always succeeds, and never writes commands, tool output or what the user typed.
exec 2>/dev/null
umask 077
spool="${TURNBOARD_HOME:-$HOME/.turnboard}/spool"
[ -d "$spool" ] || exit 0
tmp=$(mktemp "$spool/.tmp.XXXXXXXXXXXX") || exit 0
if /usr/bin/jq -ce \
  --arg attended "${CLAUDE_CODE_SESSION_ATTENDED:-}" \
  --arg host "${CLAUDE_CODE_HOST_SESSION_ID:-}" '{
    session_id, cwd, hook_event_name, tool_name, agent_id, source,
    last_assistant_message: ((.last_assistant_message // "") | .[-500:]),
    background_types: [(.background_tasks // [])[].type],
    auto_prompt: ((.prompt // "") | startswith("<task-notification>")),
    attended: $attended,
    host_session_id: $host
  }' > "$tmp" && [ -s "$tmp" ]
then mv "$tmp" "$spool/${tmp##*/.tmp.}.json"
else rm -f "$tmp"
fi
exit 0
