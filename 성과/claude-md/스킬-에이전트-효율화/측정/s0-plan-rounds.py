#!/usr/bin/env python3
# 계획 메모 반영 라운드: plan.md를 고친 사용자 턴 수(첫 작성 턴 제외)를 plan 파일마다 센다.
# 메인 세션의 Write/Edit와, 그 세션 서브에이전트(planner 등)의 Write/Edit를 모두 본다.
# 서브에이전트의 수정은 시각으로 메인의 사용자 턴에 붙인다.
# 사용: python3 -I s0-plan-rounds.py <시작일 YYYY-MM-DD> <끝일(미포함) YYYY-MM-DD>
# 출력: 세션 앞 8자, plan 경로, 수정한 턴 수, 메모 반영 라운드(첫 작성 턴 제외), 창 안에서 처음 썼나, 쓴 주체(main/sub)
# /private/tmp 아래 임시 plan과 개인 knowledge-base(성과 기록의 K7-*-plan.md 등)는 뺀다
# plan 파일: 이름이 plan.md로 끝나거나(IN-313-plan.md) plan- 으로 시작한다(plan-s6b.md). 12-07 전에는 앞의 것만 셌다
# 구현 중 수정은 뺀다: implementer의 수정, 체크박스만 바꾼 Edit([ ] → [x]). 12-07 전에는 셌다
import glob, json, os, sys
from bisect import bisect_right
from collections import defaultdict

start, end = sys.argv[1], sys.argv[2]
root = os.path.expanduser("~/.claude/projects")


def read(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                yield json.loads(line)
            except ValueError:
                continue


def is_user_turn(r):
    if r.get("type") != "user" or r.get("isMeta") or r.get("isSidechain"):
        return False
    c = r.get("message", {}).get("content")
    if isinstance(c, str):
        return not c.startswith("<")
    if isinstance(c, list):
        return any(b.get("type") == "text" and not b.get("text", "").startswith("<") for b in c)
    return False


def plan_edits(records):
    for r in records:
        if r.get("type") != "assistant":
            continue
        for b in r.get("message", {}).get("content", []) or []:
            if b.get("type") == "tool_use" and b.get("name") in ("Write", "Edit", "MultiEdit"):
                p = (b.get("input") or {}).get("file_path", "")
                b2 = os.path.basename(p)
                if b2.endswith("plan.md") or (b2.startswith("plan") and b2[4:5] in ("-", "_", ".") and b2.endswith(".md")):
                    i = b.get("input") or {}
                    if b.get("name") == "Edit" and i.get("old_string", "").replace("[ ]", "[x]") == i.get("new_string"):
                        continue
                    yield r.get("timestamp", ""), b.get("name"), p


rows = []
for main in glob.glob(os.path.join(root, "*", "*.jsonl")):
    if "scratchpad" in main:
        continue
    recs = list(read(main))
    turns = sorted(r["timestamp"] for r in recs if is_user_turn(r) and r.get("timestamp"))
    edits = [(ts, name, p, "main") for ts, name, p in plan_edits(recs)]
    sub_dir = os.path.join(main[:-6], "subagents")
    for sf in glob.glob(os.path.join(sub_dir, "*.jsonl")):
        try:
            with open(sf[:-6] + ".meta.json", encoding="utf-8") as mf:
                if json.load(mf).get("agentType") == "implementer":
                    continue
        except (OSError, ValueError):
            pass
        edits += [(ts, name, p, "sub") for ts, name, p in plan_edits(read(sf))]
    per = defaultdict(lambda: {"turns": set(), "first": None, "by": set()})
    for ts, name, p, by in sorted(edits):
        if not (start <= ts[:10] < end) or p.startswith("/private/tmp/") or "/myspace/knowledge-base/" in p:
            continue
        t = bisect_right(turns, ts)
        e = per[p]
        e["turns"].add(t)
        e["by"].add(by)
        if name == "Write" and e["first"] is None:
            e["first"] = t
    for p, e in per.items():
        rounds = len(e["turns"]) - (1 if e["first"] is not None else 0)
        rows.append((os.path.basename(main)[:8], p.replace(os.path.expanduser("~"), "~"), len(e["turns"]), rounds, e["first"] is not None, "+".join(sorted(e["by"]))))

for r in sorted(rows):
    print("\t".join(map(str, r)))
