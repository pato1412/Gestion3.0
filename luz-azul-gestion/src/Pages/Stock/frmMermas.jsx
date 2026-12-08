import {FaTrash } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import './stock.css'
import { formatFullDateTime } from '../../utils/dateTime'
import { Button, Row, Col, Form } from 'react-bootstrap'
import { Typeahead } from 'react-bootstrap-typeahead'
import Loader from '../../components/Loader/Loader'
import ShowError from '../../components/ShowError/ShowError'
import { useFrmMermas } from '../../hooks/useFrmMermas'
import { avisoSinPrecio, formatearImporte, mostrarImporte } from '../../utils/preciosLista'


const FrmMermas = () => {
    const {
        dateStart,
        singleSelections,
        setSingleSelections,
        options,
        isLoading,
        searchTerm,
        setSearchTerm,
        errorMessage,
        showError,
        closeError,
        progress,
        messageLoader,
        lastSavedTime,
        inputRefCantidad,
        inputRefCodigo,
        inputRefConcepto,
        conceptos,
        handleSelectConceptos,
        ingresarProducto,
        eliminarItem,
        handleGuardarPlanilla,
        filteredItems,
        valorizado,
        totalConIVA,
        productosSinPrecio,
        cargandoPrecios
    } = useFrmMermas()

  return (    
    <>
        <Sidebar title={"Planilla de mermas"} />
        <div className='container' >
                <p className='text-muted text-end'>
                    Fecha inicio: {formatFullDateTime(dateStart)}
                    {lastSavedTime && (
                        <span className='ms-3'>
                            | Autoguardado: {formatFullDateTime(lastSavedTime)}
                        </span>
                    )}
                </p>
                <div className='Container-form mb-3'>                
                    <div className='Container-header header-orange'>
                        <h5>Seleccion de concepto</h5>
                    </div>
                    <div className='Container-content'>
                        <Row>
                            <Col xs={12} md={6} className='mb-3'  >
                                <Form.Select
                                    ref={inputRefConcepto}
                                    id='txtConcepto'
                                    placeholder="Seleccione un concepto"
                                    onChange={handleSelectConceptos}
                                      >
                                    <option key="0" value="0">
                                        Seleccione un concepto
                                    </option>
                                    {conceptos.map((concepto) => (
                                        <option key={concepto.ConfigId} value={concepto.ConfigId}>
                                            {concepto.Descripcion}
                                        </option>
                                    ))}
                                </Form.Select>
                            </Col>
                        </Row>
                    </div>
                </div>
                <div className='Container-form mb-3'>                
                    <div className='Container-header header-orange'>
                        <h5>Seleccion de producto</h5>
                    </div>
                    <div className='Container-content'>
                    <Row >
                        <Col xs={12} md={6} className='mb-3'  >
                            <Form.Label htmlFor="txtCodigo">Codigo</Form.Label>
                            <Typeahead positionFixed
                                ref={inputRefCodigo}
                                id='txtCodigo' 
                                defaultInputValue=''  
                                onChange={(singleSelections) => {
                                    setSingleSelections(singleSelections);
                                }}
                                options={options} 
                                selected={singleSelections} 
                                labelKey={(option) => `${option.ProductoId} ${option.Descripcion}`}
                                placeholder="Ingrese el codigo del producto"
                            />
                            <Form.Text id="txtCodigoHelpBlock" muted>
                                Por favor, ingrese el código del producto con el scanner o el teclado.
                            </Form.Text>
                        </Col>
                        <Col xs={6} md={3} className='mb-3'>
                            <Form.Label htmlFor="txtCantidadContada">Cantidad</Form.Label>
                            <Form.Control
                                ref={inputRefCantidad}
                                id='txtCantidadContada'
                                placeholder="Cantidad"
                                aria-label="Cantidad"
                                type='number'
                                maxLength={15}                    
                            />
                        </Col>
                        <Col className="mb-3 d-flex d-flex align-items-center" xs={6} md={3}>
                            <Button onClick={ingresarProducto}   variant="success">Ingresar</Button>                   
                        </Col>
                    </Row>
                </div>
            </div>
            <div className='Container-form mb-3'>
                <div className='Container-header header-orange'>
                    <h5>Planilla de mermas</h5>
                </div>
                <div className='Container-content'>
                    <Row className='mb-3'>
                        <Col xs={12} md={6}>
                            <Form.Control
                                id="txtBuscar"
                                type="text"
                                placeholder="Buscar por código o descripción"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </Col>
                    </Row>
                    <div className='table-responsive'>
                    <table className="table table-striped">
                        <thead>
                            <tr>    
                                <th className=''>Producto</th>
                                <th className='w-15 text-end'>Cantidad</th>
                                {valorizado && <th className='w-15 text-end'>Precio c/IVA</th>}
                                {valorizado && <th className='w-15 text-end'>Subtotal c/IVA</th>}
                                <th className='w-5' ></th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredItems.map((item, index) => (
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
                                    <td className='w-5' >
                                        <Button variant="outline-danger" size="sm" title='Eliminar' onClick={() => eliminarItem(item)}>
                                            <FaTrash />
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        {valorizado && (
                            <tfoot>
                                <tr>
                                    <th colSpan={3} className='text-end'>Total c/IVA</th>
                                    <th className='text-end'>{cargandoPrecios ? '...' : formatearImporte(totalConIVA)}</th>
                                    <th></th>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                    </div>
                    {valorizado && productosSinPrecio > 0 && (
                        <p className='text-danger text-end'>{avisoSinPrecio(productosSinPrecio)}</p>
                    )}
                </div>
            </div>
            <Row >
                <Col className="mb-3 d-flex d-flex align-items-center justify-content-end" xs={12} md={12}>
                    <Button onClick={handleGuardarPlanilla} variant="primary">Guardar planilla</Button>                   
                </Col>
            </Row>
            <ShowError
                message={errorMessage}
                show={showError}
                onClose={closeError}
            />  
        </div>
        <Loader visible={isLoading} message={messageLoader} ShowProgress={true} progress={progress} />
    </>
    )
}

export default FrmMermas