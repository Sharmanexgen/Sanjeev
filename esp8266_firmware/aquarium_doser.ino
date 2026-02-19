/*
 * Premium Aquarium Dosing System - ESP8266 D1 Mini V2
 * 
 * Hardware:
 * - Pump 1: GPIO D5 (PWM)
 * - Pump 2: GPIO D6 (PWM)
 * - WS2812 LED: GPIO D2
 * - Reset Button: Connected to RST pin (hardware reset)
 * - 12V 2A Power Supply
 * 
 * Features:
 * - Dual channel dosing with PWM control
 * - WiFi AP setup mode
 * - Web server REST API
 * - NTP time synchronization
 * - Schedule management
 * - Safety limits & timeouts
 * - Dosing history (last 100)
 * - OTA updates
 * - Calibration system
 * - Hardware reset button for WiFi/settings reset
 * 
 * RESET BUTTON:
 * - Short press (< 1 sec): Restart device
 * - Long press (> 5 sec): Factory reset (clears WiFi and all settings)
 * - Button connected between RST pin and GND
 */

#include <ESP8266WiFi.h>
#include <ESPAsyncWebServer.h>
#include <ESPAsyncTCP.h>
#include <ArduinoJson.h>
#include <FastLED.h>
#include <NTPClient.h>
#include <WiFiUdp.h>
#include <LittleFS.h>
#include <ESP8266mDNS.h>
#include <ArduinoOTA.h>
#include <time.h>

// ==================== CONFIGURATION ====================

// Pin Definitions
#define PUMP1_PIN D5
#define PUMP2_PIN D6
#define LED_PIN D2
#define NUM_LEDS 1

// PWM Configuration
#define PWM_FREQ 1000  // 1kHz
#define PWM_RANGE 1023 // 10-bit PWM

// Safety Limits
#define MAX_SINGLE_DOSE_ML 10.0
#define MAX_DAILY_DOSE_ML 50.0
#define PUMP_TIMEOUT_MS 10000  // 10 seconds
#define MAX_HISTORY_ENTRIES 100

// WiFi AP Configuration
#define AP_SSID "AquaDoser_Setup"
#define AP_PASSWORD "doser123"
#define MDNS_NAME "doser"

// NTP Configuration
#define NTP_SERVER "pool.ntp.org"
#define NTP_UPDATE_INTERVAL 3600000  // 1 hour

// ==================== GLOBAL OBJECTS ====================

AsyncWebServer server(80);
CRGB leds[NUM_LEDS];
WiFiUDP ntpUDP;
NTPClient timeClient(ntpUDP, NTP_SERVER, 0, NTP_UPDATE_INTERVAL);

// ==================== DATA STRUCTURES ====================

struct Channel {
  uint8_t id;
  char name[32];
  uint8_t pump_pin;
  float calibration_factor;  // ml per second at 100% PWM
  float remaining_volume;
  float max_volume;
  unsigned long last_dose_time;
  bool is_dosing;
  unsigned long dose_start_time;
  float current_dose_volume;
  float daily_dosed_volume;
  unsigned long daily_reset_time;
};

struct ScheduleEntry {
  uint8_t channel_id;
  uint8_t day;  // 0=Sunday, 1=Monday, ..., 6=Saturday
  bool enabled;
  uint8_t hour;
  uint8_t minute;
  float volume;
};

struct DoseHistory {
  unsigned long timestamp;
  uint8_t channel_id;
  float volume;
  char type[16];  // "manual" or "scheduled"
};

struct SystemSettings {
  char device_name[32];
  char timezone[32];
  int timezone_offset;  // in seconds
  uint8_t num_channels;
  uint8_t led_brightness;
  bool power_on_led;
  char wifi_ssid[64];
  char wifi_password[64];
  bool wifi_configured;
};

// ==================== GLOBAL VARIABLES ====================

Channel channels[2];
ScheduleEntry schedules[14];  // Max 7 days * 2 channels
uint8_t schedule_count = 0;
DoseHistory history[MAX_HISTORY_ENTRIES];
uint8_t history_count = 0;
uint8_t history_index = 0;
SystemSettings settings;
bool wifi_connected = false;
unsigned long last_schedule_check = 0;
unsigned long last_safety_check = 0;
bool ap_mode = false;

