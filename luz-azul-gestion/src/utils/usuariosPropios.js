// Usuarios propios: los de Ensemble, que se registran acá y se aprueban en el configurador.
// Los usan los establecimientos Ayres (que no tienen usuarios) y los propios de Simple Tempo, en estos
// además de los usuarios de Simple Tempo. Tiene que coincidir con UsaUsuariosPropios de Ensemble.
export const aceptaUsuariosPropios = (establecimiento) =>
  establecimiento?.PlataformaTempo === 'AY' || Boolean(establecimiento?.Propio)

// La contraseña de un usuario propio se cambia acá y no en Simple Tempo. Las sesiones de Ayres abiertas
// antes de que el login devolviera UsuarioPropio no lo tienen: en Ayres todos los usuarios son propios.
export const esUsuarioPropio = (user, establecimiento) =>
  Boolean(user?.UsuarioPropio) || establecimiento?.PlataformaTempo === 'AY'
