import { Badge } from 'react-bootstrap'
import { estadoPlanillaBaja } from '../../utils/bajasFabrica'

// Estado de una planilla de bajas de fábrica
const EstadoBajaFabrica = ({ planilla }) => {
  const estado = estadoPlanillaBaja(planilla.Estado)
  return <Badge bg={estado.variant}>{estado.texto}</Badge>
}

export default EstadoBajaFabrica
