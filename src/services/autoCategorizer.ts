import type { Category, TransactionType } from '../types/models';

/**
 * Synonym map: source category name -> canonical 轻记 category names (in priority order)
 */
const CATEGORY_SYNONYMS: Record<string, string[]> = {
  // Expense
  餐饮: ['餐饮', '三餐', '外卖', '美食', '餐饮美食', '早餐', '午餐', '晚餐', '夜宵', '食堂', '聚餐', '饮食', '吃喝', '小吃', '水果', '生鲜'],
  饮品: ['饮品', '咖啡', '奶茶', '酒水', '饮料', '零食', '下午茶', '茶饮', '甜品'],
  交通: ['交通', '交通出行', '出行', '打车', '滴滴', '地铁', '公交', '高铁', '火车', '加油', '停车', '过路费', '打的', '网约车', '骑行', '单车', '车费'],
  购物: ['购物', '网购', '购物消费', '淘宝', '京东', '拼多多', '数码', '数码电器', '家电', '百货', '海淘', '商城'],
  日用: ['日用', '日用百货', '超市', '便利店', '生活用品', '家居日用', '买菜', '菜市场', '母婴', '快递', '邮寄'],
  居家: ['居家', '房租', '住房', '房贷', '物业', '物业费', '家居', '家装', '维修', '家政', '保洁', '租房'],
  水电: ['水电', '水电煤', '水费', '电费', '燃气', '燃气费', '暖气', '采暖', '生活缴费', '公共事业'],
  通讯: ['通讯', '话费', '宽带', '流量', '手机充值', '充值缴费', '网络', '通讯物流', '会员订阅', '软件服务'],
  服饰: ['服饰', '服饰美容', '衣服', '鞋帽', '鞋包', '美容', '美妆', '护肤', '理发', '美发', '配饰', '穿搭'],
  娱乐: ['娱乐', '休闲娱乐', '电影', '影音', '视频会员', '游戏', '音乐', 'KTV', '演出', '门票', '文娱', '文化休闲', '会员'],
  医疗: ['医疗', '医疗健康', '医院', '看病', '药店', '买药', '药品', '体检', '保健', '挂号', '牙科', '医保'],
  学习: ['学习', '教育', '教育培训', '书籍', '买书', '课程', '培训', '文具', '办公', '考试', '知识付费'],
  社交: ['社交', '请客', '聚会', '交际', '发红包', '转账给朋友'],
  旅行: ['旅行', '旅游', '酒店', '民宿', '机票', '景点', '度假', '差旅', '住宿'],
  运动: ['运动', '健身', '体育', '球馆', '游泳', '瑜伽', '跑步'],
  宠物: ['宠物', '猫粮', '狗粮', '宠物医院', '养宠'],
  人情: ['人情', '礼金', '份子钱', '礼物', '送礼', '孝敬', '长辈', '红包', '亲友'],
  // Income
  工资: ['工资', '薪资', '薪水', '发工资', '工资收入', '基本工资'],
  奖金: ['奖金', '年终奖', '绩效', '分红', '提成', '补贴', '津贴'],
  理财: ['理财', '理财收益', '利息', '基金', '股票', '收益', '分红收益', '余额宝收益'],
  兼职: ['兼职', '副业', '外快', '稿费', '咨询费', '劳务'],
  报销: ['报销', '差旅报销', '公费报销', '费用报销'],
  红包: ['红包', '收红包', '微信红包', '压岁钱', '礼金'],
  退款: ['退款', '退货', '退费', '返现', '理赔', '赔付'],
};

/**
 * High-frequency Chinese merchant / item keyword rules for WeChat & Alipay bills
 * where an explicit category is absent or generic ("商户消费", "扫二维码付款", etc.).
 */
