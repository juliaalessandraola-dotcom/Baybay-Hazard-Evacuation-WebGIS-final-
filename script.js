// ============================================================================
// Baybay City Interactive Hazard & Evacuation WebGIS (Enhanced Edition v4)
// Advanced ICT for Geodetic Engineering - Capstone Application
// ============================================================================

// Module 4: Initialize Leaflet Map centered on Baybay City, Leyte
const STUDY_AREA_CENTER = [10.6950, 124.8120];
const INITIAL_ZOOM = 12;

const map = L.map("map", {
  center: STUDY_AREA_CENTER,
  zoom: INITIAL_ZOOM
});

// Create dedicated high-zIndex pane for the Preferred Evacuation Candidate marker
map.createPane("preferredPane");
map.getPane("preferredPane").style.zIndex = 650;

// Module 5: Raster Tiles & Switching Basemaps
const osmStreet = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors"
});

const esriImagery = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  {
    maxZoom: 19,
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
  }
);

const cartoDark = L.tileLayer(
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO"
  }
);

// Add default basemap and layer switcher control
osmStreet.addTo(map);
const baseMaps = {
  "OpenStreetMap (Streets)": osmStreet,
  "Esri World Imagery (Satellite)": esriImagery,
  "CartoDB Dark Matter (Night)": cartoDark
};
L.control.layers(baseMaps, null, { position: "topright" }).addTo(map);

// Module 6: Plotting Primary Reference Point with a blue location pin
const cdrrmoLat = 10.6768;
const cdrrmoLng = 124.8003;

const cdrrmoIcon = L.divIcon({
  className: "reference-location-icon",
  html: `<svg class="location-pin-svg" viewBox="0 0 36 44" width="36" height="44" aria-label="Reference location">
    <path d="M18 42 C14 34 3 23 3 16 A15 15 0 1 1 33 16 C33 23 22 34 18 42Z"
      fill="#2563eb" stroke="#ffffff" stroke-width="2.5"/>
    <circle cx="18" cy="16" r="5.5" fill="#ffffff"/>
  </svg>`,
  iconSize: [36, 44],
  iconAnchor: [18, 42],
  popupAnchor: [0, -40]
});

const commandMarker = L.marker([cdrrmoLat, cdrrmoLng], { icon: cdrrmoIcon }).addTo(map);
commandMarker.bindPopup(`
  <div class="popup-card">
    <h3>Baybay City Hall &amp; CDRRMO</h3>
    <p><strong>Role:</strong> Primary Emergency Operations &amp; Reference Point</p>
    <p><strong>Coordinates:</strong> ${cdrrmoLat.toFixed(4)}&deg; N, ${cdrrmoLng.toFixed(4)}&deg; E</p>
    <p><strong>Remarks:</strong> Municipal Disaster Risk Reduction and Management Command Center.</p>
  </div>
`);

// Module 11: Conditional Styling Functions
function getRiskColor(riskLevel) {
  switch (riskLevel) {
    case "High":
      return "#ef4444"; // Red
    case "Moderate":
      return "#f59e0b"; // Orange / Amber
    case "Low":
      return "#22c55e"; // Green
    case "Safe":
      return "#3b82f6"; // Blue
    default:
      return "#64748b";
  }
}

function styleHazardPolygon(feature) {
  const props = feature.properties;
  const color = getRiskColor(props.risk_level);
  const isLandslide = props.feature_type === "Landslide";

  return {
    color: color,
    weight: 2.5,
    opacity: 0.98,
    fillColor: color,
    fillOpacity: 0.38,
    dashArray: isLandslide ? "6, 4" : null
  };
}

function isPreferredCandidate(feature) {
  const p = (feature && feature.properties) || {};
  const name = String(p.name || "").toLowerCase();
  return (
    p.recommended_candidate === true ||
    String(p.recommended_candidate).toLowerCase() === "true" ||
    name.includes("vsu") ||
    name.includes("visayas state university")
  );
}

