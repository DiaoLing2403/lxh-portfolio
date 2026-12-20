/* Day 17 · 右栏三图：三口径对照（A/B/C 全画）/ 双缺排行 / 分型↔SHAP */
(function () {
  "use strict";

  const C = { 1: "#2F6B4F", 2: "#D97706", 3: "#4E79A7", 4: "#A8A29A" };
  const CAL = { A: "#CFE0EF", B: "#7FA8C9", C: "#2C5F8A" };
  const INK = "#24211D", MUTED = "#6E6A62", LINE = "#E4DFD5";
  let meta, charts = {};

  const base = {
    textStyle: { fontFamily: "Microsoft YaHei, Noto Sans SC, sans-serif", color: INK },
    animationDuration: 380,
  };
  const axisCommon = {
    axisLine: { lineStyle: { color: LINE } },
    axisTick: { show: false },
    axisLabel: { color: MUTED, fontSize: 10 },
    splitLine: { lineStyle: { color: "#F0ECE4" } },
  };

  function ensure(id) {
    if (!charts[id]) charts[id] = echarts.init(document.getElementById(id), null, { renderer: "canvas" });
    return charts[id];
  }

  function targetRow(fac, district) {
    const key = district === "全部" ? "四区合计" : district;
    return fac.rows.find((r) => r.district === key) || fac.rows[fac.rows.length - 1];
  }

  function coverageOption() {
    const st = window.Dashboard.state;
    const facs = meta.coverage;
    const cats = facs.map((f) => `${f.facility}\n${f.radius} m`);
    const series = ["A", "B", "C"].map((k) => {
      const on = st.caliber === k;
      return {
        name: { A: "A 行政面积", B: "B 活跃网格", C: "C 人口加权" }[k],
        type: "bar",
        barWidth: 7,
        itemStyle: { color: CAL[k], opacity: on ? 1 : 0.55, borderRadius: [2, 2, 0, 0] },
        label: on
          ? { show: true, position: "top", fontSize: 9, color: "#3A362F", formatter: (p) => Number(p.value).toFixed(1) }
          : { show: false },
        data: facs.map((f) => targetRow(f, st.district)[k]),
      };
    });
    return {
      ...base,
      grid: { left: 40, right: 12, top: 30, bottom: 30 },
      tooltip: {
        trigger: "axis", axisPointer: { type: "shadow" },
        formatter: (ps) => `${ps[0].name.replace("\n", " ")}<br>` +
          ps.map((p) => `${p.marker}${p.seriesName}：${Number(p.value).toFixed(1)}%`).join("<br>"),
      },
      legend: { top: 0, right: 0, itemWidth: 9, itemHeight: 9, textStyle: { fontSize: 10, color: MUTED } },
      xAxis: { type: "category", data: cats, ...axisCommon, axisLabel: { fontSize: 9.5, color: MUTED, lineHeight: 12 } },
      yAxis: { type: "value", max: 100, ...axisCommon, name: "%", nameTextStyle: { fontSize: 9, color: MUTED } },
      series,
    };
  }

  function coverageNote() {
    const st = window.Dashboard.state;
    const who = st.district === "全部" ? "四区合计" : st.district;
    const txt = {
      A: "A 行政面积：分母含山地水域，系统性低估，仅作底线参考",
      B: "B 活跃网格：剔除不可建区域，仍按「地」平均",
      C: "C 人口加权：按人口落位，回答「多少人就近有设施」",
    }[st.caliber];
    return `当前口径 ${st.caliber} · ${who}｜${txt}`;
  }

  function dualOption() {
    const st = window.Dashboard.state;
    const rows = meta.blind.filter((b) => b.district !== "四区合计").sort((a, b) => a.dual_pop - b.dual_pop);
    return {
      ...base,
      grid: { left: 54, right: 48, top: 8, bottom: 22 },
      tooltip: {
        trigger: "axis", axisPointer: { type: "shadow" },
        formatter: (p) => {
          const r = rows.find((x) => x.district === p[0].name + "区");
          return `${p[0].name}<br>双缺 ${p[0].value} 万人（${r ? r.share : "—"}%）<br>点击筛选该区`;
        },
      },
      xAxis: { type: "value", ...axisCommon, name: "万人", nameTextStyle: { fontSize: 9, color: MUTED } },
      yAxis: {
        type: "category", data: rows.map((r) => r.district.replace("区", "")), ...axisCommon,
        axisLabel: { fontSize: 10.5, color: INK },
      },
      series: [{
        type: "bar", barWidth: 13, cursor: "pointer",
        itemStyle: {
          borderRadius: [0, 3, 3, 0],
          color: (p) => {
            const name = rows[p.dataIndex].district;
            return st.district === "全部" || st.district === name ? "#B4462F" : "#E9C9C1";
          },
        },
        label: { show: true, position: "right", fontSize: 9.5, color: MUTED, formatter: (p) => p.value.toFixed(1) + " 万" },
        data: rows.map((r) => r.dual_pop),
      }],
    };
  }

  const SHAP_NAME = (f) => f
    .replace(/基层医疗(\d+)m覆盖/, "基层医疗 $1m 覆盖")
    .replace(/教育(\d+)m覆盖/, "教育 $1m 覆盖")
    .replace(/商业(\d+)m覆盖/, "商业 $1m 覆盖")
    .replace(/公园(\d+)m覆盖/, "公园 $1m 覆盖")
    .replace(/3×3功能混合度/, "3×3 功能混合度")
    .replace(/距地铁距离/, "距地铁距离");

  function mixOption() {
    const st = window.Dashboard.state;
    if (st.shapTab) {
      const g = meta.shap.global_mean.slice().sort((a, b) => a.mean_abs - b.mean_abs);
      return {
        ...base,
        grid: { left: 128, right: 34, top: 8, bottom: 18 },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v) => Number(v).toFixed(3) },
        xAxis: { type: "value", ...axisCommon },
        yAxis: {
          type: "category", data: g.map((d) => SHAP_NAME(d.feature)), ...axisCommon,
          axisLabel: { fontSize: 9.5, color: INK },
        },
        series: [{
          type: "bar", barWidth: 10,
          itemStyle: {
            borderRadius: [0, 3, 3, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0,
              [{ offset: 0, color: "#CFE0EF" }, { offset: 1, color: "#2C5F8A" }]),
          },
          label: { show: true, position: "right", fontSize: 9, color: MUTED, formatter: (p) => Number(p.value).toFixed(3) },
          data: g.map((d) => d.mean_abs),
        }],
      };
    }
    let items;
    if (st.district === "全部") {
      items = meta.clusters.map((c) => ({ id: c.id, label: `${c.id} ${c.name}`, value: c.pop_wan }));
    } else {
      const row = meta.district_clusters.pop_wan[st.district] || {};
      items = meta.clusters.map((c) => {
        const key = Object.keys(row).find((k) => k.startsWith(c.id)) || "";
        return { id: c.id, label: `${c.id} ${c.name}`, value: row[key] || 0 };
      });
    }
    return {
      ...base,
      grid: { left: 118, right: 40, top: 10, bottom: 26 },
      tooltip: {
        trigger: "axis", axisPointer: { type: "shadow" },
        formatter: (p) => `${p[0].name}<br>${Number(p[0].value).toFixed(1)} 万人｜点击高亮该类网格`,
      },
      xAxis: {
        type: "value", ...axisCommon, name: "万人", nameLocation: "end", nameGap: 4,
        nameTextStyle: { fontSize: 9.5, color: MUTED },
      },
      yAxis: {
        type: "category", data: items.map((d) => d.label), ...axisCommon,
        axisLabel: { fontSize: 9.5, color: INK },
      },
      series: [{
        type: "bar", barWidth: 11, cursor: "pointer",
        itemStyle: {
          borderRadius: [0, 3, 3, 0],
          color: (p) => C[Number(items[p.dataIndex].id.replace("C", ""))] || "#999",
          opacity: (p) => (!st.cluster || st.cluster === items[p.dataIndex].id) ? 1 : 0.32,
        },
        label: { show: true, position: "right", fontSize: 9, color: MUTED, formatter: (p) => Number(p.value).toFixed(1) },
        data: items.map((d) => d.value),
      }],
    };
  }

  const ChartsPanel = {
    init(metaIn) {
      meta = metaIn;
      window.ChartsPanel = ChartsPanel;
      ensure("chart-dual").on("click", (p) => {
        const name = p.name.endsWith("区") ? p.name : p.name + "区";
        const st = window.Dashboard.state;
        window.Dashboard.setState({ district: st.district === name ? "全部" : name, cluster: null }, "chart");
      });
      ensure("chart-mix").on("click", (p) => {
        const st = window.Dashboard.state;
        if (st.shapTab) return;
        const label = String(p.name || "");
        const m = label.match(/^C(\d)/);
        if (!m) return;
        window.Dashboard.setState({ cluster: st.cluster === "C" + m[1] ? null : "C" + m[1] }, "chart");
      });
      return ChartsPanel;
    },
    render(st) {
      if (!meta) return;
      const cov = document.getElementById("cov-hint");
      if (cov) cov.textContent = st.district === "全部" ? "四区合计" : st.district;
      const note = document.getElementById("cov-note");
      if (note) note.textContent = coverageNote();
      ensure("chart-coverage").setOption(coverageOption(), true);
      ensure("chart-dual").setOption(dualOption(), true);
      ensure("chart-mix").setOption(mixOption(), true);
      const t = document.getElementById("tab-title");
      if (t) t.textContent = st.shapTab ? "SHAP 全局 Top 驱动因子" : "C1–C4 分型人口结构";
    },
    resize() { Object.values(charts).forEach((c) => c.resize()); },
  };

  window.ChartsPanel = ChartsPanel;
  window.addEventListener("resize", () => ChartsPanel.resize());
})();