const MERCHANT_KEYWORD_RULES: Array<{
  type: TransactionType;
  targetCategoryName: string;
  keywords: RegExp;
}> = [
  // Drinks & coffee (check before general food so Luckin/Starbucks go to 饮品 if available)
  {
    type: 'expense',
    targetCategoryName: '饮品',
    keywords:
      /瑞幸|luckin|星巴克|starbucks|霸王茶姬|喜茶|奈雪|蜜雪冰城|茶百道|古茗|一点点|沪上阿姨|库迪|manner|seesaw|茶颜悦色|书亦|椰汁|奶茶|咖啡|饮品|甜品|蛋糕|面包|好利来|鲍师傅/i,
  },
  // Food & delivery
  {
    type: 'expense',
    targetCategoryName: '餐饮',
    keywords:
      /美团外卖|饿了么|美团|大众点评|肯德基|kfc|麦当劳|mcdonald|汉堡王|必胜客|海底捞|萨莉亚|西贝|太二|外婆家|费大厨|绿茶|老乡鸡|乡村基|大米先生|真功夫|沙县|兰州拉面|黄焖鸡|麻辣烫|杨国福|张亮|烧烤|火锅|面馆|饭店|餐厅|食堂|快餐|餐饮|小吃|早餐|午餐|晚餐|包子|饺子|米线|螺蛳粉|炸鸡|烤肉|日料|寿司|披萨|果切|百果园|鲜丰水果|水果/i,
  },
  // Transport
  {
    type: 'expense',
    targetCategoryName: '交通',
    keywords:
      /滴滴|高德打车|曹操出行|t3出行|享道出行|花小猪|嘀嗒|哈啰|美团单车|青桔|地铁|公交|乘车码|交通卡|羊城通|一卡通|12306|铁路|火车票|高铁|中石化|中石油|加油站|壳牌|充电桩|特来电|星星充电|停车|泊车|高速|etc|打车|网约车|出租车|顺风车/i,
  },
  // Travel
  {
    type: 'expense',
    targetCategoryName: '旅行',
    keywords:
      /携程|去哪儿|飞猪|同程|马蜂窝|airbnb|爱彼迎|亚朵|全季|汉庭|如家|华住|锦江|万豪|希尔顿|酒店|民宿|客栈|国航|东航|南航|海航|春秋航空|吉祥航空|机票|景区|门票/i,
  },
  // Utilities
  {
    type: 'expense',
    targetCategoryName: '水电',
    keywords: /国家电网|南方电网|供电|电费|水务|自来水|水费|燃气|天然气|煤气|供暖|热力|暖气费/i,
  },
  // Telecom & digital subscriptions
  {
    type: 'expense',
    targetCategoryName: '通讯',
    keywords: /中国移动|中国联通|中国电信|广电|话费|流量|宽带|手机号充值|icloud|cloud/i,
  },
  // Housing
  {
    type: 'expense',
    targetCategoryName: '居家',
    keywords: /房租|租金|自如|链家|贝壳|我爱我家|物业费|物业管理|房贷|宜家|ikea|家居|家政|保洁|开锁|搬家|货拉拉/i,
  },
  // Medical
  {
    type: 'expense',
    targetCategoryName: '医疗',
    keywords:
      /医院|诊所|卫生院|门诊|挂号|体检|美年大健康|爱康|药房|药店|大参林|益丰|老百姓大药房|国大药房|海王星辰|叮当快药|京东健康|阿里健康|牙科|口腔|眼科|疫苗/i,
  },
  // Entertainment & memberships
  {
    type: 'expense',
    targetCategoryName: '娱乐',
    keywords:
      /腾讯视频|爱奇艺|优酷|芒果tv|哔哩哔哩|bilibili|b站|网易云音乐|qq音乐|酷狗|spotify|apple music|steam|playstation|nintendo|switch|任天堂|王者荣耀|和平精英|原神|米哈游|猫眼|淘票票|万达影城|影院|电影|剧场|演出|大麦|剧本杀|密室|ktv|网吧|netflix|youtube/i,
  },
  // Groceries / daily supplies
  {
    type: 'expense',
    targetCategoryName: '日用',
    keywords:
      /盒马|叮咚买菜|山姆|sam|costco|开市客|永辉|大润发|沃尔玛|家乐福|华润万家|物美|胖东来|全家|familymart|7-11|711|罗森|lawson|便利蜂|美宜佳|屈臣氏|名创优品|miniso|超市|便利店|菜市场|顺丰|中通|圆通|韵达|申通|极兔|菜鸟|快递|邮费|寄件/i,
  },
  // Clothing & beauty
  {
    type: 'expense',
    targetCategoryName: '服饰',
    keywords:
      /优衣库|uniqlo|zara|hm|无印良品|muji|迪卡侬|耐克|nike|阿迪达斯|adidas|lululemon|李宁|安踏|波司登|得物|丝芙兰|理发|美发|沙龙|护肤|彩妆|化妆品|洗衣|干洗/i,
  },
  // Shopping / e-commerce
  {
    type: 'expense',
    targetCategoryName: '购物',
    keywords:
      /淘宝|天猫|京东|拼多多|抖音电商|唯品会|小红书|小米|华为|apple store|苹果商店|亚马逊|amazon|苏宁|国美|百货|商场/i,
  },
  // Study
  {
    type: 'expense',
    targetCategoryName: '学习',
    keywords:
      /得到|微信读书|极客时间|知乎|kindle|当当|书店|新华书店|西西弗|樊登|coursera|udemy|openai|chatgpt|claude|cursor|github|培训|课程|学费|考试|文具|打印/i,
  },
  // Fitness
  {
    type: 'expense',
    targetCategoryName: '运动',
    keywords: /健身|keep|乐刻|超级猩猩|威尔仕|羽毛球|篮球|网球|游泳|瑜伽|普拉提|滑雪|球馆/i,
  },
  // Pet
  {
    type: 'expense',
    targetCategoryName: '宠物',
    keywords: /宠物|猫粮|狗粮|猫砂|瑞鹏|宠医|宠物美容|洗护猫/i,
  },
  // Gift / social
  {
    type: 'expense',
    targetCategoryName: '人情',
    keywords: /微信红包|红包|礼金|鲜花|花店|礼品|礼物/i,
  },
  // Income keywords
  {
    type: 'income',
    targetCategoryName: '工资',
    keywords: /工资|薪资|代发工资|薪酬|月薪/i,
  },
  {
    type: 'income',
    targetCategoryName: '奖金',
    keywords: /奖金|年终奖|绩效|提成|津贴|补贴/i,
  },
  {
    type: 'income',
    targetCategoryName: '理财',
    keywords: /理财|收益|分红|利息|余额宝|零钱通收益|基金赎回收益/i,
  },
  {
    type: 'income',
    targetCategoryName: '报销',
    keywords: /报销|差旅报销/i,
  },
  {
    type: 'income',
    targetCategoryName: '红包',
    keywords: /红包|压岁钱|群收款|转账收款/i,
  },
  {
    type: 'income',
    targetCategoryName: '退款',
    keywords: /退款|退货|返现|售后|赔付|理赔|退票/i,
  },
];

