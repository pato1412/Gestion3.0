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
