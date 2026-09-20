import { describe, expect, it } from "vitest";
import {
  VOICE_MODULE_TREE,
  classifyVoiceTask,
  flattenVoiceModuleTree,
} from "@/lib/voice-module-architecture";

describe("VOICE_MODULE_TREE", () => {
  it("keeps 客户端 / 功能 / Agent / 基建", () => {
    expect(VOICE_MODULE_TREE.map((x) => x.name)).toEqual(["客户端", "功能", "Agent", "基建"]);
  });

  it("flattens every designed path in tree order", () => {
    expect(flattenVoiceModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "App"],
      ["功能"],
      ["功能", "设备管理"],
      ["功能", "录音管理"],
      ["功能", "订阅与商业化"],
      ["功能", "订阅与商业化", "App Store 订阅"],
      ["功能", "订阅与商业化", "Google Play 订阅"],
      ["功能", "订阅与商业化", "微信订阅"],
      ["功能", "订阅与商业化", "套餐与权益"],
      ["功能", "订阅与商业化", "订单与异常"],
      ["功能", "用户反馈"],
      ["Agent"],
      ["Agent", "语音转写"],
      ["Agent", "智能总结"],
      ["基建"],
      ["基建", "硬件与设备"],
      ["基建", "硬件与设备", "ReSpeaker"],
      ["基建", "固件 OTA"],
      ["基建", "Flutter SDK"],
      ["基建", "计费"],
    ]);
  });
});

describe("classifyVoiceTask", () => {
  it("maps SenseCraft Voice DEV titles", () => {
    expect(classifyVoiceTask({ name: "ASR + LLM 订阅能力上线" })).toEqual([
      "功能",
      "订阅与商业化",
      "套餐与权益",
    ]);
    expect(
      classifyVoiceTask({ name: "AppStore 订阅集成，套餐升级，沙盒账号联调" }),
    ).toEqual(["功能", "订阅与商业化", "App Store 订阅"]);
    expect(classifyVoiceTask({ name: "Bug 修复", listFolder: "v0.3 商业化支持" })).toEqual([
      "功能",
      "订阅与商业化",
    ]);
    expect(classifyVoiceTask({ name: "Flutter SDK 开发与接入" })).toEqual(["基建", "Flutter SDK"]);
    expect(
      classifyVoiceTask({ name: "GooglePlay 订阅集成，套餐升级，沙盒账号联调" }),
    ).toEqual(["功能", "订阅与商业化", "Google Play 订阅"]);
    expect(classifyVoiceTask({ name: "OTA 升级" })).toEqual(["基建", "固件 OTA"]);
    expect(classifyVoiceTask({ name: "微信套餐订阅，支付异常相关处理" })).toEqual([
      "功能",
      "订阅与商业化",
      "微信订阅",
    ]);
    expect(classifyVoiceTask({ name: "总结和转写优化" })).toEqual(["Agent"]);
    expect(classifyVoiceTask({ name: "用户反馈" })).toEqual(["功能", "用户反馈"]);
    expect(classifyVoiceTask({ name: "计费计量功能集成" })).toEqual(["基建", "计费"]);
    expect(classifyVoiceTask({ name: "订单与异常处理" })).toEqual([
      "功能",
      "订阅与商业化",
      "订单与异常",
    ]);
    expect(classifyVoiceTask({ name: "订阅与付款功能集成" })).toEqual(["功能", "订阅与商业化"]);
    expect(classifyVoiceTask({ name: "订阅权益与端侧联动" })).toEqual([
      "功能",
      "订阅与商业化",
      "套餐与权益",
    ]);
  });

  it("keeps release chores on the product root", () => {
    expect(classifyVoiceTask({ name: "商业化验收与发布" })).toBeNull();
    expect(classifyVoiceTask({ name: "SenseCraft reSpeaker 测试" })).toBeNull();
    expect(classifyVoiceTask({ name: "一轮测试" })).toBeNull();
    expect(classifyVoiceTask({ name: "ASR转写总结质量用例" })).toBeNull();
    expect(classifyVoiceTask({ name: "Bug 修复" })).toBeNull();
  });

  it("has unique paths", () => {
    const keys = flattenVoiceModuleTree().map((n) => n.path.join(" / "));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
