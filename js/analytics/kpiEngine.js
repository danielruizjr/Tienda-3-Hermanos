function parseLocalDate(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function toDayKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getWeekNumber(dateObj) {
  const oneJan = new Date(dateObj.getFullYear(), 0, 1);
  const diffDays = Math.floor((dateObj - oneJan) / 86400000);
  return Math.ceil((diffDays + oneJan.getDay() + 1) / 7);
}

function generateDateRange(startStr, endStr) {
  const dates = [];
  if (!startStr || !endStr) return dates;
  const curr = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(curr.getTime()) || Number.isNaN(end.getTime()) || curr > end) {
    return [startStr || "2026-12-13"];
  }
  while (curr <= end) {
    dates.push(toDayKey(curr));
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
}

export function computeLogisticsAnalytics(
  productos,
  movimientos,
  {
    filterDay = "",
    filterWeek = "",
    filterMonth = "",
    filterYear = "",
    startDate = "",
    endDate = ""
  } = {}
) {
  const skuMap = new Map(productos.map((p) => [p.id, p]));

  const filteredMovs = movimientos.filter((m) => {
    const d = parseLocalDate(m.fecha_movimiento);
    if (!d) return false;
    const dayKey = toDayKey(d);
    const weekKey = `${d.getFullYear()}-W${String(getWeekNumber(d)).padStart(2, "0")}`;
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const yearKey = String(d.getFullYear());

    if (filterDay && dayKey !== filterDay) return false;
    if (filterWeek && weekKey !== filterWeek) return false;
    if (filterMonth && monthKey !== filterMonth) return false;
    if (filterYear && yearKey !== filterYear) return false;
    if (startDate && dayKey < startDate) return false;
    if (endDate && dayKey > endDate) return false;
    return true;
  });

  const allDates = movimientos
    .map((m) => parseLocalDate(m.fecha_movimiento))
    .filter(Boolean)
    .map(toDayKey)
    .sort();

  const minAvailableDay = allDates[0] || "2026-11-30";
  const maxAvailableDay = allDates[allDates.length - 1] || "2026-12-13";

  let effectiveStart = startDate || minAvailableDay;
  let effectiveEnd = endDate || maxAvailableDay;

  if (filterDay) {
    effectiveStart = filterDay;
    effectiveEnd = filterDay;
  } else if (filterMonth) {
    const [yy, mm] = filterMonth.split("-");
    const lastDay = new Date(Number(yy), Number(mm), 0).getDate();
    effectiveStart = `${yy}-${mm}-01`;
    effectiveEnd = `${yy}-${mm}-${String(lastDay).padStart(2, "0")}`;
  } else if (filterYear) {
    effectiveStart = `${filterYear}-01-01`;
    effectiveEnd = `${filterYear}-12-31`;
  }

  const rangeDates = filterWeek
    ? [...new Set(filteredMovs.map((m) => toDayKey(parseLocalDate(m.fecha_movimiento))).filter(Boolean))].sort()
    : generateDateRange(effectiveStart, effectiveEnd);

  const days = rangeDates.length ? rangeDates : [maxAvailableDay];
  const numDays = Math.max(1, days.length);

  const egresos = filteredMovs.filter((m) => m.tipo === "EGRESO");
  const ingresos = filteredMovs.filter((m) => m.tipo === "INGRESO");

  let valorInventarioCosto = 0;
  let valorInventarioPvpDetalle = 0;
  let valorStockInicialCosto = 0;
  let skusEnQuiebre = 0;
  let skusEnAlerta = 0;

  const statsBySku = new Map();
  for (const p of productos) {
    const stockActual = Number(p.stock_actual || 0);
    const stockInicial = Number(p.stock_inicial || 0);
    const costoUnit = Number(p.costo_unitario || 0);
    const pvpUnit = Number(p.precio_venta_unidad || 0);

    valorInventarioCosto += stockActual * costoUnit;
    valorInventarioPvpDetalle += stockActual * pvpUnit;
    valorStockInicialCosto += stockInicial * costoUnit;

    if (stockActual <= 0) skusEnQuiebre++;
    if (stockActual <= Number(p.stock_minimo || 0)) skusEnAlerta++;

    statsBySku.set(p.id, {
      producto: p,
      unidadesVendidasBase: 0,
      ingresosVenta$: 0,
      cogs$: 0,
      compras$: 0,
      egresosVentaDetalle$: 0,
      egresosVentaManip$: 0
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
    const dObj = parseLocalDate(m.fecha_movimiento);
    const dayKey = dObj ? toDayKey(dObj) : "";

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
      if (m.unidad_operada === "MANIPULACION") {
        entry.egresosVentaManip$ += valorMov;
      } else {
        entry.egresosVentaDetalle$ += valorMov;
      }
    }
  }

  for (const m of ingresos) {
    const valorMov = Number(m.valor_total_movimiento || 0);
    const dObj = parseLocalDate(m.fecha_movimiento);
    const dayKey = dObj ? toDayKey(dObj) : "";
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
  const consumoDiarioCosto$ = totalCogs$ / numDays;
  const coberturaDiasGlobal = consumoDiarioCosto$ > 0 ? valorInventarioCosto / consumoDiarioCosto$ : 0;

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

  // Pronóstico base interno (PMS 3 días y SES alfa 0.30) sin controles manuales en pantalla
  const n = Math.min(3, serieVentas$.length);
  const a = 0.3;

  const pmsSerie = serieVentas$.map((_, idx) => {
    if (idx + 1 < n) return null;
    const slice = serieVentas$.slice(idx + 1 - n, idx + 1);
    return Number((slice.reduce((acc, v) => acc + v, 0) / n).toFixed(2));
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

  // Cálculo analítico de Stock de Seguridad y ROP por SKU
  const skuAnalyticsRows = [...statsBySku.values()].map((item) => {
    const p = item.producto;
    const leadTime = Number(p.lead_time_dias || 1);
    const stockActual = Number(p.stock_actual || 0);
    const demDiaria = item.unidadesVendidasBase / numDays;

    // Stock de Seguridad calculado analíticamente (Z = 1.65, variabilidad de demanda y lead time)
    const sigmaDemanda = Math.max(0.25, demDiaria * 0.45);
    const stockSeguridad = Number((1.65 * sigmaDemanda * Math.sqrt(Math.max(1, leadTime))).toFixed(2));
    const rop = Number((demDiaria * leadTime + stockSeguridad).toFixed(2));
    const margenSku$ = item.ingresosVenta$ - item.cogs$;

    return {
      id: p.id,
      codigo_sku: p.codigo_sku,
      nombre: p.nombre,
      categoria: p.categoria,
      unidad_medida: p.unidad_medida,
      unidad_manipulacion: p.unidad_manipulacion,
      stock_actual: stockActual,
      demDiaria: Number(demDiaria.toFixed(2)),
      leadTime,
      stockSeguridad,
      rop,
      ingresosVenta$: Number(item.ingresosVenta$.toFixed(2)),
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
    kpis: {
      valorInventarioCosto,
      valorInventarioPvpDetalle,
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
      countC,
      diasAnalizados: numDays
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
