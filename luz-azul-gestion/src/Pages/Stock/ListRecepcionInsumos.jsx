import { Link } from 'react-router-dom'
import { Button, Form, Nav } from 'react-bootstrap'
import { FaClipboardCheck, FaEye, FaFileExcel } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import { formatDateTime } from '../../utils/dateTime'
import { ESTADO_INSUMOS, formatearImporte } from '../../utils/insumos'
import { useRecepcionInsumosPlanillas, VISTAS_RECEPCION_INSUMOS } from '../../hooks/useRecepcionInsumosPlanillas'
import EstadoInsumos from './EstadoInsumos'
import './stock.css'

const ListRecepcionInsumos = () => {
  const {
    descargar,
    error,
    isLoading,
    loadingMessage,
    pendientes,
    planillas,
    searchTerm,
    setSearchTerm,
    setVista,
    total,
    vista,
  } = useRecepcionInsumosPlanillas()

  return (
    <>
      <Sidebar title='Recepción de insumos' />
      <div className='container'>
        <div className='Container-form mb-3'>
          <div className='Container-header header-green'>
            <h5 className='mb-0'>Recepción de insumos</h5>
          </div>
          <div className='Container-content'>
            <Nav variant='tabs' activeKey={vista} onSelect={(key) => key && setVista(key)} className='mb-3'>
              {Object.entries(VISTAS_RECEPCION_INSUMOS).map(([key, config]) => (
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
              placeholder='Filtrar por número, establecimiento, usuario, observación o asiento'
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            {error && <div className='alert alert-danger'>{error}</div>}
            <div className='table-responsive'>
              <table className='table table-striped align-middle'>
                <thead>
                  <tr>
                    <th>Planilla</th>
                    <th className='xs-hide'>Establecimiento</th>
                    <th className='xs-hide'>Cargó</th>
                    <th className='xs-hide text-end'>Renglones</th>
                    <th className='xs-hide'>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {planillas.length === 0 ? (
                    <tr>
                      <td colSpan='6' className='text-center text-muted'>
                        {total === 0 ? 'No hay planillas para mostrar.' : 'Ninguna planilla coincide con el filtro.'}
                      </td>
                    </tr>
                  ) : (
                    planillas.map((p) => (
                      <tr key={p.InsumosPlanillaId}>
                        <td>
                          <strong>N° {p.InsumosPlanillaId}</strong>
                          <div>{formatDateTime(p.Fecha)}</div>
                          <div className='xs-show mt-1'>
                            <div className='item-inventario'><span>Establecimiento:</span> {p.Establecimiento}</div>
                            <div className='item-inventario'><span>Cargó:</span> {p.Usuario}</div>
                            <div className='item-inventario mb-1'><span>Renglones:</span> {p.Renglones}</div>
                            <EstadoInsumos planilla={p} />
                          </div>
                        </td>
                        <td className='xs-hide'>{p.Establecimiento}</td>
                        <td className='xs-hide'>{p.Usuario}</td>
                        <td className='xs-hide text-end'>{p.Renglones}</td>
                        <td className='xs-hide'>
                          <EstadoInsumos planilla={p} />
                          {p.AsientoId && (
                            <div className='small mt-1'>Asiento <strong>{p.AsientoId}</strong> · {formatearImporte(p.ImporteAsiento)}</div>
                          )}
                        </td>
                        <td className='text-end text-nowrap'>
                          {p.Estado === ESTADO_INSUMOS.CARGADA ? (
                            <Button title='Recibir' variant='success' size='sm' className='me-2' as={Link} to={`/stock/recepcion-insumos/${p.InsumosPlanillaId}`}>
                              <FaClipboardCheck className='me-1' /> Recibir
                            </Button>
                          ) : (
                            <Button title='Ver detalle' variant='outline-success' size='sm' className='me-2' as={Link} to={`/stock/recepcion-insumos/${p.InsumosPlanillaId}`}>
                              <FaEye />
                            </Button>
                          )}
                          <Button title='Descargar Excel' variant='outline-primary' size='sm' onClick={() => descargar(p.InsumosPlanillaId)}>
                            <FaFileExcel />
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
      <Loader visible={isLoading} message={loadingMessage} ShowProgress={false} />
    </>
  )
}

export default ListRecepcionInsumos
