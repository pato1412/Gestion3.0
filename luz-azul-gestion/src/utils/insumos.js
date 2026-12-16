import { API_URLS, apiFetchBlob, guardarBlob } from '../config/api'

// Carga de insumos (Ensemble Insumos/*, migración 030). Cada producto tiene asociaciones por sector
// (RelInsumosSectoresProductos): SectorId null = cualquier sector; ConfigId null = se descuenta por fórmula.

export const TEXTO_FORMULA = 'Se descuenta por fórmula'

// Productos que se pueden cargar (los que tienen alguna asociación), sin repetir y ordenados por código
export const productosDelCatalogo = (asociaciones) => {
  const porId = new Map()
  asociaciones.forEach((a) => {
    if (!porId.has(a.ProductoId)) porId.set(a.ProductoId, { ProductoId: a.ProductoId, Descripcion: a.Producto ?? '' })
  })
  return [...porId.values()].sort((a, b) => a.ProductoId.localeCompare(b.ProductoId))
}

const asociacionesDe = (asociaciones, productoId) => asociaciones.filter((a) => a.ProductoId === productoId)

// Sectores en los que se puede cargar el producto: todos si tiene concepto para cualquier sector;
// si no, solo los que tiene configurados (así ningún renglón queda sin concepto)
export const sectoresDelProducto = (asociaciones, sectores, productoId) => {
  if (!productoId) return sectores
  const delProducto = asociacionesDe(asociaciones, productoId)
  if (delProducto.some((a) => a.SectorId == null)) return sectores
  return sectores.filter((s) => delProducto.some((a) => a.SectorId === s.SectorId))
}

// Asociación que corresponde: la del sector o, si no hay, la de cualquier sector. Igual que Ensemble al guardar.
export const asociacionDe = (asociaciones, productoId, sectorId) => {
  const delProducto = asociacionesDe(asociaciones, productoId)
  return delProducto.find((a) => a.SectorId === Number(sectorId)) ?? delProducto.find((a) => a.SectorId == null) ?? null
}

// Texto del concepto de una asociación o de un renglón guardado
export const textoConcepto = (fila) => {
  if (!fila) return 'Sin concepto'
  return fila.ConfigId == null ? TEXTO_FORMULA : (fila.Concepto ?? `Concepto ${fila.ConfigId}`)
}

export const formatearCantidad = (valor) =>
  Number(valor).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 4 })

// Excel de una planilla (detalle y total por concepto), armado en Ensemble
export const descargarExcelInsumos = async (planillaId) => {
  const nombre = `Insumos_${planillaId}.xlsx`
  const blob = await apiFetchBlob(API_URLS.DownloadPlanillaInsumos, {
    method: 'POST',
    body: JSON.stringify({ id: planillaId, NombreArchivo: nombre })
  })
  guardarBlob(blob, nombre)
}

// ------------------------------------------------------------ Recepción (Casa Central, migración 033)

// Estados de InsumosPlanillas.Estado
export const ESTADO_INSUMOS = { CARGADA: 0, PROCESANDO: 1, PROCESADA: 2, CON_ERRORES: 3, RECHAZADA: 9 }

const ESTADOS = {
  [ESTADO_INSUMOS.CARGADA]: { texto: 'Pendiente de recepción', variant: 'warning' },
  [ESTADO_INSUMOS.PROCESANDO]: { texto: 'Procesando', variant: 'info' },
  [ESTADO_INSUMOS.PROCESADA]: { texto: 'Procesada', variant: 'success' },
  [ESTADO_INSUMOS.CON_ERRORES]: { texto: 'Con errores', variant: 'danger' },
  [ESTADO_INSUMOS.RECHAZADA]: { texto: 'Rechazada', variant: 'secondary' },
}

export const estadoPlanillaInsumos = (estado) => ESTADOS[estado] ?? { texto: `Estado ${estado}`, variant: 'secondary' }

// Planillas que todavía requieren algo en la recepción
export const planillaPendiente = (planilla) =>
  [ESTADO_INSUMOS.CARGADA, ESTADO_INSUMOS.PROCESANDO, ESTADO_INSUMOS.CON_ERRORES].includes(planilla?.Estado)

export const formatearImporte = (valor) =>
  Number(valor ?? 0).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Subtotal sin IVA redondeado a centavos, como el asiento de Ensemble (InsumosDocumentos.Subtotal)
export const subtotalInsumo = (cantidad, precio) => {
  const valor = Number(cantidad) * Number(precio ?? 0)
  return Math.sign(valor) * Math.round((Math.abs(valor) + Number.EPSILON) * 100) / 100
}

// Un renglón mueve stock y va al asiento si tiene concepto y no está quitado
export const renglonProcesa = (renglon) => !renglon.Quitado && renglon.ConfigId != null

