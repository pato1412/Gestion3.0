import { Link, useParams } from 'react-router-dom'
import { Alert, Button, Spinner } from 'react-bootstrap'
import { FaRedo } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import { formatFullDateTime } from '../../utils/dateTime'
import { formatearCantidad, formatearImporte, textoIvaAsiento, textoStock } from '../../utils/bajasFabrica'
import { useViewBajaFabrica } from '../../hooks/useViewBajaFabrica'
import EstadoBajaFabrica from './EstadoBajaFabrica'
import './stock.css'

const ViewBajaFabrica = () => {
  const { id } = useParams()
  const {
    planilla,
    detalle,
    procesando,
    puedeReintentar,
    trabada,
    reintentar,
    isLoading,
    loadingMessage,
    error,
    cerrarError,
    mensaje,
    cerrarMensaje,
  } = useViewBajaFabrica(id)

  return (
    <>
      <Sidebar title='Bajas de Ezeiza' />
      <div className='container'>
        {error && <Alert variant='danger' dismissible onClose={cerrarError}>{error}</Alert>}
        {mensaje && <Alert variant='success' dismissible onClose={cerrarMensaje}>{mensaje}</Alert>}
        <div className='Container-form mb-3'>
          <div className='Container-header header-orange d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Baja de Ezeiza {id}</h5>
            <div className='d-flex gap-2'>
              {puedeReintentar && (
                <Button variant='light' size='sm' onClick={reintentar}>
                  <FaRedo className='me-1' /> Reintentar
                </Button>
              )}
              <Link to='/stock/listar-bajas-fabrica' className='btn btn-outline-primary btn-sm'>Volver</Link>
            </div>
          </div>
          <div className='Container-content'>
            {procesando && (
              <Alert variant='info' className='d-flex align-items-center'>
                <Spinner animation='border' size='sm' className='me-2' />
                Generando el movimiento de stock y el asiento en Simple Tempo. Al terminar se manda el mail.
              </Alert>
            )}
            {trabada && (
              <Alert variant='warning'>
                La planilla lleva mucho tiempo procesando. Podés reintentar: solo se hace lo que faltó.
              </Alert>
            )}
            {planilla && (
              <div className='mb-3'>
                <div className='item-inventario'><span>Concepto:</span> {planilla.Concepto}</div>
                <div className='item-inventario'><span>Fecha:</span> {formatFullDateTime(planilla.Fecha)}</div>
                {planilla.Establecimiento && <div className='item-inventario'><span>Establecimiento:</span> {planilla.Establecimiento}</div>}
                <div className='item-inventario'><span>Depósito:</span> {planilla.DepositoId}</div>
                <div className='item-inventario'><span>Cargó:</span> {planilla.Usuario}</div>
                {planilla.Observaciones && <div className='item-inventario'><span>Observaciones:</span> {planilla.Observaciones}</div>}
                <div className='item-inventario'><span>Estado:</span> <EstadoBajaFabrica planilla={planilla} /></div>
                {planilla.ErrorProceso && <div className='item-inventario text-danger'><span>Error:</span> {planilla.ErrorProceso}</div>}
                {planilla.AsientoId && (
                  <div className='item-inventario'><span>Asiento:</span> {planilla.AsientoId} por {formatearImporte(planilla.ImporteAsiento)}{textoIvaAsiento(planilla)}</div>
                )}
              </div>
            )}
            <div className='table-responsive'>
              <table className='table table-striped align-middle mb-0'>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Producto</th>
                    <th className='text-end'>Cantidad</th>
                    <th className='text-end xs-hide'>Precio s/IVA</th>
                    <th className='text-end'>Subtotal s/IVA</th>
                    <th className='text-end xs-hide'>Precio c/IVA</th>
                    <th className='text-end xs-hide'>Subtotal c/IVA</th>
                    <th className='xs-hide'>Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {detalle.length === 0 ? (
                    <tr><td colSpan='8' className='text-center text-muted'>{isLoading ? '' : 'La planilla no tiene renglones.'}</td></tr>
                  ) : (
                    detalle.map((r) => (
                      <tr key={r.Renglon}>
                        <td>{r.Renglon}</td>
                        <td>
                          {r.ProductoId} {r.Producto}
                          <div className={`xs-show small ${r.MovimientoOK ? 'text-muted' : 'text-danger'}`}>{textoStock(r)}</div>
                        </td>
                        <td className='text-end'>{formatearCantidad(r.Cantidad)}</td>
                        <td className='text-end xs-hide'>{formatearImporte(r.PrecioUnitario)}</td>
                        <td className='text-end'>{formatearImporte(r.Subtotal)}</td>
                        <td className='text-end xs-hide'>{formatearImporte(r.PrecioUnitarioConIVA)}</td>
                        <td className='text-end xs-hide'>{formatearImporte(r.SubtotalConIVA)}</td>
                        <td className={`xs-hide ${r.MovimientoOK ? '' : r.ErrorMovimiento ? 'text-danger' : 'text-muted'}`}>{textoStock(r)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {planilla && detalle.length > 0 && (
                  <tfoot>
                    <tr>
                      <th colSpan={3} className='text-end'>Totales</th>
                      <th className='xs-hide'></th>
                      <th className='text-end'>{formatearImporte(planilla.Total)}</th>
                      <th className='xs-hide'></th>
                      <th className='text-end xs-hide'>{formatearImporte(planilla.TotalConIVA)}</th>
                      <th className='xs-hide'></th>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      </div>
      <Loader visible={isLoading} message={loadingMessage} ShowProgress={false} />
    </>
  )
}

export default ViewBajaFabrica
