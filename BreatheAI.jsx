
const { useState, useEffect, useRef, useCallback } = React;

/* ─── DATA ─── */
const AQI_STATES = [
  {
    condition: "Unhealthy Air",
    subtitle: "High Particulate Matter",
    description: "Fine particles (PM2.5) at elevated levels. Sensitive groups should avoid prolonged outdoor exposure. Wear N95 mask if going outside.",
    aqi: 168, pm25: 168, bgType: "stormy", aqiColor: "#F97316", riskScore: 74, no2: 42, o3: 88,
  },
  {
    condition: "Moderate Haze",
    subtitle: "Acceptable Air Quality",
    description: "Air quality is acceptable. Some pollutants may be a concern for sensitive individuals. Outdoor activity is generally safe.",
    aqi: 88, pm25: 55, bgType: "hazy", aqiColor: "#FACC15", riskScore: 42, no2: 22, o3: 55,
  },
  {
    condition: "Clean Air",
    subtitle: "Good Air Quality",
    description: "Air quality is satisfactory and poses little or no risk. Ideal conditions for outdoor exercise and activity.",
    aqi: 42, pm25: 18, bgType: "sunny", aqiColor: "#4ADEAA", riskScore: 18, no2: 8, o3: 30,
  },
];

const PM25_SPARK = [62, 78, 95, 112, 130, 148, 155, 162, 168, 158, 145, 168];
const BAR_DATA = [20, 28, 35, 44, 55, 62, 70, 80, 88, 90, 86, 78, 72, 80];
const AQI_30 = [45, 52, 60, 88, 112, 130, 148, 165, 155, 140, 125, 110, 95, 80, 72, 65, 58, 70, 82, 95, 112, 130, 148, 165, 155, 142, 128, 112, 98, 88];
const ER_VISITS = [12, 15, 18, 24, 32, 38, 45, 55, 50, 42, 36, 30, 25, 20, 18, 16, 14, 18, 22, 28, 34, 42, 50, 58, 54, 48, 40, 34, 28, 24];

const FORECAST = [
  { day: "Mon", aqi: 42, level: "good" },
  { day: "Tue", aqi: 88, level: "moderate" },
  { day: "Wed", aqi: 168, level: "unhealthy", today: true },
  { day: "Thu", aqi: 125, level: "sensitive" },
  { day: "Fri", aqi: 72, level: "moderate" },
  { day: "Sat", aqi: 55, level: "good" },
  { day: "Sun", aqi: 61, level: "moderate" },
];

function aqiColor(aqi) {
  if (aqi <= 50) return "#4ADEAA";
  if (aqi <= 100) return "#FACC15";
  if (aqi <= 150) return "#F97316";
  return "#EF4444";
}

function riskLabel(score) {
  if (score <= 30) return { text: "Low Risk", color: "#4ADEAA" };
  if (score <= 60) return { text: "Moderate", color: "#FACC15" };
  return { text: "High Risk", color: "#EF4444" };
}

/* ─── API & HELPERS ─── */
const API_KEY = "YOUR_OPENWEATHER_API_KEY_HERE"; // Moved to .env for security
const DEFAULT_CITY = "Mumbai,IN";
const DEFAULT_LAT = 19.076, DEFAULT_LON = 72.8777;
const WEATHER_URL = (city) => `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${API_KEY}&units=metric`;
const AIR_URL = (lat, lon) => `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`;
const FORECAST_URL = (city) => `https://api.openweathermap.org/data/2.5/forecast?q=${city}&appid=${API_KEY}&units=metric`;

function calcDewPoint(t, rh) {
  const a = 17.27, b = 237.7;
  const alpha = (a * t) / (b + t) + Math.log(rh / 100);
  return Math.round((b * alpha) / (a - alpha) * 10) / 10;
}
function calcAQIfromPM25(pm) {
  const lerp = (aL, aH, c, cL, cH) => Math.round(((aH - aL) / (cH - cL)) * (c - cL) + aL);
  if (pm <= 12) return lerp(0, 50, pm, 0, 12);
  if (pm <= 35.4) return lerp(51, 100, pm, 12.1, 35.4);
  if (pm <= 55.4) return lerp(101, 150, pm, 35.5, 55.4);
  if (pm <= 150.4) return lerp(151, 200, pm, 55.5, 150.4);
  if (pm <= 250.4) return lerp(201, 300, pm, 150.5, 250.4);
  return lerp(301, 500, pm, 250.5, 500.4);
}
function degToCardinal(d) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(d / 22.5) % 16];
}
function estimateUV(clouds, hour) {
  const ha = Math.max(0, Math.sin((hour - 6) / 12 * Math.PI));
  return Math.round(11 * ha * (1 - clouds / 100 * 0.75) * 10) / 10;
}
function estimateSolar(uv, clouds) { return Math.round(uv * 40 * (1 - clouds / 200)); }
function getBgType(aqi) { return aqi <= 50 ? "sunny" : aqi <= 100 ? "hazy" : "stormy"; }
function getCondition(aqi) {
  if (aqi <= 50) return { condition: "Clean Air", subtitle: "Good Air Quality", desc: "Air quality is satisfactory and poses little or no risk. Ideal conditions for outdoor exercise and activity." };
  if (aqi <= 100) return { condition: "Moderate Haze", subtitle: "Acceptable Air Quality", desc: "Air quality is acceptable. Some pollutants may be a concern for sensitive individuals. Outdoor activity is generally safe." };
  if (aqi <= 150) return { condition: "Unhealthy for Sensitive", subtitle: "Elevated Particulate Matter", desc: "Members of sensitive groups may experience health effects. The general public is less likely to be affected." };
  return { condition: "Unhealthy Air", subtitle: "High Particulate Matter", desc: "Fine particles (PM2.5) at elevated levels. Sensitive groups should avoid prolonged outdoor exposure. Wear N95 mask if going outside." };
}

/* ─── ICONS (inline SVG paths) ─── */
const LungIcon = ({ size = 20, color = "#fff", style }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={style}>
    <path d="M12 2v8" />
    <path d="M6.8 6C4.4 7.5 3 10 3 13c0 4 2.5 7 6 7 1.5 0 2.5-.5 3-1.5" />
    <path d="M17.2 6C19.6 7.5 21 10 21 13c0 4-2.5 7-6 7-1.5 0-2.5-.5-3-1.5" />
    <path d="M8 11c1-1 2.5-1 4 0" />
    <path d="M16 11c-1-1-2.5-1-4 0" />
  </svg>
);

const HomeIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12l9-9 9 9" /><path d="M9 21V12h6v9" />
  </svg>
);
const SearchIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" />
  </svg>
);
const ChartIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 3v18h18" /><path d="M7 16l4-8 4 4 4-6" />
  </svg>
);
const BellIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" />
  </svg>
);
const PinIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" />
  </svg>
);
const SensorIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="12" cy="12" r="3" /><path d="M12 3v3m0 12v3M3 12h3m12 0h3" />
  </svg>
);
const ChevronDown = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const LungExclaim = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2v4" /><path d="M12 18v2" /><circle cx="12" cy="14" r="1" /><path d="M6 8C4 9.5 3 11.5 3 14c0 3.5 2 6 5 6h1" /><path d="M18 8c2 1.5 3 3.5 3 6 0 3.5-2 6-5 6h-1" />
  </svg>
);

