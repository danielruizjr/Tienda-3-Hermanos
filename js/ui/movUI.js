import { formatQty } from "./skuUI.js";

const PAGE_SIZE_MOV = 30;

export function desglosarManipulacion(stockBase, factor, umed, unidManip) {
  const stock = Number(stockBase || 0);
  const f = Number(factor || 1);
  if (f <= 0) return formatQty(stock, umed);

  if (umed === "lb" || !Number.isInteger(f)) {
    const equivManip = stock / f;
    return `${equivManip.toFixed(2)} ${unidManip} (${formatQty(stock, umed)})`;
  }

  const enteros = Math.floor(stock / f);
  const resto = Number((stock % f).toFixed(4));
  return resto > 0
    ? `${enteros} ${unidManip} + ${formatQty(resto, umed)}`
    : `${enteros} ${unidManip}`;
}

export function renderSkuSuggestions(productos, query) {
  const box = document.getElementById("mov-sku-suggestions");
  if (!box) return;

  const q = (query || "").toLowerCase().trim();
  if (!q) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  const matches = productos
    .filter(
      (p) =>
        (p.codigo_sku || "").toLowerCase().includes(q) ||
        (p.nombre || "").toLowerCase().includes(q)
    )
    .slice(0, 12);

  if (!matches.length) {
    box.innerHTML = `<div class="px-3 py-2.5 text-xs text-stone-400">Sin coincidencias para "${query}".</div>`;
    box.classList.remove("hidden");
    return;
  }

  box.innerHTML = matches
    .map(
      (p) => `
      <button type="button" data-pick-id="${p.id}" class="mov-sku-option w-full text-left px-3 py-2 hover:bg-amber-50 transition flex items-center justify-between gap-2 cursor-pointer">
        <span class="text-xs text-stone-800"><strong class="font-mono text-amber-900">${p.codigo_sku}</strong> — ${p.nombre}</span>
        <span class="text-[11px] text-stone-400 shrink-0">${p.unidad_medida} / ${p.unidad_manipulacion}</span>
      </button>
    `
    )
    .join("");

  box.classList.remove("hidden");
}

export function updateMovRealtimePanel(productos) {
  const skuId = document.getElementById("mov-sku-id")?.value || "";
  const tipo = document.getElementById("mov-tipo")?.value || "EGRESO";
  const modo = document.getElementById("mov-unidad-modo")?.value || "INDIVIDUAL";
  const cantRaw = parseFloat(document.getElementById("mov-cantidad")?.value);
  const cant = Number.isFinite(cantRaw) && cantRaw > 0 ? cantRaw : 0;

  const p = productos.find((item) => item.id === skuId);
  const warningEl = document.getElementById("mov-stock-warning");
  const submitBtn = document.getElementById("btn-submit-mov");

  if (!p) {
    document.getElementById("mov-rt-sku").textContent = "---";
    document.getElementById("mov-rt-stock-base").textContent = "0";
    document.getElementById("mov-rt-stock-manip").textContent = "Equivalente: ---";
    document.getElementById("mov-calc-base").textContent = "0";
    document.getElementById("mov-calc-monto").textContent = "$0.00";
    warningEl?.classList.add("hidden");
    if (submitBtn) submitBtn.disabled = false;
    return;
  }

  const modoSelect = document.getElementById("mov-unidad-modo");
  if (modoSelect && modoSelect.options.length >= 2) {
    modoSelect.options[0].text = `Unidad Base (${p.unidad_medida})`;
    modoSelect.options[1].text = `Unidad Manipulación (${p.unidad_manipulacion} · ${formatQty(p.factor_conversion)} ${p.unidad_medida})`;
  }

  const stockActual = Number(p.stock_actual || 0);
  const factor = Number(p.factor_conversion || 1);
  const cantidadBase = modo === "MANIPULACION" ? cant * factor : cant;

  const precioUnit =
    tipo === "EGRESO"
      ? modo === "MANIPULACION"
        ? Number(p.precio_venta_manipulacion || 0)
        : Number(p.precio_venta_unidad || 0)
      : Number(p.costo_unitario || 0);

  const monto = cant * precioUnit;

  document.getElementById("mov-rt-sku").textContent = `${p.codigo_sku} · ${p.unidad_manipulacion}`;
  document.getElementById("mov-rt-stock-base").textContent = formatQty(stockActual, p.unidad_medida);
  document.getElementById("mov-rt-stock-manip").textContent =
    `Manipulación: ${desglosarManipulacion(stockActual, factor, p.unidad_medida, p.unidad_manipulacion)}`;
  document.getElementById("mov-calc-base").textContent = formatQty(cantidadBase, p.unidad_medida);
  document.getElementById("mov-calc-monto").textContent = `$${monto.toFixed(2)}`;

  const excedeStock = tipo === "EGRESO" && cantidadBase > stockActual;
  warningEl?.classList.toggle("hidden", !excedeStock);
  if (submitBtn) submitBtn.disabled = excedeStock;
}