const evacuationIcon = L.divIcon({
  className: "evacuation-center-icon",
  html: '<span class="evac-symbol" aria-label="Evacuation center">⛑</span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -16]
});

const preferredCandidateIcon = L.divIcon({
  className: "preferred-candidate-icon",
  html: '<span class="evac-symbol preferred-symbol" aria-label="Preferred evacuation center">⛑<span class="preferred-star">★</span></span>',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20]
});

function createEvacuationMarker(feature, latlng) {
  return L.marker(latlng, {
    icon: isPreferredCandidate(feature) ? preferredCandidateIcon : evacuationIcon,
    pane: isPreferredCandidate(feature) ? "preferredPane" : "markerPane",
    zIndexOffset: isPreferredCandidate(feature) ? 1000 : 100
  });
}

// Distance helpers: find the nearest point on each hazard polygon boundary
// to the geographically nearest evacuation center (not merely a preassigned center).
let routeLine = null;
let distanceLinesLayer = L.layerGroup().addTo(map);

function nearestBoundaryPoint(feature, targetLatLng) {
  const geometry = feature && feature.geometry;
  if (!geometry) return null;

  let polygons = [];
  if (geometry.type === "Polygon") polygons = [geometry.coordinates];
  else if (geometry.type === "MultiPolygon") polygons = geometry.coordinates;
  else return null;

  const meanLat = targetLatLng.lat * Math.PI / 180;
  const mx = 111320 * Math.cos(meanLat);
  const my = 110540;
  const toXY = (coord) => ({ x: coord[0] * mx, y: coord[1] * my });
  const target = { x: targetLatLng.lng * mx, y: targetLatLng.lat * my };
  let best = null;
  let bestD2 = Infinity;

  polygons.forEach((polygon) => {
    const ring = polygon && polygon[0]; // exterior boundary
    if (!ring || ring.length < 2) return;
    for (let i = 0; i < ring.length - 1; i++) {
      const a = toXY(ring[i]), b = toXY(ring[i + 1]);
      const dx = b.x - a.x, dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1,
        ((target.x - a.x) * dx + (target.y - a.y) * dy) / len2
      ));
      const x = a.x + t * dx, y = a.y + t * dy;
      const d2 = (target.x - x) ** 2 + (target.y - y) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = { latlng: L.latLng(y / my, x / mx), distance: Math.sqrt(d2) };
      }
    }
  });
  return best;
}

function getEvacuationCenters() {
  if (!rawGeoJsonData) return [];
  return rawGeoJsonData.features.filter((item) =>
    item.properties && item.properties.feature_type === "Evacuation Center"
  );
}