/* Forecast condition mini-icons */
const LungHappy = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v5" /><path d="M7 7c-2 1.2-3 3.5-3 6 0 3.5 2 6 5 6h2" /><path d="M17 7c2 1.2 3 3.5 3 6 0 3.5-2 6-5 6h-2" />
    <path d="M9 16c1 1 4 1 6 0" stroke="#4ADEAA" />
  </svg>
);
const LungNeutral = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v5" /><path d="M7 7c-2 1.2-3 3.5-3 6 0 3.5 2 6 5 6h2" /><path d="M17 7c2 1.2 3 3.5 3 6 0 3.5-2 6-5 6h-2" />
    <path d="M9 16h6" stroke="#FACC15" />
  </svg>
);
const LungSad = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v5" /><path d="M7 7c-2 1.2-3 3.5-3 6 0 3.5 2 6 5 6h2" /><path d="M17 7c2 1.2 3 3.5 3 6 0 3.5-2 6-5 6h-2" />
    <path d="M9 17c1-1 4-1 6 0" stroke="#F97316" />
  </svg>
);
const LungCough = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v5" /><path d="M7 7c-2 1.2-3 3.5-3 6 0 3.5 2 6 5 6h2" /><path d="M17 7c2 1.2 3 3.5 3 6 0 3.5-2 6-5 6h-2" />
    <path d="M9 17c1-1.3 4-1.3 6 0" stroke="#EF4444" />
    <path d="M20 8l2-1m-2 3l2 0" stroke="#EF4444" strokeWidth="1.2" />
  </svg>
);
const SkullIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="10" r="7" /><circle cx="9" cy="9" r="1.5" /><circle cx="15" cy="9" r="1.5" /><path d="M9 17v4" /><path d="M12 17v4" /><path d="M15 17v4" />
  </svg>
);

function forecastIcon(level) {
  switch (level) {
    case "good": return <LungHappy />;
    case "moderate": return <LungNeutral />;
    case "sensitive": return <LungSad />;
    case "unhealthy": return <LungCough />;
    case "hazardous": return <SkullIcon />;
    default: return <LungNeutral />;
  }
}

/* ─── CSS INJECTION ─── */
const globalCSS = `
@import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@400;500;600;700&display=swap');

*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
body{margin:0;overflow:hidden;background:#000;}

@keyframes cloudDrift {
  0%{transform:translateY(0) translateX(0)}
  50%{transform:translateY(-18px) translateX(8px)}
  100%{transform:translateY(0) translateX(0)}
}
@keyframes cloudDriftSlow {
  0%{transform:translateY(0) translateX(0) scale(1)}
  50%{transform:translateY(-10px) translateX(-6px) scale(1.02)}
  100%{transform:translateY(0) translateX(0) scale(1)}
}
@keyframes fadeInUp {
  from{opacity:0;transform:translateY(20px)}
  to{opacity:1;transform:translateY(0)}
}
@keyframes countUp {
  from{opacity:.3;transform:scale(.92)}
  to{opacity:1;transform:scale(1)}
}
@keyframes drawLine {
  from{stroke-dashoffset:1000}
  to{stroke-dashoffset:0}
}
@keyframes slideInRight {
  from{transform:translateX(120%);opacity:0}
  to{transform:translateX(0);opacity:1}
}
@keyframes bgFade {
  0%{opacity:0}15%{opacity:1}85%{opacity:1}100%{opacity:0}
}
@keyframes pulseGlow {
  0%,100%{box-shadow:0 0 12px rgba(74,222,170,.25)}
  50%{box-shadow:0 0 24px rgba(74,222,170,.55)}
}
@keyframes gaugeArc {
  from{stroke-dashoffset:var(--gauge-full)}
  to{stroke-dashoffset:var(--gauge-target)}
}

.widget-card{
  background:rgba(255,255,255,0.07);
  backdrop-filter:blur(12px);
  -webkit-backdrop-filter:blur(12px);
  border:1px solid rgba(255,255,255,0.10);
  border-radius:16px;
  padding:18px 20px;
  transition:transform .25s,box-shadow .25s;
}
.widget-card:hover{
  transform:scale(1.02);
  box-shadow:0 0 20px rgba(255,255,255,0.06);
}
.nav-icon{
  opacity:.6;cursor:pointer;transition:opacity .2s;background:none;border:none;color:#fff;padding:4px;display:flex;align-items:center;justify-content:center;
}
.nav-icon:hover,.nav-icon.active{opacity:1;}

.sparkline-draw{
  stroke-dasharray:1000;
  stroke-dashoffset:0;
  animation:drawLine 1s ease-in-out;
}
`;

/* ─── BACKGROUND SCENE ─── */
function BackgroundScene({ bgType }) {
  const scenes = {
    stormy: {
      halo: "radial-gradient(ellipse at center, rgba(71,85,105,0.30) 0%, rgba(0,0,0,0.60) 100%)",
      layer1: "radial-gradient(ellipse at 30% 40%, rgba(71,85,105,0.80) 0%, rgba(15,23,42,0.95) 70%)",
      cloud1: "linear-gradient(135deg, #374151 0%, #1F2937 60%, #111827 100%)",
      cloud1Size: { width: 480, height: 340 },
      cloud1Blur: 3, cloud1Opacity: 0.90,
      cloud2: "linear-gradient(120deg, #1F2937, #111827)",
      cloud2Size: { width: 280, height: 180 },
      sunGlow: null,
    },
    hazy: {
      halo: "radial-gradient(ellipse at center, rgba(100,116,139,0.25) 0%, rgba(0,0,0,0.60) 100%)",
      layer1: "radial-gradient(ellipse at 40% 50%, rgba(100,116,139,0.70) 0%, rgba(30,41,59,0.90) 70%)",
      cloud1: "linear-gradient(120deg, #94A3B8, #64748B)",
      cloud1Size: { width: 420, height: 300 },
      cloud1Blur: 3, cloud1Opacity: 0.65,
      cloud2: "linear-gradient(120deg, #64748B, #475569)",
      cloud2Size: { width: 260, height: 160 },
      sunGlow: null,
    },
    sunny: {
      halo: "radial-gradient(ellipse at center, rgba(147,197,253,0.20) 0%, rgba(0,0,0,0.50) 100%)",
      layer1: "radial-gradient(ellipse at 35% 35%, rgba(147,197,253,0.50) 0%, rgba(30,58,138,0.85) 70%)",
      cloud1: "radial-gradient(ellipse, rgba(255,255,255,0.95), rgba(226,232,240,0.70))",
      cloud1Size: { width: 380, height: 260 },
      cloud1Blur: 1, cloud1Opacity: 0.9,
      cloud2: "radial-gradient(ellipse, rgba(255,255,255,0.7), rgba(200,220,255,0.4))",
      cloud2Size: { width: 220, height: 140 },
      sunGlow: "radial-gradient(circle, rgba(253,224,71,0.45) 0%, transparent 70%)",
    },
  };

  const s = scenes[bgType] || scenes.stormy;
  return (
    <>
      {/* Full viewport halo */}
      <div style={{
        position: "fixed", inset: 0, zIndex: 0,
        background: s.halo,
        transition: "background 2s ease",
        pointerEvents: "none",
      }} />
      {/* Layers inside card area handled by HeroSection */}
    </>
  );
}

