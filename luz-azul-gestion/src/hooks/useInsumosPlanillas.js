import { useEffect, useState } from 'react'
import { apiFetch, API_URLS } from '../config/api'
import { getErrorMessage } from '../utils/planillaItems'
import { descargarExcelInsumos } from '../utils/insumos'

// Días hacia atrás que muestra el listado de planillas de insumos
const DIAS_LISTADO = 60

export const useInsumosPlanillas = () => {
  const [planillas, setPlanillas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [descargando, setDescargando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelado = false
    apiFetch(`${API_URLS.GetPlanillasInsumos}?Dias=${DIAS_LISTADO}`)
      .then((data) => { if (!cancelado) setPlanillas(Array.isArray(data) ? data : []) })
      .catch((err) => { if (!cancelado) setError(`No se pudieron cargar las planillas. ${getErrorMessage(err)}`) })
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [])

  const descargar = async (planillaId) => {
    setDescargando(true)
    setError(null)
    try {
      await descargarExcelInsumos(planillaId)
    } catch (err) {
      setError(`No se pudo descargar el Excel. ${getErrorMessage(err)}`)
    } finally {
      setDescargando(false)
    }
  }

  return {
    planillas,
    diasListado: DIAS_LISTADO,
    descargar,
    isLoading: cargando || descargando,
    loadingMessage: descargando ? 'Generando el Excel...' : 'Cargando planillas...',
    error,
  }
}
