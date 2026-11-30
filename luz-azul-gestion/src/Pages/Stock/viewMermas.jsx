import { Button, Form } from 'react-bootstrap'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import ShowError from '../../components/ShowError/ShowError'
import './stock.css'
import { useParams, useNavigate } from 'react-router-dom'
import { useViewMermas } from '../../hooks/useViewMermas'
import { avisoSinPrecio, formatearImporte, mostrarImporte } from '../../utils/preciosLista'

const ViewMermas = () => {
    const navigate = useNavigate();
    const {id} = useParams(); 
    const {
        items,
        concepto,
        valorizado,
        totalConIVA,
        productosSinPrecio,
        isLoading,
        errorMessage,
        showError,
        closeError,
        messageLoader
    } = useViewMermas(id)

    const handleVolverALista = () => {
        navigate("/stock/listar-mermas");
    };

  return (
    <>
        <Sidebar title={"Planilla de mermas"} />
        <div className='container' >
             <div className='Container-form mb-3'>
                <div className='Container-header header-orange'>
                    <h5>Detalle de planilla de mermas</h5>
                </div>
                <div className='Container-content'>
                    {concepto && <p className='text-muted'>Concepto: <strong>{concepto}</strong></p>}
                    {valorizado && (
                        <p className='text-muted'>Valorizado con los precios actuales de la lista del concepto.</p>
                    )}
                    <div className='table-responsive'>
                    <table className="table table-striped">
                        <thead>
                            <tr>    
                                <th className=''>Producto</th>
                                <th className='w-15 text-end'>Cantidad</th>
                                {valorizado && <th className='w-15 text-end'>Precio c/IVA</th>}
                                {valorizado && <th className='w-15 text-end'>Subtotal c/IVA</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item, index) => (
                                <tr key={index}>
                                    <td className='' >
                                        <Form.Label htmlFor="txtCodigo">{item.ProductoId} - {item.Descripcion}</Form.Label>
                                    </td>
                                    <td className='text-end w-15' >
                                        <div className='cantidades-container'>
                                            {item.Cantidades.length > 1 && (
                                            <div className='cantidades-item'>
                                                {item.Cantidades.map((cantidad, i) => (
                                                    <div key={i} >
                                                        {cantidad}
                                                    </div>
                                                ))}
                                            </div>
                                            )}
                                            <div className='cantidades-total'>
                                                {item.CantidadContada}
                                            </div> 
                                        </div>
                                    </td>
                                    {valorizado && (
                                        <td className='text-end w-15'>{mostrarImporte(item.PrecioConIVA)}</td>
                                    )}
                                    {valorizado && (
                                        <td className='text-end w-15'>{mostrarImporte(item.SubtotalConIVA)}</td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                        {valorizado && (
                            <tfoot>
                                <tr>
                                    <th colSpan={3} className='text-end'>Total c/IVA</th>
                                    <th className='text-end'>{formatearImporte(totalConIVA)}</th>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                    </div>
                    {valorizado && productosSinPrecio > 0 && (
                        <p className='text-danger text-end'>{avisoSinPrecio(productosSinPrecio)}</p>
                    )}
                    <div className='d-flex justify-content-end'>
                        <Button onClick={handleVolverALista} variant="primary">Volver a la lista</Button>
                    </div>
                </div>

               <ShowError
                message={errorMessage}
                show={showError}
                                onClose={closeError}
              />  
            </div>
        <Loader visible={isLoading} message={messageLoader} />
       </div>
    </>
  )
}

export default ViewMermas