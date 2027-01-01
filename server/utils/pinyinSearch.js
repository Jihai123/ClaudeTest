'use strict';

// Zero-dependency Chinese Pinyin & Initials matcher powered by ICU zh-Hans-CN-u-co-pinyin
// Covers all 400+ standard Mandarin syllables + explicit overrides for polyphone city names.
const collator = new Intl.Collator('zh-Hans-CN-u-co-pinyin');

// Sorted syllable boundary table: [pinyin, firstCharInICUPinyinOrder]
const SYLLABLES = [
  ['a','阿'],['ai','哎'],['an','安'],['ang','肮'],['ao','凹'],
  ['ba','八'],['bai','白'],['ban','班'],['bang','邦'],['bao','包'],['bei','杯'],['ben','奔'],['beng','崩'],['bi','逼'],['bian','边'],['biao','标'],['bie','憋'],['bin','宾'],['bing','兵'],['bo','波'],['bu','不'],
  ['ca','擦'],['cai','猜'],['can','餐'],['cang','仓'],['cao','操'],['ce','册'],['cen','参'],['ceng','层'],['cha','叉'],['chai','拆'],['chan','搀'],['chang','昌'],['chao','超'],['che','车'],['chen','尘'],['cheng','撑'],['chi','吃'],['chong','充'],['chou','抽'],['chu','出'],['chua','歘'],['chuai','揣'],['chuan','川'],['chuang','窗'],['chui','吹'],['chun','春'],['chuo','戳'],['ci','词'],['cong','聪'],['cou','凑'],['cu','粗'],['cuan','窜'],['cui','催'],['cun','村'],['cuo','搓'],
  ['da','搭'],['dai','呆'],['dan','单'],['dang','当'],['dao','刀'],['de','德'],['dei','得'],['deng','灯'],['di','低'],['dia','嗲'],['dian','颠'],['diao','雕'],['die','爹'],['ding','丁'],['diu','丢'],['dong','东'],['dou','兜'],['du','都'],['duan','端'],['dui','堆'],['dun','蹲'],['duo','多'],
  ['e','鹅'],['ei','诶'],['en','恩'],['er','儿'],
  ['fa','发'],['fan','帆'],['fang','方'],['fei','飞'],['fen','分'],['feng','风'],['fo','佛'],['fou','否'],['fu','夫'],
  ['ga','嘎'],['gai','该'],['gan','干'],['gang','刚'],['gao','高'],['ge','哥'],['gei','给'],['gen','根'],['geng','更'],['gong','工'],['gou','勾'],['gu','姑'],['gua','瓜'],['guai','乖'],['guan','关'],['guang','光'],['gui','归'],['gun','滚'],['guo','锅'],
  ['ha','哈'],['hai','海'],['han','寒'],['hang','夯'],['hao','蒿'],['he','喝'],['hei','黑'],['hen','痕'],['heng','亨'],['hong','烘'],['hou','侯'],['hu','呼'],['hua','花'],['huai','怀'],['huan','欢'],['huang','荒'],['hui','灰'],['hun','昏'],['huo','豁'],
  ['ji','机'],['jia','家'],['jian','尖'],['jiang','江'],['jiao','交'],['jie','阶'],['jin','斤'],['jing','京'],['jiong','窘'],['jiu','纠'],['ju','居'],['juan','捐'],['jue','撅'],['jun','军'],
  ['ka','咖'],['kai','开'],['kan','刊'],['kang','康'],['kao','考'],['ke','科'],['ken','肯'],['keng','坑'],['kong','空'],['kou','抠'],['ku','枯'],['kua','夸'],['kuai','快'],['kuan','宽'],['kuang','筐'],['kui','亏'],['kun','昆'],['kuo','阔'],
  ['la','拉'],['lai','来'],['lan','兰'],['lang','狼'],['lao','捞'],['le','乐'],['lei','勒'],['leng','棱'],['li','离'],['lia','俩'],['lian','连'],['liang','凉'],['liao','聊'],['lie','列'],['lin','林'],['ling','灵'],['liu','溜'],['lo','咯'],['long','龙'],['lou','楼'],['lu','卢'],['lv','驴'],['luan','乱'],['lue','略'],['lun','轮'],['luo','罗'],
  ['ma','妈'],['mai','埋'],['man','蛮'],['mang','忙'],['mao','猫'],['me','么'],['mei','眉'],['men','门'],['meng','蒙'],['mi','咪'],['mian','棉'],['miao','苗'],['mie','灭'],['min','民'],['ming','明'],['miu','谬'],['mo','摸'],['mou','谋'],['mu','模'],
  ['na','那'],['nai','乃'],['nan','南'],['nang','囊'],['nao','挠'],['ne','呢'],['nei','内'],['nen','嫩'],['neng','能'],['ni','妮'],['nian','年'],['niang','娘'],['niao','鸟'],['nie','捏'],['nin','您'],['ning','宁'],['niu','牛'],['nong','农'],['nou','耨'],['nu','奴'],['nv','女'],['nuan','暖'],['nue','虐'],['nuo','挪'],
  ['o','哦'],['ou','欧'],
  ['pa','趴'],['pai','拍'],['pan','攀'],['pang','旁'],['pao','抛'],['pei','胚'],['pen','喷'],['peng','烹'],['pi','批'],['pian','偏'],['piao','飘'],['pie','撇'],['pin','拼'],['ping','平'],['po','坡'],['pou','剖'],['pu','扑'],
  ['qi','七'],['qia','掐'],['qian','千'],['qiang','枪'],['qiao','敲'],['qie','切'],['qin','亲'],['qing','青'],['qiong','穷'],['qiu','秋'],['qu','区'],['quan','圈'],['que','缺'],['qun','群'],
  ['ran','然'],['rang','瓤'],['rao','饶'],['re','热'],['ren','人'],['reng','扔'],['ri','日'],['rong','荣'],['rou','柔'],['ru','如'],['ruan','软'],['rui','瑞'],['run','润'],['ruo','若'],
  ['sa','撒'],['sai','塞'],['san','三'],['sang','桑'],['sao','骚'],['se','色'],['sen','森'],['seng','僧'],['sha','沙'],['shai','筛'],['shan','山'],['shang','商'],['shao','烧'],['she','奢'],['shei','谁'],['shen','申'],['sheng','升'],['shi','诗'],['shou','收'],['shu','书'],['shua','刷'],['shuai','衰'],['shuan','栓'],['shuang','双'],['shui','水'],['shun','顺'],['shuo','说'],['si','丝'],['song','松'],['sou','搜'],['su','苏'],['suan','酸'],['sui','虽'],['sun','孙'],['suo','缩'],
  ['ta','他'],['tai','胎'],['tan','摊'],['tang','汤'],['tao','涛'],['te','特'],['teng','腾'],['ti','梯'],['tian','天'],['tiao','挑'],['tie','贴'],['ting','厅'],['tong','通'],['tou','偷'],['tu','突'],['tuan','湍'],['tui','推'],['tun','吞'],['tuo','拖'],
  ['wa','挖'],['wai','歪'],['wan','弯'],['wang','汪'],['wei','威'],['wen','温'],['weng','翁'],['wo','窝'],['wu','乌'],
  ['xi','西'],['xia','瞎'],['xian','先'],['xiang','香'],['xiao','消'],['xie','些'],['xin','新'],['xing','兴'],['xiong','兄'],['xiu','修'],['xu','虚'],['xuan','宣'],['xue','靴'],['xun','勋'],
  ['ya','呀'],['yan','烟'],['yang','央'],['yao','腰'],['ye','耶'],['yi','一'],['yin','音'],['ying','英'],['yo','哟'],['yong','拥'],['you','优'],['yu','淤'],['yuan','冤'],['yue','约'],['yun','晕'],
  ['za','匝'],['zai','灾'],['zan','簪'],['zang','脏'],['zao','遭'],['ze','则'],['zei','贼'],['zen','怎'],['zeng','增'],['zha','渣'],['zhai','斋'],['zhan','占'],['zhang','张'],['zhao','招'],['zhe','遮'],['zhen','珍'],['zheng','争'],['zhi','知'],['zhong','中'],['zhou','周'],['zhu','朱'],['zhua','抓'],['zhuai','拽'],['zhuan','专'],['zhuang','装'],['zhui','追'],['zhun','准'],['zhuo','桌'],['zi','资'],['zong','宗'],['zou','邹'],['zu','租'],['zuan','钻'],['zui','嘴'],['zun','尊'],['zuo','作']
];

