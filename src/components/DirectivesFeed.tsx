import React from 'react';
import {
  Terminal,
  ShieldCheck,
  Camera,
  Volume2,
  Cpu,
  MapPin,
  Sparkles,
  Network,
  Brain,
  MousePointer,
  Eye,
  AppWindow,
  AlertTriangle,
  Activity,
  Globe,
  Music,
  Mail,
  Sliders,
  Workflow,
  ExternalLink,
  Wrench,
  Lightbulb,
} from 'lucide-react';
import { Message } from '../types';

interface DirectivesFeedProps {
  messages: Message[];
  onPlaySpeech: (msgId: string, text: string) => void;
  playingAudioId: string | null;
}

export const DirectivesFeed: React.FC<DirectivesFeedProps> = ({
  messages,
  onPlaySpeech,
  playingAudioId,
}) => {
  const renderToolIcon = (name: string) => {
    switch (name) {
      case 'run_terminal_command':
        return <Terminal className="w-3.5 h-3.5 text-cyan-400" />;
      case 'take_screenshot':
        return <Camera className="w-3.5 h-3.5 text-amber-400" />;
      case 'analyze_screen_content':
        return <Eye className="w-3.5 h-3.5 text-cyan-300" />;
      case 'get_system_specs':
      case 'list_processes':
      case 'kill_process':
        return <Cpu className="w-3.5 h-3.5 text-blue-400" />;
      case 'scan_network_connections':
        return <Network className="w-3.5 h-3.5 text-emerald-400" />;
      case 'get_weather':
        return <Sparkles className="w-3.5 h-3.5 text-cyan-300" />;
      case 'get_geolocation':
        return <MapPin className="w-3.5 h-3.5 text-emerald-400" />;
      case 'save_memory_note':
        return <Brain className="w-3.5 h-3.5 text-purple-400" />;
      case 'click_screen_coordinates':
      case 'type_text':
        return <MousePointer className="w-3.5 h-3.5 text-amber-300" />;
      case 'open_application':
      case 'focus_window':
      case 'get_active_windows':
        return <AppWindow className="w-3.5 h-3.5 text-cyan-300" />;
      case 'browser_control':
        return <Globe className="w-3.5 h-3.5 text-cyan-400" />;
      case 'play_youtube_music':
      case 'media_control':
        return <Music className="w-3.5 h-3.5 text-emerald-400" />;
      case 'email_assistant':
        return <Mail className="w-3.5 h-3.5 text-amber-400" />;
      case 'os_control':
        return <Sliders className="w-3.5 h-3.5 text-cyan-300" />;
      case 'run_protocol':
        return <Workflow className="w-3.5 h-3.5 text-purple-400" />;
      case 'predictive_engine':
        return <Lightbulb className="w-3.5 h-3.5 text-amber-300" />;
      case 'skill_synthesizer':
        return <Wrench className="w-3.5 h-3.5 text-emerald-300" />;
      default:
        return <Activity className="w-3.5 h-3.5 text-cyan-400" />;
    }
  };

  const isSafeExternalUrl = (url?: string) => {
    if (!url) return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto pr-2 space-y-4 max-h-[420px]">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
        >
          {/* Sender Header */}
          <div className="flex items-center space-x-2 mb-1 px-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400 flex items-center space-x-1">
              {msg.isProactiveAlert && <AlertTriangle className="w-3 h-3 text-amber-400" />}
              <span>
                {msg.role === 'user'
                  ? `COMMANDER (${msg.commanderTitle || 'Sir'})`
                  : msg.isProactiveAlert
                  ? 'ATLAS PROACTIVE WATCHER'
                  : 'ATLAS CORE'}
              </span>
            </span>
            <span className="font-mono text-[9px] text-slate-400">{msg.timestamp}</span>
          </div>

          {/* Message Bubble */}
          <div
            className={`max-w-[88%] rounded-2xl p-4 transition-all duration-200 ${
              msg.role === 'user'
                ? 'bg-cyan-950/40 border border-cyan-500/40 text-cyan-100'
                : msg.isProactiveAlert
                ? 'bg-amber-950/35 border border-amber-500/50 text-amber-100 backdrop-blur-md shadow-lg'
                : 'bg-slate-900/60 border border-slate-700/60 text-slate-200 backdrop-blur-md shadow-lg'
            }`}
          >
            {msg.visionSnapshot && (
              <div className="mb-2.5 rounded-lg overflow-hidden border border-cyan-500/30 max-w-xs">
                <img
                  src={msg.visionSnapshot}
                  alt="Analyzed screen capture"
                  className="w-full h-auto object-cover"
                />
              </div>
            )}

            <p className="font-sans text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>

            {/* Autonomous Multi-Step Tool Executions */}
            {msg.toolCalls && msg.toolCalls.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-700/60 space-y-2.5">
                {msg.chainedSteps && msg.chainedSteps > 1 && (
                  <div className="font-mono text-[10px] text-cyan-400 uppercase tracking-wider">
                    Autonomous Chain · {msg.chainedSteps} Execution Steps ({msg.toolCalls.length} Tools)
                  </div>
                )}

                {msg.toolCalls.map((tc, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-950/70 border border-cyan-500/30 rounded-xl p-3 font-mono text-xs"
                  >
                    <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-800">
                      <div className="flex items-center space-x-2">
                        {renderToolIcon(tc.name)}
                        <span className="text-cyan-300 font-semibold tracking-wider uppercase text-[11px]">
                          {tc.step ? `[S${tc.step}] ` : ''}
                          {tc.name}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold flex items-center space-x-1 ${
                          tc.result?.status === 'blocked' || tc.result?.status === 'error'
                            ? 'text-red-400'
                            : tc.result?.status === 'confirmation_required'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>
                          {tc.result?.status === 'blocked'
                            ? 'BLOCKED'
                            : tc.result?.status === 'confirmation_required'
                            ? 'AUTH GATE'
                            : tc.result?.recovered
                            ? 'SELF-HEALED'
                            : 'VERIFIED'}
                        </span>
                      </span>
                    </div>

                    {tc.name === 'run_terminal_command' && (
                      <div className="bg-black/80 rounded p-2 text-slate-300 font-mono text-[11px] overflow-x-auto">
                        <div className="text-cyan-400 mb-1">$ {tc.args?.command}</div>
                        <pre className="text-slate-300 whitespace-pre-wrap">
                          {tc.result?.stdout || tc.result?.error || 'Execution confirmed.'}
                        </pre>
                      </div>
                    )}

                    {tc.name === 'browser_control' && (
                      <div className="space-y-1.5 text-[11px] text-slate-300">
                        <div>{tc.result?.message || `Action: ${tc.args?.action}`}</div>
                        {isSafeExternalUrl(tc.result?.url) && (
                          <a
                            href={tc.result.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center space-x-1 text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                          >
                            <span>Open Target URL</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {tc.result?.extracted_text && (
                          <p className="text-[10px] text-slate-400 bg-black/50 p-2 rounded max-h-24 overflow-y-auto">
                            {tc.result.extracted_text.slice(0, 400)}...
                          </p>
                        )}
                      </div>
                    )}

                    {tc.name === 'play_youtube_music' && (
                      <div className="space-y-1.5 text-[11px] text-slate-300">
                        <div>{tc.result?.message}</div>
                        {isSafeExternalUrl(tc.result?.playUrl) && (
                          <a
                            href={tc.result.playUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-emerald-500/20 border border-emerald-500/40 rounded text-emerald-300 hover:bg-emerald-500/30"
                          >
                            <Music className="w-3 h-3" />
                            <span>Open &amp; Play on YouTube</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}

                    {tc.name === 'email_assistant' && (
                      <div className="space-y-1 text-[11px] text-slate-300">
                        <p>{tc.result?.message}</p>
                        {tc.result?.to && (
                          <div className="bg-black/60 p-2 rounded border border-amber-500/30 text-[10px] space-y-0.5">
                            <div>To: {tc.result.to}</div>
                            <div>Subject: {tc.result.subject}</div>
                          </div>
                        )}
                      </div>
                    )}

                    {tc.name === 'run_protocol' && (
                      <div className="space-y-1.5 text-[11px] text-slate-300">
                        <div className="text-purple-300 font-semibold">{tc.result?.message}</div>
                        {Array.isArray(tc.result?.executed_steps) && (
                          <div className="space-y-1">
                            {tc.result.executed_steps.map((st: any, sIdx: number) => (
                              <div
                                key={sIdx}
                                className="flex items-center justify-between bg-black/50 px-2 py-1 rounded text-[10px]"
                              >
                                <span className="text-slate-300">{st.tool}</span>
                                <span className="text-emerald-400 uppercase">{st.status}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {isSafeExternalUrl(tc.result?.playUrl) && (
                          <a
                            href={tc.result.playUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center space-x-1 text-emerald-300 underline"
                          >
                            <span>Open Focus Audio</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}

                    {tc.name === 'predictive_engine' && (
                      <div className="space-y-1 text-[11px] text-slate-300">
                        <div className="text-amber-300 font-semibold">
                          {tc.result?.intent?.headline || tc.result?.signals?.timeContext || 'Predictive Briefing'}
                        </div>
                        <p>{tc.result?.briefing}</p>
                      </div>
                    )}

                    {tc.name === 'skill_synthesizer' && (
                      <div className="space-y-1 text-[11px] text-slate-300">
                        <div>{tc.result?.message || tc.result?.error}</div>
                        {tc.result?.skill?.filePath && (
                          <div className="text-[10px] text-emerald-300">
                            Module: {tc.result.skill.filePath} · AST Check:{' '}
                            {tc.result.ast_verified ? 'PASSED' : 'PENDING'}
                          </div>
                        )}
                        {Array.isArray(tc.result?.skills) && tc.result.skills.length > 0 && (
                          <div className="space-y-0.5 text-[10px] text-slate-400">
                            {tc.result.skills.map((s: any) => (
                              <div key={s.name}>
                                • {s.name} ({s.filePath || `custom_skills/${s.name}.py`})
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {tc.name === 'take_screenshot' && (
                      <div className="space-y-1 text-[11px] text-slate-300">
                        <div className="flex items-center justify-between text-slate-400">
                          <span>Target: {tc.result?.file_path}</span>
                          <span className="text-cyan-400 font-semibold">{tc.result?.resolution}</span>
                        </div>
                        <p className="text-slate-300">{tc.result?.message}</p>
                      </div>
                    )}

                    {tc.name === 'analyze_screen_content' && (
                      <div className="text-[11px] text-slate-300 whitespace-pre-wrap">
                        {tc.result?.vision_analysis || tc.result?.message}
                      </div>
                    )}

                    {tc.name === 'get_system_specs' && (
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="text-slate-400">
                          CPU: <span className="text-cyan-300 font-bold">{tc.result?.cpu?.usage_percent}%</span>
                        </div>
                        <div className="text-slate-400">
                          RAM: <span className="text-blue-300 font-bold">{tc.result?.memory?.usage_percent}%</span>
                        </div>
                        <div className="text-slate-400">
                          Free Disk:{' '}
                          <span className="text-emerald-300 font-bold">{tc.result?.disk?.free_gb} GB</span>
                        </div>
                        <div className="text-slate-400">
                          Net Conns:{' '}
                          <span className="text-cyan-300 font-bold">
                            {tc.result?.network?.active_connections ?? 0}
                          </span>
                        </div>
                      </div>
                    )}

                    {tc.name === 'list_processes' && Array.isArray(tc.result?.processes) && (
                      <div className="space-y-1 text-[11px]">
                        {tc.result.processes.slice(0, 5).map((p: any) => (
                          <div key={p.pid} className="flex justify-between text-slate-300">
                            <span>
                              #{p.pid} {p.name}
                            </span>
                            <span className="text-cyan-300">
                              CPU {p.cpu}% · MEM {p.mem}%
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {tc.name === 'scan_network_connections' && (
                      <div className="space-y-1 text-[11px] text-slate-300">
                        <div>
                          Active Sockets:{' '}
                          <span className="text-emerald-300 font-bold">
                            {tc.result?.total_connections ?? 0}
                          </span>
                        </div>
                        {Array.isArray(tc.result?.sample_connections) &&
                          tc.result.sample_connections.slice(0, 3).map((c: any, i: number) => (
                            <div key={i} className="text-slate-400 truncate">
                              {c.protocol} {c.local} → {c.peer} ({c.state})
                            </div>
                          ))}
                      </div>
                    )}

                    {tc.name === 'get_weather' && (
                      <div className="flex items-center justify-between text-[11px]">
                        <div>
                          Location: <span className="text-cyan-300 font-bold">{tc.result?.city}</span>
                        </div>
                        <div>
                          Temp: <span className="text-cyan-300 font-bold">{tc.result?.temp}°C</span> (
                          {tc.result?.condition})
                        </div>
                        <div>
                          Humidity: <span className="text-cyan-300 font-bold">{tc.result?.humidity}%</span>
                        </div>
                      </div>
                    )}

                    {![
                      'run_terminal_command',
                      'browser_control',
                      'play_youtube_music',
                      'email_assistant',
                      'run_protocol',
                      'predictive_engine',
                      'skill_synthesizer',
                      'take_screenshot',
                      'analyze_screen_content',
                      'get_system_specs',
                      'list_processes',
                      'scan_network_connections',
                      'get_weather',
                    ].includes(tc.name) && (
                      <div className="text-[11px] text-slate-300">
                        {tc.result?.message || tc.result?.error || JSON.stringify(tc.result)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Assistant Controls Bar */}
            {msg.role === 'assistant' && (
              <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <div className="flex items-center space-x-2">
                  <span className="text-cyan-500">
                    {msg.modelUsed ? `Model: ${msg.modelUsed}` : 'Gemini 4 Hydrogen'}
                  </span>
                </div>
                <button
                  onClick={() => onPlaySpeech(msg.id, msg.content)}
                  className="flex items-center space-x-1 text-slate-400 hover:text-cyan-300 transition-colors p-1 rounded hover:bg-slate-800 cursor-pointer"
                  title="Play neural voice synthesis"
                >
                  <Volume2
                    className={`w-3.5 h-3.5 ${
                      playingAudioId === msg.id ? 'text-cyan-400 animate-pulse' : ''
                    }`}
                  />
                  <span>{playingAudioId === msg.id ? 'Speaking...' : 'Play Audio'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