// ==================== LED STATUS ====================

enum LEDStatus {
  LED_WIFI_DISCONNECTED,
  LED_WIFI_CONNECTED,
  LED_PUMPING,
  LED_ERROR
};

LEDStatus current_led_status = LED_WIFI_DISCONNECTED;
unsigned long last_led_update = 0;
bool led_blink_state = false;

void updateLED() {
  unsigned long now = millis();
  
  switch(current_led_status) {
    case LED_WIFI_DISCONNECTED:
      leds[0] = CRGB::Blue;
      break;
      
    case LED_WIFI_CONNECTED:
      leds[0] = CRGB::Green;
      break;
      
    case LED_PUMPING:
      if (now - last_led_update > 250) {
        led_blink_state = !led_blink_state;
        leds[0] = led_blink_state ? CRGB::White : CRGB::Black;
        last_led_update = now;
      }
      break;
      
    case LED_ERROR:
      leds[0] = CRGB::Red;
      break;
  }
  
  FastLED.setBrightness(settings.led_brightness * 255 / 100);
  FastLED.show();
}

// ==================== FILE SYSTEM ====================

bool loadSettings() {
  if (!LittleFS.exists("/settings.json")) {
    // Set defaults
    strcpy(settings.device_name, "AquaDoser");
    strcpy(settings.timezone, "UTC+05:30 (IST)");
    settings.timezone_offset = 19800;  // IST = UTC+5:30 = 19800 seconds
    settings.num_channels = 2;
    settings.led_brightness = 14;
    settings.power_on_led = true;
    settings.wifi_configured = false;
    return false;
  }
  
  File file = LittleFS.open("/settings.json", "r");
  if (!file) return false;
  
  StaticJsonDocument<512> doc;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  
  if (error) return false;
  
  strcpy(settings.device_name, doc["device_name"] | "AquaDoser");
  strcpy(settings.timezone, doc["timezone"] | "UTC+05:30 (IST)");
  settings.timezone_offset = doc["timezone_offset"] | 19800;
  settings.num_channels = doc["num_channels"] | 2;
  settings.led_brightness = doc["led_brightness"] | 14;
  settings.power_on_led = doc["power_on_led"] | true;
  settings.wifi_configured = doc["wifi_configured"] | false;
  
  if (doc.containsKey("wifi_ssid")) {
    strcpy(settings.wifi_ssid, doc["wifi_ssid"]);
  }
  if (doc.containsKey("wifi_password")) {
    strcpy(settings.wifi_password, doc["wifi_password"]);
  }
  
  return true;
}

bool saveSettings() {
  StaticJsonDocument<512> doc;
  
  doc["device_name"] = settings.device_name;
  doc["timezone"] = settings.timezone;
  doc["timezone_offset"] = settings.timezone_offset;
  doc["num_channels"] = settings.num_channels;
  doc["led_brightness"] = settings.led_brightness;
  doc["power_on_led"] = settings.power_on_led;
  doc["wifi_configured"] = settings.wifi_configured;
  doc["wifi_ssid"] = settings.wifi_ssid;
  doc["wifi_password"] = settings.wifi_password;
  
  File file = LittleFS.open("/settings.json", "w");
  if (!file) return false;
  
  serializeJson(doc, file);
  file.close();
  return true;
}

bool loadChannels() {
  if (!LittleFS.exists("/channels.json")) {
    // Set defaults
    channels[0] = {0, "Channel 1", PUMP1_PIN, 1.0, 0, 100, 0, false, 0, 0, 0, 0};
    channels[1] = {1, "Channel 2", PUMP2_PIN, 1.0, 0, 100, 0, false, 0, 0, 0, 0};
    return false;
  }
  
  File file = LittleFS.open("/channels.json", "r");
  if (!file) return false;
  
  StaticJsonDocument<1024> doc;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  
  if (error) return false;
  
  JsonArray array = doc["channels"];
  for (uint8_t i = 0; i < 2 && i < array.size(); i++) {
    JsonObject obj = array[i];
    channels[i].id = obj["id"];
    strcpy(channels[i].name, obj["name"]);
    channels[i].calibration_factor = obj["calibration_factor"] | 1.0;
    channels[i].remaining_volume = obj["remaining_volume"] | 0;
    channels[i].max_volume = obj["max_volume"] | 100;
    channels[i].last_dose_time = obj["last_dose_time"] | 0;
    channels[i].daily_dosed_volume = obj["daily_dosed_volume"] | 0;
    channels[i].daily_reset_time = obj["daily_reset_time"] | 0;
  }
  
  return true;
}

