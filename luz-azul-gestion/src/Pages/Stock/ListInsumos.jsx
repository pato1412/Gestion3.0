import { Link } from 'react-router-dom'
import { Button } from 'react-bootstrap'
import { FaEye, FaFileExcel } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import { formatDateTime } from '../../utils/dateTime'
import { useInsumosPlanillas } from '../../hooks/useInsumosPlanillas'
import EstadoInsumos from './EstadoInsumos'
import './stock.css'

const ListInsumos = () => {
  const { planillas, diasListado, descargar, isLoading, loadingMessage, error } = useInsumosPlanillas()

  return (
    <>
      <Sidebar title='Carga de insumos' />
      <div className='container'>
        <div className='Container-form mb-3'>
          <div className='Container-header header-orange d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Planillas de insumos</h5>
            <Link to='/stock/nueva-planilla-insumos' className='btn btn-primary'>Nueva carga</Link>
          </div>
          <div className='Container-content'>
            {error && <div className='alert alert-danger'>{error}</div>}
            <p className='small text-muted'>Planillas de los últimos {diasListado} días de este establecimiento.</p>
            <div className='table-responsive'>
              <table className='table table-striped align-middle'>
                <thead>
                  <tr>
                    <th>Planilla</th>
                    <th>Fecha</th>
                    <th className='xs-hide'>Cargó</th>
                    <th className='text-end'>Renglones</th>
                    <th className='xs-hide'>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {planillas.length === 0 ? (
                    <tr><td colSpan='6' className='text-center text-muted'>No hay planillas de insumos.</td></tr>
                  ) : (
                    planillas.map((p) => (
                      <tr key={p.InsumosPlanillaId}>
                        <td>
                          {p.InsumosPlanillaId}
                          <div className='xs-show small text-muted'>{p.Usuario}</div>
                          <div className='xs-show'><EstadoInsumos planilla={p} /></div>
                        </td>
                        <td>{formatDateTime(p.Fecha)}</td>
                        <td className='xs-hide'>{p.Usuario}</td>
                        <td className='text-end'>{p.Renglones}</td>
                        <td className='xs-hide'><EstadoInsumos planilla={p} /></td>
                        <td className='text-end text-nowrap'>
                          <Button title='Ver detalle' variant='outline-success' size='sm' className='me-2' as={Link} to={`/stock/planilla-insumos/${p.InsumosPlanillaId}`}>
                            <FaEye />
                          </Button>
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

export default ListInsumos
