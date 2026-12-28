import { Link } from 'react-router-dom'
import { Button, Form, Nav } from 'react-bootstrap'
import { FaEye } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import { formatDateTime } from '../../utils/dateTime'
import { formatearImporte } from '../../utils/bajasFabrica'
import { useBajasFabricaPlanillas, VISTAS_BAJAS_FABRICA } from '../../hooks/useBajasFabricaPlanillas'
import EstadoBajaFabrica from './EstadoBajaFabrica'
import './stock.css'

const ListBajasFabrica = () => {
  const { error, isLoading, pendientes, planillas, searchTerm, setSearchTerm, setVista, total, vista } = useBajasFabricaPlanillas()

  return (
    <>
      <Sidebar title='Bajas de fábrica' />
      <div className='container'>
        <div className='Container-form mb-3'>
          <div className='Container-header header-orange d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Bajas de fábrica</h5>
            <Link to='/stock/nueva-baja-fabrica' className='btn btn-primary'>Nueva planilla</Link>
          </div>
          <div className='Container-content'>
            <Nav variant='tabs' activeKey={vista} onSelect={(key) => key && setVista(key)} className='mb-3'>
              {Object.entries(VISTAS_BAJAS_FABRICA).map(([key, config]) => (
                <Nav.Item key={key}>
                  <Nav.Link eventKey={key}>
                    {config.titulo}{key === 'pendientes' && pendientes > 0 ? ` (${pendientes})` : ''}
                  </Nav.Link>
                </Nav.Item>
              ))}
            </Nav>

            <Form.Control
              className='mb-3'
              type='text'
              placeholder='Filtrar por número, concepto, establecimiento, usuario, observación o asiento'
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            {error && <div className='alert alert-danger'>{error}</div>}
            <div className='table-responsive'>
              <table className='table table-striped align-middle'>
                <thead>
                  <tr>
                    <th>Planilla</th>
                    <th className='xs-hide'>Concepto</th>
                    <th className='xs-hide'>Cargó</th>
                    <th className='xs-hide text-end'>Total s/IVA</th>
                    <th className='xs-hide text-end'>Total c/IVA</th>
                    <th className='xs-hide'>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {planillas.length === 0 ? (
                    <tr>
                      <td colSpan='7' className='text-center text-muted'>
                        {total === 0 ? 'No hay planillas para mostrar.' : 'Ninguna planilla coincide con el filtro.'}
                      </td>
                    </tr>
                  ) : (
                    planillas.map((p) => (
                      <tr key={p.BajaFabricaPlanillaId}>
                        <td>
                          <strong>N° {p.BajaFabricaPlanillaId}</strong>
                          <div>{formatDateTime(p.Fecha)}</div>
                          <div className='xs-show mt-1'>
                            <div className='item-inventario'><span>Concepto:</span> {p.Concepto}</div>
                            <div className='item-inventario'><span>Cargó:</span> {p.Usuario}</div>
                            <div className='item-inventario'><span>Total s/IVA:</span> {formatearImporte(p.Total)}</div>
                            <div className='item-inventario mb-1'><span>Total c/IVA:</span> {formatearImporte(p.TotalConIVA)}</div>
                            <EstadoBajaFabrica planilla={p} />
                          </div>
                        </td>
                        <td className='xs-hide'>
                          {p.Concepto}
                          <div className='small text-muted'>{p.Renglones} {p.Renglones === 1 ? 'producto' : 'productos'}</div>
                        </td>
                        <td className='xs-hide'>
                          {p.Usuario}
                          {p.Establecimiento && <div className='small text-muted'>{p.Establecimiento}</div>}
                        </td>
                        <td className='xs-hide text-end'>{formatearImporte(p.Total)}</td>
                        <td className='xs-hide text-end'>{formatearImporte(p.TotalConIVA)}</td>
                        <td className='xs-hide'>
                          <EstadoBajaFabrica planilla={p} />
                          {p.AsientoId && <div className='small mt-1'>Asiento <strong>{p.AsientoId}</strong></div>}
                        </td>
                        <td className='text-end text-nowrap'>
                          <Button title='Ver detalle' variant='outline-success' size='sm' as={Link} to={`/stock/baja-fabrica/${p.BajaFabricaPlanillaId}`}>
                            <FaEye />
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <Loader visible={isLoading} message='Cargando planillas...' ShowProgress={false} />
    </>
  )
}

export default ListBajasFabrica