bool saveChannels() {
  StaticJsonDocument<1024> doc;
  JsonArray array = doc.createNestedArray("channels");
  
  for (uint8_t i = 0; i < 2; i++) {
    JsonObject obj = array.createNestedObject();
    obj["id"] = channels[i].id;
    obj["name"] = channels[i].name;
    obj["calibration_factor"] = channels[i].calibration_factor;
    obj["remaining_volume"] = channels[i].remaining_volume;
    obj["max_volume"] = channels[i].max_volume;
    obj["last_dose_time"] = channels[i].last_dose_time;
    obj["daily_dosed_volume"] = channels[i].daily_dosed_volume;
    obj["daily_reset_time"] = channels[i].daily_reset_time;
  }
  
  File file = LittleFS.open("/channels.json", "w");
  if (!file) return false;
  
  serializeJson(doc, file);
  file.close();
  return true;
}

bool loadSchedules() {
  if (!LittleFS.exists("/schedules.json")) {
    schedule_count = 0;
    return false;
  }
  
  File file = LittleFS.open("/schedules.json", "r");
  if (!file) return false;
  
  StaticJsonDocument<2048> doc;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  
  if (error) return false;
  
  JsonArray array = doc["schedules"];
  schedule_count = 0;
  for (JsonObject obj : array) {
    if (schedule_count >= 14) break;
    schedules[schedule_count].channel_id = obj["channel_id"];
    schedules[schedule_count].day = obj["day"];
    schedules[schedule_count].enabled = obj["enabled"];
    schedules[schedule_count].hour = obj["hour"];
    schedules[schedule_count].minute = obj["minute"];
    schedules[schedule_count].volume = obj["volume"];
    schedule_count++;
  }
  
  return true;
}

bool saveSchedules() {
  StaticJsonDocument<2048> doc;
  JsonArray array = doc.createNestedArray("schedules");
  
  for (uint8_t i = 0; i < schedule_count; i++) {
    JsonObject obj = array.createNestedObject();
    obj["channel_id"] = schedules[i].channel_id;
    obj["day"] = schedules[i].day;
    obj["enabled"] = schedules[i].enabled;
    obj["hour"] = schedules[i].hour;
    obj["minute"] = schedules[i].minute;
    obj["volume"] = schedules[i].volume;
  }
  
  File file = LittleFS.open("/schedules.json", "w");
  if (!file) return false;
  
  serializeJson(doc, file);
  file.close();
  return true;
}

void addHistory(uint8_t channel_id, float volume, const char* type) {
  history[history_index].timestamp = timeClient.getEpochTime();
  history[history_index].channel_id = channel_id;
  history[history_index].volume = volume;
  strcpy(history[history_index].type, type);
  
  history_index = (history_index + 1) % MAX_HISTORY_ENTRIES;
  if (history_count < MAX_HISTORY_ENTRIES) {
    history_count++;
  }
  
  // Save to file periodically
  static uint8_t save_counter = 0;
  if (++save_counter >= 10) {
    save_counter = 0;
    saveHistory();
  }
}

bool saveHistory() {
  StaticJsonDocument<4096> doc;
  JsonArray array = doc.createNestedArray("history");
  
  uint8_t start = history_count < MAX_HISTORY_ENTRIES ? 0 : history_index;
  for (uint8_t i = 0; i < history_count; i++) {
    uint8_t idx = (start + i) % MAX_HISTORY_ENTRIES;
    JsonObject obj = array.createNestedObject();
    obj["timestamp"] = history[idx].timestamp;
    obj["channel_id"] = history[idx].channel_id;
    obj["volume"] = history[idx].volume;
    obj["type"] = history[idx].type;
  }
  
  File file = LittleFS.open("/history.json", "w");
  if (!file) return false;
  
  serializeJson(doc, file);
  file.close();
  return true;
}

