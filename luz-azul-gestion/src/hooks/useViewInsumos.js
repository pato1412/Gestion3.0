import { useEffect, useState } from 'react'
import { apiFetch, API_URLS } from '../config/api'
import { getErrorMessage } from '../utils/planillaItems'
import { descargarExcelInsumos } from '../utils/insumos'

export const useViewInsumos = (id) => {
  const [datos, setDatos] = useState({ id: null, planilla: null, detalle: [] })
  const [descargando, setDescargando] = useState(false)
  const [error, setError] = useState(null)

  // Mientras los datos no son de la planilla pedida se está cargando
  const cargando = datos.id !== id

  useEffect(() => {
    let cancelado = false
    apiFetch(`${API_URLS.GetPlanillaInsumos}?Id=${encodeURIComponent(id)}`)
      .then((data) => {
        if (!cancelado) setDatos({ id, planilla: data?.Planilla ?? null, detalle: Array.isArray(data?.Detalle) ? data.Detalle : [] })
      })
      .catch((err) => {
        if (cancelado) return
        setDatos({ id, planilla: null, detalle: [] })
        setError(`No se pudo cargar la planilla. ${getErrorMessage(err)}`)
      })
    return () => { cancelado = true }
  }, [id])

  const descargar = async () => {
    setDescargando(true)
    setError(null)
    try {
      await descargarExcelInsumos(Number(id))
    } catch (err) {
      setError(`No se pudo descargar el Excel. ${getErrorMessage(err)}`)
    } finally {
      setDescargando(false)
    }
  }

  return {
    planilla: cargando ? null : datos.planilla,
    detalle: cargando ? [] : datos.detalle,
    descargar,
    isLoading: cargando || descargando,
    loadingMessage: descargando ? 'Generando el Excel...' : 'Cargando la planilla...',
    error,
  }
}
