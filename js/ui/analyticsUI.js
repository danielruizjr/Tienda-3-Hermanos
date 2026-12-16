import { computeLogisticsAnalytics } from "../analytics/kpiEngine.js";
import { formatQty } from "./skuUI.js";

let demandaChartInstance = null;
let abcChartInstance = null;
let canalChartInstance = null;

const filterState = {
  filterDay: "",
  filterWeek: "",
  filterMonth: "",
  filterYear: "",
  startDate: "",
  endDate: ""
};

function destroyCharts() {
  if (demandaChartInstance) {
    demandaChartInstance.destroy();
    demandaChartInstance = null;
  }
  if (abcChartInstance) {
    abcChartInstance.destroy();
    abcChartInstance = null;
  }
  if (canalChartInstance) {
    canalChartInstance.destroy();
    canalChartInstance = null;
  }
}

function kpiCard(title, value, subtitle, formula, accentClass = "text-stone-900") {
  return `
    <div class="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-2.5">
      <div>
        <div class="text-xs font-medium text-stone-500">${title}</div>
        <div class="text-xl font-bold ${accentClass} mt-1 tabular-nums">${value}</div>
        <div class="text-[11px] text-stone-500 mt-0.5">${subtitle}</div>
      </div>
      <div class="pt-2 border-t border-stone-100">
        <span class="block text-[10px] font-mono text-stone-500 bg-stone-50 px-2 py-1 rounded-lg border border-stone-200/60">
          ${formula}
        </span>
      </div>
    </div>
  `;
}

