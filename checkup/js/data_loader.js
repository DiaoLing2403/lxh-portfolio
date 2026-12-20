/* Day 17 · 状态机 / KPI 注入 / 弹窗 / 详情卡（所有业务数字只从 data/*.json 注入） */
(function () {
  "use strict";

  const fmt = {
    num(v, d) { return Number(v).toLocaleString("zh-CN", { minimumFractionDigits: d, maximumFractionDigits: d }); },
    int(v) { return Number(v).toLocaleString("zh-CN"); },
  };

  const state = {
    district: "全部",
    caliber: "C",
    theme: "cluster",
    cluster: null,
    selectedGrid: null,
    modalOpen: false,
    shapTab: false,
    metro: true,
    basemap: "osm",
    rendering: false,
  };

  let meta = null;
  let lastFocus = null;

  const setText = (el, t) => { if (el) el.textContent = t; };
  const bySub = (k) => document.querySelector(`[data-sub="${k}"]`);

  /* ---------- KPI ---------- */
  function kpiFor() {
    const k = meta.kpi;
    if (state.district === "全部") {
      const cs = meta.districts.find((d) => d.name === "仓山区") || {};
      return {
        pop_wan: k.pop_wan,
        grids_active: k.grids_active,
        dual_pop_wan: k.dual_pop_wan,
        c2_pop_wan: k.c2_pop_wan,
        tod800_poi_pct: k.tod800_poi_pct,
        subs: {
          pop_sub: `${fmt.num(k.area_km2, 1)} km² · ${fmt.int(k.pop_density)} 人/km²`,
          active_sub: `${fmt.num(k.active_area_km2, 1)} km² · 占总面积 ${fmt.num(k.active_share_pct, 1)}%`,
          dual_sub: `占活跃区 ${fmt.num(k.dual_share_pct, 1)}% · 仓山 ${fmt.num(cs.dual_pop_wan, 1)} 万`,
          c2_sub: `基层医疗 0% · 仓山占 ${fmt.num(k.c2_cangshan_wan, 1)} 万`,
          tod_sub: `土地仅 ${fmt.num(k.tod800_land_pct, 1)}% · ${fmt.int(k.metro_total)} 座地铁站`,
        },
      };
    }
    const d = meta.districts.find((x) => x.name === state.district) || meta.districts[0];
    const t = meta.tod.find((x) => x.district === d.name) || {};
    const over = d.active_share_pct > 100;
    return {
      pop_wan: d.pop_wan,
      grids_active: d.active_grids,
      dual_pop_wan: d.dual_pop_wan,
      c2_pop_wan: d.c2_pop_wan,
      tod800_poi_pct: t.poi800_pct,
      subs: {
        pop_sub: `${fmt.num(d.area_km2, 1)} km² · ${fmt.int(d.pop_density)} 人/km²`,
        active_sub: `${fmt.num(d.active_area_km2, 2)} km² · 占该区 ${fmt.num(d.active_share_pct, 1)}%` +
          (over ? `（+${fmt.num(d.active_share_pct - 100, 1)}%）` : ""),
        dual_sub: `占该区活跃人口 ${fmt.num(d.dual_share_pct, 1)}%`,
        c2_sub: `占该区活跃人口 ${fmt.num(d.c2_share_pct, 1)}% · 优先补基层`,
        tod_sub: `土地 ${fmt.num(t.cov800, 1)}% · ${fmt.int(d.metro)} 座地铁站`,
      },
    };
  }

  function fillKpi() {
    const v = kpiFor();
    document.querySelectorAll("[data-kpi]").forEach((el) => {
      const key = el.getAttribute("data-kpi");
      if (v[key] === undefined) return;
      el.textContent = el.getAttribute("data-fmt") === "int" ? fmt.int(v[key]) : fmt.num(v[key], 1);
    });
    Object.keys(v.subs).forEach((key) => {
      document.querySelectorAll(`[data-sub="${key}"]`).forEach((el) => setText(el, v.subs[key]));
    });
    const k = meta.kpi;
    setText(document.getElementById("badge-count"), `500 m 网格 ${fmt.int(k.grids_total)} · 活跃 ${fmt.int(k.grids_active)}`);
    if (!document.getElementById("ft-stamp").textContent || document.getElementById("ft-stamp").textContent === "—") {
      setText(document.getElementById("ft-stamp"), `生成于 ${meta.generated_at.replace("T", " ")}`);
    }
  }

  /* ---------- 筛选胶囊 ---------- */
  function renderPill() {
    const pill = document.getElementById("active-filter");
    const txt = document.getElementById("filter-text");
    const parts = [];
    if (state.district !== "全部") parts.push(state.district.replace("区", ""));
    if (state.cluster) parts.push(state.cluster);
    if (state.district !== "全部" || state.cluster) {
      pill.hidden = false;
      txt.textContent = parts.join(" · ") + (state.cluster ? " 高亮" : " 筛选");
    } else {
      pill.hidden = true;
    }
  }

  function syncChips() {
    document.querySelectorAll("#grp-district .chip").forEach((b) => {
      const on = b.getAttribute("data-district") === state.district;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll("#grp-caliber .chip").forEach((b) => {
      const on = b.getAttribute("data-caliber") === state.caliber;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll("#grp-theme .chip").forEach((b) => {
      const on = b.getAttribute("data-theme") === state.theme;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll(".tab").forEach((b) => {
      const on = (b.getAttribute("data-tab") === "shap") === state.shapTab;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
  }

  /* ---------- 渲染总入口 ---------- */
  function renderAll() {
    fillKpi();
    syncChips();
    renderPill();
    if (window.ChartsPanel) window.ChartsPanel.render(state);
    if (window.MapPanel) window.MapPanel.update(state);
  }

  function setState(patch, source) {
    if (state.rendering) return;
    const next = Object.assign({}, state, patch);
    const changed = Object.keys(patch).some((k) => state[k] !== next[k]);
    if (!changed) return;
    Object.assign(state, patch);
    state.rendering = true;
    try {
      renderAll();
      if (window.MapPanel) {
        if (source !== "map" && patch.district !== undefined) {
          if (state.district === "全部") window.MapPanel.resetView();
          else window.MapPanel.focusDistrict(state.district, true);
        }
      }
    } finally {
      state.rendering = false;
    }
    window.dispatchEvent(new CustomEvent("state-changed", { detail: { state: Object.assign({}, state), source } }));
  }

  /* ---------- 弹窗 ---------- */
  function paneSource() {
    const rows = meta.tod.filter((t) => t.district === "四区合计")[0] || {};
    const cov = meta.coverage.map((f) => {
      const r = f.rows.find((x) => x.district === "四区合计") || f.rows[f.rows.length - 1];
      return `<tr><td>${f.facility} ${f.radius} m</td><td>${r.A}</td><td>${r.B}</td><td>${r.C}</td></tr>`;
    }).join("");
    return `<p>本大屏只读展示 <b>02_data_clean/</b> 正式主链数据，页面不做任何空间计算；全部数字由
      <code>data/meta_kpi.json</code> 与三个 GeoJSON 注入，切换区县/口径只重渲染、不改数据。</p>
      <h4>三种覆盖口径</h4>
      <p><b>A 行政面积</b>：设施缓冲 ÷ 行政区面积，含山地水域，系统性低估；<b>B 活跃网格</b>：只除以建成网格面积，剔除不可建区域；
      <b>C 人口加权</b>：回答「多少人就近有设施」，规划校核首选。三者差值本身就是结论。</p>
      <table class="mtable"><thead><tr><th>设施口径</th><th>A %</th><th>B %</th><th>C %</th></tr></thead>
      <tbody>${cov}</tbody></table>
      <h4>TOD 800 m（四区合计）</h4>
      <p>土地覆盖 ${rows.cov800}%、POI 覆盖 ${rows.poi800_pct}%、覆盖面积 ${rows.cov800_km2} km²。</p>
      <h4>坐标与底图</h4>
      <p>全链路 WGS84 展示、计算在 EPSG:4549；底图仅 OSM / Esri / 纯白，不用 GCJ-02 瓦片，故零偏移。</p>`;
  }

  function paneModel() {
    const m = meta.model;
    const krows = meta.k_eval.map((r) => `<tr${r.k === m.kmeans_k ? ' class="hl"' : ""}><td>${r.k}</td><td>${r.inertia}</td>
      <td>${r.silhouette}</td><td>${r.CH}</td><td>${r.min_n}</td></tr>`).join("");
    const cls = meta.shap.classes.map((c) => c.replace(/^C(\d).*$/, "C$1"));
    const feats = meta.shap.features;
    const sh = feats.map((f, i) => `<tr><td>${f}</td>` +
      meta.shap.values[i].map((v) => `<td>${Number(v).toFixed(3)}</td>`).join("") + "</tr>").join("");
    return `<h4>KMeans 选型（K=3–7）</h4>
      <table class="mtable"><thead><tr><th>K</th><th>Inertia</th><th>Silhouette</th><th>CH</th><th>最小组</th></tr></thead><tbody>${krows}</tbody></table>
      <p>选 <b>K=${m.kmeans_k}</b>：轮廓系数在 K=3 最高但仅 3 类难支撑施策；K=4 轮廓 ${meta.k_eval.find((r) => r.k === 4).silhouette}
      且最小组 ${meta.k_eval.find((r) => r.k === 4).min_n} 格，肘部与可解释性平衡最好。</p>
      <h4>DBSCAN 与随机森林</h4>
      <p>eps=${m.dbscan_eps}、噪声 ${m.dbscan_noise_pct}%、${m.dbscan_clusters} 簇（仅作空间聚集校验）；
      RF 5 折 CV：Acc ${m.rf_cv_acc}±${m.rf_cv_acc_std}、Macro-F1 ${m.rf_cv_f1}±${m.rf_cv_f1_std}，随机种子 ${m.random_state}。</p>
      <h4>SHAP 特征贡献（8 特征 × 4 类，平均 |SHAP|）</h4>
      <table class="mtable"><thead><tr><th>特征</th>${cls.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${sh}</tbody></table>`;
  }

  function paneLimits() {
    return `<h4>已知局限（如实披露）</h4><ul>${meta.limits.map((x) => `<li>${x}</li>`).join("")}</ul>
      <h4>口径补充</h4>
      <ul>
        <li>活跃建成区按 500 m 整格计面积，台江区占行政区 101.7%（+1.7%），属网格边界略溢，未做截断。</li>
        <li>街道尺度缺口预测暂不可做：官方街道边界未公开，OSM 乡镇级边界未经核验，本期止于 500 m 网格与区县。</li>
        <li>POI 为高德单次查询 200–225 条截断样本，绝对数量偏低，比例与空间格局可参考。</li>
      </ul>`;
  }

  function renderModal(pane) {
    const map = { source: paneSource, model: paneModel, limits: paneLimits };
    document.getElementById("modal-body").innerHTML = (map[pane] || paneSource)();
    document.querySelectorAll(".mtab").forEach((b) => {
      const on = b.getAttribute("data-pane") === pane;
      b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    });
  }

  function openModal() {
    lastFocus = document.activeElement;
    const modal = document.getElementById("modal");
    modal.hidden = false;
    state.modalOpen = true;
    renderModal("source");
    const first = modal.querySelector(".mtab");
    if (first) first.focus();
    document.body.classList.add("modal-open");
  }

  function closeModal() {
    const modal = document.getElementById("modal");
    if (modal.hidden) return;
    modal.hidden = true;
    state.modalOpen = false;
    document.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- 网格详情卡 ---------- */
  function openInspector(p) {
    state.selectedGrid = p.gid;
    setText(document.getElementById("ins-gid"), `网格 ${p.gid}`);
    const cluster = meta.clusters.find((c) => c.id === "C" + (p.cid + 1)) || {};
    const tags = [`<span class="tag">${p.district}</span>`,
      `<span class="tag" style="border-color:${["", "#2F6B4F", "#D97706", "#4E79A7", "#A8A29A"][p.cid + 1]}">C${p.cid + 1} ${cluster.name || ""}</span>`];
    if (p.dual === 1) tags.push('<span class="tag tag-warn">双缺</span>');
    document.getElementById("ins-tags").innerHTML = tags.join("");
    setText(document.getElementById("ins-pop"), fmt.int(p.pop));
    setText(document.getElementById("ins-popd"), fmt.int(p.popd));
    setText(document.getElementById("ins-dmetro"), fmt.int(p.dmetro));
    const fac = [["公园", p.park], ["基层医疗", p.primary], ["教育", p.edu], ["商业", p.retail]];
    document.getElementById("ins-fac").innerHTML = fac.map(([n, v]) =>
      `<span class="badge-fac ${v ? "yes" : "no"}">${n} ${v ? "✓" : "✗"}</span>`).join("");
    setText(document.getElementById("ins-ent"), `3×3 功能混合度 ${Number(p.ent).toFixed(3)}` +
      (p.dual === 1 ? ` · 双缺人口 ${fmt.num(p.pop, 0)} 人` : ""));
    const el = document.getElementById("inspector");
    el.hidden = false;
  }

  function closeInspector() {
    state.selectedGrid = null;
    document.getElementById("inspector").hidden = true;
  }

  /* ---------- 事件绑定 ---------- */
  function bindUi() {
    document.getElementById("grp-district").addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b) return;
      const v = b.getAttribute("data-district");
      setState({ district: v === state.district ? "全部" : v, cluster: null }, "chip");
    });
    document.getElementById("grp-caliber").addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b) return;
      setState({ caliber: b.getAttribute("data-caliber") }, "chip");
    });
    document.getElementById("grp-theme").addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b) return;
      const t = b.getAttribute("data-theme");
      setState({ theme: t, cluster: t === "dual" ? null : state.cluster }, "chip");
    });
    document.getElementById("chk-metro").addEventListener("change", (e) => {
      state.metro = e.target.checked; if (window.MapPanel) window.MapPanel.update(state);
    });
    document.getElementById("sel-basemap").addEventListener("change", (e) => {
      state.basemap = e.target.value; if (window.MapPanel) window.MapPanel.setBasemap(state.basemap);
    });
    document.querySelectorAll(".tab").forEach((t) => {
      t.addEventListener("click", () => {
        setState({ shapTab: t.getAttribute("data-tab") === "shap" }, "tab");
      });
    });
    document.getElementById("btn-method").addEventListener("click", openModal);
    document.getElementById("btn-close").addEventListener("click", closeModal);
    document.getElementById("modal").addEventListener("click", (e) => {
      if (e.target.id === "modal") closeModal();
    });
    document.querySelectorAll(".mtab").forEach((b) => {
      b.addEventListener("click", () => renderModal(b.getAttribute("data-pane")));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closeModal(); closeInspector(); }
    });
    document.getElementById("btn-reset").addEventListener("click", () => {
      setState({ district: "全部", cluster: null, theme: "cluster" }, "reset");
    });
    document.getElementById("ins-close").addEventListener("click", closeInspector);

    window.addEventListener("district-picked", (e) => setState({ district: e.detail, cluster: null }, "map"));
    window.addEventListener("cluster-picked", (e) => {
      const c = e.detail;
      setState({ cluster: state.cluster === c ? null : c }, "map");
    });
    window.addEventListener("grid-picked", (e) => openInspector(e.detail));
    window.addEventListener("map-blank", () => closeInspector());
  }

  /* ---------- 加载 ---------- */
  async function load() {
    const files = ["meta_kpi.json", "districts_c4.geojson", "grids_active_c4.geojson", "metro_stations_c4.geojson"];
    const [m, districts, grids, metro] = await Promise.all(
      files.map((f) => fetch(`data/${f}`, { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(`加载失败 ${f}: ${r.status}`);
        return r.json();
      }))
    );
    meta = m;
    window.APP = { meta, geo: { districts, grids, metro }, state, setState };
    window.MapPanel.init(meta, districts, grids, metro);
    window.ChartsPanel.init(meta);
    bindUi();
    renderAll();
    document.body.dataset.ready = "1";
  }

  window.Dashboard = {
    state, fmt, setState, renderAll, closeModal, closeInspector,
    openInspector: (p) => openInspector(p),
    get meta() { return meta; },
  };

  load().catch((err) => {
    console.error(err);
    document.body.dataset.error = String((err && err.message) || err);
  });
})();
