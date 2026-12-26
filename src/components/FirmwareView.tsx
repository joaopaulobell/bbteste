import { useMemo, useState } from 'react';
import { Check, Copy, Cpu, Download } from 'lucide-react';
import type { SafetyConfig } from '../types/assistant.ts';
import { WAVESHARE_HARDWARE_SPECS } from '../data/presets.ts';
import {
  type FirmwareFileKey,
  generateFirmwareFiles,
  WAVESHARE_216_PINOUT,
} from '../utils/espFirmware.ts';

interface FirmwareViewProps {
  config: SafetyConfig;
}

export function FirmwareView({ config }: FirmwareViewProps) {
  const files = useMemo(() => generateFirmwareFiles(config), [config]);
  const [selectedKey, setSelectedKey] = useState<FirmwareFileKey>('bip_s3.ino');
  const [copied, setCopied] = useState(false);

  const activeFile = files.find((f) => f.key === selectedKey) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const handleDownload = (file = activeFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.key;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Pinagem e Firmware ESP32-S3
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Código base gerado automaticamente com o nome <strong className="font-semibold text-slate-900">{config.assistantName}</strong>, faixa etária <strong className="font-semibold text-slate-900">{config.ageBand} anos</strong> e suas {config.customBlockedWords.length} palavras bloqueadas para a placa Waveshare ESP32-S3-Touch-AMOLED-2.16.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleDownload(activeFile)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-600 px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-teal-700"
        >
          <Download className="h-4 w-4" />
          Baixar {activeFile.key}
        </button>
      </div>

      {/* Hardware specs strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {WAVESHARE_HARDWARE_SPECS.map((spec) => (
          <div key={spec.label} className="border-t border-slate-200 pt-3">
            <div className="text-xs text-slate-500">{spec.label}</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 leading-snug">
              {spec.value}
            </div>
          </div>
        ))}
      </div>

      {/* Code viewer */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Arquivos de firmware">
            {files.map((file) => {
              const active = file.key === selectedKey;
              return (
                <button
                  key={file.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedKey(file.key);
                    setCopied(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {file.key}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-teal-600" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar código
              </>
            )}
          </button>
        </div>

        <div className="bg-slate-50 px-5 py-2.5 text-xs text-slate-600 border-b border-slate-200">
          <span className="font-semibold text-slate-900">{activeFile.title}</span>
          <span aria-hidden="true"> · </span>
          <span>{activeFile.summary}</span>
        </div>

        <pre className="max-h-[460px] overflow-auto bg-[#0B1120] p-5 font-mono text-[13px] leading-relaxed text-slate-100">
          <code>{activeFile.content}</code>
        </pre>
      </section>

      {/* Authentic Waveshare ESP32-S3-Touch-AMOLED-2.16 Pinout Table */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200 px-6 py-4">
          <Cpu className="h-4 w-4 text-teal-600" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Mapeamento de pinos · AMOLED 2.16"
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-6 py-3">Subsistema</th>
                <th className="px-4 py-3">Controlador</th>
                <th className="px-4 py-3">Barramento</th>
                <th className="px-4 py-3">GPIOs</th>
                <th className="px-6 py-3">Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {WAVESHARE_216_PINOUT.map((row) => (
                <tr key={row.subsystem} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-medium text-slate-900">{row.subsystem}</td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-700">{row.chip}</td>
                  <td className="px-4 py-3.5 text-slate-600">{row.bus}</td>
                  <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-900">
                    {row.pins}
                  </td>
                  <td className="px-6 py-3.5 text-xs text-slate-500">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
