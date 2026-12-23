# -*- coding: utf-8 -*-
"""生成正式体例的 PDF 使用手册（参考《议事规则》文风，含界面截图）"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn

ROOT = r"C:\Users\huboy\DS Harness\1920-committee-system"
DOCX = os.path.join(ROOT, "docs", "使用手册.docx")
SHOT = os.path.join(ROOT, "shots")

doc = Document()
st = doc.styles['Normal']
st.font.name = 'Microsoft YaHei'
st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn('w:eastAsia'), 'Microsoft YaHei')
for s in doc.sections:
    s.top_margin = Cm(2.2); s.bottom_margin = Cm(2.2)
    s.left_margin = Cm(2.4); s.right_margin = Cm(2.4)


def _cn(run, size=10.5, bold=False, color=None):
    run.font.name = 'Microsoft YaHei'
    run._element.rPr.rFonts.set(qn('w:eastAsia'), 'Microsoft YaHei')
    run.font.size = Pt(size)
    run.bold = bold
    if color:
        run.font.color.rgb = color


def H(text, level=1):
    p = doc.add_heading(text, level=level)
    for r in p.runs:
        _cn(r, 15 if level == 1 else 12.5, True, RGBColor(0x1a, 0x1a, 0x1a))
    p.paragraph_format.space_before = Pt(16 if level == 1 else 10)
    p.paragraph_format.space_after = Pt(6)
    return p


def P(text, indent=True, size=10.5, bold=False, color=None):
    p = doc.add_paragraph()
    r = p.add_run(text)
    _cn(r, size, bold, color)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.45
    if indent:
        p.paragraph_format.first_line_indent = Cm(0.74)
    return p


def ART(num, title, body):
    """条款式：第X条 【标题】正文"""
    p = doc.add_paragraph()
    r = p.add_run('第%s条　' % num)
    _cn(r, 10.5, True)
    r2 = p.add_run(title)
    _cn(r2, 10.5, True)
    r3 = p.add_run('　' + body)
    _cn(r3, 10.5)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.45
    return p


def FIG(name, caption, width=15.2):
    path = os.path.join(SHOT, name)
    if not os.path.exists(path):
        return
    doc.add_picture(path, width=Cm(width))
    doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    c = doc.add_paragraph()
    r = c.add_run(caption)
    _cn(r, 9, False, RGBColor(0x55, 0x55, 0x55))
    c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    c.paragraph_format.space_after = Pt(10)


def TBL(headers, rows, widths=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(headers):
        cell = t.rows[0].cells[i]
        cell.text = ''
        _cn(cell.paragraphs[0].add_run(h), 9.5, True)
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ''
            _cn(cells[i].paragraphs[0].add_run(str(v)), 9.5)
    if widths:
        for i, w in enumerate(widths):
            for row in t.rows:
                row.cells[i].width = Cm(w)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


# ================= 封面 =================
tp = doc.add_paragraph()
tp.alignment = WD_ALIGN_PARAGRAPH.CENTER
_cn(tp.add_run('1920 年希土战争历史联动委员会'), 13, False, RGBColor(0x55, 0x55, 0x55))
tp2 = doc.add_paragraph()
tp2.alignment = WD_ALIGN_PARAGRAPH.CENTER
_cn(tp2.add_run('主持软件使用手册'), 26, True)
tp3 = doc.add_paragraph()
tp3.alignment = WD_ALIGN_PARAGRAPH.CENTER
_cn(tp3.add_run('（依据《议事规则（定稿）》一百五十条制定）'), 11, False, RGBColor(0x55, 0x55, 0x55))
doc.add_paragraph()

# ================= 第一章 =================
H('第一章　总则', 1)
ART('一', '【目的】',
    '本手册规定本委员会主持软件的使用方法。软件用于议长主持议会会议、阁首主持内阁会议，'
    '并记录会议全过程，供主席团于会期内外查考。')
ART('二', '【适用范围】',
    '本软件供主席团使用。代表不操作软件，仅通过投影大屏观看会议进程。软件不设登录，不按席位注册，'
    '亦不对代表开放。')
ART('三', '【会场与席位】',
    '本委员会设英国、法国、希腊、土耳其四会场。英国、法国为议会制，希腊、土耳其为内阁制。'
    '四国合计六十四席。希腊会场计内阁大臣九席、非内阁主官七席；非内阁主官列席内阁，不参与表决。')

TBL(['项目', '内容'], [
    ['会场', '英国、法国（议会制）；希腊、土耳其（内阁制）'],
    ['席位', '四国合计 64 席（英 16、法 18、希 16、土 14）'],
    ['票仓', '英国 634、法国 613；差额为主席团可调之代管票'],
    ['运行环境', '本机浏览器；投影另开一窗口，无需联网'],
], [3.2, 12.8])

# ================= 第二章 =================
H('第二章　启动与接入', 1)
ART('四', '【启动】', '解压压缩包至任意目录，双击 start.bat，或在目录内执行 node server.js。')
ART('五', '【地址】',
    '主席台于本机浏览器访问 http://127.0.0.1:8741。投影所用设备访问 http://本机IP:8741。'
    '终端启动时会同时列出本机地址与局域网地址。')
ART('六', '【停止与换端口】',
    '在终端按 Ctrl + C 停止。需更换端口者，执行 set PORT=9000 && node server.js，并以相应端口访问。')

# ================= 第三章 =================
H('第三章　界面构成', 1)
ART('七', '【顶栏】',
    '顶栏自左至右为：委员会名称、会场切换、时间轴、议会／政府模式切换、投影与提示。'
    '会场切换为全局操作，任何面板下均可使用。')
ART('八', '【左栏】',
    '左栏分三段：主席台、会务、会场详情。议会模式下主席台设五项，政府模式下设三项。'
    '各项后括注数字者为快捷键，可直接按键切换。')

TBL(['面板', '快捷键', '职权'], [
    ['发言名单', '1', '排列发言顺序、点名发言、单人计时、处理让渡'],
    ['动议', '2', '受理动议、按第四十条顺序排队、开启表决'],
    ['点名', '3', '记录缺席／出席／出席并投票，勾选议程，推进流程'],
    ['表决', '4', '主持表决与唱名计票、查阅表决记录、调整票仓'],
    ['起草', '5', '逐条审议议案、处置修正案、确认最终文本'],
], [2.8, 1.8, 11.4])

FIG('m-console.png', '图一　主席台总览：状态条、六步流程条、待办与最近记录')

# ================= 第四章 =================
H('第四章　会前准备', 1)
ART('九', '【核对名册】',
    '于左栏「名册」核对席位。可单条增删改，亦可自表格粘贴批量导入。每席标注议员或官员，'
    '议员享有表决权，官员得列席发言而无表决权。')
ART('十', '【调整票仓】',
    '进入「表决」面板，于顶部「票仓」卡点「调整票仓」。总票仓决定表决门槛，其算法为总票仓除二取整加一。'
    '总票仓与议员个人票权合计之差，即为主席团代管票，由主席团自行酌定赞成、反对、弃权各若干。'
    '各席票权按「姓名=票权」逐行登记，未列者不改。')
FIG('m-vote.png', '图二　表决面板：进行中的表决、票仓状况与表决记录')

# ================= 第五章 =================
H('第五章　会议进行', 1)

ART('十一', '【开会】', '动议面板点「宣布开会」。议会已开会者，重复操作不生效力，亦不重置流程。')
ART('十二', '【点名】',
    '点名面板记录缺席、出席、出席并投票三种状态，亦可点「全部出席并投票」一次登记。'
    '法定人数为在册议员三分之二，未达法定者状态条标红。')
FIG('m-rollcall.png', '图三　点名面板：三态登记、议程勾选与流程推进')

ART('十三', '【议程与质询】',
    '于点名面板逐项勾选议程。质询于动议面板或议事厅提出，得追加补充质询一次；'
    '第二次补充质询不予受理（第三十条）。')
ART('十四', '【提出与受理动议】',
    '于动议面板点「＋动议」，择定类型并填写必要事项。动议提出后须经受理；'
    '无议员附议者，议长得点「代附议」代为附议后受理。多项动议同时待处理者，系统依第四十条所列八级顺序自动排列。')
ART('十五', '【表决】',
    '受理后开启表决，可采用口头、举手或唱名方式。收票后系统自动判定是否通过，并将结果回写动议。'
    '程序性与辩论类动议按出席人数计票；政治性与实质性动议按议会总票仓计票，缺席议员票权仍计入（第五十九条）。'
    '已为「出席并投票」之议员不得弃权（第六十条）。')
ART('十六', '【辩论与磋商】',
    '辩论动议通过后，系统不即行计时。议长应先在发言名单面板勾选出席议员或政府官员，按勾选顺序生成名单；'
    '亦可「按点名顺序全员加入」，或将提案人置于首位、末位，并得上移下移调整。'
    '名单排定后，议长点名第一位发言人，整场计时与单人计时同时启动；每位到时归零，由议长逐位点名。'
    '名单未排定者，计时不予启动。')
FIG('m-speakers.png', '图四　发言名单面板：辩论简报、发言顺序表与勾选区')

ART('十七', '【议案审议】',
    '起草面板分三栏：左栏为草案列表，中栏为逐条审阅，右栏为流程与修正案。议案应依次经过下列环节：')
TBL(['环节', '要旨'], [
    ['一、提交', '填写名称、序言与条文；条文每行一条，自动编号'],
    ['二、审核分发', '议长核准后分发全体议员'],
    ['三、介绍编号', '经介绍草案动议通过后取得编号，正文自此锁定，只能以修正案变更'],
    ['四、逐条审议', '逐条宣读，议员得就本条提出修正案，提案人得作回应'],
    ['五、处置修正案', '无异议者径行纳入；有异议者置于括号待定；亦可付诸表决'],
    ['六、最终文本', '系统合并已纳入与已通过之修正案，待定项列于括号内，议长确认后付诸最终表决'],
], [3.0, 13.0])
P('存在待定修正案时，系统不受理最终表决之请求（第四十八条）。')
FIG('m-draft.png', '图五　起草工作台：逐条审议、修正案处置与最终文本')

ART('十八', '【内阁会议】',
    '切换至政府模式。内阁会议设召集、待议事项、决议与大臣任免四项职权。'
    '决议须经阁员同意，并由阁首批准，始生效力（第八十五条）。'
    '大臣任免以在任大臣三分之二以上同意，或阁首加过半数同意为通过（第七十二条）。')

# ================= 第六章 =================
H('第六章　投影与记录', 1)
ART('十九', '【投影大屏】',
    '点顶栏「投影」或左栏「投影大屏」，于新标签页打开。该页只读，显示流程、出席人数、倒计时、'
    '发言名单与进行中表决之票数，不得操作。')
ART('二十', '【记录】',
    '会议过程自动记入最近记录与各项日志，包括开会、点名、动议、表决、发言与议案处置，'
    '均注明时刻，供事后查考。')

# ================= 第七章 =================
H('第七章　数据与故障处理', 1)
ART('二十一', '【数据存放】',
    '全部会议状态存于 data/state.json，每四百毫秒落盘一次。备份者复制该文件；'
    '欲恢复出厂状态者，删除该文件后重启软件。')
ART('二十二', '【常见故障】', '')
TBL(['现象', '处理'], [
    ['页面样式错乱、按钮无反应', '按 Ctrl + F5 强制刷新，清除缓存'],
    ['受理动议时提示须有附议', '点「代附议」，由议长代为附议后受理'],
    ['辩论已通过但不走表', '此属正常，须先排定发言顺序并点名第一位'],
    ['议案不能进入最终表决', '查看最终文本区是否仍有待定修正案'],
    ['议会停留于「表决中」', '点面板顶部「作废未完成表决」，即恢复开会状态'],
    ['投影与主席台不一致', '两端各刷新一次，数据每二秒同步'],
], [6.2, 9.8])

# ================= 第七章 =================
H('第七章　撤销、存档与快捷操作', 1)
ART('二十二', '【撤销】',
    '顶栏「撤销」按钮或 Ctrl + Z，可回退最近三十步操作。误触「作废未完成表决」「删除席位」'
    '「撤回议案」等，均可以此恢复。撤销只回退会议状态，不删除已生成的自动备份。')
ART('二十三', '【自动备份】',
    '每次宣布开会、暂停、延会时，系统自动留存一份状态快照，存于 data/backup，最多保留二十份。'
    '于「设置」页「存档与备份」中可查看最近六份并一键恢复。')
ART('二十四', '【手动存档与读档】',
    '于同一卡片点「新建存档」，填写名称后保存至 data/saves。需要回到某个时点者，'
    '在存档列表中点「读取」。读档后原撤销记录清空，以免误撤至读档之前。')
ART('二十五', '【快捷操作】', '')
TBL(['按键', '作用'], [
    ['1 – 5', '切换主席台五个面板（发言名单／动议／点名／表决／起草）'],
    ['空格', '点名下一位发言人并开始计时（光标不在输入框或按钮上时生效）'],
    ['回车', '结束当前进行中的表决'],
    ['Ctrl + Z', '撤销上一次操作'],
], [3.2, 12.8])
P('注：光标停留于输入框时，空格与回车按输入处理；停留于按钮上时，按键交由该按钮处理。',
  indent=False, size=9.5, color=RGBColor(0x55, 0x55, 0x55))

# ================= 附则 =================
H('附则', 1)
ART('二十三', '【规则依据】', '本手册所列条文序号，均指《议事规则（定稿）》相应条款。')
TBL(['条号', '内容'], [
    ['29', '点名与法定人数（三分之二）'],
    ['30', '质询与一次补充质询'],
    ['39', '动议通过条件表，非整数向上取整'],
    ['40', '多项动议的八级处理顺序'],
    ['43–44', '议案提交、审核分发、正式磋商'],
    ['46', '逐条宣读、提案人回应'],
    ['47–48', '修正案与括号待定'],
    ['51–52', '修正案表决顺序、分段表决'],
    ['54', '最终文本与实质表决'],
    ['58–60', '表决基数、缺席票权、不得弃权'],
    ['72', '大臣任免门槛'],
    ['85', '跨部门决议须阁首批准'],
    ['140–141', '问题裁决与学团复核'],
], [2.0, 14.0])

P('本手册适用于四国六十四席、英六百三十四票、法六百一十三票之现行配置。'
  '技术细节另见 README.md。', indent=False, size=9.5, color=RGBColor(0x55, 0x55, 0x55))

doc.save(DOCX)
print('docx ok')
