#!/bin/sh
# 사용: agg.sh <jsonl 파일들> — 메시지 id로 중복 제거 후 토큰 합계(입력·캐시생성·캐시읽기·출력) 출력
for f in "$@"; do
  jq -r 'select(.type=="assistant" and .message.usage!=null and .timestamp>="2026-12-01") | [.message.id, (.message.usage.input_tokens//0), (.message.usage.cache_creation_input_tokens//0), (.message.usage.cache_read_input_tokens//0), (.message.usage.output_tokens//0)] | @tsv' "$f" 2>/dev/null
done | awk -F'\t' '{last[$1]=$0} END{for(k in last){split(last[k],a,"\t"); i+=a[2]; cc+=a[3]; cr+=a[4]; o+=a[5]; n++} printf "%d\t%d\t%d\t%d\t%d\n", n, i, cc, cr, o}'
