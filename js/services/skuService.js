import { supabaseClient, isSupabaseConnected } from "../config/supabase.js";
import { SEED_PRODUCTOS, SEED_MOVIMIENTOS_SIMULADOS } from "../data/seedCatalog.js";

const LOCAL_SKU_KEY = "tienda3h_productos_v1";
const LOCAL_MOV_KEY = "tienda3h_movimientos_v1";

function buildInitialData() {
  const productos = SEED_PRODUCTOS.map((item, idx) => ({
    ...item,
    stock_minimo: Number(item.stock_minimo || 0),
    id: `sku-3h-${idx + 1}`,
    created_at: "2026-11-30T08:00:00-05:00"
  }));

  const skuByCode = new Map(productos.map((p) => [p.codigo_sku, p]));
  const movimientos = [];

  for (let i = 0; i < SEED_MOVIMIENTOS_SIMULADOS.length; i++) {
    const raw = SEED_MOVIMIENTOS_SIMULADOS[i];
    const prod = skuByCode.get(raw.codigo_sku);
    if (!prod) continue;

    const factor = Number(prod.factor_conversion || 1);
    const cantOp = Number(raw.cantidad_operada);
    const cantBase = raw.unidad_operada === "MANIPULACION"
      ? Number((cantOp * factor).toFixed(4))
      : Number(cantOp.toFixed(4));

    const precioAplicado = raw.tipo === "EGRESO"
      ? (raw.unidad_operada === "MANIPULACION" ? Number(prod.precio_venta_manipulacion) : Number(prod.precio_venta_unidad))
      : Number(prod.costo_unitario);

    const valorTotal = Number((cantOp * precioAplicado).toFixed(4));

    if (raw.tipo === "INGRESO") {
      prod.stock_actual = Number((Number(prod.stock_actual) + cantBase).toFixed(4));
    } else {
      prod.stock_actual = Math.max(0, Number((Number(prod.stock_actual) - cantBase).toFixed(4)));
    }

    movimientos.push({
      id: `mov-3h-${i + 1}`,
      producto_id: prod.id,
      tipo: raw.tipo,
      unidad_operada: raw.unidad_operada,
      cantidad_operada: cantOp,
      cantidad_base: cantBase,
      precio_unitario_aplicado: precioAplicado,
      valor_total_movimiento: valorTotal,
      fecha_movimiento: raw.fecha_movimiento,
      created_at: raw.fecha_movimiento
    });
  }

  return { productos, movimientos };
}

function ensureLocalData() {
  if (!localStorage.getItem(LOCAL_SKU_KEY) || !localStorage.getItem(LOCAL_MOV_KEY)) {
    const { productos, movimientos } = buildInitialData();
    localStorage.setItem(LOCAL_SKU_KEY, JSON.stringify(productos));
    localStorage.setItem(LOCAL_MOV_KEY, JSON.stringify(movimientos));
  }
}

export function getLocalSkus() {
  ensureLocalData();
  return JSON.parse(localStorage.getItem(LOCAL_SKU_KEY) || "[]");
}

export function saveLocalSkus(list) {
  localStorage.setItem(LOCAL_SKU_KEY, JSON.stringify(list));
}

export async function fetchProductos() {
  if (isSupabaseConnected()) {
    const { data, error } = await supabaseClient
      .from("productos")
      .select("*")
      .order("codigo_sku", { ascending: true });
    if (error) throw error;
    return data || [];
  }
  return getLocalSkus().sort((a, b) => a.codigo_sku.localeCompare(b.codigo_sku));
}

export async function createProducto(payload) {
  const cleanPayload = {
    ...payload,
    codigo_sku: payload.codigo_sku.trim().toUpperCase(),
    unidad_manipulacion: payload.unidad_manipulacion.trim().toUpperCase(),
    stock_minimo: Number(payload.stock_minimo ?? 0),
    stock_actual: Number(payload.stock_inicial ?? 0)
  };

  if (isSupabaseConnected()) {
    const { data, error } = await supabaseClient
      .from("productos")
      .insert([cleanPayload])
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const list = getLocalSkus();
  if (list.some((p) => p.codigo_sku === cleanPayload.codigo_sku)) {
    throw new Error(`Ya existe un producto con el código ${cleanPayload.codigo_sku}.`);
  }
  const created = { ...cleanPayload, id: `sku-3h-${Date.now()}`, created_at: new Date().toISOString() };
  list.push(created);
  saveLocalSkus(list);
  return created;
}

export async function updateProducto(id, payload) {
  const list = getLocalSkus();
  const existing = list.find((p) => p.id === id);

  const cleanUpdate = {
    codigo_sku: payload.codigo_sku.trim().toUpperCase(),
    nombre: payload.nombre.trim(),
    categoria: payload.categoria.trim(),
    unidad_medida: payload.unidad_medida,
    unidad_manipulacion: payload.unidad_manipulacion.trim().toUpperCase(),
    factor_conversion: Number(payload.factor_conversion),
    costo_unitario: Number(payload.costo_unitario),
    precio_venta_unidad: Number(payload.precio_venta_unidad),
    precio_venta_manipulacion: Number(payload.precio_venta_manipulacion),
    lead_time_dias: Number(payload.lead_time_dias),
    stock_minimo: Number(payload.stock_minimo ?? existing?.stock_minimo ?? 0)
  };

  if (isSupabaseConnected()) {
    const { data, error } = await supabaseClient
      .from("productos")
      .update(cleanUpdate)
      .eq("id", id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error("Producto no encontrado.");
  list[idx] = { ...list[idx], ...cleanUpdate };
  saveLocalSkus(list);
  return list[idx];
}

export async function deleteProducto(id) {
  if (isSupabaseConnected()) {
    const { error } = await supabaseClient.from("productos").delete().eq("id", id);
    if (error) throw error;
    return true;
  }

  const list = getLocalSkus().filter((p) => p.id !== id);
  saveLocalSkus(list);
  return true;
}

export async function reiniciarCatalogoBase() {
  if (!isSupabaseConnected()) {
    const { productos, movimientos } = buildInitialData();
    localStorage.setItem(LOCAL_SKU_KEY, JSON.stringify(productos));
    localStorage.setItem(LOCAL_MOV_KEY, JSON.stringify(movimientos));
    return true;
  }
  throw new Error("Con Supabase conectado, administra los datos desde la base de datos.");
}