function HeroBgLayers({ bgType }) {
  const configs = {
    stormy: {
      layer1: "radial-gradient(ellipse at 30% 40%, rgba(71,85,105,0.80) 0%, rgba(15,23,42,0.95) 70%)",
      cloud1Bg: "linear-gradient(135deg, #374151 0%, #1F2937 60%, #111827 100%)",
      cloud1: { w: 480, h: 340, blur: 3, opacity: 0.9, top: "10%", right: "-10%" },
      cloud2Bg: "linear-gradient(120deg, #1F2937, #111827)",
      cloud2: { w: 280, h: 180, blur: 4, opacity: 0.7, bottom: "5%", left: "5%" },
      sunGlow: null,
    },
    hazy: {
      layer1: "radial-gradient(ellipse at 40% 50%, rgba(100,116,139,0.70) 0%, rgba(30,41,59,0.90) 70%)",
      cloud1Bg: "linear-gradient(120deg, #94A3B8, #64748B)",
      cloud1: { w: 420, h: 300, blur: 3, opacity: 0.65, top: "8%", right: "-5%" },
      cloud2Bg: "linear-gradient(120deg, #64748B, #475569)",
      cloud2: { w: 260, h: 160, blur: 4, opacity: 0.5, bottom: "10%", left: "10%" },
      sunGlow: null,
    },
    sunny: {
      layer1: "radial-gradient(ellipse at 35% 35%, rgba(147,197,253,0.50) 0%, rgba(30,58,138,0.85) 70%)",
      cloud1Bg: "radial-gradient(ellipse, rgba(255,255,255,0.95), rgba(226,232,240,0.70))",
      cloud1: { w: 380, h: 260, blur: 1, opacity: 0.9, top: "15%", right: "0%" },
      cloud2Bg: "radial-gradient(ellipse, rgba(255,255,255,0.7), rgba(200,220,255,0.4))",
      cloud2: { w: 220, h: 140, blur: 2, opacity: 0.7, bottom: "15%", left: "5%" },
      sunGlow: "radial-gradient(circle, rgba(253,224,71,0.45) 0%, transparent 70%)",
    },
  };
  const c = configs[bgType] || configs.stormy;
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 0, overflow: "hidden", borderRadius: "0 0 0 24px" }}>
      {/* Layer 1 — radial gradient fill */}
      <div style={{
        position: "absolute", inset: 0,
        background: c.layer1,
        transition: "background 2s ease",
      }} />
      {/* Sun glow for sunny */}
      {c.sunGlow && (
        <div style={{
          position: "absolute", width: 280, height: 280,
          top: "5%", right: "15%",
          background: c.sunGlow,
          borderRadius: "50%",
          animation: "cloudDriftSlow 28s ease-in-out infinite",
        }} />
      )}
      {/* Cloud 1 */}
      <div style={{
        position: "absolute",
        width: c.cloud1.w, height: c.cloud1.h,
        top: c.cloud1.top, right: c.cloud1.right,
        background: c.cloud1Bg,
        borderRadius: "50%",
        filter: `blur(${c.cloud1.blur}px)`,
        opacity: c.cloud1.opacity,
        animation: "cloudDrift 20s ease-in-out infinite",
      }} />
      {/* Cloud 2 */}
      <div style={{
        position: "absolute",
        width: c.cloud2.w, height: c.cloud2.h,
        bottom: c.cloud2.bottom, left: c.cloud2.left,
        background: c.cloud2Bg,
        borderRadius: "50%",
        filter: `blur(${c.cloud2.blur}px)`,
        opacity: c.cloud2.opacity,
        animation: "cloudDriftSlow 28s ease-in-out infinite",
      }} />
    </div>
  );
}

/* ─── HEADER ─── */
function Header({ time, view, setView, alertsOpen, setAlertsOpen, city, onSearch }) {
  const fmt = time.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  const hrs = time.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  const [searchVal, setSearchVal] = useState("");
  const handleSubmit = (e) => { e.preventDefault(); if (searchVal.trim()) { onSearch(searchVal.trim()); setSearchVal(""); } };
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 28px", background: "rgba(255,255,255,0.04)", borderBottom: "1px solid rgba(255,255,255,0.08)", borderRadius: "24px 24px 0 0" }}>
      {/* Left — logo */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <LungIcon size={20} />
        <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 18, color: "#fff", textTransform: "uppercase", letterSpacing: "0.04em" }}>PRANVAAYU</span>
      </div>
      {/* Center — nav + always-visible search */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button className={`nav-icon ${view === "personal" ? "active" : ""}`} onClick={() => setView("personal")} title="Dashboard"><HomeIcon /></button>
        <form onSubmit={handleSubmit} style={{ display: "flex", alignItems: "center", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12, padding: "4px 6px 4px 12px", transition: "border .2s, box-shadow .2s" }}
          onFocus={e => { e.currentTarget.style.borderColor = "rgba(74,222,170,0.5)"; e.currentTarget.style.boxShadow = "0 0 12px rgba(74,222,170,0.15)"; }}
          onBlur={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)"; e.currentTarget.style.boxShadow = "none"; }}>
          <SearchIcon />
          <input value={searchVal} onChange={e => setSearchVal(e.target.value)} placeholder="Search any city..."
            style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 13, color: "#fff", background: "transparent", border: "none", padding: "5px 10px", width: 180, outline: "none" }} />
          <button type="submit" style={{ background: "rgba(74,222,170,0.25)", border: "1px solid rgba(74,222,170,0.40)", borderRadius: 8, padding: "5px 12px", cursor: "pointer", color: "#4ADEAA", fontFamily: "'DM Sans'", fontSize: 11, fontWeight: 600, whiteSpace: "nowrap" }}>Go</button>
        </form>
        <button className={`nav-icon ${view === "analytics" ? "active" : ""}`} onClick={() => setView("analytics")} title="Analytics"><ChartIcon /></button>
        <button className={`nav-icon ${alertsOpen ? "active" : ""}`} onClick={() => setAlertsOpen(o => !o)} title="Alerts" style={{ position: "relative" }}>
          <BellIcon /><span style={{ position: "absolute", top: 2, right: 2, width: 7, height: 7, borderRadius: "50%", background: "#EF4444" }} />
        </button>
      </div>
      {/* Right — location + date/time & user */}
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}><PinIcon size={12} /><span style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "rgba(255,255,255,0.6)" }}>{city}</span></div>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 13, color: "rgba(255,255,255,0.6)" }}>{fmt} | {hrs}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 32, height: 32, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.3)", background: "linear-gradient(135deg, #667eea, #764ba2)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 12, color: "#fff" }}>SR</div>
          <div>
            <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 13, color: "#fff" }}>Sam Ross</div>
            <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 11, color: "rgba(255,255,255,0.5)" }}>Patient</div>
          </div>
          <ChevronDown />
        </div>
      </div>
    </div>
  );
}

