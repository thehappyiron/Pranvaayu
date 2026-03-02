import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF, Center, Environment, OrbitControls } from '@react-three/drei';
import Login from './Login';
import { useAuth } from './AuthContext';
import { db } from './firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc, setDoc } from 'firebase/firestore';
import Chatbot from './Chatbot';
import AiPredictor from './AiPredictor';
import HealthProfile from './HealthProfile';
import AqiHeatmap from './AqiHeatmap';
import brandLogo from './assets/logo.png';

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

/* ─── API (proxied through Express backend) ─── */
const DEFAULT_CITY = "Mumbai,IN";
const WEATHER_URL = (city) => `/api/weather/${encodeURIComponent(city)}`;
const AIR_URL = (city) => `/api/air/${encodeURIComponent(city)}`;
const FORECAST_URL = (city) => `/api/forecast/${encodeURIComponent(city)}`;
const WEATHER_COORD_URL = (lat, lon) => `/api/weather/coords/${lat}/${lon}`;
const AIR_COORD_URL = (lat, lon) => `/api/air/coords/${lat}/${lon}`;
const FORECAST_COORD_URL = (lat, lon) => `/api/forecast/coords/${lat}/${lon}`;
const AIR_HISTORY_URL = (lat, lon) => `/api/air/history/${lat}/${lon}`;
const HISTORY_URL = (city) => `/api/weather/history/${encodeURIComponent(city)}`;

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
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--text-main)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" />
  </svg>
);
const SensorIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-main)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="12" cy="12" r="3" /><path d="M12 3v3m0 12v3M3 12h3m12 0h3" />
  </svg>
);
const CrosshairIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="4" /><line x1="12" y1="2" x2="12" y2="6" /><line x1="12" y1="18" x2="12" y2="22" /><line x1="2" y1="12" x2="6" y2="12" /><line x1="18" y1="12" x2="22" y2="12" />
  </svg>
);
const ChevronDown = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-dim)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-main)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v5" /><path d="M7 7c-2 1.2-3 3.5-3 6 0 3.5 2 6 5 6h2" /><path d="M17 7c2 1.2 3 3.5 3 6 0 3.5-2 6-5 6h-2" />
    <path d="M9 16c1 1 4 1 6 0" stroke="#4ADEAA" />
  </svg>
);
const LungNeutral = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-main)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v5" /><path d="M7 7c-2 1.2-3 3.5-3 6 0 3.5 2 6 5 6h2" /><path d="M17 7c2 1.2 3 3.5 3 6 0 3.5-2 6-5 6h-2" />
    <path d="M9 16h6" stroke="#FACC15" />
  </svg>
);
const LungSad = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-main)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3v5" /><path d="M7 7c-2 1.2-3 3.5-3 6 0 3.5 2 6 5 6h2" /><path d="M17 7c2 1.2 3 3.5 3 6 0 3.5-2 6-5 6h-2" />
    <path d="M9 17c1-1 4-1 6 0" stroke="#F97316" />
  </svg>
);
const LungCough = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-main)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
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

:root {
  --bg-main: #000;
  --bg-card: rgba(255,255,255,0.07);
  --bg-card-hover: rgba(255,255,255,0.12);
  --bg-card-faint: rgba(255,255,255,0.04);
  --bg-card-fainter: rgba(255,255,255,0.02);
  --bg-card-faintest: rgba(255,255,255,0.01);
  --border-faint: rgba(255,255,255,0.10);
  --border-light: rgba(255,255,255,0.15);
  --border-strong: rgba(255,255,255,0.30);
  --text-main: #ffffff;
  --text-high: rgba(255,255,255,0.85);
  --text-dim: rgba(255,255,255,0.55);
  --text-muted: rgba(255,255,255,0.45);
  --text-faint: rgba(255,255,255,0.30);
  --text-dimmer: rgba(255,255,255,0.20);
  --bg-overlay: rgba(0,0,0,0.6);
  --halo-center: transparent;
  --halo-light: rgba(255,255,255,0.08);
}

[data-theme='light'] {
  --bg-main: #f0f4f8;
  --bg-card: rgba(255,255,255,0.85);
  --bg-card-hover: rgba(255,255,255,1);
  --bg-card-faint: rgba(255,255,255,0.5);
  --bg-card-fainter: rgba(255,255,255,0.3);
  --bg-card-faintest: rgba(255,255,255,0.1);
  --border-faint: rgba(0,0,0,0.05);
  --border-light: rgba(0,0,0,0.1);
  --border-strong: rgba(0,0,0,0.2);
  --text-main: #1a202c;
  --text-high: #2d3748;
  --text-dim: #718096;
  --text-muted: #a0aec0;
  --text-faint: #cbd5e0;
  --text-dimmer: #e2e8f0;
  --bg-overlay: rgba(255,255,255,0.6);
  --halo-light: rgba(0,0,0,0.03);
}

*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
body{margin:0;overflow:hidden;background:var(--bg-main);}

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
@keyframes pulseRing {
  0% { transform: scale(0.8); opacity: 0.8; }
  100% { transform: scale(1.5); opacity: 0; }
}
@keyframes pulseBreath {
  0% { transform: scale(0.85); opacity: 0.8; }
  100% { transform: scale(1.05); opacity: 0.4; }
}
@keyframes gaugeArc {
  from{stroke-dashoffset:var(--gauge-full)}
  to{stroke-dashoffset:var(--gauge-target)}
}
@keyframes rotateCw {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes rotateCcw {
  from { transform: rotate(360deg); }
  to { transform: rotate(0deg); }
}
@keyframes breatheLight {
  0%, 100% { opacity: 0.3; transform: scale(0.9); filter: blur(6px); }
  50% { opacity: 0.8; transform: scale(1.15); filter: blur(12px); }
}
@keyframes logoBreathe {
  0%, 100% { transform: scale(1); opacity: 0.8; }
  50% { transform: scale(1.1); opacity: 1; filter: drop-shadow(0 0 8px rgba(74,222,170,0.6)); }
}
@keyframes locationPulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.2); opacity: 0.4; }
}
@keyframes zenPulse {
  0%, 100% { box-shadow: 0 0 10px rgba(74,222,170,0.2); transform: scale(1); }
  50% { box-shadow: 0 0 20px rgba(74,222,170,0.4); transform: scale(1.02); }
}
@keyframes floatParticle {
@keyframes floatParticle {
  0% { transform: translate(0, 0) scale(0); opacity: 0; }
  20% { opacity: 0.6; transform: translate(20px, -20px) scale(1); }
  80% { opacity: 0.6; transform: translate(80px, -80px) scale(1); }
  100% { transform: translate(100px, -100px) scale(0); opacity: 0; }
}
@keyframes textGlitch {
  0% { transform: translate(0); }
  2% { transform: translate(2px, -1px); filter: brightness(1.2); }
  4% { transform: translate(-1px, 1px); }
  5% { transform: translate(0); }
  100% { transform: translate(0); }
}

.widget-card{
  background:var(--bg-card);
  backdrop-filter:blur(12px);
  -webkit-backdrop-filter:blur(12px);
  border:1px solid var(--border-faint);
  border-radius:20px;
  padding:24px 26px;
  transition:transform .25s,box-shadow .25s;
  content-visibility:auto;
}
.widget-card:hover{
  transform:scale(1.02);
  box-shadow:0 0 20px var(--bg-card);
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
      halo: "radial-gradient(ellipse at center, rgba(71,85,105,0.30) 0%, var(--halo-center) 100%)",
      layer1: "radial-gradient(ellipse at 30% 40%, rgba(71,85,105,0.80) 0%, rgba(15,23,42,0.95) 70%)",
      cloud1: "linear-gradient(135deg, #374151 0%, #1F2937 60%, #111827 100%)",
      cloud1Size: { width: 480, height: 340 },
      cloud1Blur: 3, cloud1Opacity: 0.90,
      cloud2: "linear-gradient(120deg, #1F2937, #111827)",
      cloud2Size: { width: 280, height: 180 },
      sunGlow: null,
    },
    hazy: {
      halo: "radial-gradient(ellipse at center, rgba(100,116,139,0.25) 0%, var(--halo-center) 100%)",
      layer1: "radial-gradient(ellipse at 40% 50%, rgba(100,116,139,0.70) 0%, rgba(30,41,59,0.90) 70%)",
      cloud1: "linear-gradient(120deg, #94A3B8, #64748B)",
      cloud1Size: { width: 420, height: 300 },
      cloud1Blur: 3, cloud1Opacity: 0.65,
      cloud2: "linear-gradient(120deg, #64748B, #475569)",
      cloud2Size: { width: 260, height: 160 },
      sunGlow: null,
    },
    sunny: {
      halo: "radial-gradient(ellipse at center, rgba(147,197,253,0.20) 0%, var(--halo-center) 100%)",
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
function Header({ time, view, setView, alertsOpen, setAlertsOpen, city, onSearch, user, onLogout, onLocate, isLocating, airData }) {
  const fmt = time.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  const hrs = time.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  const [searchVal, setSearchVal] = useState("");

  const aqi = airData ? calcAQIfromPM25(airData.pm2_5 || 0) : 0;
  const zenStatus = aqi <= 50 ? { label: "PRISTINE AIR", color: "#4ADEAA", icon: "🍃" }
    : aqi <= 100 ? { label: "MODERATE", color: "#FACC15", icon: "🌤️" }
      : aqi <= 150 ? { label: "CAUTION", color: "#F97316", icon: "⚠️" }
        : { label: "DANGER", color: "#EF4444", icon: "🚨" };

  const handleSubmit = (e) => { e.preventDefault(); if (searchVal.trim()) { onSearch(searchVal.trim()); setSearchVal(""); } };

  return (
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      padding: "22px 36px", background: "rgba(255,255,255,0.02)",
      backdropFilter: "blur(40px)", WebkitBackdropFilter: "blur(40px)",
      borderBottom: "1px solid rgba(255,255,255,0.08)", borderRadius: "24px 24px 0 0",
      position: "relative", zIndex: 100,
      minHeight: "80px"
    }}>
      {/* Decorative top accent glow */}
      <div style={{ position: "absolute", top: 0, left: "10%", right: "10%", height: "1px", background: "linear-gradient(90deg, transparent, rgba(74,222,170,0.3), transparent)", opacity: 0.5 }} />
      {/* Left — Brand */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ animation: "logoBreathe 4s ease-in-out infinite" }}>
          <img src={brandLogo} alt="Pranvaayu Logo" style={{ width: 44, height: "auto", display: "block" }} />
        </div>
        <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 20, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.08em" }}>PRANVAAYU</span>
      </div>

      {/* Center — Navigation Hub */}
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        {/* Dashboard Button */}
        <button
          onClick={() => setView("personal")}
          style={{
            display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 12,
            background: view === "personal" ? "rgba(255,255,255,0.12)" : "transparent",
            color: view === "personal" ? "#fff" : "rgba(255,255,255,0.5)",
            border: view === "personal" ? "1px solid rgba(255,255,255,0.15)" : "1px solid transparent",
            cursor: "pointer", transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
          }}
        >
          <HomeIcon size={18} />
          <span style={{ fontFamily: "'DM Sans'", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>Dashboard</span>
        </button>

        {/* Search Bar */}
        <form onSubmit={handleSubmit} style={{
          display: "flex", alignItems: "center", background: "rgba(255,255,255,0.06)",
          border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: "4px 6px 4px 14px",
          transition: "all .3s ease", width: 220
        }}
          onFocusCapture={e => { e.currentTarget.style.borderColor = "rgba(74,222,170,0.4)"; e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
          onBlurCapture={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)"; e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}>
          <SearchIcon size={16} color="rgba(255,255,255,0.4)" />
          <input value={searchVal} onChange={e => setSearchVal(e.target.value)} placeholder="Explore any city..."
            style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "#fff", background: "transparent", border: "none", padding: "6px 10px", width: "100%", outline: "none" }} />
        </form>

        {/* Locate Me */}
        <button onClick={onLocate} disabled={isLocating}
          style={{
            display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 12,
            background: isLocating ? "rgba(74,222,170,0.15)" : "rgba(255,255,255,0.04)",
            color: isLocating ? "#4ADEAA" : "rgba(255,255,255,0.6)",
            border: "1px solid rgba(255,255,255,0.08)",
            cursor: "pointer", transition: "all 0.3s"
          }}
        >
          <CrosshairIcon size={16} />
          <span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>{isLocating ? "Locating…" : "Near Me"}</span>
        </button>

        {/* Analytics */}
        <button
          onClick={() => setView("analytics")}
          style={{
            display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 12,
            background: view === "analytics" ? "rgba(255,255,255,0.12)" : "transparent",
            color: view === "analytics" ? "#fff" : "rgba(255,255,255,0.5)",
            border: view === "analytics" ? "1px solid rgba(255,255,255,0.15)" : "1px solid transparent",
            cursor: "pointer", transition: "all 0.3s"
          }}
        >
          <ChartIcon size={18} />
          <span style={{ fontFamily: "'DM Sans'", fontSize: 13, fontWeight: 700, textTransform: "uppercase" }}>Analytics</span>
        </button>

        {/* Alerts */}
        <button
          onClick={() => setAlertsOpen(o => !o)}
          style={{
            display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 12,
            background: alertsOpen ? "rgba(239,68,68,0.12)" : "transparent",
            color: alertsOpen ? "#EF4444" : "rgba(255,255,255,0.5)",
            border: alertsOpen ? "1px solid rgba(239,68,68,0.2)" : "1px solid transparent",
            position: "relative", cursor: "pointer", transition: "all 0.3s"
          }}
        >
          <BellIcon size={18} />
          <span style={{ fontFamily: "'DM Sans'", fontSize: 13, fontWeight: 700, textTransform: "uppercase" }}>Alerts</span>
          {alertsOpen && <span style={{ position: "absolute", top: 6, right: 10, width: 6, height: 6, borderRadius: "50%", background: "#EF4444", animation: "locationPulse 1s infinite" }} />}
        </button>
      </div>

      {/* Right — Zen Status + User */}
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        {/* Zen Breath Feature */}
        <div style={{
          display: "flex", alignItems: "center", gap: 10, padding: "8px 16px", borderRadius: 20,
          background: "rgba(255,255,255,0.05)", border: `1px solid ${zenStatus.color}40`,
          animation: "zenPulse 3s ease-in-out infinite"
        }}>
          <span style={{ fontSize: 16 }}>{zenStatus.icon}</span>
          <span style={{ fontFamily: "'Syne'", fontSize: 12, fontWeight: 700, color: zenStatus.color, letterSpacing: "0.05em" }}>{zenStatus.label}</span>
        </div>

        {/* Location Display — BOLD */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ADEAA", animation: "locationPulse 2s infinite" }} />
            <span style={{ fontFamily: "'Syne'", fontSize: 16, fontWeight: 800, color: "#fff", textTransform: "uppercase", letterSpacing: "0.02em" }}>{city}</span>
          </div>
          <span style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "rgba(255,255,255,0.4)", fontWeight: 600 }}>{fmt} • {hrs}</span>
        </div>

        {/* User Profile */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, paddingLeft: 12, borderLeft: "1px solid rgba(255,255,255,0.1)" }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 13, color: "#fff" }}>{user?.displayName || "Member"}</div>
            <button
              onClick={onLogout}
              style={{
                border: "none",
                background: "none",
                color: "#EF4444",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
                padding: 0,
                opacity: 0.8,
                transition: "opacity 0.2s"
              }}
              onMouseEnter={e => e.currentTarget.style.opacity = "1"}
              onMouseLeave={e => e.currentTarget.style.opacity = "0.8"}
            >
              SIGN OUT
            </button>
          </div>
          {user?.photoURL ? (
            <img src={user.photoURL} alt="" style={{ width: 36, height: 36, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.1)", objectFit: "cover" }} />
          ) : (
            <div style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg, #4ADEAA, #60A5FA)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 800, color: "#fff" }}>
              {(user?.displayName || user?.email || "U").charAt(0).toUpperCase()}
            </div>
          )}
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
          fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 56, color: "var(--text-main)", lineHeight: 1.05, margin: 0,
          animation: "fadeInUp .6s ease",
        }} key={`cond-${animKey}`}>{state.condition}</h1>
        <p style={{ fontFamily: "'Syne',sans-serif", fontWeight: 400, fontSize: 22, color: "var(--text-high)", marginTop: 4 }}>{state.subtitle}</p>
        <p style={{
          fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 13, color: "var(--text-dim)",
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
        <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 400, fontSize: 18, color: "var(--text-dim)" }}>
          {state.aqi > 100 ? "↑ +12" : state.aqi > 50 ? "↓ -8" : "↓ -3"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <PinIcon /><span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 14, color: "var(--text-main)" }}>Mumbai, IN</span>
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

