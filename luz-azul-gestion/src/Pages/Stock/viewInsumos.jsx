import { Link, useParams } from 'react-router-dom'
import { Button } from 'react-bootstrap'
import { FaFileExcel } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import { formatFullDateTime } from '../../utils/dateTime'
import { formatearCantidad, textoConcepto } from '../../utils/insumos'
import { useViewInsumos } from '../../hooks/useViewInsumos'
import './stock.css'

const ViewInsumos = () => {
  const { id } = useParams()
  const { planilla, detalle, descargar, isLoading, loadingMessage, error } = useViewInsumos(id)

  return (
    <>
      <Sidebar title='Carga de insumos' />
      <div className='container'>
        {error && <div className='alert alert-danger'>{error}</div>}
        <div className='Container-form mb-3'>
          <div className='Container-header header-orange d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Planilla de insumos {id}</h5>
            <div className='d-flex gap-2'>
              <Button variant='light' size='sm' onClick={descargar} disabled={!planilla}>
                <FaFileExcel className='me-1' /> Excel
              </Button>
              <Link to='/stock/listar-insumos' className='btn btn-outline-light btn-sm'>Volver</Link>
            </div>
          </div>
          <div className='Container-content'>
            {planilla && (
              <div className='mb-3'>
                <div className='item-inventario'><span>Fecha:</span> {formatFullDateTime(planilla.Fecha)}</div>
                <div className='item-inventario'><span>Cargó:</span> {planilla.Usuario}</div>
                <div className='item-inventario'><span>Renglones:</span> {planilla.Renglones}</div>
                {planilla.Observaciones && <div className='item-inventario'><span>Observaciones:</span> {planilla.Observaciones}</div>}
              </div>
            )}
            <div className='table-responsive'>
              <table className='table table-striped align-middle mb-0'>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Producto</th>
                    <th className='text-end'>Cantidad</th>
                    <th>Sector</th>
                    <th className='xs-hide'>Concepto</th>
                    <th className='xs-hide'>Lote</th>
                    <th className='xs-hide'>Observación</th>
                  </tr>
                </thead>
                <tbody>
                  {detalle.length === 0 ? (
                    <tr><td colSpan='7' className='text-center text-muted'>{isLoading ? '' : 'La planilla no tiene renglones.'}</td></tr>
                  ) : (
                    detalle.map((r) => (
                      <tr key={r.Renglon}>
                        <td>{r.Renglon}</td>
                        <td>
                          {r.ProductoId} {r.Producto}
                          <div className='xs-show small text-muted'>{textoConcepto(r)}{r.Lote ? ` · Lote ${r.Lote}` : ''}</div>
                        </td>
                        <td className='text-end'>{formatearCantidad(r.Cantidad)}</td>
                        <td>{r.Sector}</td>
                        <td className={`xs-hide ${r.ConfigId == null ? 'text-warning' : ''}`}>{textoConcepto(r)}</td>
                        <td className='xs-hide'>{r.Lote}</td>
                        <td className='xs-hide text-break'>{r.Observaciones}</td>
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

export default ViewInsumos
