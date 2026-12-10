import { Badge } from 'react-bootstrap'
import { estadoPlanillaInsumos } from '../../utils/insumos'

// Estado de una planilla de insumos, para la carga y para la recepción
const EstadoInsumos = ({ planilla }) => {
  const estado = estadoPlanillaInsumos(planilla.Estado)
  return <Badge bg={estado.variant} text={estado.variant === 'warning' ? 'dark' : undefined}>{estado.texto}</Badge>
}

export default EstadoInsumos
