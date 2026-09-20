import { describe, expect, it } from "vitest";
import {
  ROBOTICS_MODULE_TREE,
  classifyRoboticsTask,
  flattenRoboticsModuleTree,
} from "@/lib/robotics-module-architecture";

describe("ROBOTICS_MODULE_TREE", () => {
  it("keeps the five layers in design order", () => {
    expect(ROBOTICS_MODULE_TREE.map((x) => x.name)).toEqual([
      "客户端",
      "功能",
      "模型",
      "算力",
      "基建",
    ]);
  });

  it("flattens every designed path in tree order", () => {
    expect(flattenRoboticsModuleTree().map((node) => node.path)).toEqual([
      ["客户端"],
      ["客户端", "Windows"],
      ["客户端", "macOS"],
      ["客户端", "Linux"],
      ["功能"],
      ["功能", "项目工作区"],
      ["功能", "设备接入与设置"],
      ["功能", "设备接入与设置", "设备识别"],
      ["功能", "设备接入与设置", "相机设置"],
      ["功能", "设备接入与设置", "机械臂校准"],
      ["功能", "数据采集与数据集"],
      ["功能", "模型训练"],
      ["功能", "模型推理"],
      ["功能", "远程遥操"],
      ["功能", "模型与产物管理"],
      ["功能", "账号、计费与平台通用能力"],
      ["模型"],
      ["模型", "模仿学习策略"],
      ["模型", "模仿学习策略", "ACT"],
      ["模型", "VLA 模型"],
      ["模型", "VLA 模型", "π0.5"],
      ["模型", "VLA 模型", "NVIDIA GR00T N1.5"],
      ["模型", "VLA 模型", "NVIDIA GR00T N1.7"],
      ["模型", "视觉感知"],
      ["模型", "视觉感知", "YOLO"],
      ["模型", "视觉感知", "OpenCV"],
      ["模型", "模型工具链"],
      ["模型", "模型工具链", "LeRobot"],
      ["模型", "模型工具链", "Hugging Face"],
      ["算力"],
      ["算力", "本地工作站"],
      ["算力", "边缘算力"],
      ["算力", "边缘算力", "Jetson Thor"],
      ["算力", "边缘算力", "J4012"],
      ["算力", "云端 GPU"],
      ["算力", "训练节点接入与调度"],
      ["基建"],
      ["基建", "设备驱动与适配"],
      ["基建", "设备驱动与适配", "RS"],
      ["基建", "设备驱动与适配", "SO-ARM"],
      ["基建", "网络通信"],
      ["基建", "数据与模型存储"],
    ]);
  });
});

