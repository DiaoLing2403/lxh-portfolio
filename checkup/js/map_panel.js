/* Day 17 · Leaflet 地图：WGS84 零偏移、区县聚焦、分型高亮、网格下钻 */
(function () {
  "use strict";

  const C = { 1: "#2F6B4F", 2: "#D97706", 3: "#4E79A7", 4: "#A8A29A" };
  const DUAL = { yes: "#B4462F", no: "#E7EDE9" };
  const CENTER = [26.075, 119.312], ZOOM = 12;
  let map, meta, districts, grids, metro;
  let baseLayers = {}, currentBase = null, gridLayer = null, metroLayer = null, districtLayer = null;
  let state = { theme: "cluster", district: "全部", cluster: null, metro: true };

  function osm() {
    return L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
  }
  function esriStreet() {
    return L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19, attribution: "Esri World Street Map",
    });
  }
  function esriImg() {
    return L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19, attribution: "Esri World Imagery",
    });
  }
  function blank() {
    const g = L.gridLayer({ attribution: "纯白矢量底图" });
    g.createTile = function () {
      const d = document.createElement("div");
      d.style.background = "#FFFFFF";
      return d;
    };
    return g;
  }

  function gridStyle(f) {
    const p = f.properties;
    const dimDistrict = state.district !== "全部" && p.district !== state.district;
    const dimCluster = state.cluster && ("C" + (p.cid + 1)) !== state.cluster;
    const dim = dimDistrict || dimCluster;
    if (state.theme === "dual") {
      const yes = p.dual === 1;
      return {
        fillColor: yes ? DUAL.yes : DUAL.no,
        fillOpacity: dim ? 0.10 : (yes ? 0.74 : 0.5),
        color: "#FFFFFF", weight: dim ? 0.1 : 0.25, opacity: dim ? 0.2 : 0.8,
        bubblingMouseEvents: false,
      };
    }
    return {
      fillColor: C[p.cid + 1] || "#999",
      fillOpacity: dim ? 0.10 : 0.75,
      color: "#FFFFFF", weight: dim ? 0.1 : 0.25, opacity: dim ? 0.2 : 0.8,
      bubblingMouseEvents: false,
    };
  }

  function drawLegend() {
    const el = document.getElementById("legend");
    if (state.theme === "dual") {
      el.innerHTML = `
        <div class="it" style="font-weight:600">双缺 500 m 网格（${meta.kpi.dual_cells} 格）</div>
        <div class="it"><i style="background:${DUAL.yes}"></i>双缺（无公园 + 无基层医疗）</div>
        <div class="it"><i style="background:${DUAL.no}"></i>非双缺</div>
        <div class="it" style="color:#6E6A62">悬停查看该格双缺人口</div>
        <div class="it"><i style="background:#333;border-radius:50%;width:8px;height:8px"></i>地铁站</div>`;
      return;
    }
    const rows = meta.clusters.map((c) => {
      const id = c.id;
      return `<div class="it lg-click" data-cid="${id}" role="button" tabindex="0"
        style="cursor:pointer;${state.cluster === id ? "font-weight:700;background:#F3F7F4;border-radius:4px;padding:0 3px" : ""}">
        <i style="background:${C[Number(id.replace("C", ""))]}"></i>${id} ${c.name}</div>`;
    }).join("");
    el.innerHTML = `<div class="it" style="font-weight:600">C1–C4 空间分型</div>${rows}
      <div class="it" style="color:#6E6A62">点击图例可高亮/取消</div>
      <div class="it"><i style="background:#333;border-radius:50%;width:8px;height:8px"></i>地铁站</div>`;
    el.querySelectorAll(".lg-click").forEach((n) => {
      const pick = () => window.dispatchEvent(new CustomEvent("cluster-picked", { detail: n.getAttribute("data-cid") }));
      n.addEventListener("click", pick);
      n.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
  }

  function villageTip(p) {
    const dist = p.district || "";
    if (state.theme === "dual") {
      return `<b>${dist}</b> · 双缺${p.dual === 1 ? "是" : "否"}<br>双缺人口 ${(p.dual === 1 ? p.pop : 0).toFixed(1)} 人<br>人口密度 ${p.popd} 人/km²`;
    }
    const name = (meta.clusters.find((c) => c.id === "C" + (p.cid + 1)) || {}).name || p.cname;
    return `<b>${dist}</b> · C${p.cid + 1} ${name}<br>人口 ${p.pop} 人 · 密度 ${p.popd} 人/km²` +
      `<br>距地铁 ${p.dmetro} m` +
      `<br>覆盖：公园${p.park ? "✓" : "✗"} 基层${p.primary ? "✓" : "✗"} 教育${p.edu ? "✓" : "✗"} 商业${p.retail ? "✓" : "✗"}`;
  }

  function buildGrid() {
    if (gridLayer) map.removeLayer(gridLayer);
    gridLayer = L.geoJSON(grids, {
      style: gridStyle,
      onEachFeature(f, layer) {
        layer.bindTooltip(() => villageTip(f.properties), { sticky: true, direction: "top" });
        layer.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          if (e.target && e.target.closeTooltip) e.target.closeTooltip();
          window.dispatchEvent(new CustomEvent("grid-picked", { detail: f.properties }));
        });
      },
    }).addTo(map);
    gridLayer.bringToFront();
  }

  function districtStyle(f) {
    const sel = state.district === "全部" || f.properties.name === state.district;
    return {
      fillColor: "#000", fillOpacity: state.district === "全部" ? 0.02 : 0.01,
      color: sel ? "#2B2B2B" : "#8C877D", weight: sel ? 1.4 : 0.9, opacity: sel ? 1 : 0.6,
    };
  }

  const MapPanel = {
    init(metaIn, districtsIn, gridsIn, metroIn) {
      meta = metaIn; districts = districtsIn; grids = gridsIn; metro = metroIn;
      map = L.map("map", { zoomControl: true, preferCanvas: true, attributionControl: true })
        .setView(CENTER, ZOOM);
      baseLayers = { osm: osm(), esri_street: esriStreet(), esri_img: esriImg(), blank: blank() };
      currentBase = baseLayers.osm.addTo(map);

      L.geoJSON(districts, {
        interactive: false,
        style: { fillColor: "#FFFFFF", fillOpacity: 0.55, color: "#FFFFFF", weight: 0 },
      }).addTo(map);

      districtLayer = L.geoJSON(districts, {
        style: districtStyle,
        onEachFeature(f, layer) {
          const p = f.properties;
          layer.bindTooltip(`<b>${p.name}</b><br>人口 ${p.pop_wan} 万 · ${p.area_km2} km²<br>` +
            `地铁 ${p.metro} 站 · 双缺 ${p.dual_pop_wan} 万（${p.dual_share_pct}%）`, { sticky: true });
          layer.on("click", () => window.dispatchEvent(new CustomEvent("district-picked", { detail: p.name })));
        },
      }).addTo(map);

      metroLayer = L.geoJSON(metro, {
        pointToLayer: (f, latlng) => L.circleMarker(latlng, {
          radius: 3.2, color: "#2B2B2B", weight: 1, fillColor: "#FFFFFF", fillOpacity: 1,
        }),
        onEachFeature(f, layer) { layer.bindTooltip(`<b>${f.properties.name}</b><br>${f.properties.district}`, { direction: "top" }); },
      }).addTo(map);

      buildGrid();
      drawLegend();
      map.on("click", () => window.dispatchEvent(new CustomEvent("map-blank")));
      map.setView(CENTER, ZOOM);
      window.addEventListener("resize", () => { map.invalidateSize(); });
      window.MapPanel = MapPanel;
      return MapPanel;
    },

    update(s) {
      if (!map) return;
      const prev = state;
      state = { ...state, ...s };
      if (gridLayer) gridLayer.setStyle(gridStyle);
      if (districtLayer) districtLayer.setStyle(districtStyle);
      if (metroLayer) { state.metro ? metroLayer.addTo(map) : map.removeLayer(metroLayer); }
      if (prev.theme !== state.theme || prev.cluster !== state.cluster || prev.district !== state.district) drawLegend();
      const hint = document.getElementById("map-hint");
      if (hint) {
        hint.textContent = state.theme === "dual"
          ? `双缺热区 · ${state.district === "全部" ? "四区" : state.district}`
          : `C1–C4 分型 · ${state.district === "全部" ? "四区" : state.district}${state.cluster ? " · " + state.cluster + " 高亮" : ""}`;
      }
    },

    setBasemap(key) {
      if (!map || !baseLayers[key]) return;
      if (currentBase) map.removeLayer(currentBase);
      currentBase = baseLayers[key].addTo(map);
      currentBase.bringToBack();
    },

    focusDistrict(name, fly) {
      const layer = districtLayer.getLayers().find((l) => l.feature.properties.name === name);
      if (!layer) return;
      const b = layer.getBounds();
      if (fly) map.flyToBounds(b, { padding: [26, 26], duration: 0.55, maxZoom: 14 });
      else map.fitBounds(b, { padding: [26, 26] });
    },

    resetView() {
      if (!map) return;
      map.flyTo(CENTER, ZOOM, { duration: 0.55 });
    },

    invalidate() { if (map) map.invalidateSize(); },

    debugSize() {
      if (!map) return null;
      const s = map.getSize();
      const r = document.getElementById("map").getBoundingClientRect();
      return { mapW: s.x, mapH: s.y, boxW: Math.round(r.width), boxH: Math.round(r.height) };
    },

    debugStyleCounts() {
      const c = {};
      if (!gridLayer) return c;
      let n = 0;
      gridLayer.eachLayer((l) => {
        const o = Number(l.options.fillOpacity).toFixed(2);
        c[o] = (c[o] || 0) + 1; n += 1;
      });
      c._total = n;
      return c;
    },

    debugGridPoint(district, cluster) {
      const c0 = map.getSize();
      const cx = c0.x / 2, cy = c0.y / 2;
      let found = null, best = Infinity;
      gridLayer.eachLayer((l) => {
        const p = l.feature.properties;
        if ((!district || p.district === district) && (!cluster || "C" + (p.cid + 1) === cluster)) {
          const pt = map.latLngToContainerPoint(l.getBounds().getCenter());
          const d = (pt.x - cx) ** 2 + (pt.y - cy) ** 2;
          if (d < best) { best = d; found = l; }
        }
      });
      if (!found) return null;
      const c = found.getBounds().getCenter();
      const pt = map.latLngToContainerPoint(c);
      const r = document.getElementById("map").getBoundingClientRect();
      return { x: r.left + pt.x, y: r.top + pt.y, gid: found.feature.properties.gid };
    },
  };

  window.MapPanel = MapPanel;
})();
