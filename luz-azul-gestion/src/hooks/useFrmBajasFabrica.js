import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch, API_URLS } from '../config/api'
import { useDeposito } from '../contexts/DepositoContext'
import { useModal } from '../contexts/ModalContext'
import { useAuth } from '../contexts/AuthContext'
import { clearPlanillaDraft, usePlanillaDraftPersistence } from './usePlanillaDraftPersistence'
import {
  filterPlanillaItems,
  getErrorMessage,
  mapProductosToPlanillaOptions,
  removeItemOrLastCantidad,
  upsertItemCantidad
} from '../utils/planillaItems'
import { listaPreciosDelConcepto, obtenerPreciosLista } from '../utils/preciosLista'
import { redondear2, redondear4, subtotalBaja } from '../utils/bajasFabrica'

// Borrador propio de este formulario (no se mezcla con mermas ni inventario)
const STORAGE_KEY = 'bajasFabricaItems'
// Igual que Ensemble (BajasFabricaController)
export const MAXIMO_RENGLONES = 500
export const LARGO_OBSERVACIONES = 500

// Suma a cada renglón los precios de la lista: undefined = se está consultando, null = sin precio en la lista
const valorizar = (items, precios) =>
  items.map((item) => {
    const precio = precios[item.ProductoId]
    if (precio == null) {
      return { ...item, Precio: precio, PrecioConIVA: precio, Subtotal: precio, SubtotalConIVA: precio }
    }
    // Ensemble guarda los precios con 4 decimales y la cantidad también
    const cantidad = redondear4(Number(item.CantidadContada))
    const sinIVA = redondear4(precio.Precio)
    const conIVA = redondear4(precio.PrecioConIVA)
    return {
      ...item,
      Precio: sinIVA,
      PrecioConIVA: conIVA,
      Subtotal: subtotalBaja(cantidad, sinIVA),
      SubtotalConIVA: subtotalBaja(cantidad, conIVA)
    }
  })

