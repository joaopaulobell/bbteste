import { useState } from 'react';
import { Check, Copy, HardDrive, Play, Plus, Trash2 } from 'lucide-react';
import type { SdVideo } from '../types/assistant.ts';
import {
  buildFfmpegCommand,
  calculateSdUsageMB,
  formatDuration,
  formatSizeMB,
  sanitizeMjpegFilename,
} from '../utils/sdLibrary.ts';

interface SdCardViewProps {
  videos: SdVideo[];
  sdMounted: boolean;
  onToggleMount: () => void;
  onPlayVideo: (video: SdVideo) => void;
  onAddVideo: (video: SdVideo) => void;
  onDeleteVideo: (videoId: string) => void;
}

const CATEGORIES: SdVideo['category'][] = [
  'Espaço',
  'Natureza',
  'Dinossauros',
  'Robótica',
  'Histórias',
];

const ACCENTS: Record<SdVideo['category'], string> = {
  Espaço: '#38BDF8',
  Natureza: '#2DD4BF',
  Dinossauros: '#4ADE80',
  Robótica: '#FBBF24',
  Histórias: '#A78BFA',
};

export function SdCardView({
  videos,
  sdMounted,
  onToggleMount,
  onPlayVideo,
  onAddVideo,
  onDeleteVideo,
}: SdCardViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SdVideo['category']>('Histórias');
  const [durationSec, setDurationSec] = useState(60);
  const [subtitleLine, setSubtitleLine] = useState('');
  const [formError, setFormError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const usedMB = calculateSdUsageMB(videos);
  const totalCardMB = 32768; // 32 GB MicroSD reference

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Informe um título para o vídeo antes de salvar no cartão SD.');
      return;
    }
    setFormError('');
    const filename = sanitizeMjpegFilename(cleanTitle);
    const estSizeMB = Number(((durationSec * 15 * 9.5) / 1024).toFixed(1));
    const newVideo: SdVideo = {
      id: `vid-custom-${Date.now()}`,
      title: cleanTitle,
      filename,
      path: `/sdcard/videos/${filename}`,
      category,
      durationSec: Math.max(10, Math.min(600, Number(durationSec) || 60)),
      sizeMB: Math.max(1.2, estSizeMB),
      fps: 15,
      resolution: '480×480',
      description: 'Vídeo infantil adicionado ao protótipo para reprodução via SDMMC 1-bit.',
      subtitles: subtitleLine.trim()
        ? [subtitleLine.trim(), `Fim do vídeo: ${cleanTitle}`]
        : [`Reproduzindo ${cleanTitle} direto do cartão SD.`, 'Toque em Rosto para voltar a conversar.'],
      accentColor: ACCENTS[category],
    };
    onAddVideo(newVideo);
    setTitle('');
    setSubtitleLine('');
    setDurationSec(60);
  };

  const handleCopyCommand = async (id: string, filename: string) => {
    const cmd = buildFfmpegCommand(filename, 15);
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in some contexts; ignore silently
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Biblioteca do Cartão SD
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Simulação da pasta <span className="font-mono text-slate-800">/sdcard/videos/</span> lida via SDMMC 1-bit (CMD 1 · CLK 2 · D0 3). Clique em qualquer vídeo para reproduzir direto na tela AMOLED 480×480.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right text-xs text-slate-500">
            <div className="font-mono font-medium tabular-nums text-slate-900">
              {formatSizeMB(usedMB)} / 32 GB
            </div>
            <div>{videos.length} arquivo(s) MJPEG</div>
          </div>
          <button
            type="button"
            onClick={onToggleMount}
            className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
              sdMounted
                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'bg-teal-600 text-white hover:bg-teal-700'
            }`}
          >
            <HardDrive className="h-4 w-4" />
            {sdMounted ? 'Ejetar cartão SD' : 'Montar cartão SD'}
          </button>
        </div>
      </div>

      {!sdMounted ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <HardDrive className="mb-3 h-10 w-10 text-slate-400" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Cartão MicroSD desconectado
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-600">
            No firmware da Waveshare ESP32-S3, o assistente continua respondendo perguntas normalmente mesmo sem o cartão TF inserido. Monte o cartão para acessar os vídeos.
          </p>
          <button
            type="button"
            onClick={onToggleMount}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-teal-600 px-5 text-sm font-medium text-white transition-colors hover:bg-teal-700"
          >
            Montar cartão SD
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Video grid (2 cols on lg) */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-2">
            {videos.map((video) => (
              <article
                key={video.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => onPlayVideo(video)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-500"
                  aria-label={`Reproduzir ${video.title} na tela AMOLED`}
                >
                  {video.thumbnailUrl ? (
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover transition-transform duration-300 ${
                        video.id === 'vid-jardim'
                          ? 'scale-[1.12] group-hover:scale-[1.17]'
                          : 'group-hover:scale-105'
                      }`}
                    />
                  ) : (
                    <div
                      className="flex h-full w-full flex-col items-center justify-center p-4 text-center"
                      style={{
                        background: `radial-gradient(circle at 30% 25%, ${video.accentColor}55, #0F172A 78%)`,
                      }}
                    >
                      <HardDrive className="mb-2 h-8 w-8 text-white/80" />
                      <span className="font-mono text-xs text-white/85">{video.filename}</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80 transition-opacity group-hover:opacity-100" />
                  <span className="absolute bottom-3 left-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-slate-900 shadow-sm">
                    <Play className="h-3 w-3 fill-current" />
                    Reproduzir na tela
                  </span>
                </button>

                <div className="flex flex-1 flex-col p-4">
                  <div className="text-xs text-slate-500">
                    <span>{video.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{formatDuration(video.durationSec)}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{formatSizeMB(video.sizeMB)}</span>
                  </div>
                  <h2 className="mt-1 font-display text-base font-semibold text-slate-900">
                    {video.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 line-clamp-2">{video.description}</p>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3 mt-4">
                    <span className="truncate font-mono text-[11px] text-slate-500">
                      {video.filename}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyCommand(video.id, video.filename)}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Copiar comando ffmpeg para ${video.filename}`}
                      >
                        {copiedId === video.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-teal-600" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            ffmpeg
                          </>
                        )}
                      </button>
                      {videos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteVideo(video.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remover vídeo ${video.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Add video form & capacity bar */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-sm font-medium text-slate-900">
                <span>Espaço no cartão MicroSD</span>
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  {((usedMB / totalCardMB) * 100).toFixed(2).replace('.', ',')}%
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-teal-600"
                  style={{ width: `${Math.max(2, (usedMB / totalCardMB) * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Recomendado para ESP32-S3: arquivos MJPEG 480×480 a 15 fps (~8–15 MB por minuto) decodificados em buffer na PSRAM de 8 MB.
              </p>
            </div>

            <form
              onSubmit={handleAdd}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Cadastrar vídeo de teste
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Gera automaticamente o nome do arquivo e o comando ffmpeg 480×480.
                </p>
              </div>

              <div>
                <label
                  htmlFor="sd-video-title"
                  className="block text-xs font-medium text-slate-700"
                >
                  Título do vídeo
                </label>
                <input
                  id="sd-video-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Aventura das Abelhas"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="sd-video-cat"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Categoria
                  </label>
                  <select
                    id="sd-video-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SdVideo['category'])}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="sd-video-duration"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Duração (seg)
                  </label>
                  <input
                    id="sd-video-duration"
                    type="number"
                    min={10}
                    max={600}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sd-video-subtitle"
                  className="block text-xs font-medium text-slate-700"
                >
                  Legenda inicial (opcional)
                </label>
                <input
                  id="sd-video-subtitle"
                  type="text"
                  value={subtitleLine}
                  onChange={(e) => setSubtitleLine(e.target.value)}
                  placeholder="Ex: As abelhas ajudam as flores a crescer!"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
              >
                <Plus className="h-4 w-4" />
                Adicionar ao cartão SD
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
