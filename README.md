# 海鲜池监控系统

海鲜酒楼海鲜池水质实时监控系统，基于 C++ Crow 后端和 React + Canvas 前端实现。

## 功能特性

- **实时数据采集**：传感器每秒发送30次水质数据（盐度、含氧量、水温）
- **智能过滤算法**：通过中位数滤波和Z-score异常检测，去除充氧泵气泡带来的虚假波动
- **WebSocket实时推送**：C++后端高性能处理，实时推送纯净数据到前端
- **Canvas心电图绘图**：前端用Canvas高频绘制水质波动曲线，类似心电图效果
- **原始/过滤数据对比**：同时显示原始传感器数据和过滤后的纯净数据

## 技术架构

### 后端 (C++)
- **框架**: Crow (高性能 C++ Web 框架)
- **通信**: WebSocket
- **滤波算法**: 中位数滤波 + Z-score 异常检测
- **采样频率**: 30Hz (每秒30次)

### 前端 (React)
- **框架**: React 18
- **绘图**: HTML5 Canvas
- **样式**: CSS3
- **动画**: requestAnimationFrame 高频刷新

## 项目结构

```
af10/
├── backend/                 # C++ 后端
│   ├── CMakeLists.txt       # 构建配置
│   ├── include/
│   │   └── data_filter.h    # 数据过滤器头文件
│   └── src/
│       ├── main.cpp         # 主服务程序
│       └── data_filter.cpp  # 数据过滤算法
└── frontend/                # React 前端
    ├── package.json
    ├── public/
    │   └── index.html
    └── src/
        ├── index.js
        ├── index.css
        ├── App.js           # 主应用组件
        └── components/
            └── ECGChart.js  # Canvas心电图组件
```

## 快速开始

### 1. 构建并运行后端

```bash
cd backend
mkdir build && cd build
cmake ..
make -j4
./seafood_monitor
```

后端将在 `http://localhost:8080` 启动。

### 2. 运行前端

```bash
cd frontend
npm install
npm start
```

前端将在 `http://localhost:3000` 启动。

## 数据格式

### WebSocket 消息格式

```json
{
  "raw": {
    "salinity": 32.1,
    "oxygen": 6.5,
    "temperature": 18.2,
    "timestamp": 1234567890
  },
  "filtered": {
    "salinity": 32.05,
    "oxygen": 6.48,
    "temperature": 18.2,
    "timestamp": 1234567890
  }
}
```

## 滤波算法说明

### 气泡干扰处理

充氧泵产生的气泡会导致传感器读数出现瞬时尖峰，系统采用以下方法过滤：

1. **Z-score 异常检测**：计算当前值与历史窗口的标准差倍数，超过阈值则判定为异常
2. **中位数滤波**：对异常值用窗口中位数替代，避免均值受极端值影响
3. **滑动窗口**：维护30个样本的滑动窗口，平滑数据波动

### 参数配置

- 窗口大小: 30个样本 (约1秒数据)
- Z-score阈值: 2.0倍标准差
- 绝对差值阈值: 盐度0.3‰, 含氧量0.8mg/L

## API 接口

- `GET /` - 服务器状态
- `GET /health` - 健康检查
- `WebSocket /ws` - 实时数据推送

## 监控指标

| 指标 | 正常范围 | 单位 |
|------|----------|------|
| 盐度 | 30-35 | ‰ |
| 含氧量 | 4-9 | mg/L |
| 水温 | 15-22 | °C |
