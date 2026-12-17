import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { promisify } from 'node:util';
import { getDataDir } from '@/lib/crypto';

const execFileAsync = promisify(execFile);

const NVIDIA_QUERY = [
  'utilization.gpu',
  'memory.used',
  'memory.total',
  'temperature.gpu',
  'name',
].join(',');
const NVIDIA_TIMEOUT_MS = 2_500;
const CACHE_MS = 1_500;
const MAX_HISTORY = 30;

function getStore() {
  if (!globalThis.__lockeportalTelemetry) {
    globalThis.__lockeportalTelemetry = {
      previousCpu: readCpuTimes(),
      statsCache: { at: 0, value: null, pending: null },
      gpuCache: { at: 0, value: null, pending: null },
      history: {
        cpu: [],
        ram: [],
        disk: [],
        gpu: [],
      },
    };
  }
  return globalThis.__lockeportalTelemetry;
}

function readCpuTimes() {
  let idle = 0;
  let total = 0;
  const cores = os.cpus().map((cpu) => {
    const t = cpu.times;
    const coreTotal = t.user + t.nice + t.sys + t.idle + t.irq;
    idle += t.idle;
    total += coreTotal;
    return { idle: t.idle, total: coreTotal };
  });
  return { idle, total, cores };
}

function calcCpuPercent(previous, current) {
  const total = current.total - previous.total;
  const idle = current.idle - previous.idle;
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, (1 - idle / total) * 100));
}

function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function readMemory() {
  let total = 0;
  let available = 0;
  try {
    const text = fs.readFileSync('/proc/meminfo', 'utf8');
    const kb = (key) =>
      Number(text.match(new RegExp(`^${key}:\\s+(\\d+)`, 'm'))?.[1] || 0);
    total = kb('MemTotal') * 1024;
    available = kb('MemAvailable') * 1024;
    if (!available) {
      available = (kb('MemFree') + kb('Buffers') + kb('Cached')) * 1024;
    }
  } catch {
    total = os.totalmem();
    available = os.freemem();
  }
  if (!total) {
    return {
      total: 0,
      used: 0,
      available: 0,
      percent: 0,
      totalGb: 0,
      usedGb: 0,
    };
  }
  const used = Math.max(0, total - available);
  return {
    total,
    used,
    available,
    percent: round((used / total) * 100),
    totalGb: round(total / 1024 ** 3, 1),
    usedGb: round(used / 1024 ** 3, 1),
  };
}

function readDisk() {
  try {
    const target = fs.existsSync(getDataDir()) ? getDataDir() : process.cwd();
    const stats = fs.statfsSync(target);
    const blockSize = Number(stats.bsize) || 4096;
    const total = Number(stats.blocks) * blockSize;
    const free = Number(stats.bavail) * blockSize;
    const used = Math.max(0, total - free);
    const percent = total > 0 ? round((used / total) * 100) : 0;
    return {
      available: total > 0,
      total,
      used,
      free,
      percent,
      totalGb: round(total / 1024 ** 3, 1),
      usedGb: round(used / 1024 ** 3, 1),
    };
  } catch {
    return {
      available: false,
      total: 0,
      used: 0,
      free: 0,
      percent: 0,
      totalGb: 0,
      usedGb: 0,
    };
  }
}