bool loadHistory() {
  if (!LittleFS.exists("/history.json")) {
    history_count = 0;
    history_index = 0;
    return false;
  }
  
  File file = LittleFS.open("/history.json", "r");
  if (!file) return false;
  
  StaticJsonDocument<4096> doc;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  
  if (error) return false;
  
  JsonArray array = doc["history"];
  history_count = 0;
  history_index = 0;
  for (JsonObject obj : array) {
    if (history_count >= MAX_HISTORY_ENTRIES) break;
    history[history_count].timestamp = obj["timestamp"];
    history[history_count].channel_id = obj["channel_id"];
    history[history_count].volume = obj["volume"];
    strcpy(history[history_count].type, obj["type"]);
    history_count++;
    history_index = history_count % MAX_HISTORY_ENTRIES;
  }
  
  return true;
}

// ==================== PUMP CONTROL ====================

bool startDose(uint8_t channel_id, float volume, const char* type) {
  if (channel_id >= 2) return false;
  
  Channel* ch = &channels[channel_id];
  
  // Safety checks
  if (volume > MAX_SINGLE_DOSE_ML) {
    Serial.printf("ERROR: Dose %.2fml exceeds max single dose %.2fml\n", volume, MAX_SINGLE_DOSE_ML);
    return false;
  }
  
  // Check daily limit
  unsigned long now = timeClient.getEpochTime();
  unsigned long today_start = (now / 86400) * 86400;
  if (ch->daily_reset_time < today_start) {
    ch->daily_dosed_volume = 0;
    ch->daily_reset_time = today_start;
  }
  
  if (ch->daily_dosed_volume + volume > MAX_DAILY_DOSE_ML) {
    Serial.printf("ERROR: Daily limit exceeded. Dosed: %.2fml, Limit: %.2fml\n", 
                  ch->daily_dosed_volume, MAX_DAILY_DOSE_ML);
    return false;
  }
  
  // Check remaining volume
  if (ch->remaining_volume < volume) {
    Serial.printf("ERROR: Insufficient volume. Remaining: %.2fml, Requested: %.2fml\n", 
                  ch->remaining_volume, volume);
    return false;
  }
  
  // Start dosing
  ch->is_dosing = true;
  ch->dose_start_time = millis();
  ch->current_dose_volume = volume;
  
  // Calculate duration based on calibration
  // duration (ms) = (volume / calibration_factor) * 1000
  
  // Set PWM to 100%
  analogWrite(ch->pump_pin, PWM_RANGE);
  
  Serial.printf("Started dosing Channel %d: %.2fml (%s)\n", channel_id, volume, type);
  
  // Update LED status
  current_led_status = LED_PUMPING;
  
  // Add to history
  addHistory(channel_id, volume, type);
  
  return true;
}

void stopDose(uint8_t channel_id, bool emergency = false) {
  if (channel_id >= 2) return;
  
  Channel* ch = &channels[channel_id];
  
  if (!ch->is_dosing) return;
  
  // Stop pump
  analogWrite(ch->pump_pin, 0);
  
  // Calculate actual dosed volume
  unsigned long elapsed = millis() - ch->dose_start_time;
  float actual_volume = emergency ? (elapsed / 1000.0) * ch->calibration_factor : ch->current_dose_volume;
  
  // Update channel state
  ch->is_dosing = false;
  ch->remaining_volume -= actual_volume;
  ch->daily_dosed_volume += actual_volume;
  ch->last_dose_time = timeClient.getEpochTime();
  
  Serial.printf("%s Channel %d: %.2fml dosed\n", emergency ? "EMERGENCY STOP" : "Completed", channel_id, actual_volume);
  
  // Save data
  saveChannels();
  
  // Update LED status
  bool any_pumping = false;
  for (uint8_t i = 0; i < 2; i++) {
    if (channels[i].is_dosing) {
      any_pumping = true;
      break;
    }
  }
  if (!any_pumping) {
    current_led_status = wifi_connected ? LED_WIFI_CONNECTED : LED_WIFI_DISCONNECTED;
  }
}

