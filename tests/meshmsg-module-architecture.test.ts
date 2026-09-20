import { describe, expect, it } from "vitest";
import {
  MESHMSG_MODULE_TREE,
  classifyMeshmsgTask,
  flattenMeshmsgModuleTree,
} from "@/lib/meshmsg-module-architecture";

describe("MESHMSG_MODULE_TREE", () => {
  it("keeps 客户端 / 功能 / 基建", () => {
    expect(MESHMSG_MODULE_TREE.map((x) => x.name)).toEqual(["客户端", "功能", "基建"]);
  });

  it("flattens every designed path in tree order", () => {
    expect(flattenMeshmsgModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "App"],
      ["功能"],
      ["功能", "消息与频道"],
      ["功能", "消息与频道", "云建频道"],
      ["功能", "消息与频道", "面对面建群"],
      ["功能", "消息与频道", "面对面分享"],
      ["功能", "消息与频道", "语音与图片"],
      ["功能", "节点"],
      ["功能", "节点", "Clear NodeDB"],
      ["功能", "地图"],
      ["功能", "地图", "离线缓存"],
      ["功能", "地图", "自定义瓦片"],
      ["功能", "设备连接"],
      ["功能", "设备连接", "扫描与识别"],
      ["功能", "设备连接", "连接与配对"],
      ["功能", "设备连接", "断线重连"],
      ["功能", "设备配置"],
      ["功能", "设备配置", "频点设置"],
      ["功能", "设备配置", "MQTT / Network / Channel"],
      ["功能", "设备配置", "托管模式"],
      ["基建"],
      ["基建", "协议"],
      ["基建", "协议", "Meshtastic 公版"],
      ["基建", "协议", "ShiftMesh"],
      ["基建", "协议", "Meshtastic Core"],
      ["基建", "固件 OTA"],
    ]);
  });
});

describe("classifyMeshmsgTask", () => {
  it("maps MeshMSG DEV titles", () => {
    expect(classifyMeshmsgTask({ name: "Clear NodeDB 与删除连接过节点" })).toEqual([
      "功能",
      "节点",
      "Clear NodeDB",
    ]);
    expect(classifyMeshmsgTask({ name: "MQTT / Network / Channel 配置" })).toEqual([
      "功能",
      "设备配置",
      "MQTT / Network / Channel",
    ]);
    expect(classifyMeshmsgTask({ name: "Map 离线缓存" })).toEqual(["功能", "地图", "离线缓存"]);
    expect(classifyMeshmsgTask({ name: "Meshtastic Core 接入" })).toEqual([
      "基建",
      "协议",
      "Meshtastic Core",
    ]);
    expect(classifyMeshmsgTask({ name: "ShiftMesh BLE 扫描与协议识别" })).toEqual([
      "基建",
      "协议",
      "ShiftMesh",
    ]);
    expect(classifyMeshmsgTask({ name: "ShiftMesh 聊天与消息链路" })).toEqual([
      "功能",
      "消息与频道",
    ]);
    expect(classifyMeshmsgTask({ name: "ShiftMesh 自研协议文档对接" })).toEqual([
      "基建",
      "协议",
      "ShiftMesh",
    ]);
    expect(classifyMeshmsgTask({ name: "冷启动设备连接优化" })).toEqual([
      "功能",
      "设备连接",
      "连接与配对",
    ]);
    expect(classifyMeshmsgTask({ name: "去除 Meshtastic 公版逻辑" })).toEqual([
      "基建",
      "协议",
      "Meshtastic 公版",
    ]);
    expect(classifyMeshmsgTask({ name: "地图加载缺地块问题修复" })).toEqual([
      "功能",
      "地图",
      "自定义瓦片",
    ]);
    expect(classifyMeshmsgTask({ name: "地图新增自定义瓦片功能" })).toEqual([
      "功能",
      "地图",
      "自定义瓦片",
    ]);
    expect(classifyMeshmsgTask({ name: "托管模式功能" })).toEqual(["功能", "设备配置", "托管模式"]);
    expect(classifyMeshmsgTask({ name: "支持Meshtactic 公版协议" })).toEqual([
      "基建",
      "协议",
      "Meshtastic 公版",
    ]);
    expect(classifyMeshmsgTask({ name: "新增设置频点功能" })).toEqual([
      "功能",
      "设备配置",
      "频点设置",
    ]);
    expect(classifyMeshmsgTask({ name: "暂存 Meshtastic 公版版本分支" })).toEqual([
      "基建",
      "协议",
      "Meshtastic 公版",
    ]);
    expect(classifyMeshmsgTask({ name: "最新固件整体验收与提测" })).toEqual(["基建", "固件 OTA"]);
    expect(classifyMeshmsgTask({ name: "消息收发模块联调" })).toEqual(["功能", "消息与频道"]);
    expect(
      classifyMeshmsgTask({ name: "联调", listFolder: "v0.5 面对面建群与分享" }),
    ).toEqual(["功能", "消息与频道", "面对面建群"]);
    expect(
      classifyMeshmsgTask({ name: "联调测试及bug修复", listFolder: "v0.8 语音/图片消息协议" }),
    ).toEqual(["功能", "消息与频道", "语音与图片"]);
    expect(classifyMeshmsgTask({ name: "自研协议云建频道" })).toEqual([
      "功能",
      "消息与频道",
      "云建频道",
    ]);
    expect(classifyMeshmsgTask({ name: "语音，图片消息协议新增" })).toEqual([
      "功能",
      "消息与频道",
      "语音与图片",
    ]);
    expect(classifyMeshmsgTask({ name: "面对面分享" })).toEqual([
      "功能",
      "消息与频道",
      "面对面分享",
    ]);
    expect(classifyMeshmsgTask({ name: "面对面建群" })).toEqual([
      "功能",
      "消息与频道",
      "面对面建群",
    ]);
  });

  it("keeps release chores on the product root", () => {
    expect(classifyMeshmsgTask({ name: "软著及备案号提交" })).toBeNull();
    expect(classifyMeshmsgTask({ name: "SenseCraft MeshMSG 测试主线" })).toBeNull();
    expect(classifyMeshmsgTask({ name: "国内版本上架" })).toBeNull();
    expect(classifyMeshmsgTask({ name: "联调" })).toBeNull();
  });

  it("has unique paths", () => {
    const keys = flattenMeshmsgModuleTree().map((n) => n.path.join(" / "));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
