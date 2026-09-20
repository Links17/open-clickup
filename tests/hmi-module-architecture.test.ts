import { describe, expect, it } from "vitest";
import {
  classifyHmiTask,
  flattenHmiModuleTree,
  HMI_MODULE_TREE,
} from "@/lib/hmi-module-architecture";

describe("HMI_MODULE_TREE", () => {
  it("keeps the four agent layers in template order", () => {
    expect(HMI_MODULE_TREE.map((x) => x.name)).toEqual(["客户端", "功能", "Agent", "基建"]);
  });

  it("flattens every designed path in tree order", () => {
    expect(flattenHmiModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "Web"],
      ["客户端", "App(Seeedash)"],
      ["功能"],
      ["功能", "画布与页面"],
      ["功能", "画布与页面", "画布编辑"],
      ["功能", "画布与页面", "图片导入"],
      ["功能", "相册模式"],
      ["功能", "内置设备 App"],
      ["功能", "内置设备 App", "Note"],
      ["功能", "内置设备 App", "Todo"],
      ["功能", "内置设备 App", "Clock"],
      ["功能", "内置设备 App", "Weather"],
      ["功能", "内置设备 App", "Album"],
      ["功能", "设备管理"],
      ["功能", "设备管理", "配网与绑定"],
      ["功能", "设备管理", "刷新与时区"],
      ["功能", "模拟器"],
      ["功能", "模拟器", "Sticky 模拟器Demo"],
      ["功能", "运营支持"],
      ["功能", "运营支持", "固件应用广场"],
      ["功能", "运营支持", "模版市场"],
      ["功能", "运营支持", "模版市场", "点赞"],
      ["功能", "运营支持", "模版市场", "浏览"],
      ["功能", "运营支持", "模版市场", "apply"],
      ["功能", "运营支持", "社交"],
      ["功能", "运营支持", "社交", "关注"],
      ["功能", "运营支持", "设备分享"],
      ["Agent"],
      ["Agent", "AI 布局"],
      ["Agent", "AI 出图"],
      ["Agent", "Skills"],
      ["Agent", "语音"],
      ["Agent", "语音", "多语言支持"],
      ["Agent", "MCP"],
      ["基建"],
      ["基建", "硬件与设备"],
      ["基建", "硬件与设备", "reTerminal Sticky"],
      ["基建", "硬件与设备", "reTerminal 系列"],
      ["基建", "sensecraft用户体系"],
      ["基建", "渲染服务"],
      ["基建", "渲染服务", "kovna"],
      ["基建", "渲染服务", "playwright"],
      ["基建", "固件 OTA"],
      ["基建", "LLM"],
      ["基建", "LLM", "Dify"],
    ]);
  });

  it("has unique paths", () => {
    const keys = flattenHmiModuleTree().map((node) => node.path.join(" / "));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("classifyHmiTask", () => {
  it("maps all 27 DEV titles onto the live tree", () => {
    const cases: Array<{ name: string; listFolder: string; path: string[] }> = [
      {
        name: "AI 任务识别、字段提取与确认创建",
        listFolder: "v2.0 Todolist",
        path: ["功能", "内置设备 App", "Todo"],
      },
      {
        name: "OTA 联调及 bug 修复",
        listFolder: "v2.3 指定设备 OTA",
        path: ["基建", "固件 OTA"],
      },
      {
        name: "Sticky 模拟器预研Demo",
        listFolder: "v2.3 指定设备 OTA",
        path: ["功能", "模拟器", "Sticky 模拟器Demo"],
      },
      {
        name: "Todo 任务状态同步",
        listFolder: "v2.0 Todolist",
        path: ["功能", "内置设备 App", "Todo"],
      },
      {
        name: "Todo 截止与循环规则",
        listFolder: "v2.0 Todolist",
        path: ["功能", "内置设备 App", "Todo"],
      },
      {
        name: "Todo 提醒配置与有效提醒下发",
        listFolder: "v2.0 Todolist",
        path: ["功能", "内置设备 App", "Todo"],
      },
      {
        name: "Todo 数据模型与服务接口",
        listFolder: "v2.0 Todolist",
        path: ["功能", "内置设备 App", "Todo"],
      },
      {
        name: "Todo、Weather、Clock、Photo（App + 服务）",
        listFolder: "v0.3 seeedash 支撑 sticky 上线",
        path: ["功能", "内置设备 App"],
      },
      {
        name: "app端语音生成布局和图片",
        listFolder: "v2.1 语音接入画布与照片，进一步移植编辑器",
        path: ["Agent", "语音"],
      },
      {
        name: "bug 修复",
        listFolder: "v2.2 设备分享",
        path: ["功能", "运营支持", "设备分享"],
      },
      {
        name: "优化",
        listFolder: "v2.2 设备分享",
        path: ["功能", "运营支持", "设备分享"],
      },
      {
        name: "优化",
        listFolder: "v2.3 指定设备 OTA",
        path: ["基建", "固件 OTA"],
      },
      {
        name: "优化app端图片导入",
        listFolder: "v2.1 语音接入画布与照片，进一步移植编辑器",
        path: ["功能", "画布与页面", "图片导入"],
      },
      {
        name: "优化app端画布编辑",
        listFolder: "v2.1 语音接入画布与照片，进一步移植编辑器",
        path: ["功能", "画布与页面", "画布编辑"],
      },
      {
        name: "共享关系数据模型整理",
        listFolder: "v2.2 设备分享",
        path: ["功能", "运营支持", "设备分享"],
      },
      {
        name: "共享设备成员与访问控制",
        listFolder: "v2.2 设备分享",
        path: ["功能", "运营支持", "设备分享"],
      },
      {
        name: "封装画布内容生成skill",
        listFolder: "v2.1 语音接入画布与照片，进一步移植编辑器",
        path: ["Agent", "Skills"],
      },
      {
        name: "接入ai 语音便签及联调设备实现主体流程",
        listFolder: "v0.1 seeedash 基础功能实现",
        path: ["功能", "内置设备 App", "Note"],
      },
      {
        name: "接入sensecraft 用户中心",
        listFolder: "v0.1 seeedash 基础功能实现",
        path: ["基建", "sensecraft用户体系"],
      },
      {
        name: "新增 2.x App Store 架构共同制定",
        listFolder: "v2.3.1 App Store",
        path: ["功能", "运营支持", "固件应用广场"],
      },
      {
        name: "管理端指定设备筛选与 OTA 发起接口",
        listFolder: "v2.3 指定设备 OTA",
        path: ["基建", "固件 OTA"],
      },
      {
        name: "解耦dify工作流：语义识别与布局生成",
        listFolder: "v2.1 语音接入画布与照片，进一步移植编辑器",
        path: ["基建", "LLM", "Dify"],
      },
      {
        name: "设备与共享成员状态同步及联调",
        listFolder: "v2.2 设备分享",
        path: ["功能", "运营支持", "设备分享"],
      },
      {
        name: "设备与固件版本校验及 OTA 任务下发",
        listFolder: "v2.3 指定设备 OTA",
        path: ["基建", "固件 OTA"],
      },
      {
        name: "设备共享邀请、接受与移除",
        listFolder: "v2.2 设备分享",
        path: ["功能", "运营支持", "设备分享"],
      },
      {
        name: "设备新增开机后绑定流程",
        listFolder: "v2.0 Todolist",
        path: ["功能", "设备管理", "配网与绑定"],
      },
      {
        name: "部分UI定稿交互优化",
        listFolder: "v0.2 seeedash 部分交互定稿优化",
        path: ["客户端", "App(Seeedash)"],
      },
    ];

    expect(cases).toHaveLength(27);
    for (const row of cases) {
      expect(classifyHmiTask({ name: row.name, listKind: "DEV", listFolder: row.listFolder }), row.name).toEqual(
        row.path,
      );
    }
  });

  it("leaves untitled release chores on the product root", () => {
    expect(classifyHmiTask({ name: "优化", listFolder: "v0.1 seeedash 基础功能实现" })).toBeNull();
    expect(classifyHmiTask({ name: "bug 修复", listFolder: "v0.3 seeedash 支撑 sticky 上线" })).toBeNull();
  });
});
