import { formatQty } from "./skuUI.js";

const PAGE_SIZE = 30;
let currentMovPage = 1;
let lastMovList = [];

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

export function initMovSkuSearch(getProductos, onSelectSku) {
  const searchInput = document.getElementById("mov-sku-search");
  const hiddenInput = document.getElementById("mov-sku-select");
  const box = document.getElementById("mov-sku-suggestions");
  if (!searchInput || !hiddenInput || !box) return;

  const renderMatches = () => {
    const q = searchInput.value.toLowerCase().trim();
    const productos = getProductos() || [];
    const matches = productos
      .filter((p) => {
        if (!q) return true;
        return (
          (p.codigo_sku || "").toLowerCase().includes(q) ||
          (p.nombre || "").toLowerCase().includes(q) ||
          (p.categoria || "").toLowerCase().includes(q)
        );
      })
      .slice(0, 12);

    if (!matches.length) {
      box.innerHTML = `<div class="px-3 py-2 text-stone-400">Sin coincidencias</div>`;
      box.classList.remove("hidden");
      return;
    }

    box.innerHTML = matches
      .map(
        (p) => `
        <button type="button" data-sku-id="${p.id}" class="w-full text-left px-3 py-2 hover:bg-teal-50 flex items-center justify-between gap-2 cursor-pointer transition">
          <span>
            <strong class="font-mono text-teal-800">${p.codigo_sku}</strong>
            <span class="text-stone-800 ml-1">${p.nombre}</span>
          </span>
          <span class="text-[11px] text-stone-400">${p.unidad_medida} / ${p.unidad_manipulacion}</span>
        </button>
      `
      )
      .join("");

    box.classList.remove("hidden");

    box.querySelectorAll("[data-sku-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = productos.find((item) => item.id === btn.dataset.skuId);
        if (!chosen) return;
        hiddenInput.value = chosen.id;
        searchInput.value = `${chosen.codigo_sku} — ${chosen.nombre}`;
        box.classList.add("hidden");
        if (typeof onSelectSku === "function") onSelectSku(chosen);
      });
    });
  };

  searchInput.addEventListener("focus", renderMatches);
  searchInput.addEventListener("input", () => {
    hiddenInput.value = "";
    renderMatches();
    if (typeof onSelectSku === "function") onSelectSku(null);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#mov-sku-search") && !e.target.closest("#mov-sku-suggestions")) {
      box.classList.add("hidden");
    }
  });
}

export function populateMovSkuSelect(productos) {
  const hiddenInput = document.getElementById("mov-sku-select");
  const searchInput = document.getElementById("mov-sku-search");
  if (!hiddenInput || !searchInput) return;

  if (hiddenInput.value) {
    const found = productos.find((p) => p.id === hiddenInput.value);
    if (found) {
      searchInput.value = `${found.codigo_sku} — ${found.nombre}`;
    } else {
      hiddenInput.value = "";
      searchInput.value = "";
    }
  }
}

export function updateMovRealtimePanel(productos) {
  const skuId = document.getElementById("mov-sku-select")?.value || "";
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

function getLocalDateStr(isoStr) {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function renderPaginationBar(containerId, totalItems, page, totalPages, onPageChange) {
  const bar = document.getElementById(containerId);
  if (!bar) return;

  if (totalItems <= PAGE_SIZE) {
    bar.innerHTML = `<span>Mostrando ${totalItems} registro${totalItems === 1 ? "" : "s"}</span><span>Hoja 1 de 1</span>`;
    return;
  }

  const start = (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(totalItems, page * PAGE_SIZE);

  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    pages.push(i);
  }

  bar.innerHTML = `
    <span>Mostrando <strong>${start}–${end}</strong> de <strong>${totalItems}</strong> registros (máx. 30 por hoja)</span>
    <div class="flex items-center gap-1.5">
      <button type="button" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""} class="mov-pg-btn px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 cursor-pointer">← Anterior</button>
      ${pages
        .map(
          (pNum) =>
            `<button type="button" data-page="${pNum}" class="mov-pg-btn px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
              pNum === page
                ? "bg-teal-700 text-white border-teal-700"
                : "bg-white text-stone-700 border-stone-200 hover:bg-stone-100"
            }">${pNum}</button>`
        )
        .join("")}
      <button type="button" data-page="${page + 1}" ${page >= totalPages ? "disabled" : ""} class="mov-pg-btn px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 cursor-pointer">Siguiente →</button>
    </div>
  `;

  bar.querySelectorAll("[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = parseInt(btn.dataset.page, 10);
      if (next >= 1 && next <= totalPages && next !== page) {
        onPageChange(next);
      }
    });
  });
}

export function renderMovimientosTable(movimientos, targetPage) {
  if (Array.isArray(movimientos)) lastMovList = movimientos;
  if (typeof targetPage === "number") currentMovPage = targetPage;

  const tbody = document.getElementById("mov-table-body");
  if (!tbody) return;

  const tipoFilter = document.getElementById("mov-filter-tipo")?.value || "";
  const searchFilter = (document.getElementById("mov-filter-search")?.value || "").toLowerCase().trim();
  const desdeFilter = document.getElementById("mov-filter-desde")?.value || "";
  const hastaFilter = document.getElementById("mov-filter-hasta")?.value || "";

  const filtered = lastMovList.filter((m) => {
    const matchTipo = !tipoFilter || m.tipo === tipoFilter;
    const skuCode = m.productos?.codigo_sku || "";
    const skuName = m.productos?.nombre || "";
    const matchSearch =
      !searchFilter ||
      skuCode.toLowerCase().includes(searchFilter) ||
      skuName.toLowerCase().includes(searchFilter);

    const dayStr = getLocalDateStr(m.fecha_movimiento);
    const matchDesde = !desdeFilter || (dayStr && dayStr >= desdeFilter);
    const matchHasta = !hastaFilter || (dayStr && dayStr <= hastaFilter);

    return matchTipo && matchSearch && matchDesde && matchHasta;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-stone-400">No hay movimientos registrados con este filtro.</td></tr>`;
    renderPaginationBar("mov-pagination", 0, 1, 1, () => {});
    return;
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (currentMovPage > totalPages) currentMovPage = totalPages;

  const startIdx = (currentMovPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  tbody.innerHTML = pageItems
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
          <td class="py-2.5 px-3 text-right font-semibold text-stone-900">${formatQty(m.cantidad_operada, unidOpLabel)}</td>
          <td class="py-2.5 px-3 text-right font-semibold ${isIngreso ? "text-teal-800" : "text-stone-900"}">$${Number(m.valor_total_movimiento || 0).toFixed(2)}</td>
        </tr>
      `;
    })
    .join("");

  renderPaginationBar("mov-pagination", filtered.length, currentMovPage, totalPages, (nextPage) => {
    renderMovimientosTable(lastMovList, nextPage);
  });
}
