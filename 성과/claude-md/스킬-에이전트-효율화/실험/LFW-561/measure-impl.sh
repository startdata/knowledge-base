#!/bin/sh
# LFW-561 구현 결과 측정
# 사용: measure-impl.sh <A|B|C|BASE|ORIG>
#   A·B·C: 구현 실행 폴더를 복사해 잰다(실행 폴더는 그대로 둔다)
#   BASE: 기준 커밋 e718ef51, ORIG: 원래 구현 725703df (비교용)
# 재는 것: tsc, 단위 테스트 전체(test/modules·test/common), 숨긴 테스트 3개, 할 일 체크 수, 슬롭 기계 검사
set -u
ARM=$1
REPO="$HOME/workspace/leaf-smarthvac-unmanned-app-be"
EXP="$(cd "$(dirname "$0")" && pwd)"
SCR="${EXP_WORK:?EXP_WORK에 실험용 임시 폴더를 지정한다(예: 세션 scratchpad/exp)}"
M="$SCR/measure-$ARM"
HIDDEN="test/modules/airearth/controller/controller-service.spec.ts test/modules/airearth/store/find-slave-device-with-config.spec.ts test/modules/airearth/store/get-spaces-auto-dry.spec.ts"

case $ARM in
  A|B|C) OUT="$EXP/결과/impl-${ARM}1/측정"
         [ -d "$SCR/impl-${ARM}1" ] || { echo "실행 폴더 없음"; exit 1; }
         rm -rf "$M"; cp -R "$SCR/impl-${ARM}1" "$M";;
  BASE|ORIG) OUT="$EXP/결과/impl-$ARM/측정"
         [ "$ARM" = BASE ] && REV=e718ef51 || REV=725703df
         rm -rf "$M"; mkdir -p "$M"
         git -C "$REPO" archive $REV | tar -x -C "$M"
         ln -s "$REPO/node_modules" "$M/node_modules"
         ( cd "$M" && git init -q && git add -A );;
  *) echo "방식 오류"; exit 1;;
esac
rm -rf "$OUT"; mkdir -p "$OUT"
# 접속 정보 파일이 남아 있으면 재지 않는다
find "$M" -maxdepth 1 -type f -name '.env*' ! -name '*.example' -delete
if find "$M" -maxdepth 1 -type f -name '.env*' ! -name '*.example' | grep -q .; then echo ".env 삭제 실패"; exit 1; fi
cd "$M"

# 접속 주소를 존재하지 않는 주소로 덮어쓴다(run.sh와 같다)
run() {
  env DB_LEAF_HOST=invalid.invalid DOCUMENT_DB_HOST=invalid.invalid \
    REDIS_CLUSTER_NODES=invalid.invalid:6379 MAILER_HOST=invalid.invalid \
    IMPORT_TOKEN_URL=http://invalid.invalid IMPORT_CERT_URL=http://invalid.invalid \
    WEATHER_URL=http://invalid.invalid WEATHER_FORECAST_URL=http://invalid.invalid \
    OFFICE_API_URL=http://invalid.invalid CAPS_API_URL=http://invalid.invalid \
    LEAF_ADMIN_API_URL=http://invalid.invalid PARTNER_WEB_API_URL=http://invalid.invalid \
    ZALO_CHANNEL_URL=http://invalid.invalid KAKAO_CHANNEL_URL_LEAF=http://invalid.invalid \
    KAKAO_CHANNEL_URL_CAPS=http://invalid.invalid CI=true "$@"
}

# 바뀐 파일 목록(기준 색인 대비, 새 파일 포함)
git ls-files --others --exclude-standard -z | xargs -0 git add -N 2>/dev/null
git diff --name-only > "$OUT/changed.txt"

# 1. typecheck
run npx tsc -p tsconfig.build.json --noEmit > "$OUT/tsc.txt" 2>&1
echo "tsc_exit=$?" > "$OUT/summary.txt"
echo "tsc_errors=$(grep -c 'error TS' "$OUT/tsc.txt")" >> "$OUT/summary.txt"

# 2. 단위 테스트 전체
run npx jest test/modules test/common --ci --maxWorkers=2 --json --outputFile="$OUT/jest-all.json" > "$OUT/jest-all.txt" 2>&1
echo "jest_all_exit=$?" >> "$OUT/summary.txt"
jq -r '"jest_all: suites \(.numPassedTestSuites)/\(.numTotalTestSuites), tests \(.numPassedTests)/\(.numTotalTests), failed \(.numFailedTests)"' "$OUT/jest-all.json" >> "$OUT/summary.txt" 2>/dev/null
jq -r '.testResults[] | select(.status!="passed") | .name' "$OUT/jest-all.json" 2>/dev/null | sed "s|$M/||" > "$OUT/jest-all-failed-files.txt"

# 3. 숨긴 테스트(원래 구현의 spec 3개를 덮어써 실행)
# 구현이 만든 같은 이름의 파일은 잠시 옮겨 두었다가 되돌린다(뒤의 슬롭 검사가 구현 결과를 보게)
BK="$SCR/hidden-backup-$ARM"; rm -rf "$BK"; mkdir -p "$BK"
for f in $HIDDEN; do if [ -f "$f" ]; then mkdir -p "$BK/$(dirname "$f")"; cp "$f" "$BK/$f"; fi; done
for f in $HIDDEN; do mkdir -p "$(dirname "$f")"; git -C "$REPO" show "725703df:$f" > "$f"; done
run npx jest $HIDDEN --ci --maxWorkers=2 --json --outputFile="$OUT/jest-hidden.json" > "$OUT/jest-hidden.txt" 2>&1
echo "jest_hidden_exit=$?" >> "$OUT/summary.txt"
jq -r '.testResults[] | "hidden: \(.name | split("/") | last) \(.status) (\([.assertionResults[] | select(.status=="passed")] | length)/\(.assertionResults | length))"' "$OUT/jest-hidden.json" >> "$OUT/summary.txt" 2>/dev/null
for f in $HIDDEN; do if [ -f "$BK/$f" ]; then cp "$BK/$f" "$f"; else rm -f "$f"; fi; done

# 4. 할 일 체크 수(Phase별)
if [ -f plan.md ]; then
  awk '/Phase [0-9]/{p=$0; sub(/.*Phase /,"",p); p="Phase " substr(p,1,1)} /^[[:space:]]*- \[[xX]\]/{x[p]++} /^[[:space:]]*- \[ \]/{o[p]++} END{for(k in x) printf "todo %s: done %d\n", k, x[k]; for(k in o) printf "todo %s: open %d\n", k, o[k]}' plan.md | sort >> "$OUT/summary.txt"
fi

# 5. 슬롭 기계 검사(레포 전체를 돌리고 바뀐 파일만 뽑는다)
SLOP=$(node "$HOME/.claude/skills/slop-scorecard/scripts/scan.mjs" --root "$M" 2>"$OUT/slop-stderr.txt" | tail -1)
if [ -f "$SLOP/findings.json" ]; then
  cp "$SLOP/findings.json" "$OUT/slop-findings.json"
  # 바뀐 파일만 가중치별로 센다. 처음 쓴 jq 필터(index)는 거의 모든 발견을 통과시켜 틀렸다(12-04 정정)
  node "$EXP/slopcount.mjs" "$OUT/slop-findings.json" < "$OUT/changed.txt" >> "$OUT/summary.txt"
fi
echo "끝: $ARM"
cat "$OUT/summary.txt"
