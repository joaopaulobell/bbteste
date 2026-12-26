import type { SdVideo } from '../types/assistant.ts';

export const SEED_SD_VIDEOS: SdVideo[] = [
  {
    id: 'vid-espaco',
    title: 'Viagem até a Lua e Saturno',
    filename: 'lua_saturno.mjpeg',
    path: '/sdcard/videos/lua_saturno.mjpeg',
    category: 'Espaço',
    durationSec: 102,
    sizeMB: 14.2,
    fps: 15,
    resolution: '480×480',
    description: 'Um passeio calmo de foguete mostrando por que a Lua brilha e do que são feitos os anéis de Saturno.',
    subtitles: [
      'A Lua não tem luz própria: ela reflete a luz do Sol!',
      'Os anéis de Saturno são feitos de gelo e poeira espacial.',
      'Você sabia que um dia em Saturno dura só 10 horas?',
      'Hora de voltar devagarinho para a Terra!',
    ],
    thumbnailUrl: '/src/assets/images/sd_video_space_1798310758520.jpg',
    accentColor: '#38BDF8',
  },
  {
    id: 'vid-dino',
    title: 'O Pequeno Tricerátops',
    filename: 'triceratops.mjpeg',
    path: '/sdcard/videos/triceratops.mjpeg',
    category: 'Dinossauros',
    durationSec: 88,
    sizeMB: 12.6,
    fps: 15,
    resolution: '480×480',
    description: 'Conheça os três chifres do tricerátops, as plantas que ele adorava comer e como cuidava da sua família.',
    subtitles: [
      'O nome tricerátops significa rosto com três chifres!',
      'Ele era herbívoro e adorava mastigar folhas e samambaias.',
      'O escudo atrás da cabeça ajudava a proteger o pescoço.',
      'Ele vivia em grupos bem unidos com outros dinos.',
    ],
    thumbnailUrl: '/src/assets/images/sd_video_dinosaurs_1798310758365.jpg',
    accentColor: '#4ADE80',
  },
  {
    id: 'vid-oceano',
    title: 'Amigos do Recife de Coral',
    filename: 'recife_coral.mjpeg',
    path: '/sdcard/videos/recife_coral.mjpeg',
    category: 'Natureza',
    durationSec: 95,
    sizeMB: 13.8,
    fps: 15,
    resolution: '480×480',
    description: 'Mergulhe com uma tartaruga marinha e peixinhos coloridos para entender como os corais protegem o oceano.',
    subtitles: [
      'Os corais parecem pedrinhas, mas são pequenos animais!',
      'Tartarugas marinhas podem viajar milhares de quilômetros.',
      'A luz do Sol ajuda todo o jardim do mar a brilhar.',
      'Cuidar da água limpa ajuda todos os peixinhos.',
    ],
    thumbnailUrl: '/src/assets/images/sd_video_ocean_1798310758366.jpg',
    accentColor: '#2DD4BF',
  },
  {
    id: 'vid-jardim',
    title: 'O Robô e os Girassóis',
    filename: 'robo_girassol.mjpeg',
    path: '/sdcard/videos/robo_girassol.mjpeg',
    category: 'Robótica',
    durationSec: 76,
    sizeMB: 10.9,
    fps: 15,
    resolution: '480×480',
    description: 'Uma historinha tranquila sobre como a água, o Sol e o cuidado ajudam uma semente a crescer bem alta.',
    subtitles: [
      'Toda grande planta começa com uma sementinha pequena.',
      'O girassol gira sua flor para acompanhar a luz do Sol!',
      'Regar na hora certa deixa as folhas fortes e felizes.',
      'Ajudar a cuidar do jardim é uma ótima missão.',
    ],
    thumbnailUrl: '/src/assets/images/sd_video_robot_garden_1798310758957.jpg',
    accentColor: '#FBBF24',
  },
];

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function formatSizeMB(sizeMB: number): string {
  return `${sizeMB.toFixed(1).replace('.', ',')} MB`;
}

export function calculateSdUsageMB(videos: SdVideo[]): number {
  return videos.reduce((acc, v) => acc + v.sizeMB, 0);
}

export function sanitizeMjpegFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return `${slug || 'video_infantil'}.mjpeg`;
}

export function buildFfmpegCommand(filename: string, fps = 15): string {
  const cleanName = filename.endsWith('.mjpeg')
    ? filename
    : `${filename.replace(/\.[^.]+$/, '')}.mjpeg`;
  const inputName = cleanName.replace(/\.mjpeg$/, '.mp4');
  return `ffmpeg -i ${inputName} -vf "fps=${fps},scale=480:480:force_original_aspect_ratio=increase,crop=480:480" -q:v 6 -f mjpeg ${cleanName}`;
}

export function getSubtitleForProgress(
  subtitles: string[],
  progressSec: number,
  durationSec: number
): string {
  if (!subtitles.length) return '';
  if (durationSec <= 0) return subtitles[0];
  const ratio = Math.min(0.9999, Math.max(0, progressSec / durationSec));
  const index = Math.floor(ratio * subtitles.length);
  return subtitles[index] ?? subtitles[0];
}
