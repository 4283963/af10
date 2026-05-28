const BUFFER_SIZE = 900;

class DataBuffer {
  constructor() {
    this.rawSalinity = new Float32Array(BUFFER_SIZE);
    this.rawOxygen = new Float32Array(BUFFER_SIZE);
    this.rawTemp = new Float32Array(BUFFER_SIZE);
    this.filteredSalinity = new Float32Array(BUFFER_SIZE);
    this.filteredOxygen = new Float32Array(BUFFER_SIZE);
    this.filteredTemp = new Float32Array(BUFFER_SIZE);
    this.timestamps = new Float64Array(BUFFER_SIZE);

    this.writeIdx = 0;
    this.count = 0;

    this.latestRaw = { salinity: 0, oxygen: 0, temperature: 0, timestamp: 0 };
    this.latestFiltered = { salinity: 0, oxygen: 0, temperature: 0, timestamp: 0 };

    this.oxygenAlarm = false;
    this.oxygenAlarmMessage = '';
    this.oxygenSlope = 0;

    this.listeners = new Set();
    this.alarmListeners = new Set();
  }

  write(raw, filtered, alarm) {
    const idx = this.writeIdx;

    this.rawSalinity[idx] = raw.salinity;
    this.rawOxygen[idx] = raw.oxygen;
    this.rawTemp[idx] = raw.temperature;
    this.filteredSalinity[idx] = filtered.salinity;
    this.filteredOxygen[idx] = filtered.oxygen;
    this.filteredTemp[idx] = filtered.temperature;
    this.timestamps[idx] = raw.timestamp;

    this.writeIdx = (idx + 1) % BUFFER_SIZE;
    if (this.count < BUFFER_SIZE) {
      this.count++;
    }

    this.latestRaw = raw;
    this.latestFiltered = filtered;

    const prevAlarm = this.oxygenAlarm;
    if (alarm) {
      this.oxygenAlarm = alarm.oxygen_emergency || false;
      this.oxygenAlarmMessage = alarm.message || '';
      this.oxygenSlope = alarm.slope || 0;
    } else {
      this.oxygenAlarm = false;
      this.oxygenAlarmMessage = '';
      this.oxygenSlope = 0;
    }

    for (const listener of this.listeners) {
      listener(this.latestRaw, this.latestFiltered);
    }

    if (prevAlarm !== this.oxygenAlarm) {
      for (const listener of this.alarmListeners) {
        listener(this.oxygenAlarm, this.oxygenAlarmMessage);
      }
    }
  }

  getLatest() {
    return {
      raw: this.latestRaw,
      filtered: this.latestFiltered,
    };
  }

  isOxygenAlarm() {
    return this.oxygenAlarm;
  }

  getAlarmMessage() {
    return this.oxygenAlarmMessage;
  }

  getReadableCount() {
    return this.count;
  }

  onChange(callback) {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  onAlarmChange(callback) {
    this.alarmListeners.add(callback);
    return () => {
      this.alarmListeners.delete(callback);
    };
  }
}

export const globalBuffer = new DataBuffer();
export { BUFFER_SIZE };
