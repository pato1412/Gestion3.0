import { useCallback, useEffect, useRef, useState } from 'react'
import Cookies from 'js-cookie'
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
import {
  listaPreciosDelConcepto,
  obtenerPreciosConIVA,
  resumirValorizacion,
  valorizarItems
} from '../utils/preciosLista'

// Borrador propio: antes compartía planillaItems con inventario y un borrador aparecía en el otro formulario
const STORAGE_KEY = 'mermaItems'

export const useFrmMermas = () => {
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
  const [currentConcepto, setCurrentConcepto] = useState(0)
  const [conceptos, setConceptos] = useState([])
  // Precios con IVA de la lista del concepto (solo los conceptos con ListaPreciosId se valorizan)
  const [precios, setPrecios] = useState({ listaId: 0, valores: {} })

  const inputRefCantidad = useRef(null)
  const inputRefCodigo = useRef(null)
  const inputRefConcepto = useRef(null)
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
      setMessageLoader('Cargando todos los Conceptos...')
      setProgress(0)

      try {
        const conceptosData = await apiFetch(API_URLS.GetConceptosMermas, { method: 'GET' })
        setConceptos(conceptosData)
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
        const nuevos = await obtenerPreciosConIVA(productosIds, listaId, DepositoId)
        if (listaActualRef.current !== listaId) return
        setPrecios((prev) =>
          prev.listaId === listaId
            ? { listaId, valores: { ...prev.valores, ...nuevos } }
            : { listaId, valores: nuevos }
        )
      } catch (error) {
        showErrorAlert(`No se pudieron obtener los precios de la lista: ${getErrorMessage(error)}`)
      }
    },
    [DepositoId, showErrorAlert]
  )

  const handleSelectConceptos = useCallback(
    (event) => {
      const configId = event.target.value
      const listaId = listaPreciosDelConcepto(conceptos, configId)
      setCurrentConcepto(configId)

      listaActualRef.current = listaId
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

  const ingresarProducto = useCallback(() => {
    if (singleSelections.length === 0) return

    const productoSeleccionado = singleSelections[0]
    const cantidad = Number(inputRefCantidad.current?.value)

    if (cantidad <= 0) {
      showErrorAlert('La cantidad ingresada debe ser mayor a cero.')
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
  }, [cargarPrecios, listaPreciosId, precios.valores, showErrorAlert, singleSelections])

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

  const fetchPlanilla = useCallback(
    async (observaciones) => {
      setIsLoading(true)
      setMessageLoader('Cargando planilla de mermas...')

      try {
        const EstablecimientoId = Cookies.get('EstablecimientoId')
        const dateFin = new Date()

        const data = {
          Usuario: user.NombreCompleto,
          FechaInicio: dateStartRef.current,
          FechaFin: dateFin,
          DepositoId,
          EstablecimientoId,
          Observaciones: observaciones,
          ConfigId: currentConcepto
        }

        const response = await apiFetch(API_URLS.NewPlanillaMermas, {
          method: 'POST',
          body: JSON.stringify(data)
        })

        if (!response?.bok) {
          showErrorAlert('No se pudo guardar la planilla de mermas. Intente nuevamente.')
          return
        }

        const planillaId = response.id
        const detallesData = items.map((item) => ({
          InventarioId: planillaId,
          ProductoId: item.ProductoId,
          Cantidades: JSON.stringify(item.Cantidades),
          CantidadContada: item.CantidadContada,
          Stock: item.StockActual
        }))

        const detalleResponse = await apiFetch(API_URLS.NewPlanillaInventarioDetalle, {
          method: 'POST',
          body: JSON.stringify(detallesData)
        })

        if (!detalleResponse?.bok) {
          showErrorAlert('No se pudieron guardar los detalles de la planilla de mermas. Intente nuevamente.')
          return
        }

        clearPlanillaDraft(STORAGE_KEY, DepositoId)

        openModal('Planilla guardada', 'La planilla de mermas se ha guardado correctamente.', () => {
          navigate('/stock/listar-mermas')
        })
      } catch (error) {
        showErrorAlert(`Error cargando la planilla: ${getErrorMessage(error)}`)
      } finally {
        setIsLoading(false)
      }
    },
    [DepositoId, currentConcepto, items, navigate, openModal, showErrorAlert, user.NombreCompleto]
  )

  const handleGuardarPlanilla = useCallback(() => {
    if (!currentConcepto || Number(currentConcepto) === 0) {
      showErrorAlert('Debe seleccionar un concepto para guardar la planilla de mermas.')
      return
    }

    openModal(
      'Guardar planilla de mermas',
      'Desea guardar la planilla de mermas? Ingrese una observacion si lo desea.',
      (valor) => {
        fetchPlanilla(valor)
      },
      true,
      'Observacion (opcional)',
      ''
    )
  }, [currentConcepto, fetchPlanilla, openModal, showErrorAlert])

  // Valorización con la lista del concepto: undefined = precio pendiente, null = sin precio en la lista
  const valorizado = listaPreciosId > 0
  const preciosVigentes = precios.listaId === listaPreciosId ? precios.valores : {}

  const filtrados = filterPlanillaItems(items, searchTerm)
  const filteredItems = valorizado ? valorizarItems(filtrados, preciosVigentes) : filtrados
  const { totalConIVA, productosSinPrecio, cargandoPrecios } = resumirValorizacion(
    valorizado ? valorizarItems(items, preciosVigentes) : []
  )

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
    inputRefConcepto,
    currentConcepto,
    conceptos,
    handleSelectConceptos,
    ingresarProducto,
    eliminarItem,
    handleGuardarPlanilla,
    filteredItems,
    valorizado,
    totalConIVA,
    productosSinPrecio,
    cargandoPrecios
  }
}
