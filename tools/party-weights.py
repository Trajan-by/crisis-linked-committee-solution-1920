# -*- coding: utf-8 -*-
"""只重算党团票权（个人票仓合计 + 主席团代管），席位保持不变"""
import openpyxl, json, re, io

VOTES = r"C:\Users\huboy\Desktop\1920年四国64席_议会票仓与主席团代管 (1).xlsx"
SEED = r"C:\Users\huboy\DS Harness\1920-committee-system\public\seed-real.js"
OUT = r"C:\Users\huboy\DS Harness\1920-committee-system\data\party-check.json"

def S(v):
    return "" if v is None else str(v).strip()

def num(x):
    try:
        return int(float(x))
    except Exception:
        return 0

def grid(ws):
    n_row, n_col = ws.max_row, ws.max_column
    g = [["" for _ in range(n_col)] for _ in range(n_row)]
    for ri, row in enumerate(ws.iter_rows(values_only=True)):
        for ci, v in enumerate(row):
            g[ri][ci] = S(v)
    for rng in ws.merged_cells.ranges:
        v = g[rng.min_row - 1][rng.min_col - 1]
        if not v:
            continue
        for r in range(rng.min_row - 1, min(rng.max_row, n_row)):
            for c in range(rng.min_col - 1, min(rng.max_col, n_col)):
                g[r][c] = v
    return g

wb = openpyxl.load_workbook(VOTES, data_only=True)
weights, totals = {}, {}
for sn in wb.sheetnames:
    if "票仓" not in sn or "说明" in sn:
        continue
    v = None
    for k, code in (("英", "uk"), ("法", "fr"), ("希", "gr"), ("土", "tr")):
        if k in sn:
            v = code
            break
    if not v:
        continue
    g = grid(wb[sn])
    hi, pc, tc, hc = -1, -1, -1, -1
    for i, r in enumerate(g[:8]):
        for ci, x in enumerate(r):
            if ("党团" in x or "党派" in x) and pc < 0 and ci < 4:
                pc = ci
            if "票仓合计" in x:
                tc, hi = ci, i
            if "代管" in x and hc < 0:
                hc = ci
        if hi >= 0:
            break
    if hi < 0 or pc < 0:
        continue
    d = {}
    for r in g[hi + 1:]:
        pn = r[pc] if pc < len(r) else ""
        if not pn:
            continue
        w = (num(r[tc]) if tc >= 0 and tc < len(r) else 0) + (num(r[hc]) if hc >= 0 and hc < len(r) else 0)
        d[pn] = w
        totals[v] = totals.get(v, 0) + w
    weights[v] = d

# 读取现有 seed
raw = open(SEED, encoding="utf-8").read()
i0 = raw.find("var SEED_DATA = ")
i1 = raw.rfind(";", 0, raw.find("g.SEED_REAL"))
data = json.loads(raw[i0 + len("var SEED_DATA = "):i1])

def norm(s):
    return s.replace("及", "").replace("与", "").replace("（", "(").replace("）", ")").strip()

for v in ("uk", "fr"):
    for p in data["parties"].get(v, []):
        best = None
        for name, w in weights.get(v, {}).items():
            if norm(name) == norm(p["name"]):
                best = w
                break
        if best is None:
            for name, w in weights.get(v, {}).items():
                a, b = norm(name), norm(p["name"])
                if a[:4] == b[:4] or a in b or b in a:
                    best = w
                    break
        p["seats"] = best if best is not None else 0
    data["partyTotals"][v] = sum(p["seats"] for p in data["parties"].get(v, []))

out = "(function(g){var SEED_DATA = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n" \
      "  g.SEED_REAL = SEED_DATA;\n" \
      "  if (typeof window !== \"undefined\") window.SEED_REAL = SEED_DATA;\n" \
      "})(typeof globalThis !== \"undefined\" ? globalThis : this);\n"
open(SEED, "w", encoding="utf-8").write("/* 自动生成：席位表 + 票仓（个人合计 + 主席团代管） */\n" + out)

chk = {
    "票仓页读数": totals,
    "英国党团": [(p["name"], p["seats"]) for p in data["parties"].get("uk", [])],
    "法国党团": [(p["name"], p["seats"]) for p in data["parties"].get("fr", [])],
    "英国合计": data["partyTotals"].get("uk"),
    "法国合计": data["partyTotals"].get("fr"),
}
json.dump(chk, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("ok")