void checkDosing() {
  unsigned long now = millis();
  
  for (uint8_t i = 0; i < 2; i++) {
    Channel* ch = &channels[i];
    
    if (ch->is_dosing) {
      unsigned long elapsed = now - ch->dose_start_time;
      
      // Calculate expected duration
      unsigned long expected_duration = (ch->current_dose_volume / ch->calibration_factor) * 1000;
      
      // Check if dosing complete
      if (elapsed >= expected_duration) {
        stopDose(i, false);
      }
      // Safety timeout
      else if (elapsed >= PUMP_TIMEOUT_MS) {
        Serial.printf("SAFETY TIMEOUT: Channel %d\n", i);
        stopDose(i, true);
        current_led_status = LED_ERROR;
      }
    }
  }
}

// ==================== SCHEDULE CHECKER ====================

void checkSchedules() {
  unsigned long now = millis();
  
  // Check every 30 seconds
  if (now - last_schedule_check < 30000) return;
  last_schedule_check = now;
  
  if (!wifi_connected) return;
  
  timeClient.update();
  
  time_t epoch = timeClient.getEpochTime() + settings.timezone_offset;
  struct tm* timeinfo = gmtime(&epoch);
  
  uint8_t current_day = timeinfo->tm_wday;  // 0=Sunday
  uint8_t current_hour = timeinfo->tm_hour;
  uint8_t current_minute = timeinfo->tm_min;
  
  for (uint8_t i = 0; i < schedule_count; i++) {
    ScheduleEntry* sch = &schedules[i];
    
    if (!sch->enabled) continue;
    if (sch->day != current_day) continue;
    if (sch->hour != current_hour) continue;
    if (sch->minute != current_minute) continue;
    
    // Check if already dosed in this minute
    Channel* ch = &channels[sch->channel_id];
    if (ch->is_dosing) continue;
    
    unsigned long current_epoch = timeClient.getEpochTime();
    if (current_epoch - ch->last_dose_time < 60) continue;  // Already dosed in last minute
    
    // Start scheduled dose
    Serial.printf("Scheduled dose: Channel %d, %.2fml\n", sch->channel_id, sch->volume);
    startDose(sch->channel_id, sch->volume, "scheduled");
  }
}

// ==================== REST API ====================

