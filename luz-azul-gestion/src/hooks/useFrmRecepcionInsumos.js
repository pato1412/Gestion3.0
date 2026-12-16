import { useCallback, useEffect, useRef, useState } from 'react'
import { apiFetch, API_URLS } from '../config/api'
import { useModal } from '../contexts/ModalContext'
import { getErrorMessage } from '../utils/planillaItems'
import {
  agruparPorConcepto,
  asientoDeRenglones,
  asociacionDe,
  descargarExcelRecepcionInsumos,
  ESTADO_INSUMOS,
  formatearImporte,
  productosDelCatalogo,
  sectoresDelProducto,
} from '../utils/insumos'
import { LARGO_LOTE, LARGO_OBSERVACION } from './useFrmInsumos'

// Mientras la planilla se procesa en Simple Tempo se vuelve a consultar cada tantos milisegundos
const INTERVALO_SEGUIMIENTO = 3000
// Igual que Ensemble (InsumosModel.MinutosProcesoTrabado): pasado este tiempo procesando, se puede reintentar
const MINUTOS_PROCESO_TRABADO = 30
const LARGO_MOTIVO = 250

const nuevaClave = () => `n-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

const FORM_VACIO = { producto: [], cantidad: '', sectorId: '', lote: '', observaciones: '' }

// Renglón guardado -> renglón editable (los valores del formulario van como texto)
const aEditable = (r) => ({
  clave: `r-${r.Renglon}`,
  Renglon: r.Renglon,
  ProductoId: r.ProductoId,
  Descripcion: r.Producto ?? '',
  Cantidad: String(r.Cantidad),
  SectorId: String(r.SectorId),
  Lote: r.Lote ?? '',
  Observaciones: r.Observaciones ?? '',
  Quitado: Boolean(r.Quitado),
  Agregado: false,
  original: { Cantidad: Number(r.Cantidad), SectorId: r.SectorId, Sector: r.Sector ?? '', Lote: r.Lote ?? '', Observaciones: r.Observaciones ?? '' },
})

const numero = (texto) => Number(String(texto).replace(',', '.'))

// El renglón cambió respecto de lo que cargó el usuario
export const renglonCambiado = (r) =>
  Boolean(r.original) && (
    numero(r.Cantidad) !== r.original.Cantidad ||
    Number(r.SectorId) !== r.original.SectorId ||
    r.Lote.trim() !== r.original.Lote ||
    r.Observaciones.trim() !== r.original.Observaciones
  )

export const useFrmRecepcionInsumos = (id) => {
  const [catalogo, setCatalogo] = useState({ sectores: [], asociaciones: [], conceptos: [] })
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true)
  const [errorCatalogo, setErrorCatalogo] = useState(null)
  const [datos, setDatos] = useState({ id: null, planilla: null, detalle: [], trabada: false })
  const [recarga, setRecarga] = useState(0)
  const [renglones, setRenglones] = useState([])
  const [precios, setPrecios] = useState({})
  const [errorPrecios, setErrorPrecios] = useState(null)
  const [form, setForm] = useState(FORM_VACIO)
  const [errores, setErrores] = useState({})
  const [erroresRenglones, setErroresRenglones] = useState({})
  const [accion, setAccion] = useState(null)
  const [error, setError] = useState(null)
  const [mensaje, setMensaje] = useState(null)

  const inputRefProducto = useRef(null)
  const inputRefCantidad = useRef(null)
  const { openModal } = useModal()

  const { sectores, asociaciones, conceptos } = catalogo
  const cargandoPlanilla = datos.id !== id
  const planilla = cargandoPlanilla ? null : datos.planilla
  const detalle = cargandoPlanilla ? [] : datos.detalle
  const editable = planilla?.Estado === ESTADO_INSUMOS.CARGADA

  // Precios sin IVA (lista de costo o precio de compra) con el establecimiento y el depósito de la planilla
  const valorizar = useCallback(async (planillaId, productosIds) => {
    if (productosIds.length === 0) return
    try {
      const data = await apiFetch(API_URLS.ValorizarRecepcionInsumos, {
        method: 'POST',
        body: JSON.stringify({ InsumosPlanillaId: planillaId, ProductosIds: productosIds })
      })
      const nuevos = {}
      ;(Array.isArray(data) ? data : []).forEach((p) => { nuevos[p.ProductoId] = { Precio: p.Precio, Origen: p.Origen } })
      setPrecios((anteriores) => ({ ...anteriores, ...nuevos }))
      setErrorPrecios(null)
    } catch (err) {
      setErrorPrecios(`No se pudieron consultar los precios en Simple Tempo: el asiento no se puede calcular. ${getErrorMessage(err)}`)
    }
  }, [])

  // Sectores, asociaciones y conceptos con sus cuentas
  useEffect(() => {
    let cancelado = false
    apiFetch(API_URLS.GetCatalogoRecepcionInsumos)
      .then((data) => {
        if (cancelado) return
        setCatalogo({
          sectores: Array.isArray(data?.Sectores) ? data.Sectores : [],
          asociaciones: Array.isArray(data?.Asociaciones) ? data.Asociaciones : [],
          conceptos: Array.isArray(data?.Conceptos) ? data.Conceptos : [],
        })
      })
      .catch((err) => { if (!cancelado) setErrorCatalogo(`No se pudieron cargar los productos de insumos. ${getErrorMessage(err)}`) })
      .finally(() => { if (!cancelado) setCargandoCatalogo(false) })
    return () => { cancelado = true }
  }, [])

  // Planilla (y de nuevo después de cada acción o mientras se procesa)
  useEffect(() => {
    let cancelado = false
    apiFetch(`${API_URLS.GetPlanillaRecepcionInsumos}?Id=${encodeURIComponent(id)}`)
      .then((data) => {
        if (cancelado) return
        const cabecera = data?.Planilla ?? null
        const filas = Array.isArray(data?.Detalle) ? data.Detalle : []
        const desde = cabecera?.ProcesandoDesde ? new Date(cabecera.ProcesandoDesde).getTime() : null
        const trabada = cabecera?.Estado === ESTADO_INSUMOS.PROCESANDO && desde != null && Date.now() - desde > MINUTOS_PROCESO_TRABADO * 60000
        setDatos({ id, planilla: cabecera, detalle: filas, trabada })
        if (cabecera?.Estado === ESTADO_INSUMOS.CARGADA) {
          setRenglones(filas.map(aEditable))
          valorizar(cabecera.InsumosPlanillaId, [...new Set(filas.map((r) => r.ProductoId))])
        }
      })
      .catch((err) => {
        if (cancelado) return
        setDatos({ id, planilla: null, detalle: [], trabada: false })
        setError(`No se pudo cargar la planilla. ${getErrorMessage(err)}`)
      })
    return () => { cancelado = true }
  }, [id, recarga, valorizar])

  // Seguimiento del procesamiento en Simple Tempo
  const estadoPlanilla = planilla?.Estado
  useEffect(() => {
    if (estadoPlanilla !== ESTADO_INSUMOS.PROCESANDO) return undefined
    const temporizador = setTimeout(() => setRecarga((n) => n + 1), INTERVALO_SEGUIMIENTO)
    return () => clearTimeout(temporizador)
  }, [estadoPlanilla, datos])

  // ---------------------------------------------------------------- Renglones editables

  const productos = productosDelCatalogo(asociaciones)
  const conceptoDe = (productoId, sectorId) => asociacionDe(asociaciones, productoId, sectorId)
  const sectoresDe = (productoId) => sectoresDelProducto(asociaciones, sectores, productoId)

  // Renglones con lo calculado: concepto actual y precio
  const renglonesCalculados = renglones.map((r) => {
    const asociacion = r.SectorId ? conceptoDe(r.ProductoId, r.SectorId) : null
    return {
      ...r,
      asociacion,
      ConfigId: asociacion?.ConfigId ?? null,
      Concepto: asociacion?.Concepto ?? null,
      SinConcepto: !asociacion,
      Precio: precios[r.ProductoId]?.Precio ?? null,
      OrigenPrecio: precios[r.ProductoId]?.Origen ?? null,
      cambiado: renglonCambiado(r),
    }
  })

  // Al cambiar el sector cambia el concepto y el renglón pasa solo al grupo que le corresponde
  const grupos = agruparPorConcepto(editable ? renglonesCalculados : detalle)

  const asientoPrevio = editable
    ? asientoDeRenglones(renglonesCalculados.map((r) => ({ ...r, Cantidad: numero(r.Cantidad) })), conceptos)
    : asientoDeRenglones(detalle.map((r) => ({ ...r, Precio: r.PrecioUnitario })), conceptos)

  const cambiarRenglon = (clave, campo, valor) =>
    setRenglones((anteriores) => anteriores.map((r) => (r.clave === clave ? { ...r, [campo]: valor } : r)))

  // Un renglón guardado se marca como quitado (queda registrado); uno agregado se borra
  const quitarRenglon = (clave) =>
    setRenglones((anteriores) => anteriores
      .filter((r) => !(r.clave === clave && r.Agregado))
      .map((r) => (r.clave === clave ? { ...r, Quitado: true } : r)))

  const restaurarRenglon = (clave) => cambiarRenglon(clave, 'Quitado', false)

  // Vuelve a los valores que cargó el usuario
  const deshacerCambios = (clave) =>
    setRenglones((anteriores) => anteriores.map((r) => (r.clave === clave && r.original
      ? { ...r, Cantidad: String(r.original.Cantidad), SectorId: String(r.original.SectorId), Lote: r.original.Lote, Observaciones: r.original.Observaciones }
      : r)))

  // ---------------------------------------------------------------- Agregar renglón

  const productoElegido = form.producto[0] ?? null
  const sectoresDisponibles = sectoresDe(productoElegido?.ProductoId)
  const asociacionElegida = productoElegido && form.sectorId ? conceptoDe(productoElegido.ProductoId, form.sectorId) : null

  const cambiarCampo = (campo, valor) => setForm((anterior) => ({ ...anterior, [campo]: valor }))

  const cambiarProducto = (seleccion) => {
    const producto = seleccion[0]
    setForm((anterior) => {
      const permitidos = sectoresDe(producto?.ProductoId)
      const sectorValido = permitidos.some((s) => String(s.SectorId) === String(anterior.sectorId))
      return { ...anterior, producto: seleccion, sectorId: sectorValido ? anterior.sectorId : '' }
    })
    if (producto) inputRefCantidad.current?.focus()
  }

  const agregar = (e) => {
    e?.preventDefault()
    const cantidad = numero(form.cantidad)
    const nuevos = {}
    if (!productoElegido) nuevos.producto = 'Elegí el producto.'
    if (!(cantidad > 0)) nuevos.cantidad = 'Ingresá una cantidad mayor a cero.'
    if (!form.sectorId) nuevos.sectorId = 'Elegí el sector.'
    if (form.lote.trim().length > LARGO_LOTE) nuevos.lote = `Hasta ${LARGO_LOTE} caracteres.`
    if (form.observaciones.trim().length > LARGO_OBSERVACION) nuevos.observaciones = `Hasta ${LARGO_OBSERVACION} caracteres.`
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0) return

    setRenglones((anteriores) => [...anteriores, {
      clave: nuevaClave(),
      Renglon: 0,
      ProductoId: productoElegido.ProductoId,
      Descripcion: productoElegido.Descripcion,
      Cantidad: String(cantidad),
      SectorId: String(form.sectorId),
      Lote: form.lote.trim(),
      Observaciones: form.observaciones.trim(),
      Quitado: false,
      Agregado: true,
      original: null,
    }])
    if (!precios[productoElegido.ProductoId]) valorizar(planilla.InsumosPlanillaId, [productoElegido.ProductoId])
    setForm((anterior) => ({ ...FORM_VACIO, sectorId: anterior.sectorId }))
    inputRefProducto.current?.clear?.()
    inputRefProducto.current?.focus?.()
  }

  // ---------------------------------------------------------------- Acciones

  const validarRenglones = () => {
    const nuevos = {}
    renglonesCalculados.filter((r) => !r.Quitado).forEach((r) => {
      if (!(numero(r.Cantidad) > 0)) nuevos[r.clave] = 'La cantidad tiene que ser mayor a cero.'
      else if (!r.SectorId) nuevos[r.clave] = 'Elegí el sector.'
      else if (!r.asociacion) nuevos[r.clave] = 'El producto no se carga en ese sector.'
      else if (r.Lote.trim().length > LARGO_LOTE) nuevos[r.clave] = `El lote puede tener hasta ${LARGO_LOTE} caracteres.`
      else if (r.Observaciones.trim().length > LARGO_OBSERVACION) nuevos[r.clave] = `La observación puede tener hasta ${LARGO_OBSERVACION} caracteres.`
    })
    setErroresRenglones(nuevos)
    return Object.keys(nuevos).length === 0
  }

  const ejecutar = async (nombre, url, cuerpo) => {
    setAccion(nombre)
    setError(null)
    setMensaje(null)
    try {
      const respuesta = await apiFetch(url, { method: 'POST', body: JSON.stringify(cuerpo) })
      if (!respuesta?.bok) {
        setError(respuesta?.message || 'No se pudo completar la acción.')
        return
      }
      setMensaje(respuesta.message)
      setRecarga((n) => n + 1)
    } catch (err) {
      setError(`No se pudo completar la acción. ${getErrorMessage(err)}`)
    } finally {
      setAccion(null)
    }
  }

  const confirmar = () => ejecutar('confirmar', API_URLS.ConfirmarRecepcionInsumos, {
    InsumosPlanillaId: planilla.InsumosPlanillaId,
    Detalle: renglones.map((r) => ({
      Renglon: r.Renglon,
      ProductoId: r.ProductoId,
      Cantidad: numero(r.Cantidad),
      SectorId: Number(r.SectorId) || 0,
      Lote: r.Lote.trim() || null,
      Observaciones: r.Observaciones.trim() || null,
      Quitado: r.Quitado,
    })),
  })

  const pedirConfirmacion = () => {
    setError(null)
    if (!validarRenglones()) {
      setError('Hay renglones con errores: corregilos antes de confirmar.')
      return
    }
    const vigentes = renglonesCalculados.filter((r) => !r.Quitado)
    if (vigentes.length === 0) {
      setError('No queda ningún renglón: si la planilla no corresponde, rechazala.')
      return
    }
    if (errorPrecios || asientoPrevio.sinPrecio.length > 0) {
      setError(errorPrecios ?? `Estos productos no tienen precio en Simple Tempo: ${asientoPrevio.sinPrecio.join(', ')}.`)
      return
    }
    const procesan = vigentes.filter((r) => r.ConfigId != null).length
    const texto = procesan > 0
      ? `Se van a descontar del stock ${procesan} ${procesan === 1 ? 'renglón' : 'renglones'} y se va a generar un asiento por ${formatearImporte(asientoPrevio.total)} (sin IVA) en Simple Tempo. ¿Seguir?`
      : 'Ningún renglón mueve stock (todos se descuentan por fórmula): la planilla queda solo como registro. ¿Seguir?'
    openModal('Confirmar la recepción', texto, confirmar)
  }

  const pedirRechazo = () => {
    setError(null)
    openModal(
      'Rechazar la planilla',
      'La planilla no se procesa en Simple Tempo. Escribí el motivo (lo ve quien la cargó).',
      (motivo) => {
        const texto = (motivo ?? '').trim()
        if (!texto) {
          setError('Para rechazar la planilla tenés que escribir el motivo.')
          return
        }
        if (texto.length > LARGO_MOTIVO) {
          setError(`El motivo puede tener hasta ${LARGO_MOTIVO} caracteres.`)
          return
        }
        ejecutar('rechazar', API_URLS.RechazarRecepcionInsumos, { InsumosPlanillaId: planilla.InsumosPlanillaId, Motivo: texto })
      },
      true,
      'Motivo',
      'Motivo del rechazo:'
    )
  }

  const reintentar = () => ejecutar('reintentar', API_URLS.ReintentarRecepcionInsumos, { InsumosPlanillaId: planilla.InsumosPlanillaId })

  const descargar = async () => {
    setAccion('descargar')
    setError(null)
    try {
      await descargarExcelRecepcionInsumos(Number(id))
    } catch (err) {
      setError(`No se pudo descargar el Excel. ${getErrorMessage(err)}`)
    } finally {
      setAccion(null)
    }
  }

  const MENSAJES = {
    confirmar: 'Confirmando la planilla...',
    rechazar: 'Rechazando la planilla...',
    reintentar: 'Reintentando...',
    descargar: 'Generando el Excel...',
  }

  return {
    planilla,
    detalle,
    editable,
    trabada: !cargandoPlanilla && datos.trabada,
    renglones: renglonesCalculados,
    grupos,
    erroresRenglones,
    sectores,
    sectoresDe,
    cambiarRenglon,
    quitarRenglon,
    restaurarRenglon,
    deshacerCambios,
    productos,
    sectoresDisponibles,
    asociacionElegida,
    form,
    errores,
    cambiarCampo,
    cambiarProducto,
    agregar,
    asientoPrevio,
    errorPrecios,
    pedirConfirmacion,
    pedirRechazo,
    reintentar,
    descargar,
    error,
    cerrarError: () => setError(null),
    mensaje,
    cerrarMensaje: () => setMensaje(null),
    errorCatalogo,
    isLoading: cargandoCatalogo || cargandoPlanilla || accion !== null,
    loadingMessage: accion ? MENSAJES[accion] : 'Cargando la planilla...',
    inputRefProducto,
    inputRefCantidad,
  }
}
