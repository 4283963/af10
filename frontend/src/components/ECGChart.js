import React, { useRef, useEffect } from 'react';
import { globalBuffer, BUFFER_SIZE } from '../data/DataBuffer';

const ECGChart = ({
  title,
  dataKey,
  rawColor = '#ff6b6b',
  filteredColor = '#00ff88',
  showRaw = true,
  minValue,
  maxValue,
  unit = ''
}) => {
  const canvasRef = useRef(null);
  const valueRef = useRef(null);
  const rafRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = rect.width + 'px';
      canvas.style.height = rect.height + 'px';
    };

    resize();
    window.addEventListener('resize', resize);

    const range = maxValue - minValue;
    const padding = 10;

    const rawKeyMap = {
      salinity: 'rawSalinity',
      oxygen: 'rawOxygen',
      temperature: 'rawTemp'
    };
    const filteredKeyMap = {
      salinity: 'filteredSalinity',
      oxygen: 'filteredOxygen',
      temperature: 'filteredTemp'
    };

    const ALARM_COLOR = '#b967ff';

    const rawArr = globalBuffer[rawKeyMap[dataKey]];
    const filteredArr = globalBuffer[filteredKeyMap[dataKey]];

    const draw = () => {
      const cssW = canvas.width / dpr;
      const cssH = canvas.height / dpr;
      const drawW = cssW - 2 * padding;
      const drawH = cssH - 2 * padding;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0d0d12';
      ctx.fillRect(0, 0, cssW, cssH);

      ctx.strokeStyle = '#1a1a24';
      ctx.lineWidth = 1;
      const gridRows = 5;
      for (let i = 0; i <= gridRows; i++) {
        const y = padding + drawH * (i / gridRows);
        ctx.beginPath();
        ctx.moveTo(padding, y);
        ctx.lineTo(cssW - padding, y);
        ctx.stroke();
      }

      const count = Math.min(globalBuffer.getReadableCount(), 600);
      if (count < 2) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }

      const xStep = drawW / 600;
      const idx = globalBuffer.writeIdx;

      const isAlarm = dataKey === 'oxygen' && globalBuffer.isOxygenAlarm();
      const currentFilteredColor = isAlarm ? ALARM_COLOR : filteredColor;
      const currentRawColor = isAlarm ? ALARM_COLOR : rawColor;
      const filteredLineWidth = isAlarm ? 5 : 2.5;
      const rawLineWidth = isAlarm ? 3 : 1.5;

      const drawLine = (data, color, lineWidth) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.shadowColor = color;
        ctx.shadowBlur = isAlarm ? 12 : 4;
        ctx.lineJoin = 'round';
        ctx.beginPath();

        const startIdx = idx >= count ? idx - count : (BUFFER_SIZE + idx - count);

        for (let i = 0; i < count; i++) {
          const bufIdx = (startIdx + i) % BUFFER_SIZE;
          const x = padding + i * xStep;
          const val = data[bufIdx];
          const normalized = (val - minValue) / range;
          const y = cssH - padding - normalized * drawH;

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      };

      if (showRaw) {
        drawLine(rawArr, currentRawColor, rawLineWidth);
      }
      drawLine(filteredArr, currentFilteredColor, filteredLineWidth);

      const lastFilteredIdx = (idx - 1 + BUFFER_SIZE) % BUFFER_SIZE;
      const lastFilteredVal = filteredArr[lastFilteredIdx];
      const normalizedLast = (lastFilteredVal - minValue) / range;
      const lastX = padding + (count - 1) * xStep;
      const lastY = cssH - padding - normalizedLast * drawH;

      ctx.beginPath();
      ctx.arc(lastX, lastY, isAlarm ? 7 : 4, 0, Math.PI * 2);
      ctx.fillStyle = currentFilteredColor;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(lastX, lastY, isAlarm ? 14 : 8, 0, Math.PI * 2);
      ctx.fillStyle = currentFilteredColor + '33';
      ctx.fill();

      if (valueRef.current) {
        valueRef.current.textContent = lastFilteredVal.toFixed(2);
        valueRef.current.style.color = currentFilteredColor;
        if (isAlarm) {
          valueRef.current.style.textShadow = `0 0 10px ${ALARM_COLOR}, 0 0 20px ${ALARM_COLOR}`;
        } else {
          valueRef.current.style.textShadow = 'none';
        }
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
    };
  }, [dataKey, minValue, maxValue, showRaw, rawColor, filteredColor]);

  return (
    <div className="chart-section">
      <div className="chart-header">
        <div className="chart-title">{title}</div>
        <div className="chart-legend">
          {showRaw && (
            <div className="legend-item">
              <span className="legend-color" style={{ background: dataKey === 'oxygen' && globalBuffer.isOxygenAlarm() ? '#b967ff' : rawColor }}></span>
              <span>原始数据</span>
            </div>
          )}
          <div className="legend-item">
            <span className="legend-color" style={{ background: dataKey === 'oxygen' && globalBuffer.isOxygenAlarm() ? '#b967ff' : filteredColor }}></span>
            <span>过滤后</span>
          </div>
        </div>
      </div>
      <div className="chart-wrapper">
        <canvas ref={canvasRef} className="chart-canvas" />
        <div className="chart-current-value">
          <span ref={valueRef}>0.00</span>
          <span style={{ fontSize: '12px', opacity: 0.7 }}>{unit}</span>
        </div>
      </div>
    </div>
  );
};

export default ECGChart;
