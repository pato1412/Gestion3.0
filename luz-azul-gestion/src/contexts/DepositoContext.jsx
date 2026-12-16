import { createContext, useContext, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { useEstablecimiento } from './EstablecimientoContext';
import { esDepositoVigente, guardarDeposito, leerDepositoGuardado } from '../utils/depositoGuardado';

const DepositoContext = createContext();

export const useDeposito = () => {
  const context = useContext(DepositoContext);
  if (!context) {
    throw new Error('useDeposito debe ser utilizado dentro de un DepositoProvider');
  }
  return context;
};

export const DepositoProvider = ({ children }) => {
  // El depósito seleccionado se lee de las cookies al crear el estado (sin useEffect).
  const [seleccionado, setSeleccionado] = useState(leerDepositoGuardado);
  const { user } = useAuth();
  const { establecimientoId } = useEstablecimiento();

  // Al cerrar sesión se olvida el depósito: en el próximo ingreso se vuelve a elegir
  if (!user && seleccionado) setSeleccionado(null);

  // Solo vale para el usuario y el establecimiento con los que se eligió
  const Deposito = esDepositoVigente(seleccionado, user?.id, establecimientoId) ? seleccionado : null;
  // Como texto: hay depósitos con id 0 y como número contaría como "sin depósito"
  const DepositoId = Deposito ? String(Deposito.DepositoId) : null;

  const loading = false;
  const navigate = useNavigate();
  const location = useLocation();

  const handleDepositoSelected = (deposito) => {
    /* Guardamos el depósito seleccionado en cookies para que esté disponible en toda la aplicación, incluso después de recargar la página */
    const elegido = { ...deposito, UsuarioId: user?.id, EstablecimientoId: establecimientoId };
    guardarDeposito(elegido);
    setSeleccionado(elegido);
    // Recarga la página para que los cambios se reflejen en todos los componentes
    if (location.pathname !== '/select-deposito') {
      navigate(0); // Recarga la página
    } else {
      navigate(-1); // Redirige a la página anterior si estamos en la selección de depósito para evitar recargar esa página innecesariamente
    } 
  }

  const value = {
    DepositoId,    
    Deposito,
    loading,
    handleDepositoSelected,
  };

  return (    
    <DepositoContext.Provider value={value}>
      {children}
    </DepositoContext.Provider>
  );
};