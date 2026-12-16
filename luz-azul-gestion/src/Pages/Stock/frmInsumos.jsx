import { Link } from 'react-router-dom'
import { Alert, Button, Col, Form, Row } from 'react-bootstrap'
import { Typeahead } from 'react-bootstrap-typeahead'
import { FaPen, FaPlus, FaTrash } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import { formatFullDateTime } from '../../utils/dateTime'
import { formatearCantidad, textoConcepto, TEXTO_FORMULA } from '../../utils/insumos'
import { LARGO_LOTE, LARGO_OBSERVACION, useFrmInsumos } from '../../hooks/useFrmInsumos'
import './stock.css'

const FrmInsumos = () => {
  // Desestructurado: el hook devuelve refs y leerlas desde un objeto en el render rompe la regla react-hooks/refs
  const {
    agregar,
    asociacionElegida,
    cambiarCampo,
    cambiarProducto,
    cerrarError,
    conceptoDeItem,
    confirmarGuardado,
    editarItem,
    error,
    errorCatalogo,
    errores,
    form,
    guardando,
    inputRefCantidad,
    inputRefProducto,
    isLoading,
    items,
    lastSavedTime,
    loadingMessage,
    productos,
    quitarItem,
    sectoresDisponibles,
  } = useFrmInsumos()
  const concepto = asociacionElegida

  return (
    <>
      <Sidebar title='Carga de insumos' />
      <div className='container'>
        {errorCatalogo && <Alert variant='danger'>{errorCatalogo}</Alert>}
        {error && <Alert variant='danger' dismissible onClose={cerrarError}>{error}</Alert>}

        <div className='Container-form mb-3'>
          <div className='Container-header header-orange d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Nueva carga de insumos</h5>
            <Link to='/stock/listar-insumos' className='btn btn-outline-primary btn-sm'>Volver</Link>
          </div>
          <div className='Container-content'>
            <Form onSubmit={agregar} noValidate>
              <Row className='g-2'>
                <Col xs={12} lg={6}>
                  <Form.Group controlId='txtProductoInsumo'>
                    <Form.Label>Producto</Form.Label>
                    <Typeahead positionFixed
                      ref={inputRefProducto}
                      id='txtProductoInsumo'
                      options={productos}
                      selected={form.producto}
                      onChange={cambiarProducto}
                      labelKey={(o) => `${o.ProductoId} ${o.Descripcion}`}
                      placeholder='Buscá por código o descripción'
                      isInvalid={!!errores.producto}
                    />
                    {errores.producto && <div className='invalid-feedback d-block'>{errores.producto}</div>}
                  </Form.Group>
                </Col>
                <Col xs={6} lg={2}>
                  <Form.Group controlId='txtCantidadInsumo'>
                    <Form.Label>Cantidad</Form.Label>
                    <Form.Control
                      ref={inputRefCantidad}
                      type='number'
                      inputMode='decimal'
                      min='0'
                      step='any'
                      value={form.cantidad}
                      onChange={(e) => cambiarCampo('cantidad', e.target.value)}
                      isInvalid={!!errores.cantidad}
                    />
                    <Form.Control.Feedback type='invalid'>{errores.cantidad}</Form.Control.Feedback>
                  </Form.Group>
                </Col>
                <Col xs={6} lg={4}>
                  <Form.Group controlId='selSectorInsumo'>
                    <Form.Label>Sector</Form.Label>
                    <Form.Select value={form.sectorId} onChange={(e) => cambiarCampo('sectorId', e.target.value)} isInvalid={!!errores.sectorId}>
                      <option value=''>Elegí el sector</option>
                      {sectoresDisponibles.map((s) => <option key={s.SectorId} value={s.SectorId}>{s.Descripcion}</option>)}
                    </Form.Select>
                    <Form.Control.Feedback type='invalid'>{errores.sectorId}</Form.Control.Feedback>
                  </Form.Group>
                </Col>
                <Col xs={12} lg={4}>
                  <Form.Group controlId='txtLoteInsumo'>
                    <Form.Label>Lote</Form.Label>
                    <Form.Control
                      value={form.lote}
                      maxLength={LARGO_LOTE}
                      onChange={(e) => cambiarCampo('lote', e.target.value)}
                      isInvalid={!!errores.lote}
                    />
                    <Form.Control.Feedback type='invalid'>{errores.lote}</Form.Control.Feedback>
                  </Form.Group>
                </Col>
                <Col xs={12} lg={6}>
                  <Form.Group controlId='txtObservacionInsumo'>
                    <Form.Label>Observación</Form.Label>
                    <Form.Control
                      value={form.observaciones}
                      maxLength={LARGO_OBSERVACION}
                      onChange={(e) => cambiarCampo('observaciones', e.target.value)}
                      isInvalid={!!errores.observaciones}
                    />
                    <Form.Control.Feedback type='invalid'>{errores.observaciones}</Form.Control.Feedback>
                  </Form.Group>
                </Col>
                <Col xs={12} lg={2} className='d-flex align-items-end'>
                  <Button type='submit' variant='primary' className='w-100' disabled={isLoading}>
                    <FaPlus className='me-1' /> Agregar
                  </Button>
                </Col>
              </Row>
              {concepto && (
                <div className={`small mt-2 ${concepto.ConfigId == null ? 'text-warning' : 'text-muted'}`}>
                  Concepto: <b>{textoConcepto(concepto)}</b>
                  {concepto.ConfigId == null && ': se carga, pero no se procesa.'}
                </div>
              )}
            </Form>
          </div>
        </div>

        <div className='Container-form mb-3'>
          <div className='Container-header d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Insumos cargados ({items.length})</h5>
            <Button variant='success' onClick={confirmarGuardado} disabled={items.length === 0 || guardando}>
              Guardar planilla
            </Button>
          </div>
          <div className='Container-content'>
            <p className='small text-muted mb-2'>
              {lastSavedTime
                ? `Guardado automáticamente en esta computadora: ${formatFullDateTime(lastSavedTime)}. Si cerrás o recargás la página, lo cargado vuelve a aparecer.`
                : 'Lo que cargues se guarda automáticamente en esta computadora hasta que guardes la planilla.'}
            </p>
            <div className='table-responsive'>
              <table className='table table-striped align-middle mb-0'>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className='text-end'>Cantidad</th>
                    <th>Sector</th>
                    <th className='xs-hide'>Concepto</th>
                    <th className='xs-hide'>Lote</th>
                    <th className='xs-hide'>Observación</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr><td colSpan='7' className='text-center text-muted'>Todavía no cargaste insumos.</td></tr>
                  ) : (
                    items.map((item) => {
                      const asociacion = conceptoDeItem(item)
                      return (
                        <tr key={item.id}>
                          <td>
                            {item.ProductoId} {item.Descripcion}
                            <div className='xs-show small text-muted'>
                              {textoConcepto(asociacion)}{item.Lote ? ` · Lote ${item.Lote}` : ''}{item.Observaciones ? ` · ${item.Observaciones}` : ''}
                            </div>
                          </td>
                          <td className='text-end'>{formatearCantidad(item.Cantidad)}</td>
                          <td>{item.Sector}</td>
                          <td className={`xs-hide ${asociacion?.ConfigId == null ? 'text-warning' : ''}`} title={asociacion?.ConfigId == null ? `${TEXTO_FORMULA}: no se procesa` : ''}>
                            {textoConcepto(asociacion)}
                          </td>
                          <td className='xs-hide'>{item.Lote}</td>
                          <td className='xs-hide text-break'>{item.Observaciones}</td>
                          <td className='text-end text-nowrap'>
                            <Button size='sm' variant='outline-primary' className='me-2' title='Corregir' onClick={() => editarItem(item)}>
                              <FaPen />
                            </Button>
                            <Button size='sm' variant='outline-danger' title='Quitar' onClick={() => quitarItem(item.id)}>
                              <FaTrash />
                            </Button>
                          </td>
                        </tr>
                      )
                    })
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

export default FrmInsumos