export function renderAnalyticsView(productos, movimientos) {
  const container = document.getElementById("view-analytics");
  if (!container) return;

  const data = computeLogisticsAnalytics(productos, movimientos, filterState);
  const { kpis, series, skuRows } = data;

  const availableDays = [...new Set(
    movimientos
      .map((m) => {
        const d = new Date(m.fecha_movimiento);
        if (Number.isNaN(d.getTime())) return null;
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })
      .filter(Boolean)
  )].sort();

  const availableWeeks = [...new Set(
    movimientos
      .map((m) => {
        const d = new Date(m.fecha_movimiento);
        if (Number.isNaN(d.getTime())) return null;
        const oneJan = new Date(d.getFullYear(), 0, 1);
        const w = Math.ceil((Math.floor((d - oneJan) / 86400000) + oneJan.getDay() + 1) / 7);
        return `${d.getFullYear()}-W${String(w).padStart(2, "0")}`;
      })
      .filter(Boolean)
  )].sort();

  const availableMonths = [...new Set(availableDays.map((d) => d.slice(0, 7)))].sort();
  const availableYears = [...new Set(availableDays.map((d) => d.slice(0, 4)))].sort();

  container.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <button type="button" class="btn-back-dashboard inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 shadow-sm transition cursor-pointer">
        ← Dashboard
      </button>
      <span class="text-xs text-stone-500">Ventana analizada: <strong class="text-stone-800">${kpis.diasAnalizados} día(s)</strong></span>
    </div>

    <!-- BARRA DE FILTROS DINÁMICOS -->
    <div class="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-sm">
      <div class="flex flex-wrap items-end gap-3">
        <div>
          <label class="block text-[11px] font-medium text-stone-500 mb-1">Día</label>
          <select id="ana-filter-day" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800">
            <option value="">Todos los días</option>
            ${availableDays.map((d) => `<option value="${d}" ${filterState.filterDay === d ? "selected" : ""}>${d}</option>`).join("")}
          </select>
        </div>

        <div>
          <label class="block text-[11px] font-medium text-stone-500 mb-1">Semana</label>
          <select id="ana-filter-week" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800">
            <option value="">Todas las semanas</option>
            ${availableWeeks.map((w) => `<option value="${w}" ${filterState.filterWeek === w ? "selected" : ""}>${w}</option>`).join("")}
          </select>
        </div>

        <div>
          <label class="block text-[11px] font-medium text-stone-500 mb-1">Mes</label>
          <select id="ana-filter-month" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800">
            <option value="">Todos los meses</option>
            ${availableMonths.map((m) => `<option value="${m}" ${filterState.filterMonth === m ? "selected" : ""}>${m}</option>`).join("")}
          </select>
        </div>

        <div>
          <label class="block text-[11px] font-medium text-stone-500 mb-1">Año</label>
          <select id="ana-filter-year" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800">
            <option value="">Todos los años</option>
            ${availableYears.map((y) => `<option value="${y}" ${filterState.filterYear === y ? "selected" : ""}>${y}</option>`).join("")}
          </select>
        </div>

        <div>
          <label class="block text-[11px] font-medium text-stone-500 mb-1">Desde</label>
          <input id="ana-filter-desde" type="date" value="${filterState.startDate}" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800" />
        </div>

        <div>
          <label class="block text-[11px] font-medium text-stone-500 mb-1">Hasta</label>
          <input id="ana-filter-hasta" type="date" value="${filterState.endDate}" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800" />
        </div>

        <button id="ana-reset-filters" type="button" class="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-medium cursor-pointer transition">
          Limpiar filtros
        </button>
      </div>
    </div>

    <!-- BLOQUE 1: KPIs LOGÍSTICOS -->
    <div class="space-y-3">
      <div>
        <h2 class="text-lg font-bold text-stone-900">1. Indicadores Logísticos Clave</h2>
        <p class="text-xs text-stone-500">Rotación, cobertura, nivel de servicio y valorización de existencias de Tienda 3 Hermanos.</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        ${kpiCard(
          "Rotación de Inventario",
          `${kpis.rotacionPeriodo.toFixed(2)}x`,
          `Anualizada est.: ${kpis.rotacionAnualizada.toFixed(1)}x / año`,
          "Fórmula: COGS / Inventario Promedio",
          "text-stone-900"
        )}
        ${kpiCard(
          "Cobertura de Inventario",
          `${kpis.coberturaDiasGlobal.toFixed(1)} días`,
          `Demanda base prom.: ${kpis.demandaPromedioDiariaBase.toFixed(2)} / día`,
          "Fórmula: Stock Valorizado / Consumo Diario ($)",
          "text-teal-800"
        )}
        ${kpiCard(
          "Nivel de Servicio Operativo",
          `${kpis.nivelServicioPct.toFixed(1)}%`,
          `${kpis.skusEnQuiebre} quiebres · ${kpis.skusEnAlerta} en alerta`,
          "Fórmula: ((SKUs - Quiebres) / Total SKUs) × 100",
          "text-sky-800"
        )}
        ${kpiCard(
          "Valor Total Inventario (Costo)",
          `$${kpis.valorInventarioCosto.toFixed(2)}`,
          `Utilidad potencial en stock: $${kpis.utilidadPotencialStock$.toFixed(2)}`,
          "Fórmula: Σ (Stock Actual × Costo Unitario)",
          "text-amber-800"
        )}
      </div>
    </div>

    <!-- BLOQUE 2: KPIs FINANCIEROS -->
    <div class="space-y-3">
      <div>
        <h2 class="text-lg font-bold text-stone-900">2. Desempeño Monetario, Márgenes y Canales</h2>
        <p class="text-xs text-stone-500">Ventas y márgenes del rango filtrado, comparando unidad base frente a unidad de manipulación.</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        ${kpiCard(
          "Ventas Totales",
          `$${kpis.totalVentas$.toFixed(2)}`,
          `Base: $${kpis.totalVentasDetalle$.toFixed(2)} · Manip.: $${kpis.totalVentasManip$.toFixed(2)}`,
          "Fórmula: Σ (Cant. Operada × Precio Aplicado)",
          "text-stone-900"
        )}
        ${kpiCard(
          "Margen Bruto Realizado",
          `$${kpis.margenBrutoRealizado$.toFixed(2)} (${kpis.margenBrutoPct.toFixed(1)}%)`,
          `Costo de ventas (COGS): $${kpis.totalCogs$.toFixed(2)}`,
          "Fórmula: Ventas ($) − Costo de Ventas ($)",
          "text-teal-800"
        )}
        ${kpiCard(
          "GMROI (Retorno en Inventario)",
          `$${kpis.gmroi.toFixed(2)}`,
          `Compras registradas: $${kpis.totalCompras$.toFixed(2)}`,
          "Fórmula: Margen Bruto ($) / Inv. Promedio ($)",
          "text-amber-800"
        )}
        ${kpiCard(
          "Ticket Promedio por Egreso",
          `$${kpis.ticketPromedioEgreso$.toFixed(2)}`,
          `Venta diaria promedio: $${kpis.ventaPromedioDiaria$.toFixed(2)}/día`,
          "Fórmula: Ventas Totales ($) / N° Egresos",
          "text-sky-800"
        )}
      </div>
    </div>

    <!-- BLOQUE 3: GRÁFICOS -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-8 bg-white border border-stone-200/90 rounded-2xl p-6 shadow-sm space-y-4">
        <div>
          <h3 class="text-base font-bold text-stone-900">Comportamiento de Ventas y Compras ($)</h3>
          <p class="text-xs text-stone-500">Flujo monetario según los filtros activos.</p>
        </div>
        <div class="h-72">
          <canvas id="chart-demanda-pronostico"></canvas>
        </div>
      </div>

      <div class="lg:col-span-4 bg-white border border-stone-200/90 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-4">
        <div>
          <h3 class="text-base font-bold text-stone-900">Clasificación ABC (Pareto Ventas)</h3>
          <p class="text-xs text-stone-500 mt-0.5">
            Clase A (≤80%): <strong>${kpis.countA}</strong> · Clase B (80–95%): <strong>${kpis.countB}</strong> · Clase C: <strong>${kpis.countC}</strong>
          </p>
        </div>
        <div class="h-52">
          <canvas id="chart-abc"></canvas>
        </div>
        <div class="h-28">
          <canvas id="chart-canal"></canvas>
        </div>
      </div>
    </div>

    <!-- BLOQUE 4: STOCK DE SEGURIDAD ANALÍTICO, ROP Y ABC -->
    <div class="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-sm space-y-4">
      <div>
        <h3 class="text-base font-bold text-stone-900">Stock de Seguridad Analítico, Punto de Reorden (ROP) y Pareto ABC</h3>
        <p class="text-xs text-stone-500">
          Stock de Seguridad calculado analíticamente según variabilidad de demanda y Lead Time · ROP = (Demanda Diaria × Lead Time) + Stock de Seguridad.
        </p>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-stone-200 text-stone-500 uppercase tracking-wider">
              <th class="py-3 px-3">ABC</th>
              <th class="py-3 px-3">SKU</th>
              <th class="py-3 px-3">Producto</th>
              <th class="py-3 px-3 text-right">Stock Actual</th>
              <th class="py-3 px-3 text-right">Dem. Diaria</th>
              <th class="py-3 px-3 text-right">LT (días)</th>
              <th class="py-3 px-3 text-right">Stock Seg. Calc.</th>
              <th class="py-3 px-3 text-right">ROP</th>
              <th class="py-3 px-3 text-right">Ventas ($)</th>
              <th class="py-3 px-3 text-right">Margen ($)</th>
              <th class="py-3 px-3 text-right">Acum. %</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-stone-100 text-stone-700 tabular-nums">
            ${skuRows
              .map((r) => {
                const abcBadge =
                  r.clasificacionABC === "A"
                    ? "bg-amber-100 text-amber-900 border-amber-300"
                    : r.clasificacionABC === "B"
                    ? "bg-sky-50 text-sky-800 border-sky-200"
                    : "bg-stone-100 text-stone-700 border-stone-200";
                const necesitaPedido = r.stock_actual <= r.rop;
                return `
                  <tr class="hover:bg-stone-50 transition">
                    <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold border ${abcBadge}">${r.clasificacionABC}</span></td>
                    <td class="py-2.5 px-3 font-mono font-semibold text-stone-900">${r.codigo_sku}</td>
                    <td class="py-2.5 px-3 font-medium text-stone-900">${r.nombre}</td>
                    <td class="py-2.5 px-3 text-right font-semibold ${necesitaPedido ? "text-rose-700" : "text-stone-900"}">${formatQty(r.stock_actual, r.unidad_medida)}</td>
                    <td class="py-2.5 px-3 text-right">${r.demDiaria.toFixed(2)}</td>
                    <td class="py-2.5 px-3 text-right">${r.leadTime}</td>
                    <td class="py-2.5 px-3 text-right text-amber-800 font-medium">${formatQty(r.stockSeguridad)}</td>
                    <td class="py-2.5 px-3 text-right font-bold text-teal-800">${formatQty(r.rop)}</td>
                    <td class="py-2.5 px-3 text-right font-semibold text-stone-900">$${r.ingresosVenta$.toFixed(2)}</td>
                    <td class="py-2.5 px-3 text-right text-teal-800">$${r.margenSku$.toFixed(2)}</td>
                    <td class="py-2.5 px-3 text-right text-stone-500">${r.acumuladoPct.toFixed(1)}%</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll(".btn-back-dashboard").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("view-analytics")?.classList.add("hidden");
      document.getElementById("dashboard-view")?.classList.remove("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  const bindFilter = (id, key) => {
    document.getElementById(id)?.addEventListener("change", (e) => {
      filterState[key] = e.target.value;
      renderAnalyticsView(productos, movimientos);
    });
  };

  bindFilter("ana-filter-day", "filterDay");
  bindFilter("ana-filter-week", "filterWeek");
  bindFilter("ana-filter-month", "filterMonth");
  bindFilter("ana-filter-year", "filterYear");
  bindFilter("ana-filter-desde", "startDate");
  bindFilter("ana-filter-hasta", "endDate");

  document.getElementById("ana-reset-filters")?.addEventListener("click", () => {
    filterState.filterDay = "";
    filterState.filterWeek = "";
    filterState.filterMonth = "";
    filterState.filterYear = "";
    filterState.startDate = "";
    filterState.endDate = "";
    renderAnalyticsView(productos, movimientos);
  });

  destroyCharts();

  const ctxDemanda = document.getElementById("chart-demanda-pronostico")?.getContext("2d");
  if (ctxDemanda && typeof Chart !== "undefined") {
    demandaChartInstance = new Chart(ctxDemanda, {
      type: "line",
      data: {
        labels: series.serieLabels,
        datasets: [
          {
            label: "Ventas ($)",
            data: series.serieVentas$,
            borderColor: "#b45309",
            backgroundColor: "rgba(180, 83, 9, 0.12)",
            borderWidth: 2.5,
            tension: 0.25,
            fill: true
          },
          {
            label: "Compras ($)",
            data: series.serieCompras$,
            borderColor: "#0f766e",
            backgroundColor: "rgba(15, 118, 110, 0.08)",
            borderWidth: 2,
            tension: 0.25,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "top" } }
      }
    });
  }

  const ctxAbc = document.getElementById("chart-abc")?.getContext("2d");
  if (ctxAbc && typeof Chart !== "undefined") {
    abcChartInstance = new Chart(ctxAbc, {
      type: "doughnut",
      data: {
        labels: ["Clase A", "Clase B", "Clase C"],
        datasets: [
          {
            data: [kpis.countA, kpis.countB, kpis.countC],
            backgroundColor: ["#d97706", "#0284c7", "#a8a29e"],
            borderWidth: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "right" } }
      }
    });
  }

  const ctxCanal = document.getElementById("chart-canal")?.getContext("2d");
  if (ctxCanal && typeof Chart !== "undefined") {
    canalChartInstance = new Chart(ctxCanal, {
      type: "bar",
      data: {
        labels: ["Venta Base", "Manipulación"],
        datasets: [
          {
            label: "Ventas ($)",
            data: [kpis.totalVentasDetalle$, kpis.totalVentasManip$],
            backgroundColor: ["#0f766e", "#b45309"],
            borderRadius: 6
          }
        ]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } }
      }
    });
  }
}
