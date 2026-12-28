import { useEffect, useState } from 'react'
import { apiFetch, API_URLS } from '../config/api'
import { getErrorMessage } from '../utils/planillaItems'
import { ESTADO_BAJA, planillaBajaTrabada } from '../utils/bajasFabrica'

// Mientras la planilla se procesa en Simple Tempo se vuelve a consultar cada tantos milisegundos
const INTERVALO_SEGUIMIENTO = 3000

export const useViewBajaFabrica = (id) => {
  const [datos, setDatos] = useState({ id: null, planilla: null, detalle: [], trabada: false })
  const [recarga, setRecarga] = useState(0)
  const [reintentando, setReintentando] = useState(false)
  const [error, setError] = useState(null)
  const [mensaje, setMensaje] = useState(null)

  // Mientras los datos no son de la planilla pedida se está cargando
  const cargando = datos.id !== id

  useEffect(() => {
    let cancelado = false
    apiFetch(`${API_URLS.GetPlanillaBajaFabrica}?Id=${encodeURIComponent(id)}`)
      .then((data) => {
        if (cancelado) return
        const cabecera = data?.Planilla?.BajaFabricaPlanillaId ? data.Planilla : null
        // Trabada: lleva más de MINUTOS_PROCESO_TRABADO procesando (se calcula al llegar, no en cada render)
        setDatos({ id, planilla: cabecera, detalle: Array.isArray(data?.Detalle) ? data.Detalle : [], trabada: planillaBajaTrabada(cabecera) })
        if (!cabecera) setError('La planilla no existe.')
      })
      .catch((err) => {
        if (cancelado) return
        setDatos({ id, planilla: null, detalle: [], trabada: false })
        setError(`No se pudo cargar la planilla. ${getErrorMessage(err)}`)
      })
    return () => { cancelado = true }
  }, [id, recarga])

  // Seguimiento del procesamiento en Simple Tempo (si quedó trabada se deja de consultar: se puede reintentar)
  const planilla = cargando ? null : datos.planilla
  const estado = planilla?.Estado
  const trabada = !cargando && datos.trabada
  useEffect(() => {
    if (estado !== ESTADO_BAJA.PROCESANDO || trabada) return undefined
    const temporizador = setTimeout(() => setRecarga((n) => n + 1), INTERVALO_SEGUIMIENTO)
    return () => clearTimeout(temporizador)
  }, [estado, trabada, datos])

  const reintentar = async () => {
    setReintentando(true)
    setError(null)
    setMensaje(null)
    try {
      const respuesta = await apiFetch(API_URLS.ReintentarBajaFabrica, {
        method: 'POST',
        body: JSON.stringify({ BajaFabricaPlanillaId: planilla.BajaFabricaPlanillaId })
      })
      if (!respuesta?.bok) {
        setError(respuesta?.message || 'No se pudo reintentar.')
        return
      }
      setMensaje(respuesta.message)
      setRecarga((n) => n + 1)
    } catch (err) {
      setError(`No se pudo reintentar. ${getErrorMessage(err)}`)
    } finally {
      setReintentando(false)
    }
  }

  return {
    planilla,
    detalle: cargando ? [] : datos.detalle,
    procesando: estado === ESTADO_BAJA.PROCESANDO && !trabada,
    puedeReintentar: estado === ESTADO_BAJA.CON_ERRORES || trabada,
    trabada,
    reintentar,
    isLoading: cargando || reintentando,
    loadingMessage: reintentando ? 'Reintentando...' : 'Cargando la planilla...',
    error,
    cerrarError: () => setError(null),
    mensaje,
    cerrarMensaje: () => setMensaje(null),
  }
}