// Renglones agrupados por concepto para mostrarlos en la recepción: primero los que no tienen concepto (hay que
// corregir el sector), después los conceptos por nombre, como el asiento, y al final los que son solo registro.
// Dentro de cada concepto queda el orden de carga. SinConcepto: el producto no se carga en ese sector.
export const agruparPorConcepto = (renglones) => {
  const grupos = new Map()
  renglones.forEach((r) => {
    const orden = r.SinConcepto ? 0 : r.ConfigId != null ? 1 : 2
    const clave = orden === 1 ? `concepto-${r.ConfigId}` : orden === 0 ? 'sin-concepto' : 'solo-registro'
    if (!grupos.has(clave)) grupos.set(clave, { clave, orden, Concepto: orden === 1 ? textoConcepto(r) : '', renglones: [] })
    grupos.get(clave).renglones.push(r)
  })
  return [...grupos.values()].sort((a, b) => a.orden - b.orden || a.Concepto.localeCompare(b.Concepto))
}

// Asiento que se genera con los renglones que procesan: un débito por concepto y los créditos por cuenta.
// renglones: [{ ProductoId, Cantidad, ConfigId, Quitado, Precio }]; conceptos: los de GetCatalogo (con cuentas).
export const asientoDeRenglones = (renglones, conceptos) => {
  const porConcepto = new Map()
  const sinPrecio = new Set()
  renglones.filter(renglonProcesa).forEach((r) => {
    if (r.Precio == null) {
      sinPrecio.add(r.ProductoId)
      return
    }
    const concepto = conceptos.find((c) => c.ConfigId === r.ConfigId)
    const actual = porConcepto.get(r.ConfigId) ?? {
      ConfigId: r.ConfigId,
      Concepto: concepto?.Descripcion ?? `Concepto ${r.ConfigId}`,
      CuentaDebe: concepto?.STCuentaIdDebe ?? '',
      CuentaHaber: concepto?.STCuentaIdHaber ?? '',
      Total: 0,
    }
    actual.Total = Math.round((actual.Total + subtotalInsumo(r.Cantidad, r.Precio)) * 100) / 100
    porConcepto.set(r.ConfigId, actual)
  })
  const lineas = [...porConcepto.values()].sort((a, b) => a.Concepto.localeCompare(b.Concepto))
  const total = Math.round(lineas.reduce((suma, l) => suma + l.Total, 0) * 100) / 100
  return { lineas, total, sinPrecio: [...sinPrecio] }
}

// Qué se hizo con un renglón guardado en la recepción ('' si nada). Igual que InsumosDocumentos.TextoRecepcion.
export const textoRecepcion = (r) => {
  if (r.Agregado) return 'Agregado en la recepción'
  const cambios = []
  if (r.Modificado) {
    if (r.CantidadOriginal != null && Number(r.CantidadOriginal) !== Number(r.Cantidad)) {
      cambios.push(`cantidad ${formatearCantidad(r.CantidadOriginal)} → ${formatearCantidad(r.Cantidad)}`)
    }
    if (r.SectorIdOriginal != null && r.SectorIdOriginal !== r.SectorId) {
      cambios.push(`sector ${r.SectorOriginal ?? r.SectorIdOriginal} → ${r.Sector}`)
    }
    if ((r.LoteOriginal ?? '') !== (r.Lote ?? '')) cambios.push(`lote "${r.LoteOriginal ?? ''}" → "${r.Lote ?? ''}"`)
    if ((r.ObservacionesOriginal ?? '') !== (r.Observaciones ?? '')) cambios.push('observación cambiada')
  }
  const texto = cambios.length > 0 ? `Cambió ${cambios.join(', ')}` : ''
  if (r.Quitado) return texto ? `Quitado en la recepción; ${texto}` : 'Quitado en la recepción'
  return texto
}

// Resultado del movimiento de stock de un renglón guardado ('' si no corresponde todavía)
export const textoStock = (r, estadoPlanilla) => {
  if (!renglonProcesa(r) || estadoPlanilla === ESTADO_INSUMOS.CARGADA || estadoPlanilla === ESTADO_INSUMOS.RECHAZADA) return ''
  if (r.MovimientoOK) return 'Descontado'
  return r.ErrorMovimiento ? `Error: ${r.ErrorMovimiento}` : 'Pendiente'
}

// Excel de una planilla desde la recepción (cualquier establecimiento)
export const descargarExcelRecepcionInsumos = async (planillaId) => {
  const nombre = `Insumos_${planillaId}.xlsx`
  const blob = await apiFetchBlob(API_URLS.DownloadRecepcionInsumos, {
    method: 'POST',
    body: JSON.stringify({ id: planillaId, NombreArchivo: nombre })
  })
  guardarBlob(blob, nombre)
}