/* ─── HERO SECTION ─── */
function HeroSection({ state, animKey }) {
  return (
    <div style={{ position: "relative", padding: "36px 32px", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <HeroBgLayers bgType={state.bgType} key={`bg-${animKey}`} />
      {/* Condition text stack */}
      <div style={{ position: "relative", zIndex: 10 }}>
        <h1 style={{
          fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 56, color: "#fff", lineHeight: 1.05, margin: 0,
          animation: "fadeInUp .6s ease",
        }} key={`cond-${animKey}`}>{state.condition}</h1>
        <p style={{ fontFamily: "'Syne',sans-serif", fontWeight: 400, fontSize: 22, color: "rgba(255,255,255,0.8)", marginTop: 4 }}>{state.subtitle}</p>
        <p style={{
          fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 13, color: "rgba(255,255,255,0.55)",
          lineHeight: 1.6, maxWidth: 340, marginTop: 8,
        }}>{state.description}</p>
      </div>
      {/* AQI Number + location */}
      <div style={{ position: "relative", zIndex: 10, marginTop: 32 }}>
        <div key={`aqi-${animKey}`} style={{ animation: "countUp 1s ease-out" }}>
          <span style={{
            fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 80, color: state.aqiColor,
            lineHeight: 1, display: "block",
          }}>{state.aqi}</span>
        </div>
        <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 400, fontSize: 18, color: "rgba(255,255,255,0.5)" }}>
          {state.aqi > 100 ? "↑ +12" : state.aqi > 50 ? "↓ -8" : "↓ -3"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <PinIcon /><span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 14, color: "#fff" }}>Mumbai, IN</span>
          </div>
          <span style={{
            fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fontSize: 12,
            color: state.aqiColor,
            background: `${state.aqiColor}20`, border: `1px solid ${state.aqiColor}80`,
            padding: "3px 10px", borderRadius: 20,
          }}>AQI: {state.aqi}</span>
        </div>
      </div>
    </div>
  );
}

/* ─── PM2.5 WIDGET ─── */
function PM25Widget({ state, animKey }) {
  const data = PM25_SPARK;
  const maxVal = Math.max(...data);
  const minVal = Math.min(...data);
  const svgW = 260, svgH = 52;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * svgW;
    const y = svgH - ((v - minVal) / (maxVal - minVal + 1)) * (svgH - 6) - 3;
    return `${x},${y}`;
  }).join(" ");

  const areaPoints = `0,${svgH} ${points} ${svgW},${svgH}`;
  const barMax = Math.max(...BAR_DATA);

  return (
    <div className="widget-card" style={{ animation: `fadeInUp .5s ease ${0.1}s both` }}>
      {/* Top row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <SensorIcon />
          <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.50)" }}>PM2.5 Level</span>
        </div>
        <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 600, fontSize: 20, color: "#fff" }}>{state.pm25} µg/m³</span>
      </div>
      {/* Sparkline */}
      <svg width="100%" height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} preserveAspectRatio="none" style={{ display: "block", marginBottom: 12 }}>
        <polygon points={areaPoints} fill="rgba(74,222,170,0.15)" />
        <polyline key={`spark-${animKey}`} className="sparkline-draw" points={points}
          fill="none" stroke="rgba(255,255,255,0.90)" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {/* Bar mini chart */}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 36, marginBottom: 12 }}>
        {BAR_DATA.map((v, i) => {
          const h = 8 + (v / barMax) * 28;
          const isTop = BAR_DATA.slice().sort((a, b) => b - a).slice(0, 3).includes(v) && v > 80;
          return <div key={i} style={{
            width: 6, height: h, borderRadius: 3,
            background: isTop ? "rgba(249,115,22,0.80)" : "rgba(255,255,255,0.20)",
            transition: "height .3s ease",
          }} />;
        })}
      </div>
      {/* Pollutant pills */}
      <div style={{ display: "flex", gap: 8 }}>
        <span style={{
          fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase",
          color: "rgba(255,255,255,0.80)", background: "rgba(255,255,255,0.08)",
          padding: "4px 10px", borderRadius: 8,
        }}>NO₂: {state.no2} ppb</span>
        <span style={{
          fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase",
          color: "rgba(255,255,255,0.80)", background: "rgba(255,255,255,0.08)",
          padding: "4px 10px", borderRadius: 8,
        }}>O₃: {state.o3} ppb</span>
      </div>
    </div>
  );
}

/* ─── LUNG RISK GAUGE ─── */
function LungRiskGauge({ riskScore, animKey }) {
  const r = riskLabel(riskScore);
  const radius = 70;
  const stroke = 10;
  const cx = 120, cy = 85;
  const circumference = Math.PI * radius;
  const filled = (riskScore / 100) * circumference;
  const offset = circumference - filled;

  // Position of current dot on arc
  const angle = Math.PI - (riskScore / 100) * Math.PI;
  const dotX = cx + radius * Math.cos(angle);
  const dotY = cy - radius * Math.sin(angle);

  return (
    <div className="widget-card" style={{ animation: `fadeInUp .5s ease ${0.2}s both` }}>
      {/* Top row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <LungIcon size={16} />
          <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.50)" }}>Lung Health Risk</span>
        </div>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fontSize: 13, color: r.color }}>{r.text}</span>
      </div>
      {/* Gauge SVG */}
      <svg width="100%" height="110" viewBox="0 0 240 120" style={{ display: "block" }}>
        <defs>
          <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4ADEAA" />
            <stop offset="50%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#EF4444" />
          </linearGradient>
        </defs>
        {/* Background arc */}
        <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} strokeLinecap="round" />
        {/* Foreground arc */}
        <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none" stroke="url(#gaugeGrad)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          key={`gauge-${animKey}`}
          style={{
            "--gauge-full": circumference,
            "--gauge-target": offset,
            animation: "gaugeArc 1.2s ease-out",
          }} />
        {/* End dots */}
        <circle cx={cx - radius} cy={cy} r="4" fill="#4ADEAA" />
        <circle cx={cx + radius} cy={cy} r="4" fill="#EF4444" />
        {/* Current position */}
        <circle cx={dotX} cy={dotY} r="6" fill="#fff" stroke={r.color} strokeWidth="2" />
        {/* Center text */}
        <text x={cx} y={cy + 2} textAnchor="middle" style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 28, fill: "#fff" }}>{riskScore}</text>
        <text x={cx} y={cy + 18} textAnchor="middle" style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 11, fill: "rgba(255,255,255,0.5)" }}>/100 risk score</text>
      </svg>
      {/* Mini stats */}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 12, color: "rgba(255,255,255,0.65)" }}>Exposure Hours: {(riskScore * 0.084).toFixed(1)}h</span>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 12, color: "rgba(255,255,255,0.65)" }}>Lung Function Est: {Math.max(60, 100 - riskScore * 0.3).toFixed(0)}%</span>
      </div>
    </div>
  );
}

