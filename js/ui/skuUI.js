export function formatQty(val, umed = "") {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return umed ? `0 ${umed}` : "0";
  const formatted = Number.isInteger(num)
    ? num.toString()
    : num.toFixed(4).replace(/\.?0+$/, "");
  return umed ? `${formatted} ${umed}` : formatted;
}

export function renderSkuTable(productos, { onEdit, onDelete }) {
  const tbody = document.getElementById("sku-table-body");
  const catSelect = document.getElementById("sku-filter-cat");
  const searchVal = (document.getElementById("sku-search")?.value || "").toLowerCase().trim();
  const catVal = catSelect?.value || "";

  if (!tbody) return;

  if (catSelect) {
    const categorias = [...new Set(productos.map((p) => p.categoria).filter(Boolean))].sort();
    catSelect.innerHTML =
      `<option value="">Todas las categorías</option>` +
      categorias
        .map((c) => `<option value="${c}" ${c === catVal ? "selected" : ""}>${c}</option>`)
        .join("");
  }

  const filtered = productos.filter((p) => {
    const matchCat = !catVal || p.categoria === catVal;
    const matchText =
      !searchVal ||
      (p.codigo_sku || "").toLowerCase().includes(searchVal) ||
      (p.nombre || "").toLowerCase().includes(searchVal) ||
      (p.categoria || "").toLowerCase().includes(searchVal);
    return matchCat && matchText;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="10" class="py-6 text-center text-stone-400">No se encontraron SKUs con los filtros aplicados.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (p) => `
      <tr class="hover:bg-amber-50/40 transition tabular-nums">
        <td class="py-2.5 px-3 font-mono font-semibold text-amber-800">${p.codigo_sku}</td>
        <td class="py-2.5 px-3 font-medium text-stone-900">${p.nombre}</td>
        <td class="py-2.5 px-3 text-stone-600">${p.categoria}</td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-[11px] font-medium">${p.unidad_manipulacion}</span>
        </td>
        <td class="py-2.5 px-3 text-right">${formatQty(p.factor_conversion)}</td>
        <td class="py-2.5 px-3 text-stone-600">${p.unidad_medida}</td>
        <td class="py-2.5 px-3 text-right">$${Number(p.costo_unitario || 0).toFixed(2)}</td>
        <td class="py-2.5 px-3 text-right text-teal-800 font-semibold">$${Number(p.precio_venta_unidad || 0).toFixed(2)}</td>
        <td class="py-2.5 px-3 text-right text-amber-800 font-semibold">$${Number(p.precio_venta_manipulacion || 0).toFixed(2)}</td>
        <td class="py-2.5 px-3 text-center whitespace-nowrap space-x-1">
          <button data-edit-id="${p.id}" class="btn-edit-sku px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-medium cursor-pointer transition">Editar</button>
          <button data-del-id="${p.id}" class="btn-del-sku px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-medium cursor-pointer transition">Eliminar</button>
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll(".btn-edit-sku").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = productos.find((p) => p.id === btn.dataset.editId);
      if (item && typeof onEdit === "function") onEdit(item);
    });
  });

  tbody.querySelectorAll(".btn-del-sku").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (typeof onDelete === "function") onDelete(btn.dataset.delId);
    });
  });
}

export function fillSkuFormForEdit(p) {
  document.getElementById("sku-form-title").textContent = `Editando SKU: ${p.codigo_sku}`;
  document.getElementById("sku-edit-id").value = p.id;
  document.getElementById("sku-codigo").value = p.codigo_sku;
  document.getElementById("sku-nombre").value = p.nombre;
  document.getElementById("sku-categoria").value = p.categoria;
  document.getElementById("sku-umed").value = p.unidad_medida;
  document.getElementById("sku-unid-manip").value = p.unidad_manipulacion;
  document.getElementById("sku-factor").value = p.factor_conversion;
  document.getElementById("sku-stock-inicial").value = p.stock_inicial;
  document.getElementById("sku-stock-inicial").disabled = true;
  document.getElementById("sku-costo").value = p.costo_unitario;
  document.getElementById("sku-pvp-unit").value = p.precio_venta_unidad;
  document.getElementById("sku-pvp-manip").value = p.precio_venta_manipulacion;
  document.getElementById("sku-lead-time").value = p.lead_time_dias;
  document.getElementById("sku-stock-min").value = p.stock_minimo;
  document.getElementById("btn-submit-sku").textContent = "Actualizar SKU";
  document.getElementById("btn-cancel-edit-sku").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function resetSkuForm() {
  document.getElementById("sku-form-title").textContent = "Registrar Nuevo SKU";
  document.getElementById("sku-edit-id").value = "";
  document.getElementById("sku-form").reset();
  document.getElementById("sku-stock-inicial").disabled = false;
  document.getElementById("sku-factor").value = "1";
  document.getElementById("btn-submit-sku").textContent = "Guardar SKU";
  document.getElementById("btn-cancel-edit-sku").classList.add("hidden");
}