// Sort anchors once by actual ICU pinyin collation order so binary search is exact
const SORTED_SYLLABLES = SYLLABLES.slice().sort((a, b) => collator.compare(a[1], b[1]));

// Explicit overrides for common polyphone / rare-character city & province names
const WORD_OVERRIDES = {
  '重庆': ['chongqing', 'cq'],
  '长沙': ['changsha', 'cs'],
  '长春': ['changchun', 'cc'],
  '长治': ['changzhi', 'cz'],
  '长寿': ['changshou', 'cs'],
  '长白山': ['changbaishan', 'cbs'],
  '长兴': ['changxing', 'cx'],
  '厦门': ['xiamen', 'xm'],
  '六安': ['luan', 'la'],
  '六盘水': ['liupanshui', 'lps'],
  '乐山': ['leshan', 'ls'],
  '乐东': ['ledong', 'ld'],
  '丽水': ['lishui', 'ls'],
  '丽江': ['lijiang', 'lj'],
  '朝阳': ['chaoyang', 'cy'],
  '东莞': ['dongguan', 'dg'],
  '蚌埠': ['bengbu', 'bb'],
  '亳州': ['bozhou', 'bz'],
  '漯河': ['luohe', 'lh'],
  '泸州': ['luzhou', 'lz'],
  '衢州': ['quzhou', 'qz'],
  '儋州': ['danzhou', 'dz'],
  '台州': ['taizhou', 'tz'],
  '单县': ['shanxian', 'sx'],
  '都江堰': ['dujiangyan', 'djy'],
  '佛山': ['foshan', 'fs'],
  '沈阳': ['shenyang', 'sy'],
  '大理': ['dali', 'dl'],
  '威海': ['weihai', 'wh'],
  '北海': ['beihai', 'bh'],
  '攀枝花': ['panzhihua', 'pzh'],
  '乳山': ['rushan', 'rs'],
  '琼海': ['qionghai', 'qh'],
  '万宁': ['wanning', 'wn'],
  '三亚': ['sanya', 'sy'],
  '腾冲': ['tengchong', 'tc'],
  '景洪': ['jinghong', 'jh'],
  '西双版纳': ['xishuangbanna', 'xsbn'],
  '建水': ['jianshui', 'js'],
  '弥勒': ['mile', 'ml'],
  '烟台': ['yantai', 'yt'],
  '珠海': ['zhuhai', 'zh'],
  '青岛': ['qingdao', 'qd'],
  '杭州': ['hangzhou', 'hz'],
  '苏州': ['suzhou', 'sz'],
  '昆明': ['kunming', 'km'],
  '成都': ['chengdu', 'cd'],
  '桂林': ['guilin', 'gl'],
  '黄山': ['huangshan', 'hs'],
  '湖州': ['huzhou', 'hz'],
  '鹤岗': ['hegang', 'hg'],
  '绥化': ['suihua', 'sh'],
  '伊春': ['yichun', 'yc'],
  '防城港': ['fangchenggang', 'fcg'],
  '钦州': ['qinzhou', 'qz'],
  '云南': ['yunnan', 'yn'],
  '山东': ['shandong', 'sd'],
  '广西': ['guangxi', 'gx'],
  '海南': ['hainan', 'hn'],
  '四川': ['sichuan', 'sc'],
  '广东': ['guangdong', 'gd'],
  '浙江': ['zhejiang', 'zj'],
  '江苏': ['jiangsu', 'js'],
  '福建': ['fujian', 'fj'],
  '贵州': ['guizhou', 'gz'],
  '黑龙江': ['heilongjiang', 'hlj'],
  '辽宁': ['liaoning', 'ln'],
  '吉林': ['jilin', 'jl'],
  '陕西': ['shaanxi', 'sx'],
  '山西': ['shanxi', 'sx'],
  '西安': ['xian', 'xa'],
  '香港': ['xianggang', 'xg'],
  '澳门': ['aomen', 'am'],
  '哈尔滨': ['haerbin', 'heb'],
  '呼和浩特': ['huhehaote', 'hhht'],
  '乌鲁木齐': ['wulumuqi', 'wlmq'],
  '咸阳': ['xianyang', 'xy'],
  '襄阳': ['xiangyang', 'xy'],
  '宿州': ['suzhou', 'sz']
};