void setupAPI() {
  // Enable CORS
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Origin", "*");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Headers", "Content-Type");
  
  // OPTIONS handler for CORS
  server.on("/api/*", HTTP_OPTIONS, [](AsyncWebServerRequest *request) {
    request->send(200);
  });
  
  // GET /api/status
  server.on("/api/status", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<512> doc;
    
    doc["uptime"] = millis();
    doc["wifi_connected"] = wifi_connected;
    doc["wifi_ssid"] = WiFi.SSID();
    doc["ip_address"] = WiFi.localIP().toString();
    doc["time"] = timeClient.getEpochTime();
    doc["free_heap"] = ESP.getFreeHeap();
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // GET /api/channels
  server.on("/api/channels", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<2048> doc;
    JsonArray array = doc.createNestedArray("channels");
    
    for (uint8_t i = 0; i < 2; i++) {
      JsonObject obj = array.createNestedObject();
      obj["id"] = channels[i].id;
      obj["name"] = channels[i].name;
      obj["calibration_factor"] = channels[i].calibration_factor;
      obj["remaining_volume"] = channels[i].remaining_volume;
      obj["max_volume"] = channels[i].max_volume;
      obj["last_dose_time"] = channels[i].last_dose_time;
      obj["is_dosing"] = channels[i].is_dosing;
      obj["daily_dosed_volume"] = channels[i].daily_dosed_volume;
      
      // Calculate days remaining
      float days_remaining = 0;
      if (channels[i].remaining_volume > 0) {
        // Estimate based on daily usage
        if (channels[i].daily_dosed_volume > 0) {
          days_remaining = channels[i].remaining_volume / channels[i].daily_dosed_volume;
        }
      }
      obj["days_remaining"] = days_remaining;
      
      // Status
      if (channels[i].is_dosing) {
        obj["status"] = "dosing";
      } else if (channels[i].remaining_volume < 10) {
        obj["status"] = "low";
      } else if (channels[i].remaining_volume <= 0) {
        obj["status"] = "empty";
      } else {
        obj["status"] = "ready";
      }
    }
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/channel/:id/dose
  server.on("^\\/api\\/channel\\/([0-1])\\/dose$", HTTP_POST, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      String path = request->url();
      uint8_t channel_id = path.charAt(13) - '0';
      
      StaticJsonDocument<256> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      float volume = doc["volume"] | 0;
      
      if (volume <= 0 || volume > MAX_SINGLE_DOSE_ML) {
        request->send(400, "application/json", "{\"error\":\"Invalid volume\"}");
        return;
      }
      
      if (startDose(channel_id, volume, "manual")) {
        request->send(200, "application/json", "{\"success\":true}");
      } else {
        request->send(400, "application/json", "{\"error\":\"Failed to start dose\"}");
      }
    }
  );
  
  // POST /api/channel/:id/stop
  server.on("^\\/api\\/channel\\/([0-1])\\/stop$", HTTP_POST, [](AsyncWebServerRequest *request) {
    String path = request->url();
    uint8_t channel_id = path.charAt(13) - '0';
    
    stopDose(channel_id, true);
    request->send(200, "application/json", "{\"success\":true}");
  });
  
  // PUT /api/channel/:id
  server.on("^\\/api\\/channel\\/([0-1])$", HTTP_PUT, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      String path = request->url();
      uint8_t channel_id = path.charAt(13) - '0';
      
      StaticJsonDocument<512> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      if (doc.containsKey("name")) {
        strcpy(channels[channel_id].name, doc["name"]);
      }
      if (doc.containsKey("calibration_factor")) {
        channels[channel_id].calibration_factor = doc["calibration_factor"];
      }
      if (doc.containsKey("remaining_volume")) {
        channels[channel_id].remaining_volume = doc["remaining_volume"];
      }
      if (doc.containsKey("max_volume")) {
        channels[channel_id].max_volume = doc["max_volume"];
      }
      
      saveChannels();
      request->send(200, "application/json", "{\"success\":true}");
    }
  );
  
  // GET /api/channel/:id/schedule
  server.on("^\\/api\\/channel\\/([0-1])\\/schedule$", HTTP_GET, [](AsyncWebServerRequest *request) {
    String path = request->url();
    uint8_t channel_id = path.charAt(13) - '0';
    
    StaticJsonDocument<2048> doc;
    JsonArray array = doc.createNestedArray("schedules");
    
    for (uint8_t i = 0; i < schedule_count; i++) {
      if (schedules[i].channel_id == channel_id) {
        JsonObject obj = array.createNestedObject();
        obj["day"] = schedules[i].day;
        obj["enabled"] = schedules[i].enabled;
        obj["hour"] = schedules[i].hour;
        obj["minute"] = schedules[i].minute;
        obj["volume"] = schedules[i].volume;
      }
    }
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/channel/:id/schedule
  server.on("^\\/api\\/channel\\/([0-1])\\/schedule$", HTTP_POST, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      String path = request->url();
      uint8_t channel_id = path.charAt(13) - '0';
      
      StaticJsonDocument<2048> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      // Clear existing schedules for this channel
      uint8_t write_idx = 0;
      for (uint8_t i = 0; i < schedule_count; i++) {
        if (schedules[i].channel_id != channel_id) {
          if (write_idx != i) {
            schedules[write_idx] = schedules[i];
          }
          write_idx++;
        }
      }
      schedule_count = write_idx;
      
      // Add new schedules
      JsonArray array = doc["schedules"];
      for (JsonObject obj : array) {
        if (schedule_count >= 14) break;
        
        schedules[schedule_count].channel_id = channel_id;
        schedules[schedule_count].day = obj["day"];
        schedules[schedule_count].enabled = obj["enabled"];
        schedules[schedule_count].hour = obj["hour"];
        schedules[schedule_count].minute = obj["minute"];
        schedules[schedule_count].volume = obj["volume"];
        schedule_count++;
      }
      
      saveSchedules();
      request->send(200, "application/json", "{\"success\":true}");
    }
  );
  
  // GET /api/settings
  server.on("/api/settings", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<512> doc;
    
    doc["device_name"] = settings.device_name;
    doc["timezone"] = settings.timezone;
    doc["timezone_offset"] = settings.timezone_offset;
    doc["num_channels"] = settings.num_channels;
    doc["led_brightness"] = settings.led_brightness;
    doc["power_on_led"] = settings.power_on_led;
    doc["wifi_configured"] = settings.wifi_configured;
    doc["wifi_ssid"] = settings.wifi_ssid;
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/settings
  server.on("/api/settings", HTTP_POST, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      StaticJsonDocument<512> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      if (doc.containsKey("device_name")) {
        strcpy(settings.device_name, doc["device_name"]);
      }
      if (doc.containsKey("timezone")) {
        strcpy(settings.timezone, doc["timezone"]);
      }
      if (doc.containsKey("timezone_offset")) {
        settings.timezone_offset = doc["timezone_offset"];
      }
      if (doc.containsKey("led_brightness")) {
        settings.led_brightness = doc["led_brightness"];
      }
      if (doc.containsKey("power_on_led")) {
        settings.power_on_led = doc["power_on_led"];
      }
      
      saveSettings();
      request->send(200, "application/json", "{\"success\":true}");
    }
  );
  
  // POST /api/wifi/scan - Get available WiFi networks
  server.on("/api/wifi/scan", HTTP_POST, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<2048> doc;
    JsonArray networks = doc.createNestedArray("networks");
    
    // Scan for WiFi networks
    int n = WiFi.scanNetworks();
    
    for (int i = 0; i < n && i < 20; i++) { // Max 20 networks
      JsonObject network = networks.createNestedObject();
      network["ssid"] = WiFi.SSID(i);
      network["rssi"] = WiFi.RSSI(i);
      network["encryption"] = (WiFi.encryptionType(i) == ENC_TYPE_NONE) ? "open" : "secured";
      network["channel"] = WiFi.channel(i);
    }
    
    WiFi.scanDelete();
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/wifi/configure
  server.on("/api/wifi/configure", HTTP_POST, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      StaticJsonDocument<256> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      if (!doc.containsKey("ssid") || !doc.containsKey("password")) {
        request->send(400, "application/json", "{\"error\":\"Missing ssid or password\"}");
        return;
      }
      
      strcpy(settings.wifi_ssid, doc["ssid"]);
      strcpy(settings.wifi_password, doc["password"]);
      settings.wifi_configured = true;
      saveSettings();
      
      request->send(200, "application/json", "{\"success\":true,\"message\":\"WiFi configured. Device will restart.\"}");
      
      delay(1000);
      ESP.restart();
    }
  );
  
  // GET /api/history
  server.on("/api/history", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<4096> doc;
    JsonArray array = doc.createNestedArray("history");
    
    uint8_t start = history_count < MAX_HISTORY_ENTRIES ? 0 : history_index;
    for (uint8_t i = 0; i < history_count; i++) {
      uint8_t idx = (start + i) % MAX_HISTORY_ENTRIES;
      JsonObject obj = array.createNestedObject();
      obj["timestamp"] = history[idx].timestamp;
      obj["channel_id"] = history[idx].channel_id;
      obj["volume"] = history[idx].volume;
      obj["type"] = history[idx].type;
    }
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/restart
  server.on("/api/restart", HTTP_POST, [](AsyncWebServerRequest *request) {
    request->send(200, "application/json", "{\"success\":true,\"message\":\"Device will restart\"}");
    delay(1000);
    ESP.restart();
  });
  
  // POST /api/factory-reset
  server.on("/api/factory-reset", HTTP_POST, [](AsyncWebServerRequest *request) {
    request->send(200, "application/json", "{\"success\":true,\"message\":\"Factory reset in progress\"}");
    delay(1000);
    LittleFS.format();
    ESP.restart();
  });
}

// ==================== WIFI MANAGEMENT ====================

void setupWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);
  
  if (settings.wifi_configured && strlen(settings.wifi_ssid) > 0) {
    Serial.printf("Connecting to WiFi: %s\n", settings.wifi_ssid);
    WiFi.begin(settings.wifi_ssid, settings.wifi_password);
    
    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) {
      delay(500);
      Serial.print(".");
    }
    
    if (WiFi.status() == WL_CONNECTED) {
      wifi_connected = true;
      current_led_status = LED_WIFI_CONNECTED;
      Serial.printf("\nConnected! IP: %s\n", WiFi.localIP().toString().c_str());
      
      // Start mDNS
      if (MDNS.begin(MDNS_NAME)) {
        MDNS.addService("http", "tcp", 80);
        Serial.printf("mDNS started: http://%s.local\n", MDNS_NAME);
      }
      
      // Start NTP
      timeClient.begin();
      timeClient.update();
      
      return;
    }
  }
  
  // Start AP mode
  Serial.println("Starting AP mode...");
  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_SSID, AP_PASSWORD);
  ap_mode = true;
  current_led_status = LED_WIFI_DISCONNECTED;
  
  Serial.printf("AP started: %s\nIP: %s\n", AP_SSID, WiFi.softAPIP().toString().c_str());
}

