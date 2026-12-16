import Cookies from 'js-cookie'

// El depósito elegido se guarda junto con el usuario y el establecimiento para los que se eligió.
// Si cambia alguno de los dos deja de valer: antes quedaba el depósito de otro local y las planillas
// se guardaban con ese depósito, así que no aparecían para importarlas en Gestión 2.0.
const COOKIE = 'DepositoData'
const COOKIE_ANTERIOR = 'DepositoId' // Versiones anteriores: no decía de qué establecimiento era

export const leerDepositoGuardado = () => {
  const datos = Cookies.get(COOKIE)
  return datos ? JSON.parse(datos) : null
}

export const guardarDeposito = (deposito) => {
  Cookies.set(COOKIE, JSON.stringify(deposito), { expires: 7 })
  Cookies.remove(COOKIE_ANTERIOR)
}

export const borrarDepositoGuardado = () => {
  Cookies.remove(COOKIE)
  Cookies.remove(COOKIE_ANTERIOR)
}

export const esDepositoVigente = (deposito, usuarioId, establecimientoId) =>
  Boolean(deposito) &&
  usuarioId != null &&
  establecimientoId != null &&
  String(deposito.UsuarioId) === String(usuarioId) &&
  String(deposito.EstablecimientoId) === String(establecimientoId)
