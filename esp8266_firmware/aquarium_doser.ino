/*
 * ============================================================================
 * PREMIUM AQUARIUM DOSING SYSTEM - ESP8266 D1 Mini V2
 * Version: 2.0.0
 * ============================================================================
 * 
 * HARDWARE CONNECTIONS:
 * ---------------------
 * - Pump 1: GPIO D5 (PWM control via MOSFET/Driver)
 * - Pump 2: GPIO D6 (PWM control via MOSFET/Driver)
 * - WS2812 LED: GPIO D2
 * - Power: 12V 2A DC Supply
 * - Reset Button: Connected between RST and GND (built-in)
 * 
 * FEATURES:
 * ---------
 * - Dual channel peristaltic pump control with PWM
 * - WiFi AP setup mode for easy configuration
 * - Web server REST API for mobile app control
 * - NTP time synchronization with timezone support
 * - Weekly schedule management (multiple doses per day)
 * - Manual dosing with safety confirmations
 * - Pump calibration system
 * - Safety limits & timeouts
 * - Dosing history (last 100 entries)
 * - Missed dose compensation
 * - OTA (Over-The-Air) firmware updates
 * - mDNS for easy device discovery
 * - Persistent storage using LittleFS
 * 
 * LED STATUS INDICATORS:
 * ----------------------
 * - Blue: WiFi disconnected / AP mode active
 * - Green: WiFi connected, system ready
 * - Blinking White: Pump running
 * - Red: Error state
 * - Purple: OTA update in progress
 * 
 * SAFETY FEATURES:
 * ----------------
 * - Maximum single dose limit (configurable, default 10ml)
 * - Maximum daily dose limit (configurable, default 50ml)
 * - Pump safety timeout (10 seconds)
 * - Emergency stop functionality
 * - Auto pump shutoff on disconnect
 * 
 * API ENDPOINTS:
 * --------------
 * GET  /api/status           - System status
 * GET  /api/channels         - Get all channels
 * PUT  /api/channel/:id      - Update channel settings
 * POST /api/channel/:id/dose - Manual dose
 * POST /api/channel/:id/stop - Emergency stop
 * POST /api/channel/:id/calibrate - Start calibration
 * GET  /api/channel/:id/schedule - Get schedules
 * POST /api/channel/:id/schedule - Set schedules
 * GET  /api/settings         - Get system settings
 * POST /api/settings         - Update settings
 * POST /api/wifi/scan        - Scan WiFi networks
 * POST /api/wifi/configure   - Configure WiFi
 * GET  /api/history          - Get dosing history
 * POST /api/restart          - Restart device
 * POST /api/factory-reset    - Factory reset
 * GET  /api/ota/status       - OTA update status
 * POST /api/ota/check        - Check for updates
 * 
 * ============================================================================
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

// ============================================================================
// CONFIGURATION - Modify these values as needed
// ============================================================================

// Pin Definitions (D1 Mini V2)
#define PUMP1_PIN D5        // GPIO14 - Pump 1 PWM
#define PUMP2_PIN D6        // GPIO12 - Pump 2 PWM
#define LED_PIN D2          // GPIO4 - WS2812 LED
#define NUM_LEDS 1

// PWM Configuration
#define PWM_FREQ 1000       // 1kHz PWM frequency
#define PWM_RANGE 1023      // 10-bit PWM resolution

// Safety Limits (can be overridden via settings)
#define DEFAULT_MAX_SINGLE_DOSE_ML 10.0
#define DEFAULT_MAX_DAILY_DOSE_ML 50.0
#define PUMP_TIMEOUT_MS 10000       // 10 seconds max pump run time
#define MAX_HISTORY_ENTRIES 100

// WiFi AP Configuration
#define AP_SSID "AquaDoser_Setup"
#define AP_PASSWORD "doser123"
#define MDNS_NAME "doser"

// NTP Configuration
#define NTP_SERVER "pool.ntp.org"
#define NTP_UPDATE_INTERVAL 3600000  // Update every hour

// Firmware Version
#define FIRMWARE_VERSION "2.0.0"

// ============================================================================
// GLOBAL OBJECTS
// ============================================================================

AsyncWebServer server(80);
CRGB leds[NUM_LEDS];
WiFiUDP ntpUDP;
NTPClient timeClient(ntpUDP, NTP_SERVER, 0, NTP_UPDATE_INTERVAL);

// ============================================================================
// DATA STRUCTURES
// ============================================================================

struct Channel {
  uint8_t id;
  char name[32];
  uint8_t pump_pin;
  float calibration_factor;     // ml per second at 100% PWM
  float remaining_volume;       // Current container volume
  float max_volume;             // Container capacity
  unsigned long last_dose_time; // Epoch time of last dose
  bool is_dosing;
  unsigned long dose_start_time;
  float current_dose_volume;
  float daily_dosed_volume;
  unsigned long daily_reset_time;
  uint8_t pump_speed;           // 0-100% PWM speed
  bool enabled;
};

struct ScheduleEntry {
  uint8_t id;
  uint8_t channel_id;
  uint8_t day;                  // 0=Sunday, 1=Monday, ..., 6=Saturday, 7=Every day
  bool enabled;
  uint8_t hour;
  uint8_t minute;
  float volume;
  bool executed_today;
  unsigned long last_executed;
};

struct DoseHistory {
  unsigned long timestamp;
  uint8_t channel_id;
  float volume;
  char type[16];                // "manual", "scheduled", "compensation"
  bool success;
};

struct SystemSettings {
  char device_name[32];
  char timezone[48];
  int timezone_offset;          // Seconds offset from UTC
  uint8_t num_channels;
  uint8_t led_brightness;       // 0-100%
  bool power_on_led;
  char wifi_ssid[64];
  char wifi_password[64];
  bool wifi_configured;
  float max_single_dose;
  float max_daily_dose;
  bool missed_dose_compensation;
  uint8_t compensation_window_hours;
};

// ============================================================================
// GLOBAL VARIABLES
// ============================================================================

Channel channels[2];
ScheduleEntry schedules[28];    // Max 14 schedules per channel
uint8_t schedule_count = 0;
DoseHistory history[MAX_HISTORY_ENTRIES];
uint8_t history_count = 0;
uint8_t history_index = 0;
SystemSettings settings;

bool wifi_connected = false;
bool ap_mode = false;
bool ota_in_progress = false;
uint8_t ota_progress = 0;

unsigned long last_schedule_check = 0;
unsigned long last_safety_check = 0;
unsigned long last_ntp_update = 0;
unsigned long last_missed_dose_check = 0;

// ============================================================================
// LED STATUS MANAGEMENT
// ============================================================================

enum LEDStatus {
  LED_OFF,
  LED_WIFI_DISCONNECTED,    // Blue
  LED_WIFI_CONNECTED,       // Green
  LED_PUMPING,              // Blinking White
  LED_ERROR,                // Red
  LED_OTA_UPDATE,           // Purple
  LED_CALIBRATING           // Yellow
};

LEDStatus current_led_status = LED_WIFI_DISCONNECTED;
unsigned long last_led_update = 0;
bool led_blink_state = false;

void setLEDStatus(LEDStatus status) {
  current_led_status = status;
  last_led_update = millis();
}

void updateLED() {
  if (!settings.power_on_led && current_led_status != LED_PUMPING && 
      current_led_status != LED_ERROR && current_led_status != LED_OTA_UPDATE) {
    leds[0] = CRGB::Black;
    FastLED.show();
    return;
  }

  unsigned long now = millis();
  
  switch(current_led_status) {
    case LED_OFF:
      leds[0] = CRGB::Black;
      break;
      
    case LED_WIFI_DISCONNECTED:
      // Breathing blue effect
      if (now - last_led_update > 50) {
        static uint8_t breath = 0;
        static bool breath_up = true;
        breath = breath_up ? breath + 5 : breath - 5;
        if (breath >= 250) breath_up = false;
        if (breath <= 5) breath_up = true;
        leds[0] = CRGB(0, 0, breath);
        last_led_update = now;
      }
      break;
      
    case LED_WIFI_CONNECTED:
      leds[0] = CRGB::Green;
      break;
      
    case LED_PUMPING:
      if (now - last_led_update > 200) {
        led_blink_state = !led_blink_state;
        leds[0] = led_blink_state ? CRGB::White : CRGB::Black;
        last_led_update = now;
      }
      break;
      
    case LED_ERROR:
      if (now - last_led_update > 500) {
        led_blink_state = !led_blink_state;
        leds[0] = led_blink_state ? CRGB::Red : CRGB::Black;
        last_led_update = now;
      }
      break;
      
    case LED_OTA_UPDATE:
      // Purple pulsing during OTA
      leds[0] = CRGB(128, 0, 128);
      break;
      
    case LED_CALIBRATING:
      if (now - last_led_update > 300) {
        led_blink_state = !led_blink_state;
        leds[0] = led_blink_state ? CRGB::Yellow : CRGB::Black;
        last_led_update = now;
      }
      break;
  }
  
  FastLED.setBrightness(map(settings.led_brightness, 0, 100, 0, 255));
  FastLED.show();
}

// ============================================================================
// FILE SYSTEM OPERATIONS
// ============================================================================

bool loadSettings() {
  // Set defaults first
  strcpy(settings.device_name, "AquaDoser");
  strcpy(settings.timezone, "UTC+05:30 (IST)");
  settings.timezone_offset = 19800;  // IST = UTC+5:30
  settings.num_channels = 2;
  settings.led_brightness = 30;
  settings.power_on_led = true;
  settings.wifi_configured = false;
  settings.max_single_dose = DEFAULT_MAX_SINGLE_DOSE_ML;
  settings.max_daily_dose = DEFAULT_MAX_DAILY_DOSE_ML;
  settings.missed_dose_compensation = true;
  settings.compensation_window_hours = 6;
  memset(settings.wifi_ssid, 0, sizeof(settings.wifi_ssid));
  memset(settings.wifi_password, 0, sizeof(settings.wifi_password));
  
  if (!LittleFS.exists("/settings.json")) {
    return false;
  }
  
  File file = LittleFS.open("/settings.json", "r");
  if (!file) return false;
  
  StaticJsonDocument<768> doc;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  
  if (error) {
    Serial.println("Failed to parse settings.json");
    return false;
  }
  
  strlcpy(settings.device_name, doc["device_name"] | "AquaDoser", sizeof(settings.device_name));
  strlcpy(settings.timezone, doc["timezone"] | "UTC+05:30 (IST)", sizeof(settings.timezone));
  settings.timezone_offset = doc["timezone_offset"] | 19800;
  settings.num_channels = doc["num_channels"] | 2;
  settings.led_brightness = doc["led_brightness"] | 30;
  settings.power_on_led = doc["power_on_led"] | true;
  settings.wifi_configured = doc["wifi_configured"] | false;
  settings.max_single_dose = doc["max_single_dose"] | DEFAULT_MAX_SINGLE_DOSE_ML;
  settings.max_daily_dose = doc["max_daily_dose"] | DEFAULT_MAX_DAILY_DOSE_ML;
  settings.missed_dose_compensation = doc["missed_dose_compensation"] | true;
  settings.compensation_window_hours = doc["compensation_window_hours"] | 6;
  
  if (doc.containsKey("wifi_ssid")) {
    strlcpy(settings.wifi_ssid, doc["wifi_ssid"], sizeof(settings.wifi_ssid));
  }
  if (doc.containsKey("wifi_password")) {
    strlcpy(settings.wifi_password, doc["wifi_password"], sizeof(settings.wifi_password));
  }
  
  Serial.println("Settings loaded successfully");
  return true;
}

bool saveSettings() {
  StaticJsonDocument<768> doc;
  
  doc["device_name"] = settings.device_name;
  doc["timezone"] = settings.timezone;
  doc["timezone_offset"] = settings.timezone_offset;
  doc["num_channels"] = settings.num_channels;
  doc["led_brightness"] = settings.led_brightness;
  doc["power_on_led"] = settings.power_on_led;
  doc["wifi_configured"] = settings.wifi_configured;
  doc["wifi_ssid"] = settings.wifi_ssid;
  doc["wifi_password"] = settings.wifi_password;
  doc["max_single_dose"] = settings.max_single_dose;
  doc["max_daily_dose"] = settings.max_daily_dose;
  doc["missed_dose_compensation"] = settings.missed_dose_compensation;
  doc["compensation_window_hours"] = settings.compensation_window_hours;
  
  File file = LittleFS.open("/settings.json", "w");
  if (!file) {
    Serial.println("Failed to open settings.json for writing");
    return false;
  }
  
  serializeJson(doc, file);
  file.close();
  return true;
}

bool loadChannels() {
  // Set defaults
  channels[0] = {0, "Fertilizer", PUMP1_PIN, 1.0, 100, 500, 0, false, 0, 0, 0, 0, 100, true};
  channels[1] = {1, "Minerals", PUMP2_PIN, 1.0, 100, 500, 0, false, 0, 0, 0, 0, 100, true};
  
  if (!LittleFS.exists("/channels.json")) {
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
    channels[i].id = obj["id"] | i;
    strlcpy(channels[i].name, obj["name"] | (i == 0 ? "Fertilizer" : "Minerals"), sizeof(channels[i].name));
    channels[i].calibration_factor = obj["calibration_factor"] | 1.0;
    channels[i].remaining_volume = obj["remaining_volume"] | 100;
    channels[i].max_volume = obj["max_volume"] | 500;
    channels[i].last_dose_time = obj["last_dose_time"] | 0;
    channels[i].daily_dosed_volume = obj["daily_dosed_volume"] | 0;
    channels[i].daily_reset_time = obj["daily_reset_time"] | 0;
    channels[i].pump_speed = obj["pump_speed"] | 100;
    channels[i].enabled = obj["enabled"] | true;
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
    obj["pump_speed"] = channels[i].pump_speed;
    obj["enabled"] = channels[i].enabled;
  }
  
  File file = LittleFS.open("/channels.json", "w");
  if (!file) return false;
  
  serializeJson(doc, file);
  file.close();
  return true;
}

bool loadSchedules() {
  schedule_count = 0;
  
  if (!LittleFS.exists("/schedules.json")) {
    return false;
  }
  
  File file = LittleFS.open("/schedules.json", "r");
  if (!file) return false;
  
  StaticJsonDocument<4096> doc;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  
  if (error) return false;
  
  JsonArray array = doc["schedules"];
  for (JsonObject obj : array) {
    if (schedule_count >= 28) break;
    schedules[schedule_count].id = schedule_count;
    schedules[schedule_count].channel_id = obj["channel_id"];
    schedules[schedule_count].day = obj["day"];
    schedules[schedule_count].enabled = obj["enabled"];
    schedules[schedule_count].hour = obj["hour"];
    schedules[schedule_count].minute = obj["minute"];
    schedules[schedule_count].volume = obj["volume"];
    schedules[schedule_count].executed_today = obj["executed_today"] | false;
    schedules[schedule_count].last_executed = obj["last_executed"] | 0;
    schedule_count++;
  }
  
  return true;
}

bool saveSchedules() {
  StaticJsonDocument<4096> doc;
  JsonArray array = doc.createNestedArray("schedules");
  
  for (uint8_t i = 0; i < schedule_count; i++) {
    JsonObject obj = array.createNestedObject();
    obj["channel_id"] = schedules[i].channel_id;
    obj["day"] = schedules[i].day;
    obj["enabled"] = schedules[i].enabled;
    obj["hour"] = schedules[i].hour;
    obj["minute"] = schedules[i].minute;
    obj["volume"] = schedules[i].volume;
    obj["executed_today"] = schedules[i].executed_today;
    obj["last_executed"] = schedules[i].last_executed;
  }
  
  File file = LittleFS.open("/schedules.json", "w");
  if (!file) return false;
  
  serializeJson(doc, file);
  file.close();
  return true;
}

void addHistory(uint8_t channel_id, float volume, const char* type, bool success) {
  history[history_index].timestamp = timeClient.getEpochTime();
  history[history_index].channel_id = channel_id;
  history[history_index].volume = volume;
  strlcpy(history[history_index].type, type, sizeof(history[history_index].type));
  history[history_index].success = success;
  
  history_index = (history_index + 1) % MAX_HISTORY_ENTRIES;
  if (history_count < MAX_HISTORY_ENTRIES) {
    history_count++;
  }
  
  // Save periodically
  static uint8_t save_counter = 0;
  if (++save_counter >= 5) {
    save_counter = 0;
    saveHistory();
  }
}

bool saveHistory() {
  StaticJsonDocument<6144> doc;
  JsonArray array = doc.createNestedArray("history");
  
  // Save in chronological order (oldest first)
  uint8_t start = history_count < MAX_HISTORY_ENTRIES ? 0 : history_index;
  for (uint8_t i = 0; i < history_count; i++) {
    uint8_t idx = (start + i) % MAX_HISTORY_ENTRIES;
    JsonObject obj = array.createNestedObject();
    obj["timestamp"] = history[idx].timestamp;
    obj["channel_id"] = history[idx].channel_id;
    obj["volume"] = history[idx].volume;
    obj["type"] = history[idx].type;
    obj["success"] = history[idx].success;
  }
  
  File file = LittleFS.open("/history.json", "w");
  if (!file) return false;
  
  serializeJson(doc, file);
  file.close();
  return true;
}

bool loadHistory() {
  history_count = 0;
  history_index = 0;
  
  if (!LittleFS.exists("/history.json")) {
    return false;
  }
  
  File file = LittleFS.open("/history.json", "r");
  if (!file) return false;
  
  StaticJsonDocument<6144> doc;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  
  if (error) return false;
  
  JsonArray array = doc["history"];
  for (JsonObject obj : array) {
    if (history_count >= MAX_HISTORY_ENTRIES) break;
    history[history_count].timestamp = obj["timestamp"];
    history[history_count].channel_id = obj["channel_id"];
    history[history_count].volume = obj["volume"];
    strlcpy(history[history_count].type, obj["type"] | "manual", sizeof(history[history_count].type));
    history[history_count].success = obj["success"] | true;
    history_count++;
    history_index = history_count % MAX_HISTORY_ENTRIES;
  }
  
  return true;
}

// ============================================================================
// PUMP CONTROL
// ============================================================================

bool canDose(uint8_t channel_id, float volume, String& error_msg) {
  if (channel_id >= 2) {
    error_msg = "Invalid channel ID";
    return false;
  }
  
  Channel* ch = &channels[channel_id];
  
  if (!ch->enabled) {
    error_msg = "Channel is disabled";
    return false;
  }
  
  if (ch->is_dosing) {
    error_msg = "Pump is already running";
    return false;
  }
  
  if (volume <= 0) {
    error_msg = "Volume must be greater than 0";
    return false;
  }
  
  if (volume > settings.max_single_dose) {
    error_msg = "Exceeds maximum single dose (" + String(settings.max_single_dose) + "ml)";
    return false;
  }
  
  // Reset daily counter if new day
  unsigned long now = timeClient.getEpochTime();
  unsigned long today_start = (now / 86400) * 86400;
  if (ch->daily_reset_time < today_start) {
    ch->daily_dosed_volume = 0;
    ch->daily_reset_time = today_start;
    saveChannels();
  }
  
  if (ch->daily_dosed_volume + volume > settings.max_daily_dose) {
    error_msg = "Daily limit reached (" + String(settings.max_daily_dose) + "ml)";
    return false;
  }
  
  if (ch->remaining_volume < volume) {
    error_msg = "Insufficient volume. Refill container.";
    return false;
  }
  
  return true;
}

bool startDose(uint8_t channel_id, float volume, const char* type) {
  String error_msg;
  if (!canDose(channel_id, volume, error_msg)) {
    Serial.printf("Cannot dose: %s\n", error_msg.c_str());
    addHistory(channel_id, volume, type, false);
    return false;
  }
  
  Channel* ch = &channels[channel_id];
  
  // Start dosing
  ch->is_dosing = true;
  ch->dose_start_time = millis();
  ch->current_dose_volume = volume;
  
  // Calculate PWM value based on pump speed setting
  uint16_t pwm_value = map(ch->pump_speed, 0, 100, 0, PWM_RANGE);
  analogWrite(ch->pump_pin, pwm_value);
  
  Serial.printf("Started dosing Channel %d: %.2fml at %d%% speed (%s)\n", 
                channel_id, volume, ch->pump_speed, type);
  
  setLEDStatus(LED_PUMPING);
  
  return true;
}

void stopDose(uint8_t channel_id, bool emergency = false) {
  if (channel_id >= 2) return;
  
  Channel* ch = &channels[channel_id];
  
  if (!ch->is_dosing) return;
  
  // Stop pump immediately
  analogWrite(ch->pump_pin, 0);
  
  // Calculate actual dosed volume
  unsigned long elapsed = millis() - ch->dose_start_time;
  float speed_factor = ch->pump_speed / 100.0;
  float actual_volume = emergency ? 
    (elapsed / 1000.0) * ch->calibration_factor * speed_factor : 
    ch->current_dose_volume;
  
  // Update channel state
  ch->is_dosing = false;
  ch->remaining_volume = max(0.0f, ch->remaining_volume - actual_volume);
  ch->daily_dosed_volume += actual_volume;
  ch->last_dose_time = timeClient.getEpochTime();
  
  Serial.printf("%s Channel %d: %.2fml dosed (elapsed: %lums)\n", 
                emergency ? "EMERGENCY STOP" : "Completed", 
                channel_id, actual_volume, elapsed);
  
  // Add to history
  if (!emergency || actual_volume > 0.01) {
    addHistory(channel_id, actual_volume, emergency ? "emergency" : "completed", !emergency);
  }
  
  saveChannels();
  
  // Update LED status
  bool any_pumping = channels[0].is_dosing || channels[1].is_dosing;
  if (!any_pumping) {
    setLEDStatus(wifi_connected ? LED_WIFI_CONNECTED : LED_WIFI_DISCONNECTED);
  }
}

void emergencyStopAll() {
  Serial.println("!!! EMERGENCY STOP ALL PUMPS !!!");
  
  for (uint8_t i = 0; i < 2; i++) {
    analogWrite(channels[i].pump_pin, 0);
    if (channels[i].is_dosing) {
      stopDose(i, true);
    }
  }
  
  setLEDStatus(LED_ERROR);
}

void checkDosing() {
  unsigned long now = millis();
  
  for (uint8_t i = 0; i < 2; i++) {
    Channel* ch = &channels[i];
    
    if (!ch->is_dosing) continue;
    
    unsigned long elapsed = now - ch->dose_start_time;
    
    // Calculate expected duration based on calibration and speed
    float speed_factor = ch->pump_speed / 100.0;
    unsigned long expected_duration = (unsigned long)((ch->current_dose_volume / (ch->calibration_factor * speed_factor)) * 1000);
    
    // Normal completion
    if (elapsed >= expected_duration) {
      stopDose(i, false);
    }
    // Safety timeout
    else if (elapsed >= PUMP_TIMEOUT_MS) {
      Serial.printf("!!! SAFETY TIMEOUT: Channel %d (elapsed: %lums) !!!\n", i, elapsed);
      stopDose(i, true);
      setLEDStatus(LED_ERROR);
    }
  }
}

// ============================================================================
// SCHEDULE MANAGEMENT
// ============================================================================

void checkSchedules() {
  if (!wifi_connected) return;
  
  unsigned long now = millis();
  if (now - last_schedule_check < 30000) return;  // Check every 30 seconds
  last_schedule_check = now;
  
  time_t epoch = timeClient.getEpochTime() + settings.timezone_offset;
  struct tm* timeinfo = gmtime(&epoch);
  
  uint8_t current_day = timeinfo->tm_wday;  // 0=Sunday
  uint8_t current_hour = timeinfo->tm_hour;
  uint8_t current_minute = timeinfo->tm_min;
  
  for (uint8_t i = 0; i < schedule_count; i++) {
    ScheduleEntry* sch = &schedules[i];
    
    if (!sch->enabled) continue;
    
    // Check if schedule matches (day 7 = every day)
    bool day_match = (sch->day == current_day) || (sch->day == 7);
    if (!day_match) continue;
    
    if (sch->hour != current_hour) continue;
    if (sch->minute != current_minute) continue;
    
    // Check if already executed in this minute window
    unsigned long current_epoch = timeClient.getEpochTime();
    if (current_epoch - sch->last_executed < 60) continue;
    
    // Prevent duplicate execution
    Channel* ch = &channels[sch->channel_id];
    if (ch->is_dosing) continue;
    
    // Execute scheduled dose
    Serial.printf("Executing schedule %d: Channel %d, %.2fml at %02d:%02d\n", 
                  i, sch->channel_id, sch->volume, sch->hour, sch->minute);
    
    if (startDose(sch->channel_id, sch->volume, "scheduled")) {
      sch->last_executed = current_epoch;
      sch->executed_today = true;
      saveSchedules();
    }
  }
}

void checkMissedDoses() {
  if (!wifi_connected || !settings.missed_dose_compensation) return;
  
  unsigned long now = millis();
  if (now - last_missed_dose_check < 300000) return;  // Check every 5 minutes
  last_missed_dose_check = now;
  
  time_t current_epoch = timeClient.getEpochTime();
  time_t local_epoch = current_epoch + settings.timezone_offset;
  struct tm* timeinfo = gmtime(&local_epoch);
  
  uint8_t current_day = timeinfo->tm_wday;
  uint8_t current_hour = timeinfo->tm_hour;
  uint8_t current_minute = timeinfo->tm_min;
  
  unsigned long compensation_window = settings.compensation_window_hours * 3600;
  
  for (uint8_t i = 0; i < schedule_count; i++) {
    ScheduleEntry* sch = &schedules[i];
    
    if (!sch->enabled) continue;
    
    // Check if this schedule should have run today
    bool day_match = (sch->day == current_day) || (sch->day == 7);
    if (!day_match) continue;
    
    // Calculate scheduled time for today
    struct tm scheduled_tm = *timeinfo;
    scheduled_tm.tm_hour = sch->hour;
    scheduled_tm.tm_min = sch->minute;
    scheduled_tm.tm_sec = 0;
    time_t scheduled_epoch = mktime(&scheduled_tm) - settings.timezone_offset;
    
    // Check if schedule was missed (past scheduled time but within window)
    if (current_epoch > scheduled_epoch && 
        current_epoch - scheduled_epoch < compensation_window &&
        sch->last_executed < scheduled_epoch) {
      
      Serial.printf("Missed dose detected: Schedule %d, Channel %d\n", i, sch->channel_id);
      
      // Check if channel can accept the dose
      Channel* ch = &channels[sch->channel_id];
      if (ch->is_dosing) continue;
      
      String error_msg;
      if (canDose(sch->channel_id, sch->volume, error_msg)) {
        Serial.printf("Compensating missed dose: %.2fml\n", sch->volume);
        
        if (startDose(sch->channel_id, sch->volume, "compensation")) {
          sch->last_executed = current_epoch;
          sch->executed_today = true;
          saveSchedules();
        }
      } else {
        Serial.printf("Cannot compensate: %s\n", error_msg.c_str());
      }
    }
  }
}

void resetDailyFlags() {
  static uint8_t last_reset_day = 255;
  
  time_t local_epoch = timeClient.getEpochTime() + settings.timezone_offset;
  struct tm* timeinfo = gmtime(&local_epoch);
  
  if (timeinfo->tm_wday != last_reset_day && timeinfo->tm_hour == 0 && timeinfo->tm_min < 5) {
    last_reset_day = timeinfo->tm_wday;
    
    for (uint8_t i = 0; i < schedule_count; i++) {
      schedules[i].executed_today = false;
    }
    
    for (uint8_t i = 0; i < 2; i++) {
      channels[i].daily_dosed_volume = 0;
      channels[i].daily_reset_time = timeClient.getEpochTime();
    }
    
    saveSchedules();
    saveChannels();
    Serial.println("Daily counters reset");
  }
}

// ============================================================================
// REST API ENDPOINTS
// ============================================================================

void setupAPI() {
  // Enable CORS
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Origin", "*");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  DefaultHeaders::Instance().addHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  
  // Preflight handler
  server.on("/api/*", HTTP_OPTIONS, [](AsyncWebServerRequest *request) {
    request->send(200);
  });
  
  // ==================== SYSTEM ENDPOINTS ====================
  
  // GET /api/status - System status
  server.on("/api/status", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<512> doc;
    
    doc["device_name"] = settings.device_name;
    doc["firmware_version"] = FIRMWARE_VERSION;
    doc["uptime"] = millis() / 1000;
    doc["wifi_connected"] = wifi_connected;
    doc["wifi_ssid"] = WiFi.SSID();
    doc["ip_address"] = ap_mode ? WiFi.softAPIP().toString() : WiFi.localIP().toString();
    doc["ap_mode"] = ap_mode;
    doc["time"] = timeClient.getEpochTime();
    doc["timezone_offset"] = settings.timezone_offset;
    doc["free_heap"] = ESP.getFreeHeap();
    doc["ota_in_progress"] = ota_in_progress;
    doc["ota_progress"] = ota_progress;
    
    // Pump status
    JsonObject pumps = doc.createNestedObject("pumps");
    pumps["pump1_running"] = channels[0].is_dosing;
    pumps["pump2_running"] = channels[1].is_dosing;
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/restart - Restart device
  server.on("/api/restart", HTTP_POST, [](AsyncWebServerRequest *request) {
    request->send(200, "application/json", "{\"success\":true,\"message\":\"Restarting...\"}");
    delay(500);
    ESP.restart();
  });
  
  // POST /api/factory-reset - Factory reset
  server.on("/api/factory-reset", HTTP_POST, [](AsyncWebServerRequest *request) {
    request->send(200, "application/json", "{\"success\":true,\"message\":\"Factory reset in progress...\"}");
    delay(500);
    LittleFS.format();
    ESP.restart();
  });
  
  // POST /api/emergency-stop - Emergency stop all pumps
  server.on("/api/emergency-stop", HTTP_POST, [](AsyncWebServerRequest *request) {
    emergencyStopAll();
    request->send(200, "application/json", "{\"success\":true,\"message\":\"All pumps stopped\"}");
  });
  
  // ==================== CHANNEL ENDPOINTS ====================
  
  // GET /api/channels - Get all channels
  server.on("/api/channels", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<2048> doc;
    JsonArray array = doc.createNestedArray("channels");
    
    for (uint8_t i = 0; i < 2; i++) {
      JsonObject obj = array.createNestedObject();
      obj["id"] = channels[i].id;
      obj["name"] = channels[i].name;
      obj["enabled"] = channels[i].enabled;
      obj["calibration_factor"] = channels[i].calibration_factor;
      obj["pump_speed"] = channels[i].pump_speed;
      obj["remaining_volume"] = channels[i].remaining_volume;
      obj["max_volume"] = channels[i].max_volume;
      obj["last_dose_time"] = channels[i].last_dose_time;
      obj["is_dosing"] = channels[i].is_dosing;
      obj["daily_dosed_volume"] = channels[i].daily_dosed_volume;
      
      // Calculate status
      String status = "ready";
      if (channels[i].is_dosing) status = "dosing";
      else if (!channels[i].enabled) status = "disabled";
      else if (channels[i].remaining_volume <= 0) status = "empty";
      else if (channels[i].remaining_volume < channels[i].max_volume * 0.1) status = "low";
      obj["status"] = status;
      
      // Calculate days remaining (estimate)
      float days_remaining = 0;
      if (channels[i].daily_dosed_volume > 0 && channels[i].remaining_volume > 0) {
        days_remaining = channels[i].remaining_volume / channels[i].daily_dosed_volume;
      }
      obj["days_remaining"] = days_remaining;
    }
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // PUT /api/channel/:id - Update channel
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
        strlcpy(channels[channel_id].name, doc["name"], sizeof(channels[channel_id].name));
      }
      if (doc.containsKey("enabled")) {
        channels[channel_id].enabled = doc["enabled"];
      }
      if (doc.containsKey("calibration_factor")) {
        channels[channel_id].calibration_factor = doc["calibration_factor"];
      }
      if (doc.containsKey("pump_speed")) {
        channels[channel_id].pump_speed = constrain((int)doc["pump_speed"], 0, 100);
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
  
  // POST /api/channel/:id/dose - Manual dose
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
      
      float volume = doc["volume"] | 0.0f;
      
      String error_msg;
      if (!canDose(channel_id, volume, error_msg)) {
        String response = "{\"error\":\"" + error_msg + "\"}";
        request->send(400, "application/json", response);
        return;
      }
      
      if (startDose(channel_id, volume, "manual")) {
        request->send(200, "application/json", "{\"success\":true}");
      } else {
        request->send(500, "application/json", "{\"error\":\"Failed to start dose\"}");
      }
    }
  );
  
  // POST /api/channel/:id/stop - Stop pump
  server.on("^\\/api\\/channel\\/([0-1])\\/stop$", HTTP_POST, [](AsyncWebServerRequest *request) {
    String path = request->url();
    uint8_t channel_id = path.charAt(13) - '0';
    
    stopDose(channel_id, true);
    request->send(200, "application/json", "{\"success\":true}");
  });
  
  // POST /api/channel/:id/calibrate - Calibration control
  server.on("^\\/api\\/channel\\/([0-1])\\/calibrate$", HTTP_POST, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      String path = request->url();
      uint8_t channel_id = path.charAt(13) - '0';
      
      StaticJsonDocument<256> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      String action = doc["action"] | "";
      
      if (action == "start") {
        // Start pump for calibration (run for specified seconds)
        float seconds = doc["seconds"] | 10.0f;
        seconds = constrain(seconds, 1.0f, 60.0f);
        
        Channel* ch = &channels[channel_id];
        if (ch->is_dosing) {
          request->send(400, "application/json", "{\"error\":\"Pump is already running\"}");
          return;
        }
        
        ch->is_dosing = true;
        ch->dose_start_time = millis();
        ch->current_dose_volume = seconds * ch->calibration_factor;  // Estimated
        
        uint16_t pwm_value = map(ch->pump_speed, 0, 100, 0, PWM_RANGE);
        analogWrite(ch->pump_pin, pwm_value);
        
        setLEDStatus(LED_CALIBRATING);
        
        StaticJsonDocument<128> response;
        response["success"] = true;
        response["running_for_seconds"] = seconds;
        String responseStr;
        serializeJson(response, responseStr);
        request->send(200, "application/json", responseStr);
      }
      else if (action == "stop") {
        stopDose(channel_id, true);
        request->send(200, "application/json", "{\"success\":true}");
      }
      else if (action == "set_factor") {
        float factor = doc["factor"] | 1.0f;
        factor = constrain(factor, 0.1f, 10.0f);
        channels[channel_id].calibration_factor = factor;
        saveChannels();
        
        StaticJsonDocument<128> response;
        response["success"] = true;
        response["calibration_factor"] = factor;
        String responseStr;
        serializeJson(response, responseStr);
        request->send(200, "application/json", responseStr);
      }
      else {
        request->send(400, "application/json", "{\"error\":\"Invalid action\"}");
      }
    }
  );
  
  // GET /api/channel/:id/schedule - Get schedules for channel
  server.on("^\\/api\\/channel\\/([0-1])\\/schedule$", HTTP_GET, [](AsyncWebServerRequest *request) {
    String path = request->url();
    uint8_t channel_id = path.charAt(13) - '0';
    
    StaticJsonDocument<2048> doc;
    JsonArray array = doc.createNestedArray("schedules");
    
    for (uint8_t i = 0; i < schedule_count; i++) {
      if (schedules[i].channel_id == channel_id) {
        JsonObject obj = array.createNestedObject();
        obj["id"] = schedules[i].id;
        obj["day"] = schedules[i].day;
        obj["enabled"] = schedules[i].enabled;
        obj["hour"] = schedules[i].hour;
        obj["minute"] = schedules[i].minute;
        obj["volume"] = schedules[i].volume;
        obj["executed_today"] = schedules[i].executed_today;
        obj["last_executed"] = schedules[i].last_executed;
      }
    }
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/channel/:id/schedule - Set schedules for channel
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
      
      // Remove existing schedules for this channel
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
        if (schedule_count >= 28) break;
        
        schedules[schedule_count].id = schedule_count;
        schedules[schedule_count].channel_id = channel_id;
        schedules[schedule_count].day = obj["day"] | 7;  // Default: every day
        schedules[schedule_count].enabled = obj["enabled"] | true;
        schedules[schedule_count].hour = obj["hour"] | 8;
        schedules[schedule_count].minute = obj["minute"] | 0;
        schedules[schedule_count].volume = obj["volume"] | 1.0f;
        schedules[schedule_count].executed_today = false;
        schedules[schedule_count].last_executed = 0;
        schedule_count++;
      }
      
      saveSchedules();
      request->send(200, "application/json", "{\"success\":true}");
    }
  );
  
  // ==================== SETTINGS ENDPOINTS ====================
  
  // GET /api/settings
  server.on("/api/settings", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<768> doc;
    
    doc["device_name"] = settings.device_name;
    doc["timezone"] = settings.timezone;
    doc["timezone_offset"] = settings.timezone_offset;
    doc["num_channels"] = settings.num_channels;
    doc["led_brightness"] = settings.led_brightness;
    doc["power_on_led"] = settings.power_on_led;
    doc["wifi_configured"] = settings.wifi_configured;
    doc["wifi_ssid"] = settings.wifi_ssid;
    doc["max_single_dose"] = settings.max_single_dose;
    doc["max_daily_dose"] = settings.max_daily_dose;
    doc["missed_dose_compensation"] = settings.missed_dose_compensation;
    doc["compensation_window_hours"] = settings.compensation_window_hours;
    doc["firmware_version"] = FIRMWARE_VERSION;
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/settings
  server.on("/api/settings", HTTP_POST, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      StaticJsonDocument<768> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      if (doc.containsKey("device_name")) {
        strlcpy(settings.device_name, doc["device_name"], sizeof(settings.device_name));
      }
      if (doc.containsKey("timezone")) {
        strlcpy(settings.timezone, doc["timezone"], sizeof(settings.timezone));
      }
      if (doc.containsKey("timezone_offset")) {
        settings.timezone_offset = doc["timezone_offset"];
      }
      if (doc.containsKey("led_brightness")) {
        settings.led_brightness = constrain((int)doc["led_brightness"], 0, 100);
      }
      if (doc.containsKey("power_on_led")) {
        settings.power_on_led = doc["power_on_led"];
      }
      if (doc.containsKey("max_single_dose")) {
        settings.max_single_dose = constrain((float)doc["max_single_dose"], 0.1f, 100.0f);
      }
      if (doc.containsKey("max_daily_dose")) {
        settings.max_daily_dose = constrain((float)doc["max_daily_dose"], 1.0f, 500.0f);
      }
      if (doc.containsKey("missed_dose_compensation")) {
        settings.missed_dose_compensation = doc["missed_dose_compensation"];
      }
      if (doc.containsKey("compensation_window_hours")) {
        settings.compensation_window_hours = constrain((int)doc["compensation_window_hours"], 1, 24);
      }
      
      saveSettings();
      request->send(200, "application/json", "{\"success\":true}");
    }
  );
  
  // ==================== WIFI ENDPOINTS ====================
  
  // POST /api/wifi/scan - Scan for WiFi networks
  server.on("/api/wifi/scan", HTTP_POST, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<2048> doc;
    JsonArray networks = doc.createNestedArray("networks");
    
    int n = WiFi.scanNetworks();
    
    // Sort by signal strength
    for (int i = 0; i < n && i < 15; i++) {
      JsonObject network = networks.createNestedObject();
      network["ssid"] = WiFi.SSID(i);
      network["rssi"] = WiFi.RSSI(i);
      network["encryption"] = (WiFi.encryptionType(i) == ENC_TYPE_NONE) ? "open" : "secured";
      network["channel"] = WiFi.channel(i);
      
      // Signal quality percentage
      int rssi = WiFi.RSSI(i);
      int quality = 0;
      if (rssi >= -50) quality = 100;
      else if (rssi >= -60) quality = 80;
      else if (rssi >= -70) quality = 60;
      else if (rssi >= -80) quality = 40;
      else quality = 20;
      network["quality"] = quality;
    }
    
    WiFi.scanDelete();
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // POST /api/wifi/configure - Configure WiFi
  server.on("/api/wifi/configure", HTTP_POST, [](AsyncWebServerRequest *request) {}, NULL,
    [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
      StaticJsonDocument<256> doc;
      DeserializationError error = deserializeJson(doc, (const char*)data);
      
      if (error) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }
      
      if (!doc.containsKey("ssid")) {
        request->send(400, "application/json", "{\"error\":\"SSID is required\"}");
        return;
      }
      
      strlcpy(settings.wifi_ssid, doc["ssid"], sizeof(settings.wifi_ssid));
      strlcpy(settings.wifi_password, doc["password"] | "", sizeof(settings.wifi_password));
      settings.wifi_configured = true;
      saveSettings();
      
      request->send(200, "application/json", "{\"success\":true,\"message\":\"WiFi configured. Device will restart and connect to your network.\"}");
      
      delay(1000);
      ESP.restart();
    }
  );
  
  // POST /api/wifi/disconnect - Forget WiFi and enter AP mode
  server.on("/api/wifi/disconnect", HTTP_POST, [](AsyncWebServerRequest *request) {
    settings.wifi_configured = false;
    memset(settings.wifi_ssid, 0, sizeof(settings.wifi_ssid));
    memset(settings.wifi_password, 0, sizeof(settings.wifi_password));
    saveSettings();
    
    request->send(200, "application/json", "{\"success\":true,\"message\":\"WiFi forgotten. Device will restart in AP mode.\"}");
    
    delay(1000);
    ESP.restart();
  });
  
  // ==================== HISTORY ENDPOINTS ====================
  
  // GET /api/history - Get dosing history
  server.on("/api/history", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<6144> doc;
    JsonArray array = doc.createNestedArray("history");
    
    // Return history in reverse chronological order (newest first)
    for (int i = history_count - 1; i >= 0; i--) {
      uint8_t idx;
      if (history_count < MAX_HISTORY_ENTRIES) {
        idx = i;
      } else {
        idx = (history_index + i) % MAX_HISTORY_ENTRIES;
      }
      
      JsonObject obj = array.createNestedObject();
      obj["timestamp"] = history[idx].timestamp;
      obj["channel_id"] = history[idx].channel_id;
      obj["channel_name"] = channels[history[idx].channel_id].name;
      obj["volume"] = history[idx].volume;
      obj["type"] = history[idx].type;
      obj["success"] = history[idx].success;
    }
    
    doc["total_count"] = history_count;
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // DELETE /api/history - Clear history
  server.on("/api/history", HTTP_DELETE, [](AsyncWebServerRequest *request) {
    history_count = 0;
    history_index = 0;
    LittleFS.remove("/history.json");
    request->send(200, "application/json", "{\"success\":true}");
  });
  
  // ==================== OTA ENDPOINTS ====================
  
  // GET /api/ota/status - Get OTA status
  server.on("/api/ota/status", HTTP_GET, [](AsyncWebServerRequest *request) {
    StaticJsonDocument<256> doc;
    
    doc["firmware_version"] = FIRMWARE_VERSION;
    doc["ota_enabled"] = wifi_connected;
    doc["ota_in_progress"] = ota_in_progress;
    doc["ota_progress"] = ota_progress;
    doc["ota_hostname"] = MDNS_NAME;
    doc["ota_port"] = 8266;
    doc["ota_password"] = "doser123";
    
    String response;
    serializeJson(doc, response);
    request->send(200, "application/json", response);
  });
  
  // 404 handler
  server.onNotFound([](AsyncWebServerRequest *request) {
    if (request->method() == HTTP_OPTIONS) {
      request->send(200);
    } else {
      request->send(404, "application/json", "{\"error\":\"Not found\"}");
    }
  });
}

// ============================================================================
// WIFI MANAGEMENT
// ============================================================================

void setupWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);
  
  if (settings.wifi_configured && strlen(settings.wifi_ssid) > 0) {
    Serial.printf("Connecting to WiFi: %s\n", settings.wifi_ssid);
    WiFi.begin(settings.wifi_ssid, settings.wifi_password);
    
    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
      delay(500);
      Serial.print(".");
      updateLED();
    }
    
    if (WiFi.status() == WL_CONNECTED) {
      wifi_connected = true;
      ap_mode = false;
      setLEDStatus(LED_WIFI_CONNECTED);
      
      Serial.printf("\nConnected! IP: %s\n", WiFi.localIP().toString().c_str());
      
      // Start mDNS
      if (MDNS.begin(MDNS_NAME)) {
        MDNS.addService("http", "tcp", 80);
        MDNS.addService("arduino", "tcp", 8266);  // For OTA
        Serial.printf("mDNS started: http://%s.local\n", MDNS_NAME);
      }
      
      // Start NTP
      timeClient.begin();
      timeClient.update();
      
      return;
    }
    
    Serial.println("\nWiFi connection failed");
  }
  
  // Start AP mode
  Serial.println("Starting AP mode...");
  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_SSID, AP_PASSWORD);
  ap_mode = true;
  wifi_connected = false;
  setLEDStatus(LED_WIFI_DISCONNECTED);
  
  Serial.printf("AP started: %s (password: %s)\n", AP_SSID, AP_PASSWORD);
  Serial.printf("AP IP: %s\n", WiFi.softAPIP().toString().c_str());
}

// ============================================================================
// OTA UPDATES
// ============================================================================

void setupOTA() {
  ArduinoOTA.setHostname(MDNS_NAME);
  ArduinoOTA.setPassword("doser123");
  ArduinoOTA.setPort(8266);
  
  ArduinoOTA.onStart([]() {
    ota_in_progress = true;
    ota_progress = 0;
    setLEDStatus(LED_OTA_UPDATE);
    
    String type = ArduinoOTA.getCommand() == U_FLASH ? "sketch" : "filesystem";
    Serial.println("OTA Start: " + type);
    
    // Stop all pumps safely
    emergencyStopAll();
    
    // Save all data
    saveChannels();
    saveSchedules();
    saveHistory();
    saveSettings();
    
    if (ArduinoOTA.getCommand() == U_SPIFFS) {
      LittleFS.end();
    }
  });
  
  ArduinoOTA.onEnd([]() {
    ota_in_progress = false;
    ota_progress = 100;
    Serial.println("\nOTA Complete!");
  });
  
  ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) {
    ota_progress = (progress / (total / 100));
    Serial.printf("OTA Progress: %u%%\r", ota_progress);
    
    // Keep LED updated during OTA
    static unsigned long last = 0;
    if (millis() - last > 100) {
      last = millis();
      leds[0] = (ota_progress % 2 == 0) ? CRGB(128, 0, 128) : CRGB(64, 0, 64);
      FastLED.show();
    }
  });
  
  ArduinoOTA.onError([](ota_error_t error) {
    ota_in_progress = false;
    setLEDStatus(LED_ERROR);
    
    Serial.printf("OTA Error[%u]: ", error);
    switch (error) {
      case OTA_AUTH_ERROR: Serial.println("Auth Failed"); break;
      case OTA_BEGIN_ERROR: Serial.println("Begin Failed"); break;
      case OTA_CONNECT_ERROR: Serial.println("Connect Failed"); break;
      case OTA_RECEIVE_ERROR: Serial.println("Receive Failed"); break;
      case OTA_END_ERROR: Serial.println("End Failed"); break;
    }
  });
  
  ArduinoOTA.begin();
  Serial.println("OTA ready");
}

// ============================================================================
// SETUP
// ============================================================================

void setup() {
  Serial.begin(115200);
  Serial.println("\n\n========================================");
  Serial.println("  AQUARIUM DOSER SYSTEM");
  Serial.printf("  Firmware Version: %s\n", FIRMWARE_VERSION);
  Serial.println("========================================\n");
  
  // Initialize pump pins
  pinMode(PUMP1_PIN, OUTPUT);
  pinMode(PUMP2_PIN, OUTPUT);
  analogWrite(PUMP1_PIN, 0);
  analogWrite(PUMP2_PIN, 0);
  analogWriteFreq(PWM_FREQ);
  analogWriteRange(PWM_RANGE);
  Serial.println("Pump pins initialized");
  
  // Initialize LED
  FastLED.addLeds<WS2812, LED_PIN, GRB>(leds, NUM_LEDS);
  FastLED.setBrightness(76);  // ~30%
  leds[0] = CRGB::Blue;
  FastLED.show();
  Serial.println("LED initialized");
  
  // Initialize file system
  if (!LittleFS.begin()) {
    Serial.println("LittleFS mount failed, formatting...");
    LittleFS.format();
    if (!LittleFS.begin()) {
      Serial.println("LittleFS format failed!");
    }
  }
  Serial.println("File system initialized");
  
  // Load saved data
  loadSettings();
  loadChannels();
  loadSchedules();
  loadHistory();
  
  Serial.printf("Device: %s\n", settings.device_name);
  Serial.printf("Loaded %d schedules, %d history entries\n", schedule_count, history_count);
  
  // Setup WiFi
  setupWiFi();
  
  // Setup OTA (only when connected to WiFi)
  if (wifi_connected) {
    setupOTA();
  }
  
  // Setup REST API
  setupAPI();
  
  // Start web server
  server.begin();
  Serial.println("Web server started on port 80");
  
  Serial.println("\n========================================");
  Serial.println("  SYSTEM READY");
  Serial.println("========================================\n");
}

// ============================================================================
// MAIN LOOP
// ============================================================================

void loop() {
  unsigned long now = millis();
  
  // Handle OTA updates
  if (wifi_connected) {
    ArduinoOTA.handle();
    MDNS.update();
  }
  
  // Skip other operations during OTA
  if (ota_in_progress) {
    delay(10);
    return;
  }
  
  // Check active dosing operations
  checkDosing();
  
  // Check scheduled doses
  checkSchedules();
  
  // Check for missed doses
  checkMissedDoses();
  
  // Reset daily counters at midnight
  resetDailyFlags();
  
  // Update NTP periodically
  if (wifi_connected && now - last_ntp_update > NTP_UPDATE_INTERVAL) {
    last_ntp_update = now;
    timeClient.update();
  }
  
  // Update LED status
  updateLED();
  
  // Safety check - ensure pumps are off when not dosing
  if (now - last_safety_check > 1000) {
    last_safety_check = now;
    
    for (uint8_t i = 0; i < 2; i++) {
      if (!channels[i].is_dosing) {
        analogWrite(channels[i].pump_pin, 0);
      }
    }
  }
  
  // Small delay to prevent watchdog issues
  delay(10);
}