function getHazardDistance(feature) {
  const centers = getEvacuationCenters();
  if (!centers.length) return null;

  let best = null;
  centers.forEach((center) => {
    const cp = center.properties || {};
    const lat = Number(cp.latitude);
    const lng = Number(cp.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const centerLatLng = L.latLng(lat, lng);
    const nearest = nearestBoundaryPoint(feature, centerLatLng);
    if (nearest && (!best || nearest.distance < best.distance)) {
      best = {
        center,
        centerLatLng,
        boundaryLatLng: nearest.latlng,
        distance: nearest.distance
      };
    }
  });
  return best;
}

function getFloodDistance(feature) {
  // Backward-compatible alias used by existing UI functions.
  return getHazardDistance(feature);
}

function drawAllHazardDistanceLines(features) {
  distanceLinesLayer.clearLayers();
  if (!rawGeoJsonData) return;
  (features || rawGeoJsonData.features)
    .filter((feature) => feature.properties &&
      (feature.properties.feature_type === "Flood" || feature.properties.feature_type === "Landslide"))
    .forEach((feature) => {
      const result = getHazardDistance(feature);
      if (!result) return;
      const isFlood = feature.properties.feature_type === "Flood";
      const lineColor = isFlood ? "#06b6d4" : "#a855f7";
      L.polyline([result.boundaryLatLng, result.centerLatLng], {
        color: lineColor, weight: 2.8, dashArray: "7, 6", opacity: 0.95
      }).bindTooltip(
        `${feature.properties.name}: ${Math.round(result.distance)} m to ${result.center.properties.name}`,
        { sticky: true, className: "distance-tooltip" }
      ).addTo(distanceLinesLayer);
    });
}

function drawEvacuationRoute(feature) {
  if (routeLine) {
    map.removeLayer(routeLine);
    routeLine = null;
  }
  if (!feature.properties || (feature.properties.feature_type !== "Flood" &&
      feature.properties.feature_type !== "Landslide")) return;
  const result = getHazardDistance(feature);
  if (!result) return;
  routeLine = L.polyline([result.boundaryLatLng, result.centerLatLng], {
    color: "#f97316", weight: 5, dashArray: "10, 6", opacity: 1
  }).addTo(map).bindTooltip(
    `Shortest boundary-to-nearest-evacuation-center distance: ${Math.round(result.distance)} m — ${result.center.properties.name}`,
    { permanent: true, direction: "center", className: "selected-distance-tooltip" }
  );
}

// Module 10: Interactive Popups & Data Extraction
function bindFeaturePopup(feature, layer) {
  const p = feature.properties || {};
  const name = p.name || "Unnamed Feature";
  const featureType = p.feature_type || "Unknown";
  const riskLevel = p.risk_level || "Unclassified";
  const lat = typeof p.latitude === "number" ? p.latitude.toFixed(4) : "N/A";
  const lng = typeof p.longitude === "number" ? p.longitude.toFixed(4) : "N/A";
  const notes = p.capacity_or_notes || "No additional remarks.";
  const badgeColor = getRiskColor(riskLevel);

  let nearestCenterInfo = "";
  if (featureType === "Flood" || featureType === "Landslide") {
    const distanceResult = getHazardDistance(feature);
    const displayedDistance = distanceResult
      ? `${Math.round(distanceResult.distance)} m (shortest boundary-to-center distance)`
      : (Number.isFinite(p.distance_to_nearest_center_m) ? `${p.distance_to_nearest_center_m} m (source attribute)` : "Not available");
    nearestCenterInfo = `
      <p><strong>Nearest evacuation center (calculated):</strong> ${distanceResult ? distanceResult.center.properties.name : "Not available"}</p>
      <p><strong>Shortest distance from mapped zone boundary:</strong> ${displayedDistance}</p>
    `;
  }

  const recommendationInfo = isPreferredCandidate(feature)
    ? `<p><strong>Selection:</strong> <span class="badge-risk" style="background:#15803d;border:1px solid #facc15;">Preferred candidate — verify</span></p>`
    : "";

  const popupHtml = `
    <div class="popup-card">
      <h3>${name}</h3>
      <p><strong>Feature Type:</strong> ${featureType}</p>
      <p><strong>Risk Level:</strong> <span class="badge-risk" style="background:${badgeColor};">${riskLevel}</span></p>
      ${recommendationInfo}
      <p><strong>Coordinates:</strong> ${lat}&deg; N, ${lng}&deg; E</p>
      ${nearestCenterInfo}
      <p><strong>Remarks / Capacity:</strong> ${notes}</p>
    </div>
  `;
  layer.bindPopup(popupHtml);

  layer.on("click", () => {
    drawEvacuationRoute(feature);
  });
}

// Module 9: Load and Render GeoJSON Features
let rawGeoJsonData = null;
let geoJsonLayer = null;
const featureLayersById = {};

function renderFilteredFeatures() {
  if (!rawGeoJsonData) return;

  const activeTypes = Array.from(document.querySelectorAll(".layer-filter:checked")).map(
    (el) => el.value
  );
  const selectedRisk = document.getElementById("risk-filter").value;
  const searchQuery = (document.getElementById("search-input")?.value || "").trim().toLowerCase();

  if (geoJsonLayer) {
    map.removeLayer(geoJsonLayer);
  }
  if (routeLine) {
    map.removeLayer(routeLine);
    routeLine = null;
  }
  distanceLinesLayer.clearLayers();

  Object.keys(featureLayersById).forEach((k) => delete featureLayersById[k]);

  const filteredFeatures = rawGeoJsonData.features.filter((f) => {
    const p = f.properties || {};
    const typeMatch = activeTypes.includes(p.feature_type);
    const riskMatch = selectedRisk === "ALL" || p.risk_level === selectedRisk;
    const textMatch =
      !searchQuery ||
      (p.name && p.name.toLowerCase().includes(searchQuery)) ||
      (p.feature_type && p.feature_type.toLowerCase().includes(searchQuery)) ||
      (p.nearest_evacuation_center && p.nearest_evacuation_center.toLowerCase().includes(searchQuery));
    return typeMatch && riskMatch && textMatch;
  });

  const filteredCollection = {
    type: "FeatureCollection",
    features: filteredFeatures
  };

  geoJsonLayer = L.geoJSON(filteredCollection, {
    style: styleHazardPolygon,
    pointToLayer: createEvacuationMarker,
    onEachFeature: (feature, layer) => {
      bindFeaturePopup(feature, layer);
      if (feature.properties && feature.properties.id !== undefined) {
        featureLayersById[feature.properties.id] = layer;
      }
    }
  }).addTo(map);

  if (activeTypes.includes("Flood") || activeTypes.includes("Landslide")) drawAllHazardDistanceLines(filteredFeatures);
  updateSidebarDirectory(filteredFeatures);
}

function updateSidebarDirectory(features) {
  const listEl = document.getElementById("feature-list");
  const countEl = document.getElementById("feature-count");
  listEl.innerHTML = "";
  countEl.textContent = features.length;

  // Update summary pill counts
  document.getElementById("count-high").textContent = features.filter((f) => f.properties.risk_level === "High").length;
  document.getElementById("count-mod").textContent = features.filter((f) => f.properties.risk_level === "Moderate").length;
  document.getElementById("count-low").textContent = features.filter((f) => f.properties.risk_level === "Low").length;
  document.getElementById("count-safe").textContent = features.filter((f) => f.properties.risk_level === "Safe").length;

  features.forEach((f) => {
    const p = f.properties;
    const li = document.createElement("li");
    li.style.borderLeftColor = isPreferredCandidate(f) ? "#facc15" : getRiskColor(p.risk_level);
    const nearestInfo =
      p.feature_type === "Flood" || p.feature_type === "Landslide"
        ? `<br><small>Nearest center: ${(() => { const d = getHazardDistance(f); return d ? d.center.properties.name : "Not available"; })()}</small>
           ${(() => { const d = getHazardDistance(f); return d ? `<br><small>Boundary distance: ${Math.round(d.distance)} m</small>` : ""; })()}`
        : "";
    const candidateInfo = isPreferredCandidate(f)
      ? `<br><small style="color:#86efac;"><strong>&#9733; Preferred candidate — verify</strong></small>`
      : "";
    li.innerHTML = `<strong>${p.name}</strong><br><small>${p.feature_type} &bull; ${p.risk_level}</small>${nearestInfo}${candidateInfo}`;
    li.addEventListener("click", () => {
      const lat = Number(p.latitude);
      const lng = Number(p.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        map.flyTo([lat, lng], 15);
        drawEvacuationRoute(f);
        const targetLayer = featureLayersById[p.id];
        if (targetLayer) {
          setTimeout(() => targetLayer.openPopup(), 400);
        }
      }
    });
    listEl.appendChild(li);
  });
}

// UI Event Listeners
document.querySelectorAll(".layer-filter").forEach((cb) => {
  cb.addEventListener("change", renderFilteredFeatures);
});
document.getElementById("risk-filter").addEventListener("change", renderFilteredFeatures);
document.getElementById("search-input").addEventListener("input", renderFilteredFeatures);
document.getElementById("btn-reset-view").addEventListener("click", () => {
  if (routeLine) {
    map.removeLayer(routeLine);
    routeLine = null;
  }
  map.flyTo(STUDY_AREA_CENTER, INITIAL_ZOOM);
});

// Load the external spatial dataset with cache-busting and embedded fallback
const EMBEDDED_GEOJSON = {
  "type": "FeatureCollection",
  "name": "Baybay_City_Hazard_Evacuation_2026",
  "features": [
    {
      "type": "Feature",
      "properties": {
        "id": 1,
        "name": "Brgy. Sabang Coastal Floodplain",
        "feature_type": "Flood",
        "risk_level": "High",
        "latitude": 10.6745,
        "longitude": 124.7965,
        "capacity_or_notes": "Severe storm surge and riverine overflow risk during typhoons; immediate evacuation required. Nearest listed evacuation center: Baybay City Gymnasium (Poblacion) (approx. 305 m from mapped zone boundary).",
        "nearest_evacuation_center": "Baybay City Gymnasium (Poblacion)",
        "distance_to_nearest_center_m": 305
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.7945, 10.6725], [124.7985, 10.6725], [124.7985, 10.6765], [124.7945, 10.6765], [124.7945, 10.6725]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 2,
        "name": "Brgy. Poblacion Zone 1–4 Lowlands",
        "feature_type": "Flood",
        "risk_level": "High",
        "latitude": 10.6778,
        "longitude": 124.7995,
        "capacity_or_notes": "Frequent urban drainage overflow and Pagbanganan River backflow during heavy rainfall. Nearest listed evacuation center: Baybay City Gymnasium (Poblacion) (approx. 0 m from mapped zone boundary).",
        "nearest_evacuation_center": "Baybay City Gymnasium (Poblacion)",
        "distance_to_nearest_center_m": 0
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.79775, 10.676], [124.80125, 10.676], [124.80125, 10.6795], [124.79775, 10.6795], [124.79775, 10.676]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 3,
        "name": "Brgy. Candadam Flood Zone",
        "feature_type": "Flood",
        "risk_level": "Moderate",
        "latitude": 10.6685,
        "longitude": 124.8035,
        "capacity_or_notes": "Moderate sheet flooding along low-lying rice fields and creek channels. Nearest listed evacuation center: Brgy. Candadam Covered Court & Hall (approx. 33 m from mapped zone boundary).",
        "nearest_evacuation_center": "Brgy. Candadam Covered Court & Hall",
        "distance_to_nearest_center_m": 33
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.8015, 10.6665], [124.8055, 10.6665], [124.8055, 10.6705], [124.8015, 10.6705], [124.8015, 10.6665]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 4,
        "name": "Brgy. Kilim Coastal & Creek Basin",
        "feature_type": "Flood",
        "risk_level": "Moderate",
        "latitude": 10.692,
        "longitude": 124.7955,
        "capacity_or_notes": "Moderate flood susceptibility near creek outlet and coastal highway. Nearest listed evacuation center: Brgy. Kilim Elementary School (approx. 77 m from mapped zone boundary).",
        "nearest_evacuation_center": "Brgy. Kilim Elementary School",
        "distance_to_nearest_center_m": 77
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.7935, 10.69], [124.7975, 10.69], [124.7975, 10.694], [124.7935, 10.694], [124.7935, 10.69]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 5,
        "name": "Brgy. Pangasungan Lower Plain",
        "feature_type": "Flood",
        "risk_level": "Low",
        "latitude": 10.7415,
        "longitude": 124.792,
        "capacity_or_notes": "Low flood risk; localized waterlogging only during extreme prolonged monsoon rains. Nearest listed evacuation center: Visayas State University (VSU) Gymnatorium (approx. 254 m from mapped zone boundary).",
        "nearest_evacuation_center": "Visayas State University (VSU) Gymnatorium",
        "distance_to_nearest_center_m": 254
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.79, 10.7395], [124.794, 10.7395], [124.794, 10.7435], [124.79, 10.7435], [124.79, 10.7395]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 6,
        "name": "Brgy. Hipusngo Agricultural Basin",
        "feature_type": "Flood",
        "risk_level": "Low",
        "latitude": 10.659,
        "longitude": 124.812,
        "capacity_or_notes": "Minor surface runoff accumulation; generally passable for light vehicles. Nearest listed evacuation center: Brgy. Candadam Covered Court & Hall (approx. 1076 m from mapped zone boundary).",
        "nearest_evacuation_center": "Brgy. Candadam Covered Court & Hall",
        "distance_to_nearest_center_m": 1076
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.81, 10.657], [124.814, 10.657], [124.814, 10.661], [124.81, 10.661], [124.81, 10.657]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 7,
        "name": "Brgy. Gaas Mountain Slope Sector",
        "feature_type": "Landslide",
        "risk_level": "High",
        "latitude": 10.715,
        "longitude": 124.838,
        "capacity_or_notes": "Steep weathered volcanic slopes along Baybay-Abuyog road; high debris-flow hazard. Nearest listed evacuation center: Brgy. Gaas Barangay Hall & Covered Court (approx. 384 m from mapped zone boundary).",
        "nearest_evacuation_center": "Brgy. Gaas Barangay Hall & Covered Court",
        "distance_to_nearest_center_m": 384
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.838, 10.718], [124.841, 10.712], [124.835, 10.712], [124.838, 10.718]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 8,
        "name": "Brgy. Bitanhuan Upland Ridge",
        "feature_type": "Landslide",
        "risk_level": "High",
        "latitude": 10.698,
        "longitude": 124.832,
        "capacity_or_notes": "Critical rain-induced landslide zone; monitor tension cracks and slope saturation. Nearest listed evacuation center: Brgy. Gaas Barangay Hall & Covered Court (approx. 1196 m from mapped zone boundary).",
        "nearest_evacuation_center": "Brgy. Gaas Barangay Hall & Covered Court",
        "distance_to_nearest_center_m": 1196
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.832, 10.701], [124.835, 10.695], [124.829, 10.695], [124.832, 10.701]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 9,
        "name": "Brgy. Villa Solidaridad Foothills",
        "feature_type": "Landslide",
        "risk_level": "Moderate",
        "latitude": 10.728,
        "longitude": 124.818,
        "capacity_or_notes": "Moderate translational slide susceptibility on terraced agricultural slopes. Nearest listed evacuation center: Brgy. Gaas Barangay Hall & Covered Court (approx. 1935 m from mapped zone boundary).",
        "nearest_evacuation_center": "Brgy. Gaas Barangay Hall & Covered Court",
        "distance_to_nearest_center_m": 1935
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.818, 10.7305], [124.8205, 10.7255], [124.8155, 10.7255], [124.818, 10.7305]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 10,
        "name": "Brgy. Kambonggan Slope Zone",
        "feature_type": "Landslide",
        "risk_level": "Moderate",
        "latitude": 10.662,
        "longitude": 124.826,
        "capacity_or_notes": "Moderate rockfall and soil slip potential along hillside barangay access road. Nearest listed evacuation center: Brgy. Candadam Covered Court & Hall (approx. 2241 m from mapped zone boundary).",
        "nearest_evacuation_center": "Brgy. Candadam Covered Court & Hall",
        "distance_to_nearest_center_m": 2241
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.826, 10.6645], [124.8285, 10.6595], [124.8235, 10.6595], [124.826, 10.6645]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 11,
        "name": "Brgy. Monterico Rolling Hills",
        "feature_type": "Landslide",
        "risk_level": "Low",
        "latitude": 10.684,
        "longitude": 124.816,
        "capacity_or_notes": "Low landslide susceptibility; gentle rolling terrain with stable vegetative cover. Nearest listed evacuation center: Baybay National High School (BNHS) (approx. 977 m from mapped zone boundary).",
        "nearest_evacuation_center": "Baybay National High School (BNHS)",
        "distance_to_nearest_center_m": 977
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.816, 10.6865], [124.8185, 10.6815], [124.8135, 10.6815], [124.816, 10.6865]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 12,
        "name": "Brgy. Guadalupe Upland Margin",
        "feature_type": "Landslide",
        "risk_level": "Low",
        "latitude": 10.722,
        "longitude": 124.804,
        "capacity_or_notes": "Low slope instability risk; standard drainage maintenance advised. Nearest listed evacuation center: Visayas State University (VSU) Gymnatorium (approx. 2708 m from mapped zone boundary).",
        "nearest_evacuation_center": "Visayas State University (VSU) Gymnatorium",
        "distance_to_nearest_center_m": 2708
      },
      "geometry": { "type": "Polygon", "coordinates": [[[124.804, 10.7245], [124.8065, 10.7195], [124.8015, 10.7195], [124.804, 10.7245]]] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 13,
        "name": "Baybay City Gymnasium (Poblacion)",
        "feature_type": "Evacuation Center",
        "risk_level": "Safe",
        "latitude": 10.6772,
        "longitude": 124.8012,
        "capacity_or_notes": "Capacity: 800 persons | Primary municipal evacuation hub with backup generator and medical station.",
        "recommended_candidate": false
      },
      "geometry": { "type": "Point", "coordinates": [124.8012, 10.6772] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 14,
        "name": "Baybay National High School (BNHS)",
        "feature_type": "Evacuation Center",
        "risk_level": "Safe",
        "latitude": 10.6795,
        "longitude": 124.8048,
        "capacity_or_notes": "Preferred candidate among the listed centers based on the supplied mapped hazard polygons. Listed capacity: 1,500 persons (verify).",
        "recommended_candidate": false
      },
      "geometry": { "type": "Point", "coordinates": [124.8048, 10.6795] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 15,
        "name": "Visayas State University (VSU) Gymnatorium",
        "feature_type": "Evacuation Center",
        "risk_level": "Safe",
        "latitude": 10.7458,
        "longitude": 124.7918,
        "capacity_or_notes": "Preferred candidate among the listed centers because it is outside all supplied hazard polygons. Listed capacity: 1,500 persons (verify).",
        "recommended_candidate": true
      },
      "geometry": { "type": "Point", "coordinates": [124.7918, 10.7458] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 16,
        "name": "Brgy. Candadam Covered Court & Hall",
        "feature_type": "Evacuation Center",
        "risk_level": "Safe",
        "latitude": 10.6698,
        "longitude": 124.8058,
        "capacity_or_notes": "Capacity: 350 persons | Reinforced covered court on elevated ground with potable water supply.",
        "recommended_candidate": false
      },
      "geometry": { "type": "Point", "coordinates": [124.8058, 10.6698] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 17,
        "name": "Brgy. Kilim Elementary School",
        "feature_type": "Evacuation Center",
        "risk_level": "Safe",
        "latitude": 10.6935,
        "longitude": 124.7982,
        "capacity_or_notes": "Capacity: 450 persons | Concrete school buildings outside coastal surge zone.",
        "recommended_candidate": false
      },
      "geometry": { "type": "Point", "coordinates": [124.7982, 10.6935] }
    },
    {
      "type": "Feature",
      "properties": {
        "id": 18,
        "name": "Brgy. Gaas Barangay Hall & Covered Court",
        "feature_type": "Evacuation Center",
        "risk_level": "Safe",
        "latitude": 10.7118,
        "longitude": 124.8315,
        "capacity_or_notes": "Capacity: 300 persons | Designated safe staging area away from steep escarpment.",
        "recommended_candidate": false
      },
      "geometry": { "type": "Point", "coordinates": [124.8315, 10.7118] }
    }
  ]
};

async function loadGeoJSON() {
  try {
    const response = await fetch("./data/hazard_evacuation.geojson?v=4", { cache: "no-store" });
    if (!response.ok) throw new Error("Fallback to embedded GeoJSON");
    const data = await response.json();
    rawGeoJsonData = data;
  } catch (error) {
    rawGeoJsonData = EMBEDDED_GEOJSON;
  }
  renderFilteredFeatures();
}

loadGeoJSON();