export interface AutoCategorizeResult {
  categoryId: string;
  matchedBy: 'exact' | 'synonym' | 'keyword' | 'fallback';
  sourceCategoryName?: string;
}

function findCategoryByName(
  categories: Category[],
  type: TransactionType,
  name: string
): Category | undefined {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return undefined;
  return categories.find(
    (c) => !c.deletedAt && !c.archived && c.type === type && c.name.trim().toLowerCase() === normalized
  );
}

function getFallbackCategory(categories: Category[], type: TransactionType): Category {
  const active = categories.filter((c) => !c.deletedAt && !c.archived && c.type === type);
  const other = active.find((c) => c.name === '其他' || c.id.endsWith('_other'));
  if (other) return other;
  if (active.length > 0) return active[active.length - 1];
  return categories[0];
}

const GENERIC_SOURCE_CATEGORIES = new Set([
  '',
  '/',
  '-',
  '其他',
  '其它',
  '商户消费',
  '扫二维码付款',
  '二维码收款',
  '微信转账',
  '转账',
  '消费',
  '一般支出',
  '一般收入',
  '日用百货',
]);

export function autoCategorize(params: {
  type: TransactionType;
  sourceCategory?: string;
  merchant?: string;
  note?: string;
  categories: Category[];
}): AutoCategorizeResult {
  const { type, sourceCategory = '', merchant = '', note = '', categories } = params;
  const trimmedSource = sourceCategory.trim();

  // 1. Direct exact name match against user's current categories
  if (trimmedSource && !GENERIC_SOURCE_CATEGORIES.has(trimmedSource)) {
    const exact = findCategoryByName(categories, type, trimmedSource);
    if (exact) {
      return { categoryId: exact.id, matchedBy: 'exact', sourceCategoryName: trimmedSource };
    }

    // 2. Synonym dictionary match
    for (const [canonicalName, aliases] of Object.entries(CATEGORY_SYNONYMS)) {
      const matched = aliases.some(
        (alias) =>
          alias.toLowerCase() === trimmedSource.toLowerCase() ||
          trimmedSource.includes(alias) ||
          alias.includes(trimmedSource)
      );
      if (matched) {
        const target = findCategoryByName(categories, type, canonicalName);
        if (target) {
          return {
            categoryId: target.id,
            matchedBy: 'synonym',
            sourceCategoryName: trimmedSource,
          };
        }
      }
    }
  }

  // 3. Merchant + note + sourceCategory keyword engine (especially powerful for WeChat / Alipay)
  const haystack = `${merchant} ${note} ${trimmedSource}`.trim();
  if (haystack) {
    for (const rule of MERCHANT_KEYWORD_RULES) {
      if (rule.type !== type) continue;
      if (rule.keywords.test(haystack)) {
        const target = findCategoryByName(categories, type, rule.targetCategoryName);
        if (target) {
          return {
            categoryId: target.id,
            matchedBy: 'keyword',
            sourceCategoryName: trimmedSource || undefined,
          };
        }
      }
    }
  }

  // 4. Special fallback if sourceCategory was "日用百货" and no merchant rule matched
  if (trimmedSource === '日用百货') {
    const daily = findCategoryByName(categories, type, '日用');
    if (daily) {
      return { categoryId: daily.id, matchedBy: 'synonym', sourceCategoryName: trimmedSource };
    }
  }

  const fallback = getFallbackCategory(categories, type);
  return {
    categoryId: fallback.id,
    matchedBy: 'fallback',
    sourceCategoryName: trimmedSource || undefined,
  };
}
