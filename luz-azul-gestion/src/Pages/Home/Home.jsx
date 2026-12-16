import { Link } from 'react-router-dom'
import { FaExternalLinkAlt } from 'react-icons/fa'
import { Spinner } from 'react-bootstrap'
import Sidebar from '../../components/Sidebar/Sidebar'
import { SidebarData } from '../../components/Sidebar/SidebarData'
import { usePermisos } from '../../contexts/PermisosContext'
import { useUsuarioActual } from '../../hooks/useUsuarioActual'
import './home.css'

// Accesos del menú lateral agrupados por sección. Salen de SidebarData, que ya deja solo lo que el usuario puede
// ver según sus permisos y su establecimiento: lo que se agrega al menú aparece solo en el inicio.
const seccionesDelMenu = (items) => {
  const secciones = items
    .filter((item) => item.subNav)
    .map((item) => ({ titulo: item.title, accesos: item.subNav }))
  // Ítems sueltos (sin submenú). El inicio no se muestra: es esta misma página
  const sueltos = items.filter((item) => !item.subNav && item.path !== '/')
  if (sueltos.length > 0) secciones.push({ titulo: 'Mi cuenta', accesos: sueltos })
  return secciones.filter((seccion) => seccion.accesos.length > 0)
}

const Acceso = ({ acceso }) => {
  const contenido = (
    <>
      <span className='acceso-icono'>{acceso.icon}</span>
      <span className='acceso-titulo'>{acceso.title}</span>
      {acceso.external && <FaExternalLinkAlt className='acceso-externo' title='Se abre en otra pestaña' />}
    </>
  )
  return acceso.external
    ? <a href={acceso.path} target='_blank' rel='noopener noreferrer' className='acceso'>{contenido}</a>
    : <Link to={acceso.path} className='acceso'>{contenido}</Link>
}

const Home = () => {
  const { cargando } = usePermisos()
  const { nombre, detalle } = useUsuarioActual()
  const secciones = seccionesDelMenu(SidebarData())

  return (
    <>
      <Sidebar title='Luz Azul Gestión' />
      <div className='container'>
        <div className='Container-form inicio-bienvenida'>
          <div className='inicio-saludo'>
            <h2>Hola, {nombre}</h2>
            {detalle && <p>{detalle}</p>}
          </div>
          <img src='/images/LAGestion_web.png' alt='Luz Azul Gestión' />
        </div>

        {/* Se espera a los permisos para que las tarjetas no se corran de lugar cuando llegan */}
        {cargando ? (
          <div className='text-center py-5'>
            <Spinner animation='border' variant='primary' role='status'>
              <span className='visually-hidden'>Cargando tus accesos...</span>
            </Spinner>
          </div>
        ) : (
          secciones.map((seccion) => (
            <section key={seccion.titulo} className='inicio-seccion'>
              <h5>{seccion.titulo}</h5>
              <div className='inicio-accesos'>
                {seccion.accesos.map((acceso) => <Acceso key={acceso.title} acceso={acceso} />)}
              </div>
            </section>
          ))
        )}
      </div>
    </>
  )
}

export default Home
