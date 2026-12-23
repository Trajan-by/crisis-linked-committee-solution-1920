# -*- coding: utf-8 -*-
"""最终导入脚本（可重复运行）
   席位：64席总表为准，希土明细补注
   票仓：党团「代表个人票仓合计 + 主席团代管」，按党团名去重
   输出：public/seed-real.js（浏览器与 Node 通用）
"""
import openpyxl, json

SEATS = r"C:\Users\huboy\Desktop\1920希土战争席位表 .xlsx"
VOTES = r"C:\Users\huboy\Desktop\1920年四国64席_议会票仓与主席团代管 (1).xlsx"
OUT_JS = r"C:\Users\huboy\DS Harness\1920-committee-system\public\seed-real.js"
OUT_SUM = r"C:\Users\huboy\DS Harness\1920-committee-system\data\seat-summary.json"

VENUE = {"英国": "uk", "法国": "fr", "希腊": "gr", "土耳其": "tr"}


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


# ---------- 席位：64 席总表 ----------
wb2 = openpyxl.load_workbook(VOTES, data_only=True)
g2 = grid(wb2["64席总表"])
hi = next(i for i, r in enumerate(g2[:8]) if any("姓名" in x for x in r))
H = g2[hi]


def col(*keys):
    for i, x in enumerate(H):
        for k in keys:
            if k in x:
                return i
    return -1


I_NO, I_CTY, I_ORG = col("序号"), col("国家"), col("机构", "会场")
I_NAME, I_TITLE, I_IDENT = col("姓名"), col("职务"), col("身份")
I_PARTY, I_W, I_NOTE = col("阵营", "党团"), col("票仓"), col("备注")

raw = []
for r in g2[hi + 1:]:
    nm = r[I_NAME] if I_NAME >= 0 else ""
    if not nm:
        continue
    raw.append({
        "country": r[I_CTY] if I_CTY >= 0 else "",
        "org": r[I_ORG] if I_ORG >= 0 else "",
        "person": nm,
        "title": r[I_TITLE] if I_TITLE >= 0 else "",
        "ident": r[I_IDENT] if I_IDENT >= 0 else "",
        "party": r[I_PARTY] if I_PARTY >= 0 else "",
        "weight": num(r[I_W]) if I_W >= 0 else 0,
        "note": r[I_NOTE] if I_NOTE >= 0 else "",
        "venue": VENUE.get(r[I_CTY] if I_CTY >= 0 else "", ""),
    })

# ---------- 希土明细补注 ----------
ws1 = openpyxl.load_workbook(SEATS, data_only=True).worksheets[0]
g1 = grid(ws1)
extra = {}
for r in g1[1:]:
    nm = r[3] if len(r) > 3 else ""
    if nm:
        extra[nm] = r[10] if len(r) > 10 else ""

# ---------- 票仓 ----------
parties, totals = {}, {}
for sn in wb2.sheetnames:
    if "票仓" not in sn or "说明" in sn:
        continue
    v = None
    for k, code in (("英", "uk"), ("法", "fr"), ("希", "gr"), ("土", "tr")):
        if k in sn:
            v = code
            break
    if not v:
        continue
    g3 = grid(wb2[sn])
    hi3, pc, tc, hc = -1, -1, -1, -1
    for i, r in enumerate(g3[:8]):
        for ci, x in enumerate(r):
            if ("党团" in x or "党派" in x) and pc < 0 and ci < 4:
                pc = ci
            if "票仓合计" in x:
                tc, hi3 = ci, i
            if "代管" in x and hc < 0:
                hc = ci
        if hi3 >= 0:
            break
    if hi3 < 0 or pc < 0:
        continue
    # 自动定位「主席团代管」列：按该列合计反推（英 105 / 法 85）
    expect = {"uk": 105, "fr": 85}.get(v, None)
    hc3 = -1
    if expect:
        best = 999
        width = max((len(r) for r in g3), default=0)
        for c in range(min(width, 10)):
            if c in (pc, tc):
                continue
            tot = 0
            started2 = False
            for r in g3[hi3 + 1:]:
                x = r[c] if c < len(r) else ""
                pn2 = r[pc] if pc < len(r) else ""
                if pn2 in ("合计", "总计", "小计") or "合计" in (pn2 or ""):
                    continue
                if not pn2:
                    if started2:
                        break
                    continue
                started2 = True
                tot += num(x)
            if abs(tot - expect) < best:
                best = abs(tot - expect)
                hc3 = c
    keep = {}
    started = False
    for r in g3[hi3 + 1:]:
        pn = r[pc] if pc < len(r) else ""
        if pn in ("合计", "总计", "小计") or "合计" in pn:
            continue           # 跳过汇总行，避免重复计数
        if "弃席" in pn:
            continue           # 口径2：不计弃席/下院其他领袖
        if not pn:
            if started:
                break          # 只取第一栏，遇到空行即止
            continue
        started = True
        if pn in keep:
            continue
        w = num(r[tc]) if 0 <= tc < len(r) else 0
        if 0 <= hc3 < len(r):
            w += num(r[hc3])
        keep[pn] = w
    parties[v] = [{"name": k, "seats": w} for k, w in keep.items()]
    totals[v] = sum(keep.values())