/* ─── EXPOSURE TIMELINE ─── */
function ExposureTimeline() {
  const colW = 100 / 7;
  // Spline Y positions for the bubbles (centered vertically in middle area)
  const bubbleY = 88; // center of the bubble row
  const svgW = 700;
  const spacing = svgW / 7;
  const splinePoints = FORECAST.map((_, i) => `${spacing * i + spacing / 2},${bubbleY / 2}`).join(" ");

  return (
    <div style={{
      borderTop: "1px solid rgba(255,255,255,0.08)",
      background: "rgba(0,0,0,0.15)",
      padding: "16px 28px",
      position: "relative",
      animation: "fadeInUp .5s ease .3s both",
    }}>
      {/* Spline SVG behind */}
      <svg width="100%" height="0" viewBox={`0 0 ${svgW} ${bubbleY}`} preserveAspectRatio="none" style={{
        position: "absolute", top: 60, left: 0, right: 0,
        height: 40, pointerEvents: "none",
      }}>
        <polyline points={splinePoints}
          fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", textAlign: "center", position: "relative", zIndex: 2 }}>
        {FORECAST.map((f, i) => {
          const c = aqiColor(f.aqi);
          return (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <span style={{
                fontFamily: "'DM Sans',sans-serif", fontWeight: f.today ? 700 : 400, fontSize: 12,
                color: f.today ? "#fff" : "rgba(255,255,255,0.6)",
              }}>{f.day}</span>
              <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 600, fontSize: 18, color: c }}>{f.aqi}</span>
              <div style={{
                width: 40, height: 40, borderRadius: "50%",
                background: "rgba(255,255,255,0.10)",
                border: f.today ? "1.5px solid rgba(74,222,170,0.80)" : "1px solid rgba(255,255,255,0.15)",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: f.today ? "0 0 12px rgba(74,222,170,0.25)" : "none",
                animation: f.today ? "pulseGlow 2s infinite" : "none",
              }}>
                {forecastIcon(f.level)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── ALERTS PANEL ─── */
function AlertsPanel({ open, airData }) {
  const pm = airData?.pm2_5 || 168;
  const no2 = airData?.no2 || 42;
  const alerts = [
    { color: "#EF4444", title: "High PM2.5 Alert", sub: `${pm.toFixed(0)} µg/m³ — Avoid outdoor activity`, time: "Now", icon: <LungExclaim /> },
    { color: "#FACC15", title: "NO₂ Elevated", sub: `${no2.toFixed(0)} ppb — Limit exposure if asthmatic`, time: "15 min ago", icon: <LungExclaim /> },
    { color: "#4ADEAA", title: "Wear N95 Mask", sub: "High particulate forecast until 6 PM", time: "Tip", icon: <LungIcon size={16} color="#4ADEAA" /> },
  ];
  return (
    <div style={{ position: "absolute", top: 70, right: -12, width: 280, zIndex: 50, transform: open ? "translateX(0)" : "translateX(340px)", transition: "transform 0.4s ease-out", display: "flex", flexDirection: "column", gap: 8 }}>
      {alerts.map((a, i) => (
        <div key={i} style={{ background: "rgba(255,255,255,0.07)", backdropFilter: "blur(12px)", border: "1px solid rgba(255,255,255,0.10)", borderRadius: 12, padding: "12px 14px", borderLeft: `4px solid ${a.color}`, animation: open ? `slideInRight .4s ease ${i * 0.1}s both` : "none" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>{a.icon}<span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 700, fontSize: 13, color: "#fff" }}>{a.title}</span></div>
            <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 10, color: a.color, background: `${a.color}20`, padding: "2px 8px", borderRadius: 8 }}>{a.time}</span>
          </div>
          <p style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 11, color: "rgba(255,255,255,0.65)", margin: 0 }}>{a.sub}</p>
        </div>
      ))}
    </div>
  );
}

/* ─── WEATHER CARD COMPONENTS ─── */
const WLabel = ({ children }) => <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.50)", marginBottom: 6 }}>{children}</div>;
const WVal = ({ children, color = "#fff" }) => <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 24, color }}>{children}</span>;
const WSub = ({ children }) => <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 12, color: "rgba(255,255,255,0.60)" }}>{children}</span>;