/* ─── PM2.5 & POLLUTANTS WIDGET ─── */
function PM25Widget({ state, animKey, airData }) {
  const pm25 = airData?.pm2_5 || state.pm25 || 0;
  const pm25Color = pm25 <= 12 ? "#4ADEAA" : pm25 <= 35 ? "#FACC15" : pm25 <= 55 ? "#F97316" : "#EF4444";
  const pm25Label = pm25 <= 12 ? "Good" : pm25 <= 35 ? "Moderate" : pm25 <= 55 ? "Unhealthy (SG)" : pm25 <= 150 ? "Unhealthy" : "Hazardous";
  const pm25Pct = Math.min(100, (pm25 / 150) * 100);

  // Ring gauge math
  const ringR = 52, ringStroke = 10, ringCx = 65, ringCy = 65;
  const ringCircum = 2 * Math.PI * ringR;
  const ringOffset = ringCircum - (pm25Pct / 100) * ringCircum;

  // Pollutants vs WHO guidelines
  const pollutants = [
    { name: "PM2.5", val: airData?.pm2_5 || 0, who: 15, unit: "µg/m³", color: "#F97316" },
    { name: "PM10", val: airData?.pm10 || 0, who: 45, unit: "µg/m³", color: "#FACC15" },
    { name: "NO₂", val: airData?.no2 || state.no2 || 0, who: 25, unit: "µg/m³", color: "#60A5FA" },
    { name: "O₃", val: airData?.o3 || state.o3 || 0, who: 100, unit: "µg/m³", color: "#4ADEAA" },
    { name: "CO", val: airData?.co || 0, who: 4000, unit: "µg/m³", color: "#A78BFA" },
    { name: "SO₂", val: airData?.so2 || 0, who: 40, unit: "µg/m³", color: "#F472B6" },
  ];

  const [hoveredIdx, setHoveredIdx] = useState(null);

  return (
    <div className="widget-card" style={{ animation: `fadeInUp .5s ease ${0.1}s both`, padding: "22px 24px" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <SensorIcon />
          <span style={{ fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 14, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-main)" }}>Pollutant Levels</span>
        </div>
        <span style={{
          fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 11, color: pm25Color,
          background: `${pm25Color}18`, border: `1px solid ${pm25Color}50`,
          padding: "3px 10px", borderRadius: 20, textTransform: "uppercase", letterSpacing: "0.06em",
        }}>{pm25Label}</span>
      </div>

      {/* Top Section: Ring Gauge + Current Values */}
      <div style={{ display: "flex", gap: 24, alignItems: "center", marginBottom: 20 }}>
        {/* Animated Ring Gauge */}
        <div style={{ position: "relative", width: 130, height: 130, flexShrink: 0 }}>
          <svg width="130" height="130" viewBox="0 0 130 130">
            {/* Background ring */}
            <circle cx={ringCx} cy={ringCy} r={ringR}
              fill="none" stroke="var(--bg-card-hover)" strokeWidth={ringStroke} />
            {/* Gradient ring */}
            <defs>
              <linearGradient id="pm25RingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4ADEAA" />
                <stop offset="50%" stopColor="#FACC15" />
                <stop offset="100%" stopColor="#EF4444" />
              </linearGradient>
            </defs>
            <circle cx={ringCx} cy={ringCy} r={ringR}
              fill="none" stroke="url(#pm25RingGrad)" strokeWidth={ringStroke}
              strokeLinecap="round"
              strokeDasharray={ringCircum}
              strokeDashoffset={ringOffset}
              transform={`rotate(-90 ${ringCx} ${ringCy})`}
              key={`ring-${animKey}`}
              style={{ transition: "stroke-dashoffset 1.5s ease-out" }} />
            {/* Glow circle at the tip */}
            <circle cx={ringCx} cy={ringCy} r={ringR - ringStroke - 6}
              fill="none" stroke={pm25Color} strokeWidth="1" opacity="0.3"
              strokeDasharray="4 6" />
          </svg>
          {/* Center text */}
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 28, color: pm25Color, lineHeight: 1 }}>{pm25.toFixed(0)}</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-main)", fontWeight: 500, marginTop: 2 }}>µg/m³</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "rgba(255,255,255,0.9)", fontWeight: 700, marginTop: 1 }}>PM2.5</span>
          </div>
        </div>

        {/* Pollutant Comparison Bars */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          {pollutants.map((p, i) => {
            const ratio = Math.min(2.5, p.val / p.who);
            const barPct = Math.min(100, (ratio / 2.5) * 100);
            const overLimit = p.val > p.who;
            const isHovered = hoveredIdx === i;
            return (
              <div key={i}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: "default", transition: "transform .15s", transform: isHovered ? "scale(1.02)" : "scale(1)" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
                  <span style={{ fontFamily: "'DM Sans'", fontSize: 13, fontWeight: 700, color: isHovered ? p.color : "rgba(255,255,255,0.85)", transition: "color 0.2s" }}>{p.name}</span>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                    <span style={{ fontFamily: "'Syne'", fontSize: 13, fontWeight: 800, color: overLimit ? "#EF4444" : isHovered ? p.color : "var(--text-main)", transition: "color 0.2s" }}>{p.val.toFixed(1)}</span>
                    <span style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "var(--text-high)", fontWeight: 600 }}>/ {p.who} <span style={{ color: "var(--text-main)" }}>{p.unit}</span></span>
                    {overLimit && <span style={{ fontSize: 10, animation: "floatSlow 2s infinite" }}>⚠️</span>}
                  </div>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: "var(--halo-light)", overflow: "hidden", position: "relative", boxShadow: "inset 0 1px 3px rgba(0,0,0,0.5)" }}>
                  <div style={{
                    height: "100%", borderRadius: 4, width: `${barPct}%`,
                    background: overLimit
                      ? "linear-gradient(90deg, " + p.color + ", #EF4444)"
                      : p.color,
                    transition: "width 1.5s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.3s",
                    boxShadow: isHovered ? `0 0 12px ${p.color}80, inset 0 -2px 4px rgba(0,0,0,0.2)` : "inset 0 -1px 2px rgba(0,0,0,0.2)",
                  }} />
                  {/* WHO limit marker */}
                  <div style={{
                    position: "absolute", top: 0, bottom: 0, width: 2, borderRadius: 0,
                    background: "var(--text-high)",
                    left: `${Math.min(100, (1 / 2.5) * 100)}%`,
                    boxShadow: "0 0 4px var(--text-dim), -1px 0 0 rgba(0,0,0,0.5), 1px 0 0 rgba(0,0,0,0.5)",
                    zIndex: 2,
                  }} />
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
            <div style={{ width: 2, height: 8, borderRadius: 1, background: "var(--text-dim)" }} />
            <span style={{ fontFamily: "'DM Sans'", fontSize: 9, color: "var(--border-strong)" }}>WHO safe limit</span>
          </div>
        </div>
      </div>

      {/* Bottom Summary Row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(75px, 1fr))", gap: 10 }}>
        {pollutants.filter(p => p.val > 0).slice(0, 4).map((p, i) => (
          <div key={i} style={{
            textAlign: "center",
            background: "var(--bg-card-faintest)",
            borderRadius: 14,
            padding: "10px 12px",
            border: p.val > p.who ? `1px solid ${p.color}40` : "1px solid var(--bg-card-faint)",
            transition: "all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
            cursor: "default",
            boxShadow: p.val > p.who ? `0 4px 12px ${p.color}15` : "none"
          }}
            onMouseEnter={e => {
              e.currentTarget.style.transform = "translateY(-4px)";
              e.currentTarget.style.background = "var(--bg-card-hover)";
              e.currentTarget.style.borderColor = p.val > p.who ? `${p.color}60` : "var(--border-light)";
              e.currentTarget.style.boxShadow = `0 8px 16px rgba(0,0,0,0.2), 0 0 12px ${p.color}20`;
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.background = "var(--bg-card-faintest)";
              e.currentTarget.style.borderColor = p.val > p.who ? `${p.color}40` : "var(--bg-card-faint)";
              e.currentTarget.style.boxShadow = p.val > p.who ? `0 4px 12px ${p.color}15` : "none";
            }}
          >
            <div style={{ fontFamily: "'DM Sans'", fontSize: 10, color: p.color, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>{p.name}</div>
            <div style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 18, color: p.val > p.who ? "#EF4444" : "var(--text-main)", marginTop: 4 }}>
              {p.val.toFixed(0)}
            </div>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "var(--text-main)", fontWeight: 600, marginTop: 2 }}>{p.unit}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── LUNG RISK GAUGE ─── */
function LungRiskGauge({ riskScore, animKey }) {
  const r = riskLabel(riskScore);
  const radius = 100;
  const stroke = 14;
  const cx = 160, cy = 120;
  const circumference = Math.PI * radius;
  const filled = (riskScore / 100) * circumference;
  const offset = circumference - filled;

  // Position of current dot on arc
  const angle = Math.PI - (riskScore / 100) * Math.PI;
  const dotX = cx + radius * Math.cos(angle);
  const dotY = cy - radius * Math.sin(angle);

  // Derived health metrics
  const lungFunction = Math.max(60, 100 - riskScore * 0.34).toFixed(0);
  const safeMinutes = Math.max(5, Math.round(120 - riskScore * 1.1));
  const safeTime = safeMinutes >= 60 ? `${Math.floor(safeMinutes / 60)}h ${safeMinutes % 60}m` : `${safeMinutes}m`;
  const inhalationRate = (riskScore * 0.18).toFixed(1); // µg/hr estimate
  const breathingDifficulty = Math.min(10, Math.round(riskScore / 10)).toFixed(0);
  const diffColor = breathingDifficulty <= 3 ? "#4ADEAA" : breathingDifficulty <= 6 ? "#FACC15" : "#EF4444";
  const protection = riskScore >= 70 ? "N95 Required" : riskScore >= 40 ? "Mask Advised" : "None Needed";
  const protColor = riskScore >= 70 ? "#EF4444" : riskScore >= 40 ? "#FACC15" : "#4ADEAA";

  return (
    <div className="widget-card" style={{ animation: `fadeInUp .5s ease ${0.2}s both` }}>
      {/* Top row */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <img src={brandLogo} alt="" style={{ width: 22, height: "auto" }} />
          <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 700, fontSize: 16, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-main)" }}>Lung Health Risk</span>
        </div>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 700, fontSize: 16, color: r.color, background: `${r.color}18`, border: `1px solid ${r.color}50`, padding: "3px 12px", borderRadius: 20 }}>{r.text}</span>
      </div>

      {/* Gauge SVG — larger */}
      <svg width="100%" height="150" viewBox="0 0 320 160" style={{ display: "block" }}>
        <defs>
          <linearGradient id="gaugeGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4ADEAA" />
            <stop offset="50%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#EF4444" />
          </linearGradient>
        </defs>
        {/* Zone labels */}
        <text x={cx - radius - 6} y={cy + 18} textAnchor="end" style={{ fontFamily: "'DM Sans'", fontSize: 10, fill: "#4ADEAA", opacity: 0.7 }}>Low</text>
        <text x={cx} y={cy - radius - 8} textAnchor="middle" style={{ fontFamily: "'DM Sans'", fontSize: 10, fill: "#FACC15", opacity: 0.7 }}>Med</text>
        <text x={cx + radius + 6} y={cy + 18} textAnchor="start" style={{ fontFamily: "'DM Sans'", fontSize: 10, fill: "#EF4444", opacity: 0.7 }}>High</text>
        {/* Background arc */}
        <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none" stroke="var(--border-faint)" strokeWidth={stroke} strokeLinecap="round" />
        {/* Foreground arc */}
        <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none" stroke="url(#gaugeGrad2)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          key={`gauge-${animKey}`}
          style={{ "--gauge-full": circumference, "--gauge-target": offset, animation: "gaugeArc 1.2s ease-out" }} />
        {/* End dots */}
        <circle cx={cx - radius} cy={cy} r="5" fill="#4ADEAA" />
        <circle cx={cx + radius} cy={cy} r="5" fill="#EF4444" />
        {/* Current position dot */}
        <circle cx={dotX} cy={dotY} r="8" fill="var(--text-main)" stroke={r.color} strokeWidth="2.5" />
        {/* Center score */}
        <text x={cx} y={cy + 6} textAnchor="middle" style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 40, fill: r.color }}>{riskScore}</text>
        <text x={cx} y={cy + 24} textAnchor="middle" style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 12, fill: "var(--text-dimmer)" }}>/100 risk score</text>
      </svg>

      {/* ─── Detailed Health Metrics (Interactive) ─── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 16 }}>

        {/* Lung Function - Interactive */}
        <div style={{
          background: "var(--bg-card-fainter)",
          borderRadius: 16,
          padding: "16px",
          border: "1px solid var(--bg-card)",
          transition: "all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
          cursor: "default",
          position: "relative",
          overflow: "hidden",
        }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-4px)";
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = lungFunction >= 85 ? "rgba(74,222,170,0.3)" : lungFunction >= 70 ? "rgba(250,204,21,0.3)" : "rgba(239,68,68,0.3)";
            e.currentTarget.style.boxShadow = `0 10px 20px rgba(0,0,0,0.2), 0 0 15px ${lungFunction >= 85 ? "#4ADEAA" : lungFunction >= 70 ? "#FACC15" : "#EF4444"}20`;
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.background = "var(--bg-card-fainter)";
            e.currentTarget.style.borderColor = "var(--bg-card)";
            e.currentTarget.style.boxShadow = "none";
          }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, fontWeight: 700 }}>🫁 Lung Function Est.</div>
            <div style={{ padding: "4px", borderRadius: "50%", background: lungFunction >= 85 ? "rgba(74,222,170,0.15)" : lungFunction >= 70 ? "rgba(250,204,21,0.15)" : "rgba(239,68,68,0.15)" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={lungFunction >= 85 ? "#4ADEAA" : lungFunction >= 70 ? "#FACC15" : "#EF4444"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
            <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 32, color: lungFunction >= 85 ? "#4ADEAA" : lungFunction >= 70 ? "#FACC15" : "#EF4444" }}>{lungFunction}</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)" }}>%</span>
          </div>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-muted)", marginTop: 4, fontWeight: 500 }}>{lungFunction >= 85 ? "Normal Range" : lungFunction >= 70 ? "Mildly Reduced" : "Severely Reduced"}</div>
          <div style={{ width: "100%", height: 3, background: "rgba(255,255,255,0.1)", borderRadius: 1.5, marginTop: 12, overflow: "hidden" }}>
            <div style={{ width: `${lungFunction}%`, height: "100%", background: lungFunction >= 85 ? "#4ADEAA" : lungFunction >= 70 ? "#FACC15" : "#EF4444", borderRadius: 1.5, transition: "width 1s ease-out" }} />
          </div>
        </div>

        {/* Safe Outdoor Time - Interactive */}
        <div style={{
          background: "var(--bg-card-fainter)",
          borderRadius: 16,
          padding: "16px",
          border: "1px solid var(--bg-card)",
          transition: "all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
          cursor: "default",
          position: "relative"
        }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-4px)";
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = safeMinutes >= 60 ? "rgba(74,222,170,0.3)" : safeMinutes >= 20 ? "rgba(250,204,21,0.3)" : "rgba(239,68,68,0.3)";
            e.currentTarget.style.boxShadow = `0 10px 20px rgba(0,0,0,0.2), 0 0 15px ${safeMinutes >= 60 ? "#4ADEAA" : safeMinutes >= 20 ? "#FACC15" : "#EF4444"}20`;
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.background = "var(--bg-card-fainter)";
            e.currentTarget.style.borderColor = "var(--bg-card)";
            e.currentTarget.style.boxShadow = "none";
          }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, fontWeight: 700 }}>⏱ Outdoor Time</div>
            <div style={{ padding: "4px", borderRadius: "50%", background: safeMinutes >= 60 ? "rgba(74,222,170,0.15)" : safeMinutes >= 20 ? "rgba(250,204,21,0.15)" : "rgba(239,68,68,0.15)" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={safeMinutes >= 60 ? "#4ADEAA" : safeMinutes >= 20 ? "#FACC15" : "#EF4444"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
            </div>
          </div>
          <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 32, color: safeMinutes >= 60 ? "#4ADEAA" : safeMinutes >= 20 ? "#FACC15" : "#EF4444" }}>{safeTime}</span>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-muted)", marginTop: 4, fontWeight: 500 }}>{safeMinutes >= 60 ? "Moderate Activity OK" : safeMinutes >= 20 ? "Brief Exposure Only" : "Stay Indoors"}</div>
        </div>

        {/* PM Intake Rate - Interactive */}
        <div style={{
          background: "var(--bg-card-fainter)",
          borderRadius: 16,
          padding: "16px",
          border: "1px solid var(--bg-card)",
          transition: "all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
          cursor: "default",
          position: "relative"
        }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-4px)";
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = inhalationRate <= 8 ? "rgba(74,222,170,0.3)" : inhalationRate <= 14 ? "rgba(250,204,21,0.3)" : "rgba(239,68,68,0.3)";
            e.currentTarget.style.boxShadow = `0 10px 20px rgba(0,0,0,0.2), 0 0 15px ${inhalationRate <= 8 ? "#4ADEAA" : inhalationRate <= 14 ? "#FACC15" : "#EF4444"}20`;
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.background = "var(--bg-card-fainter)";
            e.currentTarget.style.borderColor = "var(--bg-card)";
            e.currentTarget.style.boxShadow = "none";
          }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, fontWeight: 700 }}>💨 PM2.5 Intake</div>
            <div style={{ padding: "4px", borderRadius: "50%", background: inhalationRate <= 8 ? "rgba(74,222,170,0.15)" : inhalationRate <= 14 ? "rgba(250,204,21,0.15)" : "rgba(239,68,68,0.15)" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={inhalationRate <= 8 ? "#4ADEAA" : inhalationRate <= 14 ? "#FACC15" : "#EF4444"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
            <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 32, color: inhalationRate <= 8 ? "#4ADEAA" : inhalationRate <= 14 ? "#FACC15" : "#EF4444" }}>{inhalationRate}</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)" }}>µg/hr</span>
          </div>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-muted)", marginTop: 4, fontWeight: 500 }}>{inhalationRate <= 8 ? "Acceptable Rate" : inhalationRate <= 14 ? "Elevated Load" : "High PM Accumulation"}</div>
        </div>

        {/* Protection Level - Interactive */}
        <div style={{
          background: "var(--bg-card-fainter)",
          borderRadius: 16,
          padding: "16px",
          border: "1px solid var(--bg-card)",
          transition: "all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
          cursor: "default",
          position: "relative"
        }}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-4px)";
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = `${protColor}50`;
            e.currentTarget.style.boxShadow = `0 10px 20px rgba(0,0,0,0.2), 0 0 15px ${protColor}20`;
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.background = "var(--bg-card-fainter)";
            e.currentTarget.style.borderColor = "var(--bg-card)";
            e.currentTarget.style.boxShadow = "none";
          }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, fontWeight: 700 }}>🛡 Protection required</div>
            <div style={{ padding: "4px", borderRadius: "50%", background: `${protColor}15` }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={protColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
            </div>
          </div>
          <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 24, color: protColor, lineHeight: 1.2, display: "block", marginTop: 4 }}>{protection}</span>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-muted)", marginTop: 6, fontWeight: 500 }}>
            {riskScore >= 70 ? "Filter ≥95% particles" : riskScore >= 40 ? "Surgical mask minimum" : "Natural breathing safe"}
          </div>
        </div>
      </div>

      {/* Breathing Difficulty Dynamic Meter */}
      <div style={{
        marginTop: 16,
        background: "rgba(0,0,0,0.2)",
        borderRadius: 16,
        padding: "20px",
        border: "1px solid var(--bg-card-fainter)"
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 18 }}>😮‍💨</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>Asthma & Strain Index</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 2 }}>
            <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 26, color: diffColor }}>{breathingDifficulty}</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 18, fontWeight: 600, color: "var(--text-main)" }}>/10</span>
          </div>
        </div>

        {/* Animated Blocks */}
        <div style={{ display: "flex", gap: 6, position: "relative" }}>
          {Array.from({ length: 10 }, (_, i) => {
            const isActive = i < breathingDifficulty;
            const blockColor = i < 3 ? "#4ADEAA" : i < 6 ? "#FACC15" : "#EF4444";

            return (
              <div key={i} style={{
                flex: 1,
                height: 12,
                borderRadius: 6,
                background: isActive ? blockColor : "var(--bg-card)",
                boxShadow: isActive ? `0 0 10px ${blockColor}40, inset 0 2px 4px rgba(255,255,255,0.2)` : "inset 0 2px 4px rgba(0,0,0,0.5)",
                transition: `all 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) ${i * 0.05}s`,
                transform: isActive ? "scaleY(1)" : "scaleY(0.8)",
                opacity: isActive ? 1 : 0.6,
              }} />
            )
          })}
        </div>

        <div style={{
          fontFamily: "'DM Sans'",
          fontSize: 13,
          color: diffColor,
          marginTop: 14,
          lineHeight: 1.5,
          fontWeight: 500,
          background: `${diffColor}10`,
          padding: "10px 14px",
          borderRadius: 8,
          borderLeft: `3px solid ${diffColor}`
        }}>
          {breathingDifficulty <= 3 ? "Optimum respiratory conditions. No strain on lower airways expected." :
            breathingDifficulty <= 6 ? "Moderate irritants present. Sensitive individuals may experience bronchial tightness." :
              "Hazardous lower respiratory conditions. High risk of immediate distress, inflammation, and shortness of breath."}
        </div>
      </div>
    </div>
  );
}

