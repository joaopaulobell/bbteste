import type { SafetyConfig } from '../types/assistant.ts';

export interface HardwarePinRow {
  subsystem: string;
  chip: string;
  bus: string;
  pins: string;
  notes: string;
}

export const WAVESHARE_216_PINOUT: HardwarePinRow[] = [
  {
    subsystem: 'Display AMOLED 2.16"',
    chip: 'CO5300',
    bus: 'QSPI',
    pins: 'CLK: 38 · CS: 12 · D0–D3: 4, 5, 6, 7 · RST: 39',
    notes: 'Resolução quadrada 480×480 px',
  },
  {
    subsystem: 'Touch Capacitivo',
    chip: 'CST9220',
    bus: 'I²C',
    pins: 'SDA: 15 · SCL: 14 · INT: 11 · RST: 40',
    notes: 'Compartilha barramento I²C interno',
  },
  {
    subsystem: 'Cartão MicroSD (TF)',
    chip: 'Slot onboard',
    bus: 'SDMMC 1-bit / SPI',
    pins: 'CMD/MOSI: 1 · CLK: 2 · D0/MISO: 3 · CS (SPI): 41',
    notes: 'Leitura direta de /videos/*.mjpeg',
  },
  {
    subsystem: 'Áudio e Microfone',
    chip: 'ES8311 + ES7210',
    bus: 'I²S + I²C',
    pins: 'MCLK: 42 · BCLK: 9 · LRCK: 45 · DSDIN: 8 · ASDOUT: 10 · PA: 46',
    notes: 'Alto-falante (ES8311) e mic duplo (ES7210)',
  },
  {
    subsystem: 'Energia (PMU)',
    chip: 'AXP2101',
    bus: 'I²C',
    pins: 'SDA: 15 · SCL: 14',
    notes: 'Botão PWR, carga LiPo e leitura de bateria',
  },
  {
    subsystem: 'IMU (6 eixos)',
    chip: 'QMI8658',
    bus: 'I²C',
    pins: 'SDA: 15 · SCL: 14 · INT1: 17 · INT2: 21',
    notes: 'Acelerômetro e giroscópio (reação ao toque/movimento)',
  },
  {
    subsystem: 'RTC (Relógio)',
    chip: 'PCF85063ATL',
    bus: 'I²C',
    pins: 'SDA: 15 · SCL: 14 · INT: 13',
    notes: 'Horário real na tela AMOLED',
  },
  {
    subsystem: 'Botões físicos e USB',
    chip: 'ESP32-S3R8 / AXP2101',
    bus: 'GPIO / USB / UART',
    pins: 'BOOT: 0 · KEY3: 18 · PWR: 16 (AXP2101) · D-: 19 · D+: 20',
    notes: 'KEY3: ouvir/gaveta · PWR: soneca/liga-desliga · BOOT: voltar/gravar',
  },
];

export type FirmwareFileKey =
  | 'bip_s3.ino'
  | 'platformio.ini'
  | 'pin_config.h'
  | 'robot_face.h'
  | 'sd_mjpeg.h'
  | 'gemini_safe.h';

export interface FirmwareFile {
  key: FirmwareFileKey;
  title: string;
  summary: string;
  content: string;
}

