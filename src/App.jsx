import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  Camera,
  CloudRain,
  CloudSun,
  CircleDot,
  Clock3,
  DatabaseZap,
  Droplets,
  ExternalLink,
  Eye,
  Flame,
  Gauge,
  Globe2,
  Layers3,
  Lock,
  Map,
  Radar,
  RadioTower,
  Satellite,
  Search,
  ShieldCheck,
  Thermometer,
  Umbrella,
  Wind,
  Zap,
} from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import {
  demandHotspots,
  impactZones,
  layerOptions,
  publicCameraFeeds,
  regionalTelemetry,
  satelliteFeeds,
  satelliteRelays,
  sourceRows,
} from "./data.js";

const earthTextureUrl = "/assets/earth-blue-marble.jpg";
const lightsTextureUrl = "/assets/earth-night.jpg";
const gibsEndpoint = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi";
const openMeteoEndpoint = "https://api.open-meteo.com/v1/forecast";

const navItems = [
  { id: "globe", label: "Globe", icon: Globe2 },
  { id: "electricity", label: "Electricity", icon: Zap },
  { id: "satellite", label: "Satellite", icon: Satellite },
  { id: "weather", label: "Weather", icon: CloudSun },
  { id: "cameras", label: "Public cameras", icon: Camera },
  { id: "layers", label: "Layers", icon: Layers3 },
  { id: "legal", label: "Legal sources", icon: ShieldCheck },
];

const navLayerMap = {
  cameras: "cameras",
  electricity: "demand",
  globe: "grid",
  layers: "cities",
  legal: "impact",
  satellite: "satellite",
  weather: "weather",
};

const globeRadius = 2.24;
const yAxis = new THREE.Vector3(0, 1, 0);
const zAxis = new THREE.Vector3(0, 0, 1);

const calloutHotspots = [
  { id: "north-america", label: "North America", value: "482 GW", className: "north-america" },
  { id: "europe", label: "Europe", value: "612 GW", className: "europe" },
  { id: "gulf", label: "Gulf region", value: "337 GW", className: "gulf-region" },
  { id: "india", label: "India", value: "402 GW", className: "india" },
  { id: "east-asia", label: "East Asia", value: "768 GW", className: "east-asia" },
];

function getObservationDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function buildGibsPreviewUrl(layer, time, width = 640, height = 320) {
  const params = new URLSearchParams({
    SERVICE: "WMS",
    VERSION: "1.1.1",
    REQUEST: "GetMap",
    LAYERS: layer,
    STYLES: "",
    SRS: "EPSG:4326",
    BBOX: "-180,-90,180,90",
    WIDTH: String(width),
    HEIGHT: String(height),
    FORMAT: "image/jpeg",
    TIME: time,
  });
  return `${gibsEndpoint}?${params.toString()}`;
}

const weatherCodeLabels = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Dense drizzle",
  56: "Freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Rain showers",
  81: "Heavy showers",
  82: "Violent showers",
  85: "Snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm hail",
  99: "Severe thunderstorm hail",
};

function getWeatherLabel(code) {
  return weatherCodeLabels[code] || "Forecast";
}

function buildWeatherUrl(spot) {
  const params = new URLSearchParams({
    latitude: String(spot.lat),
    longitude: String(spot.lon),
    current: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "precipitation",
      "weather_code",
      "wind_speed_10m",
      "wind_gusts_10m",
    ].join(","),
    hourly: [
      "temperature_2m",
      "precipitation_probability",
      "precipitation",
      "weather_code",
      "wind_speed_10m",
    ].join(","),
    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_probability_max",
      "precipitation_sum",
      "wind_speed_10m_max",
    ].join(","),
    timezone: "auto",
    forecast_days: "7",
  });
  return `${openMeteoEndpoint}?${params.toString()}`;
}

function formatDay(value) {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(
    new Date(`${value}T12:00:00`),
  );
}

function formatHour(value) {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function parseWeatherForecast(payload) {
  const current = payload.current || {};
  const hourly = payload.hourly || {};
  const daily = payload.daily || {};
  const currentTime = new Date(current.time || Date.now()).getTime();
  const hourlyRows = (hourly.time || [])
    .map((time, index) => ({
      time,
      temp: hourly.temperature_2m?.[index],
      rainChance: hourly.precipitation_probability?.[index],
      precipitation: hourly.precipitation?.[index],
      code: hourly.weather_code?.[index],
      wind: hourly.wind_speed_10m?.[index],
    }))
    .filter((row) => new Date(row.time).getTime() >= currentTime)
    .slice(0, 6);

  const dailyRows = (daily.time || []).slice(0, 7).map((time, index) => ({
    time,
    code: daily.weather_code?.[index],
    max: daily.temperature_2m_max?.[index],
    min: daily.temperature_2m_min?.[index],
    rainChance: daily.precipitation_probability_max?.[index],
    rainTotal: daily.precipitation_sum?.[index],
    windMax: daily.wind_speed_10m_max?.[index],
  }));

  return {
    current: {
      time: current.time,
      temp: current.temperature_2m,
      feels: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      precipitation: current.precipitation,
      code: current.weather_code,
      wind: current.wind_speed_10m,
      gust: current.wind_gusts_10m,
      label: getWeatherLabel(current.weather_code),
    },
    hourly: hourlyRows,
    daily: dailyRows,
    units: {
      temp: payload.current_units?.temperature_2m || "C",
      wind: payload.current_units?.wind_speed_10m || "km/h",
      precipitation: payload.current_units?.precipitation || "mm",
      probability: payload.hourly_units?.precipitation_probability || "%",
    },
    timezone: payload.timezone,
    updatedAt: new Date().toISOString(),
  };
}

function latLonToVector3(lat, lon, radius = globeRadius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function getSurfaceNormal(lat, lon) {
  return latLonToVector3(lat, lon, 1).normalize();
}

function orientAxisToNormal(object, normal, axis = yAxis) {
  object.quaternion.setFromUnitVectors(axis, normal);
}

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function estimateBuildingCount(spot) {
  const stress = regionalTelemetry[spot.id]?.stress || Math.min(96, 42 + spot.loadGw);
  return Math.round(74 + stress * 0.92 + spot.loadGw * 0.28);
}

function createLabelSprite(title, detail, accent = "#45D7FF") {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 176;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = "rgba(5, 9, 13, 0.82)";
  context.strokeStyle = "rgba(237, 246, 248, 0.18)";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(8, 8, 624, 160, 18);
  context.fill();
  context.stroke();

  context.fillStyle = accent;
  context.fillRect(28, 30, 8, 116);
  context.fillStyle = "rgba(237, 246, 248, 0.96)";
  context.font = "700 34px Inter, system-ui, sans-serif";
  context.fillText(title.slice(0, 28), 54, 78);
  context.fillStyle = "rgba(157, 178, 186, 0.95)";
  context.font = "700 22px JetBrains Mono, ui-monospace, monospace";
  context.fillText(detail.slice(0, 38), 54, 122);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    }),
  );
  sprite.scale.set(0.92, 0.25, 1);
  sprite.renderOrder = 6;
  return sprite;
}