/* ─── 3D HEART MODEL ─── */
function HeartModel({ breathDuration, lungColor }) {
  const { scene } = useGLTF('/realistic_human_heart.glb');
  const groupRef = useRef();

  useFrame((state, delta) => {
    if (groupRef.current) {
      const time = state.clock.elapsedTime;
      // Pulse scale to mimic a heartbeat. Fast beat for high risk, slow for safe.
      const beat = Math.sin(time * (Math.PI * 2 / breathDuration));
      const scale = 1 + beat * 0.05;
      groupRef.current.scale.set(scale, scale, scale);

      // Gentle rotation
      groupRef.current.rotation.y = Math.sin(time * 0.5) * 0.3;
    }
  });

  return (
    <group ref={groupRef} dispose={null}>
      <Center scale={3.8}>
        <primitive object={scene} />
      </Center>
      {/* Dynamic lighting colored by air quality risk */}
      <pointLight position={[0, 0, 5]} intensity={10} color={lungColor} distance={20} />
      <ambientLight intensity={1.5} />
      <directionalLight position={[5, 10, 5]} intensity={2.5} />
      <Environment preset="city" />
    </group>
  );
}

// Pre-load the GLTF to avoid popping
useGLTF.preload('/realistic_human_heart.glb');

/* ─── AIRWAY IMPACT VISUALIZER ─── */
const AirwayImpactVisualizer = React.memo(({ airData, riskScore, animKey }) => {
  const pm25 = airData?.pm2_5 || 0;
  const pm10 = airData?.pm10 || 0;
  const o3 = airData?.o3 || 0;

  // Breathing animation duration (faster = worse air)
  const breathDuration = Math.max(1.2, 4 - (riskScore / 25));
  const lungColor = riskScore >= 70 ? "#EF4444" : riskScore >= 40 ? "#FACC15" : "#4ADEAA";

  return (
    <div className="widget-card" style={{
      animation: `fadeInUp .5s ease .25s both`,
      display: "flex", flexDirection: "column",
      justifyContent: "space-between",
      position: "relative",
      overflow: "visible"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 0 }}>
        <span style={{ fontSize: 20 }}>🫀</span>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 700, fontSize: 14, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-main)" }}>Airway Stress Indicator</span>
      </div>

      {/* Breathing Simulation Animation */}
      <div style={{ alignSelf: "center", position: "relative", width: 280, height: 280, display: "flex", alignItems: "center", justifyContent: "center", margin: "10px 0 20px" }} key={`breath-${animKey}`}>

        {/* Outer glowing aura */}
        <div style={{
          position: "absolute", width: "70%", height: "70%", borderRadius: "50%",
          background: `radial-gradient(circle, ${lungColor}40 0%, transparent 60%)`,
          animation: `pulseRing ${breathDuration}s infinite ease-out`
        }} />

        {/* 3D Heart Canvas */}
        <div style={{ position: "relative", zIndex: 10, width: "100%", height: "100%", filter: `drop-shadow(0 0 15px ${lungColor}60)` }}>
          <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: "var(--text-dim)", fontSize: 10 }}>Loading 3D...</div>}>
            <Canvas camera={{ position: [0, 0, 12], fov: 35 }}>
              <OrbitControls enableZoom={false} enablePan={false} autoRotate={false} />
              <HeartModel breathDuration={breathDuration} lungColor={lungColor} />
            </Canvas>
          </Suspense>
        </div>
      </div>

      {/* Stress Contribution Bars */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4, fontWeight: 700 }}>Primary Stressors</div>

        {[
          { label: "Fine Particles (PM2.5)", max: 150, val: pm25, color: "#EF4444", desc: "Deep Alveoli" },
          { label: "Coarse Dust (PM10)", max: 300, val: pm10, color: "#FACC15", desc: "Upper Tract" },
          { label: "Ozone Irritation", max: 200, val: o3, color: "#4ADEAA", desc: "Airway Lining" }
        ].map((item, i) => {
          const pct = Math.min(100, (item.val / item.max) * 100);
          return (
            <div key={i} style={{
              background: "var(--bg-card-fainter)", padding: "12px 14px", borderRadius: 12,
              border: "1px solid var(--bg-card-faint)",
              transition: "all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
              cursor: "default"
            }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = "translateX(5px)";
                e.currentTarget.style.background = "var(--bg-card-hover)";
                e.currentTarget.style.boxShadow = `0 6px 16px ${item.color}15`;
                e.currentTarget.style.borderColor = `${item.color}40`;
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = "translateX(0)";
                e.currentTarget.style.background = "var(--bg-card-fainter)";
                e.currentTarget.style.boxShadow = "none";
                e.currentTarget.style.borderColor = "var(--bg-card-faint)";
              }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-high)", fontWeight: 600 }}>{item.label}</span>
                <span style={{ fontFamily: "'DM Sans'", fontSize: 10, fontWeight: 700, color: item.color, background: `${item.color}15`, padding: "3px 8px", borderRadius: 8 }}>{item.desc}</span>
              </div>
              <div style={{ position: "relative", height: 6, background: "rgba(255,255,255,0.1)", borderRadius: 3, overflow: "hidden" }}>
                <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${pct}%`, background: item.color, borderRadius: 3, transition: "width 1s cubic-bezier(0.2, 0.8, 0.2, 1)" }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  );
});

/* ─── ENVIRONMENTAL INSIGHTS FOOTER ─── */
function EnvironmentalInsights({ weatherData, airData, forecastData, computedAQI }) {
  // Sunrise / Sunset
  const sunrise = weatherData?.sys?.sunrise ? new Date(weatherData.sys.sunrise * 1000) : null;
  const sunset = weatherData?.sys?.sunset ? new Date(weatherData.sys.sunset * 1000) : null;
  const fmtTime = d => d ? d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true }) : "--:--";
  const now = new Date();
  const isDaytime = sunrise && sunset ? (now >= sunrise && now <= sunset) : true;
  const dayLength = sunrise && sunset ? Math.round((sunset - sunrise) / 60000) : null;
  const dayLenStr = dayLength ? `${Math.floor(dayLength / 60)}h ${dayLength % 60}m` : "--";

  // AQI-based activity recommendations
  const aqi = computedAQI || 0;
  const activities = aqi <= 50 ? [
    { icon: "🏃", label: "Running", safe: true },
    { icon: "🚴", label: "Cycling", safe: true },
    { icon: "🧘", label: "Yoga Outdoors", safe: true },
    { icon: "👶", label: "Kids Play", safe: true },
    { icon: "🐕", label: "Dog Walk", safe: true },
    { icon: "🪟", label: "Open Windows", safe: true },
  ] : aqi <= 100 ? [
    { icon: "🏃", label: "Running", safe: false },
    { icon: "🚴", label: "Cycling", safe: true },
    { icon: "🧘", label: "Yoga Outdoors", safe: true },
    { icon: "👶", label: "Kids Play", safe: false },
    { icon: "🐕", label: "Dog Walk", safe: true },
    { icon: "🪟", label: "Open Windows", safe: false },
  ] : aqi <= 150 ? [
    { icon: "🏃", label: "Running", safe: false },
    { icon: "🚴", label: "Cycling", safe: false },
    { icon: "🧘", label: "Yoga Outdoors", safe: false },
    { icon: "👶", label: "Kids Play", safe: false },
    { icon: "🐕", label: "Dog Walk", safe: false },
    { icon: "🪟", label: "Open Windows", safe: false },
  ] : [
    { icon: "🏃", label: "Running", safe: false },
    { icon: "🚴", label: "Cycling", safe: false },
    { icon: "🧘", label: "Yoga Outdoors", safe: false },
    { icon: "👶", label: "Kids Play", safe: false },
    { icon: "🐕", label: "Dog Walk", safe: false },
    { icon: "🪟", label: "Open Windows", safe: false },
  ];

  // Smart health tips based on conditions
  const temp = weatherData?.main?.temp;
  const humidity = weatherData?.main?.humidity;
  const wind = weatherData?.wind?.speed;
  const tips = [];
  if (aqi > 100) tips.push({ icon: "😷", text: "Wear an N95 mask outdoors — PM2.5 is elevated", color: "#EF4444" });
  if (aqi > 150) tips.push({ icon: "🏠", text: "Stay indoors and run air purifier on high", color: "#EF4444" });
  if (aqi <= 50) tips.push({ icon: "🌿", text: "Great air — perfect for outdoor exercise!", color: "#4ADEAA" });
  if (temp && temp > 35) tips.push({ icon: "🥵", text: "Extreme heat — stay hydrated, avoid sun 12-4 PM", color: "#F97316" });
  if (temp && temp < 5) tips.push({ icon: "🥶", text: "Very cold — dress in layers and cover extremities", color: "#60A5FA" });
  if (humidity && humidity > 80) tips.push({ icon: "💦", text: "High humidity — mold risk, use dehumidifier indoors", color: "#60A5FA" });
  if (humidity && humidity < 25) tips.push({ icon: "🏜️", text: "Very dry air — moisturize skin, use humidifier", color: "#FACC15" });
  if (wind && wind > 10) tips.push({ icon: "🌪️", text: "Strong winds — secure loose outdoor items", color: "#F97316" });
  if (tips.length === 0) tips.push({ icon: "👍", text: "Conditions are moderate — enjoy your day!", color: "#4ADEAA" });

  // Best hours chart from 3-hourly forecast (today only)
  const hourlyToday = [];
  if (forecastData) {
    const todayStr = new Date().toISOString().slice(0, 10);
    forecastData.forEach(item => {
      const d = new Date(item.dt * 1000);
      if (d.toISOString().slice(0, 10) === todayStr || hourlyToday.length < 8) {
        hourlyToday.push({
          hour: d.toLocaleTimeString("en-US", { hour: "numeric", hour12: true }),
          temp: Math.round(item.main.temp),
          clouds: item.clouds?.all || 0,
          wind: item.wind?.speed || 0,
          desc: item.weather[0]?.description || "",
          icon: item.weather[0]?.icon,
        });
      }
    });
  }

  // AQI scale data
  const aqiScaleStops = [
    { max: 50, label: "Good", color: "#4ADEAA" },
    { max: 100, label: "Moderate", color: "#FACC15" },
    { max: 150, label: "Unhealthy (SG)", color: "#F97316" },
    { max: 200, label: "Unhealthy", color: "#EF4444" },
    { max: 300, label: "Very Unhealthy", color: "#A855F7" },
    { max: 500, label: "Hazardous", color: "#7F1D1D" },
  ];
  const aqiPercent = Math.min(100, (aqi / 500) * 100);

  const baseCardStyle = {
    background: "var(--bg-card-faint)",
    border: "1px solid var(--bg-card-hover)",
    borderRadius: 20,
    padding: "20px 24px",
    flex: 1,
    minWidth: 0,
    transition: "all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
    position: "relative",
    overflow: "hidden"
  };

  return (
    <div style={{
      borderTop: "1px solid var(--bg-card-hover)",
      background: "linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(10,14,26,0.40) 100%)",
      padding: "32px 40px",
      animation: "fadeInUp .5s ease .3s both",
    }}>
      {/* Section Label */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
        <span style={{ fontSize: 24 }}>🧠</span>
        <div style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 20, color: "var(--text-main)", letterSpacing: "0.02em" }}>Environmental Insights & Smart Tips</div>
      </div>

      {/* Top Row: Sun, AQI Scale, Activity Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr 1.5fr", gap: 20, marginBottom: 20 }}>

        {/* Sunrise / Sunset Card - Interactive */}
        <div style={baseCardStyle}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-4px)";
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = "rgba(250,204,21,0.3)";
            e.currentTarget.style.boxShadow = "0 10px 20px rgba(0,0,0,0.2), 0 0 15px rgba(250,204,21,0.15)";
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.background = "var(--bg-card-faint)";
            e.currentTarget.style.borderColor = "var(--bg-card-hover)";
            e.currentTarget.style.boxShadow = "none";
          }}
        >
          <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 16, fontWeight: 700 }}>☀️ Sun Cycle</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ textAlign: "center", transition: "transform 0.2s", ":hover": { transform: "scale(1.1)" } }}>
              <div style={{ fontSize: 28, animation: "floatSlow 4s ease-in-out infinite" }}>🌅</div>
              <div style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 18, color: "#FACC15", marginTop: 4 }}>{fmtTime(sunrise)}</div>
              <div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "var(--text-faint)", fontWeight: 500 }}>Sunrise</div>
            </div>
            <div style={{ flex: 1, margin: "0 16px", height: 6, borderRadius: 3, background: "linear-gradient(90deg, #F97316, #FACC15, #60A5FA)", position: "relative", boxShadow: "inset 0 1px 3px rgba(0,0,0,0.5)" }}>
              {isDaytime && sunrise && sunset && (
                <div style={{
                  position: "absolute", top: -6, width: 18, height: 18, borderRadius: "50%", background: "#FDE047",
                  boxShadow: "0 0 12px #FACC15, inset 0 -2px 4px rgba(217,119,6,0.5)",
                  left: `${Math.min(100, Math.max(0, ((now - sunrise) / (sunset - sunrise)) * 100))}%`,
                  transform: "translateX(-50%)",
                  transition: "left 60s linear"
                }} />
              )}
            </div>
            <div style={{ textAlign: "center", transition: "transform 0.2s", ":hover": { transform: "scale(1.1)" } }}>
              <div style={{ fontSize: 28, animation: "floatSlow 4s ease-in-out infinite 2s" }}>🌇</div>
              <div style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 18, color: "#F97316", marginTop: 4 }}>{fmtTime(sunset)}</div>
              <div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "var(--text-faint)", fontWeight: 500 }}>Sunset</div>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <div style={{ background: "rgba(0,0,0,0.2)", borderRadius: 12, padding: "8px 12px", flex: 1, textAlign: "center", border: "1px solid var(--bg-card-faintest)" }}>
              <div style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Daylight</div>
              <div style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 16, color: "#FACC15", marginTop: 2 }}>{dayLenStr}</div>
            </div>
            <div style={{ background: "rgba(0,0,0,0.2)", borderRadius: 12, padding: "8px 12px", flex: 1, textAlign: "center", border: "1px solid var(--bg-card-faintest)" }}>
              <div style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "var(--text-faint)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Phase</div>
              <div style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 16, color: isDaytime ? "#4ADEAA" : "#60A5FA", marginTop: 2 }}>{isDaytime ? "☀️ Day" : "🌙 Night"}</div>
            </div>
          </div>
        </div>

        {/* AQI Scale + Comparison - Interactive */}
        <div style={baseCardStyle}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-4px)";
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = `${aqiColor(aqi)}50`;
            e.currentTarget.style.boxShadow = `0 10px 20px rgba(0,0,0,0.2), 0 0 15px ${aqiColor(aqi)}20`;
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.background = "var(--bg-card-faint)";
            e.currentTarget.style.borderColor = "var(--bg-card-hover)";
            e.currentTarget.style.boxShadow = "none";
          }}
        >
          <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 16, fontWeight: 700 }}>📊 AQI Scale — Where You Stand</div>
          {/* Scale Bar */}
          <div style={{ position: "relative", height: 24, borderRadius: 12, overflow: "hidden", background: "var(--halo-light)", marginBottom: 10, boxShadow: "inset 0 2px 4px rgba(0,0,0,0.4)" }}>
            <div style={{ display: "flex", height: "100%" }}>
              {aqiScaleStops.map((s, i) => (
                <div key={i} style={{ flex: 1, background: s.color, opacity: 0.85, transition: "opacity 0.2s", ":hover": { opacity: 1 } }} />
              ))}
            </div>
            {/* Needle */}
            <div style={{
              position: "absolute", top: -4, width: 6, height: 32, borderRadius: 3,
              background: "var(--text-main)", boxShadow: "0 0 12px var(--text-main)",
              left: `${aqiPercent}%`, transform: "translateX(-50%)",
              transition: "left 1.5s cubic-bezier(0.2, 0.8, 0.2, 1)"
            }} />
          </div>
          {/* Labels */}
          <div style={{ display: "flex" }}>
            {aqiScaleStops.map((s, i) => (
              <div key={i} style={{ flex: 1, textAlign: "center", fontFamily: "'DM Sans'", fontSize: 10, fontWeight: 600, color: s.color, opacity: 0.9 }}>{s.label}</div>
            ))}
          </div>
          {/* Current AQI Badge */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 20, background: "rgba(0,0,0,0.15)", padding: "12px", borderRadius: 16, border: "1px solid var(--bg-card-faintest)" }}>
            <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 36, color: aqiColor(aqi), textShadow: `0 0 20px ${aqiColor(aqi)}40` }}>{aqi}</span>
            <div>
              <div style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 16, color: aqiColor(aqi), letterSpacing: "0.02em" }}>
                {aqi <= 50 ? "Good" : aqi <= 100 ? "Moderate" : aqi <= 150 ? "Unhealthy for Sensitive Groups" : aqi <= 200 ? "Unhealthy" : "Very Unhealthy"}
              </div>
              <div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "var(--text-dim)", fontWeight: 500, marginTop: 2 }}>Current Air Quality Index</div>
            </div>
          </div>
        </div>

        {/* Activity Safety Grid - Interactive */}
        <div style={baseCardStyle}
          onMouseEnter={e => {
            e.currentTarget.style.transform = "translateY(-4px)";
            e.currentTarget.style.background = "var(--bg-card-hover)";
            e.currentTarget.style.borderColor = "rgba(74,222,170,0.3)";
            e.currentTarget.style.boxShadow = "0 10px 20px rgba(0,0,0,0.2), 0 0 15px rgba(74,222,170,0.15)";
          }}
          onMouseLeave={e => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.background = "var(--bg-card-faint)";
            e.currentTarget.style.borderColor = "var(--bg-card-hover)";
            e.currentTarget.style.boxShadow = "none";
          }}
        >
          <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 16, fontWeight: 700 }}>🏋️ Activity Safety Check</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {activities.map((a, i) => (
              <div key={i} style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
                padding: "12px 8px", borderRadius: 14,
                background: a.safe ? "rgba(74,222,170,0.06)" : "rgba(239,68,68,0.06)",
                border: `1px solid ${a.safe ? "rgba(74,222,170,0.25)" : "rgba(239,68,68,0.25)"}`,
                transition: "all .3s cubic-bezier(0.2, 0.8, 0.2, 1)",
                cursor: "pointer"
              }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = "scale(1.08) translateY(-2px)";
                  e.currentTarget.style.background = a.safe ? "rgba(74,222,170,0.12)" : "rgba(239,68,68,0.12)";
                  e.currentTarget.style.boxShadow = `0 8px 16px ${a.safe ? "rgba(74,222,170,0.15)" : "rgba(239,68,68,0.15)"}`;
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = "scale(1) translateY(0)";
                  e.currentTarget.style.background = a.safe ? "rgba(74,222,170,0.06)" : "rgba(239,68,68,0.06)";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <span style={{ fontSize: 24, filter: a.safe ? "drop-shadow(0 0 8px rgba(74,222,170,0.4))" : "drop-shadow(0 0 8px rgba(239,68,68,0.4))" }}>{a.icon}</span>
                <span style={{ fontFamily: "'DM Sans'", fontSize: 11, fontWeight: 700, color: a.safe ? "#4ADEAA" : "#EF4444", textAlign: "center", lineHeight: 1.1 }}>{a.label}</span>
                <span style={{
                  fontFamily: "'DM Sans'", fontSize: 9, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em",
                  color: a.safe ? "#064E3B" : "#7F1D1D",
                  background: a.safe ? "#4ADEAA" : "#EF4444",
                  padding: "3px 8px", borderRadius: 8, marginTop: 2,
                  boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
                  transition: "all 0.2s"
                }}>{a.safe ? "✓ Safe" : "✗ Avoid"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Health Tips + Hourly Forecast */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 16 }}>

        {/* Smart Health Tips */}
        <div style={baseCardStyle}>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10, fontWeight: 700 }}>💡 Smart Tips Right Now</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {tips.slice(0, 4).map((t, i) => (
              <div key={i} style={{
                display: "flex", alignItems: "flex-start", gap: 10,
                padding: "10px 12px", borderRadius: 12,
                background: `${t.color}08`, borderLeft: `3px solid ${t.color}`,
              }}>
                <span style={{ fontSize: 18, lineHeight: 1 }}>{t.icon}</span>
                <span style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "rgba(255,255,255,0.80)", lineHeight: 1.5 }}>{t.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Hourly Forecast Mini-Chart Card */}
        <div style={baseCardStyle}>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10, fontWeight: 700 }}>⏰ Upcoming Hours — Temperature & Conditions</div>
          {hourlyToday.length > 0 ? (
            <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
              {hourlyToday.slice(0, 8).map((h, i) => {
                const iconUrl = h.icon ? `https://openweathermap.org/img/wn/${h.icon}.png` : null;
                const tColor = h.temp <= 10 ? "#60A5FA" : h.temp <= 25 ? "#4ADEAA" : h.temp <= 35 ? "#FACC15" : "#EF4444";
                return (
                  <div key={i} style={{
                    display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                    padding: "10px 12px", borderRadius: 14, flex: "1 0 auto", minWidth: 72,
                    background: i === 0 ? "rgba(74,222,170,0.10)" : "var(--bg-card-faintest)",
                    border: i === 0 ? "1px solid rgba(74,222,170,0.25)" : "1px solid var(--bg-card)",
                    transition: "transform .2s, background .2s",
                  }}
                    onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.background = "var(--bg-card-hover)"; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.background = i === 0 ? "rgba(74,222,170,0.10)" : "var(--bg-card-faintest)"; }}
                  >
                    <span style={{ fontFamily: "'DM Sans'", fontSize: 10, fontWeight: i === 0 ? 700 : 400, color: i === 0 ? "#4ADEAA" : "var(--text-dim)" }}>{i === 0 ? "Next" : h.hour}</span>
                    {iconUrl && <img src={iconUrl} alt="" style={{ width: 28, height: 28 }} />}
                    <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 16, color: tColor }}>{h.temp}</span><span style={{ fontFamily: "'DM Sans'", fontSize: 14, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>°</span>
                    <span style={{ fontFamily: "'DM Sans'", fontSize: 9, color: "var(--text-faint)", textTransform: "capitalize", textAlign: "center", lineHeight: 1.2, maxWidth: 60 }}>{h.desc}</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                      <span style={{ fontSize: 8 }}>💨</span>
                      <span style={{ fontFamily: "'DM Sans'", fontSize: 9, color: "rgba(255,255,255,0.35)" }}>{h.wind.toFixed(1)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--border-strong)", textAlign: "center", padding: 20 }}>Hourly data loading...</div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── FORECAST CALENDAR ─── */
function ForecastCalendar({ forecastDays, weatherHistory }) {
  const [activeTab, setActiveTab] = useState("forecast");
  if (!forecastDays || forecastDays.length === 0) return null;

  const paramCols = [
    { key: "weather", label: "Weather", icon: "☁️" },
    { key: "temp", label: "Temp (°C)", icon: "🌡" },
    { key: "humidity", label: "Humidity", icon: "💧" },
    { key: "pressure", label: "Pressure", icon: "🔘" },
    { key: "wind", label: "Wind", icon: "💨" },
    { key: "clouds", label: "Clouds", icon: "☁" },
    { key: "rain", label: "Rain", icon: "🌧" },
  ];

  const tempColor = (t) => t <= 10 ? "#60A5FA" : t <= 25 ? "#4ADEAA" : t <= 35 ? "#FACC15" : "#EF4444";
  const humColor = (h) => h <= 40 ? "#FACC15" : h <= 70 ? "#4ADEAA" : "#60A5FA";
  const windColor = (w) => w <= 3 ? "#4ADEAA" : w <= 8 ? "#FACC15" : "#F97316";

  const isHistory = activeTab === "history";

  // Format history records similarly to forecastDays
  const historyDays = (weatherHistory || []).map(r => {
    const d = new Date(r.date);
    return {
      dayLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
      dateLabel: d.toLocaleDateString("en-US", { day: "2-digit", month: "short" }),
      description: r.weather?.description || "—",
      icon: r.weather?.icon,
      tempMax: r.weather?.temp_max ?? r.weather?.temp ?? 0,
      tempMin: r.weather?.temp_min ?? r.weather?.temp ?? 0,
      humidity: r.weather?.humidity ?? 0,
      pressure: r.weather?.pressure ?? 0,
      wind: r.weather?.wind_speed ?? 0,
      clouds: r.weather?.clouds ?? 0,
      rain: 0,
      isToday: false,
    };
  });

  const displayData = isHistory ? historyDays : forecastDays;

  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .3s both", padding: "20px 22px", overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <WLabel>📅 Environment Timeline</WLabel>
        <div style={{ display: "flex", background: "var(--halo-light)", borderRadius: 8, padding: 4 }}>
          <button
            onClick={() => setActiveTab("forecast")}
            style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: !isHistory ? "rgba(74,222,170,0.2)" : "transparent", color: !isHistory ? "#4ADEAA" : "var(--text-dim)", fontFamily: "'Syne'", fontWeight: 600, fontSize: 12, cursor: "pointer", transition: "all 0.2s" }}>
            Future Forecast
          </button>
          <button
            onClick={() => setActiveTab("history")}
            style={{ padding: "6px 14px", borderRadius: 6, border: "none", background: isHistory ? "rgba(74,222,170,0.2)" : "transparent", color: isHistory ? "#4ADEAA" : "var(--text-dim)", fontFamily: "'Syne'", fontWeight: 600, fontSize: 12, cursor: "pointer", transition: "all 0.2s" }}>
            Past Data
          </button>
        </div>
      </div>

      {isHistory && displayData.length === 0 ? (
        <div style={{ padding: "40px 20px", textAlign: "center" }}>
          <div style={{ fontSize: 24, marginBottom: 8 }}>🕰️</div>
          <div style={{ fontFamily: "'Syne'", fontWeight: 600, fontSize: 15, color: "var(--text-main)", marginBottom: 4 }}>No historical data yet</div>
          <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "var(--text-dim)", maxWidth: 400, margin: "0 auto" }}>
            Data is now being cached automatically upon search. Check back tomorrow to see past records appear here. No mock data is shown.
          </div>
        </div>
      ) : (
        <div style={{ overflowX: "auto", marginTop: 6 }}>
          <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: "0 6px", minWidth: 700 }}>
            <thead>
              <tr>
                <th style={{ fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.1em", textAlign: "left", padding: "10px 10px", whiteSpace: "nowrap" }}>Date</th>
                {paramCols.map(p => (
                  <th key={p.key} style={{ fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 13, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.11em", textAlign: "center", padding: "10px 8px", whiteSpace: "nowrap" }}>{p.icon} {p.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayData.map((d, i) => {
                const isToday = d.isToday;
                const rowBg = isToday ? "rgba(74,222,170,0.10)" : "var(--bg-card-fainter)";
                const rowBorder = isToday ? "1px solid rgba(74,222,170,0.30)" : "1px solid var(--bg-card)";
                const iconUrl = d.icon ? `https://openweathermap.org/img/wn/${d.icon}@2x.png` : null;
                return (
                  <tr key={i} title={isHistory ? "Sourced from real historical DB cache" : ""} style={{ background: rowBg, border: rowBorder, borderRadius: 12, transition: "background .2s, transform .2s", cursor: "default" }}
                    onMouseEnter={e => { e.currentTarget.style.background = isToday ? "rgba(74,222,170,0.18)" : "var(--bg-card-hover)"; e.currentTarget.style.transform = "scale(1.005)"; }}
                    onMouseLeave={e => { e.currentTarget.style.background = rowBg; e.currentTarget.style.transform = "scale(1)"; }}
                  >
                    <td style={{ padding: "10px 10px", borderRadius: "10px 0 0 10px", whiteSpace: "nowrap", borderLeft: isToday ? "3px solid #4ADEAA" : "3px solid transparent" }}>
                      <div style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 13, color: isToday ? "#4ADEAA" : "var(--text-main)" }}>{d.dayLabel}</div>
                      <div style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "var(--text-faint)", marginTop: 1 }}>{d.dateLabel}</div>
                    </td>
                    <td style={{ padding: "8px 8px", textAlign: "center" }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                        {iconUrl && <img src={iconUrl} alt="" style={{ width: 32, height: 32, filter: "drop-shadow(0 0 4px rgba(255,255,255,0.2))" }} />}
                        <span style={{ fontFamily: "'DM Sans'", fontSize: 11, color: "rgba(255,255,255,0.7)", textTransform: "capitalize", maxWidth: 90, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.description}</span>
                      </div>
                    </td>
                    <td style={{ padding: "8px 8px", textAlign: "center" }}>
                      <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 15, color: tempColor(d.tempMax) }}>{d.tempMax.toFixed(0)}</span><span style={{ fontFamily: "'DM Sans'", fontSize: 14, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>°</span>
                      <span style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-faint)", margin: "0 3px" }}>/</span>
                      <span style={{ fontFamily: "'Syne'", fontWeight: 600, fontSize: 13, color: tempColor(d.tempMin) }}>{d.tempMin.toFixed(0)}</span><span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>°</span>
                    </td>
                    <td style={{ padding: "8px 8px", textAlign: "center" }}>
                      <span style={{ fontFamily: "'Syne'", fontWeight: 600, fontSize: 14, color: humColor(d.humidity) }}>{d.humidity}</span><span style={{ fontFamily: "'DM Sans'", fontSize: 14, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>%</span>
                    </td>
                    <td style={{ padding: "8px 8px", textAlign: "center" }}>
                      <span style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 13, color: "var(--text-high)" }}>{d.pressure}</span>
                      <span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>hPa</span>
                    </td>
                    <td style={{ padding: "8px 8px", textAlign: "center" }}>
                      <span style={{ fontFamily: "'Syne'", fontWeight: 600, fontSize: 13, color: windColor(d.wind) }}>{d.wind.toFixed(1)}</span>
                      <span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>m/s</span>
                    </td>
                    <td style={{ padding: "8px 8px", textAlign: "center" }}>
                      <span style={{ fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 14, color: "var(--text-main)" }}>{d.clouds}</span><span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>%</span>
                    </td>
                    <td style={{ padding: "8px 8px", textAlign: "center", borderRadius: "0 10px 10px 0" }}>
                      <span style={{ fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 14, color: d.rain > 0 ? "#60A5FA" : "var(--border-strong)" }}>{d.rain > 0 ? d.rain.toFixed(1) : "—"}</span>
                      {d.rain > 0 ? <span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginLeft: 3 }}>mm</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ─── ALERTS PANEL ─── */
/* ─── BREATHING LOADER ─── */
function BreathingLoader() {
  const particles = Array.from({ length: 8 });
  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", zIndex: 9999, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {/* Background Glow */}
      <div style={{ position: "absolute", width: "60vw", height: "60vw", background: "radial-gradient(circle, rgba(74,222,170,0.08) 0%, transparent 70%)", filter: "blur(60px)", pointerEvents: "none" }} />

      <div style={{ position: "relative", width: 160, height: 160, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {/* Floating Particles */}
        {particles.map((_, i) => (
          <div key={i} style={{
            position: "absolute",
            width: 4, height: 4,
            background: i % 2 === 0 ? "#4ADEAA" : "#60A5FA",
            borderRadius: "50%",
            animation: `floatParticle ${3 + i}s linear infinite`,
            animationDelay: `${i * 0.5}s`,
            left: "50%", top: "50%",
            marginLeft: -2, marginTop: -2,
            transform: `rotate(${i * 45}deg) translateX(${20 + i * 5}px)`
          }} />
        ))}

        {/* Outer Orbit */}
        <div style={{ position: "absolute", width: "100%", height: "100%", border: "1px solid rgba(255,255,255,0.05)", borderRadius: "50%" }} />
        <div style={{ position: "absolute", width: "100%", height: "100%", border: "1.5px solid transparent", borderTopColor: "rgba(96,165,250,0.4)", borderRadius: "50%", animation: "rotateCw 8s linear infinite" }} />

        {/* Mid Orbit */}
        <div style={{ position: "absolute", width: "75%", height: "75%", border: "1px dashed rgba(74,222,170,0.2)", borderRadius: "50%", animation: "rotateCcw 12s linear infinite" }} />

        {/* Core Engine */}
        <div style={{ position: "relative", width: 60, height: 60, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ position: "absolute", inset: -10, background: "rgba(74,222,170,0.15)", borderRadius: "50%", filter: "blur(20px)", animation: "breatheLight 4s ease-in-out infinite" }} />
          <img src={brandLogo} alt="Pranvaayu"
            style={{
              width: "100%", height: "auto", position: "relative", zIndex: 2,
              filter: "drop-shadow(0 0 15px rgba(74,222,170,0.4))",
              animation: "breatheLight 4s ease-in-out infinite"
            }}
          />
        </div>
      </div>

      <div style={{ marginTop: 60, textAlign: "center", position: "relative", zIndex: 10 }}>
        <div style={{ fontFamily: "'Syne'", fontSize: 28, fontWeight: 800, color: "#fff", letterSpacing: "0.1em", textTransform: "uppercase", animation: "textGlitch 5s infinite" }}>
          Sensing life
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, justifyContent: "center" }}>
          <div style={{ width: 40, height: 1, background: "linear-gradient(to right, transparent, rgba(255,255,255,0.2))" }} />
          <div style={{ fontFamily: "'DM Sans'", fontSize: 13, color: "rgba(255,255,255,0.5)", textTransform: "uppercase", letterSpacing: "0.3em", fontWeight: 500 }}>
            Atmospheric Pulse
          </div>
          <div style={{ width: 40, height: 1, background: "linear-gradient(to left, transparent, rgba(255,255,255,0.2))" }} />
        </div>
      </div>
    </div>
  );
}

function AlertsPanel({ open, airData }) {
  const pm = airData?.pm2_5 || 168;
  const no2 = airData?.no2 || 42;
  const alerts = [
    { color: "#EF4444", title: "High PM2.5 Alert", sub: `${pm.toFixed(0)} µg/m³ — Avoid outdoor activity`, time: "Now", icon: <LungExclaim /> },
    { color: "#FACC15", title: "NO₂ Elevated", sub: `${no2.toFixed(0)} ppb — Limit exposure if asthmatic`, time: "15 min ago", icon: <LungExclaim /> },
    { color: "#4ADEAA", title: "Wear N95 Mask", sub: "High particulate forecast until 6 PM", time: "Tip", icon: <img src={brandLogo} alt="" style={{ width: 16, height: "auto" }} /> },
  ];
  return (
    <div style={{ position: "absolute", top: 70, right: -12, width: 280, zIndex: 50, transform: open ? "translateX(0)" : "translateX(340px)", transition: "transform 0.4s ease-out", display: "flex", flexDirection: "column", gap: 8 }}>
      {alerts.map((a, i) => (
        <div key={i} style={{ background: "var(--bg-card)", backdropFilter: "blur(12px)", border: "1px solid var(--border-faint)", borderRadius: 12, padding: "12px 14px", borderLeft: `4px solid ${a.color}`, animation: open ? `slideInRight .4s ease ${i * 0.1}s both` : "none" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>{a.icon}<span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 700, fontSize: 13, color: "var(--text-main)" }}>{a.title}</span></div>
            <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 500, fontSize: 10, color: a.color, background: `${a.color}20`, padding: "2px 8px", borderRadius: 8 }}>{a.time}</span>
          </div>
          <p style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 11, color: "rgba(255,255,255,0.65)", margin: 0 }}>{a.sub}</p>
        </div>
      ))}
    </div>
  );
}