export function renderMovimientosTable(movimientos, currentPage = 1, onPageChange) {
  const tbody = document.getElementById("mov-table-body");
  const pagContainer = document.getElementById("mov-pagination");
  if (!tbody) return;

  const tipoFilter = document.getElementById("mov-filter-tipo")?.value || "";
  const searchFilter = (document.getElementById("mov-filter-search")?.value || "").toLowerCase().trim();
  const desdeFilter = document.getElementById("mov-filter-desde")?.value || "";
  const hastaFilter = document.getElementById("mov-filter-hasta")?.value || "";

  const filtered = movimientos.filter((m) => {
    const matchTipo = !tipoFilter || m.tipo === tipoFilter;
    const skuCode = m.productos?.codigo_sku || "";
    const skuName = m.productos?.nombre || "";
    const matchSearch =
      !searchFilter ||
      skuCode.toLowerCase().includes(searchFilter) ||
      skuName.toLowerCase().includes(searchFilter);

    const d = new Date(m.fecha_movimiento);
    const dayStr = Number.isNaN(d.getTime())
      ? ""
      : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    const matchDesde = !desdeFilter || (dayStr && dayStr >= desdeFilter);
    const matchHasta = !hastaFilter || (dayStr && dayStr <= hastaFilter);

    return matchTipo && matchSearch && matchDesde && matchHasta;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE_MOV));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE_MOV;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE_MOV);

  if (!pageItems.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-stone-400">No hay movimientos registrados con los filtros actuales.</td></tr>`;
  } else {
    tbody.innerHTML = pageItems
      .map((m) => {
        const isIngreso = m.tipo === "INGRESO";
        const badgeClass = isIngreso
          ? "bg-teal-50 text-teal-800 border-teal-200"
          : "bg-amber-50 text-amber-800 border-amber-200";
        const umed = m.productos?.unidad_medida || "";
        const unidadMostrada =
          m.unidad_operada === "MANIPULACION"
            ? m.productos?.unidad_manipulacion || "MANIP"
            : umed;

        const fechaObj = new Date(m.fecha_movimiento);
        const fechaFmt = Number.isNaN(fechaObj.getTime())
          ? m.fecha_movimiento
          : fechaObj.toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit", year: "numeric" });

        return `
          <tr class="hover:bg-stone-50 transition tabular-nums">
            <td class="py-2.5 px-3 text-stone-600 whitespace-nowrap">${fechaFmt}</td>
            <td class="py-2.5 px-3">
              <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}">${m.tipo}</span>
            </td>
            <td class="py-2.5 px-3">
              <span class="font-mono text-stone-900 font-semibold">${m.productos?.codigo_sku || "---"}</span>
              <span class="text-stone-600 ml-1">${m.productos?.nombre || ""}</span>
            </td>
            <td class="py-2.5 px-3 text-right font-semibold text-stone-900">${formatQty(m.cantidad_operada, unidadMostrada)}</td>
            <td class="py-2.5 px-3 text-right text-stone-600">${formatQty(m.cantidad_base, umed)}</td>
            <td class="py-2.5 px-3 text-right font-semibold ${isIngreso ? "text-teal-800" : "text-stone-900"}">$${Number(m.valor_total_movimiento || 0).toFixed(2)}</td>
          </tr>
        `;
      })
      .join("");
  }

  if (pagContainer) {
    pagContainer.innerHTML = `
      <div>Mostrando ${filtered.length ? startIdx + 1 : 0}–${Math.min(startIdx + PAGE_SIZE_MOV, filtered.length)} de ${filtered.length} registros (máx. 30 por hoja)</div>
      <div class="flex items-center gap-2">
        <button type="button" data-page="${safePage - 1}" ${safePage <= 1 ? "disabled" : ""} class="mov-page-btn px-3 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 cursor-pointer">Anterior</button>
        <span class="px-2 font-medium text-stone-800">Hoja ${safePage} de ${totalPages}</span>
        <button type="button" data-page="${safePage + 1}" ${safePage >= totalPages ? "disabled" : ""} class="mov-page-btn px-3 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 cursor-pointer">Siguiente</button>
      </div>
    `;

    pagContainer.querySelectorAll(".mov-page-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextP = parseInt(btn.dataset.page, 10);
        if (nextP >= 1 && nextP <= totalPages && typeof onPageChange === "function") {
          onPageChange(nextP);
        }
      });
    });
  }
}
