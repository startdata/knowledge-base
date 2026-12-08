#!/usr/bin/env python3
# 계획 비용: plan마다 "그 plan을 고친 사용자 턴의 메인 사용량 + 그 plan을 쓴 서브에이전트 실행의 사용량"을 원문 B 가중치($)로 더한다.
# - 메인: plan을 고친 턴 안의 메인 assistant 메시지 전부. 같은 턴에 plan 여러 개를 고쳤으면 plan 수로 나눈다
# - plan을 쓴 서브에이전트(planner·fork 등, implementer 제외): 그 실행 전체. 실행이 여러 턴에 걸쳐도(백그라운드·재개) 모두 넣는다.
#   한 실행이 plan 여러 개를 썼으면 plan 수로 나눈다
# - 다른 서브에이전트(doc-reviewer·implementer 등): plan을 고친 턴 안의 메시지만 참고 열로 낸다. 합계에 넣지 않는다
# plan 찾기·턴 나누기·제외(scratchpad 세션, /private/tmp, 개인 knowledge-base, implementer 수정, 체크박스만 바꾼 Edit)는 s0-plan-rounds.py와 같다.
# 사용: python3 -I s6-plan-cost.py <시작일 YYYY-MM-DD> <끝일(미포함) YYYY-MM-DD>   (날짜는 기록의 UTC 날짜)
# 출력(탭): 세션 앞 8자, plan 경로, 턴 수, 메인 $, 쓴 서브에이전트 $, 합계 $, 다른 서브에이전트 $(참고), 창 안에서 처음 썼나
# 요약(stderr): 창 안에서 처음 쓴 plan의 수, 합계 중앙값·평균, 턴당 평균
import glob, json, os, statistics, sys
from bisect import bisect_right
from collections import defaultdict

start, end = sys.argv[1], sys.argv[2]
root = os.path.expanduser("~/.claude/projects")
fallback = 0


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
                i = b.get("input") or {}
                p = i.get("file_path", "")
                b2 = os.path.basename(p)
                if not (b2.endswith("plan.md") or (b2.startswith("plan") and b2[4:5] in ("-", "_", ".") and b2.endswith(".md"))):
                    continue
                if b.get("name") == "Edit" and i.get("old_string", "").replace("[ ]", "[x]") == i.get("new_string"):
                    continue
                ts = r.get("timestamp", "")
                if start <= ts[:10] < end and not p.startswith("/private/tmp/") and "/myspace/knowledge-base/" not in p:
                    yield ts, b.get("name"), p


def cost(u):
    # 원문 B: 입력 $4, 5분 캐시 쓰기 $5, 1시간 캐시 쓰기 $8, 캐시 읽기 $0.20, 출력 $20 (백만 토큰당)
    global fallback
    cc = u.get("cache_creation")
    if cc:
        c5, c1 = cc.get("ephemeral_5m_input_tokens", 0) or 0, cc.get("ephemeral_1h_input_tokens", 0) or 0
    else:
        c5, c1 = u.get("cache_creation_input_tokens", 0) or 0, 0
        fallback += 1 if c5 else 0
    return ((u.get("input_tokens", 0) or 0) * 4 + c5 * 5 + c1 * 8
            + (u.get("cache_read_input_tokens", 0) or 0) * 0.2 + (u.get("output_tokens", 0) or 0) * 20) / 1e6


def messages(records):
    # 메시지 id로 중복을 없앤다: 시각은 처음 기록, 사용량은 마지막 기록(원문 A·B와 같음)
    first, last = {}, {}
    for r in records:
        m = r.get("message", {})
        if r.get("type") != "assistant" or m.get("usage") is None or not m.get("id"):
            continue
        first.setdefault(m["id"], r.get("timestamp", ""))
        last[m["id"]] = m["usage"]
    return [(first[k], cost(last[k])) for k in first]


rows = []
for main in glob.glob(os.path.join(root, "*", "*.jsonl")):
    if "scratchpad" in main:
        continue
    recs = list(read(main))
    turns = sorted(r["timestamp"] for r in recs if is_user_turn(r) and r.get("timestamp"))
    edits = [(ts, name, p, None) for ts, name, p in plan_edits(recs)]
    subs = []
    for sf in glob.glob(os.path.join(main[:-6], "subagents", "*.jsonl")):
        try:
            with open(sf[:-6] + ".meta.json", encoding="utf-8") as f:
                kind = json.load(f).get("agentType", "")
        except (OSError, ValueError):
            kind = ""
        srecs = list(read(sf))
        k = len(subs)
        subs.append(messages(srecs))
        if kind != "implementer":
            edits += [(ts, name, p, k) for ts, name, p in plan_edits(srecs)]
    if not edits:
        continue
    turn_of = lambda ts: bisect_right(turns, ts)
    main_turn = defaultdict(float)
    for ts, c in messages(r for r in recs if not r.get("isSidechain")):
        main_turn[turn_of(ts)] += c
    per = defaultdict(lambda: {"turns": set(), "first": False, "writers": set()})
    plans_in_turn, plans_of_writer = defaultdict(set), defaultdict(set)
    for ts, name, p, k in sorted(edits, key=lambda e: e[0]):
        t = turn_of(ts)
        e = per[p]
        if name == "Write":
            e["first"] = True
        e["turns"].add(t)
        plans_in_turn[t].add(p)
        if k is not None:
            e["writers"].add(k)
            plans_of_writer[k].add(p)
    for p, e in per.items():
        mc = sum(main_turn[t] / len(plans_in_turn[t]) for t in e["turns"])
        wc = sum(sum(c for _, c in subs[k]) / len(plans_of_writer[k]) for k in e["writers"])
        oc = sum(c / len(plans_in_turn[turn_of(ts)]) for k, ms in enumerate(subs) if k not in plans_of_writer
                 for ts, c in ms if turn_of(ts) in e["turns"])
        rows.append((os.path.basename(main)[:8], p.replace(os.path.expanduser("~"), "~"), len(e["turns"]),
                     round(mc, 2), round(wc, 2), round(mc + wc, 2), round(oc, 2), e["first"]))

for r in sorted(rows):
    print("\t".join(map(str, r)))
new = [r for r in rows if r[7]]
if new:
    tot = [r[5] for r in new]
    print(f"창 안에서 처음 쓴 plan {len(new)}개: 합계 중앙값 ${statistics.median(tot):.2f}, 평균 ${sum(tot)/len(tot):.2f}, "
          f"턴당 평균 ${sum(tot)/sum(r[2] for r in new):.2f} (캐시 보관 시간 없는 기록 {fallback}건은 5분으로 셈)", file=sys.stderr)