export const useFrmBajasFabrica = () => {
  const [singleSelections, setSingleSelections] = useState([])
  const [options, setOptions] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [items, setItems] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [showError, setShowError] = useState(false)
  const [progress, setProgress] = useState(0)
  const [messageLoader, setMessageLoader] = useState('Cargando, por favor espere...')
  const [lastSavedTime, setLastSavedTime] = useState(null)
  const [currentConcepto, setCurrentConcepto] = useState('0')
  const [conceptos, setConceptos] = useState([])
  // Precios sin y con IVA de la lista del concepto: { [ProductoId]: { Precio, PrecioConIVA } | null }
  const [precios, setPrecios] = useState({ listaId: 0, valores: {} })
  const [errorPrecios, setErrorPrecios] = useState(null)

  const inputRefCantidad = useRef(null)
  const inputRefCodigo = useRef(null)
  const dateStartRef = useRef(new Date())
  // Lista del concepto elegido: descarta respuestas de precios que llegan después de cambiar de concepto
  const listaActualRef = useRef(0)

  const { DepositoId } = useDeposito()
  const { openModal } = useModal()
  const { user } = useAuth()
  const navigate = useNavigate()

  const showErrorAlert = useCallback((error) => {
    setErrorMessage(getErrorMessage(error))
    setShowError(true)
  }, [])

  usePlanillaDraftPersistence({
    DepositoId,
    items,
    setItems,
    setLastSavedTime,
    openModal,
    storageKey: STORAGE_KEY,
    reloadConfirmMessage:
      'Hay datos cargados en la planilla. Si recarga la pagina, volvera a cargar todo y perdera los datos no guardados. Desea continuar?'
  })

  useEffect(() => {
    const fetchProductos = async () => {
      setIsLoading(true)
      setMessageLoader('Cargando todos los productos de simple tempo...')
      setProgress(0)

      try {
        const data = {
          Activo: true,
          TipoProducto: 0,
          DeVentas: true,
          DeCompras: false,
          ResultadosPorPagina: import.meta.env.VITE_ST_RESULTADOS_POR_PAGINA,
          Pagina: 1
        }

        const productos = await apiFetch(API_URLS.GetAllProductos, {
          method: 'POST',
          body: JSON.stringify(data)
        })

        setOptions(mapProductosToPlanillaOptions(productos))
      } catch (error) {
        showErrorAlert(`Error cargando productos: ${getErrorMessage(error)}`)
      } finally {
        setIsLoading(false)
        setProgress(100)
      }
    }

    const fetchConceptos = async () => {
      setIsLoading(true)
      setMessageLoader('Cargando los conceptos de bajas de Ezeiza...')
      setProgress(0)

      try {
        const conceptosData = await apiFetch(API_URLS.GetConceptosBajasFabrica, { method: 'GET' })
        setConceptos(Array.isArray(conceptosData) ? conceptosData : [])
      } catch (error) {
        showErrorAlert(`Error cargando conceptos: ${getErrorMessage(error)}`)
      } finally {
        setIsLoading(false)
        setProgress(0)
        fetchProductos()
      }
    }

    fetchConceptos()
  }, [showErrorAlert])

  const listaPreciosId = listaPreciosDelConcepto(conceptos, currentConcepto)

  const cargarPrecios = useCallback(
    async (productosIds, listaId) => {
      try {
        const nuevos = await obtenerPreciosLista(productosIds, listaId, DepositoId)
        if (listaActualRef.current !== listaId) return
        setErrorPrecios(null)
        setPrecios((prev) =>
          prev.listaId === listaId
            ? { listaId, valores: { ...prev.valores, ...nuevos } }
            : { listaId, valores: nuevos }
        )
      } catch (error) {
        if (listaActualRef.current !== listaId) return
        setErrorPrecios(`No se pudieron obtener los precios de la lista: ${getErrorMessage(error)}`)
      }
    },
    [DepositoId]
  )

  const handleSelectConceptos = useCallback(
    (event) => {
      const configId = event.target.value
      const listaId = listaPreciosDelConcepto(conceptos, configId)
      setCurrentConcepto(configId)

      listaActualRef.current = listaId
      setErrorPrecios(null)
      setPrecios((prev) => (prev.listaId === listaId ? prev : { listaId, valores: {} }))
      if (listaId > 0 && items.length > 0) {
        cargarPrecios(
          items.map((item) => item.ProductoId),
          listaId
        )
      }
    },
    [cargarPrecios, conceptos, items]
  )

  const reintentarPrecios = useCallback(() => {
    if (listaPreciosId > 0 && items.length > 0) {
      cargarPrecios(
        items.map((item) => item.ProductoId),
        listaPreciosId
      )
    }
  }, [cargarPrecios, items, listaPreciosId])

  const ingresarProducto = useCallback(() => {
    if (singleSelections.length === 0) return

    const productoSeleccionado = singleSelections[0]
    const cantidad = Number(inputRefCantidad.current?.value)

    if (!(cantidad > 0)) {
      showErrorAlert('La cantidad ingresada debe ser mayor a cero.')
      return
    }

    const yaEsta = items.some((item) => item.ProductoId === productoSeleccionado.ProductoId)
    if (!yaEsta && items.length >= MAXIMO_RENGLONES) {
      showErrorAlert(`La planilla puede tener hasta ${MAXIMO_RENGLONES} productos.`)
      return
    }

    setItems((prevItems) => upsertItemCantidad(prevItems, productoSeleccionado, cantidad))

    if (listaPreciosId > 0 && !(productoSeleccionado.ProductoId in precios.valores)) {
      cargarPrecios([productoSeleccionado.ProductoId], listaPreciosId)
    }

    setSingleSelections([])

    if (inputRefCantidad.current) {
      inputRefCantidad.current.value = ''
    }

    inputRefCodigo.current?.focus()
  }, [cargarPrecios, items, listaPreciosId, precios.valores, showErrorAlert, singleSelections])

  const eliminarItem = useCallback(
    (item) => {
      const isLastQuantity = item.Cantidades.length === 1
      const message = isLastQuantity
        ? `Esta seguro que desea eliminar el producto ${item.Descripcion} de la planilla?`
        : `Esta seguro que desea eliminar la ultima cantidad del producto ${item.Descripcion}?`

      openModal('Eliminar', message, () => {
        setItems((prevItems) => removeItemOrLastCantidad(prevItems, item))
      })
    },
    [openModal]
  )

  const guardarPlanilla = useCallback(
    async (observaciones) => {
      setIsLoading(true)
      setMessageLoader('Guardando la planilla de bajas de Ezeiza...')

      try {
        const data = {
          ConfigId: Number(currentConcepto),
          DepositoId: Number(DepositoId) || 0,
          FechaInicio: dateStartRef.current,
          Usuario: user?.NombreCompleto,
          Observaciones: (observaciones ?? '').trim() || null,
          Detalle: items.map((item) => ({
            ProductoId: item.ProductoId,
            Cantidad: redondear4(Number(item.CantidadContada))
          }))
        }

        const response = await apiFetch(API_URLS.NewPlanillaBajasFabrica, {
          method: 'POST',
          body: JSON.stringify(data)
        })

        if (!response?.bok) {
          showErrorAlert(response?.message || 'No se pudo guardar la planilla de bajas de Ezeiza. Intente nuevamente.')
          return
        }

        clearPlanillaDraft(STORAGE_KEY, DepositoId)
        setItems([])
        navigate(`/stock/baja-fabrica/${response.id}`)
      } catch (error) {
        showErrorAlert(`Error guardando la planilla: ${getErrorMessage(error)}`)
      } finally {
        setIsLoading(false)
      }
    },
    [DepositoId, currentConcepto, items, navigate, showErrorAlert, user?.NombreCompleto]
  )

  // Valorización con la lista del concepto
  const preciosVigentes = precios.listaId === listaPreciosId ? precios.valores : {}
  const valorizados = listaPreciosId > 0 ? valorizar(items, preciosVigentes) : []
  const filteredItems = listaPreciosId > 0 ? filterPlanillaItems(valorizados, searchTerm) : filterPlanillaItems(items, searchTerm)
  const productosSinPrecio = valorizados.filter((item) => item.Precio === null).map((item) => item.ProductoId)
  const cargandoPrecios = valorizados.some((item) => item.Precio === undefined)
  const total = redondear2(valorizados.reduce((suma, item) => suma + (item.Subtotal ?? 0), 0))
  const totalConIVA = redondear2(valorizados.reduce((suma, item) => suma + (item.SubtotalConIVA ?? 0), 0))

  const conceptoElegido = conceptos.find((c) => String(c.ConfigId) === String(currentConcepto))

  const handleGuardarPlanilla = useCallback(() => {
    if (!conceptoElegido) {
      showErrorAlert('Debe seleccionar un concepto para guardar la planilla de bajas de Ezeiza.')
      return
    }
    if (listaPreciosId <= 0) {
      showErrorAlert(`El concepto ${conceptoElegido.Descripcion} no tiene lista de precios configurada.`)
      return
    }
    if (items.length === 0) {
      showErrorAlert('La planilla no tiene productos.')
      return
    }
    if (errorPrecios) {
      showErrorAlert(errorPrecios)
      return
    }
    if (cargandoPrecios) {
      showErrorAlert('Todavía se están consultando los precios. Espere un momento y vuelva a intentar.')
      return
    }
    if (productosSinPrecio.length > 0) {
      showErrorAlert(
        `Estos productos no tienen precio en la lista del concepto y no se pueden cargar: ${productosSinPrecio.join(', ')}. Quítelos de la planilla para guardarla.`
      )
      return
    }

    openModal(
      'Guardar planilla de bajas de Ezeiza',
      `Al guardar se descuenta el stock de ${items.length} ${items.length === 1 ? 'producto' : 'productos'} y se genera el asiento en Simple Tempo (con IVA incluido), sin aprobación de otro usuario. Ingrese una observacion si lo desea.`,
      (valor) => {
        const texto = (valor ?? '').trim()
        if (texto.length > LARGO_OBSERVACIONES) {
          showErrorAlert(`Las observaciones pueden tener hasta ${LARGO_OBSERVACIONES} caracteres.`)
          return
        }
        guardarPlanilla(texto)
      },
      true,
      'Observacion (opcional)',
      ''
    )
  }, [cargandoPrecios, conceptoElegido, errorPrecios, guardarPlanilla, items.length, listaPreciosId, openModal, productosSinPrecio, showErrorAlert])

  return {
    dateStart: dateStartRef.current,
    singleSelections,
    setSingleSelections,
    options,
    isLoading,
    searchTerm,
    setSearchTerm,
    errorMessage,
    showError,
    closeError: () => setShowError(false),
    progress,
    messageLoader,
    lastSavedTime,
    inputRefCantidad,
    inputRefCodigo,
    currentConcepto,
    conceptos,
    handleSelectConceptos,
    ingresarProducto,
    eliminarItem,
    handleGuardarPlanilla,
    filteredItems,
    valorizado: listaPreciosId > 0,
    total,
    totalConIVA,
    productosSinPrecio,
    cargandoPrecios,
    errorPrecios,
    reintentarPrecios
  }
}
