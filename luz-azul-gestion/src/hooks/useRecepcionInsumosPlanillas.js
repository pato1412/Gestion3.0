import { useEffect, useState } from 'react'
import { apiFetch, API_URLS } from '../config/api'
import { getErrorMessage } from '../utils/planillaItems'
import { descargarExcelRecepcionInsumos, planillaPendiente } from '../utils/insumos'

// Además de las pendientes, el listado trae las planillas de los últimos días
const DIAS_LISTADO = 30

export const VISTAS_RECEPCION_INSUMOS = {
  pendientes: { titulo: 'Pendientes' },
  todas: { titulo: `Últimos ${DIAS_LISTADO} días` },
}

const coincide = (planilla, termino) => {
  if (!termino) return true
  const texto = [planilla.InsumosPlanillaId, planilla.Establecimiento, planilla.Usuario, planilla.Observaciones, planilla.AsientoId]
    .filter((v) => v != null)
    .join(' ')
    .toLowerCase()
  return texto.includes(termino.toLowerCase())
}

export const useRecepcionInsumosPlanillas = () => {
  const [planillas, setPlanillas] = useState([])
  const [vista, setVista] = useState('pendientes')
  const [searchTerm, setSearchTerm] = useState('')
  const [cargando, setCargando] = useState(true)
  const [descargando, setDescargando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelado = false
    apiFetch(`${API_URLS.GetPlanillasRecepcionInsumos}?Dias=${DIAS_LISTADO}`)
      .then((data) => { if (!cancelado) setPlanillas(Array.isArray(data) ? data : []) })
      .catch((err) => { if (!cancelado) setError(`No se pudieron cargar las planillas. ${getErrorMessage(err)}`) })
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [])

  const deLaVista = vista === 'pendientes' ? planillas.filter(planillaPendiente) : planillas
  const visibles = deLaVista.filter((p) => coincide(p, searchTerm.trim()))

  const descargar = async (planillaId) => {
    setDescargando(true)
    setError(null)
    try {
      await descargarExcelRecepcionInsumos(planillaId)
    } catch (err) {
      setError(`No se pudo descargar el Excel. ${getErrorMessage(err)}`)
    } finally {
      setDescargando(false)
    }
  }

  return {
    planillas: visibles,
    total: deLaVista.length,
    pendientes: planillas.filter(planillaPendiente).length,
    vista,
    setVista,
    searchTerm,
    setSearchTerm,
    descargar,
    isLoading: cargando || descargando,
    loadingMessage: descargando ? 'Generando el Excel...' : 'Cargando planillas...',
    error,
  }
}
