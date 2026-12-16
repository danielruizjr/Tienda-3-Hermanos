import { computeLogisticsAnalytics, resolvePeriodRange } from "../analytics/kpiEngine.js";
import { formatQty } from "./skuUI.js";

let demandaChartInstance = null;
let abcChartInstance = null;
let canalChartInstance = null;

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

  const periodType = document.getElementById("ana-period-type")?.value || "SEMANA";
  const refDate = document.getElementById("ana-ref-date")?.value || "2026-12-13";
  const customStart = document.getElementById("ana-desde")?.value || "2026-11-30";
  const customEnd = document.getElementById("ana-hasta")?.value || "2026-12-13";

  const { startDate, endDate } = resolvePeriodRange(periodType, refDate, customStart, customEnd);
  const windowN = periodType === "DIA" ? 1 : periodType === "SEMANA" ? 3 : 5;
  const alpha = periodType === "DIA" ? 0.5 : 0.3;

  const data = computeLogisticsAnalytics(productos, movimientos, {
    windowN,
    alpha,
    startDate,
    endDate
  });

  const { kpis, series, skuRows, range } = data;

  container.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-200/90 rounded-2xl p-4 shadow-sm">
      <button type="button" class="btn-back-dashboard inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-50 hover:bg-stone-100 text-stone-700 border border-stone-200 transition cursor-pointer">
        ← Dashboard
      </button>

      <div class="flex flex-wrap items-center gap-2 text-xs">
        <label for="ana-period-type" class="text-stone-500 font-medium">Vista:</label>
        <select id="ana-period-type" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-800 font-medium">
          <option value="DIA" ${periodType === "DIA" ? "selected" : ""}>Día</option>
          <option value="SEMANA" ${periodType === "SEMANA" ? "selected" : ""}>Semana</option>
          <option value="MES" ${periodType === "MES" ? "selected" : ""}>Mes</option>
          <option value="ANO" ${periodType === "ANO" ? "selected" : ""}>Año</option>
          <option value="RANGO" ${periodType === "RANGO" ? "selected" : ""}>Rango Desde – Hasta</option>
        </select>

        <div id="ana-ref-wrap" class="${periodType === "RANGO" ? "hidden" : "flex"} items-center gap-1.5">
          <span class="text-stone-500">Referencia:</span>
          <input id="ana-ref-date" type="date" value="${refDate}" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-800" />
        </div>

        <div id="ana-range-wrap" class="${periodType === "RANGO" ? "flex" : "hidden"} items-center gap-1.5">
          <span class="text-stone-500">Desde:</span>
          <input id="ana-desde" type="date" value="${customStart}" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-800" />
          <span class="text-stone-500">Hasta:</span>
          <input id="ana-hasta" type="date" value="${customEnd}" class="px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-800" />
        </div>

        <span class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-mono">
          ${range.startDate} → ${range.endDate} (${range.numDays}d)
        </span>
      </div>
    </div>

    <!-- BLOQUE 1: KPIs LOGÍSTICOS PRINCIPALES -->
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
          `Demanda base prom.: ${kpis.demandaPromedioDiariaBase.toFixed(2)} unid/lb por día`,
          "Fórmula: Stock Valorizado / Consumo Diario ($)",
          "text-teal-800"
        )}
        ${kpiCard(
          "Nivel de Servicio Operativo",
          `${kpis.nivelServicioPct.toFixed(1)}%`,
          `${kpis.skusEnQuiebre} quiebres · ${kpis.skusEnAlerta} bajo stock seguridad`,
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

    <!-- BLOQUE 2: KPIs FINANCIEROS Y COMERCIALES -->
    <div class="space-y-3">
      <div>
        <h2 class="text-lg font-bold text-stone-900">2. Desempeño Monetario, Márgenes y Canales</h2>
        <p class="text-xs text-stone-500">Comparativa entre venta base (unidad/lb) y venta por unidad de manipulación (paca, caja, quintal, cubeta, kg).</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        ${kpiCard(
          "Ventas Totales del Período",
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

    <!-- BLOQUE 3: PRONÓSTICOS Y GRÁFICOS -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="lg:col-span-8 bg-white border border-stone-200/90 rounded-2xl p-6 shadow-sm space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-bold text-stone-900">Evolución de Ventas ($) vs. Pronósticos (PMS y SES)</h3>
            <p class="text-xs text-stone-500">Comportamiento dinámico según el filtro de período seleccionado.</p>
          </div>
          <div class="flex gap-3 text-xs tabular-nums">
            <span class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
              Próx. PMS: <strong>$${kpis.pronosticoSiguienteDiaPMS.toFixed(2)}</strong>
            </span>
            <span class="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-900 border border-teal-200">
              Próx. SES: <strong>$${kpis.pronosticoSiguienteDiaSES.toFixed(2)}</strong>
            </span>
          </div>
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

    <!-- BLOQUE 4: STOCK DE SEGURIDAD, ROP Y ABC -->
    <div class="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-sm space-y-4">
      <div>
        <h3 class="text-base font-bold text-stone-900">Stock de Seguridad Calculado, Punto de Reorden (ROP) y Pareto ABC</h3>
        <p class="text-xs text-stone-500">
          Stock de Seguridad = 1.65 × √Demanda Diaria × √Lead Time · ROP = (Demanda Diaria × Lead Time) + Stock de Seguridad.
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
              <th class="py-3 px-3 text-right">Stock Seg.</th>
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
                    <td class="py-2.5 px-3 text-right font-semibold text-amber-900">${formatQty(r.stockSeguridad)}</td>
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

  ["ana-period-type", "ana-ref-date", "ana-desde", "ana-hasta"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => renderAnalyticsView(productos, movimientos));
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
            label: `PMS (n=${windowN})`,
            data: series.pmsSerie,
            borderColor: "#0f766e",
            borderDash: [5, 5],
            borderWidth: 2,
            tension: 0.2,
            fill: false
          },
          {
            label: `SES (α=${alpha})`,
            data: series.sesSerie,
            borderColor: "#0369a1",
            borderWidth: 2,
            tension: 0.2,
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