function numberOrNull(value) {
  const text = String(value ?? '').trim();
  if (!text || !/\d/.test(text)) return null;
  const n = Number(text.replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

async function queryGpu() {
  try {
    const { stdout } = await execFileAsync(
      'nvidia-smi',
      [`--query-gpu=${NVIDIA_QUERY}`, '--format=csv,noheader,nounits'],
      { timeout: NVIDIA_TIMEOUT_MS, windowsHide: true, maxBuffer: 1024 * 1024 }
    );
    const rows = String(stdout)
      .split(/\r?\n/)
      .map((line) => line.split(',').map((part) => part.trim()))
      .filter((parts) => parts.length >= 5);
    if (!rows.length) return { available: false };

    const gpus = rows.map(([utilization, used, total, temperature, name]) => ({
      name: name || 'NVIDIA GPU',
      utilization: numberOrNull(utilization),
      memoryUsed: numberOrNull(used),
      memoryTotal: numberOrNull(total),
      temperature: numberOrNull(temperature),
    }));
    const utils = gpus
      .map((g) => g.utilization)
      .filter((n) => Number.isFinite(n));
    const used = gpus
      .map((g) => g.memoryUsed)
      .filter((n) => Number.isFinite(n));
    const totals = gpus
      .map((g) => g.memoryTotal)
      .filter((n) => Number.isFinite(n));
    const temps = gpus
      .map((g) => g.temperature)
      .filter((n) => Number.isFinite(n));

    return {
      available: true,
      count: gpus.length,
      name: [...new Set(gpus.map((g) => g.name))].join(', '),
      utilization: utils.length
        ? round(utils.reduce((a, b) => a + b, 0) / utils.length)
        : null,
      memoryUsed: used.length ? used.reduce((a, b) => a + b, 0) : null,
      memoryTotal: totals.length ? totals.reduce((a, b) => a + b, 0) : null,
      temperature: temps.length ? Math.max(...temps) : null,
      gpus,
    };
  } catch {
    return { available: false };
  }
}

function cachedGpu() {
  const store = getStore();
  const now = Date.now();
  if (store.gpuCache.value && now - store.gpuCache.at < CACHE_MS) {
    return Promise.resolve(store.gpuCache.value);
  }
  if (store.gpuCache.pending) return store.gpuCache.pending;

  store.gpuCache.pending = queryGpu()
    .then((value) => {
      store.gpuCache = { at: Date.now(), value, pending: null };
      return value;
    })
    .catch(() => {
      store.gpuCache = {
        at: Date.now(),
        value: { available: false },
        pending: null,
      };
      return store.gpuCache.value;
    });

  return store.gpuCache.pending;
}

function pushSample(arr, value) {
  arr.push(value);
  if (arr.length > MAX_HISTORY) {
    arr.splice(0, arr.length - MAX_HISTORY);
  }
}

function buildTelemetrySnapshot(gpuValue) {
  const store = getStore();
  const current = readCpuTimes();
  const cpuPct = round(calcCpuPercent(store.previousCpu, current));
  const perCore = current.cores.map((core, index) => {
    const prev = store.previousCpu.cores[index];
    return prev ? round(calcCpuPercent(prev, core)) : 0;
  });
  store.previousCpu = current;

  const ram = readMemory();
  const disk = readDisk();
  const gpu = gpuValue || store.gpuCache.value || { available: false };
  const load = os.loadavg().map((v) => round(v, 2));

  pushSample(store.history.cpu, cpuPct);
  pushSample(store.history.ram, ram.percent);
  pushSample(store.history.disk, disk.percent);
  if (gpu.available && Number.isFinite(gpu.utilization)) {
    pushSample(store.history.gpu, gpu.utilization);
  }

  return {
    cpu: {
      percent: cpuPct,
      cores: current.cores.length,
      load,
      perCore,
    },
    ram,
    disk,
    gpu,
    uptime: Math.round(os.uptime()),
    timestamp: Date.now(),
    history: {
      cpu: [...store.history.cpu],
      ram: [...store.history.ram],
      disk: [...store.history.disk],
      gpu: [...store.history.gpu],
    },
  };
}

/**
 * Synchronously return cached telemetry, or an instant CPU/RAM/Disk snapshot
 * without waiting for GPU subprocess probing.
 */
export function getCachedSystemTelemetry() {
  const store = getStore();
  if (store.statsCache.value) {
    return store.statsCache.value;
  }
  const snapshot = buildTelemetrySnapshot(store.gpuCache.value || { available: false });
  store.statsCache = { at: Date.now(), value: snapshot, pending: store.statsCache.pending };
  return snapshot;
}

async function collectTelemetry() {
  const gpu = await cachedGpu();
  return buildTelemetrySnapshot(gpu);
}

/**
 * Return cached host CPU, RAM, Disk, and optional NVIDIA GPU telemetry + rolling history.
 */
export function getSystemTelemetry() {
  const store = getStore();
  const now = Date.now();
  if (store.statsCache.value && now - store.statsCache.at < CACHE_MS) {
    return Promise.resolve(store.statsCache.value);
  }
  if (store.statsCache.pending) return store.statsCache.pending;

  store.statsCache.pending = collectTelemetry()
    .then((value) => {
      store.statsCache = { at: Date.now(), value, pending: null };
      return value;
    })
    .catch(() => {
      const fallback = getCachedSystemTelemetry();
      store.statsCache = { at: Date.now(), value: fallback, pending: null };
      return fallback;
    });

  return store.statsCache.pending;
}
