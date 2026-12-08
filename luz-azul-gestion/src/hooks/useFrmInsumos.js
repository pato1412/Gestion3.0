import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch, API_URLS } from '../config/api'
import { useDeposito } from '../contexts/DepositoContext'
import { useModal } from '../contexts/ModalContext'
import { useAuth } from '../contexts/AuthContext'
import { clearPlanillaDraft, usePlanillaDraftPersistence } from './usePlanillaDraftPersistence'
import { getErrorMessage } from '../utils/planillaItems'
import { asociacionDe, productosDelCatalogo, sectoresDelProducto } from '../utils/insumos'

// Borrador propio de la carga de insumos (localStorage, por depósito). Se guarda en cada cambio y se
// recupera al volver al formulario o al recargar la página, hasta 24 horas después del último cambio.
const STORAGE_KEY = 'insumosItems'

// Largos de InsumosPlanillasDetalle (migración 030). El backend los vuelve a validar.
export const LARGO_LOTE = 50
export const LARGO_OBSERVACION = 250

const nuevoId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

const FORM_VACIO = { producto: [], cantidad: '', sectorId: '', lote: '', observaciones: '' }

export const useFrmInsumos = () => {
  const [sectores, setSectores] = useState([])
  const [asociaciones, setAsociaciones] = useState([])
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true)
  const [errorCatalogo, setErrorCatalogo] = useState(null)
  const [items, setItems] = useState([])
  const [form, setForm] = useState(FORM_VACIO)
  const [errores, setErrores] = useState({})
  const [lastSavedTime, setLastSavedTime] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  const inputRefProducto = useRef(null)
  const inputRefCantidad = useRef(null)

  const { DepositoId } = useDeposito()
  const { openModal } = useModal()
  const { user } = useAuth()
  const navigate = useNavigate()

  usePlanillaDraftPersistence({
    DepositoId,
    items,
    setItems,
    setLastSavedTime,
    openModal,
    storageKey: STORAGE_KEY,
    reloadConfirmMessage:
      'Hay insumos cargados sin guardar. Quedan guardados en esta computadora, pero ¿querés recargar la página igual?'
  })

  // Productos habilitados, sectores activos y concepto de cada producto por sector
  useEffect(() => {
    let cancelado = false
    apiFetch(API_URLS.GetCatalogoInsumos)
      .then((data) => {
        if (cancelado) return
        setSectores(Array.isArray(data?.Sectores) ? data.Sectores : [])
        setAsociaciones(Array.isArray(data?.Asociaciones) ? data.Asociaciones : [])
      })
      .catch((err) => { if (!cancelado) setErrorCatalogo(`No se pudieron cargar los productos de insumos. ${getErrorMessage(err)}`) })
      .finally(() => { if (!cancelado) setCargandoCatalogo(false) })
    return () => { cancelado = true }
  }, [])

  const productos = productosDelCatalogo(asociaciones)
  const productoElegido = form.producto[0] ?? null
  const sectoresDisponibles = sectoresDelProducto(asociaciones, sectores, productoElegido?.ProductoId)
  const asociacionElegida = productoElegido && form.sectorId ? asociacionDe(asociaciones, productoElegido.ProductoId, form.sectorId) : null
  const conceptoDeItem = (item) => asociacionDe(asociaciones, item.ProductoId, item.SectorId)

  const cambiarCampo = (campo, valor) => setForm((anterior) => ({ ...anterior, [campo]: valor }))

  // Al cambiar de producto, si el sector elegido no corresponde al nuevo producto se limpia
  const cambiarProducto = (seleccion) => {
    const producto = seleccion[0]
    setForm((anterior) => {
      const permitidos = sectoresDelProducto(asociaciones, sectores, producto?.ProductoId)
      const sectorValido = permitidos.some((s) => String(s.SectorId) === String(anterior.sectorId))
      return { ...anterior, producto: seleccion, sectorId: sectorValido ? anterior.sectorId : '' }
    })
    if (producto) inputRefCantidad.current?.focus()
  }

  const agregar = (e) => {
    e?.preventDefault()
    const cantidad = Number(String(form.cantidad).replace(',', '.'))
    const nuevos = {}
    if (!productoElegido) nuevos.producto = 'Elegí el producto.'
    if (!(cantidad > 0)) nuevos.cantidad = 'Ingresá una cantidad mayor a cero.'
    if (!form.sectorId) nuevos.sectorId = 'Elegí el sector.'
    if (form.lote.trim().length > LARGO_LOTE) nuevos.lote = `Hasta ${LARGO_LOTE} caracteres.`
    if (form.observaciones.trim().length > LARGO_OBSERVACION) nuevos.observaciones = `Hasta ${LARGO_OBSERVACION} caracteres.`
    setErrores(nuevos)
    if (Object.keys(nuevos).length > 0) return

    const sector = sectores.find((s) => String(s.SectorId) === String(form.sectorId))
    setItems((anteriores) => [...anteriores, {
      id: nuevoId(),
      ProductoId: productoElegido.ProductoId,
      Descripcion: productoElegido.Descripcion,
      Cantidad: cantidad,
      SectorId: Number(form.sectorId),
      Sector: sector?.Descripcion ?? '',
      Lote: form.lote.trim(),
      Observaciones: form.observaciones.trim(),
      Agregado: new Date().toISOString(),
    }])
    // Queda el sector elegido: suele cargar varios productos seguidos para el mismo sector
    setForm((anterior) => ({ ...FORM_VACIO, sectorId: anterior.sectorId }))
    inputRefProducto.current?.clear?.()
    inputRefProducto.current?.focus?.()
  }

  // limpiarBorrador: el borrador no se actualiza solo cuando la lista queda vacía, así que se borra a mano.
  // Al editar el último renglón no se borra: si se recarga la página, el renglón vuelve desde el borrador.
  const quitarItem = (id, limpiarBorrador = true) => {
    setItems((anteriores) => {
      const quedan = anteriores.filter((i) => i.id !== id)
      if (quedan.length === 0 && limpiarBorrador) clearPlanillaDraft(STORAGE_KEY, DepositoId)
      return quedan
    })
  }

  // Pasa el renglón al formulario para corregirlo (sale de la lista hasta que se vuelva a agregar)
  const editarItem = (item) => {
    const producto = productos.find((p) => p.ProductoId === item.ProductoId)
    setForm({
      producto: producto ? [producto] : [],
      cantidad: String(item.Cantidad),
      sectorId: String(item.SectorId),
      lote: item.Lote ?? '',
      observaciones: item.Observaciones ?? '',
    })
    quitarItem(item.id, false)
    inputRefCantidad.current?.focus()
  }

  const guardarPlanilla = useCallback(async () => {
    setGuardando(true)
    setError(null)
    try {
      const fechas = items.map((i) => i.Agregado).filter(Boolean).sort()
      const respuesta = await apiFetch(API_URLS.NewPlanillaInsumos, {
        method: 'POST',
        body: JSON.stringify({
          DepositoId: Number(DepositoId),
          FechaInicio: fechas[0] ?? new Date().toISOString(),
          Usuario: user?.NombreCompleto ?? '',
          Detalle: items.map((i) => ({
            ProductoId: i.ProductoId,
            Cantidad: i.Cantidad,
            SectorId: i.SectorId,
            Lote: i.Lote || null,
            Observaciones: i.Observaciones || null,
          })),
        })
      })
      if (!respuesta?.bok) {
        // La planilla sigue en pantalla y en el borrador: se puede corregir y volver a guardar
        setError(respuesta?.message || 'No se pudo guardar la planilla.')
        return
      }

      clearPlanillaDraft(STORAGE_KEY, DepositoId)
      setItems([])
      openModal('Planilla guardada', respuesta.message, () => navigate(`/stock/planilla-insumos/${respuesta.id}`))
    } catch (err) {
      setError(`No se pudo guardar la planilla. ${getErrorMessage(err)} Los insumos siguen guardados en esta computadora.`)
    } finally {
      setGuardando(false)
    }
  }, [DepositoId, items, navigate, openModal, user])

  const confirmarGuardado = () => {
    if (items.length === 0) return
    openModal(
      'Guardar la planilla',
      `Se va a guardar la planilla con ${items.length} ${items.length === 1 ? 'renglón' : 'renglones'} y se va a mandar el mail de notificación. ¿Seguir?`,
      guardarPlanilla
    )
  }

  return {
    productos,
    sectoresDisponibles,
    asociacionElegida,
    conceptoDeItem,
    form,
    errores,
    cambiarCampo,
    cambiarProducto,
    agregar,
    items,
    quitarItem,
    editarItem,
    lastSavedTime,
    confirmarGuardado,
    guardando,
    isLoading: cargandoCatalogo || guardando,
    loadingMessage: cargandoCatalogo ? 'Cargando productos de insumos...' : 'Guardando la planilla...',
    errorCatalogo,
    error,
    cerrarError: () => setError(null),
    inputRefProducto,
    inputRefCantidad,
  }
}
