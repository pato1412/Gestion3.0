import { apiFetch, API_URLS } from '../config/api'

// Lista de precios con la que se valoriza un concepto de mermas: 0 si el concepto no se valoriza
export const listaPreciosDelConcepto = (conceptos, configId) => {
  const concepto = conceptos.find((c) => String(c.ConfigId) === String(configId))
  return Number(concepto?.ListaPreciosId) || 0
}

/**
 * Precio con IVA de cada producto en la lista indicada, según Simple Tempo.
 * Devuelve { [ProductoId]: precio }; los productos que no tienen precio en la lista quedan en null.
 */
export const obtenerPreciosConIVA = async (productosIds, listaPreciosId, depositoId) => {
  const ids = [...new Set(productosIds)]
  if (ids.length === 0 || !listaPreciosId) return {}

  const pageSize = Number(import.meta.env.VITE_ST_RESULTADOS_POR_PAGINA_STOCK) || 50
  const tandas = []
  for (let i = 0; i < ids.length; i += pageSize) {
    tandas.push(ids.slice(i, i + pageSize))
  }

  const respuestas = await Promise.all(
    tandas.map((tanda) =>
      apiFetch(API_URLS.GetProductosByIdsLista, {
        method: 'POST',
        body: JSON.stringify({
          ListaPreciosId: listaPreciosId,
          ItemsIds: tanda,
          DepositoId: Number(depositoId) || null,
          ResultadosPorPagina: pageSize,
          Pagina: 1
        })
      })
    )
  )

  const precios = Object.fromEntries(ids.map((id) => [id, null]))
  respuestas.flat().forEach((producto) => {
    if (!producto || !(producto.ProductoId in precios)) return
    const listaPrecio = (producto.Precios ?? []).find((p) => p.ListaPrecioId === listaPreciosId)
    if (listaPrecio) precios[producto.ProductoId] = Number(listaPrecio.PrecioConIVA)
  })
  return precios
}

export const formatearImporte = (valor) =>
  Number(valor).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })

// Precio o subtotal valorizado: undefined mientras se consulta, null si el producto no tiene precio en la lista
export const mostrarImporte = (valor) => {
  if (valor === undefined) return '...'
  if (valor === null) return 'Sin precio'
  return formatearImporte(valor)
}

// Suma PrecioConIVA y SubtotalConIVA a cada renglón con los precios de obtenerPreciosConIVA
export const valorizarItems = (items, precios) =>
  items.map((item) => {
    const precio = precios[item.ProductoId]
    const subtotal = precio == null ? precio : Math.round(precio * Number(item.CantidadContada) * 100) / 100
    return { ...item, PrecioConIVA: precio, SubtotalConIVA: subtotal }
  })

// Total con IVA de los renglones valorizados, cuántos no tienen precio y si falta llegar alguno
export const resumirValorizacion = (itemsValorizados) => ({
  totalConIVA: itemsValorizados.reduce((total, item) => total + (item.SubtotalConIVA ?? 0), 0),
  productosSinPrecio: itemsValorizados.filter((item) => item.PrecioConIVA === null).length,
  cargandoPrecios: itemsValorizados.some((item) => item.PrecioConIVA === undefined)
})

export const avisoSinPrecio = (productosSinPrecio) =>
  productosSinPrecio === 1
    ? 'Hay 1 producto sin precio en la lista: no suma al total.'
    : `Hay ${productosSinPrecio} productos sin precio en la lista: no suman al total.`
