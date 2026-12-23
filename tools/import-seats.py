# -*- coding: utf-8 -*-
"""最终版导入：64席总表为基准，希土明细补注，票仓页取党团票权"""
import openpyxl, json

SEATS = r"C:\Users\huboy\Desktop\1920希土战争席位表 .xlsx"
VOTES = r"C:\Users\huboy\Desktop\1920年四国64席_议会票仓与主席团代管 (1).xlsx"
OUT_JS = r"C:\Users\huboy\DS Harness\1920-committee-system\public\seed-real.js"
OUT_SUM = r"C:\Users\huboy\DS Harness\1920-committee-system\data\seat-summary.json"

VENUE = {"英国": "uk", "法国": "fr", "希腊": "gr", "土耳其": "tr"}

def S(v):
    return "" if v is None else str(v).strip()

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

def num(x):
    try:
        return int(float(x))
    except Exception:
        return 0

# ---------- A. 64席总表：席位基准 ----------
wb2 = openpyxl.load_workbook(VOTES, data_only=True)
g2 = grid(wb2["64席总表"])
hi = 0
for i, r in enumerate(g2[:8]):
    if any("姓名" in x for x in r):
        hi = i
        break
H = g2[hi]
def f2(*keys):
    for i, x in enumerate(H):
        for k in keys:
            if k in x:
                return i
    return -1
I_NO, I_CTY, I_ORG = f2("序号"), f2("国家"), f2("机构", "会场")
I_NAME, I_TITLE, I_IDENT = f2("姓名"), f2("职务"), f2("身份")
I_PARTY, I_W, I_SRC, I_NOTE = f2("阵营", "党团"), f2("票仓"), f2("来源"), f2("备注")

people = {}
raw = []
for r in g2[hi + 1:]:
    nm = r[I_NAME] if I_NAME >= 0 else ""
    if not nm:
        continue
    rec = {
        "no": r[I_NO] if I_NO >= 0 else "",
        "country": r[I_CTY] if I_CTY >= 0 else "",
        "org": r[I_ORG] if I_ORG >= 0 else "",
        "person": nm,
        "title": r[I_TITLE] if I_TITLE >= 0 else "",
        "ident": r[I_IDENT] if I_IDENT >= 0 else "",
        "party": r[I_PARTY] if I_PARTY >= 0 else "",
        "weight": num(r[I_W]) if I_W >= 0 else 0,
        "src": r[I_SRC] if I_SRC >= 0 else "",
        "note": r[I_NOTE] if I_NOTE >= 0 else "",
    }
    rec["venue"] = VENUE.get(rec["country"], "")
    raw.append(rec)
    people[nm] = rec

# ---------- B. 希土明细表：补 DM / 阁指标注 ----------
ws1 = openpyxl.load_workbook(SEATS, data_only=True).worksheets[0]
g1 = grid(ws1)
extra_note = {}
for r in g1[1:]:
    nm = r[3] if len(r) > 3 else ""
    if not nm:
        continue
    extra_note[nm] = {"note": r[10] if len(r) > 10 else "", "gov": r[1], "title2": r[7] if len(r) > 7 else ""}

# ---------- C. 票仓页：党团票权 ----------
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
    if hi3 < 0:
        continue
    lst = []
    for r in g3[hi3 + 1:]:
        pn = r[pc] if 0 <= pc < len(r) else ""
        if not pn:
            continue
        seats = (num(r[tc]) if 0 <= tc < len(r) else 0) + (num(r[hc]) if 0 <= hc < len(r) else 0)
        lst.append({"name": pn, "seats": seats})
        totals[v] = totals.get(v, 0) + seats
    parties[v] = lst

# ---------- D. 合成席位 ----------
PALETTE = ["#2f5c8f", "#5b8bbf", "#8a6a3a", "#a8865a", "#4f7a5a", "#7fa585",
           "#8a4a4a", "#b06a6a", "#5a5a8a", "#8a8ab0", "#6a6a6a", "#9a9a9a"]
out_seats, pmap = [], {}
for rec in raw:
    v = rec["venue"]
    if not v:
        continue
    ident = rec["ident"]
    if v in ("gr", "tr"):
        chamber = "parliament" if ("议会" in rec["org"] and "政府" not in rec["org"]) else "cabinet"
    else:
        chamber = "parliament" if any(k in ident for k in ("议员", "下院", "国民议会")) else "cabinet"
    party = rec["party"]
    if party in ("—", "-", ""):
        party = "无党团"
    key = (v, party)
    if key not in pmap:
        pmap[key] = {"id": "%s_p%d" % (v, len([k for k in pmap if k[0] == v]) + 1),
                     "name": party, "short": party[:10],
                     "color": PALETTE[len(pmap) % len(PALETTE)], "seats": 0}
    note = rec["note"]
    ex = extra_note.get(rec["person"])
    if ex and ex["note"]:
        note = (note + "；" if note else "") + ex["note"]
    lead = any(k in rec["title"] for k in ("首相", "总理", "大总统", "主席", "苏丹", "大维齐尔")) and chamber == "cabinet"
    out_seats.append({
        "venue": v, "chamber": chamber,
        "title": rec["title"] or ("议员" if chamber == "parliament" else "阁员"),
        "person": rec["person"], "party": pmap[key]["id"],
        "weight": rec["weight"],
        **({"lead": True} if lead else {}),
        "srcNote": note, "srcParty": rec["party"],
    })

for (v, pn), po in pmap.items():
    for src in parties.get(v, []):
        a, b = pn.replace("及", "").replace("与", ""), src["name"].replace("及", "").replace("与", "")
        if pn in src["name"] or src["name"] in pn or (a and b and (a[:4] == b[:4])):
            po["seats"] = src["seats"]
            break

party_list = {}
for (v, pn), po in pmap.items():
    party_list.setdefault(v, []).append(po)

with open(OUT_JS, "w", encoding="utf-8") as f:
    f.write("/* 自动生成：1920希土战争席位表 + 四国64席票仓 */\n")
    f.write("window.SEED_REAL = " + json.dumps(
        {"seats": out_seats, "parties": party_list, "partyTotals": totals},
        ensure_ascii=False, indent=1) + ";\n")

summary = {
    "总表席位": len(out_seats),
    "按会场": {v: len([x for x in out_seats if x["venue"] == v]) for v in ["uk", "fr", "gr", "tr"]},
    "按院别": {c: len([x for x in out_seats if x["chamber"] == c]) for c in ["parliament", "cabinet"]},
    "票仓党团数": {v: len(parties.get(v, [])) for v in ["uk", "fr", "gr", "tr"]},
    "票仓合计": totals,
    "英国党团": parties.get("uk", [])[:6],
    "法国党团": parties.get("fr", [])[:6],
    "样例席位": out_seats[:3] + out_seats[30:32],
}
with open(OUT_SUM, "w", encoding="utf-8") as f:
    json.dump(summary, f, ensure_ascii=False, indent=1)
print("ok")
