/*
 * AgroTrack - nodo ESP32 de monitoreo de transporte agrícola.
 * Lee temperatura y humedad (SHT31) y posición (GPS NEO-6M) y envía una
 * lectura en JSON por HTTPS POST a API Gateway cada 60 segundos.
 */
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <time.h>
#include <Adafruit_SHT31.h>
#include <TinyGPSPlus.h>
#include <ArduinoJson.h>
#include "config.h"

Adafruit_SHT31 sht31 = Adafruit_SHT31();
TinyGPSPlus gps;
HardwareSerial gpsSerial(2);
unsigned long lastSend = 0;

// Reconexión automática: si se pierde la red, se reintenta hasta 15 s por ciclo.
bool ensureWiFi() {
  if (WiFi.status() == WL_CONNECTED) return true;
  Serial.println("[WiFi] Conectando...");
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(500);
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[WiFi] Conectado, IP %s\n", WiFi.localIP().toString().c_str());
    return true;
  }
  Serial.println("[WiFi] Sin conexión, se reintentará en el siguiente ciclo");
  return false;
}

// Un fix es válido si la ubicación es reciente (< 5 s) y hay al menos 4 satélites.
bool gpsFixValid() {
  return gps.location.isValid() && gps.location.age() < 5000 &&
         gps.satellites.isValid() && gps.satellites.value() >= 4;
}

// Fecha y hora UTC en ISO 8601 obtenida por NTP.
bool isoTimestamp(char *buf, size_t len) {
  struct tm t;
  if (!getLocalTime(&t, 2000)) return false;
  strftime(buf, len, "%Y-%m-%dT%H:%M:%SZ", &t);
  return true;
}

void sendReading() {
  float temperature = sht31.readTemperature();
  float humidity = sht31.readHumidity();
  if (isnan(temperature) || isnan(humidity)) {
    Serial.println("[SHT31] Lectura inválida, se omite el envío");
    return;
  }
  if (!gpsFixValid()) {
    Serial.printf("[GPS] Sin fix válido (satélites: %u), no se envían coordenadas\n", gps.satellites.value());
    return;
  }
  char timestamp[25];
  if (!isoTimestamp(timestamp, sizeof(timestamp))) {
    Serial.println("[NTP] Hora no sincronizada, se omite el envío");
    return;
  }

  JsonDocument doc;
  doc["device_id"] = DEVICE_ID;
  doc["shipment_id"] = SHIPMENT_ID;
  doc["timestamp"] = timestamp;
  doc["latitude"] = gps.location.lat();
  doc["longitude"] = gps.location.lng();
  doc["temperature_c"] = roundf(temperature * 10) / 10.0;
  doc["humidity_pct"] = roundf(humidity * 10) / 10.0;
  doc["speed_kmh"] = gps.speed.isValid() ? roundf(gps.speed.kmph() * 10) / 10.0 : 0;
  doc["gps_valid"] = true;
  String payload;
  serializeJson(doc, payload);

  WiFiClientSecure client;
  client.setCACert(ROOT_CA);  // valida el certificado TLS de API Gateway
  HTTPClient http;
  http.begin(client, API_URL);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(payload);
  Serial.printf("[HTTPS] POST %d %s\n", code, payload.c_str());
  if (code > 0) Serial.println(http.getString());
  http.end();
}

void setup() {
  Serial.begin(115200);
  gpsSerial.begin(GPS_BAUD, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  Wire.begin();
  if (!sht31.begin(SHT31_ADDRESS)) {
    Serial.println("[SHT31] Sensor no encontrado, revise la conexión I2C");
  }
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  ensureWiFi();
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
}

void loop() {
  // El GPS se lee de forma continua para mantener el fix actualizado.
  while (gpsSerial.available()) {
    gps.encode(gpsSerial.read());
  }
  if (millis() - lastSend >= SEND_INTERVAL_MS) {
    lastSend = millis();
    if (ensureWiFi()) sendReading();
  }
}