// Common English / romanized city aliases for cross-site ?city= handoffs
const ENGLISH_ALIASES = {
  '西安': ['xian'],
  '香港': ['hongkong', 'hk'],
  '澳门': ['macau', 'macao'],
  '哈尔滨': ['harbin'],
  '呼和浩特': ['hohhot'],
  '乌鲁木齐': ['urumqi'],
  '厦门': ['amoy'],
  '西藏': ['tibet']
};

const charCache = new Map();

function charToPinyin(ch) {
  if (!/[\u4e00-\u9fff]/.test(ch)) return ch.toLowerCase();
  if (charCache.has(ch)) return charCache.get(ch);
  let lo = 0;
  let hi = SORTED_SYLLABLES.length - 1;
  let ans = '';
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cmp = collator.compare(ch, SORTED_SYLLABLES[mid][1]);
    if (cmp >= 0) {
      ans = SORTED_SYLLABLES[mid][0];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  charCache.set(ch, ans);
  return ans;
}

function toPinyinTokens(text) {
  const raw = String(text || '').trim();
  if (!raw) return { full: '', initials: '' };
  const stripped = raw.replace(/[市省区县·\s]/g, '');
  const override = WORD_OVERRIDES[raw] || WORD_OVERRIDES[stripped];
  if (override) {
    return { full: override[0], initials: override[1] };
  }
  let full = '';
  let initials = '';
  for (const ch of stripped) {
    const py = charToPinyin(ch);
    if (py) {
      full += py;
      initials += py[0];
    }
  }
  return { full, initials };
}

function stripAdminSuffix(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (s.length <= 2) return s;
  return s.replace(/(市|省|自治区|特别行政区|壮族自治区|回族自治区|维吾尔自治区)$/, '') || s;
}

function buildCitySearchIndex(city) {
  const parts = [
    city.name,
    city.display_name,
    city.province,
    city.country,
    city.name_en
  ].filter(Boolean);
  const rawLower = parts.join(' ').toLowerCase();

  const nameLowerSet = new Set();
  const nameEnSet = new Set();
  const namePyFullSet = new Set();
  const namePyInitSet = new Set();
  const provLowerSet = new Set();
  const provPyFullSet = new Set();
  const provPyInitSet = new Set();

  const addNameField = (val) => {
    if (!val) return;
    const raw = String(val).trim();
    if (!raw) return;
    const lower = raw.toLowerCase();
    nameLowerSet.add(lower);
    const base = stripAdminSuffix(raw);
    if (base && base !== raw) {
      nameLowerSet.add(base.toLowerCase());
    }
    const { full, initials } = toPinyinTokens(raw);
    if (full) namePyFullSet.add(full);
    if (initials) namePyInitSet.add(initials);
    if (base && base !== raw) {
      const b = toPinyinTokens(base);
      if (b.full) namePyFullSet.add(b.full);
      if (b.initials) namePyInitSet.add(b.initials);
    }
    const aliases = ENGLISH_ALIASES[raw] || ENGLISH_ALIASES[base];
    if (aliases) {
      for (const a of aliases) nameEnSet.add(a);
    }
  };

  addNameField(city.name);
  addNameField(city.display_name);
  if (city.name_en) {
    const cleanEn = String(city.name_en).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanEn) nameEnSet.add(cleanEn);
  }

  for (const p of [city.province, city.country]) {
    if (!p) continue;
    const raw = String(p).trim();
    if (!raw) continue;
    provLowerSet.add(raw.toLowerCase());
    const base = stripAdminSuffix(raw);
    if (base && base !== raw) provLowerSet.add(base.toLowerCase());
    const { full, initials } = toPinyinTokens(raw);
    if (full) provPyFullSet.add(full);
    if (initials) provPyInitSet.add(initials);
    if (base && base !== raw) {
      const b = toPinyinTokens(base);
      if (b.full) provPyFullSet.add(b.full);
      if (b.initials) provPyInitSet.add(b.initials);
    }
  }

  const pyFullAll = [...new Set([...namePyFullSet, ...provPyFullSet, ...nameEnSet])];
  const pyInitAll = [...new Set([...namePyInitSet, ...provPyInitSet])];

  return {
    rawLower,
    pyFull: pyFullAll.join(' '),
    pyInit: pyInitAll.join(' '),
    nameLowerList: [...nameLowerSet],
    nameEnList: [...nameEnSet],
    namePyFulls: [...namePyFullSet],
    namePyInits: [...namePyInitSet],
    provLowerList: [...provLowerSet],
    provPyFulls: [...provPyFullSet],
    provPyInits: [...provPyInitSet]
  };
}

