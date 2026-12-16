import { Link, useParams } from 'react-router-dom'
import { Alert, Button, Col, Form, Row } from 'react-bootstrap'
import { Typeahead } from 'react-bootstrap-typeahead'
import { FaCheck, FaFileExcel, FaPlus, FaRedo, FaTimes, FaTrash, FaUndo } from 'react-icons/fa'
import Sidebar from '../../components/Sidebar/Sidebar'
import Loader from '../../components/Loader/Loader'
import { formatFullDateTime } from '../../utils/dateTime'
import {
  ESTADO_INSUMOS,
  formatearCantidad,
  formatearImporte,
  subtotalInsumo,
  textoConcepto,
  textoRecepcion,
  textoStock,
} from '../../utils/insumos'
import { LARGO_LOTE, LARGO_OBSERVACION } from '../../hooks/useFrmInsumos'
import { useFrmRecepcionInsumos } from '../../hooks/useFrmRecepcionInsumos'
import EstadoInsumos from './EstadoInsumos'
import './stock.css'

const TEXTO_SOLO_REGISTRO = 'Solo registro (se descuenta por fórmula)'

// Asiento: un débito por concepto y los créditos por cuenta
const TablaAsiento = ({ asiento }) => (
  <div className='table-responsive'>
    <table className='table table-sm align-middle mb-0'>
      <thead>
        <tr>
          <th>Concepto</th>
          <th className='xs-hide'>Debe</th>
          <th className='xs-hide'>Haber</th>
          <th className='text-end'>Importe sin IVA</th>
        </tr>
      </thead>
      <tbody>
        {asiento.lineas.length === 0 ? (
          <tr><td colSpan='4' className='text-center text-muted'>Ningún renglón mueve stock: no se genera asiento.</td></tr>
        ) : (
          asiento.lineas.map((l) => (
            <tr key={l.ConfigId}>
              <td>{l.Concepto}</td>
              <td className='xs-hide'>{l.CuentaDebe}</td>
              <td className='xs-hide'>{l.CuentaHaber}</td>
              <td className='text-end'>{formatearImporte(l.Total)}</td>
            </tr>
          ))
        )}
      </tbody>
      {asiento.lineas.length > 0 && (
        <tfoot>
          <tr>
            <th colSpan='3' className='xs-hide text-end'>Total</th>
            <th className='text-end'>{formatearImporte(asiento.total)}</th>
          </tr>
        </tfoot>
      )}
    </table>
  </div>
)

const tituloGrupo = (grupo) => {
  if (grupo.clave === 'sin-concepto') return 'Sin concepto: revisá el sector'
  return grupo.clave === 'solo-registro' ? TEXTO_SOLO_REGISTRO : grupo.Concepto
}

// Encabezado de cada concepto. Va como una fila más del mismo tbody (no un tbody por concepto): así, al cambiar
// de concepto, React mueve la fila del renglón en vez de crearla de nuevo y no se pierde el foco.
const FilaConcepto = ({ grupo, columnas }) => {
  const vigentes = grupo.renglones.filter((r) => !r.Quitado).length
  return (
    <tr className='fila-concepto'>
      <td colSpan={columnas} className={grupo.clave === 'sin-concepto' ? 'text-danger' : ''}>
        {tituloGrupo(grupo)} <span className='fw-normal text-muted'>({vigentes} {vigentes === 1 ? 'renglón' : 'renglones'})</span>
      </td>
    </tr>
  )
}

// Filas de la tabla: el encabezado de cada concepto seguido de sus renglones
const filasPorConcepto = (grupos, columnas, filaRenglon) =>
  grupos.flatMap((grupo) => [
    <FilaConcepto key={grupo.clave} grupo={grupo} columnas={columnas} />,
    ...grupo.renglones.map(filaRenglon),
  ])