# ---------- 合成 ----------
PALETTE = ["#2f5c8f", "#5b8bbf", "#8a6a3a", "#a8865a", "#4f7a5a", "#7fa585",
           "#8a4a4a", "#b06a6a", "#5a5a8a", "#8a8ab0", "#6a6a6a", "#9a9a9a"]

def norm(x):
    return x.replace("及", "").replace("与", "").replace("（", "(").replace("）", ")").strip()

# 党团以票仓页为准
pmap = {}
for v, lst in parties.items():
    for k, src in enumerate(lst):
        pmap[(v, src["name"])] = {
            "id": "%s_p%d" % (v, k + 1), "name": src["name"], "short": src["name"][:10],
            "color": PALETTE[k % len(PALETTE)], "seats": src["seats"],
        }

def resolve(v, pname):
    if not pname or pname in ("—", "-"):
        pname = "无党团"
    key = (v, pname)
    if key in pmap:
        return pmap[key]["id"]
    a = norm(pname)
    for (vv, n2), po in pmap.items():
        if vv != v:
            continue
        b = norm(n2)
        if a == b or (a[:4] and a[:4] == b[:4]) or a in b or b in a:
            return po["id"]
    key = (v, "其他")
    if key not in pmap:
        pmap[key] = {"id": "%s_p%d" % (v, len([x for x in pmap if x[0] == v]) + 1),
                     "name": "其他", "short": "其他",
                     "color": PALETTE[len(pmap) % len(PALETTE)], "seats": 0}
    return pmap[key]["id"]

out_seats = []
for rec in raw:
    v = rec["venue"]
    if not v:
        continue
    if v in ("gr", "tr"):
        chamber = "parliament" if ("议会" in rec["org"] and "政府" not in rec["org"]) else "cabinet"
    else:
        chamber = "parliament" if any(k in rec["ident"] for k in ("议员", "下院", "国民议会")) else "cabinet"
    note = rec["note"]
    if extra.get(rec["person"]):
        note = (note + "；" if note else "") + extra[rec["person"]]
    lead = chamber == "cabinet" and any(
        k in rec["title"] for k in ("首相", "总理", "大总统", "主席", "苏丹", "大维齐尔"))
    out_seats.append({
        "venue": v, "chamber": chamber,
        "title": rec["title"] or ("议员" if chamber == "parliament" else "阁员"),
        "person": rec["person"], "party": resolve(v, rec["party"]),
        "weight": rec["weight"],
        **({"lead": True} if lead else {}),
        "srcNote": note, "srcParty": rec["party"],
    })

party_list = {}
for (v, pn), po in pmap.items():
    party_list.setdefault(v, []).append(po)
totals = {v: sum(p["seats"] for p in lst) for v, lst in party_list.items()}

payload = json.dumps({"seats": out_seats, "parties": party_list, "partyTotals": totals},
                     ensure_ascii=False, indent=1)
with open(OUT_JS, "w", encoding="utf-8", newline="\n") as f:
    f.write("/* 自动生成：1920希土战争席位表 + 四国64席票仓（票仓 = 个人合计 + 主席团代管） */\n")
    f.write("(function(g){var SEED_DATA = " + payload + ";\n")
    f.write("  g.SEED_REAL = SEED_DATA;\n")
    f.write('  if (typeof window !== "undefined") window.SEED_REAL = SEED_DATA;\n')
    f.write('})(typeof globalThis !== "undefined" ? globalThis : this);\n')

summary = {
    "席位": len(out_seats),
    "按会场": {v: len([x for x in out_seats if x["venue"] == v]) for v in ["uk", "fr", "gr", "tr"]},
    "按院别": {c: len([x for x in out_seats if x["chamber"] == c]) for c in ["parliament", "cabinet"]},
    "票仓页合计": totals,
    "英国党团": parties.get("uk", []),
    "法国党团": parties.get("fr", []),
    "已映射英国": [(p["name"], p["seats"]) for p in party_list.get("uk", [])],
    "已映射法国": [(p["name"], p["seats"]) for p in party_list.get("fr", [])],
}
with open(OUT_SUM, "w", encoding="utf-8", newline="\n") as f:
    json.dump(summary, f, ensure_ascii=False, indent=1)
print("ok")
