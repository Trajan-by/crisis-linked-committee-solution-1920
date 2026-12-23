# -*- coding: utf-8 -*-
"""把议事规则 docx 解析为结构化 JSON/JS，供会议软件内置规则库使用。"""
import io, json, os, re
from docx import Document

SRC = r"D:\Wechat_documents\xwechat_files\wxid_gr6eizvez2t122_f5e8\temp\RWTemp\2026-11\ea00130aeb6f12f4af65f83ce7fb928f\1920年希土战争历史联动委员会_议事规则_定稿.docx"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "rules-text.js")

ART_RE = re.compile(r"^第([一二三四五六七八九十百零〇]+)条[　\s]*(.*)$")
CHAP_RE = re.compile(r"^第([一二三四五六七八九十]+)章[　\s]*(.*)$")
SECT_RE = re.compile(r"^第([一二三四五六七八九十]+)节[　\s]*(.*)$")
CN = {"零": 0, "〇": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5,
      "六": 6, "七": 7, "八": 8, "九": 9}


def cn2int(s):
    """中文数字转整数，支持到 999。"""
    if not s:
        return 0
    total, section, num = 0, 0, 0
    for ch in s:
        if ch in CN:
            num = CN[ch]
        elif ch == "十":
            section += (num if num else 1) * 10
            num = 0
        elif ch == "百":
            section += (num if num else 1) * 100
            num = 0
    return total + section + num


def main():
    d = Document(SRC)
    chapters, cur_chap, cur_sect, cur_art = [], None, None, None
    intro = []

    def flush_art():
        nonlocal cur_art
        if not cur_art:
            return
        cur_art["text"] = "\n".join(cur_art.pop("body"))
        cur_art["search"] = (cur_art["label"] + " " + cur_art["name"] + " " +
                             cur_art["text"]).replace("\n", " ")
        cur_art = None

    for p in d.paragraphs:
        t = p.text.strip()
        if not t:
            continue
        style = p.style.name

        m = CHAP_RE.match(t)
        if style == "Heading 1" and m:
            flush_art()
            cur_art = None
            cur_chap = {"no": cn2int(m.group(1)), "label": t, "name": m.group(2), "sections": []}
            chapters.append(cur_chap)
            cur_sect = None
            continue

        m = SECT_RE.match(t)
        if style == "Heading 2" and m:
            flush_art()
            cur_art = None
            cur_sect = {"label": t, "name": m.group(2), "articles": []}
            if cur_chap:
                cur_chap["sections"].append(cur_sect)
            continue

        m = ART_RE.match(t)
        if m:
            flush_art()
            num = cn2int(m.group(1))
            cur_art = {"no": num, "label": "第%s条" % m.group(1),
                       "name": m.group(2).strip(), "body": []}
            # 若首行还有正文（标题后无内容则 body 留空）
            if not cur_sect:
                cur_sect = {"label": "", "name": "", "articles": []}
                if cur_chap:
                    cur_chap["sections"].append(cur_sect)
            cur_sect["articles"].append(cur_art)
            continue

        if cur_art is not None:
            cur_art["body"].append(t)
        elif cur_chap is None:
            intro.append(t)

    flush_art()

    # 把表格挂到对应条款（第三十九条 = 动议通过条件表）
    tables = []
    for tb in d.tables:
        rows = [[c.text.strip() for c in r.cells] for r in tb.rows]
        tables.append(rows)
    motion_table = tables[0] if tables else []

    for ch in chapters:
        for s in ch["sections"]:
            for a in s["articles"]:
                if a["no"] == 39 and motion_table:
                    a["table"] = {
                        "head": motion_table[0],
                        "rows": motion_table[1:],
                    }

    payload = {
        "title": intro[0] if intro else "1920年希土战争历史联动委员会",
        "subtitle": intro[1] if len(intro) > 1 else "议事规则",
        "chapters": chapters,
        "motionTable": motion_table,
    }

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with io.open(OUT, "w", encoding="utf-8") as f:
        f.write("/* 由 tools/build-rules.js.py 自动生成，请勿手工编辑。 */\n")
        f.write("(function (root) {\n  var RULES = ")
        json.dump(payload, f, ensure_ascii=False, indent=1)
        f.write(";\n  if (typeof module !== 'undefined' && module.exports) { module.exports = RULES; }\n")
        f.write("  root.RULES = RULES;\n})(typeof self !== 'undefined' ? self : this);\n")

    arts = sum(len(s["articles"]) for ch in chapters for s in ch["sections"])
    print("chapters=%d articles=%d table_rows=%d out=%s" %
          (len(chapters), arts, len(motion_table) - 1, OUT))


if __name__ == "__main__":
    main()
