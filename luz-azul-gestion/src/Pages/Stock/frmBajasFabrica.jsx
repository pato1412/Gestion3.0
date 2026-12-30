import { FaTrash } from 'react-icons/fa'
import { Link } from 'react-router-dom'
import { Button, Row, Col, Form } from 'react-bootstrap'
import { Typeahead } from 'react-bootstrap-typeahead'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import ShowError from '../../components/ShowError/ShowError'
import { formatFullDateTime } from '../../utils/dateTime'
import { mostrarImporte } from '../../utils/preciosLista'
import { formatearCantidad, formatearImporte } from '../../utils/bajasFabrica'
import { useFrmBajasFabrica } from '../../hooks/useFrmBajasFabrica'
import './stock.css'

const FrmBajasFabrica = () => {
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
    currentConcepto,
    conceptos,
    handleSelectConceptos,
    ingresarProducto,
    eliminarItem,
    handleGuardarPlanilla,
    filteredItems,
    valorizado,
    total,
    totalConIVA,
    productosSinPrecio,
    cargandoPrecios,
    errorPrecios,
    reintentarPrecios
  } = useFrmBajasFabrica()

  const columnas = valorizado ? 7 : 3

  return (
    <>
      <Sidebar title='Bajas de Ezeiza' />
      <div className='container'>
        <p className='text-muted text-end'>
          Fecha inicio: {formatFullDateTime(dateStart)}
          {lastSavedTime && (
            <span className='ms-3'>
              | Autoguardado: {formatFullDateTime(lastSavedTime)}
            </span>
          )}
        </p>
        <div className='Container-form mb-3'>
          <div className='Container-header header-orange d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Selección de concepto</h5>
            <Link to='/stock/listar-bajas-fabrica' className='btn btn-outline-primary btn-sm'>Volver</Link>
          </div>
          <div className='Container-content'>
            <Row>
              <Col xs={12} md={6} className='mb-3'>
                <Form.Select id='txtConcepto' value={currentConcepto} onChange={handleSelectConceptos}>
                  <option value='0'>Seleccione un concepto</option>
                  {conceptos.map((concepto) => (
                    <option key={concepto.ConfigId} value={concepto.ConfigId}>
                      {concepto.Descripcion}
                    </option>
                  ))}
                </Form.Select>
                <Form.Text muted>
                  Los productos se valorizan con la lista del concepto. El asiento se genera con IVA incluido.
                </Form.Text>
              </Col>
            </Row>
          </div>
        </div>
        <div className='Container-form mb-3'>
          <div className='Container-header header-orange'>
            <h5>Selección de producto</h5>
          </div>
          <div className='Container-content'>
            <Row>
              <Col xs={12} md={6} className='mb-3'>
                <Form.Label htmlFor='txtCodigo'>Código</Form.Label>
                <Typeahead
                  positionFixed
                  ref={inputRefCodigo}
                  id='txtCodigo'
                  defaultInputValue=''
                  onChange={(seleccion) => setSingleSelections(seleccion)}
                  options={options}
                  selected={singleSelections}
                  labelKey={(option) => `${option.ProductoId} ${option.Descripcion}`}
                  placeholder='Ingrese el código del producto'
                />
                <Form.Text muted>
                  Por favor, ingrese el código del producto con el scanner o el teclado.
                </Form.Text>
              </Col>
              <Col xs={6} md={3} className='mb-3'>
                <Form.Label htmlFor='txtCantidad'>Cantidad</Form.Label>
                <Form.Control
                  ref={inputRefCantidad}
                  id='txtCantidad'
                  placeholder='Cantidad'
                  aria-label='Cantidad'
                  type='number'
                  min='0'
                  step='any'
                  onKeyDown={(e) => { if (e.key === 'Enter') ingresarProducto() }}
                />
              </Col>
              <Col className='mb-3 d-flex align-items-center' xs={6} md={3}>
                <Button onClick={ingresarProducto} variant='success'>Ingresar</Button>
              </Col>
            </Row>
          </div>
        </div>
        <div className='Container-form mb-3'>
          <div className='Container-header header-orange'>
            <h5>Planilla de bajas de Ezeiza</h5>
          </div>
          <div className='Container-content'>
            <Row className='mb-3'>
              <Col xs={12} md={6}>
                <Form.Control
                  id='txtBuscar'
                  type='text'
                  placeholder='Buscar por código o descripción'
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </Col>
            </Row>
            {!valorizado && (
              <p className='text-muted'>Elegí el concepto para ver los precios de la lista.</p>
            )}
            {errorPrecios && (
              <div className='alert alert-danger d-flex align-items-center justify-content-between'>
                <span>{errorPrecios}</span>
                <Button variant='outline-danger' size='sm' onClick={reintentarPrecios}>Reintentar</Button>
              </div>
            )}
            <div className='table-responsive'>
              <table className='table table-striped align-middle'>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className='text-end'>Cantidad</th>
                    {valorizado && <th className='text-end xs-hide'>Precio s/IVA</th>}
                    {valorizado && <th className='text-end'>Subtotal s/IVA</th>}
                    {valorizado && <th className='text-end xs-hide'>Precio c/IVA</th>}
                    {valorizado && <th className='text-end xs-hide'>Subtotal c/IVA</th>}
                    <th className='w-5'></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={columnas} className='text-center text-muted'>Todavía no hay productos en la planilla.</td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => (
                      <tr key={item.ProductoId} className={valorizado && item.Precio === null ? 'table-danger' : ''}>
                        <td>
                          {item.ProductoId} - {item.Descripcion}
                          {valorizado && item.Precio === null && (
                            <div className='small text-danger'>Sin precio en la lista: no se puede cargar.</div>
                          )}
                        </td>
                        <td className='text-end'>
                          <div className='cantidades-container'>
                            {item.Cantidades.length > 1 && (
                              <div className='cantidades-item'>
                                {item.Cantidades.map((cantidad, i) => (
                                  <div key={i}>{formatearCantidad(cantidad)}</div>
                                ))}
                              </div>
                            )}
                            <div className='cantidades-total'>{formatearCantidad(item.CantidadContada)}</div>
                          </div>
                        </td>
                        {valorizado && <td className='text-end xs-hide'>{mostrarImporte(item.Precio)}</td>}
                        {valorizado && <td className='text-end'>{mostrarImporte(item.Subtotal)}</td>}
                        {valorizado && <td className='text-end xs-hide'>{mostrarImporte(item.PrecioConIVA)}</td>}
                        {valorizado && <td className='text-end xs-hide'>{mostrarImporte(item.SubtotalConIVA)}</td>}
                        <td className='w-5'>
                          <Button variant='outline-danger' size='sm' title='Eliminar' onClick={() => eliminarItem(item)}>
                            <FaTrash />
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {valorizado && (
                  <tfoot>
                    <tr>
                      <th colSpan={2} className='text-end'>Totales</th>
                      <th className='xs-hide'></th>
                      <th className='text-end'>{cargandoPrecios ? '...' : formatearImporte(total)}</th>
                      <th className='xs-hide'></th>
                      <th className='text-end xs-hide'>{cargandoPrecios ? '...' : formatearImporte(totalConIVA)}</th>
                      <th></th>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {valorizado && productosSinPrecio.length > 0 && (
              <p className='text-danger text-end'>
                {productosSinPrecio.length === 1
                  ? 'Hay 1 producto sin precio en la lista: quitalo para poder guardar la planilla.'
                  : `Hay ${productosSinPrecio.length} productos sin precio en la lista: quitalos para poder guardar la planilla.`}
              </p>
            )}
          </div>
        </div>
        <Row>
          <Col className='mb-3 d-flex align-items-center justify-content-end' xs={12}>
            <Button onClick={handleGuardarPlanilla} variant='primary'>Guardar planilla</Button>
          </Col>
        </Row>
        <ShowError message={errorMessage} show={showError} onClose={closeError} />
      </div>
      <Loader visible={isLoading} message={messageLoader} ShowProgress={true} progress={progress} />
    </>
  )
}

export default FrmBajasFabrica
