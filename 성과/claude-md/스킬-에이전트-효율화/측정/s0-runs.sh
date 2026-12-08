#!/bin/sh
# 재작업·지적 수: 구현·리뷰·계획 에이전트 실행마다 반환 횟수와 반환 내용의 판정을 뽑는다
# 사용: sh s0-runs.sh <시작일 YYYY-MM-DD> <끝일(미포함) YYYY-MM-DD>   (날짜는 기록의 UTC 날짜)
# 출력: 종류, 날짜, 반환 횟수(SubagentHandback 호출 수, 2 이상이면 재개), 판정 목록,
#       effort(그 실행 메시지에서 가장 많은 값), "## 확인 필요"로 시작한 반환 수, 세션 앞 8자
# 재개 중 "## 확인 필요" 반환으로 생긴 것은 질문 때문이라 재작업과 따로 본다(12-07 멈춤 조건 변경)
# 실험용 scratchpad 프로젝트는 뺀다
S=$1; E=$2
for m in ~/.claude/projects/*/*/subagents/*.meta.json; do
  case "$m" in *scratchpad*) continue;; esac
  t=$(jq -r .agentType "$m")
  case "$t" in implementer|reviewer|doc-reviewer|planner) ;; *) continue;; esac
  f="${m%.meta.json}.jsonl"
  ts=$(jq -r 'select(.timestamp!=null) | .timestamp' "$f" 2>/dev/null | head -1 | cut -c1-10)
  [ "$ts" \< "$S" ] && continue
  [ "$ts" \< "$E" ] || continue
  hb=$(jq -r 'select(.type=="assistant") | .message.content[]? | select(.type=="tool_use" and .name=="SubagentHandback") | .name' "$f" 2>/dev/null | wc -l | tr -d ' ')
  v=$(jq -r 'select(.type=="assistant") | .message.content[]? | select(.type=="tool_use" and .name=="SubagentHandback") | (.input|tostring)' "$f" 2>/dev/null \
    | grep -oE 'CHANGES_REQUIRED|APPROVED_WITH_NOTES|REVISION_REQUIRED|LGTM|APPROVED' | paste -sd, -)
  ef=$(jq -r 'select(.type=="assistant" and .effort!=null) | .effort' "$f" 2>/dev/null | sort | uniq -c | sort -rn | awk 'NR==1{print $2}')
  q=$(jq -r 'select(.type=="assistant") | .message.content[]? | select(.type=="tool_use" and .name=="SubagentHandback") | (.input|tostring)' "$f" 2>/dev/null \
    | grep -c '^[^#]*## 확인 필요' )
  s=$(basename "$(dirname "$(dirname "$f")")" | cut -c1-8)
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$t" "$ts" "$hb" "${v:--}" "${ef:--}" "$q" "$s"
done | sort -k2