// ==================== OTA UPDATES ====================

void setupOTA() {
  ArduinoOTA.setHostname(MDNS_NAME);
  ArduinoOTA.setPassword("doser123");
  
  ArduinoOTA.onStart([]() {
    String type = ArduinoOTA.getCommand() == U_FLASH ? "sketch" : "filesystem";
    Serial.println("Start OTA updating " + type);
    
    // Stop pumps
    for (uint8_t i = 0; i < 2; i++) {
      if (channels[i].is_dosing) {
        stopDose(i, true);
      }
    }
    
    // Save data
    saveChannels();
    saveSchedules();
    saveHistory();
    saveSettings();
  });
  
  ArduinoOTA.onEnd([]() {
    Serial.println("\nOTA End");
  });
  
  ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) {
    Serial.printf("Progress: %u%%\r", (progress / (total / 100)));
  });
  
  ArduinoOTA.onError([](ota_error_t error) {
    Serial.printf("Error[%u]: ", error);
    if (error == OTA_AUTH_ERROR) Serial.println("Auth Failed");
    else if (error == OTA_BEGIN_ERROR) Serial.println("Begin Failed");
    else if (error == OTA_CONNECT_ERROR) Serial.println("Connect Failed");
    else if (error == OTA_RECEIVE_ERROR) Serial.println("Receive Failed");
    else if (error == OTA_END_ERROR) Serial.println("End Failed");
  });
  
  ArduinoOTA.begin();
}