function TempCard({ w }) {
  const t = w?.main?.temp ?? "--", fl = w?.main?.feels_like ?? "--", mn = w?.main?.temp_min ?? "--", mx = w?.main?.temp_max ?? "--";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .05s both" }}>
      <WLabel>🌡 Air Temperature</WLabel>
      <WVal>{typeof t === "number" ? t.toFixed(1) : t}°C</WVal>
      <div style={{ display: "flex", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
        <WSub>Feels {typeof fl === "number" ? fl.toFixed(1) : fl}°C</WSub>
        <WSub>↓{typeof mn === "number" ? mn.toFixed(0) : mn}° ↑{typeof mx === "number" ? mx.toFixed(0) : mx}°</WSub>
      </div>
      {typeof t === "number" && <div style={{ marginTop: 8, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.min(100, ((t + 10) / 60) * 100)}%`, borderRadius: 2, background: "linear-gradient(90deg,#60A5FA,#FACC15,#EF4444)" }} /></div>}
    </div>
  );
}
function HumidityCard({ w }) {
  const rh = w?.main?.humidity ?? "--", t = w?.main?.temp;
  const dp = typeof t === "number" && typeof rh === "number" ? calcDewPoint(t, rh) : "--";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .1s both" }}>
      <WLabel>💧 Humidity</WLabel>
      <WVal color="#60A5FA">{rh}%</WVal>
      <div style={{ marginTop: 8 }}><WSub>Dew Point: {dp}°C</WSub></div>
      {typeof rh === "number" && <div style={{ marginTop: 8, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${rh}%`, borderRadius: 2, background: "linear-gradient(90deg,#4ADEAA,#60A5FA)" }} /></div>}
    </div>
  );
}
function PressureCard({ w, prevPressure }) {
  const p = w?.main?.pressure ?? "--", sl = w?.main?.sea_level || p;
  const trend = prevPressure && typeof p === "number" ? (p > prevPressure ? "↑ Rising" : p < prevPressure ? "↓ Falling" : "→ Stable") : "→ Stable";
  const tc = trend.includes("Rising") ? "#4ADEAA" : trend.includes("Falling") ? "#F97316" : "#FACC15";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .15s both" }}>
      <WLabel>🔘 Atmospheric Pressure</WLabel>
      <WVal>{p}</WVal><span style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 13, color: "rgba(255,255,255,0.5)" }}> hPa</span>
      <div style={{ marginTop: 8, display: "flex", gap: 12 }}>
        <WSub>Sea Level: {sl} hPa</WSub>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fontSize: 12, color: tc }}>{trend}</span>
      </div>
    </div>
  );
}
function WindCard({ w }) {
  const sp = w?.wind?.speed ?? "--", gs = w?.wind?.gust ?? "N/A", dg = w?.wind?.deg ?? 0;
  const dir = typeof dg === "number" ? degToCardinal(dg) : "--";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .2s both" }}>
      <WLabel>🌬 Wind</WLabel>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <WVal>{typeof sp === "number" ? sp.toFixed(1) : sp}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "rgba(255,255,255,0.5)" }}>m/s</span>
        <svg width="36" height="36" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" /><text x="18" y="8" textAnchor="middle" style={{ fontSize: 6, fill: "rgba(255,255,255,0.4)" }}>N</text><line x1="18" y1="18" x2={18 + 12 * Math.sin(dg * Math.PI / 180)} y2={18 - 12 * Math.cos(dg * Math.PI / 180)} stroke="#4ADEAA" strokeWidth="2" strokeLinecap="round" /><circle cx="18" cy="18" r="2" fill="#4ADEAA" /></svg>
      </div>
      <div style={{ marginTop: 6, display: "flex", gap: 12 }}><WSub>Gust: {gs} m/s</WSub><WSub>Dir: {dir} ({dg}°)</WSub></div>
    </div>
  );
}
function PrecipCard({ w }) {
  const rain = w?.rain?.["1h"] ?? 0, snow = w?.snow?.["1h"] ?? 0;
  const rate = rain > 0 ? `${rain} mm/hr` : "None";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .25s both" }}>
      <WLabel>🌧 Precipitation</WLabel>
      <WVal color={rain > 0 ? "#60A5FA" : "#4ADEAA"}>{rain.toFixed(1)}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "rgba(255,255,255,0.5)" }}> mm</span>
      <div style={{ marginTop: 8, display: "flex", gap: 12 }}><WSub>Rate: {rate}</WSub>{snow > 0 && <WSub>Snow: {snow} mm</WSub>}</div>
    </div>
  );
}
function CloudCard({ w }) {
  const cl = w?.clouds?.all ?? "--", desc = w?.weather?.[0]?.description ?? "N/A";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .3s both" }}>
      <WLabel>☁ Cloud Cover</WLabel>
      <WVal>{cl}%</WVal>
      <div style={{ marginTop: 6 }}><WSub>Type: {desc}</WSub></div>
      {typeof cl === "number" && <div style={{ marginTop: 8, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${cl}%`, borderRadius: 2, background: "rgba(255,255,255,0.35)" }} /></div>}
    </div>
  );
}
function VisCard({ w }) {
  const v = w?.visibility != null ? (w.visibility / 1000).toFixed(1) : "--";
  const pct = w?.visibility != null ? Math.min(100, (w.visibility / 10000) * 100) : 0;
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .35s both" }}>
      <WLabel>👁 Visibility</WLabel>
      <WVal>{v}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "rgba(255,255,255,0.5)" }}> km</span>
      <div style={{ marginTop: 8, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${pct}%`, borderRadius: 2, background: "linear-gradient(90deg,#F97316,#4ADEAA)" }} /></div>
    </div>
  );
}
function UVCard({ w }) {
  const hr = new Date().getHours(), cl = w?.clouds?.all ?? 50;
  const uv = estimateUV(cl, hr), sol = estimateSolar(uv, cl);
  const uvColor = uv <= 2 ? "#4ADEAA" : uv <= 5 ? "#FACC15" : uv <= 7 ? "#F97316" : "#EF4444";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .4s both" }}>
      <WLabel>☀ UV & Solar Radiation</WLabel>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><WVal color={uvColor}>{uv}</WVal><WSub>UV Index</WSub></div>
      <div style={{ marginTop: 6 }}><WSub>Solar Irradiance: ~{sol} W/m²</WSub></div>
      <div style={{ marginTop: 8, display: "flex", gap: 2 }}>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i <= uv ? (i <= 2 ? "#4ADEAA" : i <= 5 ? "#FACC15" : i <= 7 ? "#F97316" : "#EF4444") : "rgba(255,255,255,0.10)" }} />)}</div>
    </div>
  );
}
function AirDetailCard({ air }) {
  const c = air || {};
  const items = [
    { label: "PM2.5", val: (c.pm2_5 || 0).toFixed(1), unit: "µg/m³", color: aqiColor(calcAQIfromPM25(c.pm2_5 || 0)) },
    { label: "PM10", val: (c.pm10 || 0).toFixed(1), unit: "µg/m³", color: "#60A5FA" },
    { label: "CO", val: (c.co || 0).toFixed(0), unit: "µg/m³", color: "#A78BFA" },
    { label: "NO₂", val: (c.no2 || 0).toFixed(1), unit: "µg/m³", color: "#FACC15" },
    { label: "O₃", val: (c.o3 || 0).toFixed(1), unit: "µg/m³", color: "#4ADEAA" },
    { label: "SO₂", val: (c.so2 || 0).toFixed(1), unit: "µg/m³", color: "#F97316" },
  ];
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .45s both", gridColumn: "span 2" }}>
      <WLabel>🛡 Air Quality Pollutants</WLabel>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, marginTop: 4 }}>
        {items.map(it => (
          <div key={it.label} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: "8px 10px" }}>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "rgba(255,255,255,0.45)", textTransform: "uppercase", marginBottom: 2 }}>{it.label}</div>
            <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 18, color: it.color }}>{it.val}</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "rgba(255,255,255,0.4)", marginLeft: 3 }}>{it.unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}