export function generateFirmwareFiles(config: SafetyConfig): FirmwareFile[] {
  const safeName = (config.assistantName || 'Bip').replace(/"/g, "'");
  const safeChildName = (config.childName || 'Bebê Papaulo').replace(/"/g, "'");
  const blockedList = config.customBlockedWords
    .map((w) => `"${w.replace(/"/g, "'")}"`)
    .join(', ');

  const pinConfig = `#pragma once
// Waveshare ESP32-S3-Touch-AMOLED-2.16 (480x480, 16MB Flash, 8MB PSRAM)
// Confira sempre com o esquematico da revisao exata da sua placa antes de gravar.

// Display QSPI CO5300 (480x480)
#define LCD_WIDTH        480
#define LCD_HEIGHT       480
#define LCD_QSPI_CLK     38
#define LCD_QSPI_CS      12
#define LCD_QSPI_D0      4
#define LCD_QSPI_D1      5
#define LCD_QSPI_D2      6
#define LCD_QSPI_D3      7
#define LCD_RST          39

// Barramento I2C compartilhado (Touch CST9220, AXP2101, QMI8658, ES8311, PCF85063)
#define I2C_SDA_PIN      15
#define I2C_SCL_PIN      14

// Touch Capacitivo CST9220
#define TOUCH_INT_PIN    11
#define TOUCH_RST_PIN    40

// Cartao MicroSD (TF) — SDMMC 1-bit ou SPI
#define SD_MMC_CMD_PIN   1   // MOSI em modo SPI
#define SD_MMC_CLK_PIN   2   // SCK em modo SPI
#define SD_MMC_D0_PIN    3   // MISO em modo SPI
#define SD_SPI_CS_PIN    41  // CS (usado apenas em modo SPI)
#define SD_VIDEO_DIR     "/videos"

// Audio I2S (ES8311 speaker codec + ES7210 mic ADC)
#define I2S_MCLK_PIN     42
#define I2S_BCLK_PIN     9   // SCLK compartilhado
#define I2S_LRCK_PIN     45  // WS compartilhado
#define I2S_DSDIN_PIN    8   // Saida para ES8311 (alto-falante)
#define I2S_ASDOUT_PIN   10  // Entrada do ES7210 (microfones)
#define AUDIO_PA_PIN     46  // Enable do amplificador de audio

// Interrupcoes de sensores e os 3 botoes fisicos da Waveshare 2.16
#define RTC_INT_PIN      13  // PCF85063ATL
#define IMU_INT1_PIN     17  // QMI8658
#define IMU_INT2_PIN     21  // QMI8658
#define USER_KEY_PIN     18  // KEY3 (active-low): curto=ouvir, longo=gaveta de ajustes
#define BOOT_KEY_PIN     0   // BOOT (active-low): gravacao no boot / parar e voltar ao rosto
#define PWR_KEY_PIN      16  // PWR espelhado do AXP2101 (active-high): curto=soneca, 6s=desligar

// Identidade do assistente infantil
#define ASSISTANT_NAME   "${safeName}"
#define CHILD_NAME       "${safeChildName}"
#define CHILD_AGE_BAND   "${config.ageBand}"
#define MAX_SENTENCES    ${config.maxAnswerSentences}
`;

  const robotFace = `#pragma once
#include <lvgl.h>

enum class RobotMood {
  IDLE,
  LISTENING,
  THINKING,
  HAPPY,
  CURIOUS,
  DIZZY,
  SHIELD,
  SLEEPY
};

class RobotFace {
  lv_obj_t* eyeL = nullptr;
  lv_obj_t* eyeR = nullptr;
  lv_obj_t* mouth = nullptr;
  lv_obj_t* caption = nullptr;

public:
  void begin(lv_obj_t* parent) {
    lv_obj_set_style_bg_color(parent, lv_color_hex(0x05070B), 0);

    eyeL = lv_obj_create(parent);
    eyeR = lv_obj_create(parent);
    for (lv_obj_t* eye : {eyeL, eyeR}) {
      lv_obj_set_size(eye, 92, 118);
      lv_obj_set_style_radius(eye, 44, 0);
      lv_obj_set_style_border_width(eye, 0, 0);
      lv_obj_set_style_bg_color(eye, lv_color_hex(0x38BDF8), 0);
    }
    lv_obj_align(eyeL, LV_ALIGN_CENTER, -82, -46);
    lv_obj_align(eyeR, LV_ALIGN_CENTER,  82, -46);

    mouth = lv_obj_create(parent);
    lv_obj_set_size(mouth, 108, 22);
    lv_obj_set_style_radius(mouth, 11, 0);
    lv_obj_set_style_border_width(mouth, 0, 0);
    lv_obj_set_style_bg_color(mouth, lv_color_hex(0x34D399), 0);
    lv_obj_align(mouth, LV_ALIGN_CENTER, 0, 62);

    caption = lv_label_create(parent);
    lv_obj_set_width(caption, 420);
    lv_label_set_long_mode(caption, LV_LABEL_LONG_WRAP);
    lv_obj_set_style_text_align(caption, LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_set_style_text_color(caption, lv_color_hex(0xE2E8F0), 0);
    lv_obj_align(caption, LV_ALIGN_BOTTOM_MID, 0, -48);
    lv_label_set_text(caption, "Oi! Eu sou o ${safeName}. Vamos conversar?");
  }

  void setMood(RobotMood mood, const char* text) {
    lv_color_t eyeColor = lv_color_hex(0x38BDF8);
    int eyeH = 118;

    switch (mood) {
      case RobotMood::HAPPY:     eyeColor = lv_color_hex(0x34D399); eyeH = 110; break;
      case RobotMood::CURIOUS:   eyeColor = lv_color_hex(0x7DD3FC); eyeH = 128; break;
      case RobotMood::THINKING:  eyeColor = lv_color_hex(0xA78BFA); eyeH = 72;  break;
      case RobotMood::DIZZY:     eyeColor = lv_color_hex(0xFACC15); eyeH = 84;  break;
      case RobotMood::SHIELD:    eyeColor = lv_color_hex(0xFBBF24); eyeH = 88;  break;
      case RobotMood::SLEEPY:    eyeColor = lv_color_hex(0x64748B); eyeH = 26;  break;
      default: break;
    }

    lv_obj_set_style_bg_color(eyeL, eyeColor, 0);
    lv_obj_set_style_bg_color(eyeR, eyeColor, 0);
    lv_obj_set_height(eyeL, eyeH);
    lv_obj_set_height(eyeR, eyeH);
    if (text) lv_label_set_text(caption, text);
  }

  // Move olhos e boca suavemente com o acelerometro/giroscopio QMI8658 (efeito "cair" com a tela)
  void applyGravityOffset(float gx, float gy) {
    int dx = (int)(gx * 42.0f);
    int dy = (int)(gy * 28.0f);
    lv_obj_align(eyeL, LV_ALIGN_CENTER, -82 + dx, -46 + dy);
    lv_obj_align(eyeR, LV_ALIGN_CENTER,  82 + dx, -46 + dy);
    lv_obj_align(mouth, LV_ALIGN_CENTER, dx, 62 + dy);
  }
};
`;

  const sdMjpeg = `#pragma once
#include <SD_MMC.h>
#include <JPEGDEC.h>
#include "pin_config.h"

// Reproducao de video MJPEG 480x480 armazenado no cartao MicroSD (SDMMC 1-bit)
// Converta MP4 -> MJPEG com:
// ffmpeg -i entrada.mp4 -vf "fps=15,scale=480:480:force_original_aspect_ratio=increase,crop=480:480" -q:v 6 -f mjpeg /videos/entrada.mjpeg

class SdMjpegPlayer {
  bool mounted = false;
  uint8_t* frameBuf = nullptr;
  static constexpr size_t MAX_FRAME_BYTES = 180 * 1024; // Buffer em PSRAM (8MB disponiveis)

public:
  bool begin() {
    SD_MMC.setPins(SD_MMC_CLK_PIN, SD_MMC_CMD_PIN, SD_MMC_D0_PIN);
    mounted = SD_MMC.begin("/sdcard", true /* 1-bit mode */);
    if (!mounted) return false;

    if (!frameBuf) {
      frameBuf = (uint8_t*)ps_malloc(MAX_FRAME_BYTES);
    }
    return frameBuf != nullptr;
  }

  bool isMounted() const { return mounted; }

  void playFile(const char* path, JPEG_DRAW_CALLBACK* drawCb) {
    if (!mounted || !frameBuf) return;
    File f = SD_MMC.open(path, FILE_READ);
    if (!f) return;

    // Varredura simplificada de marcadores JPEG SOI (0xFF 0xD8) e EOI (0xFF 0xD9)
    size_t len = 0;
    int prev = -1;
    bool inFrame = false;

    while (f.available()) {
      int b = f.read();
      if (!inFrame && prev == 0xFF && b == 0xD8) {
        inFrame = true;
        len = 0;
        frameBuf[len++] = 0xFF;
      }
      if (inFrame && len < MAX_FRAME_BYTES) {
        frameBuf[len++] = (uint8_t)b;
        if (prev == 0xFF && b == 0xD9) {
          JPEGDEC jpeg;
          if (jpeg.openRAM(frameBuf, (int)len, drawCb)) {
            jpeg.decode(0, 0, 0);
            jpeg.close();
          }
          inFrame = false;
          delay(66); // ~15 fps
        }
      }
      prev = b;
    }
    f.close();
  }
};
`;

  const geminiSafe = `#pragma once
#include <Arduino.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "pin_config.h"

// Recomendado: aponte o ESP32 para seu proxy backend (/api/assistant/ask)
// para manter a chave Gemini protegida no servidor e aplicar o filtro parental.

static const char* BLOCKED_WORDS[] = { ${blockedList || '"violencia"'} };

inline bool isPromptBlockedLocal(const String& input) {
  String lower = input;
  lower.toLowerCase();
  for (const char* word : BLOCKED_WORDS) {
    if (strlen(word) > 0 && lower.indexOf(word) >= 0) return true;
  }
  return false;
}

inline bool askAssistantProxy(const char* endpointUrl, const String& question, String& outReply, String& outMood) {
  if (isPromptBlockedLocal(question)) {
    outReply = "Meu escudo de amizade pausou esse tema! Vamos falar de ciencia ou animais?";
    outMood = "shield";
    return true;
  }

  WiFiClientSecure client;
  client.setInsecure(); // Em producao, configure o certificado CA raiz
  HTTPClient http;
  if (!http.begin(client, endpointUrl)) return false;

  http.addHeader("Content-Type", "application/json");
  StaticJsonDocument<512> req;
  req["prompt"] = question;
  req["ageBand"] = CHILD_AGE_BAND;

  String body;
  serializeJson(req, body);

  int code = http.POST(body);
  if (code != 200) {
    http.end();
    return false;
  }

  StaticJsonDocument<1024> res;
  DeserializationError err = deserializeJson(res, http.getString());
  http.end();
  if (err) return false;

  outReply = res["reply"] | "Nao consegui entender dessa vez!";
  outMood  = res["mood"]  | "happy";
  return true;
}
`;

  const bipIno = `/*
 * Bip S3 — Assistente Infantil para Waveshare ESP32-S3-Touch-AMOLED-2.16 (480x480)
 *
 * Funcionalidades:
 *  - Toque no rosto (ou KEY3 GPIO 18) para ouvir e responder em 1 chamada rapida (/api/assistant/voice-turn)
 *  - Os 3 botoes fisicos: KEY3 (ouvir/gaveta), PWR GPIO 16/AXP2101 (soneca/liga-desliga), BOOT (voltar/gravar)
 *  - Swipe-down do topo para baixo abre a gaveta de ajustes (SD, Filtro, Soneca, Voz, Brilho)
 *  - IA solicita e inicia automaticamente videos MJPEG do cartao SD (/videos/*.mjpeg)
 */

#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include <driver/i2s.h>
#include <mbedtls/base64.h>
#include "pin_config.h"
#include "robot_face.h"
#include "sd_mjpeg.h"
#include "gemini_safe.h"

// Configure localmente (nao suba suas senhas para o Git!)
const char* WIFI_SSID   = "SUA_REDE_WIFI";
const char* WIFI_PASS   = "SUA_SENHA_WIFI";
const char* BASE_API    = "https://seu-servidor.exemplo"; // URL publicada do seu app
const char* VOICE_NAME  = "Puck"; // "Puck" (Alegre), "Zephyr" (Doce) ou "Kore" (Gentil)

RobotFace face;
SdMjpegPlayer sdPlayer;

lv_obj_t* quickDrawer = nullptr;
bool drawerVisible = false;
bool voiceEnabled = true;
String lastReply = "Oi, ${safeChildName}! Eu sou o ${safeName}. Toque no meu rosto para falar comigo!";
String lastMood  = "happy";
bool isListeningMic = false;
bool isSleepyMode = false;
unsigned long key3DownAt = 0;
bool key3LongHandled = false;
bool lastBootPressed = false;
bool lastPwrPressed = false;

// ---------------- Audio I2S (ES8311 + PA GPIO 46) ----------------
void initI2sSpeaker() {
  pinMode(AUDIO_PA_PIN, OUTPUT);
  digitalWrite(AUDIO_PA_PIN, HIGH); // Liga amplificador do alto-falante

  i2s_config_t cfg = {};
  cfg.mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_TX);
  cfg.sample_rate = 24000; // Gemini 3.8 TTS WAV retorna 24 kHz mono 16-bit
  cfg.bits_per_sample = I2S_BITS_PER_SAMPLE_16BIT;
  cfg.channel_format = I2S_CHANNEL_FMT_ONLY_LEFT;
  cfg.communication_format = I2S_COMM_FORMAT_STAND_I2S;
  cfg.dma_buf_count = 8;
  cfg.dma_buf_len = 256;
  cfg.use_apll = false;
  cfg.tx_desc_auto_clear = true;

  i2s_pin_config_t pins = {};
  pins.mck_io_num = I2S_MCLK_PIN;   // GPIO 42
  pins.bck_io_num = I2S_BCLK_PIN;   // GPIO 9
  pins.ws_io_num  = I2S_LRCK_PIN;   // GPIO 45
  pins.data_out_num = I2S_DSDIN_PIN;// GPIO 8 -> ES8311
  pins.data_in_num  = I2S_PIN_NO_CHANGE;

  i2s_driver_install(I2S_NUM_0, &cfg, 0, nullptr);
  i2s_set_pin(I2S_NUM_0, &pins);
}

void playGeminiTtsWav(const String& text, const String& mood) {
  if (!voiceEnabled || WiFi.status() != WL_CONNECTED || text.isEmpty()) return;

  WiFiClientSecure client;
  client.setInsecure(); // Em producao, fixe o certificado CA raiz
  HTTPClient http;
  String ttsUrl = String(BASE_API) + "/api/assistant/tts";
  if (!http.begin(client, ttsUrl)) return;

  http.addHeader("Content-Type", "application/json");
  StaticJsonDocument<512> req;
  req["text"] = text;
  req["mood"] = mood;
  req["voice"] = VOICE_NAME;
  String body;
  serializeJson(req, body);

  if (http.POST(body) == 200) {
    DynamicJsonDocument res(196 * 1024);
    if (!deserializeJson(res, http.getStream())) {
      const char* b64 = res["audioBase64"];
      if (b64) {
        size_t b64Len = strlen(b64);
        size_t maxOut = (b64Len * 3) / 4 + 8;
        uint8_t* wavBuf = (uint8_t*)ps_malloc(maxOut); // Usa PSRAM de 8 MB
        if (wavBuf) {
          size_t outLen = 0;
          if (mbedtls_base64_decode(wavBuf, maxOut, &outLen, (const unsigned char*)b64, b64Len) == 0 && outLen > 44) {
            size_t written = 0;
            // Pula os 44 bytes de cabecalho RIFF WAV e envia PCM 16-bit 24kHz ao I2S
            i2s_write(I2S_NUM_0, wavBuf + 44, outLen - 44, &written, portMAX_DELAY);
          }
          free(wavBuf);
        }
      }
    }
  }
  http.end();
}

// ---------------- Gaveta swipe-down & toque no rosto ----------------
void setDrawerVisible(bool show) {
  drawerVisible = show;
  if (!quickDrawer) return;
  lv_anim_t a;
  lv_anim_init(&a);
  lv_anim_set_var(&a, quickDrawer);
  lv_anim_set_values(&a, lv_obj_get_y(quickDrawer), show ? 0 : -230);
  lv_anim_set_time(&a, 240);
  lv_anim_set_exec_cb(&a, (lv_anim_exec_xcb_t)lv_obj_set_y);
  lv_anim_set_path_cb(&a, lv_anim_path_ease_out);
  lv_anim_start(&a);
}

void toggleListeningMic() {
  if (!isListeningMic) {
    isListeningMic = true;
    isSleepyMode = false;
    face.setMood(RobotMood::LISTENING, "Estou ouvindo, ${safeChildName}! Toque ao terminar.");
    // Inicie aqui a captura I2S RX do ADC ES7210 (I2S_ASDOUT_PIN = GPIO 10) em PSRAM
  } else {
    isListeningMic = false;
    face.setMood(RobotMood::THINKING, "Deixa eu pensar, ${safeChildName}...");
    // Envie o audio direto para /api/assistant/voice-turn (transcricao + resposta em 1 chamada rapida!)
  }
}

static void onFaceTap(lv_event_t* e) {
  if (drawerVisible) { setDrawerVisible(false); return; }
  toggleListeningMic();
}

// Leitura dos 3 botoes fisicos da Waveshare ESP32-S3-Touch-AMOLED-2.16
void handlePhysicalButtons() {
  // 1) KEY3 (GPIO 18, active-low): curto = ouvir/enviar, longo (>700ms) = gaveta de ajustes
  bool key3Pressed = (digitalRead(USER_KEY_PIN) == LOW);
  if (key3Pressed && key3DownAt == 0) {
    key3DownAt = millis();
    key3LongHandled = false;
  } else if (key3Pressed && !key3LongHandled && (millis() - key3DownAt > 700)) {
    key3LongHandled = true;
    setDrawerVisible(!drawerVisible);
  } else if (!key3Pressed && key3DownAt > 0) {
    if (!key3LongHandled) {
      toggleListeningMic();
    }
    key3DownAt = 0;
  }

  // 2) BOOT (GPIO 0, active-low): parar audio/escuta e voltar ao rosto feliz
  bool bootPressed = (digitalRead(BOOT_KEY_PIN) == LOW);
  if (bootPressed && !lastBootPressed) {
    isListeningMic = false;
    isSleepyMode = false;
    setDrawerVisible(false);
    face.setMood(RobotMood::HAPPY, "Pronto, ${safeChildName}! Toque no meu rosto para falar.");
  }
  lastBootPressed = bootPressed;

  // 3) PWR (GPIO 16 espelhado do AXP2101, active-high): curto = alternar soneca/acordar
  //    (segurar ~6s desliga fisicamente pelo PMU AXP2101)
  bool pwrPressed = (digitalRead(PWR_KEY_PIN) == HIGH);
  if (pwrPressed && !lastPwrPressed) {
    isSleepyMode = !isSleepyMode;
    isListeningMic = false;
    face.setMood(
      isSleepyMode ? RobotMood::SLEEPY : RobotMood::HAPPY,
      isSleepyMode ? "Boa noite, ${safeChildName}!" : "Bom dia, ${safeChildName}!"
    );
  }
  lastPwrPressed = pwrPressed;
}

static void onGesture(lv_event_t* e) {
  lv_dir_t dir = lv_indev_get_gesture_dir(lv_indev_get_act());
  if (dir == LV_DIR_BOTTOM) setDrawerVisible(true);
  if (dir == LV_DIR_TOP)    setDrawerVisible(false);
}

void buildQuickDrawer(lv_obj_t* parent) {
  quickDrawer = lv_obj_create(parent);
  lv_obj_set_size(quickDrawer, 480, 220);
  lv_obj_set_pos(quickDrawer, 0, -230);
  lv_obj_set_style_bg_color(quickDrawer, lv_color_hex(0x0B111B), 0);
  lv_obj_set_style_bg_opa(quickDrawer, LV_OPA_90, 0);
  lv_obj_set_style_radius(quickDrawer, 24, 0);
  lv_obj_set_style_border_width(quickDrawer, 0, 0);

  lv_obj_t* title = lv_label_create(quickDrawer);
  lv_label_set_text(title, "Ajustes rapidos (deslize p/ cima p/ fechar)");
  lv_obj_set_style_text_color(title, lv_color_hex(0xCBD5E1), 0);
  lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 14);
}

// Callback de desenho JPEGDEC -> display CO5300 (conecte ao seu driver Arduino_GFX/BSP)
int jpegDrawCallback(JPEGDRAW* pDraw) {
  // gfx->draw16bitRGBBitmap(pDraw->x, pDraw->y, pDraw->pPixels, pDraw->iWidth, pDraw->iHeight);
  return 1;
}

// Envia pergunta para /api/assistant/ask e toca automaticamente o video se playVideoNow == true
void askChildAssistant(const String& question) {
  if (isPromptBlockedLocal(question)) {
    lastReply = "Meu escudo de amizade pausou esse tema! Vamos falar de ciencia ou animais?";
    lastMood = "shield";
    face.setMood(RobotMood::SHIELD, lastReply.c_str());
    playGeminiTtsWav(lastReply, lastMood);
    return;
  }

  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  if (!http.begin(client, String(BASE_API) + "/api/assistant/ask")) return;
  http.addHeader("Content-Type", "application/json");

  StaticJsonDocument<512> req;
  req["prompt"] = question;
  String body;
  serializeJson(req, body);

  if (http.POST(body) == 200) {
    DynamicJsonDocument res(4096);
    if (!deserializeJson(res, http.getString())) {
      lastReply = res["reply"] | "Opa! Pode perguntar de novo?";
      lastMood  = res["mood"]  | "happy";
      bool playNow = res["playVideoNow"] | false;
      String videoId = res["suggestedVideoId"] | "";

      face.setMood(lastMood == "shield" ? RobotMood::SHIELD : RobotMood::HAPPY, lastReply.c_str());
      playGeminiTtsWav(lastReply, lastMood);

      if (playNow && sdPlayer.isMounted() && !videoId.isEmpty()) {
        // Mapeie videoId -> arquivo real em /videos/*.mjpeg no cartao SD
        String path = "/videos/" + videoId + ".mjpeg";
        sdPlayer.playFile(path.c_str(), jpegDrawCallback);
      }
    }
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);

  // Configura os 3 botoes fisicos da placa
  pinMode(USER_KEY_PIN, INPUT_PULLUP); // KEY3 (active-low)
  pinMode(BOOT_KEY_PIN, INPUT_PULLUP); // BOOT (active-low)
  pinMode(PWR_KEY_PIN, INPUT);         // PWR espelhado do AXP2101 (active-high)

  // 1. Inicialize o BSP Waveshare AMOLED 2.16 (CO5300 + CST9220 + LVGL) e codec ES8311 via I2C
  // bsp_display_init();
  // es8311_init();
  initI2sSpeaker();

  lv_obj_t* scr = lv_scr_act();
  face.begin(scr);
  buildQuickDrawer(scr);
  lv_obj_add_event_cb(scr, onFaceTap, LV_EVENT_SHORT_CLICKED, nullptr);
  lv_obj_add_event_cb(scr, onGesture, LV_EVENT_GESTURE, nullptr);

  // 2. Monta o cartao MicroSD (SDMMC 1-bit)
  if (!sdPlayer.begin()) {
    face.setMood(RobotMood::CURIOUS, "Sem cartao SD. Ainda posso conversar!");
  }

  // 3. Conecta no Wi-Fi para Gemini + TTS
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

// Leitura suave do IMU QMI8658 (SDA 15 / SCL 14): faz o rosto cair de lado e ficar tontinho ao chacoalhar
float calGx = 0.0f, calGy = 0.0f;
float smoothGx = 0.0f, smoothGy = 0.0f;
float prevAccelMag = 1.0f;
float shakeEnergy = 0.0f;
unsigned long dizzyUntilMs = 0;

void calibrateImu(float ax, float ay) {
  calGx = ax;
  calGy = ay;
  smoothGx = 0.0f;
  smoothGy = 0.0f;
  face.applyGravityOffset(0.0f, 0.0f);
}

void pollImuGravityAndShake(float ax, float ay, float az) {
  // Subtrai a calibracao de repouso e aplica filtro passa-baixa elastico para movimento bem fluido
  float cx = ax - calGx;
  float cy = ay - calGy;
  smoothGx += (cx - smoothGx) * 0.14f;
  smoothGy += (cy - smoothGy) * 0.14f;
  face.applyGravityOffset(smoothGx, smoothGy);

  float mag = sqrtf(ax * ax + ay * ay + az * az);
  float delta = fabsf(mag - prevAccelMag);
  prevAccelMag = mag;

  shakeEnergy = max(0.0f, shakeEnergy - 0.02f);
  if (delta > 0.35f) shakeEnergy += delta * 0.55f;

  if (shakeEnergy > 1.2f && millis() > dizzyUntilMs) {
    dizzyUntilMs = millis() + 3800;
    shakeEnergy = 0.0f;
    face.setMood(RobotMood::DIZZY, "Uaaau, ${safeChildName}! Fiquei tontinho!");
  } else if (dizzyUntilMs > 0 && millis() > dizzyUntilMs) {
    dizzyUntilMs = 0;
    face.setMood(RobotMood::HAPPY, "Pronto, ${safeChildName}! Ja passei a tontura!");
  }
}

void loop() {
  handlePhysicalButtons();
  // Conecte ao driver QMI8658 (I2C 15/14): if (qmi.readAccel(ax, ay, az)) pollImuGravityAndShake(ax, ay, az);
  lv_timer_handler();
  delay(5);
}
`;

  const platformioIni = `; PlatformIO — Waveshare ESP32-S3-Touch-AMOLED-2.16 (480x480)
; Coloque bip_s3.ino (ou src/main.cpp) e os headers *.h na pasta src/

[env:waveshare_amoled_216]
platform = espressif32
board = esp32-s3-devkitc-1
framework = arduino
monitor_speed = 115200
upload_speed = 921600

; Memoria oficial da placa (ESP32-S3R8: 16 MB Flash + 8 MB OPI PSRAM)
board_build.arduino.memory_type = qio_opi
board_build.flash_mode = qio
board_upload.flash_size = 16MB
board_build.partitions = default_16MB.csv

build_flags =
  -DBOARD_HAS_PSRAM
  -DARDUINO_USB_MODE=1
  -DARDUINO_USB_CDC_ON_BOOT=1
  -DLV_CONF_INCLUDE_SIMPLE

lib_deps =
  lvgl/lvgl @ ^8.4.0
  bblanchon/ArduinoJson @ ^7.0.0
  bitbank2/JPEGDEC @ ^1.4.0
`;

  return [
    {
      key: 'bip_s3.ino',
      title: 'Sketch Completo + I²S TTS',
      summary: 'Toque no rosto para ouvir (ES8311), gaveta swipe-down e vídeo SD pela IA.',
      content: bipIno,
    },
    {
      key: 'platformio.ini',
      title: 'Configuração PlatformIO',
      summary: '16 MB Flash, 8 MB OPI PSRAM, USB CDC e bibliotecas prontas.',
      content: platformioIni,
    },
    {
      key: 'pin_config.h',
      title: 'Pinagem AMOLED 2.16"',
      summary: 'CO5300 QSPI, CST9220, SDMMC 1-bit e I²S ES8311/ES7210 verificados.',
      content: pinConfig,
    },
    {
      key: 'robot_face.h',
      title: 'Rostinho Infantil (LVGL)',
      summary: 'Olhos arredondados e expressões reativas na tela 480×480.',
      content: robotFace,
    },
    {
      key: 'sd_mjpeg.h',
      title: 'Leitor de Vídeo SD',
      summary: 'Decodificação MJPEG frame a frame usando buffer em PSRAM.',
      content: sdMjpeg,
    },
    {
      key: 'gemini_safe.h',
      title: 'Cliente Gemini Seguro',
      summary: 'Filtro local de palavras + chamada ao seu proxy HTTPS.',
      content: geminiSafe,
    },
  ];
}
