import { describe, expect, it } from "vitest";
import {
  AUTH_MODULE_TREE,
  classifyAuthTask,
  flattenAuthModuleTree,
} from "@/lib/auth-module-architecture";
import {
  BILLING_MODULE_TREE,
  classifyBillingTask,
  flattenBillingModuleTree,
} from "@/lib/billing-module-architecture";
import {
  PAY_MODULE_TREE,
  classifyPayTask,
  flattenPayModuleTree,
} from "@/lib/pay-module-architecture";

describe("center layers", () => {
  it("keeps 客户端 / 功能 / 依赖 on auth and billing, two layers on pay", () => {
    expect(AUTH_MODULE_TREE.map((x) => x.name)).toEqual(["客户端", "功能", "依赖"]);
    expect(PAY_MODULE_TREE.map((x) => x.name)).toEqual(["客户端", "功能"]);
    expect(BILLING_MODULE_TREE.map((x) => x.name)).toEqual(["客户端", "功能", "依赖"]);
  });
});

describe("AUTH_MODULE_TREE", () => {
  it("flattens every designed path in tree order", () => {
    expect(flattenAuthModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "托管登录页"],
      ["客户端", "账号门户"],
      ["客户端", "运营后台"],
      ["客户端", "App"],
      ["功能"],
      ["功能", "注册登录"],
      ["功能", "注册登录", "邮箱"],
      ["功能", "注册登录", "手机"],
      ["功能", "第三方登录"],
      ["功能", "第三方登录", "微信"],
      ["功能", "第三方登录", "Github"],
      ["功能", "第三方登录", "Google"],
      ["功能", "第三方登录", "Apple"],
      ["功能", "第三方登录", "Bazaar"],
      ["功能", "Token 与会话"],
      ["功能", "用户与组织资料"],
      ["功能", "账号安全"],
      ["功能", "账号安全", "修改密码"],
      ["功能", "账号安全", "修改邮箱"],
      ["功能", "账号安全", "修改手机号"],
      ["功能", "账号安全", "退出与注销"],
      ["功能", "Device Flow"],
      ["功能", "组织 Access Key"],
      ["功能", "用户画像"],
      ["功能", "用户画像", "数据底座"],
      ["功能", "用户画像", "列表与详情"],
      ["功能", "用户画像", "漏斗"],
      ["功能", "用户画像", "运营建议"],
      ["功能", "用户画像", "账单展示"],
      ["功能", "业务接入 Skill"],
      ["依赖"],
      ["依赖", "GA"],
      ["依赖", "BigQuery"],
      ["依赖", "ClickHouse"],
    ]);
  });
});

