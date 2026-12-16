import { supabaseClient, isSupabaseConnected } from "../config/supabase.js";

const LOCAL_MOV_KEY = "tienda3h_movimientos_v1";
const LOCAL_SKU_KEY = "tienda3h_productos_v1";

function getLocalMovs() {
  const raw = localStorage.getItem(LOCAL_MOV_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveLocalMovs(list) {
  localStorage.setItem(LOCAL_MOV_KEY, JSON.stringify(list));
}

function getLocalSkus() {
  const raw = localStorage.getItem(LOCAL_SKU_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveLocalSkus(list) {
  localStorage.setItem(LOCAL_SKU_KEY, JSON.stringify(list));
}

export async function fetchMovimientos() {
  if (isSupabaseConnected()) {
    const { data, error } = await supabaseClient
      .from("movimientos")
      .select(`
        *,
        productos:producto_id (
          codigo_sku,
          nombre,
          categoria,
          unidad_medida,
          unidad_manipulacion,
          factor_conversion,
          costo_unitario,
          precio_venta_unidad,
          precio_venta_manipulacion
        )
      `)
      .order("fecha_movimiento", { ascending: false });
    if (error) throw error;
    return data || [];
  }

  const skus = getLocalSkus();
  const skuMap = new Map(skus.map((s) => [s.id, s]));

  return getLocalMovs()
    .map((m) => ({
      ...m,
      productos: skuMap.get(m.producto_id) || null
    }))
    .sort((a, b) => new Date(b.fecha_movimiento) - new Date(a.fecha_movimiento));
}

export async function registrarMovimiento({
  producto,
  tipo,
  unidadOperada,
  cantidadOperada,
  referencia,
  fechaMovimiento
}) {
  if (!producto || !producto.id) {
    throw new Error("Debe seleccionar un SKU válido.");
  }

  const tipoNormalizado = tipo === "INGRESO" ? "INGRESO" : "EGRESO";
  const unidadNormalizada = unidadOperada === "MANIPULACION" ? "MANIPULACION" : "INDIVIDUAL";

  const factor = Number(producto.factor_conversion || 1);
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new Error("El factor de conversión del SKU no es válido.");
  }

  const cantOp = Number(cantidadOperada);
  if (!Number.isFinite(cantOp) || cantOp <= 0) {
    throw new Error("La cantidad debe ser mayor a cero.");
  }

  // Convertir cantidad operada a unidad base (umed: unidad o lb)
  const cantidadBase = unidadNormalizada === "MANIPULACION"
    ? Number((cantOp * factor).toFixed(4))
    : Number(cantOp.toFixed(4));

  // Determinar precio/costo unitario según tipo y unidad operada
  let precioAplicado = 0;
  if (tipoNormalizado === "EGRESO") {
    precioAplicado = unidadNormalizada === "MANIPULACION"
      ? Number(producto.precio_venta_manipulacion || 0)
      : Number(producto.precio_venta_unidad || 0);
  } else {
    precioAplicado = Number(producto.costo_unitario || 0);
  }

  const valorTotal = Number((cantOp * precioAplicado).toFixed(4));
  const stockActual = Number(producto.stock_actual || 0);

  if (tipoNormalizado === "EGRESO" && cantidadBase > stockActual) {
    throw new Error(
      `Stock insuficiente para ${producto.codigo_sku}. Disponible: ${stockActual} ${producto.unidad_medida}, solicitado: ${cantidadBase} ${producto.unidad_medida}.`
    );
  }

  const payload = {
    producto_id: producto.id,
    tipo: tipoNormalizado,
    unidad_operada: unidadNormalizada,
    cantidad_operada: Number(cantOp.toFixed(4)),
    cantidad_base: cantidadBase,
    precio_unitario_aplicado: Number(precioAplicado.toFixed(4)),
    valor_total_movimiento: valorTotal,
    referencia: referencia?.trim() || null,
    fecha_movimiento: fechaMovimiento
      ? new Date(fechaMovimiento).toISOString()
      : new Date().toISOString()
  };

  if (isSupabaseConnected()) {
    const { data, error } = await supabaseClient
      .from("movimientos")
      .insert([payload])
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const skus = getLocalSkus();
  const idx = skus.findIndex((s) => s.id === producto.id);
  if (idx === -1) {
    throw new Error("El producto no se encontró en el inventario.");
  }

  const nuevoStock = tipoNormalizado === "EGRESO"
    ? Number((Number(skus[idx].stock_actual || 0) - cantidadBase).toFixed(4))
    : Number((Number(skus[idx].stock_actual || 0) + cantidadBase).toFixed(4));

  skus[idx] = {
    ...skus[idx],
    stock_actual: nuevoStock
  };
  saveLocalSkus(skus);

  const movs = getLocalMovs();
  const createdMov = {
    ...payload,
    id: `mov-3h-${Date.now()}`,
    created_at: new Date().toISOString()
  };
  movs.push(createdMov);
  saveLocalMovs(movs);

  return createdMov;
}