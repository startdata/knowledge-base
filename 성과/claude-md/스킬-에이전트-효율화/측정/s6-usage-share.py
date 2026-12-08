#!/usr/bin/env python3
# 사용량 비중: 기간 안 assistant 메시지 사용량을 원문 B 가중치($)로 바꿔 메인·에이전트 종류별로 더한다(원문 A·B를 기간 두 끝으로 묶은 것).
# 메시지 id로 중복을 없앤다(사용량은 마지막 기록). scratchpad 프로젝트(실험·점검 세션)는 뺀다.
# 사용: python3 -I s6-usage-share.py <시작일 YYYY-MM-DD> <끝일(미포함) YYYY-MM-DD>   (날짜는 기록의 UTC 날짜)
# 출력(탭): 종류, 실행 수(메인은 세션 수), 메시지 수, $, 비중 %
import glob, json, os, sys
from collections import defaultdict

start, end = sys.argv[1], sys.argv[2]
root = os.path.expanduser("~/.claude/projects")


def cost(u):
    cc = u.get("cache_creation") or {}
    c5 = cc.get("ephemeral_5m_input_tokens", 0) if cc else (u.get("cache_creation_input_tokens", 0) or 0)
    c1 = cc.get("ephemeral_1h_input_tokens", 0) if cc else 0
    return ((u.get("input_tokens", 0) or 0) * 4 + (c5 or 0) * 5 + (c1 or 0) * 8
            + (u.get("cache_read_input_tokens", 0) or 0) * 0.2 + (u.get("output_tokens", 0) or 0) * 20) / 1e6


def file_cost(path):
    last = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            m = r.get("message", {}) if isinstance(r.get("message"), dict) else {}
            if r.get("type") != "assistant" or m.get("usage") is None or not m.get("id"):
                continue
            if r.get("isSidechain") and "/subagents/" not in path:
                continue
            if start <= r.get("timestamp", "")[:10] < end:
                last[m["id"]] = m["usage"]
    return len(last), sum(cost(u) for u in last.values())


acc = defaultdict(lambda: [0, 0, 0.0])
for f in glob.glob(os.path.join(root, "*", "*.jsonl")):
    if "scratchpad" in f:
        continue
    n, c = file_cost(f)
    if n:
        a = acc["(메인)"]; a[0] += 1; a[1] += n; a[2] += c
for m in glob.glob(os.path.join(root, "*", "*", "subagents", "*.meta.json")):
    if "scratchpad" in m:
        continue
    try:
        with open(m, encoding="utf-8") as f:
            kind = json.load(f).get("agentType", "") or "?"
    except (OSError, ValueError):
        kind = "?"
    n, c = file_cost(m[:-len(".meta.json")] + ".jsonl")
    if n:
        a = acc[kind]; a[0] += 1; a[1] += n; a[2] += c
total = sum(a[2] for a in acc.values())
for k, (runs, n, c) in sorted(acc.items(), key=lambda x: -x[1][2]):
    print(f"{k}\t{runs}\t{n}\t{c:.2f}\t{c * 100 / total:.1f}")
print(f"합계\t\t{sum(a[1] for a in acc.values())}\t{total:.2f}\t100.0")