function scoreSearchMatch(searchIdx, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return 1;
  if (!searchIdx) return 0;

  const ascii = q.replace(/[^a-z0-9]/g, '');
  const hasCjk = /[\u4e00-\u9fff]/.test(q);
  const isAsciiOnly = Boolean(ascii) && !hasCjk;

  const nameLowers = searchIdx.nameLowerList || [];
  const nameEns = searchIdx.nameEnList || [];
  const namePyFulls = searchIdx.namePyFulls || [];
  const namePyInits = searchIdx.namePyInits || [];
  const provLowers = searchIdx.provLowerList || [];
  const provPyFulls = searchIdx.provPyFulls || [];
  const provPyInits = searchIdx.provPyInits || [];

  // 100: exact Chinese city name, exact English/alias name, or exact city full-pinyin match
  if (nameLowers.includes(q)) return 100;
  if (isAsciiOnly && (nameEns.includes(ascii) || namePyFulls.includes(ascii))) return 100;

  // 90: city Chinese prefix match or exact city initials match (len >= 2)
  if (!isAsciiOnly && nameLowers.some(n => n.startsWith(q))) return 90;
  if (isAsciiOnly && ascii.length >= 2 && namePyInits.includes(ascii)) return 90;

  // 80: exact province / country match (Chinese or full pinyin)
  if (provLowers.includes(q)) return 80;
  if (isAsciiOnly && provPyFulls.includes(ascii)) return 80;

  // 70: city full-pinyin prefix match or English/alias prefix match
  if (isAsciiOnly && (namePyFulls.some(p => p.startsWith(ascii)) || nameEns.some(e => e.startsWith(ascii)))) {
    return 70;
  }

  // 60: city Chinese substring match or city initials prefix match
  if (!isAsciiOnly && nameLowers.some(n => n.includes(q))) return 60;
  if (isAsciiOnly && ascii.length >= 2 && namePyInits.some(i => i.startsWith(ascii))) return 60;

  // 50: province/country prefix or substring match, or exact province initials match
  if (provLowers.some(p => p.includes(q))) return 50;
  if (isAsciiOnly && provPyFulls.some(p => p.startsWith(ascii))) return 50;
  if (isAsciiOnly && ascii.length >= 2 && provPyInits.includes(ascii)) return 50;

  // 40: rawLower substring or full-pinyin interior substring match
  if (searchIdx.rawLower && searchIdx.rawLower.includes(q)) return 40;
  if (isAsciiOnly && searchIdx.pyFull && searchIdx.pyFull.includes(ascii)) return 40;

  // 30: initials interior substring match
  if (isAsciiOnly && ascii.length >= 2 && searchIdx.pyInit &&
      searchIdx.pyInit.split(' ').some(init => init.startsWith(ascii) || init.includes(ascii))) {
    return 30;
  }

  return 0;
}

function matchesSearchQuery(searchIdx, query) {
  return scoreSearchMatch(searchIdx, query) > 0;
}

module.exports = {
  toPinyinTokens,
  buildCitySearchIndex,
  scoreSearchMatch,
  matchesSearchQuery
};