// Si el renglón cambió de concepto y quedó fuera de la pantalla, se desplaza hasta donde quedó
const seguirRenglon = (elemento) => {
  const fila = elemento.closest('tr')
  requestAnimationFrame(() => fila?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}

const FrmRecepcionInsumos = () => {
  const { id } = useParams()
  // Desestructurado: el hook devuelve refs y leerlas desde un objeto en el render rompe la regla react-hooks/refs
  const {
    agregar,
    asientoPrevio,
    asociacionElegida,
    cambiarCampo,
    cambiarProducto,
    cambiarRenglon,
    cerrarError,
    cerrarMensaje,
    descargar,
    deshacerCambios,
    detalle,
    editable,
    error,
    errorCatalogo,
    errorPrecios,
    errores,
    erroresRenglones,
    form,
    grupos,
    inputRefCantidad,
    inputRefProducto,
    isLoading,
    loadingMessage,
    mensaje,
    pedirConfirmacion,
    pedirRechazo,
    planilla,
    productos,
    quitarRenglon,
    reintentar,
    renglones,
    restaurarRenglon,
    sectoresDe,
    sectoresDisponibles,
    trabada,
  } = useFrmRecepcionInsumos(id)

  const procesando = planilla?.Estado === ESTADO_INSUMOS.PROCESANDO
  const conErrores = planilla?.Estado === ESTADO_INSUMOS.CON_ERRORES
  const aProcesar = detalle.filter((r) => !r.Quitado && r.ConfigId != null)
  const descontados = aProcesar.filter((r) => r.MovimientoOK).length

  return (
    <>
      <Sidebar title='Recepción de insumos' />
      <div className='container'>
        {errorCatalogo && <Alert variant='danger'>{errorCatalogo}</Alert>}
        {error && <Alert variant='danger' dismissible onClose={cerrarError}>{error}</Alert>}
        {mensaje && <Alert variant='success' dismissible onClose={cerrarMensaje}>{mensaje}</Alert>}

        <div className='Container-form mb-3'>
          <div className='Container-header header-green d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Recepción de insumos: planilla {id}</h5>
            <div className='d-flex gap-2'>
              <Button variant='light' size='sm' onClick={descargar} disabled={!planilla}>
                <FaFileExcel className='me-1' /> Excel
              </Button>
              <Link to='/stock/recepcion-insumos' className='btn btn-outline-primary btn-sm'>Volver</Link>
            </div>
          </div>
          <div className='Container-content'>
            {planilla && (
              <Row>
                <Col md={6}>
                  <div className='item-inventario'><span>Establecimiento:</span> {planilla.Establecimiento}</div>
                  <div className='item-inventario'><span>Depósito:</span> {planilla.DepositoId}</div>
                  <div className='item-inventario'><span>Cargó:</span> {planilla.Usuario} el {formatFullDateTime(planilla.Fecha)}</div>
                  {planilla.Observaciones && <div className='item-inventario'><span>Observaciones:</span> {planilla.Observaciones}</div>}
                </Col>
                <Col md={6}>
                  <div className='item-inventario'><span>Estado:</span> <EstadoInsumos planilla={planilla} /></div>
                  {planilla.UsuarioConfirmo && (
                    <div className='item-inventario'>
                      <span>{planilla.Estado === ESTADO_INSUMOS.RECHAZADA ? 'Rechazó:' : 'Confirmó:'}</span> {planilla.UsuarioConfirmo} el {formatFullDateTime(planilla.FechaConfirmacion)}
                    </div>
                  )}
                  {planilla.AsientoId && (
                    <div className='item-inventario'><span>Asiento:</span> {planilla.AsientoId} por {formatearImporte(planilla.ImporteAsiento)} (sin IVA)</div>
                  )}
                  {planilla.MotivoRechazo && <div className='item-inventario'><span>Motivo del rechazo:</span> {planilla.MotivoRechazo}</div>}
                </Col>
              </Row>
            )}
            {procesando && (
              <Alert variant='info' className='mt-3 mb-0'>
                Procesando en Simple Tempo: {descontados} de {aProcesar.length} renglones descontados del stock. Esta pantalla se actualiza sola.
                {trabada && (
                  <div className='mt-2 d-flex flex-wrap align-items-center justify-content-between gap-2'>
                    <span>Lleva más de media hora sin terminar: puede haberse cortado. Al reintentar solo se manda lo que falta.</span>
                    <Button variant='info' size='sm' onClick={reintentar} disabled={isLoading}>
                      <FaRedo className='me-1' /> Reintentar
                    </Button>
                  </div>
                )}
              </Alert>
            )}
            {conErrores && (
              <Alert variant='danger' className='mt-3 mb-0 d-flex flex-wrap align-items-center justify-content-between gap-2'>
                <span>{planilla.ErrorProceso || 'La planilla tuvo errores al procesarse.'} Al reintentar solo se manda lo que falta.</span>
                <Button variant='danger' size='sm' onClick={reintentar} disabled={isLoading}>
                  <FaRedo className='me-1' /> Reintentar
                </Button>
              </Alert>
            )}
          </div>
        </div>

        {editable && (
          <div className='Container-form mb-3'>
            <div className='Container-header header-orange'>
              <h5 className='mb-0'>Agregar un renglón</h5>
            </div>
            <div className='Container-content'>
              <Form onSubmit={agregar} noValidate>
                <Row className='g-2'>
                  <Col xs={12} lg={6}>
                    <Form.Group controlId='txtProductoRecepcion'>
                      <Form.Label>Producto</Form.Label>
                      <Typeahead positionFixed
                        ref={inputRefProducto}
                        id='txtProductoRecepcion'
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
                    <Form.Group controlId='txtCantidadRecepcion'>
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
                    <Form.Group controlId='selSectorRecepcion'>
                      <Form.Label>Sector</Form.Label>
                      <Form.Select value={form.sectorId} onChange={(e) => cambiarCampo('sectorId', e.target.value)} isInvalid={!!errores.sectorId}>
                        <option value=''>Elegí el sector</option>
                        {sectoresDisponibles.map((s) => <option key={s.SectorId} value={s.SectorId}>{s.Descripcion}</option>)}
                      </Form.Select>
                      <Form.Control.Feedback type='invalid'>{errores.sectorId}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col xs={12} lg={4}>
                    <Form.Group controlId='txtLoteRecepcion'>
                      <Form.Label>Lote</Form.Label>
                      <Form.Control value={form.lote} maxLength={LARGO_LOTE} onChange={(e) => cambiarCampo('lote', e.target.value)} isInvalid={!!errores.lote} />
                      <Form.Control.Feedback type='invalid'>{errores.lote}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col xs={12} lg={6}>
                    <Form.Group controlId='txtObservacionRecepcion'>
                      <Form.Label>Observación</Form.Label>
                      <Form.Control value={form.observaciones} maxLength={LARGO_OBSERVACION} onChange={(e) => cambiarCampo('observaciones', e.target.value)} isInvalid={!!errores.observaciones} />
                      <Form.Control.Feedback type='invalid'>{errores.observaciones}</Form.Control.Feedback>
                    </Form.Group>
                  </Col>
                  <Col xs={12} lg={2} className='d-flex align-items-end'>
                    <Button type='submit' variant='primary' className='w-100' disabled={isLoading}>
                      <FaPlus className='me-1' /> Agregar
                    </Button>
                  </Col>
                </Row>
                {asociacionElegida && (
                  <div className={`small mt-2 ${asociacionElegida.ConfigId == null ? 'text-warning' : 'text-muted'}`}>
                    Concepto: <b>{asociacionElegida.ConfigId == null ? TEXTO_SOLO_REGISTRO : textoConcepto(asociacionElegida)}</b>
                  </div>
                )}
              </Form>
            </div>
          </div>
        )}

        <div className='Container-form mb-3'>
          <div className='Container-header d-flex align-items-center justify-content-between'>
            <h5 className='mb-0'>Renglones ({editable ? renglones.filter((r) => !r.Quitado).length : detalle.filter((r) => !r.Quitado).length})</h5>
          </div>
          <div className='Container-content'>
            {editable && (
              <p className='small text-muted mb-2'>
                Podés corregir cantidad, sector, lote y observación, quitar renglones o agregar nuevos. Los renglones
                "por fórmula" quedan solo como registro: no mueven stock ni van al asiento. Están agrupados por
                concepto: si cambiás el sector, el renglón pasa al concepto que le corresponde.
              </p>
            )}
            <div className='table-responsive'>
              {editable ? (
                <table className='table align-middle mb-0 tabla-recepcion'>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th style={{ minWidth: '7rem' }}>Cantidad</th>
                      <th style={{ minWidth: '10rem' }}>Sector</th>
                      <th className='xs-hide' style={{ minWidth: '8rem' }}>Lote</th>
                      <th className='xs-hide' style={{ minWidth: '10rem' }}>Observación</th>
                      <th className='text-end xs-hide'>Subtotal</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {renglones.length === 0 ? (
                      <tr><td colSpan='7' className='text-center text-muted'>La planilla no tiene renglones.</td></tr>
                    ) : (
                      filasPorConcepto(grupos, 7, (r) => (
                        <tr key={r.clave} className={r.Quitado ? 'text-muted' : r.cambiado || r.Agregado ? 'table-warning' : ''}>
                          <td className={r.Quitado ? 'text-decoration-line-through' : ''}>
                            {r.Renglon > 0 ? `${r.Renglon}. ` : ''}{r.ProductoId} {r.Descripcion}
                            {r.Agregado && <div className='small text-success'>Agregado en la recepción</div>}
                            {r.cambiado && (
                              <div className='small text-muted'>
                                Cargado: {formatearCantidad(r.original.Cantidad)} · {r.original.Sector}
                                {r.original.Lote ? ` · Lote ${r.original.Lote}` : ''}
                              </div>
                            )}
                            {r.Quitado && <div className='small'>Quitado: no se procesa</div>}
                            {erroresRenglones[r.clave] && !r.Quitado && <div className='small text-danger'>{erroresRenglones[r.clave]}</div>}
                          </td>
                          <td>
                            <Form.Control size='sm' type='number' inputMode='decimal' min='0' step='any' disabled={r.Quitado}
                              value={r.Cantidad} onChange={(e) => cambiarRenglon(r.clave, 'Cantidad', e.target.value)} />
                          </td>
                          <td>
                            <Form.Select size='sm' disabled={r.Quitado} value={r.SectorId} onChange={(e) => {
                              cambiarRenglon(r.clave, 'SectorId', e.target.value)
                              seguirRenglon(e.target)
                            }}>
                              <option value=''>Elegí el sector</option>
                              {sectoresDe(r.ProductoId).map((s) => <option key={s.SectorId} value={s.SectorId}>{s.Descripcion}</option>)}
                            </Form.Select>
                          </td>
                          <td className='xs-hide'>
                            <Form.Control size='sm' maxLength={LARGO_LOTE} disabled={r.Quitado} value={r.Lote}
                              onChange={(e) => cambiarRenglon(r.clave, 'Lote', e.target.value)} />
                          </td>
                          <td className='xs-hide'>
                            <Form.Control size='sm' maxLength={LARGO_OBSERVACION} disabled={r.Quitado} value={r.Observaciones}
                              onChange={(e) => cambiarRenglon(r.clave, 'Observaciones', e.target.value)} />
                          </td>
                          <td className='text-end xs-hide text-nowrap'>
                            {!r.Quitado && r.ConfigId != null && (r.Precio != null
                              ? <span title={`${formatearImporte(r.Precio)} por unidad${r.OrigenPrecio === 'COMPRA' ? ' (precio de compra)' : ''}`}>{formatearImporte(subtotalInsumo(Number(r.Cantidad), r.Precio))}</span>
                              : <span className='text-danger small'>Sin precio</span>)}
                          </td>
                          <td className='text-end text-nowrap'>
                            {r.cambiado && !r.Quitado && (
                              <Button size='sm' variant='outline-secondary' className='me-2' title='Volver a lo cargado' onClick={(e) => {
                                deshacerCambios(r.clave)
                                seguirRenglon(e.currentTarget)
                              }}>
                                <FaUndo />
                              </Button>
                            )}
                            {r.Quitado ? (
                              <Button size='sm' variant='outline-success' title='Restaurar' onClick={() => restaurarRenglon(r.clave)}>
                                <FaUndo />
                              </Button>
                            ) : (
                              <Button size='sm' variant='outline-danger' title='Quitar' onClick={() => quitarRenglon(r.clave)}>
                                <FaTrash />
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className='table table-striped align-middle mb-0'>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th className='text-end'>Cantidad</th>
                      <th>Sector</th>
                      <th className='xs-hide'>Lote</th>
                      <th className='xs-hide text-end'>Precio</th>
                      <th className='xs-hide text-end'>Subtotal</th>
                      <th className='xs-hide'>Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalle.length === 0 ? (
                      <tr><td colSpan='7' className='text-center text-muted'>{isLoading ? '' : 'La planilla no tiene renglones.'}</td></tr>
                    ) : (
                      filasPorConcepto(grupos, 7, (r) => {
                        const recepcion = textoRecepcion(r)
                        const stock = textoStock(r, planilla?.Estado)
                        const procesa = !r.Quitado && r.ConfigId != null
                        return (
                          <tr key={r.Renglon} className={r.Quitado ? 'text-muted' : ''}>
                            <td>
                              <span className={r.Quitado ? 'text-decoration-line-through' : ''}>{r.Renglon}. {r.ProductoId} {r.Producto}</span>
                              {recepcion && <div className='small text-muted'>{recepcion}</div>}
                              {r.Observaciones && <div className='small text-muted text-break'>{r.Observaciones}</div>}
                              {stock && <div className={`xs-show small ${stock.startsWith('Error') ? 'text-danger' : ''}`}>{stock}</div>}
                            </td>
                            <td className='text-end'>{formatearCantidad(r.Cantidad)}</td>
                            <td>{r.Sector}</td>
                            <td className='xs-hide'>{r.Lote}</td>
                            <td className='xs-hide text-end text-nowrap'>{procesa && r.PrecioUnitario != null ? formatearImporte(r.PrecioUnitario) : ''}</td>
                            <td className='xs-hide text-end text-nowrap'>{procesa && r.PrecioUnitario != null ? formatearImporte(subtotalInsumo(r.Cantidad, r.PrecioUnitario)) : ''}</td>
                            <td className={`xs-hide small ${stock.startsWith('Error') ? 'text-danger' : ''}`}>{stock}</td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {planilla && planilla.Estado !== ESTADO_INSUMOS.RECHAZADA && (
          <div className='Container-form mb-3'>
            <div className='Container-header d-flex align-items-center justify-content-between'>
              <h5 className='mb-0'>{planilla.AsientoId ? `Asiento ${planilla.AsientoId}` : 'Asiento a generar'}</h5>
            </div>
            <div className='Container-content'>
              {editable && errorPrecios && <Alert variant='danger'>{errorPrecios}</Alert>}
              {editable && asientoPrevio.sinPrecio.length > 0 && (
                <Alert variant='warning'>Sin precio en Simple Tempo (no se puede confirmar): {asientoPrevio.sinPrecio.join(', ')}.</Alert>
              )}
              <p className='small text-muted mb-2'>
                Valorizado con la lista de costo sin IVA (o con el precio de compra si el producto no está en la lista),
                con el establecimiento y el depósito de la planilla.
              </p>
              <TablaAsiento asiento={asientoPrevio} />
              {editable && (
                <div className='d-flex flex-wrap justify-content-end gap-2 mt-3'>
                  <Button variant='outline-danger' onClick={pedirRechazo} disabled={isLoading}>
                    <FaTimes className='me-1' /> Rechazar
                  </Button>
                  <Button variant='success' onClick={pedirConfirmacion} disabled={isLoading}>
                    <FaCheck className='me-1' /> Confirmar y procesar
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <Loader visible={isLoading} message={loadingMessage} ShowProgress={false} />
    </>
  )
}

export default FrmRecepcionInsumos