/* ─── ANALYTICS PANEL ─── */
function AnalyticsPanel() {
  const svgW = 500, svgH = 200;
  const maxAQI = 200;
  const aqiPoints = AQI_30.map((v, i) => {
    const x = (i / (AQI_30.length - 1)) * svgW;
    const y = svgH - (v / maxAQI) * svgH;
    return `${x},${y}`;
  }).join(" ");
  const aqiArea = `0,${svgH} ${aqiPoints} ${svgW},${svgH}`;

  const erPoints = ER_VISITS.map((v, i) => {
    const x = (i / (ER_VISITS.length - 1)) * svgW;
    const y = svgH - (v / 60) * svgH;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div style={{ padding: "36px 32px", animation: "fadeInUp .5s ease", overflowY: "auto", maxHeight: "100%" }}>
      <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 32, color: "#fff", margin: "0 0 4px" }}>Public Health Analytics</h2>
      <p style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 14, color: "rgba(255,255,255,0.6)", marginBottom: 24 }}>Regional AQI & Respiratory Disease Correlation</p>

      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 20, marginBottom: 24 }}>
        {/* Left — chart */}
        <div className="widget-card">
          <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.50)", marginBottom: 12 }}>30-Day AQI Trend vs ER Visits</div>
          <svg width="100%" height={svgH + 30} viewBox={`-30 -10 ${svgW + 40} ${svgH + 30}`} preserveAspectRatio="none" style={{ display: "block" }}>
            {/* Y axis labels */}
            {[0, 50, 100, 150, 200].map(v => (
              <g key={v}>
                <text x="-8" y={svgH - (v / maxAQI) * svgH + 3} textAnchor="end" style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 10, fill: "rgba(255,255,255,0.4)" }}>{v}</text>
                <line x1="0" y1={svgH - (v / maxAQI) * svgH} x2={svgW} y2={svgH - (v / maxAQI) * svgH} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
              </g>
            ))}
            {/* X axis labels every 5th day */}
            {AQI_30.map((_, i) => i % 5 === 0 ? (
              <text key={i} x={(i / (AQI_30.length - 1)) * svgW} y={svgH + 16} textAnchor="middle" style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 10, fill: "rgba(255,255,255,0.4)" }}>Day {i + 1}</text>
            ) : null)}
            {/* AQI Area */}
            <polygon points={aqiArea} fill="rgba(249,115,22,0.25)" />
            <polyline points={aqiPoints} fill="none" stroke="rgba(249,115,22,0.90)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            {/* ER Visits dashed */}
            <polyline points={erPoints} fill="none" stroke="rgba(239,68,68,0.90)" strokeWidth="1.5" strokeDasharray="5,3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <div style={{ width: 12, height: 3, background: "rgba(249,115,22,0.90)", borderRadius: 2 }} />
              <span style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 10, color: "rgba(255,255,255,0.5)" }}>AQI</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <div style={{ width: 12, height: 0, borderTop: "2px dashed rgba(239,68,68,0.90)" }} />
              <span style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 10, color: "rgba(255,255,255,0.5)" }}>ER Visits</span>
            </div>
          </div>
        </div>

        {/* Right — stat cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Affected Residents */}
          <div className="widget-card" style={{ animation: "fadeInUp .5s ease .1s both" }}>
            <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.50)", marginBottom: 6 }}>Affected Residents</div>
            <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 28, color: "#F97316" }}>24,800</span>
            <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 12, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>within 5km radius</div>
          </div>
          {/* Avg AQI */}
          <div className="widget-card" style={{ animation: "fadeInUp .5s ease .2s both" }}>
            <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.50)", marginBottom: 6 }}>Avg. AQI This Week</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 28, color: "#FACC15" }}>142</span>
              <span style={{
                fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fontSize: 12, color: "#EF4444",
                background: "rgba(239,68,68,0.15)", padding: "2px 8px", borderRadius: 8,
              }}>+18%</span>
            </div>
            {/* Mini bar */}
            <div style={{ display: "flex", gap: 2, marginTop: 8 }}>
              <div style={{ height: 4, flex: 1, borderRadius: 2, background: "rgba(255,255,255,0.12)" }}>
                <div style={{ height: "100%", width: "71%", borderRadius: 2, background: "linear-gradient(90deg, #FACC15, #F97316)" }} />
              </div>
            </div>
          </div>
          {/* Most Affected */}
          <div className="widget-card" style={{ animation: "fadeInUp .5s ease .3s both" }}>
            <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.50)", marginBottom: 8 }}>Most Affected Group</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ display: "flex", gap: 6, flex: 1, flexWrap: "wrap" }}>
                <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fontSize: 12, color: "#fff", background: "rgba(239,68,68,0.20)", padding: "4px 10px", borderRadius: 8, border: "1px solid rgba(239,68,68,0.3)" }}>Children (0–12)</span>
                <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fontSize: 12, color: "#fff", background: "rgba(249,115,22,0.20)", padding: "4px 10px", borderRadius: 8, border: "1px solid rgba(249,115,22,0.3)" }}>Elderly (65+)</span>
              </div>
              {/* Mini pie */}
              <svg width="60" height="60" viewBox="0 0 60 60">
                <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(239,68,68,0.80)" strokeWidth="8" strokeDasharray={`${0.45 * 150.8} ${150.8}`} strokeDashoffset="0" transform="rotate(-90 30 30)" />
                <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(249,115,22,0.80)" strokeWidth="8" strokeDasharray={`${0.30 * 150.8} ${150.8}`} strokeDashoffset={`${-0.45 * 150.8}`} transform="rotate(-90 30 30)" />
                <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(250,204,21,0.80)" strokeWidth="8" strokeDasharray={`${0.25 * 150.8} ${150.8}`} strokeDashoffset={`${-0.75 * 150.8}`} transform="rotate(-90 30 30)" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Preventive suggestions */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
        {[
          { emoji: "🌿", title: "Stay Indoors During Peak Hours", desc: "12PM – 4PM has the highest outdoor PM2.5 concentration. Close windows and use recirculated air." },
          { emoji: "🏠", title: "Use Air Purifier — HEPA Filter", desc: "HEPA filters capture 99.97% of particles down to 0.3µm. Recommended for bedrooms and living areas." },
          { emoji: "💊", title: "Consult Pulmonologist", desc: "If experiencing persistent cough, shortness of breath, or wheezing, seek immediate medical advice." },
        ].map((s, i) => (
          <div key={i} className="widget-card" style={{ animation: `fadeInUp .5s ease ${0.4 + i * 0.1}s both` }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>{s.emoji}</div>
            <div style={{ fontFamily: "'Syne',sans-serif", fontWeight: 600, fontSize: 15, color: "#fff", marginBottom: 6 }}>{s.title}</div>
            <p style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 12, color: "rgba(255,255,255,0.65)", lineHeight: 1.5, margin: 0 }}>{s.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── MAIN DASHBOARD ─── */
function PranvaayuDashboard() {
  const [city, setCity] = useState(DEFAULT_CITY);
  const [weatherData, setWeatherData] = useState(null);
  const [airData, setAirData] = useState(null);
  const [forecastData, setForecastData] = useState(null);
  const [prevPressure, setPrevPressure] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("personal");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [time, setTime] = useState(new Date());
  const [animKey, setAnimKey] = useState(0);

  const fetchData = useCallback(async (targetCity) => {
    const c = targetCity || city;
    setLoading(true);
    try {
      // Fetch weather first to get lat/lon for air pollution API
      const wRes = await fetch(WEATHER_URL(c));
      const w = await wRes.json();
      if (w.cod && w.cod !== 200 && w.cod !== "200") { alert(`City "${c}" not found. Please try another name.`); setLoading(false); return; }
      const lat = w.coord.lat, lon = w.coord.lon;
      const [aRes, fRes] = await Promise.all([fetch(AIR_URL(lat, lon)), fetch(FORECAST_URL(c))]);
      const a = await aRes.json(), f = await fRes.json();
      if (w.main) { setPrevPressure(p => weatherData?.main?.pressure || p); setWeatherData(w); }
      if (a.list?.[0]) setAirData(a.list[0].components);
      if (f.list) setForecastData(f.list);
    } catch (e) { console.error("API fetch error:", e); }
    setLoading(false);
    setAnimKey(k => k + 1);
  }, [city]);

  const handleSearch = (newCity) => { setCity(newCity); fetchData(newCity); };

  useEffect(() => { fetchData(); const iv = setInterval(() => fetchData(), 300000); return () => clearInterval(iv); }, []);
  useEffect(() => { const t = setInterval(() => setTime(new Date()), 1000); return () => clearInterval(t); }, []);

  const pm25 = airData?.pm2_5 || 0;
  const computedAQI = calcAQIfromPM25(pm25);
  const bgType = getBgType(computedAQI);
  const condInfo = getCondition(computedAQI);
  const aqiCol = aqiColor(computedAQI);
  const riskScore = Math.min(100, Math.round(computedAQI * 0.45));
  const cityName = weatherData?.name || "Mumbai";
  const country = weatherData?.sys?.country || "IN";

  // Build currentState for HeroSection compatibility
  const currentState = {
    condition: condInfo.condition, subtitle: condInfo.subtitle, description: condInfo.desc,
    aqi: computedAQI, pm25, bgType, aqiColor: aqiCol, riskScore,
    no2: airData?.no2 || 0, o3: airData?.o3 || 0,
  };

  // Build 5-day forecast from API
  const dailyForecast = [];
  if (forecastData) {
    const days = {};
    forecastData.forEach(item => {
      const d = new Date(item.dt * 1000).toLocaleDateString("en-US", { weekday: "short" });
      if (!days[d]) days[d] = { temps: [], icons: [], descs: [] };
      days[d].temps.push(item.main.temp);
      days[d].icons.push(item.weather[0]?.icon);
      days[d].descs.push(item.weather[0]?.description);
    });
    const dayNames = Object.keys(days).slice(0, 7);
    const todayStr = new Date().toLocaleDateString("en-US", { weekday: "short" });
    dayNames.forEach(d => {
      const avg = Math.round(days[d].temps.reduce((a, b) => a + b, 0) / days[d].temps.length);
      const level = avg <= 25 ? "good" : avg <= 32 ? "moderate" : "unhealthy";
      dailyForecast.push({ day: d, aqi: avg, level, today: d === todayStr });
    });
  }
  const timelineForecast = dailyForecast.length > 0 ? dailyForecast : FORECAST;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: globalCSS }} />
      <div style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#050810", fontFamily: "'DM Sans',sans-serif" }}>
        <BackgroundScene bgType={bgType} />
        <div style={{ position: "relative", zIndex: 10, width: "min(96vw, 1280px)", height: "min(94vh, 820px)", background: "rgba(10,14,26,0.72)", backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)", border: "1px solid rgba(255,255,255,0.10)", borderRadius: 24, boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06), 0 40px 80px rgba(0,0,0,0.5)", display: "grid", gridTemplateRows: "56px 1fr", overflow: "hidden" }}>
          <Header time={time} view={view} setView={setView} alertsOpen={alertsOpen} setAlertsOpen={setAlertsOpen} city={`${cityName}, ${country}`} onSearch={handleSearch} />
          <AlertsPanel open={alertsOpen} airData={airData} />

          {loading ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.5)", fontFamily: "'Syne'", fontSize: 20 }}>
              <span style={{ animation: "pulseGlow 1.5s infinite" }}>Loading live data...</span>
            </div>
          ) : view === "personal" ? (
            <div style={{ overflowY: "auto", overflowX: "hidden" }}>
              {/* HERO — compact */}
              <div style={{ position: "relative", padding: "28px 32px 20px", overflow: "hidden", display: "flex", justifyContent: "space-between", alignItems: "flex-end", minHeight: 200 }}>
                <HeroBgLayers bgType={bgType} key={`bg-${animKey}`} />
                <div style={{ position: "relative", zIndex: 10, flex: 1 }}>
                  <h1 style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 44, color: "#fff", lineHeight: 1.05, margin: 0, animation: "fadeInUp .6s ease" }} key={`c-${animKey}`}>{currentState.condition}</h1>
                  <p style={{ fontFamily: "'Syne'", fontWeight: 400, fontSize: 18, color: "rgba(255,255,255,0.8)", marginTop: 4 }}>{currentState.subtitle}</p>
                  <p style={{ fontFamily: "'DM Sans'", fontWeight: 400, fontSize: 13, color: "rgba(255,255,255,0.55)", lineHeight: 1.6, maxWidth: 380, marginTop: 6 }}>{currentState.description}</p>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
                    <PinIcon /><span style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 14, color: "#fff" }}>{cityName}, {country}</span>
                    <span style={{ fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 12, color: aqiCol, background: `${aqiCol}20`, border: `1px solid ${aqiCol}80`, padding: "3px 10px", borderRadius: 20 }}>AQI: {computedAQI}</span>
                  </div>
                </div>
                <div style={{ position: "relative", zIndex: 10, textAlign: "right" }}>
                  <div key={`aq-${animKey}`} style={{ animation: "countUp 1s ease-out" }}>
                    <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 72, color: aqiCol, lineHeight: 1 }}>{computedAQI}</span>
                  </div>
                  {weatherData?.main && <div style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 32, color: "#fff", marginTop: 4 }}>{weatherData.main.temp.toFixed(1)}°C</div>}
                  <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>{weatherData?.weather?.[0]?.description || ""}</div>
                </div>
              </div>

              {/* SECTION LABEL */}
              <div style={{ padding: "8px 32px 4px", fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "rgba(255,255,255,0.35)" }}>Weather Parameters</div>

              {/* WEATHER GRID */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, padding: "8px 28px 16px" }}>
                <TempCard w={weatherData} />
                <HumidityCard w={weatherData} />
                <PressureCard w={weatherData} prevPressure={prevPressure} />
                <WindCard w={weatherData} />
                <PrecipCard w={weatherData} />
                <CloudCard w={weatherData} />
                <VisCard w={weatherData} />
                <UVCard w={weatherData} />
              </div>

              {/* AIR QUALITY SECTION */}
              <div style={{ padding: "0 32px 4px", fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "rgba(255,255,255,0.35)" }}>Air Quality</div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, padding: "8px 28px 16px" }}>
                <AirDetailCard air={airData} />
                <LungRiskGauge riskScore={riskScore} animKey={animKey} />
              </div>

              {/* PM2.5 + FORECAST */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, padding: "0 28px 16px" }}>
                <PM25Widget state={currentState} animKey={animKey} />
                <div className="widget-card" style={{ animation: "fadeInUp .5s ease .3s both" }}>
                  <WLabel>📊 Forecast Overview</WLabel>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                    {timelineForecast.slice(0, 7).map((f, i) => {
                      const c = typeof f.aqi === "number" ? aqiColor(f.aqi) : "#fff";
                      return (
                        <div key={i} style={{ textAlign: "center", flex: 1 }}>
                          <div style={{ fontFamily: "'DM Sans'", fontWeight: f.today ? 700 : 400, fontSize: 11, color: f.today ? "#fff" : "rgba(255,255,255,0.5)" }}>{f.day}</div>
                          <div style={{ fontFamily: "'Syne'", fontWeight: 600, fontSize: 16, color: c, marginTop: 2 }}>{f.aqi}°</div>
                          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "rgba(255,255,255,0.10)", border: f.today ? "1.5px solid rgba(74,222,170,0.80)" : "1px solid rgba(255,255,255,0.12)", display: "flex", alignItems: "center", justifyContent: "center", margin: "4px auto 0", animation: f.today ? "pulseGlow 2s infinite" : "none" }}>
                            {forecastIcon(f.level)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* BOTTOM TIMELINE */}
              <ExposureTimeline />
            </div>
          ) : (
            <div style={{ gridRow: "2 / 4", overflow: "auto" }}><AnalyticsPanel /></div>
          )}
        </div>
      </div>
    </>
  );
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<PranvaayuDashboard />);

