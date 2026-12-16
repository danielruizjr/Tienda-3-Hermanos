import { isSupabaseConnected } from "./config/supabase.js";
import { fetchProductos, createProducto, updateProducto, deleteProducto, restaurarSimulacion3Hermanos } from "./services/skuService.js";
import { fetchMovimientos, registrarMovimiento } from "./services/movService.js";
import { renderSkuTable, fillSkuFormForEdit, resetSkuForm } from "./ui/skuUI.js";
import { initMovSkuSearch, populateMovSkuSelect, updateMovRealtimePanel, renderMovimientosTable } from "./ui/movUI.js";
import { renderStockView } from "./ui/stockUI.js";
import { renderAnalyticsView } from "./ui/analyticsUI.js";

const state = {
  productos: [],
  movimientos: []
};

function notify(message, type = "info") {
  const container = document.getElementById("toast-container");
  const styles = {
    success: "bg-emerald-50 border-emerald-200 text-emerald-900",
    error: "bg-rose-50 border-rose-200 text-rose-900",
    info: "bg-white border-stone-200 text-stone-800"
  };
  const toast = document.createElement("div");
  toast.className = `px-4 py-3 rounded-xl border text-xs font-medium shadow-md transition ${styles[type] || styles.info}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function showDashboard() {
  document.getElementById("dashboard-view").classList.remove("hidden");
  document.querySelectorAll(".module-view").forEach((el) => el.classList.add("hidden"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openModule(moduleName) {
  document.getElementById("dashboard-view").classList.add("hidden");
  document.querySelectorAll(".module-view").forEach((el) => el.classList.add("hidden"));
  const target = document.getElementById(`view-${moduleName}`);
  if (target) target.classList.remove("hidden");
  if (moduleName === "analytics") {
    renderAnalyticsView(state.productos, state.movimientos);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function refreshAllViews(resetPages = false) {
  document.getElementById("dash-total-skus").textContent = state.productos.length;
  document.getElementById("dash-total-movs").textContent = state.movimientos.length;

  renderSkuTable(state.productos, {
    onEdit: (item) => {
      openModule("sku");
      fillSkuFormForEdit(item);
    },
    onDelete: async (id) => {
      if (!confirm("¿Eliminar este SKU del catálogo?")) return;
      try {
        await deleteProducto(id);
        notify("SKU eliminado.", "success");
        await loadData();
      } catch (err) {
        notify(err.message || "No se pudo eliminar el SKU.", "error");
      }
    }
  });

  populateMovSkuSelect(state.productos);
  updateMovRealtimePanel(state.productos);
  renderMovimientosTable(state.movimientos, resetPages ? 1 : undefined);
  renderStockView(state.productos, state.movimientos, resetPages ? 1 : undefined);
  renderAnalyticsView(state.productos, state.movimientos);
}

async function loadData() {
  try {
    const [productos, movimientos] = await Promise.all([fetchProductos(), fetchMovimientos()]);
    state.productos = productos;
    state.movimientos = movimientos;
    refreshAllViews(false);
  } catch (err) {
    notify(`Error al cargar datos: ${err.message}`, "error");
  }
}

function bindEvents() {
  document.querySelectorAll(".dash-card").forEach((btn) => {
    btn.addEventListener("click", () => openModule(btn.dataset.nav));
  });

  document.querySelectorAll(".btn-back-dashboard").forEach((btn) => {
    btn.addEventListener("click", showDashboard);
  });

  document.getElementById("sku-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = document.getElementById("sku-edit-id").value;
    const payload = {
      codigo_sku: document.getElementById("sku-codigo").value,
      nombre: document.getElementById("sku-nombre").value,
      categoria: document.getElementById("sku-categoria").value,
      unidad_medida: document.getElementById("sku-umed").value,
      unidad_manipulacion: document.getElementById("sku-unid-manip").value,
      factor_conversion: parseFloat(document.getElementById("sku-factor").value),
      stock_inicial: parseFloat(document.getElementById("sku-stock-inicial").value),
      costo_unitario: parseFloat(document.getElementById("sku-costo").value),
      precio_venta_unidad: parseFloat(document.getElementById("sku-pvp-unit").value),
      precio_venta_manipulacion: parseFloat(document.getElementById("sku-pvp-manip").value),
      lead_time_dias: parseInt(document.getElementById("sku-lead-time").value, 10)
    };

    try {
      if (editId) {
        await updateProducto(editId, payload);
        notify("SKU actualizado.", "success");
      } else {
        await createProducto(payload);
        notify("SKU registrado.", "success");
      }
      resetSkuForm();
      await loadData();
    } catch (err) {
      notify(err.message || "Error al guardar el SKU.", "error");
    }
  });

  document.getElementById("btn-cancel-edit-sku").addEventListener("click", resetSkuForm);

  document.getElementById("btn-sync-seed").addEventListener("click", async () => {
    try {
      await restaurarSimulacion3Hermanos();
      notify("Catálogo y registros actualizados.", "success");
      await loadData();
    } catch (err) {
      notify(err.message, "error");
    }
  });

  document.getElementById("sku-search").addEventListener("input", () => refreshAllViews(false));
  document.getElementById("sku-filter-cat").addEventListener("change", () => refreshAllViews(false));

  initMovSkuSearch(() => state.productos, () => updateMovRealtimePanel(state.productos));

  ["mov-sku-select", "mov-tipo", "mov-unidad-modo", "mov-cantidad"].forEach((id) => {
    document.getElementById(id).addEventListener("input", () => updateMovRealtimePanel(state.productos));
    document.getElementById(id).addEventListener("change", () => updateMovRealtimePanel(state.productos));
  });

  document.getElementById("mov-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const skuId = document.getElementById("mov-sku-select").value;
    const producto = state.productos.find((p) => p.id === skuId);
    if (!producto) {
      notify("Selecciona un producto válido de las coincidencias.", "error");
      return;
    }

    try {
      await registrarMovimiento({
        producto,
        tipo: document.getElementById("mov-tipo").value,
        unidadOperada: document.getElementById("mov-unidad-modo").value,
        cantidadOperada: document.getElementById("mov-cantidad").value,
        fechaMovimiento: document.getElementById("mov-fecha").value
      });
      notify("Movimiento registrado.", "success");
      document.getElementById("mov-cantidad").value = "";
      document.getElementById("mov-sku-select").value = "";
      document.getElementById("mov-sku-search").value = "";
      await loadData();
    } catch (err) {
      notify(err.message || "No se pudo registrar el movimiento.", "error");
    }
  });

  ["mov-filter-tipo", "mov-filter-search", "mov-filter-desde", "mov-filter-hasta"].forEach((id) => {
    document.getElementById(id).addEventListener("input", () => renderMovimientosTable(state.movimientos, 1));
    document.getElementById(id).addEventListener("change", () => renderMovimientosTable(state.movimientos, 1));
  });

  ["stock-filter-estado", "stock-filter-search"].forEach((id) => {
    document.getElementById(id).addEventListener("input", () => renderStockView(state.productos, state.movimientos, 1));
    document.getElementById(id).addEventListener("change", () => renderStockView(state.productos, state.movimientos, 1));
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("mov-fecha").value = "2026-12-13T19:00";

  if (isSupabaseConnected()) {
    const badge = document.getElementById("db-status-badge");
    badge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200";
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span>Supabase Conectado`;
  }

  bindEvents();
  showDashboard();
  await loadData();
});
