import { describe, expect, it } from "vitest";
import {
  VIBE_MODULE_TREE,
  classifyVibeTask,
  flattenVibeModuleTree,
} from "@/lib/vibe-module-architecture";

describe("VIBE_MODULE_TREE", () => {
  it("keeps the four agent layers in template order", () => {
    expect(VIBE_MODULE_TREE.map((x) => x.name)).toEqual(["客户端", "功能", "Agent", "基建"]);
  });

  it("flattens every designed path in tree order", () => {
    expect(flattenVibeModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "Web"],
      ["客户端", "落地页"],
      ["功能"],
      ["功能", "固件交付"],
      ["功能", "固件交付", "云端编译"],
      ["功能", "固件交付", "浏览器烧录"],
      ["功能", "固件交付", "串口调试"],
      ["功能", "固件交付", "源码交付"],
      ["功能", "模拟器"],
      ["功能", "模拟器", "WIo 模拟器"],
      ["功能", "模拟器", "Sticky 模拟器"],
      ["功能", "课程与学校"],
      ["功能", "课程与学校", "课堂码"],
      ["功能", "课程与学校", "学校席位"],
      ["功能", "生态拓展"],
      ["功能", "生态拓展", "SenseCraft AI 应用广场打通"],
      ["功能", "生态拓展", "SaaS 连接器"],
      ["功能", "运营与反馈"],
      ["功能", "运营与反馈", "Zoho工单"],
      ["功能", "运营与反馈", "公告"],
      ["功能", "语音输入"],
      ["Agent"],
      ["Agent", "计划模式"],
      ["Agent", "Skills"],
      ["Agent", "MCP"],
      ["Agent", "联网检索"],
      ["Agent", "委派"],
      ["Agent", "记忆"],
      ["Agent", "沙箱"],
      ["Agent", "视觉"],
      ["Agent", "产物展示"],
      ["Agent", "澄清"],
      ["基建"],
      ["基建", "硬件与设备"],
      ["基建", "硬件与设备", "Wio Terminal"],
      ["基建", "硬件与设备", "XIAO ESP32-S3"],
      ["基建", "硬件与设备", "Grove Beginner Kit"],
      ["基建", "硬件与设备", "reTerminal Sticky"],
      ["基建", "硬件与设备", "Wio Tracker Pro"],
      ["基建", "硬件与设备", "reCamera 1代"],
      ["基建", "硬件与设备", "reCamera pro"],
      ["基建", "sensecraft用户体系"],
      ["基建", "sensecraft用户体系", "Github"],
      ["基建", "sensecraft用户体系", "Google"],
      ["基建", "sensecraft用户体系", "Bazaar"],
      ["基建", "sensecraft用户体系", "Email"],
      ["基建", "sensecraft用户体系", "Apple"],
      ["基建", "支付"],
      ["基建", "支付", "微信"],
      ["基建", "支付", "Braintree 信用卡"],
      ["基建", "支付", "PayPal"],
      ["基建", "计费"],
      ["基建", "计费", "套餐订阅"],
      ["基建", "计费", "额外用量购买"],
      ["基建", "LLM API 网关"],
      ["基建", "LLM API 网关", "DeepSeek v4 flash"],
      ["基建", "LLM API 网关", "DeepSeek v4 p ro"],
    ]);
  });
});

describe("classifyVibeTask", () => {
  it("maps product capabilities before generic release chores", () => {
    expect(classifyVibeTask({ name: "Wio Terminal 模拟器" })).toEqual([
      "功能",
      "模拟器",
      "WIo 模拟器",
    ]);
    expect(classifyVibeTask({ name: "Sticky 模拟器" })).toEqual([
      "功能",
      "模拟器",
      "Sticky 模拟器",
    ]);
    expect(classifyVibeTask({ name: "sticky 接入" })).toEqual([
      "基建",
      "硬件与设备",
      "reTerminal Sticky",
    ]);
    expect(classifyVibeTask({ name: "应用广场打通" })).toEqual([
      "功能",
      "生态拓展",
      "SenseCraft AI 应用广场打通",
    ]);
    expect(classifyVibeTask({ name: "课堂码登入支持" })).toEqual(["功能", "课程与学校", "课堂码"]);
    expect(classifyVibeTask({ name: "烧录界面 UIUX 优化" })).toEqual([
      "功能",
      "固件交付",
      "浏览器烧录",
    ]);
    expect(classifyVibeTask({ name: "硬件支持 和 各种传感器" })).toEqual(["基建", "硬件与设备"]);
    expect(classifyVibeTask({ name: "增加语音输入" })).toEqual(["功能", "语音输入"]);
    expect(classifyVibeTask({ name: "新对话首屏重设计" })).toEqual(["客户端", "Web"]);
    expect(classifyVibeTask({ name: "添加Agent运行过程" })).toEqual(["Agent"]);
    expect(classifyVibeTask({ name: "接入 MCP 工具" })).toEqual(["Agent", "MCP"]);
    expect(classifyVibeTask({ name: "Arduino sandbox 回收" })).toEqual(["Agent", "沙箱"]);
    expect(classifyVibeTask({ name: "模型切换" })).toEqual(["基建", "LLM API 网关"]);
    expect(classifyVibeTask({ name: "统计 deepseek-v4-flash 缓存命中率" })).toEqual([
      "基建",
      "LLM API 网关",
      "DeepSeek v4 flash",
    ]);
    expect(classifyVibeTask({ name: "PayPal 支付支持" })).toEqual(["基建", "支付", "PayPal"]);
    expect(classifyVibeTask({ name: "统一计费中心接入" })).toEqual(["基建", "计费"]);
    expect(classifyVibeTask({ name: "Token 消耗降低80%" })).toEqual(["基建", "计费"]);
    expect(classifyVibeTask({ name: "sensecraft 用户体系集成" })).toEqual([
      "基建",
      "sensecraft用户体系",
    ]);
    expect(classifyVibeTask({ name: "自动续费" })).toEqual(["基建", "计费", "套餐订阅"]);
    expect(classifyVibeTask({ name: "工作区用量提示与账单/套餐设置" })).toEqual([
      "基建",
      "计费",
      "额外用量购买",
    ]);
    expect(classifyVibeTask({ name: "公开定价页与订阅转化" })).toEqual(["客户端", "落地页"]);
    expect(classifyVibeTask({ name: "Edge/360 浏览器全功能支持" })).toEqual(["客户端", "Web"]);
    expect(classifyVibeTask({ name: "接入工单系统" })).toEqual([
      "功能",
      "运营与反馈",
      "Zoho工单",
    ]);
  });

  it("keeps release chores on the product root", () => {
    expect(classifyVibeTask({ name: "Bug 修复" })).toBeNull();
    expect(classifyVibeTask({ name: "Bug修复及 v1.0 上线" })).toBeNull();
    expect(classifyVibeTask({ name: "Beta 版本上线" })).toBeNull();
    expect(classifyVibeTask({ name: "测试" })).toBeNull();
  });
});
