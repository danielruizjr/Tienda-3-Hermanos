function toDayKey(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "2026-12-01";
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function generateDateRange(startStr, endStr) {
  const dates = [];
  const curr = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(curr.getTime()) || Number.isNaN(end.getTime()) || curr > end) {
    return ["2026-12-13"];
  }
  while (curr <= end) {
    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, "0");
    const d = String(curr.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
}

export function resolvePeriodRange(periodType = "SEMANA", referenceDateStr = "2026-12-13", customStart = "", customEnd = "") {
  if (periodType === "RANGO" && customStart && customEnd) {
    return { startDate: customStart, endDate: customEnd };
  }

  const ref = new Date(`${referenceDateStr || "2026-12-13"}T00:00:00`);
  const safeRef = Number.isNaN(ref.getTime()) ? new Date("2026-12-13T00:00:00") : ref;
  const fmt = (dt) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

  if (periodType === "DIA") {
    const s = fmt(safeRef);
    return { startDate: s, endDate: s };
  }

  if (periodType === "SEMANA") {
    const dayOfWeek = (safeRef.getDay() + 6) % 7; // Lunes = 0, Domingo = 6
    const monday = new Date(safeRef);
    monday.setDate(safeRef.getDate() - dayOfWeek);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { startDate: fmt(monday), endDate: fmt(sunday) };
  }

  if (periodType === "MES") {
    const first = new Date(safeRef.getFullYear(), safeRef.getMonth(), 1);
    const last = new Date(safeRef.getFullYear(), safeRef.getMonth() + 1, 0);
    return { startDate: fmt(first), endDate: fmt(last) };
  }

  if (periodType === "ANO") {
    const first = new Date(safeRef.getFullYear(), 0, 1);
    const last = new Date(safeRef.getFullYear(), 11, 31);
    return { startDate: fmt(first), endDate: fmt(last) };
  }

  return { startDate: "2026-11-30", endDate: "2026-12-13" };
}

export function computeLogisticsAnalytics(
  productos,
  movimientos,
  { windowN = 3, alpha = 0.3, startDate = "2026-12-07", endDate = "2026-12-13" } = {}
) {
  const days = generateDateRange(startDate, endDate);
  const daySet = new Set(days);
  const numDays = Math.max(1, days.length);

  const movsInRange = movimientos.filter((m) => daySet.has(toDayKey(m.fecha_movimiento)));
  const egresos = movsInRange.filter((m) => m.tipo === "EGRESO");
  const ingresos = movsInRange.filter((m) => m.tipo === "INGRESO");

  const skuMap = new Map(productos.map((p) => [p.id, p]));

  let valorInventarioCosto = 0;
  let valorInventarioPvpDetalle = 0;
  let valorInventarioPvpManip = 0;
  let valorStockInicialCosto = 0;
  let skusEnQuiebre = 0;

  const statsBySku = new Map();
  for (const p of productos) {
    const stockActual = Number(p.stock_actual || 0);
    const stockInicial = Number(p.stock_inicial || 0);
    const costoUnit = Number(p.costo_unitario || 0);
    const pvpUnit = Number(p.precio_venta_unidad || 0);
    const factor = Number(p.factor_conversion || 1);
    const pvpManip = Number(p.precio_venta_manipulacion || 0);

    const valCosto = stockActual * costoUnit;
    const valPvp = stockActual * pvpUnit;
    const valManipEquiv = factor > 0 ? (stockActual / factor) * pvpManip : valPvp;

    valorInventarioCosto += valCosto;
    valorInventarioPvpDetalle += valPvp;
    valorInventarioPvpManip += valManipEquiv;
    valorStockInicialCosto += stockInicial * costoUnit;

    if (stockActual <= 0) skusEnQuiebre++;

    statsBySku.set(p.id, {
      producto: p,
      unidadesVendidasBase: 0,
      ingresosVenta$: 0,
      cogs$: 0,
      compras$: 0,
      egresosVentaDetalle$: 0,
      egresosVentaManip$: 0,
      numEgresos: 0
    });
  }

  const dailySales$ = new Map(days.map((d) => [d, 0]));
  const dailyPurchases$ = new Map(days.map((d) => [d, 0]));

  let totalVentas$ = 0;
  let totalCogs$ = 0;
  let totalCompras$ = 0;
  let totalVentasDetalle$ = 0;
  let totalVentasManip$ = 0;
  let totalUnidadesVendidasBase = 0;

  for (const m of egresos) {
    const p = skuMap.get(m.producto_id);
    const cantBase = Number(m.cantidad_base || 0);
    const valorMov = Number(m.valor_total_movimiento || 0);
    const costoUnit = Number(p?.costo_unitario || 0);
    const cogsMov = cantBase * costoUnit;
    const dayKey = toDayKey(m.fecha_movimiento);

    totalVentas$ += valorMov;
    totalCogs$ += cogsMov;
    totalUnidadesVendidasBase += cantBase;

    if (m.unidad_operada === "MANIPULACION") {
      totalVentasManip$ += valorMov;
    } else {
      totalVentasDetalle$ += valorMov;
    }

    if (dailySales$.has(dayKey)) {
      dailySales$.set(dayKey, Number((dailySales$.get(dayKey) + valorMov).toFixed(4)));
    }

    const entry = statsBySku.get(m.producto_id);
    if (entry) {
      entry.unidadesVendidasBase += cantBase;
      entry.ingresosVenta$ += valorMov;
      entry.cogs$ += cogsMov;
      entry.numEgresos += 1;
      if (m.unidad_operada === "MANIPULACION") {
        entry.egresosVentaManip$ += valorMov;
      } else {
        entry.egresosVentaDetalle$ += valorMov;
      }
    }
  }

  for (const m of ingresos) {
    const valorMov = Number(m.valor_total_movimiento || 0);
    const dayKey = toDayKey(m.fecha_movimiento);
    totalCompras$ += valorMov;

    if (dailyPurchases$.has(dayKey)) {
      dailyPurchases$.set(dayKey, Number((dailyPurchases$.get(dayKey) + valorMov).toFixed(4)));
    }

    const entry = statsBySku.get(m.producto_id);
    if (entry) {
      entry.compras$ += valorMov;
    }
  }

  const inventarioPromedioCosto = (valorStockInicialCosto + valorInventarioCosto) / 2;
  const rotacionPeriodo = inventarioPromedioCosto > 0 ? totalCogs$ / inventarioPromedioCosto : 0;
  const rotacionAnualizada = rotacionPeriodo * (365 / numDays);

  const demandaPromedioDiariaBase = totalUnidadesVendidasBase / numDays;
  const ventaPromedioDiaria$ = totalVentas$ / numDays;
  const coberturaDiasGlobal =
    totalCogs$ / numDays > 0 ? valorInventarioCosto / (totalCogs$ / numDays) : 0;

  const totalSkus = Math.max(1, productos.length);
  const nivelServicioPct = ((productos.length - skusEnQuiebre) / totalSkus) * 100;

  const utilidadPotencialStock$ = valorInventarioPvpDetalle - valorInventarioCosto;
  const margenBrutoRealizado$ = totalVentas$ - totalCogs$;
  const margenBrutoPct = totalVentas$ > 0 ? (margenBrutoRealizado$ / totalVentas$) * 100 : 0;
  const gmroi = inventarioPromedioCosto > 0 ? margenBrutoRealizado$ / inventarioPromedioCosto : 0;
  const ticketPromedioEgreso$ = egresos.length > 0 ? totalVentas$ / egresos.length : 0;

  const serieLabels = days.map((d) => {
    const [, mm, dd] = d.split("-");
    return `${dd}/${mm}`;
  });
  const serieVentas$ = days.map((d) => Number((dailySales$.get(d) || 0).toFixed(2)));
  const serieCompras$ = days.map((d) => Number((dailyPurchases$.get(d) || 0).toFixed(2)));

  const n = Math.max(1, Math.min(Number(windowN) || 3, serieVentas$.length));
  const a = Math.max(0.05, Math.min(Number(alpha) || 0.3, 0.95));

  const pmsSerie = serieVentas$.map((_, idx) => {
    if (idx + 1 < n) return null;
    const slice = serieVentas$.slice(idx + 1 - n, idx + 1);
    const avg = slice.reduce((acc, v) => acc + v, 0) / n;
    return Number(avg.toFixed(2));
  });

  const sesSerie = [];
  let prevSes = serieVentas$[0] ?? 0;
  for (let i = 0; i < serieVentas$.length; i++) {
    if (i === 0) {
      sesSerie.push(Number(prevSes.toFixed(2)));
    } else {
      prevSes = a * serieVentas$[i - 1] + (1 - a) * prevSes;
      sesSerie.push(Number(prevSes.toFixed(2)));
    }
  }

  const pronosticoSiguienteDiaPMS =
    serieVentas$.length >= n
      ? Number((serieVentas$.slice(-n).reduce((acc, v) => acc + v, 0) / n).toFixed(2))
      : Number(ventaPromedioDiaria$.toFixed(2));

  const pronosticoSiguienteDiaSES =
    serieVentas$.length > 0
      ? Number((a * serieVentas$[serieVentas$.length - 1] + (1 - a) * (sesSerie[sesSerie.length - 1] ?? 0)).toFixed(2))
      : Number(ventaPromedioDiaria$.toFixed(2));

  // Stock de Seguridad calculado analíticamente por SKU (Z = 1.65, demanda y lead time)
  let skusEnAlerta = 0;
  const skuAnalyticsRows = [...statsBySku.values()].map((item) => {
    const p = item.producto;
    const leadTime = Math.max(1, Number(p.lead_time_dias || 1));
    const stockActual = Number(p.stock_actual || 0);
    const demDiaria = item.unidadesVendidasBase / numDays;

    const ssEstadistico = 1.65 * Math.sqrt(Math.max(0.05, demDiaria)) * Math.sqrt(leadTime);
    const stockSeguridad = Number(ssEstadistico.toFixed(2));
    const rop = Number((demDiaria * leadTime + stockSeguridad).toFixed(2));

    if (stockActual > 0 && stockActual <= stockSeguridad) {
      skusEnAlerta++;
    }

    const margenSku$ = item.ingresosVenta$ - item.cogs$;

    return {
      id: p.id,
      codigo_sku: p.codigo_sku,
      nombre: p.nombre,
      categoria: p.categoria,
      unidad_medida: p.unidad_medida,
      unidad_manipulacion: p.unidad_manipulacion,
      stock_actual: stockActual,
      unidadesVendidasBase: Number(item.unidadesVendidasBase.toFixed(4)),
      demDiaria: Number(demDiaria.toFixed(4)),
      leadTime,
      stockSeguridad,
      rop,
      ingresosVenta$: Number(item.ingresosVenta$.toFixed(2)),
      egresosVentaDetalle$: Number(item.egresosVentaDetalle$.toFixed(2)),
      egresosVentaManip$: Number(item.egresosVentaManip$.toFixed(2)),
      cogs$: Number(item.cogs$.toFixed(2)),
      margenSku$: Number(margenSku$.toFixed(2)),
      clasificacionABC: "C",
      acumuladoPct: 100
    };
  });

  skuAnalyticsRows.sort((aRow, bRow) => bRow.ingresosVenta$ - aRow.ingresosVenta$);
  const totalIngresosABC = skuAnalyticsRows.reduce((acc, r) => acc + r.ingresosVenta$, 0);

  let acumulado$ = 0;
  let countA = 0;
  let countB = 0;
  let countC = 0;

  for (const row of skuAnalyticsRows) {
    acumulado$ += row.ingresosVenta$;
    const pct = totalIngresosABC > 0 ? (acumulado$ / totalIngresosABC) * 100 : 100;
    row.acumuladoPct = Number(pct.toFixed(1));

    if (totalIngresosABC <= 0 || pct <= 80) {
      row.clasificacionABC = "A";
      countA++;
    } else if (pct <= 95) {
      row.clasificacionABC = "B";
      countB++;
    } else {
      row.clasificacionABC = "C";
      countC++;
    }
  }

  return {
    range: { startDate, endDate, numDays },
    kpis: {
      valorInventarioCosto,
      valorInventarioPvpDetalle,
      valorInventarioPvpManip,
      utilidadPotencialStock$,
      rotacionPeriodo,
      rotacionAnualizada,
      coberturaDiasGlobal,
      nivelServicioPct,
      skusEnQuiebre,
      skusEnAlerta,
      totalVentas$,
      totalVentasDetalle$,
      totalVentasManip$,
      totalCogs$,
      totalCompras$,
      margenBrutoRealizado$,
      margenBrutoPct,
      gmroi,
      ticketPromedioEgreso$,
      ventaPromedioDiaria$,
      demandaPromedioDiariaBase,
      pronosticoSiguienteDiaPMS,
      pronosticoSiguienteDiaSES,
      countA,
      countB,
      countC
    },
    series: {
      serieLabels,
      serieVentas$,
      serieCompras$,
      pmsSerie,
      sesSerie
    },
    skuRows: skuAnalyticsRows
  };
}
