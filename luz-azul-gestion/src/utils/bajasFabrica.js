// Bajas de fábrica (Ensemble BajasFabrica/*, migración 036). Casa Central, permiso BajasFabrica.
// No llevan aprobación: al guardar, Ensemble fija los precios de la lista del concepto y en segundo plano mueve el
// stock y genera el asiento (sin IVA) en Simple Tempo; al terminar manda el mail del tipo de notificación 8.

export { formatearCantidad, formatearImporte } from './insumos'

// Estados de BajasFabricaPlanillas.Estado
export const ESTADO_BAJA = { PROCESANDO: 1, PROCESADA: 2, CON_ERRORES: 3 }

const ESTADOS = {
  [ESTADO_BAJA.PROCESANDO]: { texto: 'Procesando', variant: 'info' },
  [ESTADO_BAJA.PROCESADA]: { texto: 'Procesada', variant: 'success' },
  [ESTADO_BAJA.CON_ERRORES]: { texto: 'Con errores', variant: 'danger' },
}

export const estadoPlanillaBaja = (estado) => ESTADOS[estado] ?? { texto: `Estado ${estado}`, variant: 'secondary' }

// Planillas que todavía no terminaron bien
export const planillaBajaPendiente = (planilla) =>
  [ESTADO_BAJA.PROCESANDO, ESTADO_BAJA.CON_ERRORES].includes(planilla?.Estado)

// Igual que Ensemble (BajasFabricaModel.MinutosProcesoTrabado): pasado este tiempo procesando, se puede reintentar
export const MINUTOS_PROCESO_TRABADO = 30

export const planillaBajaTrabada = (planilla) => {
  if (planilla?.Estado !== ESTADO_BAJA.PROCESANDO || !planilla.ProcesandoDesde) return false
  return Date.now() - new Date(planilla.ProcesandoDesde).getTime() > MINUTOS_PROCESO_TRABADO * 60000
}

// Redondeo a centavos alejándose del cero, como ROUND de SQL Server y MidpointRounding.AwayFromZero
export const redondear2 = (valor) => Math.sign(valor) * Math.round((Math.abs(valor) + Number.EPSILON) * 100) / 100

// Cantidad con hasta 4 decimales, como la guarda Ensemble
export const redondear4 = (valor) => Math.sign(valor) * Math.round((Math.abs(valor) + Number.EPSILON) * 10000) / 10000

// Subtotal de un renglón: cantidad por precio, redondeado a centavos (el asiento suma estos subtotales sin IVA)
export const subtotalBaja = (cantidad, precio) => redondear2(Number(cantidad) * Number(precio ?? 0))

// Resultado del movimiento de stock de un renglón guardado. Igual que BajasFabricaDocumentos.TextoStock.
export const textoStock = (renglon) => {
  if (renglon.MovimientoOK) return 'Descontado'
  return renglon.ErrorMovimiento ? `Error: ${renglon.ErrorMovimiento}` : 'Pendiente'
}