describe("classifyRoboticsTask", () => {
  it("matches precise model names before generic training or inference", () => {
    expect(classifyRoboticsTask({ name: "支持 p0.5 训练", listKind: "DEV" })).toEqual([
      "模型",
      "VLA 模型",
      "π0.5",
    ]);
    expect(classifyRoboticsTask({ name: "支持 pi0.5 推理", listKind: "DEV" })).toEqual([
      "模型",
      "VLA 模型",
      "π0.5",
    ]);
    expect(classifyRoboticsTask({ name: "GR00T N1.7 接入", listKind: "DEV" })).toEqual([
      "模型",
      "VLA 模型",
      "NVIDIA GR00T N1.7",
    ]);
    expect(classifyRoboticsTask({ name: "GROOT N1.5 评估", listKind: "DEV" })).toEqual([
      "模型",
      "VLA 模型",
      "NVIDIA GR00T N1.5",
    ]);
    expect(classifyRoboticsTask({ name: "ACT 训练流程", listKind: "DEV" })).toEqual([
      "模型",
      "模仿学习策略",
      "ACT",
    ]);
  });

  it("recognizes vision, toolchain, and compute aliases", () => {
    expect(classifyRoboticsTask({ name: "open cv Demo", listKind: "DEV" })).toEqual([
      "模型",
      "视觉感知",
    ]);
    expect(classifyRoboticsTask({ name: "YOLO 检测接入", listKind: "DEV" })).toEqual([
      "模型",
      "视觉感知",
      "YOLO",
    ]);
    expect(classifyRoboticsTask({ name: "LeRobot 数据集导出", listKind: "DEV" })).toEqual([
      "模型",
      "模型工具链",
      "LeRobot",
    ]);
    expect(classifyRoboticsTask({ name: "Hugging Face 模型上传", listKind: "DEV" })).toEqual([
      "模型",
      "模型工具链",
      "Hugging Face",
    ]);
    expect(classifyRoboticsTask({ name: "GPU Agent 节点接入", listKind: "DEV" })).toEqual([
      "基建",
      "GPU调度",
    ]);
    expect(classifyRoboticsTask({ name: "Jetson Thor 部署", listKind: "DEV" })).toEqual([
      "算力",
      "边缘算力",
      "Jetson Thor",
    ]);
    expect(classifyRoboticsTask({ name: "J4012 边缘推理", listKind: "DEV" })).toEqual([
      "算力",
      "边缘算力",
      "J4012",
    ]);
  });

  it("maps client, feature, and infrastructure titles", () => {
    expect(classifyRoboticsTask({ name: "Windows 安装包", listKind: "DEV" })).toEqual([
      "客户端",
      "Windows",
    ]);
    expect(classifyRoboticsTask({ name: "macOS 签名", listKind: "DEV" })).toEqual([
      "客户端",
      "macOS",
    ]);
    expect(classifyRoboticsTask({ name: "Linux 适配", listKind: "DEV" })).toEqual([
      "客户端",
      "Linux",
    ]);
    expect(classifyRoboticsTask({ name: "Workspace 项目切换", listKind: "DEV" })).toEqual([
      "功能",
      "项目工作区",
    ]);
    expect(classifyRoboticsTask({ name: "相机与 HID 设备设置", listKind: "DEV" })).toEqual([
      "功能",
      "设备接入与设置",
      "相机设置",
    ]);
    expect(classifyRoboticsTask({ name: "机械臂校准流程", listKind: "DEV" })).toEqual([
      "功能",
      "设备接入与设置",
      "机械臂校准",
    ]);
    expect(classifyRoboticsTask({ name: "数据集采集", listKind: "DEV" })).toEqual([
      "功能",
      "数据采集与数据集",
    ]);
    expect(classifyRoboticsTask({ name: "模型训练任务队列", listKind: "DEV" })).toEqual([
      "功能",
      "模型训练",
    ]);
    expect(classifyRoboticsTask({ name: "模型推理服务", listKind: "DEV" })).toEqual([
      "功能",
      "模型推理",
    ]);
    expect(classifyRoboticsTask({ name: "远程遥操延迟优化", listKind: "DEV" })).toEqual([
      "功能",
      "远程遥操",
    ]);
    expect(classifyRoboticsTask({ name: "账号登录与支付", listKind: "DEV" })).toEqual([
      "基建",
      "支付",
    ]);
    expect(classifyRoboticsTask({ name: "云端 WebRTC 基础服务搭建", listKind: "DEV" })).toEqual([
      "基建",
      "数据基建",
      "webrct服务",
    ]);
    expect(classifyRoboticsTask({ name: "SO-ARM 驱动适配", listKind: "DEV" })).toEqual([
      "基建",
      "设备驱动与适配",
      "SO-ARM",
    ]);
    expect(classifyRoboticsTask({ name: "SOarm 通信协议", listKind: "DEV" })).toEqual([
      "基建",
      "设备驱动与适配",
      "SO-ARM",
    ]);
    expect(classifyRoboticsTask({ name: "RS 机械臂适配", listKind: "DEV" })).toEqual([
      "基建",
      "设备驱动与适配",
      "RS",
    ]);
    expect(classifyRoboticsTask({ name: "模型和数据集存储", listKind: "DEV" })).toEqual([
      "基建",
      "数据基建",
    ]);
    expect(classifyRoboticsTask({ name: "本地工作站训练环境", listKind: "DEV" })).toEqual([
      "算力",
      "本地工作站",
    ]);
    expect(classifyRoboticsTask({ name: "云端 GPU 租用", listKind: "DEV" })).toEqual([
      "算力",
      "云端 GPU",
    ]);
  });

  it("keeps uncertain or generic planning/test/market titles on the product root", () => {
    expect(classifyRoboticsTask({ name: "未知事项", listKind: "DEV" })).toBeNull();
    expect(classifyRoboticsTask({ name: "测试", listKind: "TEST" })).toBeNull();
    expect(classifyRoboticsTask({ name: "产品规划文档", listKind: "PLANNING" })).toBeNull();
    expect(classifyRoboticsTask({ name: "市场活动", listKind: "MARKET" })).toBeNull();
    expect(classifyRoboticsTask({ name: "桌面端发布与升级", listKind: "DEV" })).toBeNull();
  });

  it("still maps planning titles when they name a concrete capability", () => {
    expect(classifyRoboticsTask({ name: "支持 p0.5 训练", listKind: "PLANNING" })).toEqual([
      "模型",
      "VLA 模型",
      "π0.5",
    ]);
  });

  it("uses the shared parent when a title names two sibling capabilities", () => {
    expect(classifyRoboticsTask({ name: "GR00T 1.7 vs pi0.5 对比预研", listKind: "DEV" })).toEqual([
      "模型",
      "VLA 模型",
    ]);
    expect(classifyRoboticsTask({ name: "RS / SOarm 活动能力", listKind: "DEV" })).toEqual([
      "基建",
      "设备驱动与适配",
    ]);
  });

  it("maps account and teleop titles that do not use the default keywords", () => {
    expect(classifyRoboticsTask({ name: "统一用户中心接入", listKind: "DEV" })).toEqual([
      "基建",
      "sensecraft用户体系",
    ]);
    expect(classifyRoboticsTask({ name: "GPU 训练推理消费接入", listKind: "DEV" })).toEqual([
      "基建",
      "计费",
    ]);
    expect(classifyRoboticsTask({ name: "云推理/训练计费", listKind: "DEV" })).toEqual([
      "基建",
      "计费",
    ]);
    expect(classifyRoboticsTask({ name: "支付及账单集成", listKind: "DEV" })).toEqual([
      "基建",
      "支付",
    ]);
    expect(
      classifyRoboticsTask({ name: "云端 leader(鼠标键盘) 操作 edge 机械臂", listKind: "DEV" }),
    ).toEqual(["功能", "远程遥操"]);
  });

  it("maps remaining robotics DEV titles onto the live tree", () => {
    expect(classifyRoboticsTask({ name: "Agent Skill Demo", listKind: "DEV" })).toEqual([
      "模型",
      "LLM",
      "Agent Skill",
    ]);
    expect(classifyRoboticsTask({ name: "GPU 列表及调度倍率统计及展示", listKind: "DEV" })).toEqual([
      "基建",
      "GPU调度",
    ]);
    expect(classifyRoboticsTask({ name: "远程固定动作回放", listKind: "DEV" })).toEqual([
      "功能",
      "远程遥操",
    ]);
    expect(
      classifyRoboticsTask({ name: "edge 接入云端服务 + 远程指令控制打通", listKind: "DEV" }),
    ).toEqual(["功能", "远程遥操"]);
    expect(classifyRoboticsTask({ name: "云端多路画面展示", listKind: "DEV" })).toEqual([
      "功能",
      "远程遥操",
    ]);
    expect(classifyRoboticsTask({ name: "新的机械臂设备支持", listKind: "DEV" })).toEqual([
      "功能",
      "设备接入与设置",
    ]);
    expect(classifyRoboticsTask({ name: "引导Web 上线", listKind: "DEV" })).toBeNull();
    expect(classifyRoboticsTask({ name: "Bug修复及多平台发版", listKind: "DEV" })).toBeNull();
  });
});
