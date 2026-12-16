import { formatQty } from "./skuUI.js";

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

export function populateMovSkuSelect(productos) {
  const select = document.getElementById("mov-sku-select");
  if (!select) return;
  const current = select.value;

  select.innerHTML =
    `<option value="">-- Selecciona un SKU --</option>` +
    productos
      .map(
        (p) =>
          `<option value="${p.id}">${p.codigo_sku} — ${p.nombre} (Stock: ${formatQty(p.stock_actual, p.unidad_medida)})</option>`
      )
      .join("");

  if (current && productos.some((p) => p.id === current)) {
    select.value = current;
  }
}

export function updateMovRealtimePanel(productos) {
  const skuId = document.getElementById("mov-sku-select")?.value || "";
  const tipo = document.getElementById("mov-tipo")?.value || "EGRESO";
  const modo = document.getElementById("mov-unidad-modo")?.value || "INDIVIDUAL";
  const cantRaw = parseFloat(document.getElementById("mov-cantidad")?.value);
  const cant = Number.isFinite(cantRaw) && cantRaw > 0 ? cantRaw : 0;

  const p = productos.find((item) => item.id === skuId);
  const pesoShortcuts = document.getElementById("mov-peso-shortcuts");
  const warningEl = document.getElementById("mov-stock-warning");
  const submitBtn = document.getElementById("btn-submit-mov");

  if (!p) {
    document.getElementById("mov-rt-sku").textContent = "---";
    document.getElementById("mov-rt-stock-base").textContent = "0";
    document.getElementById("mov-rt-stock-manip").textContent = "Equivalente: ---";
    document.getElementById("mov-calc-base").textContent = "0";
    document.getElementById("mov-calc-monto").textContent = "$0.00";
    pesoShortcuts?.classList.add("hidden");
    warningEl?.classList.add("hidden");
    if (submitBtn) submitBtn.disabled = false;
    return;
  }

  if (p.unidad_medida === "lb" && modo === "INDIVIDUAL") {
    pesoShortcuts?.classList.remove("hidden");
  } else {
    pesoShortcuts?.classList.add("hidden");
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

export function renderMovimientosTable(movimientos) {
  const tbody = document.getElementById("mov-table-body");
  if (!tbody) return;

  const tipoFilter = document.getElementById("mov-filter-tipo")?.value || "";
  const searchFilter = (document.getElementById("mov-filter-search")?.value || "").toLowerCase().trim();

  const filtered = movimientos.filter((m) => {
    const matchTipo = !tipoFilter || m.tipo === tipoFilter;
    const skuCode = m.productos?.codigo_sku || "";
    const skuName = m.productos?.nombre || "";
    const ref = m.referencia || "";
    const matchSearch =
      !searchFilter ||
      skuCode.toLowerCase().includes(searchFilter) ||
      skuName.toLowerCase().includes(searchFilter) ||
      ref.toLowerCase().includes(searchFilter);
    return matchTipo && matchSearch;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-stone-400">No hay movimientos registrados con este filtro.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((m) => {
      const isIngreso = m.tipo === "INGRESO";
      const badgeClass = isIngreso
        ? "bg-teal-50 text-teal-800 border-teal-200"
        : "bg-amber-50 text-amber-800 border-amber-200";
      const umed = m.productos?.unidad_medida || "";
      const unidOpLabel =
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
          <td class="py-2.5 px-3 text-right font-medium text-stone-900">${formatQty(m.cantidad_operada, unidOpLabel)}</td>
          <td class="py-2.5 px-3 text-right text-stone-600">${formatQty(m.cantidad_base, umed)}</td>
          <td class="py-2.5 px-3 text-right font-semibold ${isIngreso ? "text-teal-800" : "text-stone-900"}">$${Number(m.valor_total_movimiento || 0).toFixed(2)}</td>
          <td class="py-2.5 px-3 text-stone-500 font-mono">${m.referencia || "—"}</td>
        </tr>
      `;
    })
    .join("");
}