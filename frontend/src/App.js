import React, { useRef, useEffect } from 'react';
import ECGChart from './components/ECGChart';
import { globalBuffer } from './data/DataBuffer';

function App() {
  const wsRef = useRef(null);
  const statusRef = useRef(null);
  const statusIndicatorRef = useRef(null);
  const salinityRef = useRef(null);
  const oxygenRef = useRef(null);
  const tempRef = useRef(null);
  const overlayRef = useRef(null);
  const alertTextRef = useRef(null);
  const alertSubRef = useRef(null);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    wsRef.current = new WebSocket(wsUrl);

    wsRef.current.onopen = () => {
      if (statusIndicatorRef.current) {
        statusIndicatorRef.current.classList.add('connected');
      }
      if (statusRef.current) {
        statusRef.current.textContent = '数据实时传输中';
      }
      console.log('WebSocket connected');
    };

    wsRef.current.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.raw && data.filtered) {
          globalBuffer.write(data.raw, data.filtered, data.alarm);

          if (salinityRef.current) {
            salinityRef.current.textContent = data.filtered.salinity.toFixed(2);
          }
          if (oxygenRef.current) {
            oxygenRef.current.textContent = data.filtered.oxygen.toFixed(2);
          }
          if (tempRef.current) {
            tempRef.current.textContent = data.filtered.temperature.toFixed(1);
          }
        }
      } catch (e) {
        console.error('Parse error:', e);
      }
    };

    wsRef.current.onclose = () => {
      if (statusIndicatorRef.current) {
        statusIndicatorRef.current.classList.remove('connected');
      }
      if (statusRef.current) {
        statusRef.current.textContent = '连接断开';
      }
      console.log('WebSocket disconnected');
    };

    wsRef.current.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    const removeAlarmListener = globalBuffer.onAlarmChange((isAlarm, message) => {
      if (overlayRef.current) {
        if (isAlarm) {
          overlayRef.current.style.display = 'flex';
        } else {
          overlayRef.current.style.display = 'none';
        }
      }
      if (alertTextRef.current && message) {
        alertTextRef.current.textContent = message;
      }
      if (alertSubRef.current) {
        const slope = globalBuffer.oxygenSlope;
        alertSubRef.current.textContent = `斜率: ${slope.toFixed(2)} mg/L/s | 含氧量骤降警告！`;
      }
    });

    return () => {
      removeAlarmListener();
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return (
    <div className="app">
      <div ref={overlayRef} className="emergency-overlay" style={{ display: 'none' }}>
        <div className="emergency-text">
          <span ref={alertTextRef}>3号大虾池缺氧了，快去救鱼！</span>
          <span ref={alertSubRef} className="emergency-sub"></span>
        </div>
      </div>

      <header className="header">
        <h1>🦀 海鲜池监控系统</h1>
        <div className="status">
          <span ref={statusIndicatorRef} className="status-indicator"></span>
          <span ref={statusRef}>连接中...</span>
        </div>
      </header>

      <div className="pool-info">
        <div className="pool-card">
          <h3>当前盐度</h3>
          <div className="value">
            <span ref={salinityRef}>0.00</span>
            <span className="unit">‰</span>
          </div>
        </div>
        <div className="pool-card">
          <h3>含氧量</h3>
          <div className="value">
            <span ref={oxygenRef}>0.00</span>
            <span className="unit">mg/L</span>
          </div>
        </div>
        <div className="pool-card">
          <h3>水温</h3>
          <div className="value">
            <span ref={tempRef}>0.0</span>
            <span className="unit">°C</span>
          </div>
        </div>
        <div className="pool-card">
          <h3>海鲜池</h3>
          <div className="value" style={{ fontSize: '18px' }}>
            帝王蟹 & 东星斑
          </div>
        </div>
      </div>

      <div className="charts-container">
        <ECGChart
          title="盐度监测 (Salinity)"
          dataKey="salinity"
          minValue={30}
          maxValue={35}
          unit="‰"
          showRaw={true}
        />

        <ECGChart
          title="含氧量监测 (Dissolved Oxygen)"
          dataKey="oxygen"
          rawColor="#ff9f43"
          filteredColor="#00d4ff"
          minValue={4}
          maxValue={9}
          unit="mg/L"
          showRaw={true}
        />

        <ECGChart
          title="水温监测 (Temperature)"
          dataKey="temperature"
          rawColor="#a29bfe"
          filteredColor="#fd79a8"
          minValue={15}
          maxValue={22}
          unit="°C"
          showRaw={false}
        />
      </div>
    </div>
  );
}

export default App;
