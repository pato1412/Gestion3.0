import { useEffect, useState } from 'react'
import { apiFetch, API_URLS } from '../config/api'
import { getErrorMessage } from '../utils/planillaItems'
import { planillaBajaPendiente } from '../utils/bajasFabrica'

// Además de las pendientes, el listado trae las planillas de los últimos días
const DIAS_LISTADO = 30

export const VISTAS_BAJAS_FABRICA = {
  todas: { titulo: `Últimos ${DIAS_LISTADO} días` },
  pendientes: { titulo: 'Con errores o procesando' },
}

const coincide = (planilla, termino) => {
  if (!termino) return true
  const texto = [planilla.BajaFabricaPlanillaId, planilla.Concepto, planilla.Establecimiento, planilla.Usuario, planilla.Observaciones, planilla.AsientoId]
    .filter((v) => v != null)
    .join(' ')
    .toLowerCase()
  return texto.includes(termino.toLowerCase())
}

export const useBajasFabricaPlanillas = () => {
  const [planillas, setPlanillas] = useState([])
  const [vista, setVista] = useState('todas')
  const [searchTerm, setSearchTerm] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelado = false
    apiFetch(`${API_URLS.GetPlanillasBajasFabrica}?Dias=${DIAS_LISTADO}`)
      .then((data) => { if (!cancelado) setPlanillas(Array.isArray(data) ? data : []) })
      .catch((err) => { if (!cancelado) setError(`No se pudieron cargar las planillas. ${getErrorMessage(err)}`) })
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [])

  const deLaVista = vista === 'pendientes' ? planillas.filter(planillaBajaPendiente) : planillas
  const visibles = deLaVista.filter((p) => coincide(p, searchTerm.trim()))

  return {
    planillas: visibles,
    total: deLaVista.length,
    pendientes: planillas.filter(planillaBajaPendiente).length,
    vista,
    setVista,
    searchTerm,
    setSearchTerm,
    isLoading: cargando,
    error,
  }
}
