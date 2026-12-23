/* 自动生成：席位表 + 票仓（票仓 = 个人合计 + 主席团代管） */
(function(g){var SEED_DATA = {
 "seats": [
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "奥斯曼帝国苏丹",
   "person": "穆罕默德六世",
   "party": "tr_p1",
   "weight": 0,
   "lead": true,
   "srcNote": "不参与英法议会；土耳其会场DM阁指",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "奥斯曼帝国大维齐尔",
   "person": "达马特·法里德帕夏",
   "party": "tr_p1",
   "weight": 0,
   "lead": true,
   "srcNote": "不参与英法议会；土耳其会场DM阁指",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "大国民议会主席",
   "person": "穆斯塔法·凯末尔",
   "party": "tr_p1",
   "weight": 0,
   "lead": true,
   "srcNote": "不参与英法议会；土耳其阁首",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "副总理、国防部长",
   "person": "穆斯塔法·费夫齐·查克马克",
   "party": "tr_p1",
   "weight": 0,
   "lead": true,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "人民军总参谋长",
   "person": "穆斯塔法·伊斯梅特·伊诺努",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "人民军总司令",
   "person": "阿里·富阿德",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "人民军南线总司令、内政部长",
   "person": "雷费特·贝莱",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "人民军东线总司令",
   "person": "卡兹姆·卡拉贝基尔",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "宗教事务与基金会部长",
   "person": "穆斯塔法·费赫米·埃芬迪",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "外交部长",
   "person": "贝基尔·萨米·贝伊",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "财政部长",
   "person": "艾哈迈德·费里特·贝伊",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "经济部长",
   "person": "优素福·凯末尔·贝伊",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "教育部长",
   "person": "里扎·努尔",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "tr",
   "chamber": "cabinet",
   "title": "司法部长",
   "person": "切拉莱丁·阿里夫",
   "party": "tr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "希腊国王",
   "person": "亚历山大一世",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会；DM",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "君士坦丁堡普世宗座代理牧首",
   "person": "多罗修斯·马梅利斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会；希腊会场DM阁指",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "总理兼陆军大臣",
   "person": "埃莱夫塞里奥斯·韦尼泽洛斯",
   "party": "gr_p1",
   "weight": 0,
   "lead": true,
   "srcNote": "不参与英法议会；希腊阁首",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "外交大臣",
   "person": "尼古拉奥斯·索克拉底斯·波利蒂斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "内政大臣",
   "person": "康斯坦丁诺斯·拉克蒂万",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "司法大臣",
   "person": "约安尼斯·齐里莫科斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "海军大臣",
   "person": "阿塔纳西奥斯·米奥利斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "希腊全国宪兵总长",
   "person": "埃马努伊尔·津夫拉卡基斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "cabinet",
   "title": "财政大臣",
   "person": "米尔蒂亚季斯·内格罗蓬蒂斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "不参与英法议会",
   "srcParty": "—"
  },
  {
   "venue": "gr",
   "chamber": "office",
   "title": "小亚细亚军总司令",
   "person": "列奥尼达·帕拉斯基沃普洛斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "非内阁主官（列席内阁，无表决权）",
   "srcParty": "—",
   "mp": false,
   "nonCabinet": true
  },
  {
   "venue": "gr",
   "chamber": "office",
   "title": "士麦那高级专员",
   "person": "阿里斯蒂德斯·斯特吉亚迪斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "非内阁主官（列席内阁，无表决权）",
   "srcParty": "—",
   "mp": false,
   "nonCabinet": true
  },
  {
   "venue": "gr",
   "chamber": "office",
   "title": "小亚细亚军参谋长",
   "person": "塞奥多罗斯·潘加洛斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "非内阁主官（列席内阁，无表决权）",
   "srcParty": "—",
   "mp": false,
   "nonCabinet": true
  },
  {
   "venue": "gr",
   "chamber": "office",
   "title": "士麦那高级专署秘书长",
   "person": "彼得罗斯·古纳拉基斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "非内阁主官（列席内阁，无表决权）",
   "srcParty": "—",
   "mp": false,
   "nonCabinet": true
  },
  {
   "venue": "gr",
   "chamber": "office",
   "title": "士麦那高级专署财政局局长",
   "person": "亚利桑德罗·科里齐斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "非内阁主官（列席内阁，无表决权）",
   "srcParty": "—",
   "mp": false,
   "nonCabinet": true
  },
  {
   "venue": "gr",
   "chamber": "office",
   "title": "士麦那高级专署宪兵总司令",
   "person": "乔治斯·卡塔卡洛斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "非内阁主官（列席内阁，无表决权）",
   "srcParty": "—",
   "mp": false,
   "nonCabinet": true
  },
  {
   "venue": "gr",
   "chamber": "office",
   "title": "希腊驻国际联盟代表团团长",
   "person": "米哈伊尔·凯法拉斯",
   "party": "gr_p1",
   "weight": 0,
   "srcNote": "非内阁主官（列席内阁，无表决权）",
   "srcParty": "—",
   "mp": false,
   "nonCabinet": true
  },
  {
   "venue": "uk",
   "chamber": "cabinet",
   "title": "英国国王兼印度皇帝",
   "person": "乔治五世",
   "party": "uk_p9",
   "weight": 0,
   "srcNote": "非议员；英国DM阁指",
   "srcParty": "王室"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "首相",
   "person": "大卫·劳合·乔治",
   "party": "uk_p2",
   "weight": 75,
   "srcNote": "政府党；英国阁首",
   "srcParty": "联合政府自由党"
  },
  {
   "venue": "uk",
   "chamber": "cabinet",
   "title": "外交大臣、贵族院领袖",
   "person": "乔治·寇松",
   "party": "uk_p1",
   "weight": 0,
   "srcNote": "无下院票权",
   "srcParty": "保守党"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "陆军兼空军大臣",
   "person": "温斯顿·丘吉尔",
   "party": "uk_p2",
   "weight": 40,
   "srcNote": "政府党",
   "srcParty": "联合政府自由党"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "海军大臣",
   "person": "沃尔特·朗",
   "party": "uk_p1",
   "weight": 70,
   "srcNote": "政府党",
   "srcParty": "保守党及联合主义者"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "财政大臣",
   "person": "奥斯汀·张伯伦",
   "party": "uk_p1",
   "weight": 85,
   "srcNote": "政府党",
   "srcParty": "保守党及联合主义者"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "内政大臣",
   "person": "爱德华·肖特",
   "party": "uk_p2",
   "weight": 12,
   "srcNote": "政府党",
   "srcParty": "联合政府自由党"
  },
  {
   "venue": "uk",
   "chamber": "cabinet",
   "title": "殖民地大臣",
   "person": "阿尔弗雷德·米尔纳",
   "party": "uk_p1",
   "weight": 0,
   "srcNote": "无下院票权",
   "srcParty": "保守党"
  },
  {
   "venue": "uk",
   "chamber": "cabinet",
   "title": "地中海舰队总司令兼君士坦丁堡高级专员",
   "person": "约翰·德·罗贝克",
   "party": "uk_p9",
   "weight": 0,
   "srcNote": "军事",
   "srcParty": "军人"
  },
  {
   "venue": "uk",
   "chamber": "cabinet",
   "title": "黑海英军总司令",
   "person": "乔治·米尔恩",
   "party": "uk_p9",
   "weight": 0,
   "srcNote": "军事",
   "srcParty": "军人"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "保守党领袖、下议院领袖",
   "person": "安德鲁·博纳·劳",
   "party": "uk_p1",
   "weight": 150,
   "srcNote": "政党领袖",
   "srcParty": "保守党及联合主义者"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "反对派自由党领袖",
   "person": "赫伯特·阿斯奎斯",
   "party": "uk_p3",
   "weight": 36,
   "srcNote": "政党领袖",
   "srcParty": "反对派自由党"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "工党议会领袖",
   "person": "威廉·亚当森",
   "party": "uk_p4",
   "weight": 35,
   "srcNote": "政党领袖",
   "srcParty": "工党"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "爱尔兰议会党议员",
   "person": "约瑟夫·德夫林",
   "party": "uk_p5",
   "weight": 7,
   "srcNote": "民族主义",
   "srcParty": "爱尔兰议会党"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "支持联合政府的劳工政治人物",
   "person": "乔治·尼科尔·巴恩斯",
   "party": "uk_p6",
   "weight": 4,
   "srcNote": "独立劳工",
   "srcParty": "联合政府工党"
  },
  {
   "venue": "uk",
   "chamber": "parliament",
   "title": "工党前领袖、下议员",
   "person": "阿瑟·亨德森",
   "party": "uk_p4",
   "weight": 15,
   "srcNote": "工党补强",
   "srcParty": "工党"
  },
  {
   "venue": "fr",
   "chamber": "cabinet",
   "title": "法国总统",
   "person": "保罗·德沙内尔",
   "party": "fr_p10",
   "weight": 0,
   "srcNote": "非议员；法国DM阁指",
   "srcParty": "共和派"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "总理兼外交部长",
   "person": "亚历山大·米勒兰",
   "party": "fr_p9",
   "weight": 10,
   "srcNote": "政府；法国阁首",
   "srcParty": "无党团"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "陆军部长",
   "person": "安德烈·勒费弗尔",
   "party": "fr_p2",
   "weight": 28,
   "srcNote": "政府",
   "srcParty": "民主共和左翼（GRD）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "海军部长〔1920年9月任职日期待复核〕",
   "person": "阿道夫·朗德里",
   "party": "fr_p10",
   "weight": 0,
   "srcNote": "政府；未授权票仓",
   "srcParty": "党团归属待核"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "财政部长",
   "person": "弗雷德里克·弗朗索瓦·马萨尔",
   "party": "fr_p10",
   "weight": 0,
   "srcNote": "政府",
   "srcParty": "政府技术官员"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "内政部长",
   "person": "泰奥菲勒·斯泰格",
   "party": "fr_p10",
   "weight": 0,
   "srcNote": "政府；无众院票权",
   "srcParty": "激进派"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "殖民地部长",
   "person": "阿尔贝·萨罗",
   "party": "fr_p3",
   "weight": 45,
   "srcNote": "政府",
   "srcParty": "激进党（PRRS）"
  },
  {
   "venue": "fr",
   "chamber": "cabinet",
   "title": "驻叙利亚高级专员兼黎凡特军队总司令",
   "person": "亨利·古罗",
   "party": "fr_p10",
   "weight": 0,
   "srcNote": "军事",
   "srcParty": "军人"
  },
  {
   "venue": "fr",
   "chamber": "cabinet",
   "title": "协约国东方联军总司令部总司令",
   "person": "路易·弗朗谢·德斯佩雷",
   "party": "fr_p10",
   "weight": 0,
   "srcNote": "军事",
   "srcParty": "军人"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "民主共和协定党团领袖",
   "person": "弗朗索瓦·阿拉戈",
   "party": "fr_p1",
   "weight": 125,
   "srcNote": "党团领袖",
   "srcParty": "民主共和协定（ERD）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "温和共和派重要议员",
   "person": "路易·巴尔图",
   "party": "fr_p2",
   "weight": 65,
   "srcNote": "党团领袖",
   "srcParty": "民主共和左翼（GRD）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "共和社会行动议员",
   "person": "夏尔·雷贝尔",
   "party": "fr_p5",
   "weight": 61,
   "srcNote": "党团代表",
   "srcParty": "共和社会行动（ARS）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "共和左翼议员",
   "person": "安德烈·塔迪厄",
   "party": "fr_p6",
   "weight": 46,
   "srcNote": "党团代表",
   "srcParty": "左翼共和（RG）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "共和社会主义议员",
   "person": "阿里斯蒂德·白里安",
   "party": "fr_p7",
   "weight": 26,
   "srcNote": "党团代表",
   "srcParty": "共和社会主义（RS）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "SFIO议员",
   "person": "莱昂·布鲁姆",
   "party": "fr_p4",
   "weight": 48,
   "srcNote": "党团代表",
   "srcParty": "社会主义（SFIO）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "SFIO议员、《人道报》编辑",
   "person": "马塞尔·加香",
   "party": "fr_p4",
   "weight": 20,
   "srcNote": "亲共产国际派",
   "srcParty": "社会主义（SFIO）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "激进党主席、众议员",
   "person": "爱德华·赫里欧",
   "party": "fr_p3",
   "weight": 25,
   "srcNote": "独立激进党领袖",
   "srcParty": "激进党（PRRS）"
  },
  {
   "venue": "fr",
   "chamber": "parliament",
   "title": "右翼独立议员",
   "person": "莱昂·都德",
   "party": "fr_p8",
   "weight": 29,
   "srcNote": "君主派",
   "srcParty": "独立右翼（INDEP）"
  }
 ],
 "parties": {
  "uk": [
   {
    "id": "uk_p1",
    "name": "保守党及联合主义者",
    "short": "保守党及联合主义者",
    "color": "#2f5c8f",
    "seats": 382
   },
   {
    "id": "uk_p2",
    "name": "联合政府自由党",
    "short": "联合政府自由党",
    "color": "#5b8bbf",
    "seats": 127
   },
   {
    "id": "uk_p3",
    "name": "反对派自由党",
    "short": "反对派自由党",
    "color": "#8a6a3a",
    "seats": 36
   },
   {
    "id": "uk_p4",
    "name": "工党",
    "short": "工党",
    "color": "#a8865a",
    "seats": 57
   },
   {
    "id": "uk_p5",
    "name": "爱尔兰议会党",
    "short": "爱尔兰议会党",
    "color": "#4f7a5a",
    "seats": 7
   },
   {
    "id": "uk_p6",
    "name": "联合政府工党",
    "short": "联合政府工党",
    "color": "#7fa585",
    "seats": 4
   },
   {
    "id": "uk_p7",
    "name": "国民民主及工党",
    "short": "国民民主及工党",
    "color": "#8a4a4a",
    "seats": 9
   },
   {
    "id": "uk_p8",
    "name": "其他小党及独立派",
    "short": "其他小党及独立派",
    "color": "#b06a6a",
    "seats": 12
   },
   {
    "id": "uk_p9",
    "name": "其他",
    "short": "其他",
    "color": "#b06a6a",
    "seats": 0
   }
  ],
  "fr": [
   {
    "id": "fr_p1",
    "name": "民主共和协定（ERD）",
    "short": "民主共和协定（ERD",
    "color": "#2f5c8f",
    "seats": 183
   },
   {
    "id": "fr_p2",
    "name": "民主共和左翼（GRD）",
    "short": "民主共和左翼（GRD",
    "color": "#5b8bbf",
    "seats": 93
   },
   {
    "id": "fr_p3",
    "name": "激进党（PRRS）",
    "short": "激进党（PRRS）",
    "color": "#8a6a3a",
    "seats": 86
   },
   {
    "id": "fr_p4",
    "name": "社会主义（SFIO）",
    "short": "社会主义（SFIO）",
    "color": "#a8865a",
    "seats": 68
   },
   {
    "id": "fr_p5",
    "name": "共和社会行动（ARS）",
    "short": "共和社会行动（ARS",
    "color": "#4f7a5a",
    "seats": 61
   },
   {
    "id": "fr_p6",
    "name": "左翼共和（RG）",
    "short": "左翼共和（RG）",
    "color": "#7fa585",
    "seats": 46
   },
   {
    "id": "fr_p7",
    "name": "共和社会主义（RS）",
    "short": "共和社会主义（RS）",
    "color": "#8a4a4a",
    "seats": 26
   },
   {
    "id": "fr_p8",
    "name": "独立右翼（INDEP）",
    "short": "独立右翼（INDEP",
    "color": "#b06a6a",
    "seats": 29
   },
   {
    "id": "fr_p9",
    "name": "无党团",
    "short": "无党团",
    "color": "#5a5a8a",
    "seats": 21
   },
   {
    "id": "fr_p10",
    "name": "其他",
    "short": "其他",
    "color": "#5a5a8a",
    "seats": 0
   }
  ],
  "tr": [
   {
    "id": "tr_p1",
    "name": "其他",
    "short": "其他",
    "color": "#7fa585",
    "seats": 0
   }
  ],
  "gr": [
   {
    "id": "gr_p1",
    "name": "其他",
    "short": "其他",
    "color": "#8a4a4a",
    "seats": 0
   },
   {
    "id": "gr_office",
    "name": "非内阁主官",
    "short": "非内阁主官",
    "color": "#6a6a6a",
    "seats": 0
   }
  ]
 },
 "partyTotals": {
  "uk": 634,
  "fr": 613,
  "tr": 0,
  "gr": 0
 }
};
  g.SEED_REAL = SEED_DATA;
  if (typeof window !== "undefined") window.SEED_REAL = SEED_DATA;
})(typeof globalThis !== "undefined" ? globalThis : this);
