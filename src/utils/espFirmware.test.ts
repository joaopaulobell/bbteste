import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SAFETY_CONFIG } from './safetyFilter';
import { generateFirmwareFiles, WAVESHARE_216_PINOUT } from './espFirmware';

test('generateFirmwareFiles includes verified Waveshare 2.16 display, touch, SD, and I2S audio pins', () => {
  const files = generateFirmwareFiles(DEFAULT_SAFETY_CONFIG);
  const pinConfig = files.find((f) => f.key === 'pin_config.h');
  assert.ok(pinConfig);

  assert.match(pinConfig.content, /LCD_QSPI_CLK\s+38/);
  assert.match(pinConfig.content, /LCD_QSPI_CS\s+12/);
  assert.match(pinConfig.content, /TOUCH_INT_PIN\s+11/);
  assert.match(pinConfig.content, /TOUCH_RST_PIN\s+40/);
  assert.match(pinConfig.content, /SD_MMC_CMD_PIN\s+1/);
  assert.match(pinConfig.content, /SD_MMC_CLK_PIN\s+2/);
  assert.match(pinConfig.content, /SD_MMC_D0_PIN\s+3/);
  assert.match(pinConfig.content, /SD_SPI_CS_PIN\s+41/);
  assert.match(pinConfig.content, /I2S_MCLK_PIN\s+42/);
  assert.match(pinConfig.content, /I2S_BCLK_PIN\s+9/);
  assert.match(pinConfig.content, /I2S_LRCK_PIN\s+45/);
  assert.match(pinConfig.content, /I2S_DSDIN_PIN\s+8/);
  assert.match(pinConfig.content, /I2S_ASDOUT_PIN\s+10/);
  assert.match(pinConfig.content, /AUDIO_PA_PIN\s+46/);
});

test('WAVESHARE_216_PINOUT covers all key onboard peripherals', () => {
  const subsystems = WAVESHARE_216_PINOUT.map((r) => r.subsystem).join(' ');
  assert.match(subsystems, /AMOLED 2\.16/);
  assert.match(subsystems, /Touch/);
  assert.match(subsystems, /MicroSD/);
  assert.match(subsystems, /Áudio/);
  assert.match(subsystems, /IMU/);
  assert.match(subsystems, /RTC/);
});

test('generateFirmwareFiles includes complete bip_s3.ino with I2S TTS and platformio.ini', () => {
  const files = generateFirmwareFiles(DEFAULT_SAFETY_CONFIG);
  const ino = files.find((f) => f.key === 'bip_s3.ino');
  const pio = files.find((f) => f.key === 'platformio.ini');
  assert.ok(ino);
  assert.ok(pio);

  assert.match(ino.content, /playGeminiTtsWav/);
  assert.match(ino.content, /i2s_write/);
  assert.match(ino.content, /playVideoNow/);
  assert.match(ino.content, /handlePhysicalButtons/);
  assert.match(ino.content, /pollImuGravityAndShake/);
  assert.match(ino.content, /calibrateImu/);
  assert.match(ino.content, /Bebê Papaulo/);
  const faceHeader = files.find((f) => f.key === 'robot_face.h');
  assert.ok(faceHeader);
  assert.match(faceHeader.content, /applyGravityOffset/);
  assert.match(faceHeader.content, /DIZZY/);
  const pinConfig = files.find((f) => f.key === 'pin_config.h');
  assert.ok(pinConfig);
  assert.match(pinConfig.content, /PWR_KEY_PIN\s+16/);
  assert.match(pio.content, /qio_opi/);
  assert.match(pio.content, /16MB/);
  assert.match(pio.content, /lvgl\/lvgl/);
});
