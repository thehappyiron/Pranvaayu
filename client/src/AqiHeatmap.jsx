import React, { useEffect } from 'react';
import { MapContainer, TileLayer, useMap, Marker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css'; // Required Leaflet styles

// Helper component to smoothly pan the map when the user searches a new city
function ChangeView({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && center.lat && center.lon) {
      map.setView([center.lat, center.lon], 10); // 10 is the zoom level
    }
  }, [center, map]);
  return null;
}

// Function to get color from AQI
const getAqiColor = (aqi) => {
  if (aqi <= 50) return '#00e400';
  if (aqi <= 100) return '#ffff00';
  if (aqi <= 150) return '#ff7e00';
  if (aqi <= 200) return '#ff0000';
  if (aqi <= 300) return '#8f3f97';
  return '#7e0023';
};

export default React.memo(function AqiHeatmap({ lat, lon, aqi, apiKey }) {
  // Default to Mumbai if no coordinates are provided
  const center = { lat: lat || 19.0760, lon: lon || 72.8777 };

  return (
    <div className="widget-card" style={{ height: "400px", width: "100%", overflow: "hidden", position: "relative" }}>
      <MapContainer 
        center={[center.lat, center.lon]} 
        zoom={10} 
        style={{ height: "100%", width: "100%", borderRadius: "16px", zIndex: 1 }}
        zoomControl={false} // Hide default zoom buttons for a cleaner look
      >
        <ChangeView center={center} />

        {/* 1. Base Map (Dark Mode Theme) */}
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://carto.com/">CartoDB</a>'
          zIndex={1}
        />

        {/* 2. Real-Time Full-Color AQI Heatmap Overlay (OpenWeatherMap) */}
        {apiKey && (
          <TileLayer
            // Using OWM Air Pollution tiles (PM2.5) for a continuous, color-filled heatmap
            url={`https://tile.openweathermap.org/map/pm25/{z}/{x}/{y}.png?appid=${apiKey}`}
            attribution='&copy; <a href="https://openweathermap.org/">OpenWeatherMap</a>'
            opacity={0.65} // Slightly transparent so city names are visible
            zIndex={10} 
          />
        )}

        {/* 3. Center Marker showing current AQI */}
        {aqi !== undefined && (
          <Marker 
            position={[center.lat, center.lon]}
            icon={L.divIcon({
              className: 'custom-aqi-marker',
              iconSize: [60, 36], // Explicit width and height so Leaflet doesn't clip it to 12x12
              iconAnchor: [30, 18], // Center the anchor point
              html: `<div style="
                background-color: ${getAqiColor(aqi)};
                color: ${aqi > 100 && aqi < 200 ? 'white' : 'black'};
                font-family: 'Syne', sans-serif;
                font-weight: 800;
                font-size: 16px;
                padding: 4px 8px;
                border-radius: 20px;
                border: 2px solid white;
                box-shadow: 0 4px 12px rgba(0,0,0,0.5);
                display: flex;
                align-items: center;
                justify-content: center;
                width: 100%;
                height: 100%;
                box-sizing: border-box;
              ">${aqi}</div>`
            })}
          />
        )}
      </MapContainer>
    </div>
  );
});
