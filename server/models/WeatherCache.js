const mongoose = require("mongoose");

const weatherCacheSchema = new mongoose.Schema({
  city: { type: String, required: true, index: true },
  date: { type: String, required: true }, // YYYY-MM-DD
  weather: {
    temp: Number,
    temp_min: Number,
    temp_max: Number,
    feels_like: Number,
    humidity: Number,
    pressure: Number,
    wind_speed: Number,
    wind_deg: Number,
    clouds: Number,
    visibility: Number,
    description: String,
    icon: String,
    sunrise: Number,
    sunset: Number,
  },
  air: {
    pm2_5: Number,
    pm10: Number,
    no2: Number,
    o3: Number,
    co: Number,
    so2: Number,
    nh3: Number,
    aqi: Number, // 1-5 scale from OpenWeatherMap
  },
  forecast: [{
    dt: Number,
    temp: Number,
    temp_min: Number,
    temp_max: Number,
    humidity: Number,
    pressure: Number,
    wind_speed: Number,
    clouds: Number,
    description: String,
    icon: String,
    rain: Number,
    snow: Number,
  }],
  source: { type: String, default: "openweathermap" },
  fetchedAt: { type: Date, default: Date.now },
}, {
  timestamps: true,
});

// Compound unique index — one record per city per day
weatherCacheSchema.index({ city: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("WeatherCache", weatherCacheSchema);