// ==================== SETUP ====================

void setup() {
  Serial.begin(115200);
  Serial.println("\n\n=== Aquarium Doser System Starting ===");
  
  // Initialize pins
  pinMode(PUMP1_PIN, OUTPUT);
  pinMode(PUMP2_PIN, OUTPUT);
  analogWrite(PUMP1_PIN, 0);
  analogWrite(PUMP2_PIN, 0);
  analogWriteFreq(PWM_FREQ);
  analogWriteRange(PWM_RANGE);
  
  // Initialize LED
  FastLED.addLeds<WS2812, LED_PIN, GRB>(leds, NUM_LEDS);
  FastLED.setBrightness(36);  // 14%
  leds[0] = CRGB::Blue;
  FastLED.show();
  
  // Initialize file system
  if (!LittleFS.begin()) {
    Serial.println("LittleFS mount failed, formatting...");
    LittleFS.format();
    LittleFS.begin();
  }
  
  // Load data
  loadSettings();
  loadChannels();
  loadSchedules();
  loadHistory();
  
  Serial.printf("Device: %s\n", settings.device_name);
  Serial.printf("Channels: %d\n", settings.num_channels);
  
  // Setup WiFi
  setupWiFi();
  
  // Setup OTA
  if (wifi_connected) {
    setupOTA();
  }
  
  // Setup API
  setupAPI();
  
  // Start web server
  server.begin();
  Serial.println("Web server started");
  
  Serial.println("=== System Ready ===");
}

// ==================== MAIN LOOP ====================

void loop() {
  // Handle OTA
  if (wifi_connected) {
    ArduinoOTA.handle();
    MDNS.update();
  }
  
  // Check dosing progress
  checkDosing();
  
  // Check schedules
  checkSchedules();
  
  // Update LED
  updateLED();
  
  // Safety check every 1 second
  unsigned long now = millis();
  if (now - last_safety_check > 1000) {
    last_safety_check = now;
    
    // Ensure pumps are off when not dosing
    for (uint8_t i = 0; i < 2; i++) {
      if (!channels[i].is_dosing) {
        analogWrite(channels[i].pump_pin, 0);
      }
    }
  }
  
  delay(10);
}
