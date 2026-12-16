import { formatQty } from "./skuUI.js";
import { desglosarManipulacion } from "./movUI.js";

const PAGE_SIZE_STOCK = 30;

export function getEstadoStock(producto) {
  const actual = Number(producto.stock_actual || 0);
  const minimo = Number(producto.stock_minimo || 0);
  if (actual <= 0) return "QUIEBRE";
  if (actual <= minimo) return "BAJO";
  return "OPTIMO";
}

export function renderStockView(productos, movimientos, currentPage = 1, onPageChange) {
  const tbody = document.getElementById("stock-table-body");
  const pagContainer = document.getElementById("stock-pagination");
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

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE_STOCK));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE_STOCK;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE_STOCK);

  if (!pageItems.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="py-6 text-center text-stone-400">No hay productos que coincidan con el filtro.</td></tr>`;
  } else {
    tbody.innerHTML = pageItems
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

  if (pagContainer) {
    pagContainer.innerHTML = `
      <div>Mostrando ${filtered.length ? startIdx + 1 : 0}–${Math.min(startIdx + PAGE_SIZE_STOCK, filtered.length)} de ${filtered.length} SKUs (máx. 30 por hoja)</div>
      <div class="flex items-center gap-2">
        <button type="button" data-page="${safePage - 1}" ${safePage <= 1 ? "disabled" : ""} class="stock-page-btn px-3 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 cursor-pointer">Anterior</button>
        <span class="px-2 font-medium text-stone-800">Hoja ${safePage} de ${totalPages}</span>
        <button type="button" data-page="${safePage + 1}" ${safePage >= totalPages ? "disabled" : ""} class="stock-page-btn px-3 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 cursor-pointer">Siguiente</button>
      </div>
    `;

    pagContainer.querySelectorAll(".stock-page-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextP = parseInt(btn.dataset.page, 10);
        if (nextP >= 1 && nextP <= totalPages && typeof onPageChange === "function") {
          onPageChange(nextP);
        }
      });
    });
  }
}
