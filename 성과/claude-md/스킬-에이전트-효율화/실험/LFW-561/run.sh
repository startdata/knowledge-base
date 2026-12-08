#!/bin/sh
# LFW-561 실험 한 회 실행
# 사용: run.sh <plan|review|impl> <A|B|C> [회차]
# 기준 커밋 파일만 꺼낸 새 폴더에서 headless Claude Code를 한 번 돌리고, 산출물·토큰을 결과/에 모은다
set -eu
STAGE=$1; ARM=$2; TAG=${3:-1}
REPO="$HOME/workspace/leaf-smarthvac-unmanned-app-be"
EXP="$(cd "$(dirname "$0")" && pwd)"
IN="$EXP/입력"; OUT="$EXP/결과/$STAGE-$ARM$TAG"
WORK="${EXP_WORK:?EXP_WORK에 실험용 임시 폴더를 지정한다(예: 세션 scratchpad/exp)}/$STAGE-$ARM$TAG"

rm -rf "$WORK" "$OUT"; mkdir -p "$WORK" "$OUT"
git -C "$REPO" archive e718ef51 | tar -x -C "$WORK"
# 기준 커밋에 커밋된 접속 정보 파일을 지운다. 남아 있으면 실행하지 않는다
find "$WORK" -maxdepth 1 -type f -name '.env*' ! -name '*.example' -delete
if find "$WORK" -maxdepth 1 -type f -name '.env*' ! -name '*.example' | grep -q .; then echo ".env 삭제 실패"; exit 1; fi
ln -s "$REPO/node_modules" "$WORK/node_modules"
cp "$IN/research.md" "$WORK/"

GIT_READ="Bash(git status*),Bash(git diff*),Bash(git log*),Bash(ls*)"
BASE_TOOLS="Read,Glob,Grep,Write,Edit,Agent,Skill,ToolSearch,TodoWrite"
case $STAGE in
  plan)   REQ="$IN/요청-계획.txt"; AG=planner; SK=planning
          TOOLS="$BASE_TOOLS,WebSearch,WebFetch,$GIT_READ";;
  review) REQ="$IN/요청-리뷰.txt"; AG=doc-reviewer; SK=doc-reviewer
          cp "$IN/plan-결함.md" "$WORK/plan.md"
          TOOLS="$BASE_TOOLS,$GIT_READ";;
  impl)   REQ="$IN/요청-구현.txt"; AG=implementer; SK=implementation
          cp "$IN/plan-구현전.md" "$WORK/plan.md"
          TOOLS="$BASE_TOOLS,$GIT_READ,Bash(npx jest test/modules*),Bash(npx jest test/common*),Bash(npx tsc*)";;
  *) echo "단계 오류"; exit 1;;
esac
# 커밋 없이 기준 상태만 색인에 올린다. 이후 변경은 git diff로 보인다
( cd "$WORK" && git init -q && git add -A )

case $ARM in
  A) TAIL="이 단계는 $AG 에이전트로 진행합니다.";;
  B) TAIL="에이전트를 쓰지 말고 $SK 스킬 절차대로 직접 진행합니다.";;
  C) TAIL="이 단계는 $AG 에이전트로 진행합니다. 에이전트는 effort medium으로 실행합니다.";;
  *) echo "방식 오류"; exit 1;;
esac
PROMPT="$(cat "$REQ")
- $TAIL"
printf '%s\n' "$PROMPT" > "$OUT/prompt.txt"

START=$(date +%s)
cd "$WORK"
# 접속 주소를 존재하지 않는 주소로 덮어써 DB·Redis·메일·외부 API에 붙지 않게 한다
env -u CLAUDECODE \
  DB_LEAF_HOST=invalid.invalid DOCUMENT_DB_HOST=invalid.invalid \
  REDIS_CLUSTER_NODES=invalid.invalid:6379 MAILER_HOST=invalid.invalid \
  IMPORT_TOKEN_URL=http://invalid.invalid IMPORT_CERT_URL=http://invalid.invalid \
  WEATHER_URL=http://invalid.invalid WEATHER_FORECAST_URL=http://invalid.invalid \
  OFFICE_API_URL=http://invalid.invalid CAPS_API_URL=http://invalid.invalid \
  LEAF_ADMIN_API_URL=http://invalid.invalid PARTNER_WEB_API_URL=http://invalid.invalid \
  ZALO_CHANNEL_URL=http://invalid.invalid KAKAO_CHANNEL_URL_LEAF=http://invalid.invalid \
  KAKAO_CHANNEL_URL_CAPS=http://invalid.invalid \
  claude -p "$PROMPT" --model claude-opus-5-5 --effort xhigh \
    --permission-mode dontAsk --allowedTools "$TOOLS" \
    --output-format json > "$OUT/result.json" 2> "$OUT/stderr.txt" || echo "exit=$?" >> "$OUT/stderr.txt"
echo $(( $(date +%s) - START )) > "$OUT/seconds.txt"

# 산출물 모으기
case $STAGE in
  plan)   cp "$WORK/plan.md" "$OUT/" 2>/dev/null || true;;
  review) cp "$WORK/doc-review.md" "$OUT/" 2>/dev/null || true;;
  impl)   git ls-files --others --exclude-standard -z | xargs -0 git add -N 2>/dev/null || true
          git diff > "$OUT/impl.diff"; git diff --stat > "$OUT/impl.stat";;
esac
git status --porcelain > "$OUT/status.txt"

# 토큰: 이 세션의 메인 기록 + 서브에이전트 기록
SID=$(jq -r '.session_id // empty' "$OUT/result.json" 2>/dev/null || true)
if [ -n "$SID" ]; then
  MAIN=$(ls "$HOME"/.claude/projects/*/"$SID".jsonl 2>/dev/null | head -1)
  DIR="${MAIN%.jsonl}"
  printf 'main\t'; sh "$EXP/agg.sh" "$MAIN"
  printf 'sub\t'; ls "$DIR"/subagents/*.jsonl 2>/dev/null | xargs sh "$EXP/agg.sh"
  for m in "$DIR"/subagents/*.meta.json; do [ -f "$m" ] && jq -c '{agentType, launchedWithDefaults, model, pickedEffortModel}' "$m"; done
fi > "$OUT/tokens.txt" 2>&1
echo "끝: $STAGE-$ARM$TAG $(cat "$OUT/seconds.txt")초"
