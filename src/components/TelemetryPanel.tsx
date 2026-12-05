import React, { useState } from 'react';
import {
  Cpu,
  HardDrive,
  Battery,
  RefreshCw,
  Zap,
  Server,
  Network,
  Sliders,
  BellRing,
  Activity,
} from 'lucide-react';
import { MemoryPreferences, SystemSpecs } from '../types';

interface TelemetryPanelProps {
  specs: SystemSpecs | null;
  isLoading: boolean;
  onRefresh: () => void;
  thresholds: MemoryPreferences['watchThresholds'];
  onUpdateThresholds: (next: MemoryPreferences['watchThresholds']) => void;
  onTestAlert: () => void;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({
  specs,
  isLoading,
  onRefresh,
  thresholds,
  onUpdateThresholds,
  onTestAlert,
}) => {
  const [viewMode, setViewMode] = useState<'overview' | 'processes' | 'thresholds'>('overview');

  const cpuPct = specs?.cpu?.usage_percent ?? 0;
  const ramPct = specs?.memory?.usage_percent ?? 0;
  const diskPct = specs?.disk?.usage_percent ?? 0;
  const batteryPct = specs?.battery?.percent ?? 100;

  return (
    <div className="bg-slate-900/40 border border-cyan-500/20 rounded-2xl p-5 backdrop-blur-md flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-500/10 pb-3 mb-3">
        <div className="flex items-center space-x-2">
          <Server className="w-4 h-4 text-cyan-400" />
          <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300">
            Live Telemetry
          </h3>
        </div>
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setViewMode(viewMode === 'processes' ? 'overview' : 'processes')}
            className={`px-2 py-1 rounded font-mono text-[10px] transition-colors cursor-pointer ${
              viewMode === 'processes'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-cyan-300 hover:bg-cyan-950/40'
            }`}
            title="Inspect active processes"
          >
            PROCS
          </button>
          <button
            onClick={() => setViewMode(viewMode === 'thresholds' ? 'overview' : 'thresholds')}
            className={`p-1 rounded transition-colors cursor-pointer ${
              viewMode === 'thresholds'
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:text-cyan-300 hover:bg-cyan-950/40'
            }`}
            title="Configure proactive alert thresholds"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="text-slate-400 hover:text-cyan-300 transition-colors p-1 rounded hover:bg-cyan-950/40 cursor-pointer disabled:opacity-50"
            title="Refresh live hardware telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-cyan-400' : ''}`} />
          </button>
        </div>
      </div>

      {viewMode === 'overview' && (
        <>
          <div className="grid grid-cols-2 gap-2.5 mb-3">
            {/* CPU Utilization */}
            <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1.5">
                <span className="flex items-center space-x-1">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                  <span>CPU</span>
                </span>
                <span
                  className={`font-semibold ${
                    cpuPct >= thresholds.cpu ? 'text-red-400' : 'text-cyan-300'
                  }`}
                >
                  {cpuPct}%
                </span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    cpuPct >= thresholds.cpu
                      ? 'bg-red-500'
                      : cpuPct > 50
                      ? 'bg-amber-400'
                      : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(4, cpuPct))}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-400 mt-1 truncate">
                {specs?.cpu?.cores_logical || '--'} Threads · {specs?.cpu?.frequency_mhz || '--'} MHz
              </span>
            </div>

            {/* RAM Usage */}
            <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1.5">
                <span className="flex items-center space-x-1">
                  <Zap className="w-3.5 h-3.5 text-blue-400" />
                  <span>RAM</span>
                </span>
                <span
                  className={`font-semibold ${
                    ramPct >= thresholds.memory ? 'text-red-400' : 'text-blue-300'
                  }`}
                >
                  {ramPct}%
                </span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    ramPct >= thresholds.memory ? 'bg-red-500' : 'bg-blue-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(4, ramPct))}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-400 mt-1 truncate">
                {specs?.memory ? `${specs.memory.used_gb} / ${specs.memory.total_gb} GB` : 'Reading...'}
              </span>
            </div>

            {/* Disk Space */}
            <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1.5">
                <span className="flex items-center space-x-1">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                  <span>DISK ({specs?.disk?.mount || '/'})</span>
                </span>
                <span className="font-semibold text-emerald-300">{diskPct}%</span>
              </div>
              <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(4, diskPct))}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-400 mt-1 truncate">
                {specs?.disk ? `${specs.disk.free_gb} GB Free` : 'Reading...'}
              </span>
            </div>

            {/* Network & Power */}
            <div className="bg-slate-950/60 p-2.5 rounded-xl border border-slate-800 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-1.5">
                <span className="flex items-center space-x-1">
                  <Network className="w-3.5 h-3.5 text-cyan-400" />
                  <span>NET IO</span>
                </span>
                <span className="font-semibold text-cyan-300">
                  {specs?.network?.active_connections ?? 0} CONNS
                </span>
              </div>
              <div className="text-[10px] font-mono text-slate-300 flex items-center justify-between">
                <span>RX: {specs?.network?.rx_kbps ?? 0} KB/s</span>
                <span>TX: {specs?.network?.tx_kbps ?? 0} KB/s</span>
              </div>
              <span className="text-[10px] font-mono text-slate-400 mt-1 flex items-center justify-between">
                <span className="flex items-center space-x-1">
                  <Battery className="w-3 h-3 text-amber-400" />
                  <span>{specs?.battery?.present ? `${batteryPct}%` : 'AC Grid'}</span>
                </span>
                <span>{specs?.battery?.power_plugged !== false ? 'Plugged' : 'DC'}</span>
              </span>
            </div>
          </div>

          {/* GPU + Host System Metadata Footer */}
          <div className="bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/80 space-y-1 text-[11px] font-mono text-slate-400">
            <div className="flex items-center justify-between">
              <span className="truncate max-w-[205px] text-slate-300">
                {specs?.os || 'Probing OS telemetry...'}
              </span>
              <span className="text-emerald-400 text-[10px] uppercase font-semibold flex items-center space-x-1">
                <Activity className="w-3 h-3" />
                <span>LIVE</span>
              </span>
            </div>
            {specs?.gpu && (
              <div className="text-[10px] text-slate-400 truncate">
                GPU: <span className="text-cyan-300">{specs.gpu.model}</span>
                {specs.gpu.vram_mb > 0 ? ` (${specs.gpu.vram_mb} MB)` : ''}
              </div>
            )}
          </div>
        </>
      )}

      {viewMode === 'processes' && (
        <div className="flex-1 flex flex-col justify-between space-y-2">
          <div className="max-h-48 overflow-y-auto space-y-1 pr-1 font-mono text-[11px]">
            {(specs?.top_processes || []).length > 0 ? (
              specs!.top_processes!.map((p) => (
                <div
                  key={p.pid}
                  className="flex items-center justify-between bg-slate-950/60 px-2.5 py-1.5 rounded border border-slate-800"
                >
                  <div className="truncate max-w-[140px]">
                    <span className="text-slate-500 mr-1.5">#{p.pid}</span>
                    <span className="text-slate-200">{p.name}</span>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <span className="text-cyan-300">{p.cpu}% CPU</span>
                    <span className="text-blue-300">{p.mem}% MEM</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-slate-400 text-center py-6">Loading live processes...</p>
            )}
          </div>
          <button
            onClick={() => setViewMode('overview')}
            className="w-full py-1.5 bg-slate-950/70 hover:bg-slate-800 border border-slate-800 rounded-lg font-mono text-[11px] text-cyan-300 cursor-pointer"
          >
            Back to Telemetry Overview
          </button>
        </div>
      )}

      {viewMode === 'thresholds' && (
        <div className="flex-1 flex flex-col justify-between space-y-3 font-mono text-xs">
          <div className="space-y-2.5 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">CPU Alert Threshold</span>
              <span className="text-cyan-300 font-semibold">{thresholds.cpu}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={98}
              value={thresholds.cpu}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, cpu: Number(e.target.value) })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />

            <div className="flex items-center justify-between">
              <span className="text-slate-300">RAM Alert Threshold</span>
              <span className="text-blue-300 font-semibold">{thresholds.memory}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={98}
              value={thresholds.memory}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, memory: Number(e.target.value) })
              }
              className="w-full accent-blue-400 cursor-pointer"
            />

            <div className="flex items-center justify-between">
              <span className="text-slate-300">Battery Low Alert</span>
              <span className="text-amber-300 font-semibold">{thresholds.battery}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={50}
              value={thresholds.battery}
              onChange={(e) =>
                onUpdateThresholds({ ...thresholds, battery: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onTestAlert}
              className="flex-1 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 rounded-lg text-[11px] text-amber-200 flex items-center justify-center space-x-1 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Test Alert</span>
            </button>
            <button
              onClick={() => setViewMode('overview')}
              className="flex-1 py-1.5 bg-slate-950/70 hover:bg-slate-800 border border-slate-800 rounded-lg text-[11px] text-cyan-300 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
