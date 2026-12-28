// Camera OV2640: imaginea vine din simulator (scena desenată sau o fotografie aleasă de tine).
#pragma once
#include "sim_bridge.h"
#include "esp_heap_caps.h"
#include <sys/time.h>
typedef enum { PIXFORMAT_RGB565, PIXFORMAT_YUV422, PIXFORMAT_YUV420, PIXFORMAT_GRAYSCALE, PIXFORMAT_JPEG, PIXFORMAT_RGB888 } pixformat_t;
typedef enum { FRAMESIZE_96X96, FRAMESIZE_QQVGA, FRAMESIZE_QCIF, FRAMESIZE_HQVGA, FRAMESIZE_240X240, FRAMESIZE_QVGA, FRAMESIZE_CIF, FRAMESIZE_HVGA, FRAMESIZE_VGA, FRAMESIZE_SVGA, FRAMESIZE_XGA, FRAMESIZE_HD, FRAMESIZE_SXGA, FRAMESIZE_UXGA } framesize_t;
typedef enum { CAMERA_GRAB_WHEN_EMPTY, CAMERA_GRAB_LATEST } camera_grab_mode_t; typedef enum { CAMERA_FB_IN_PSRAM, CAMERA_FB_IN_DRAM } camera_fb_location_t;
typedef struct { int pin_pwdn, pin_reset, pin_xclk; union { int pin_sccb_sda; int pin_sscb_sda; }; union { int pin_sccb_scl; int pin_sscb_scl; }; int pin_d7, pin_d6, pin_d5, pin_d4, pin_d3, pin_d2, pin_d1, pin_d0, pin_vsync, pin_href, pin_pclk; int xclk_freq_hz; int ledc_timer, ledc_channel; pixformat_t pixel_format; framesize_t frame_size; int jpeg_quality; size_t fb_count; camera_fb_location_t fb_location; camera_grab_mode_t grab_mode; int sccb_i2c_port; } camera_config_t;
#ifndef LEDC_CHANNEL_0
#define LEDC_CHANNEL_0 0
#define LEDC_TIMER_0 0
#endif
typedef struct { uint8_t *buf; size_t len, width, height; pixformat_t format; struct timeval timestamp; } camera_fb_t;
typedef struct sensor_s sensor_t; struct sensor_s { int (*set_vflip)(sensor_t *, int); int (*set_hmirror)(sensor_t *, int); int (*set_brightness)(sensor_t *, int); int (*set_saturation)(sensor_t *, int); int (*set_framesize)(sensor_t *, framesize_t); int (*set_quality)(sensor_t *, int); struct { int PID; } id; };
namespace sb { struct Cam : Obj { camera_fb_t fb = {}; pixformat_t f = PIXFORMAT_JPEG; framesize_t s = FRAMESIZE_QVGA; int q = 12; bool ok = false; Cam() : Obj("Camera") {} }; inline Cam cam; }
inline esp_err_t esp_camera_init(const camera_config_t *c) { sb::cam.f = c->pixel_format; sb::cam.s = c->frame_size; sb::cam.q = c->jpeg_quality; sb::cam.ok = sb::cam.get<int>("init", c->pin_xclk, c->pin_sccb_sda, c->pin_sccb_scl, c->pin_vsync, c->pin_pclk, c->pin_d7); return sb::cam.ok ? ESP_OK : ESP_ERR_NOT_FOUND; }
inline camera_fb_t *esp_camera_fb_get() {
  auto &k = sb::cam; if (!k.ok) return 0; String r = k.get<String>("grab", (int)k.f, (int)k.s, k.q); unsigned n = 0, w = 0, h = 0; sscanf(r.c_str(), "%u %u %u", &n, &w, &h); if (!n) return 0; uint8_t *b = (uint8_t *)malloc(n); if (!b) return 0;
  for (unsigned i = 0; i < n;) { String p = k.get<String>("data", (int)i, 2000); if (!p.length()) { free(b); return 0; } memcpy(b + i, p.c_str(), p.length()); i += p.length(); } k.fb.buf = b; k.fb.len = n; k.fb.width = w; k.fb.height = h; k.fb.format = k.f; gettimeofday(&k.fb.timestamp, 0); return &k.fb;
}
inline void esp_camera_fb_return(camera_fb_t *f) { if (f) { free(f->buf); f->buf = 0; } }
inline esp_err_t esp_camera_deinit() { sb::cam.ok = false; return ESP_OK; }
inline sensor_t *esp_camera_sensor_get() { static auto z = [](sensor_t *, int) { return 0; }; static sensor_t s = { z, z, z, z, [](sensor_t *, framesize_t f) { sb::cam.s = f; return 0; }, [](sensor_t *, int q) { sb::cam.q = q; return 0; }, { 0x26 } }; return &s; }
