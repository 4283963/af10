#!/bin/bash

echo "=========================================="
echo "   海鲜池监控系统 - 快速启动"
echo "=========================================="

echo ""
echo "[1/2] 启动后端服务..."
cd backend
if [ ! -d "build" ]; then
    echo "首次运行，正在构建后端..."
    mkdir build
    cd build
    cmake ..
    make -j4
    cd ..
fi
cd build
./seafood_monitor &
BACKEND_PID=$!
cd ../..

echo ""
echo "[2/2] 安装前端依赖并启动前端..."
cd frontend
if [ ! -d "node_modules" ]; then
    echo "首次运行，正在安装前端依赖..."
    npm install
fi

echo ""
echo "=========================================="
echo "系统启动完成！"
echo "后端地址: http://localhost:8080"
echo "前端地址: http://localhost:3000"
echo "=========================================="
echo ""

npm start

wait $BACKEND_PID
