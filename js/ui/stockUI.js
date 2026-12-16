import { formatQty } from "./skuUI.js";
import { desglosarManipulacion } from "./movUI.js";

export function getEstadoStock(producto) {
  const actual = Number(producto.stock_actual || 0);
  const minimo = Number(producto.stock_minimo || 0);
  if (actual <= 0) return "QUIEBRE";
  if (actual <= minimo) return "BAJO";
  return "OPTIMO";
}

export function renderStockView(productos, movimientos) {
  const tbody = document.getElementById("stock-table-body");
  if (!tbody) return;

  const estadoFilter = document.getElementById("stock-filter-estado")?.value || "";
  const searchFilter = (document.getElementById("stock-filter-search")?.value || "").toLowerCase().trim();

  const totalsBySku = new Map();
  for (const m of movimientos) {
    const entry = totalsBySku.get(m.producto_id) || { ingresos: 0, egresos: 0 };
    if (m.tipo === "INGRESO") entry.ingresos += Number(m.cantidad_base || 0);
    if (m.tipo === "EGRESO") entry.egresos += Number(m.cantidad_base || 0);
    totalsBySku.set(m.producto_id, entry);
  }

  let totalCosto = 0;
  let totalPvp = 0;
  let countBajo = 0;
  let countQuiebre = 0;

  const enriched = productos.map((p) => {
    const actual = Number(p.stock_actual || 0);
    const valCosto = actual * Number(p.costo_unitario || 0);
    const valPvp = actual * Number(p.precio_venta_unidad || 0);
    const estado = getEstadoStock(p);
    const tot = totalsBySku.get(p.id) || { ingresos: 0, egresos: 0 };

    totalCosto += valCosto;
    totalPvp += valPvp;
    if (estado === "BAJO") countBajo++;
    if (estado === "QUIEBRE") countQuiebre++;

    return {
      ...p,
      estado,
      valCosto,
      valPvp,
      totalIngresos: Number(tot.ingresos.toFixed(4)),
      totalEgresos: Number(tot.egresos.toFixed(4))
    };
  });

  const kpiCosto = document.getElementById("stock-kpi-costo");
  const kpiPvp = document.getElementById("stock-kpi-pvp");
  const kpiBajo = document.getElementById("stock-kpi-bajo");
  const kpiQuiebre = document.getElementById("stock-kpi-quiebre");
  const dashAlertas = document.getElementById("dash-alertas-stock");
  const dashValor = document.getElementById("dash-valor-inv");

  if (kpiCosto) kpiCosto.textContent = `$${totalCosto.toFixed(2)}`;
  if (kpiPvp) kpiPvp.textContent = `$${totalPvp.toFixed(2)}`;
  if (kpiBajo) kpiBajo.textContent = String(countBajo);
  if (kpiQuiebre) kpiQuiebre.textContent = String(countQuiebre);
  if (dashAlertas) dashAlertas.textContent = `${countBajo + countQuiebre} (${countQuiebre} quiebre)`;
  if (dashValor) dashValor.textContent = `$${totalCosto.toFixed(2)}`;

  const filtered = enriched.filter((item) => {
    const matchEstado = !estadoFilter || item.estado === estadoFilter;
    const matchSearch =
      !searchFilter ||
      (item.codigo_sku || "").toLowerCase().includes(searchFilter) ||
      (item.nombre || "").toLowerCase().includes(searchFilter);
    return matchEstado && matchSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="py-6 text-center text-stone-400">No hay productos que coincidan con el filtro.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const badge =
        item.estado === "QUIEBRE"
          ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">Quiebre</span>`
          : item.estado === "BAJO"
          ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">Stock Bajo</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">Óptimo</span>`;

      return `
        <tr class="hover:bg-stone-50 transition tabular-nums">
          <td class="py-2.5 px-3">${badge}</td>
          <td class="py-2.5 px-3 font-mono font-semibold text-stone-900">${item.codigo_sku}</td>
          <td class="py-2.5 px-3 font-medium text-stone-900">${item.nombre}</td>
          <td class="py-2.5 px-3 text-right text-stone-500">${formatQty(item.stock_inicial)}</td>
          <td class="py-2.5 px-3 text-right text-teal-800">+${formatQty(item.totalIngresos)}</td>
          <td class="py-2.5 px-3 text-right text-amber-800">-${formatQty(item.totalEgresos)}</td>
          <td class="py-2.5 px-3 text-right font-bold text-stone-900">${formatQty(item.stock_actual, item.unidad_medida)}</td>
          <td class="py-2.5 px-3 text-stone-600">${desglosarManipulacion(item.stock_actual, item.factor_conversion, item.unidad_medida, item.unidad_manipulacion)}</td>
          <td class="py-2.5 px-3 text-right">$${item.valCosto.toFixed(2)}</td>
          <td class="py-2.5 px-3 text-right text-sky-800 font-medium">$${item.valPvp.toFixed(2)}</td>
        </tr>
      `;
    })
    .join("");
}