describe("classifyAuthTask", () => {
  it("maps 用户中心 DEV titles", () => {
    expect(classifyAuthTask({ name: "BigQuery 到 ClickHouse 行为数据同步" })).toEqual([
      "依赖",
      "BigQuery",
    ]);
    expect(classifyAuthTask({ name: "funnel-catalog 漏斗配置" })).toEqual([
      "功能",
      "用户画像",
      "漏斗",
    ]);
    expect(classifyAuthTask({ name: "skil- app端用户中心接入" })).toEqual([
      "功能",
      "业务接入 Skill",
    ]);
    expect(classifyAuthTask({ name: "skill - web端用户中心接入" })).toEqual([
      "功能",
      "业务接入 Skill",
    ]);
    expect(classifyAuthTask({ name: "基于 GA 的技术预研" })).toEqual(["依赖", "GA"]);
    expect(classifyAuthTask({ name: "对接计量中心用户账单" })).toEqual([
      "功能",
      "用户画像",
      "账单展示",
    ]);
    expect(classifyAuthTask({ name: "架构评审和初始化" })).toBeNull();
    expect(classifyAuthTask({ name: "测试及bug修复" })).toBeNull();
    expect(
      classifyAuthTask({
        name: "架构评审和初始化",
        listFolder: "v1.2 用户画像预研与初始化",
      }),
    ).toEqual(["功能", "用户画像"]);
    expect(
      classifyAuthTask({ name: "测试及bug修复", listFolder: "v1.7 运营建议与扩展" }),
    ).toEqual(["功能", "用户画像", "运营建议"]);
    expect(
      classifyAuthTask({ name: "一轮测试", listFolder: "v1.3 用户画像数据底座" }),
    ).toEqual(["功能", "用户画像", "数据底座"]);
    expect(
      classifyAuthTask({ name: "用户中心-中国站让用户手机注册登录、微信快捷登录等" }),
    ).toEqual(["功能", "注册登录"]);
    expect(
      classifyAuthTask({ name: "用户中心-国际站支持用户邮件，github，Google，Apple快捷登入" }),
    ).toEqual(["功能", "第三方登录"]);
    expect(classifyAuthTask({ name: "用户中心-新增barzaar 电商授权接入" })).toEqual([
      "功能",
      "第三方登录",
      "Bazaar",
    ]);
    expect(classifyAuthTask({ name: "用户列表与基础筛选" })).toEqual([
      "功能",
      "用户画像",
      "列表与详情",
    ]);
    expect(classifyAuthTask({ name: "用户列表画像派生筛选" })).toEqual([
      "功能",
      "用户画像",
      "列表与详情",
    ]);
    expect(classifyAuthTask({ name: "用户画像基础数据模型初始化" })).toEqual([
      "功能",
      "用户画像",
      "数据底座",
    ]);
    expect(classifyAuthTask({ name: "用户画像快照 Job" })).toEqual([
      "功能",
      "用户画像",
      "数据底座",
    ]);
    expect(classifyAuthTask({ name: "用户画像摘要展示" })).toEqual([
      "功能",
      "用户画像",
      "列表与详情",
    ]);
    expect(classifyAuthTask({ name: "用户详情基础资料与行为概览" })).toEqual([
      "功能",
      "用户画像",
      "列表与详情",
    ]);
    expect(classifyAuthTask({ name: "用户详情平台进度展示" })).toEqual([
      "功能",
      "用户画像",
      "漏斗",
    ]);
    expect(classifyAuthTask({ name: "运营建议规则引擎" })).toEqual([
      "功能",
      "用户画像",
      "运营建议",
    ]);
  });

  it("has unique auth paths", () => {
    const keys = flattenAuthModuleTree().map((n) => n.path.join(" / "));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("PAY_MODULE_TREE", () => {
  it("flattens every designed path in tree order", () => {
    expect(flattenPayModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "Web"],
      ["功能"],
      ["功能", "业务订单"],
      ["功能", "业务订单", "预下单"],
      ["功能", "业务订单", "查单与关单"],
      ["功能", "支付渠道"],
      ["功能", "支付渠道", "微信"],
      ["功能", "支付渠道", "PayPal"],
      ["功能", "支付渠道", "Braintree"],
      ["功能", "支付渠道", "Braintree", "Apple Pay"],
      ["功能", "支付渠道", "Braintree", "安卓 Pay"],
      ["功能", "支付渠道", "Braintree", "PayPal 付款方式"],
      ["功能", "支付渠道", "App Store Pay"],
      ["功能", "支付结果同步"],
      ["功能", "Webhook 与出站"],
      ["功能", "订阅与扣费"],
      ["功能", "订阅与扣费", "按月订阅"],
      ["功能", "订阅与扣费", "按年订阅"],
      ["功能", "订阅与扣费", "套餐升级"],
      ["功能", "发票"],
      ["功能", "发票", "国内发票"],
      ["功能", "发票", "海外发票"],
      ["功能", "K3 对接"],
      ["功能", "业务接入 Skill"],
    ]);
  });
});

describe("classifyPayTask", () => {
  it("maps 支付中心 DEV titles", () => {
    expect(classifyPayTask({ name: "Braintree 新增 PayPal 付款方式" })).toEqual([
      "功能",
      "支付渠道",
      "Braintree",
      "PayPal 付款方式",
    ]);
    expect(classifyPayTask({ name: "Bug 修复" })).toBeNull();
    expect(classifyPayTask({ name: "Bug修复及联调" })).toBeNull();
    expect(
      classifyPayTask({ name: "Bug 修复", listFolder: "v1.2 海内外发票支持" }),
    ).toEqual(["功能", "发票"]);
    expect(
      classifyPayTask({ name: "Bug 修复", listFolder: "v1.6 PayPal 订阅支持" }),
    ).toEqual(["功能", "支付渠道", "PayPal"]);
    expect(
      classifyPayTask({ name: "Bug修复及联调", listFolder: "v1.5 App Store Pay 与安卓 Pay" }),
    ).toEqual(["功能", "支付渠道", "App Store Pay"]);
    expect(classifyPayTask({ name: "K3 对接联调" })).toEqual(["功能", "K3 对接"]);
    expect(classifyPayTask({ name: "K3 订阅扣费对接联调" })).toEqual(["功能", "K3 对接"]);
    expect(classifyPayTask({ name: "套餐升级补差价与 K3 对接" })).toEqual([
      "功能",
      "订阅与扣费",
      "套餐升级",
    ]);
    expect(classifyPayTask({ name: "对接 K3 完成开票发票支持" })).toEqual([
      "功能",
      "发票",
      "国内发票",
    ]);
    expect(classifyPayTask({ name: "按年订阅扣费实现" })).toEqual(["功能", "订阅与扣费", "按年订阅"]);
    expect(classifyPayTask({ name: "按月订阅扣费实现" })).toEqual(["功能", "订阅与扣费", "按月订阅"]);
    expect(classifyPayTask({ name: "支付 skill 开发与输出" })).toEqual(["功能", "业务接入 Skill"]);
    expect(classifyPayTask({ name: "支持Apple Pay" })).toEqual([
      "功能",
      "支付渠道",
      "Braintree",
      "Apple Pay",
    ]);
    expect(classifyPayTask({ name: "支持安卓Pay" })).toEqual([
      "功能",
      "支付渠道",
      "Braintree",
      "安卓 Pay",
    ]);
    expect(classifyPayTask({ name: "新增 App Store Pay" })).toEqual([
      "功能",
      "支付渠道",
      "App Store Pay",
    ]);
    expect(classifyPayTask({ name: "新增 PayPal 套餐支持" })).toEqual([
      "功能",
      "支付渠道",
      "PayPal",
    ]);
    expect(classifyPayTask({ name: "新增 PayPal 订阅支持" })).toEqual([
      "功能",
      "支付渠道",
      "PayPal",
    ]);
    expect(classifyPayTask({ name: "新增安卓 Pay" })).toEqual([
      "功能",
      "支付渠道",
      "Braintree",
      "安卓 Pay",
    ]);
    expect(classifyPayTask({ name: "新增海外发票支持" })).toEqual(["功能", "发票", "海外发票"]);
    expect(classifyPayTask({ name: "订阅扣费方案设计与 K3 接口梳理" })).toEqual(["功能", "K3 对接"]);
    expect(classifyPayTask({ name: "订阅扣费验收与 skill 输出" })).toEqual(["功能", "业务接入 Skill"]);
    expect(classifyPayTask({ name: "隐藏 Braintree PayPal 支持" })).toEqual([
      "功能",
      "支付渠道",
      "Braintree",
      "PayPal 付款方式",
    ]);
  });

  it("has unique pay paths", () => {
    const keys = flattenPayModuleTree().map((n) => n.path.join(" / "));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("BILLING_MODULE_TREE", () => {
  it("flattens every designed path in tree order", () => {
    expect(flattenBillingModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "运营后台"],
      ["客户端", "Partner 测试台"],
      ["功能"],
      ["功能", "平台与客户"],
      ["功能", "计量器与费率"],
      ["功能", "计量器与费率", "积分计费"],
      ["功能", "计量器与费率", "ASR 计费"],
      ["功能", "计量器与费率", "GPU 计费"],
      ["功能", "权益与套餐"],
      ["功能", "权益与套餐", "套餐订阅"],
      ["功能", "权益与套餐", "积分 Grant"],
      ["功能", "权益与套餐", "活动权益"],
      ["功能", "商品与报价"],
      ["功能", "计量网关"],
      ["功能", "计量网关", "预授权"],
      ["功能", "计量网关", "结算"],
      ["功能", "订单与履约"],
      ["功能", "订单与履约", "支付订单"],
      ["功能", "订单与履约", "退款"],
      ["功能", "订单与履约", "履约"],
      ["功能", "对账"],
      ["功能", "业务接入 Skill"],
      ["依赖"],
      ["依赖", "OpenMeter"],
      ["依赖", "支付中心"],
      ["依赖", "LLM Gateway"],
    ]);
  });
});

describe("classifyBillingTask", () => {
  it("maps 计量中心 DEV titles", () => {
    expect(classifyBillingTask({ name: "ASR 计费能力" })).toEqual([
      "功能",
      "计量器与费率",
      "ASR 计费",
    ]);
    expect(classifyBillingTask({ name: "Bug 修复" })).toBeNull();
    expect(
      classifyBillingTask({
        name: "Bug 修复",
        listFolder: "v0.1 积分/ASR/GPU 计费与套餐订阅",
      }),
    ).toEqual(["功能", "计量器与费率"]);
    expect(classifyBillingTask({ name: "GPU 算力计费能力" })).toEqual([
      "功能",
      "计量器与费率",
      "GPU 计费",
    ]);
    expect(classifyBillingTask({ name: "分业务套餐订阅" })).toEqual([
      "功能",
      "权益与套餐",
      "套餐订阅",
    ]);
    expect(classifyBillingTask({ name: "积分计费制度落地" })).toEqual([
      "功能",
      "计量器与费率",
      "积分计费",
    ]);
  });

  it("has unique billing paths", () => {
    const keys = flattenBillingModuleTree().map((n) => n.path.join(" / "));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