/* ─── WEATHER CARD COMPONENTS ─── */
const WLabel = ({ children }) => <div style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 700, fontSize: 16, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-main)", marginBottom: 10 }}>{children}</div>;
const WVal = ({ children, color = "var(--text-main)" }) => <span style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 44, color }}>{children}</span>;
const WSub = ({ children }) => <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 16, color: "rgba(255,255,255,0.65)" }}>{children}</span>;

function TempCard({ w }) {
  const t = w?.main?.temp ?? "--", fl = w?.main?.feels_like ?? "--", mn = w?.main?.temp_min ?? "--", mx = w?.main?.temp_max ?? "--";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .05s both" }}>
      <WLabel>🌡 Air Temperature</WLabel>
      <WVal>{typeof t === "number" ? t.toFixed(1) : t}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)", marginLeft: 4 }}>°C</span>
      <div style={{ display: "flex", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
        <WSub>Feels {typeof fl === "number" ? fl.toFixed(1) : fl}°C</WSub>
        <WSub>↓{typeof mn === "number" ? mn.toFixed(0) : mn}° ↑{typeof mx === "number" ? mx.toFixed(0) : mx}°</WSub>
      </div>
      {typeof t === "number" && <div style={{ marginTop: 12, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.min(100, ((t + 10) / 60) * 100)}%`, borderRadius: 3, background: "linear-gradient(90deg,#60A5FA,#FACC15,#EF4444)" }} /></div>}
    </div>
  );
}
function HumidityCard({ w }) {
  const rh = w?.main?.humidity ?? "--", t = w?.main?.temp;
  const dp = typeof t === "number" && typeof rh === "number" ? calcDewPoint(t, rh) : "--";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .1s both" }}>
      <WLabel>💧 Humidity</WLabel>
      <WVal color="#60A5FA">{rh}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)", marginLeft: 4 }}>%</span>
      <div style={{ marginTop: 8 }}><WSub>Dew Point: {dp}°C</WSub></div>
      {typeof rh === "number" && <div style={{ marginTop: 12, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${rh}%`, borderRadius: 3, background: "linear-gradient(90deg,#4ADEAA,#60A5FA)" }} /></div>}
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
      <WVal>{p}</WVal><span style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 20, fontWeight: 600, color: "var(--text-main)", marginLeft: 4 }}> hPa</span>
      <div style={{ marginTop: 8, display: "flex", gap: 12 }}>
        <WSub>Sea Level: {sl} hPa</WSub>
        <span style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fontSize: 16, color: tc }}>{trend}</span>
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
        <WVal>{typeof sp === "number" ? sp.toFixed(1) : sp}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)", marginLeft: 4 }}> m/s</span>
        <svg width="52" height="52" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="none" stroke="var(--border-light)" strokeWidth="1" /><text x="18" y="8" textAnchor="middle" style={{ fontSize: 6, fill: "var(--text-faint)" }}>N</text><line x1="18" y1="18" x2={18 + 12 * Math.sin(dg * Math.PI / 180)} y2={18 - 12 * Math.cos(dg * Math.PI / 180)} stroke="#4ADEAA" strokeWidth="2" strokeLinecap="round" /><circle cx="18" cy="18" r="2" fill="#4ADEAA" /></svg>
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
      <WVal color={rain > 0 ? "#60A5FA" : "#4ADEAA"}>{rain.toFixed(1)}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)", marginLeft: 4 }}> mm</span>
      <div style={{ marginTop: 8, display: "flex", gap: 12 }}><WSub>Rate: {rate}</WSub>{snow > 0 && <WSub>Snow: {snow} mm</WSub>}</div>
    </div>
  );
}
function CloudCard({ w }) {
  const cl = w?.clouds?.all ?? "--", desc = w?.weather?.[0]?.description ?? "N/A";
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .3s both" }}>
      <WLabel>☁ Cloud Cover</WLabel>
      <WVal>{cl}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)", marginLeft: 4 }}>%</span>
      <div style={{ marginTop: 6 }}><WSub>Type: {desc}</WSub></div>
      {typeof cl === "number" && <div style={{ marginTop: 12, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${cl}%`, borderRadius: 3, background: "rgba(255,255,255,0.35)" }} /></div>}
    </div>
  );
}
function VisCard({ w }) {
  const v = w?.visibility != null ? (w.visibility / 1000).toFixed(1) : "--";
  const pct = w?.visibility != null ? Math.min(100, (w.visibility / 10000) * 100) : 0;
  return (
    <div className="widget-card" style={{ animation: "fadeInUp .5s ease .35s both" }}>
      <WLabel>👁 Visibility</WLabel>
      <WVal>{v}</WVal><span style={{ fontFamily: "'DM Sans'", fontSize: 20, fontWeight: 600, color: "var(--text-main)", marginLeft: 4 }}> km</span>
      <div style={{ marginTop: 12, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.12)", overflow: "hidden" }}><div style={{ height: "100%", width: `${pct}%`, borderRadius: 3, background: "linear-gradient(90deg,#F97316,#4ADEAA)" }} /></div>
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
      <div style={{ marginTop: 8 }}><WSub>Solar Irradiance: ~{sol} W/m²</WSub></div>
      <div style={{ marginTop: 12, display: "flex", gap: 3 }}>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => <div key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: i <= uv ? (i <= 2 ? "#4ADEAA" : i <= 5 ? "#FACC15" : i <= 7 ? "#F97316" : "#EF4444") : "var(--border-faint)" }} />)}</div>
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginTop: 8 }}>
        {items.map(it => (
          <div key={it.label} style={{ background: "var(--bg-card)", borderRadius: 14, padding: "16px 18px" }}>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 14, color: "rgba(255,255,255,0.95)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6, fontWeight: 700 }}>{it.label}</div>
            <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 30, color: it.color }}>{it.val}</span>
            <span style={{ fontFamily: "'DM Sans'", fontSize: 18, fontWeight: 600, color: "var(--text-main)", marginLeft: 5 }}>{it.unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}


/* ─── MINI SPARKLINE (extracted to avoid re-mount on parent re-render) ─── */
function MiniSparkline({ data, dataKey, color, label, unit }) {
  if (!data || data.length === 0) return null;
  const vals = data.map(d => d.components?.[dataKey] || 0);
  const max = Math.max(...vals, 1);
  const min = Math.min(...vals);
  const w = 160, h = 40;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${h - ((v - min) / (max - min + 0.1)) * (h - 4) - 2}`).join(" ");
  const current = vals[vals.length - 1];
  return (
    <div className="widget-card" style={{ padding: "16px 18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontFamily: "'DM Sans'", fontSize: 12, textTransform: "uppercase", letterSpacing: "0.1em", color: "rgba(255,255,255,0.9)", fontWeight: 700 }}>{label}</span>
        <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 18, color }}>{current.toFixed(1)} <span style={{ fontFamily: "'DM Sans'", fontSize: 14, fontWeight: 600, color: "var(--text-main)", marginLeft: 2 }}>{unit}</span></span>
      </div>
      <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <polygon points={`0,${h} ${pts} ${w},${h}`} fill={`${color}15`} />
      </svg>
    </div>
  );
}

/* ─── ANALYTICS PANEL ─── */
const AnalyticsPanel = React.memo(({ airData, weatherData, city, forecastData, airHistory }) => {
  const [timeRange, setTimeRange] = useState("7d");
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const svgW = 600, svgH = 260;

  // Process air history into hourly AQI data
  const processedData = React.useMemo(() => {
    if (!airHistory || !airHistory.length) return null;
    const hours = timeRange === "24h" ? 24 : timeRange === "3d" ? 72 : 168;
    const sliced = airHistory.slice(-hours);
    return sliced.map(item => ({
      dt: item.dt,
      pm25: item.components?.pm2_5 || 0,
      no2: item.components?.no2 || 0,
      o3: item.components?.o3 || 0,
      co: item.components?.co || 0,
      so2: item.components?.so2 || 0,
      pm10: item.components?.pm10 || 0,
      aqi: calcAQIfromPM25(item.components?.pm2_5 || 0),
    }));
  }, [airHistory, timeRange]);

  // Compute stats
  const stats = React.useMemo(() => {
    if (!processedData) return { avgAqi: 0, maxAqi: 0, minAqi: 0, avgPm25: 0, trend: 0, categories: {} };
    const aqiVals = processedData.map(d => d.aqi);
    const avg = Math.round(aqiVals.reduce((a, b) => a + b, 0) / aqiVals.length);
    const half = Math.floor(aqiVals.length / 2);
    const firstHalf = aqiVals.slice(0, half);
    const secondHalf = aqiVals.slice(half);
    const avg1 = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
    const avg2 = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
    const trend = avg1 > 0 ? Math.round(((avg2 - avg1) / avg1) * 100) : 0;
    const cats = { good: 0, moderate: 0, sensitive: 0, unhealthy: 0, veryUnhealthy: 0, hazardous: 0 };
    aqiVals.forEach(a => { if (a <= 50) cats.good++; else if (a <= 100) cats.moderate++; else if (a <= 150) cats.sensitive++; else if (a <= 200) cats.unhealthy++; else if (a <= 300) cats.veryUnhealthy++; else cats.hazardous++; });
    const pm25Vals = processedData.map(d => d.pm25);
    return { avgAqi: avg, maxAqi: Math.max(...aqiVals), minAqi: Math.min(...aqiVals), avgPm25: (pm25Vals.reduce((a, b) => a + b, 0) / pm25Vals.length).toFixed(1), trend, categories: cats, total: aqiVals.length };
  }, [processedData]);

  // Estimated affected based on AQI
  const currentAqi = airData ? calcAQIfromPM25(airData.pm2_5 || 0) : 0;
  const affectedEst = currentAqi > 150 ? "48,200+" : currentAqi > 100 ? "24,800" : currentAqi > 50 ? "8,400" : "1,200";

  // Chart points
  const maxAQI = Math.max(250, (stats.maxAqi || 200) + 30);
  const chartData = processedData || [];
  const aqiPts = chartData.map((d, i) => { const x = (i / Math.max(1, chartData.length - 1)) * svgW; const y = svgH - (d.aqi / maxAQI) * svgH; return { x, y, ...d }; });
  const aqiLineStr = aqiPts.map(p => `${p.x},${p.y}`).join(" ");
  const aqiAreaStr = `0,${svgH} ${aqiLineStr} ${svgW},${svgH}`;
  // ER visits estimate: rough correlation factor
  const erMax = 80;
  const erPts = aqiPts.map(p => ({ x: p.x, y: svgH - (Math.min(erMax, p.aqi * 0.35) / erMax) * svgH }));
  const erLineStr = erPts.map(p => `${p.x},${p.y}`).join(" ");

  // WHO limits for pollutant bars
  const whoLimits = { "PM2.5": 15, "PM10": 45, "NO₂": 25, "O₃": 100, "CO": 4000, "SO₂": 40 };
  const currentPollutants = airData ? [
    { name: "PM2.5", val: airData.pm2_5 || 0, unit: "µg/m³", who: 15, color: "#F97316" },
    { name: "PM10", val: airData.pm10 || 0, unit: "µg/m³", who: 45, color: "#FACC15" },
    { name: "NO₂", val: airData.no2 || 0, unit: "µg/m³", who: 25, color: "#60A5FA" },
    { name: "O₃", val: airData.o3 || 0, unit: "µg/m³", who: 100, color: "#4ADEAA" },
    { name: "CO", val: airData.co || 0, unit: "µg/m³", who: 4000, color: "#A78BFA" },
    { name: "SO₂", val: airData.so2 || 0, unit: "µg/m³", who: 40, color: "#F472B6" },
  ] : [];

  // Last 24h sparkline data for mini charts
  const last24h = React.useMemo(() => {
    if (!airHistory) return null;
    return airHistory.slice(-24);
  }, [airHistory]);

  // Health impact data
  const healthImpacts = [
    { pollutant: "PM2.5", organ: "Lungs, Heart", effects: "Respiratory inflammation, cardiac arrest risk", risk: currentAqi > 150 ? "High" : currentAqi > 50 ? "Moderate" : "Low" },
    { pollutant: "NO₂", organ: "Airways", effects: "Bronchial inflammation, asthma aggravation", risk: (airData?.no2 || 0) > 40 ? "High" : (airData?.no2 || 0) > 20 ? "Moderate" : "Low" },
    { pollutant: "O₃", organ: "Lungs", effects: "Chest pain, reduced lung function, coughing", risk: (airData?.o3 || 0) > 100 ? "High" : (airData?.o3 || 0) > 50 ? "Moderate" : "Low" },
    { pollutant: "CO", organ: "Blood, Brain", effects: "Headache, dizziness, impaired cognition", risk: (airData?.co || 0) > 10000 ? "High" : (airData?.co || 0) > 4000 ? "Moderate" : "Low" },
    { pollutant: "SO₂", organ: "Airways, Skin", effects: "Throat irritation, skin inflammation", risk: (airData?.so2 || 0) > 40 ? "High" : (airData?.so2 || 0) > 20 ? "Moderate" : "Low" },
  ];
  const riskColor = r => r === "High" ? "#EF4444" : r === "Moderate" ? "#FACC15" : "#4ADEAA";

  // AQI category donut
  const catData = [
    { label: "Good", count: stats.categories.good || 0, color: "#4ADEAA" },
    { label: "Moderate", count: stats.categories.moderate || 0, color: "#FACC15" },
    { label: "USG", count: stats.categories.sensitive || 0, color: "#F97316" },
    { label: "Unhealthy", count: stats.categories.unhealthy || 0, color: "#EF4444" },
    { label: "V.Unhealthy", count: stats.categories.veryUnhealthy || 0, color: "#7C3AED" },
    { label: "Hazardous", count: stats.categories.hazardous || 0, color: "#991B1B" },
  ].filter(c => c.count > 0);
  const donutTotal = catData.reduce((s, c) => s + c.count, 0) || 1;
  const donutR = 40, donutC = Math.PI * 2 * donutR;
  let donutOffset = 0;

  // MiniSparkline is now defined outside AnalyticsPanel to prevent re-mount flicker

  return (
    <div style={{ padding: "36px 32px", animation: "fadeInUp .5s ease", overflowY: "auto", maxHeight: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 700, fontSize: 32, color: "var(--text-main)", margin: 0 }}>Public Health Analytics</h2>
          <p style={{ fontFamily: "'DM Sans',sans-serif", fontWeight: 400, fontSize: 14, color: "var(--text-muted)", marginTop: 4 }}>{city || "Regional"} — AQI & Respiratory Disease Correlation</p>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {["24h", "3d", "7d"].map(r => (
            <button key={r} onClick={() => setTimeRange(r)} style={{ fontFamily: "'DM Sans'", fontSize: 11, fontWeight: 600, padding: "5px 14px", borderRadius: 8, border: timeRange === r ? "1px solid rgba(74,222,170,0.6)" : "1px solid rgba(255,255,255,0.12)", background: timeRange === r ? "rgba(74,222,170,0.15)" : "var(--bg-card-faint)", color: timeRange === r ? "#4ADEAA" : "var(--text-dim)", cursor: "pointer", transition: "all .2s" }}>{r}</button>
          ))}
        </div>
      </div>

      {/* ── ROW 1: Main Chart + Stat Cards ── */}
      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 20, marginBottom: 20, marginTop: 20 }}>
        <div className="widget-card" style={{ padding: "20px 22px" }}>
          <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 14 }}>{timeRange === "24h" ? "24-Hour" : timeRange === "3d" ? "3-Day" : "7-Day"} AQI Trend vs Estimated ER Visits</div>
          {chartData.length > 0 ? (
            <>
              <svg width="100%" height={svgH + 40} viewBox={`-40 -14 ${svgW + 55} ${svgH + 44}`} preserveAspectRatio="xMidYMid meet" style={{ display: "block" }}
                onMouseLeave={() => setHoveredPoint(null)}>
                {[0, 50, 100, 150, 200, 300].filter(v => v <= maxAQI).map(v => (
                  <g key={v}>
                    <text x="-10" y={svgH - (v / maxAQI) * svgH + 4} textAnchor="end" style={{ fontFamily: "'DM Sans'", fontSize: 10, fill: "rgba(255,255,255,0.35)" }}>{v}</text>
                    <line x1="0" y1={svgH - (v / maxAQI) * svgH} x2={svgW} y2={svgH - (v / maxAQI) * svgH} stroke="var(--bg-card)" strokeWidth="1" />
                  </g>
                ))}
                {aqiPts.filter((_, i) => i % Math.max(1, Math.floor(aqiPts.length / 7)) === 0).map((p, i) => {
                  const d = new Date(p.dt * 1000);
                  const lbl = timeRange === "24h" ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
                  return <text key={i} x={p.x} y={svgH + 16} textAnchor="middle" style={{ fontFamily: "'DM Sans'", fontSize: 9, fill: "rgba(255,255,255,0.35)" }}>{lbl}</text>;
                })}
                {/* WHO 24h PM2.5 guideline as dashed line at AQI ~50 */}
                <line x1="0" y1={svgH - (50 / maxAQI) * svgH} x2={svgW} y2={svgH - (50 / maxAQI) * svgH} stroke="rgba(74,222,170,0.3)" strokeWidth="1" strokeDasharray="6,4" />
                <text x={svgW + 4} y={svgH - (50 / maxAQI) * svgH + 3} style={{ fontFamily: "'DM Sans'", fontSize: 8, fill: "rgba(74,222,170,0.5)" }}>WHO</text>
                <polygon points={aqiAreaStr} fill="rgba(249,115,22,0.18)" />
                <polyline points={aqiLineStr} fill="none" stroke="#F97316" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <polyline points={erLineStr} fill="none" stroke="rgba(239,68,68,0.80)" strokeWidth="1.5" strokeDasharray="5,3" strokeLinecap="round" strokeLinejoin="round" />
                {/* Hover interaction zones */}
                {aqiPts.map((p, i) => (
                  <rect key={i} x={p.x - svgW / aqiPts.length / 2} y={0} width={svgW / aqiPts.length} height={svgH} fill="transparent" onMouseEnter={() => setHoveredPoint(i)} style={{ cursor: "crosshair" }} />
                ))}
                {/* Hover tooltip */}
                {hoveredPoint !== null && aqiPts[hoveredPoint] && (() => {
                  const p = aqiPts[hoveredPoint];
                  const d = new Date(p.dt * 1000);
                  return (
                    <g>
                      <line x1={p.x} y1={0} x2={p.x} y2={svgH} stroke="rgba(255,255,255,0.2)" strokeWidth="1" strokeDasharray="3,3" />
                      <circle cx={p.x} cy={p.y} r="4" fill="#F97316" stroke="var(--text-main)" strokeWidth="1.5" />
                      <rect x={Math.min(p.x + 8, svgW - 120)} y={Math.max(p.y - 52, 0)} width="115" height="48" rx="8" fill="rgba(0,0,0,0.85)" stroke="var(--border-light)" strokeWidth="1" />
                      <text x={Math.min(p.x + 16, svgW - 112)} y={Math.max(p.y - 36, 14)} style={{ fontFamily: "'DM Sans'", fontSize: 9, fill: "var(--text-muted)" }}>{d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} {d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</text>
                      <text x={Math.min(p.x + 16, svgW - 112)} y={Math.max(p.y - 22, 28)} style={{ fontFamily: "'Syne'", fontSize: 11, fontWeight: 700, fill: "#F97316" }}>AQI: {p.aqi}</text>
                      <text x={Math.min(p.x + 16, svgW - 112)} y={Math.max(p.y - 10, 40)} style={{ fontFamily: "'DM Sans'", fontSize: 9, fill: "var(--text-dim)" }}>PM2.5: {p.pm25.toFixed(1)} µg/m³</text>
                    </g>
                  );
                })()}
              </svg>
              <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ width: 14, height: 3, background: "#F97316", borderRadius: 2 }} /><span style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "var(--text-dim)" }}>AQI (from PM2.5)</span></div>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ width: 14, height: 0, borderTop: "2px dashed rgba(239,68,68,0.80)" }} /><span style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "var(--text-dim)" }}>Est. ER Visits</span></div>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ width: 14, height: 0, borderTop: "1px dashed rgba(74,222,170,0.4)" }} /><span style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "var(--text-dim)" }}>WHO Guideline</span></div>
              </div>
            </>
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: svgH, color: "var(--border-strong)", fontFamily: "'DM Sans'", fontSize: 14 }}>Loading air quality history…</div>
          )}
        </div>

        {/* Right — dynamic stat cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="widget-card" style={{ animation: "fadeInUp .5s ease .1s both" }}>
            <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 6 }}>Current AQI</div>
            <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 36, color: aqiColor(currentAqi) }}>{currentAqi}</span>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>{currentAqi <= 50 ? "Good" : currentAqi <= 100 ? "Moderate" : currentAqi <= 150 ? "Unhealthy for Sensitive" : "Unhealthy"} — {city}</div>
          </div>
          <div className="widget-card" style={{ animation: "fadeInUp .5s ease .15s both" }}>
            <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 6 }}>Avg. AQI ({timeRange})</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 28, color: aqiColor(stats.avgAqi) }}>{stats.avgAqi}</span>
              <span style={{ fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 12, color: stats.trend > 0 ? "#EF4444" : "#4ADEAA", background: stats.trend > 0 ? "rgba(239,68,68,0.15)" : "rgba(74,222,170,0.15)", padding: "2px 8px", borderRadius: 8 }}>{stats.trend > 0 ? "+" : ""}{stats.trend}%</span>
            </div>
            <div style={{ display: "flex", gap: 2, marginTop: 8 }}><div style={{ height: 4, flex: 1, borderRadius: 2, background: "rgba(255,255,255,0.12)" }}><div style={{ height: "100%", width: `${Math.min(100, (stats.avgAqi / 300) * 100)}%`, borderRadius: 2, background: `linear-gradient(90deg, #4ADEAA, ${aqiColor(stats.avgAqi)})` }} /></div></div>
          </div>
          <div className="widget-card" style={{ animation: "fadeInUp .5s ease .2s both" }}>
            <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 6 }}>Affected Residents (Est.)</div>
            <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 28, color: "#F97316" }}>{affectedEst}</span>
            <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>within 5km radius</div>
          </div>
          <div className="widget-card" style={{ animation: "fadeInUp .5s ease .25s both" }}>
            <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 6 }}>Peak AQI ({timeRange})</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <span style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 28, color: aqiColor(stats.maxAqi) }}>{stats.maxAqi}</span>
              <span style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-faint)" }}>min {stats.minAqi}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── ROW 2: Pollutant vs WHO Heatmap + AQI Category Donut ── */}
      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 20, marginBottom: 20 }}>
        <div className="widget-card" style={{ animation: "fadeInUp .5s ease .3s both" }}>
          <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 16 }}>🛡 Pollutant Levels vs WHO Guidelines</div>
          {currentPollutants.map(p => {
            const pct = Math.min(100, (p.val / (p.who * 3)) * 100);
            const whoPct = (p.who / (p.who * 3)) * 100;
            const exceeded = p.val > p.who;
            return (
              <div key={p.name} style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontFamily: "'DM Sans'", fontSize: 12, fontWeight: 600, color: "var(--text-main)" }}>{p.name}</span>
                  <span style={{ fontFamily: "'DM Sans'", fontSize: 11, color: exceeded ? "#EF4444" : "#4ADEAA" }}>{p.val.toFixed(1)} / {p.who} {p.unit} {exceeded ? "⚠️" : "✓"}</span>
                </div>
                <div style={{ position: "relative", height: 8, borderRadius: 4, background: "var(--bg-card-hover)" }}>
                  <div style={{ height: "100%", width: `${pct}%`, borderRadius: 4, background: exceeded ? `linear-gradient(90deg, ${p.color}, #EF4444)` : p.color, transition: "width .5s" }} />
                  <div style={{ position: "absolute", left: `${whoPct}%`, top: -3, width: 2, height: 14, background: "var(--text-dim)", borderRadius: 1 }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="widget-card" style={{ animation: "fadeInUp .5s ease .35s both", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 12, alignSelf: "flex-start" }}>📊 AQI Category Distribution ({timeRange})</div>
          <svg width="140" height="140" viewBox="0 0 120 120" style={{ marginBottom: 12 }}>
            {catData.map((c, i) => {
              const dashLen = (c.count / donutTotal) * donutC;
              const el = <circle key={i} cx="60" cy="60" r={donutR} fill="none" stroke={c.color} strokeWidth="14" strokeDasharray={`${dashLen} ${donutC - dashLen}`} strokeDashoffset={-donutOffset} transform="rotate(-90 60 60)" />;
              donutOffset += dashLen;
              return el;
            })}
            <text x="60" y="58" textAnchor="middle" style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 18, fill: "var(--text-main)" }}>{donutTotal}</text>
            <text x="60" y="72" textAnchor="middle" style={{ fontFamily: "'DM Sans'", fontSize: 9, fill: "var(--text-faint)" }}>data points</text>
          </svg>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            {catData.map(c => (
              <div key={c.label} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: c.color }} />
                <span style={{ fontFamily: "'DM Sans'", fontSize: 10, color: "var(--text-muted)" }}>{c.label} ({c.count})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── ROW 3: 24h Sparklines ── */}
      <div style={{ fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-faint)", marginBottom: 10 }}>📈 Last 24-Hour Pollutant Trends</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 20 }}>
        <MiniSparkline data={last24h} dataKey="pm2_5" color="#F97316" label="PM2.5" unit="µg/m³" />
        <MiniSparkline data={last24h} dataKey="no2" color="#60A5FA" label="NO₂" unit="µg/m³" />
        <MiniSparkline data={last24h} dataKey="o3" color="#4ADEAA" label="O₃" unit="µg/m³" />
        <MiniSparkline data={last24h} dataKey="co" color="#A78BFA" label="CO" unit="µg/m³" />
      </div>

      {/* ── ROW 4: Health Impact Table ── */}
      <div className="widget-card" style={{ marginBottom: 20, animation: "fadeInUp .5s ease .4s both" }}>
        <div style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 14 }}>🏥 Health Impact Assessment</div>
        <div style={{ display: "grid", gridTemplateColumns: "100px 110px 1fr 80px", gap: 0, fontFamily: "'DM Sans'", fontSize: 11 }}>
          <div style={{ padding: "8px 10px", fontWeight: 700, color: "var(--text-dim)", borderBottom: "1px solid rgba(255,255,255,0.1)", textTransform: "uppercase", fontSize: 10 }}>Pollutant</div>
          <div style={{ padding: "8px 10px", fontWeight: 700, color: "var(--text-dim)", borderBottom: "1px solid rgba(255,255,255,0.1)", textTransform: "uppercase", fontSize: 10 }}>Organs</div>
          <div style={{ padding: "8px 10px", fontWeight: 700, color: "var(--text-dim)", borderBottom: "1px solid rgba(255,255,255,0.1)", textTransform: "uppercase", fontSize: 10 }}>Health Effects</div>
          <div style={{ padding: "8px 10px", fontWeight: 700, color: "var(--text-dim)", borderBottom: "1px solid rgba(255,255,255,0.1)", textTransform: "uppercase", fontSize: 10 }}>Risk</div>
          {healthImpacts.map(h => (
            <React.Fragment key={h.pollutant}>
              <div style={{ padding: "10px", color: "var(--text-main)", fontWeight: 600, borderBottom: "1px solid var(--bg-card-faint)" }}>{h.pollutant}</div>
              <div style={{ padding: "10px", color: "rgba(255,255,255,0.65)", borderBottom: "1px solid var(--bg-card-faint)" }}>{h.organ}</div>
              <div style={{ padding: "10px", color: "var(--text-dim)", borderBottom: "1px solid var(--bg-card-faint)" }}>{h.effects}</div>
              <div style={{ padding: "10px", borderBottom: "1px solid var(--bg-card-faint)" }}><span style={{ fontWeight: 700, color: riskColor(h.risk), background: `${riskColor(h.risk)}18`, padding: "2px 8px", borderRadius: 6 }}>{h.risk}</span></div>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* ── ROW 5: Suggestions ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
        {[
          { emoji: "🌿", title: "Stay Indoors During Peak Hours", desc: "12PM – 4PM has the highest outdoor PM2.5 concentration. Close windows and use recirculated air." },
          { emoji: "🏠", title: "Use Air Purifier — HEPA Filter", desc: "HEPA filters capture 99.97% of particles down to 0.3µm. Recommended for bedrooms and living areas." },
          { emoji: "💊", title: "Consult Pulmonologist", desc: "If experiencing persistent cough, shortness of breath, or wheezing, seek immediate medical advice." },
          { emoji: "😷", title: "N95 Mask Outdoors", desc: "When AQI exceeds 100, wear an N95/FFP2 mask to filter out fine particles during any outdoor exposure." },
          { emoji: "💧", title: "Stay Hydrated", desc: "Drink warm water frequently to help your body flush out inhaled pollutants and soothe irritated airways." },
          { emoji: "🧘", title: "Practice Breathing Exercises", desc: "Pursed-lip and diaphragmatic breathing improve oxygen exchange and strengthen respiratory muscles." },
        ].map((s, i) => (
          <div key={i} className="widget-card" style={{ animation: `fadeInUp .5s ease ${0.5 + i * 0.08}s both` }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>{s.emoji}</div>
            <div style={{ fontFamily: "'Syne'", fontWeight: 600, fontSize: 15, color: "var(--text-main)", marginBottom: 6 }}>{s.title}</div>
            <p style={{ fontFamily: "'DM Sans'", fontWeight: 400, fontSize: 12, color: "rgba(255,255,255,0.65)", lineHeight: 1.5, margin: 0 }}>{s.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
});

/* ─── MAIN DASHBOARD ─── */
function PranvaayuDashboard() {
  const { user, logout } = useAuth();

  if (!user) return <Login />;
  const [city, setCity] = useState(() => localStorage.getItem("pranvaayu_city") || "");
  const [weatherData, setWeatherData] = useState(null);
  const [airData, setAirData] = useState(null);
  const [forecastData, setForecastData] = useState(null);
  const [airHistory, setAirHistory] = useState(null);
  const [weatherHistory, setWeatherHistory] = useState([]);
  const [prevPressure, setPrevPressure] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("personal");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [usingGeo, setUsingGeo] = useState(false);
  const [time, setTime] = useState(new Date());
  const [animKey, setAnimKey] = useState(0);
  const [apiError, setApiError] = useState(null);

  // Health profile state
  const [healthProfile, setHealthProfile] = useState(null);
  const [showHealthPopup, setShowHealthPopup] = useState(false);
  const [profileChecked, setProfileChecked] = useState(false);

  // Per-session flags
  const alertSentRef = useRef(false);
  const profileReadyRef = useRef(false); // true after popup is dismissed (save or skip)
  const healthProfileRef = useRef(null); // always-current health data for alert calls

  // Reset flags whenever user changes (new login)
  useEffect(() => {
    alertSentRef.current = false;
    profileReadyRef.current = false;
  }, [user]);

  // Load health profile from Firestore on login — always show popup on new session
  useEffect(() => {
    if (!user?.uid) return;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'users', user.uid, 'profile', 'health'));
        if (snap.exists()) {
          setHealthProfile(snap.data());
          healthProfileRef.current = snap.data();
        }
      } catch (e) {
        console.error('Error loading health profile:', e);
      }
      // Always show popup on login so user can update or skip
      setShowHealthPopup(true);
      setProfileChecked(true);
    })();
  }, [user]);

  // Handler for when health popup is completed (save) or skipped (null)
  const handleHealthComplete = async (data) => {
    if (data && user?.uid) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'profile', 'health'), {
          ...data,
          updatedAt: serverTimestamp(),
        });
        setHealthProfile(data);
        healthProfileRef.current = data; // update ref IMMEDIATELY
      } catch (e) { console.error('Error saving health profile:', e); }
    }
    setShowHealthPopup(false);
    profileReadyRef.current = true;

    // Re-fetch for their active city to trigger health alerts using the newly saved profile
    fetchData();
  };

  const fetchData = useCallback(async (targetCity) => {
    const c = targetCity || city;
    setLoading(true);
    setApiError(null);
    try {
      const [wRes, aRes, fRes] = await Promise.all([
        fetch(WEATHER_URL(c)), fetch(AIR_URL(c)), fetch(FORECAST_URL(c))
      ]);
      const w = await wRes.json(), a = await aRes.json(), f = await fRes.json();
      if (w.cod && w.cod !== 200 && w.cod !== "200") { alert(`City "${c}" not found. Please try another name.`); setLoading(false); return; }
      if (w.main) { setPrevPressure(p => weatherData?.main?.pressure || p); setWeatherData(w); }
      if (a.list?.[0]) setAirData(a.list[0].components);
      if (f.list) setForecastData(f.list);
      // Fetch air pollution history for analytics
      if (w.coord) {
        try {
          const hRes = await fetch(AIR_HISTORY_URL(w.coord.lat, w.coord.lon));
          const hData = await hRes.json();
          if (hData.list) setAirHistory(hData.list);
        } catch (e) { console.error('Air history fetch error:', e); }
      }
      // Fetch historical weather backups
      try {
        const hxRes = await fetch(HISTORY_URL(w.name || c));
        const hxData = await hxRes.json();
        if (hxData.records) setWeatherHistory(hxData.records);
      } catch (e) { console.error('Weather history error:', e); }
      // Save search history to Firestore
      try {
        const pm = a.list?.[0]?.components?.pm2_5 || 0;
        if (user?.uid) {
          addDoc(collection(db, 'users', user.uid, 'searchHistory'), {
            city: w.name || c, country: w.sys?.country || '',
            lat: w.coord?.lat, lon: w.coord?.lon,
            aqi: Math.round(calcAQIfromPM25(pm)), temp: w.main?.temp,
            searchedAt: serverTimestamp()
          });
        }
      } catch (firestoreErr) { console.error("Firestore write error:", firestoreErr); }
    } catch (e) {
      console.error("API fetch error:", e);
      setApiError("Unable to connect to Pranvaayu server. Please ensure the backend is running.");
    }
    setLoading(false);
    setAnimKey(k => k + 1);
  }, [city, user]);

  const handleSearch = (newCity) => {
    setUsingGeo(false);
    setCity(newCity);
    localStorage.setItem("pranvaayu_city", newCity);
    fetchData(newCity);
  };

  /* ── Fetch by coordinates (geolocation) ── */
  const fetchByCoords = useCallback(async (lat, lon) => {
    setLoading(true);
    setApiError(null);
    try {
      const [wRes, aRes, fRes] = await Promise.all([
        fetch(WEATHER_COORD_URL(lat, lon)),
        fetch(AIR_COORD_URL(lat, lon)),
        fetch(FORECAST_COORD_URL(lat, lon)),
      ]);
      const w = await wRes.json(), a = await aRes.json(), f = await fRes.json();
      if (w.main) { setPrevPressure(p => weatherData?.main?.pressure || p); setWeatherData(w); }
      if (a.list?.[0]) setAirData(a.list[0].components);
      if (f.list) setForecastData(f.list);
      // Fetch air pollution history for analytics
      try {
        const hRes = await fetch(AIR_HISTORY_URL(lat, lon));
        const hData = await hRes.json();
        if (hData.list) setAirHistory(hData.list);
      } catch (e) { console.error('Air history fetch error:', e); }
      // Fetch historical weather backups
      try {
        const hxRes = await fetch(HISTORY_URL(w.name));
        const hxData = await hxRes.json();
        if (hxData.records) setWeatherHistory(hxData.records);
      } catch (e) { console.error('Weather history error:', e); }
      if (w.name) {
        const newName = w.name + (w.sys?.country ? `, ${w.sys.country}` : "");
        setCity(newName);
        localStorage.setItem("pranvaayu_city", newName);
      }
      // Save search history to Firestore
      try {
        const pm = a.list?.[0]?.components?.pm2_5 || 0;
        if (user?.uid) {
          addDoc(collection(db, 'users', user.uid, 'searchHistory'), {
            city: w.name || 'My Location', country: w.sys?.country || '',
            lat, lon,
            aqi: Math.round(calcAQIfromPM25(pm)), temp: w.main?.temp,
            searchedAt: serverTimestamp()
          });
        }
      } catch (firestoreErr) { console.error("Firestore write error:", firestoreErr); }
      // AQI email alert — fires on every login (once per session)
      try {
        const computedAqi = Math.round(calcAQIfromPM25(a.list?.[0]?.components?.pm2_5 || 0));
        if (user?.uid && user?.email && computedAqi > 80 && !alertSentRef.current && profileReadyRef.current) {
          alertSentRef.current = true; // mark sent for this session
          const AQI_LABELS = [
            { min: 301, label: "Hazardous" },
            { min: 201, label: "Very Unhealthy" },
            { min: 151, label: "Unhealthy" },
            { min: 101, label: "Unhealthy for Sensitive Groups" },
            { min: 51, label: "Moderate" },
            { min: 0, label: "Good" },
          ];
          const aqiLabel = AQI_LABELS.find(s => computedAqi >= s.min)?.label || "Moderate";
          const alertRes = await fetch('/api/alert', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              toEmail: user.email,
              userName: user.displayName || '',
              city: `${w.name || 'Your Location'}, ${w.sys?.country || ''}`,
              aqi: computedAqi,
              aqiLabel,
              pm25: a.list?.[0]?.components?.pm2_5 ?? null,
              temp: w.main?.temp != null ? Math.round(w.main.temp) : null,
              humidity: w.main?.humidity ?? null,
              wind: w.wind?.speed ?? null,
              healthProfile: healthProfileRef.current || null,
            }),
          });
          if (alertRes.ok) console.log('✅ AQI alert email sent on login to', user.email);
        }
      } catch (alertErr) { console.error('AQI alert error:', alertErr); }
    } catch (e) {
      console.error("Coord fetch error:", e);
      setApiError("Location data fetch failed. Check your connection or API status.");
    }
    setLoading(false);
    setAnimKey(k => k + 1);
  }, [user, alertSentRef]);

  /* ── Request browser geolocation ── */
  const handleLocate = useCallback(() => {
    if (!navigator.geolocation) { alert("Geolocation is not supported by your browser."); return; }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUsingGeo(true);
        setIsLocating(false);
        fetchByCoords(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setIsLocating(false);
        console.warn("Geolocation error:", err.message);
        // Fallback to last search if GPS fails
        const saved = localStorage.getItem("pranvaayu_city");
        if (saved) fetchData(saved);
        else fetchData("Mumbai");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [fetchByCoords]);

  /* ── Always trigger real-time detection on refresh ── */
  useEffect(() => {
    handleLocate();
  }, [handleLocate]);
  useEffect(() => { const t = setInterval(() => setTime(new Date()), 1000); return () => clearInterval(t); }, []);

  const pm25 = airData?.pm2_5 || 0;
  const computedAQI = calcAQIfromPM25(pm25);
  const bgType = getBgType(computedAQI);
  const condInfo = getCondition(computedAQI);
  const aqiCol = aqiColor(computedAQI);
  const riskScore = Math.min(100, Math.round(computedAQI * 0.45));
  const cityName = weatherData?.name || city || "Detecting...";
  const country = weatherData?.sys?.country || "";

  // Build currentState for HeroSection compatibility
  const currentState = {
    condition: condInfo.condition, subtitle: condInfo.subtitle, description: condInfo.desc,
    aqi: computedAQI, pm25, bgType, aqiColor: aqiCol, riskScore,
    no2: airData?.no2 || 0, o3: airData?.o3 || 0,
  };

  // Build detailed daily forecast from API
  const dailyForecast = [];
  const calendarDays = [];
  if (forecastData) {
    const days = {};
    const dayOrder = [];
    forecastData.forEach(item => {
      const dateObj = new Date(item.dt * 1000);
      const dateKey = dateObj.toISOString().slice(0, 10); // YYYY-MM-DD
      if (!days[dateKey]) {
        days[dateKey] = { temps: [], humidities: [], pressures: [], winds: [], clouds: [], icons: [], descs: [], rain: 0, snow: 0, dateObj };
        dayOrder.push(dateKey);
      }
      const d = days[dateKey];
      d.temps.push(item.main.temp);
      d.humidities.push(item.main.humidity);
      d.pressures.push(item.main.pressure);
      d.winds.push(item.wind?.speed || 0);
      d.clouds.push(item.clouds?.all || 0);
      d.icons.push(item.weather[0]?.icon);
      d.descs.push(item.weather[0]?.description);
      if (item.rain?.["3h"]) d.rain += item.rain["3h"];
      if (item.snow?.["3h"]) d.snow += item.snow["3h"];
    });
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayWeekday = new Date().toLocaleDateString("en-US", { weekday: "short" });
    dayOrder.slice(0, 7).forEach(dateKey => {
      const d = days[dateKey];
      const avg = arr => Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      const avgTemp = avg(d.temps);
      const level = avgTemp <= 25 ? "good" : avgTemp <= 32 ? "moderate" : "unhealthy";
      const weekday = d.dateObj.toLocaleDateString("en-US", { weekday: "short" });
      const isToday = dateKey === todayStr;
      dailyForecast.push({ day: weekday, aqi: avgTemp, level, today: isToday });
      // Most frequent icon/desc
      const modeOf = arr => { const freq = {}; arr.forEach(v => freq[v] = (freq[v] || 0) + 1); return Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0]; };
      calendarDays.push({
        dayLabel: weekday,
        dateLabel: d.dateObj.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
        isToday,
        tempMin: Math.min(...d.temps),
        tempMax: Math.max(...d.temps),
        humidity: avg(d.humidities),
        pressure: avg(d.pressures),
        wind: d.winds.reduce((a, b) => a + b, 0) / d.winds.length,
        clouds: avg(d.clouds),
        rain: Math.round(d.rain * 10) / 10,
        icon: modeOf(d.icons),
        description: modeOf(d.descs) || "—",
      });
    });
  }
  const timelineForecast = dailyForecast.length > 0 ? dailyForecast : FORECAST;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: globalCSS }} />
      <div style={{ position: "fixed", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-main)", fontFamily: "'DM Sans',sans-serif" }}>
        <BackgroundScene bgType={bgType} />
        <div style={{ position: "relative", zIndex: 10, width: "100vw", height: "100vh", background: "var(--bg-overlay)", backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)", border: "none", borderRadius: 0, boxShadow: "none", display: "grid", gridTemplateRows: "auto 1fr", overflow: "hidden" }}>
          <Header time={time} view={view} setView={setView} alertsOpen={alertsOpen} setAlertsOpen={setAlertsOpen} city={`${cityName}, ${country}`} onSearch={handleSearch} user={user} onLogout={logout} onLocate={handleLocate} isLocating={isLocating} airData={airData} />
          <AlertsPanel open={alertsOpen} airData={airData} />

          {loading ? (
            <BreathingLoader />
          ) : view === "personal" ? (
            <div style={{ overflowY: "auto", overflowX: "hidden", scrollBehavior: "smooth" }}>
              {apiError && (
                <div style={{ margin: "16px 32px 0", background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 12, padding: "12px 20px", display: "flex", alignItems: "center", gap: 12, color: "#EF4444", fontFamily: "'DM Sans'", fontSize: 13, animation: "fadeInDown .4s ease" }}>
                  <span style={{ fontSize: 16 }}>⚠️</span> {apiError}
                </div>
              )}
              {/* HERO — compact */}
              <div style={{ position: "relative", padding: "48px 48px", overflow: "hidden", display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 420 }}>
                <HeroBgLayers bgType={bgType} key={`bg-${animKey}`} />
                <div style={{ position: "relative", zIndex: 10, flex: 1 }}>
                  <h1 style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 64, color: "var(--text-main)", lineHeight: 1.05, margin: 0, animation: "fadeInUp .6s ease" }} key={`c-${animKey}`}>{currentState.condition}</h1>
                  <p style={{ fontFamily: "'Syne'", fontWeight: 400, fontSize: 22, color: "var(--text-high)", marginTop: 6 }}>{currentState.subtitle}</p>
                  <p style={{ fontFamily: "'DM Sans'", fontWeight: 400, fontSize: 15, color: "var(--text-dim)", lineHeight: 1.7, maxWidth: 480, marginTop: 10 }}>{currentState.description}</p>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
                    <PinIcon /><span style={{ fontFamily: "'DM Sans'", fontWeight: 500, fontSize: 14, color: "var(--text-main)" }}>{cityName}, {country}</span>
                    <span style={{ fontFamily: "'DM Sans'", fontWeight: 600, fontSize: 12, color: aqiCol, background: `${aqiCol}20`, border: `1px solid ${aqiCol}80`, padding: "3px 10px", borderRadius: 20 }}>AQI: {computedAQI}</span>
                  </div>
                </div>
                <div style={{ position: "relative", zIndex: 10, textAlign: "right" }}>
                  <div key={`aq-${animKey}`} style={{ animation: "countUp 1s ease-out" }}>
                    <span style={{ fontFamily: "'Syne'", fontWeight: 800, fontSize: 96, color: aqiCol, lineHeight: 1 }}>{computedAQI}</span>
                  </div>
                  {weatherData?.main && <div style={{ fontFamily: "'Syne'", fontWeight: 700, fontSize: 40, color: "var(--text-main)", marginTop: 6 }}>{weatherData.main.temp.toFixed(1)}°C</div>}
                  <div style={{ fontFamily: "'DM Sans'", fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>{weatherData?.weather?.[0]?.description || ""}</div>
                </div>
              </div>

              {/* SECTION LABEL */}
              <div style={{ padding: "12px 36px 6px", fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 14, textTransform: "uppercase", letterSpacing: "0.12em", color: "rgba(255,255,255,0.95)" }}>Weather Parameters</div>

              {/* WEATHER GRID */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 16, padding: "12px 32px 20px" }}>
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
              <div style={{ padding: "4px 36px 6px", fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 14, textTransform: "uppercase", letterSpacing: "0.12em", color: "rgba(255,255,255,0.95)" }}>Air Quality</div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16, padding: "12px 32px 20px" }}>
                <AirDetailCard air={airData} />
                <LungRiskGauge riskScore={riskScore} animKey={animKey} />
                <AirwayImpactVisualizer airData={airData} riskScore={riskScore} animKey={animKey} />
              </div>

              {/* PM2.5 */}
              <div style={{ padding: "0 32px 16px" }}>
                <PM25Widget state={currentState} animKey={animKey} airData={airData} />
              </div>

              {/* DETAILED FORECAST CALENDAR */}
              <div style={{ padding: "0 32px 20px" }}>
                <ForecastCalendar forecastDays={calendarDays} weatherHistory={weatherHistory} />
              </div>

              {/* ENVIRONMENTAL INSIGHTS FOOTER */}
              <EnvironmentalInsights weatherData={weatherData} airData={airData} forecastData={forecastData} computedAQI={computedAQI} />

              {/* LIVE AQI HEATMAP */}
              <div style={{ marginTop: "24px" }}>
                <div style={{ padding: "4px 36px 6px", fontFamily: "'DM Sans'", fontWeight: 700, fontSize: 14, textTransform: "uppercase", letterSpacing: "0.12em", color: "rgba(255,255,255,0.95)" }}>Live Pollution Heatmap</div>
                <div style={{ padding: "12px 32px 40px" }}>
                  <AqiHeatmap
                    lat={weatherData?.coord?.lat}
                    lon={weatherData?.coord?.lon}
                    aqi={computedAQI}
                    apiKey="e2d83ee779414d42d35c4a5e21e266d6"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div style={{ gridRow: "2 / 4", overflow: "auto" }}><AnalyticsPanel airData={airData} weatherData={weatherData} city={`${cityName}, ${country}`} forecastData={forecastData} airHistory={airHistory} /></div>
          )}
        </div>
      </div>
      {showHealthPopup && <HealthProfile onComplete={handleHealthComplete} existingProfile={healthProfile} />}
      <Chatbot context={{
        city: `${cityName}, ${country}`,
        aqi: computedAQI,
        aqiLabel: condInfo?.condition || "",
        condition: condInfo?.subtitle || "",
        temp: weatherData?.main?.temp != null ? Math.round(weatherData.main.temp) : null,
        feelsLike: weatherData?.main?.feels_like != null ? Math.round(weatherData.main.feels_like) : null,
        humidity: weatherData?.main?.humidity ?? null,
        pressure: weatherData?.main?.pressure ?? null,
        wind: weatherData?.wind?.speed ?? null,
        visibility: weatherData?.visibility ?? null,
        weather: weatherData?.weather?.[0]?.description ?? null,
        pm25: airData?.pm2_5 ?? null,
        pm10: airData?.pm10 ?? null,
        no2: airData?.no2 ?? null,
        so2: airData?.so2 ?? null,
        co: airData?.co ?? null,
        o3: airData?.o3 ?? null,
        nh3: airData?.nh3 ?? null,
        dewPoint: weatherData ? calcDewPoint(weatherData.main?.temp, weatherData.main?.humidity) : null,
        healthProfile: healthProfile || null,
      }} />
      <AiPredictor context={{
        city: `${cityName}, ${country}`,
        aqi: computedAQI,
        airData: airData || null,
        temp: weatherData?.main?.temp != null ? Math.round(weatherData.main.temp) : null,
        humidity: weatherData?.main?.humidity ?? null,
        wind: weatherData?.wind?.speed ?? null,
      }} />
    </>
  );
}

export default PranvaayuDashboard;