function createImpactPatch(zone) {
  const group = new THREE.Group();
  group.userData = { type: "impact", zone };
  const normal = getSurfaceNormal(zone.lat, zone.lon);
  const patchRadius = 0.105 + zone.severity * 0.00115;
  const color = zone.severity > 84 ? 0xff4f3a : zone.category.includes("drought") ? 0xffd166 : 0xff8a3d;

  const scar = new THREE.Mesh(
    new THREE.CircleGeometry(patchRadius, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scar.position.copy(normal.clone().multiplyScalar(globeRadius + 0.079));
  scar.quaternion.setFromUnitVectors(zAxis, normal);
  group.add(scar);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(patchRadius * 0.86, patchRadius * 1.16, 72),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  ring.position.copy(normal.clone().multiplyScalar(globeRadius + 0.087));
  ring.quaternion.setFromUnitVectors(zAxis, normal);
  group.add(ring);

  const plumeHeight = 0.32 + zone.severity * 0.0022;
  const plume = new THREE.Mesh(
    new THREE.ConeGeometry(patchRadius * 0.52, plumeHeight, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: zone.category.includes("marine") ? 0x45d7ff : 0xffb94a,
      transparent: true,
      opacity: 0.21,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  plume.position.copy(normal.clone().multiplyScalar(globeRadius + 0.095 + plumeHeight / 2));
  orientAxisToNormal(plume, normal);
  group.add(plume);

  const label = createLabelSprite(zone.name, `${zone.severity}% ${zone.category}`, "#FF6B6B");
  label.position.copy(normal.clone().multiplyScalar(globeRadius + 0.58 + zone.severity * 0.001));
  group.add(label);

  return group;
}

function createBuildingCluster(spot, index) {
  const group = new THREE.Group();
  const profile = regionalTelemetry[spot.id] || {};
  const stress = profile.stress || Math.min(96, 42 + spot.loadGw);
  const color = stress > 84 ? 0xffb94a : stress > 70 ? 0x45d7ff : 0x5af29d;
  const random = createSeededRandom(hashString(spot.id));
  const baseNormal = getSurfaceNormal(spot.lat, spot.lon);
  const blockCount = estimateBuildingCount(spot);
  const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
  const towerMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x23313a),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.1,
    roughness: 0.36,
    metalness: 0.26,
  });
  const highLoadMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0x1b252c), 0.42),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.34,
    roughness: 0.32,
    metalness: 0.34,
  });

  const pad = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.18, 64),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  pad.position.copy(baseNormal.clone().multiplyScalar(globeRadius + 0.094));
  pad.quaternion.setFromUnitVectors(zAxis, baseNormal);
  group.add(pad);

  const windowPositions = [];
  const roadPoints = [];
  for (let road = 0; road < 7; road += 1) {
    const roadAngle = (road / 7) * Math.PI * 2 + random() * 0.18;
    const roadDistance = 0.12 + random() * 0.34;
    const latA = spot.lat + Math.cos(roadAngle) * roadDistance;
    const lonA = spot.lon + Math.sin(roadAngle) * roadDistance;
    const latB = spot.lat - Math.cos(roadAngle) * roadDistance;
    const lonB = spot.lon - Math.sin(roadAngle) * roadDistance;
    roadPoints.push(latLonToVector3(latA, lonA, globeRadius + 0.119));
    roadPoints.push(latLonToVector3(latB, lonB, globeRadius + 0.119));
  }

  const roads = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(roadPoints),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(roads);

  for (let buildingIndex = 0; buildingIndex < blockCount; buildingIndex += 1) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * (0.28 + stress * 0.0048);
    const avenueSnap = Math.round((angle / (Math.PI * 2)) * 18) / 18;
    const snappedAngle = buildingIndex % 4 === 0 ? avenueSnap * Math.PI * 2 : angle;
    const lat = spot.lat + Math.cos(snappedAngle) * distance * (0.54 + random() * 0.34);
    const lon = spot.lon + Math.sin(snappedAngle) * distance * (0.78 + random() * 0.48);
    const normal = getSurfaceNormal(lat, lon);
    const coreBoost = Math.max(0, 1 - distance / 0.62);
    const height =
      0.026 +
      random() * 0.05 +
      coreBoost * (0.13 + stress * 0.0012) +
      (buildingIndex % 17 === 0 ? 0.18 + random() * 0.09 : 0) +
      index * 0.001;
    const width = 0.01 + random() * 0.025 + coreBoost * 0.008;
    const depth = 0.011 + random() * 0.021;
    const building = new THREE.Mesh(blockGeometry, buildingIndex % 7 === 0 ? highLoadMaterial : towerMaterial);
    building.scale.set(width, height, depth);
    building.position.copy(normal.clone().multiplyScalar(globeRadius + 0.102 + height / 2));
    orientAxisToNormal(building, normal);
    building.rotateY((random() - 0.5) * 0.9);
    group.add(building);

    if (buildingIndex % 2 === 0) {
      const windowVec = normal.clone().multiplyScalar(globeRadius + 0.116 + height);
      windowPositions.push(windowVec.x, windowVec.y, windowVec.z);
    }
  }

  const windowGeometry = new THREE.BufferGeometry();
  windowGeometry.setAttribute("position", new THREE.Float32BufferAttribute(windowPositions, 3));
  const windows = new THREE.Points(
    windowGeometry,
    new THREE.PointsMaterial({
      color,
      size: 0.012,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(windows);

  const label = createLabelSprite(
    spot.city,
    `${blockCount} 3D blocks · stress ${stress}`,
    stress > 84 ? "#FFB94A" : "#45D7FF",
  );
  label.position.copy(baseNormal.clone().multiplyScalar(globeRadius + 0.58));
  group.add(label);

  return group;
}

function createWeatherVortex(lat, lon, radius, color = 0x45d7ff) {
  const group = new THREE.Group();
  const normal = getSurfaceNormal(lat, lon);
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius + i * 0.035, radius + i * 0.035 + 0.009, 72),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.25 - i * 0.045,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.position.copy(normal.clone().multiplyScalar(globeRadius + 0.13 + i * 0.01));
    ring.quaternion.setFromUnitVectors(zAxis, normal);
    group.add(ring);
  }
  return group;
}

function createStarField() {
  const positions = [];
  for (let i = 0; i < 900; i += 1) {
    const radius = 14 + Math.random() * 14;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions.push(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi),
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: 0xbfefff,
      size: 0.026,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
}

function createCloudTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 150; i += 1) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const radiusX = 24 + Math.random() * 90;
    const radiusY = 8 + Math.random() * 28;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radiusX);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.18 + Math.random() * 0.2})`);
    gradient.addColorStop(0.58, "rgba(255, 255, 255, 0.08)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = gradient;
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, Math.random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

function createArc(start, end) {
  const startVec = latLonToVector3(start.lat, start.lon, globeRadius + 0.04);
  const endVec = latLonToVector3(end.lat, end.lon, globeRadius + 0.04);
  const mid = startVec.clone().add(endVec).multiplyScalar(0.5).normalize().multiplyScalar(globeRadius + 0.78);
  const curve = new THREE.QuadraticBezierCurve3(startVec, mid, endVec);
  const points = curve.getPoints(64);
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  return new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0x45d7ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
    }),
  );
}

function getOrbitPosition(radius, inclination, angle) {
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius * Math.sin(inclination);
  const z = Math.sin(angle) * radius * Math.cos(inclination);
  return new THREE.Vector3(x, y, z);
}

function createOrbitLine(radius, inclination, color) {
  const points = [];
  for (let i = 0; i <= 192; i += 1) {
    points.push(getOrbitPosition(radius, inclination, (i / 192) * Math.PI * 2));
  }
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
    }),
  );
}

function createSatelliteGlyph(color) {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.9,
    metalness: 0.58,
    roughness: 0.18,
  });
  const panelMaterial = new THREE.MeshStandardMaterial({
    color: 0x0b2530,
    emissive: color,
    emissiveIntensity: 0.5,
    metalness: 0.28,
    roughness: 0.32,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.075), bodyMaterial);
  const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.06), panelMaterial);
  const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.06), panelMaterial);
  leftPanel.position.x = -0.145;
  rightPanel.position.x = 0.145;

  group.add(body, leftPanel, rightPanel);
  return group;
}

function createCameraMarker(feed) {
  const group = new THREE.Group();
  const normal = getSurfaceNormal(feed.lat, feed.lon);
  const disk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.012, 32),
    new THREE.MeshBasicMaterial({
      color: 0x45d7ff,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
    }),
  );
  disk.position.copy(normal.clone().multiplyScalar(globeRadius + 0.11));
  orientAxisToNormal(disk, normal);
  group.add(disk);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.018, 0.22, 12),
    new THREE.MeshStandardMaterial({
      color: 0x45d7ff,
      emissive: 0x45d7ff,
      emissiveIntensity: 0.72,
      roughness: 0.34,
      metalness: 0.22,
    }),
  );
  mast.position.copy(normal.clone().multiplyScalar(globeRadius + 0.22));
  orientAxisToNormal(mast, normal);
  group.add(mast);

  const label = createLabelSprite(feed.name, `${feed.region} · public registry`, "#45D7FF");
  label.position.copy(normal.clone().multiplyScalar(globeRadius + 0.46));
  label.scale.set(0.72, 0.2, 1);
  group.add(label);
  return group;
}

function GlobeCanvas({ detailMode, selectedLayer, timelineHour, viewCommand, onSelectHotspot }) {
  const mountRef = useRef(null);
  const cameraApiRef = useRef(null);
  const detailModeRef = useRef(detailMode);
  const onSelectHotspotRef = useRef(onSelectHotspot);
  const selectedLayerRef = useRef(selectedLayer);
  const timelineHourRef = useRef(timelineHour);

  useEffect(() => {
    onSelectHotspotRef.current = onSelectHotspot;
  }, [onSelectHotspot]);

  useEffect(() => {
    selectedLayerRef.current = selectedLayer;
  }, [selectedLayer]);

  useEffect(() => {
    detailModeRef.current = detailMode;
  }, [detailMode]);

  useEffect(() => {
    timelineHourRef.current = timelineHour;
  }, [timelineHour]);

  useEffect(() => {
    const api = cameraApiRef.current;
    if (!api || !viewCommand) return;
    const { camera, controls } = api;
    const currentDistance = camera.position.length();
    if (viewCommand.type === "zoom-in" || viewCommand.type === "zoom-out") {
      const factor = viewCommand.type === "zoom-in" ? 0.78 : 1.22;
      const nextDistance = THREE.MathUtils.clamp(
        currentDistance * factor,
        controls.minDistance,
        controls.maxDistance,
      );
      camera.position.setLength(nextDistance);
    }
    if (viewCommand.type === "reset") {
      camera.position.set(0.16, 0.95, detailModeRef.current === "ultra" ? 5.85 : 7.35);
      controls.target.set(0, 0, 0);
    }
    if (viewCommand.type === "focus" && viewCommand.target) {
      const normal = getSurfaceNormal(viewCommand.target.lat, viewCommand.target.lon);
      const distance = detailModeRef.current === "ultra" ? 5.25 : 6.4;
      camera.position.copy(normal.clone().multiplyScalar(distance));
      camera.position.y += 0.42;
      controls.target.set(0, 0, 0);
    }
    camera.lookAt(controls.target);
    controls.update();
  }, [viewCommand]);

  useEffect(() => {
    const mount = mountRef.current;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05090d, 0.018);
    const camera = new THREE.PerspectiveCamera(46, mount.clientWidth / mount.clientHeight, 0.1, 100);
    camera.position.set(0.16, 0.95, 7.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    mount.appendChild(renderer.domElement);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(mount.clientWidth, mount.clientHeight),
      0.42,
      0.48,
      0.12,
    );
    composer.addPass(bloomPass);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enablePan = false;
    controls.minDistance = 4.25;
    controls.maxDistance = 9.8;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.35;

    const stars = createStarField();
    scene.add(stars);

    scene.add(new THREE.AmbientLight(0xffffff, 0.42));
    const sun = new THREE.DirectionalLight(0xffffff, 2.65);
    sun.position.set(4.8, 2.3, 5.4);
    scene.add(sun);
    const amberFill = new THREE.PointLight(0xffb94a, 1.4, 7);
    amberFill.position.set(2.8, -1.6, 3.4);
    scene.add(amberFill);
    const blueRim = new THREE.PointLight(0x45d7ff, 4.2, 10);
    blueRim.position.set(-3.8, 1.5, -3.2);
    scene.add(blueRim);
    cameraApiRef.current = { camera, controls, sun };

    const textureLoader = new THREE.TextureLoader();
    const earthMap = textureLoader.load(earthTextureUrl);
    const lightsMap = textureLoader.load(lightsTextureUrl);
    const cloudsMap = createCloudTexture();
    const upperCloudsMap = createCloudTexture();
    const anisotropy = renderer.capabilities.getMaxAnisotropy();
    earthMap.anisotropy = anisotropy;
    lightsMap.anisotropy = anisotropy;
    earthMap.colorSpace = THREE.SRGBColorSpace;
    lightsMap.colorSpace = THREE.SRGBColorSpace;

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius, 160, 160),
      new THREE.MeshPhongMaterial({
        map: earthMap,
        bumpMap: earthMap,
        bumpScale: 0.05,
        displacementMap: earthMap,
        displacementScale: 0.009,
        specular: new THREE.Color(0x173f56),
        shininess: 28,
      }),
    );
    scene.add(earth);

    const night = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius + 0.014, 160, 160),
      new THREE.MeshBasicMaterial({
        map: lightsMap,
        transparent: true,
        opacity: selectedLayer === "night" ? 0.9 : 0.36,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(night);

    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius + 0.034, 128, 128),
      new THREE.MeshBasicMaterial({
        map: cloudsMap,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
    );
    scene.add(clouds);

    const upperClouds = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius + 0.052, 128, 128),
      new THREE.MeshBasicMaterial({
        map: upperCloudsMap,
        transparent: true,
        opacity: 0.12,
        color: 0xdff8ff,
        depthWrite: false,
      }),
    );
    scene.add(upperClouds);

    const grid = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius + 0.026, 72, 72),
      new THREE.MeshBasicMaterial({
        color: 0x45d7ff,
        wireframe: true,
        transparent: true,
        opacity: 0.13,
      }),
    );
    scene.add(grid);

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(globeRadius + 0.105, 128, 128),
      new THREE.MeshBasicMaterial({
        color: 0x45d7ff,
        transparent: true,
        opacity: 0.11,
        side: THREE.BackSide,
      }),
    );
    scene.add(atmosphere);

    const markerGroup = new THREE.Group();
    demandHotspots.forEach((spot) => {
      const size = 0.044 + spot.loadGw / 1850;
      const profile = regionalTelemetry[spot.id] || {};
      const markerColor = (profile.stress || spot.loadGw) > 84 ? 0xffb94a : 0x5af29d;
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(size, 24, 24),
        new THREE.MeshStandardMaterial({
          color: markerColor,
          emissive: markerColor,
          emissiveIntensity: 0.8,
          roughness: 0.22,
          metalness: 0.32,
          transparent: true,
          opacity: 0.96,
        }),
      );
      marker.position.copy(latLonToVector3(spot.lat, spot.lon, globeRadius + 0.08));
      marker.userData = spot;
      markerGroup.add(marker);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(size * 2.8, 24, 24),
        new THREE.MeshBasicMaterial({
          color: markerColor,
          transparent: true,
          opacity: Math.min(0.38, spot.loadGw / 235),
          blending: THREE.AdditiveBlending,
        }),
      );
      halo.position.copy(marker.position);
      markerGroup.add(halo);
    });
    scene.add(markerGroup);

    const buildingGroup = new THREE.Group();
    demandHotspots.forEach((spot, index) => {
      buildingGroup.add(createBuildingCluster(spot, index));
    });
    scene.add(buildingGroup);

    const impactGroup = new THREE.Group();
    impactZones.forEach((zone) => {
      impactGroup.add(createImpactPatch(zone));
    });
    scene.add(impactGroup);

    const weatherGroup = new THREE.Group();
    weatherGroup.add(createWeatherVortex(28.6, 77.2, 0.12, 0x45d7ff));
    weatherGroup.add(createWeatherVortex(25.2, 55.3, 0.105, 0xffb94a));
    weatherGroup.add(createWeatherVortex(-18.3, 147.7, 0.14, 0x9a7bff));
    weatherGroup.add(createWeatherVortex(32.76, 22.64, 0.11, 0x45d7ff));
    scene.add(weatherGroup);

    const cameraGroup = new THREE.Group();
    publicCameraFeeds.forEach((feed) => {
      cameraGroup.add(createCameraMarker(feed));
    });
    scene.add(cameraGroup);

    const arcs = new THREE.Group();
    const arcPairs = [
      [demandHotspots[1], demandHotspots[2]],
      [demandHotspots[2], demandHotspots[3]],
      [demandHotspots[3], demandHotspots[5]],
      [demandHotspots[4], demandHotspots[6]],
      [demandHotspots[8], demandHotspots[1]],
      [demandHotspots[7], demandHotspots[4]],
    ];
    arcPairs.forEach(([start, end]) => arcs.add(createArc(start, end)));
    scene.add(arcs);

    const satelliteSystem = new THREE.Group();
    const satellites = satelliteRelays.map((relay, index) => {
      const radius = 3.22 + index * 0.16;
      const inclination = THREE.MathUtils.degToRad(relay.inclination);
      const color = new THREE.Color(relay.color);
      const orbit = createOrbitLine(radius, inclination, color);
      satelliteSystem.add(orbit);

      const marker = createSatelliteGlyph(color);
      satelliteSystem.add(marker);

      const target = impactZones.find((zone) => zone.id === relay.targetId) || impactZones[index % impactZones.length];
      const targetVec = latLonToVector3(target.lat, target.lon, globeRadius + 0.15);
      const beam = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), targetVec]),
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.46,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      satelliteSystem.add(beam);

      const relayLabel = createLabelSprite(relay.name, `${relay.provider} · ${relay.cadence}`, relay.color);
      relayLabel.scale.set(0.78, 0.21, 1);
      satelliteSystem.add(relayLabel);

      return {
        beam,
        inclination,
        marker,
        radius,
        relay,
        relayLabel,
        speed: 0.0044 + index * 0.0007,
        targetVec,
      };
    });
    scene.add(satelliteSystem);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    function handlePointerDown(event) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(markerGroup.children, false);
      const hit = hits.find((item) => item.object.userData?.city);
      if (hit) onSelectHotspotRef.current(hit.object.userData);
    }

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);

    function handleResize() {
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      composer.setSize(mount.clientWidth, mount.clientHeight);
      bloomPass.setSize(mount.clientWidth, mount.clientHeight);
    }
    window.addEventListener("resize", handleResize);

    let frame = 0;
    let animationId = 0;
    function animate() {
      frame += 1;
      const layer = selectedLayerRef.current;
      const detail = detailModeRef.current;
      const timeline = timelineHourRef.current;
      const sunAngle = ((timeline - 6) / 24) * Math.PI * 2;
      sun.position.set(Math.cos(sunAngle) * 5.8, 1.8 + Math.sin(sunAngle * 0.5) * 1.2, Math.sin(sunAngle) * 5.8);
      sun.intensity = 1.9 + Math.max(0, Math.sin((timeline / 24) * Math.PI)) * 1.4;
      const pulse = 1 + Math.sin(frame * 0.035) * 0.08;
      markerGroup.children.forEach((child, index) => {
        if (index % 2 === 1) child.scale.setScalar(pulse);
      });

      const showScene = layer !== "cameras";
      grid.visible = showScene && layer !== "impact";
      markerGroup.visible = showScene && layer !== "impact";
      buildingGroup.visible = showScene && ["grid", "cities", "demand", "night"].includes(layer);
      buildingGroup.scale.setScalar(detail === "ultra" ? 1.12 : 0.82);
      impactGroup.visible = showScene && ["impact", "satellite", "orbits", "weather"].includes(layer);
      weatherGroup.visible = showScene && ["weather", "satellite", "impact"].includes(layer);
      satelliteSystem.visible = showScene && ["orbits", "satellite", "impact"].includes(layer);
      cameraGroup.visible = layer === "cameras";
      arcs.visible = showScene && layer !== "impact";

      night.material.opacity =
        layer === "night" ? 0.92 : layer === "cities" ? 0.52 : timeline < 6 || timeline > 18 ? 0.42 : 0.24;
      clouds.material.opacity = layer === "weather" ? 0.38 : layer === "satellite" ? 0.28 : 0.16;
      upperClouds.material.opacity = layer === "weather" ? 0.24 : layer === "satellite" ? 0.2 : 0.1;
      night.rotation.y += 0.00028;
      clouds.rotation.y += 0.0005;
      upperClouds.rotation.y -= 0.00034;
      impactGroup.children.forEach((child, index) => {
        const localPulse = 1 + Math.sin(frame * 0.026 + index) * 0.03;
        child.scale.setScalar(localPulse);
      });
      satellites.forEach((satellite, index) => {
        const angle = frame * satellite.speed + satellite.relay.phase * Math.PI * 2;
        const position = getOrbitPosition(satellite.radius, satellite.inclination, angle);
        satellite.marker.position.copy(position);
        satellite.marker.rotation.y += 0.035;
        satellite.relayLabel.position.copy(position.clone().multiplyScalar(1.03));
        satellite.beam.geometry.setFromPoints([position, satellite.targetVec]);
        satellite.beam.material.opacity = 0.32 + Math.sin(frame * 0.032 + index) * 0.14;
      });
      cameraGroup.children.forEach((child, index) => {
        child.scale.setScalar(1 + Math.sin(frame * 0.03 + index) * 0.05);
      });
      stars.rotation.y += 0.00005;
      controls.update();
      composer.render();
      animationId = requestAnimationFrame(animate);
    }
    animate();

    return () => {
      cancelAnimationFrame(animationId);
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      cameraApiRef.current = null;
      earthMap.dispose();
      lightsMap.dispose();
      cloudsMap.dispose();
      upperCloudsMap.dispose();
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => {
            Object.values(material).forEach((value) => {
              if (value?.isTexture) value.dispose();
            });
            material.dispose();
          });
        }
      });
      bloomPass.dispose?.();
      composer.dispose?.();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="globe-canvas" aria-label="Interactive 3D world electricity globe" />;
}

function StatusDot({ status }) {
  return <span className={`status-dot status-${status}`} aria-hidden="true" />;
}

function App() {
  const [activeNav, setActiveNav] = useState("globe");
  const [detailMode, setDetailMode] = useState("ultra");
  const [selectedLayer, setSelectedLayer] = useState("grid");
  const [selectedHotspot, setSelectedHotspot] = useState(demandHotspots[2]);
  const [selectedFeed, setSelectedFeed] = useState(satelliteFeeds[0]);
  const [sources, setSources] = useState(sourceRows);
  const [feedChecks, setFeedChecks] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [timelineHour, setTimelineHour] = useState(20);
  const [viewCommand, setViewCommand] = useState(null);
  const [weatherForecast, setWeatherForecast] = useState(null);
  const [weatherState, setWeatherState] = useState("loading");
  const observationDate = useMemo(getObservationDate, []);
  const currentUtc = useMemo(() => `${new Date().toISOString().slice(11, 16)} UTC`, []);
  const selectedFeedPreview =
    selectedFeed.provider === "NASA GIBS"
      ? buildGibsPreviewUrl(selectedFeed.layer, observationDate)
      : "";
  const sortedDemand = useMemo(
    () => [...demandHotspots].sort((a, b) => b.loadGw - a.loadGw).slice(0, 6),
    [],
  );
  const selectedTelemetry = regionalTelemetry[selectedHotspot.id] || {};
  const sortedImpactZones = useMemo(() => [...impactZones].sort((a, b) => b.severity - a.severity), []);
  const nearestImpact = useMemo(
    () =>
      impactZones.reduce((closest, zone) => {
        const distance = Math.hypot(zone.lat - selectedHotspot.lat, zone.lon - selectedHotspot.lon);
        return !closest || distance < closest.distance ? { ...zone, distance } : closest;
      }, null),
    [selectedHotspot],
  );
  const linkedRelay = satelliteRelays.find((relay) => relay.targetId === nearestImpact?.id) || satelliteRelays[0];
  const buildingProxyCount = useMemo(
    () => demandHotspots.reduce((total, spot) => total + estimateBuildingCount(spot), 0),
    [],
  );
  const issueViewCommand = (type, target) => {
    setViewCommand({ type, target, nonce: Date.now() + Math.random() });
  };
  const searchOptions = useMemo(
    () => [
      ...demandHotspots.map((spot) => ({
        id: `region-${spot.id}`,
        label: spot.city,
        meta: `${spot.loadGw.toFixed(1)} GW · public grid region`,
        type: "region",
        spot,
      })),
      ...impactZones.map((zone) => ({
        id: `impact-${zone.id}`,
        label: zone.name,
        meta: `${zone.severity}% · ${zone.category}`,
        type: "impact",
        zone,
      })),
      ...satelliteFeeds.map((feed) => ({
        id: `feed-${feed.id}`,
        label: feed.name,
        meta: `${feed.provider} · public imagery`,
        type: "feed",
        feed,
      })),
      ...publicCameraFeeds.map((feed) => ({
        id: `camera-${feed.id}`,
        label: feed.name,
        meta: `${feed.region} · public camera registry`,
        type: "camera",
        camera: feed,
      })),
    ],
    [],
  );
  const filteredSearchOptions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return [];
    return searchOptions
      .filter((option) => `${option.label} ${option.meta}`.toLowerCase().includes(query))
      .slice(0, 5);
  }, [searchOptions, searchQuery]);
  const selectSearchOption = (option) => {
    setSearchQuery("");
    if (option.type === "region") {
      setSelectedHotspot(option.spot);
      setSelectedLayer("cities");
      setActiveNav("layers");
      issueViewCommand("focus", option.spot);
    }
    if (option.type === "impact") {
      setSelectedLayer("impact");
      setActiveNav("legal");
      issueViewCommand("focus", option.zone);
    }
    if (option.type === "feed") {
      setSelectedFeed(option.feed);
      setSelectedLayer("satellite");
      setActiveNav("satellite");
      issueViewCommand("reset");
    }
    if (option.type === "camera") {
      setSelectedLayer("cameras");
      setActiveNav("cameras");
      issueViewCommand("focus", option.camera);
    }
  };
  const handleSearchSubmit = (event) => {
    event.preventDefault();
    if (filteredSearchOptions[0]) selectSearchOption(filteredSearchOptions[0]);
  };

  useEffect(() => {
    async function probeCarbonIntensity() {
      try {
        const response = await fetch("https://api.carbonintensity.org.uk/intensity");
        if (!response.ok) throw new Error("Carbon Intensity API unavailable");
        setSources((rows) =>
          rows.map((row) =>
            row.id === "grid"
              ? { ...row, status: "ready", freshness: "GB live checked now" }
              : row,
          ),
        );
      } catch {
        setSources((rows) =>
          rows.map((row) =>
            row.id === "grid"
              ? { ...row, status: "partial", freshness: "fallback demo cache" }
              : row,
          ),
        );
      }
    }
    probeCarbonIntensity();
  }, []);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    setWeatherState("loading");

    async function loadWeather() {
      try {
        const response = await fetch(buildWeatherUrl(selectedHotspot), { signal: controller.signal });
        if (!response.ok) throw new Error("Forecast API unavailable");
        const payload = await response.json();
        if (!isMounted) return;
        setWeatherForecast(parseWeatherForecast(payload));
        setWeatherState("ready");
        setSources((rows) =>
          rows.map((row) =>
            row.id === "weather"
              ? { ...row, status: "ready", freshness: `${selectedHotspot.city} forecast live` }
              : row,
          ),
        );
      } catch (error) {
        if (error.name === "AbortError" || !isMounted) return;
        setWeatherState("error");
        setSources((rows) =>
          rows.map((row) =>
            row.id === "weather"
              ? { ...row, status: "partial", freshness: "forecast unavailable" }
              : row,
          ),
        );
      }
    }

    loadWeather();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [selectedHotspot]);

  useEffect(() => {
    const controllers = [];
    const nasaFeeds = satelliteFeeds.filter((feed) => feed.provider === "NASA GIBS");

    function probeImage(feed) {
      return new Promise((resolve) => {
        const image = new Image();
        const timer = window.setTimeout(() => resolve({ id: feed.id, status: "partial" }), 9000);
        image.onload = () => {
          window.clearTimeout(timer);
          resolve({ id: feed.id, status: "ready" });
        };
        image.onerror = () => {
          window.clearTimeout(timer);
          resolve({ id: feed.id, status: "partial" });
        };
        image.src = buildGibsPreviewUrl(feed.layer, observationDate, 192, 96);
      });
    }

    Promise.all(nasaFeeds.map(probeImage)).then((results) => {
      const nextChecks = Object.fromEntries(results.map((result) => [result.id, result.status]));
      setFeedChecks({
        ...nextChecks,
        "goes-viewer": "linked",
      });
      const readyCount = results.filter((result) => result.status === "ready").length;
      setSources((rows) =>
        rows.map((row) =>
          row.id === "satellite"
            ? {
                ...row,
                status: readyCount > 0 ? "ready" : "partial",
                freshness: `${readyCount}/${nasaFeeds.length} NASA public feeds checked`,
              }
            : row,
        ),
      );
    });

    return () => controllers.forEach((controller) => controller.abort());
  }, [observationDate]);

  return (
    <main className="app-shell">
      <aside className="icon-rail" aria-label="Primary navigation">
        <div className="brand-mark" aria-label="GridScope">
          <CircleDot size={22} />
        </div>
        <nav>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={`rail-button ${activeNav === item.id ? "active" : ""}`}
                key={item.id}
                type="button"
                aria-label={item.label}
                title={item.label}
                onClick={() => {
                  setActiveNav(item.id);
                  setSelectedLayer(navLayerMap[item.id] || "grid");
                  if (item.id === "cameras") issueViewCommand("focus", publicCameraFeeds[0]);
                  if (item.id === "globe") issueViewCommand("reset");
                  if (item.id === "electricity" || item.id === "layers") issueViewCommand("focus", selectedHotspot);
                }}
              >
                <Icon size={20} />
              </button>
            );
          })}
        </nav>
      </aside>

      <section className="globe-stage" aria-label="GridScope world globe">
        <div className="stage-header">
          <div>
            <h1>GridScope</h1>
            <p>3D public-source globe for grid load, weather, satellite passes, and impact intelligence</p>
          </div>
          <form className="header-search" aria-label="Location search" onSubmit={handleSearchSubmit}>
            <Search size={16} />
            <input
              type="search"
              value={searchQuery}
              placeholder="Search regions, impact, sources..."
              aria-label="Search regions, impact zones, and sources"
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            {filteredSearchOptions.length > 0 ? (
              <div className="search-results" role="listbox" aria-label="Search results">
                {filteredSearchOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => selectSearchOption(option)}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.meta}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </form>
          <div className="header-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => {
                setDetailMode("ultra");
                setSelectedLayer("cities");
                setActiveNav("layers");
                issueViewCommand("focus", selectedHotspot);
              }}
            >
              <Map size={16} />
              Realized 3D detail
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setSelectedLayer("orbits");
                setActiveNav("legal");
                issueViewCommand("reset");
              }}
            >
              <RadioTower size={16} />
              Public source audit
            </button>
          </div>
        </div>

        <GlobeCanvas
          detailMode={detailMode}
          selectedLayer={selectedLayer}
          timelineHour={timelineHour}
          viewCommand={viewCommand}
          onSelectHotspot={(spot) => {
            setSelectedHotspot(spot);
            issueViewCommand("focus", spot);
          }}
        />

        <div className="map-callouts" aria-hidden="true">
          {calloutHotspots.map((callout) => (
            <div className={`map-callout ${callout.className}`} key={callout.id}>
              <span>{callout.label}</span>
              <strong>{callout.value}</strong>
            </div>
          ))}
        </div>

        <div className="zoom-stack" aria-label="Globe zoom controls">
          <button type="button" aria-label="Zoom in" onClick={() => issueViewCommand("zoom-in")}>+</button>
          <button type="button" aria-label="Zoom out" onClick={() => issueViewCommand("zoom-out")}>-</button>
          <button
            type="button"
            aria-label="Toggle ultra 3D detail"
            className={detailMode === "ultra" ? "active" : ""}
            onClick={() => {
              setDetailMode((mode) => (mode === "ultra" ? "standard" : "ultra"));
              setSelectedLayer("cities");
              setActiveNav("layers");
              issueViewCommand("focus", selectedHotspot);
            }}
          >
            {detailMode === "ultra" ? "HI" : "3D"}
          </button>
        </div>

        <section className="depth-readout" aria-label="3D scene telemetry">
          <div>
            <CloudRain size={15} />
            <span>Cloud advection</span>
            <strong>2 live shells</strong>
          </div>
          <div>
            <Building2 size={15} />
            <span>City extrusion</span>
            <strong>{buildingProxyCount.toLocaleString()} blocks</strong>
          </div>
          <div>
            <Flame size={15} />
            <span>Impact scars</span>
            <strong>{impactZones.length} public zones</strong>
          </div>
          <div>
            <Radar size={15} />
            <span>Relay beams</span>
            <strong>{satelliteRelays.length} passes</strong>
          </div>
        </section>

        <section className="left-panel" aria-label="Selected hotspot">
          <div className="panel-heading">
            <Activity size={16} />
            <span>Peak demand focus</span>
          </div>
          <strong>{selectedHotspot.city}</strong>
          <dl className="metric-grid">
            <div>
              <dt>Load</dt>
              <dd>{selectedHotspot.loadGw.toFixed(1)} GW</dd>
            </div>
            <div>
              <dt>Grid stress</dt>
              <dd>{selectedTelemetry.stress ?? "--"} / 100</dd>
            </div>
            <div>
              <dt>Trend</dt>
              <dd>{selectedHotspot.trend}</dd>
            </div>
            <div>
              <dt>Carbon</dt>
              <dd>{selectedTelemetry.carbon || "public feed pending"}</dd>
            </div>
            <div>
              <dt>3D model</dt>
              <dd>{estimateBuildingCount(selectedHotspot)} local blocks · {selectedTelemetry.model || "regional public proxy"}</dd>
            </div>
            <div>
              <dt>Terrain</dt>
              <dd>{selectedTelemetry.terrain || "public geospatial context"}</dd>
            </div>
            <div>
              <dt>Nearest impact</dt>
              <dd>{nearestImpact?.name || "none selected"}</dd>
            </div>
            <div>
              <dt>Relay</dt>
              <dd>{linkedRelay?.name || selectedHotspot.source}</dd>
            </div>
          </dl>
        </section>

        <section className="bottom-bar" aria-label="Timeline and layer controls">
          <div className="timeline">
            <Clock3 size={15} />
            <span>{String(timelineHour).padStart(2, "0")}:00</span>
            <button
              type="button"
              className="time-step"
              aria-label="Move timeline back"
              onClick={() => setTimelineHour((hour) => Math.max(0, hour - 1))}
            >
              -
            </button>
            <input
              type="range"
              min="0"
              max="24"
              value={timelineHour}
              aria-label="Timeline lighting scrubber"
              onChange={(event) => setTimelineHour(Number(event.target.value))}
            />
            <button
              type="button"
              className="time-step"
              aria-label="Move timeline forward"
              onClick={() => setTimelineHour((hour) => Math.min(24, hour + 1))}
            >
              +
            </button>
            <span>24h</span>
          </div>
          <div className="layer-toggles" aria-label="Layer toggles">
            {layerOptions.map((layer) => (
              <button
                key={layer.id}
                type="button"
                className={selectedLayer === layer.id ? "selected" : ""}
                onClick={() => setSelectedLayer(layer.id)}
              >
                {layer.label}
              </button>
            ))}
          </div>
        </section>
      </section>

      <aside className="inspector" aria-label="Live public source inspector">
        <div className="inspector-title">
          <div>
            <h2>Live Public Sources</h2>
            <p>Legal sources only, no private CCTV access</p>
          </div>
          <div className="utc-chip">
            <DatabaseZap size={18} />
            <span>{currentUtc}</span>
          </div>
        </div>

        <div className="source-list">
          {sources.map((source) => (
            <article className="source-row" key={source.id}>
              <StatusDot status={source.status} />
              <div>
                <h3>{source.name}</h3>
                <p>{source.detail}</p>
                <span>{source.freshness}</span>
              </div>
            </article>
          ))}
        </div>

        <section className="reality-console" aria-label="3D world model layers">
          <div className="panel-heading">
            <Gauge size={16} />
            <span>3D world model</span>
          </div>
          <div className="reality-grid">
            <div>
              <Building2 size={16} />
              <strong>Buildings</strong>
              <span>Dense open/procedural city fabric</span>
            </div>
            <div>
              <CloudRain size={16} />
              <strong>Atmosphere</strong>
              <span>Two animated cloud shells</span>
            </div>
            <div>
              <Flame size={16} />
              <strong>Damage</strong>
              <span>Impact scars from public layers</span>
            </div>
            <div>
              <Radar size={16} />
              <strong>Satellites</strong>
              <span>Public relay orbits and beams</span>
            </div>
          </div>
        </section>

        <section className="impact-console" aria-label="Public impact and damaged-region layers">
          <div className="panel-heading">
            <AlertTriangle size={16} />
            <span>Impact and damaged zones</span>
          </div>
          {sortedImpactZones.slice(0, 6).map((zone) => (
            <button
              className="impact-row"
              key={zone.id}
              type="button"
              onClick={() => {
                setSelectedLayer("impact");
                setActiveNav("legal");
                issueViewCommand("focus", zone);
              }}
            >
              <span className="impact-severity">{zone.severity}</span>
              <div>
                <strong>{zone.name}</strong>
                <small>{zone.signal}</small>
              </div>
              <em>{zone.category}</em>
            </button>
          ))}
        </section>

        <section className="orbital-console" aria-label="Public satellite relay passes">
          <div className="panel-heading">
            <Radar size={16} />
            <span>Orbital relay links</span>
          </div>
          {satelliteRelays.map((relay) => (
            <button
              className="relay-row"
              key={relay.id}
              type="button"
              onClick={() => {
                setSelectedLayer("orbits");
                setActiveNav("satellite");
                issueViewCommand("reset");
              }}
            >
              <span style={{ "--relay-color": relay.color }} aria-hidden="true" />
              <div>
                <strong>{relay.name}</strong>
                <small>{relay.provider} · {relay.cadence}</small>
              </div>
              <em>{relay.altitudeKm.toLocaleString()} km</em>
            </button>
          ))}
        </section>

        <section className="weather-console" aria-label="Live weather forecast">
          <div className="panel-heading">
            <CloudSun size={16} />
            <span>Live weather forecast</span>
          </div>
          <div className="weather-card">
            <div className="weather-current">
              <div>
                <span className="weather-location">{selectedHotspot.city}</span>
                <strong>
                  {weatherForecast?.current?.temp != null
                    ? `${Math.round(weatherForecast.current.temp)} ${weatherForecast.units.temp}`
                    : weatherState === "loading"
                      ? "Loading"
                      : "Unavailable"}
                </strong>
                <small>{weatherForecast?.current?.label || "Waiting for forecast data"}</small>
              </div>
              <CloudSun size={38} />
            </div>
            <div className="weather-metrics">
              <div>
                <Thermometer size={14} />
                <span>Feels</span>
                <strong>
                  {weatherForecast?.current?.feels != null
                    ? `${Math.round(weatherForecast.current.feels)} ${weatherForecast.units.temp}`
                    : "--"}
                </strong>
              </div>
              <div>
                <Droplets size={14} />
                <span>Humidity</span>
                <strong>{weatherForecast?.current?.humidity ?? "--"}%</strong>
              </div>
              <div>
                <Wind size={14} />
                <span>Wind</span>
                <strong>
                  {weatherForecast?.current?.wind != null
                    ? `${Math.round(weatherForecast.current.wind)} ${weatherForecast.units.wind}`
                    : "--"}
                </strong>
              </div>
              <div>
                <Umbrella size={14} />
                <span>Rain now</span>
                <strong>
                  {weatherForecast?.current?.precipitation != null
                    ? `${weatherForecast.current.precipitation} ${weatherForecast.units.precipitation}`
                    : "--"}
                </strong>
              </div>
            </div>
          </div>

          <div className="hourly-strip" aria-label="Next six hours forecast">
            {(weatherForecast?.hourly || []).map((hour) => (
              <div className="hour-card" key={hour.time}>
                <span>{formatHour(hour.time)}</span>
                <strong>{hour.temp != null ? `${Math.round(hour.temp)} ${weatherForecast.units.temp}` : "--"}</strong>
                <small>{hour.rainChance ?? 0}% rain</small>
              </div>
            ))}
            {weatherState === "loading" && <span className="forecast-note">Loading hourly forecast...</span>}
            {weatherState === "error" && <span className="forecast-note">Forecast source unavailable.</span>}
          </div>

          <div className="daily-forecast" aria-label="Seven day weather forecast">
            {(weatherForecast?.daily || []).map((day) => (
              <div className="daily-row" key={day.time}>
                <span>{formatDay(day.time)}</span>
                <strong>{getWeatherLabel(day.code)}</strong>
                <em>
                  {day.max != null && day.min != null
                    ? `${Math.round(day.max)} / ${Math.round(day.min)} ${weatherForecast.units.temp}`
                    : "--"}
                </em>
                <small>{day.rainChance ?? 0}% rain</small>
              </div>
            ))}
          </div>
        </section>

        <section className="satellite-console" aria-label="Public satellite feeds">
          <div className="panel-heading">
            <Satellite size={16} />
            <span>Satellite feed access</span>
          </div>
          <div className="satellite-preview">
            {selectedFeedPreview ? (
              <img src={selectedFeedPreview} alt={`${selectedFeed.name} public satellite preview`} />
            ) : (
              <div className="viewer-preview">
                <Satellite size={22} />
                <span>NOAA public viewer opens in a new tab</span>
              </div>
            )}
            <div>
              <strong>{selectedFeed.name}</strong>
              <span>{selectedFeed.provider} · {selectedFeed.cadence}</span>
              <small>Observation date: {observationDate}</small>
            </div>
          </div>
          <div className="feed-list">
            {satelliteFeeds.map((feed) => {
              const status = feedChecks[feed.id] || (feed.provider === "NASA GIBS" ? "checking" : "linked");
              const isSelected = selectedFeed.id === feed.id;
              const content = (
                <>
                  <StatusDot status={status === "linked" ? "ready" : status} />
                  <span>
                    <strong>{feed.name}</strong>
                    <small>{feed.resolution}</small>
                  </span>
                  {feed.provider === "NOAA NESDIS STAR" ? <ExternalLink size={14} /> : null}
                </>
              );

              return feed.provider === "NOAA NESDIS STAR" ? (
                <a className="feed-row" key={feed.id} href={feed.endpoint} target="_blank" rel="noreferrer">
                  {content}
                </a>
              ) : (
                <button
                  className={`feed-row ${isSelected ? "selected" : ""}`}
                  key={feed.id}
                  type="button"
                  onClick={() => {
                    setSelectedFeed(feed);
                    setSelectedLayer("satellite");
                    setActiveNav("satellite");
                    issueViewCommand("reset");
                  }}
                >
                  {content}
                </button>
              );
            })}
          </div>
        </section>

        <section className="demand-list" aria-label="Highest electricity demand regions">
          <div className="panel-heading">
            <Zap size={16} />
            <span>Highest draw now</span>
          </div>
          {sortedDemand.map((spot, index) => (
            <button
              className="demand-row"
              key={spot.id}
              type="button"
              onClick={() => {
                setSelectedHotspot(spot);
                setSelectedLayer("cities");
                setActiveNav("layers");
                issueViewCommand("focus", spot);
              }}
            >
              <span>{index + 1}</span>
              <strong>{spot.city}</strong>
              <em>{spot.loadGw.toFixed(1)} GW</em>
            </button>
          ))}
        </section>

        <section className="camera-drawer" aria-label="Public camera sources">
          <div className="panel-heading">
            <Eye size={16} />
            <span>Public camera registry</span>
          </div>
          {publicCameraFeeds.map((feed) => (
            <a className="camera-row" key={feed.id} href={feed.url} target="_blank" rel="noreferrer">
              <Camera size={15} />
              <div>
                <strong>{feed.name}</strong>
                <span>{feed.region} · {feed.type}</span>
                <small>{feed.access}</small>
              </div>
            </a>
          ))}
        </section>

        <div className="legal-note">
          <Lock size={15} />
          <span>Private cameras and protected feeds are intentionally unavailable.</span>
        </div>
      </aside>
    </main>
  );
}

export default App;
