import { Route, Routes } from 'react-router-dom'
import Home from './Pages/Home/Home'
import LoginPage from './Pages/Login/Login'
import Page404 from './Pages/404/404'
import SelectEstablecimiento from './Pages/SelectEstablecimiento/SelectEstablecimiento'
import { AuthProvider } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import ConfigPage from './Pages/Config/ConfigPage'
import StockPage from './Pages/Stock/StockPage'
import NewOrder from './Pages/Orders/NewOrder'
import FrmSheetStock from './Pages/Stock/frmSheetStock'
import { DepositoProvider } from './contexts/DepositoContext'
import { ModalProvider } from './contexts/ModalContext'
import SelectDeposito from './Pages/SelectDeposito/SelectDeposito'
import ProtectedDeposito from './components/ProtectedDeposito'
import ListSheetsStock from './Pages/Stock/ListSheetsStock'
import GlobalModal from './components/GlobalModal/GlobalModal'
import { useEstablecimiento } from './contexts/EstablecimientoContext';
import ListNotifications from './Pages/Notifications/ListNotifications';
import ListMermas from './Pages/Stock/ListMermas'
import FrmSheetMermas from './Pages/Stock/frmMermas'
import ViewMermas from './Pages/Stock/viewMermas'
import ListInsumos from './Pages/Stock/ListInsumos'
import FrmInsumos from './Pages/Stock/frmInsumos'
import ViewInsumos from './Pages/Stock/viewInsumos'
import ListRecepcionInsumos from './Pages/Stock/ListRecepcionInsumos'
import FrmRecepcionInsumos from './Pages/Stock/frmRecepcionInsumos'
import ListBajasFabrica from './Pages/Stock/ListBajasFabrica'
import FrmBajasFabrica from './Pages/Stock/frmBajasFabrica'
import ViewBajaFabrica from './Pages/Stock/viewBajaFabrica'
import FrmNotificacion from './Pages/Notifications/frmNotificacion'
import ListDevoluciones from './Pages/Stock/ListDevoluciones'
import ChatWidget from './components/ChatWidget/ChatWidget'
import FrmDevoluciones from './Pages/Stock/frmDevoluciones'
import ViewDevolucion from './Pages/Stock/viewDevolucion'
import ListRecepcionDevoluciones from './Pages/Stock/ListRecepcionDevoluciones'
import FrmRecepcionDevolucion from './Pages/Stock/frmRecepcionDevolucion'
import { PermisosProvider } from './contexts/PermisosContext'
import ProtectedPermiso from './components/ProtectedPermiso'
import RegistroPage from './Pages/Login/Registro'
import CambiarClavePage from './Pages/Login/CambiarClave'
import RecuperarClavePage from './Pages/Login/RecuperarClave'

function App() {
  const { establecimiento } = useEstablecimiento();
  
  return (
    <AuthProvider>
      <ModalProvider>
          {establecimiento ? (
            <>
              <DepositoProvider >
              <PermisosProvider>
                <div className="app-main">
                  <Routes>
                    <Route path='/login' element={<LoginPage />} />
                    <Route path='/registro' element={<RegistroPage />} />
                    <Route path='/recuperar-clave' element={<RecuperarClavePage />} />
                    <Route path='/cambiar-clave' element={<ProtectedRoute><CambiarClavePage /></ProtectedRoute>} />
                    <Route path='/select-deposito' element={<SelectDeposito />} />
                    <Route path='/' element={<ProtectedRoute><Home /></ProtectedRoute>} />
                    <Route path='/configuraciones' element={<ProtectedRoute><ConfigPage /></ProtectedRoute>} />

                    {/* Rutas protegidas que requieren autenticación y selección de depósito */}              
                    <Route path='/pedidos/enviar-pedidos' element={<ProtectedRoute><ProtectedDeposito><NewOrder /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/carga-mermas' element={<ProtectedRoute><ProtectedDeposito><StockPage /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/control-inventario' element={<ProtectedRoute><ProtectedDeposito><StockPage /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/nueva-planilla' element={<ProtectedRoute><ProtectedDeposito><FrmSheetStock /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/listar-planillas' element={<ProtectedRoute><ProtectedDeposito><ListSheetsStock /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/listar-mermas' element={<ProtectedRoute><ProtectedDeposito><ListMermas /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/nueva-planilla-mermas' element={<ProtectedRoute><ProtectedDeposito><FrmSheetMermas /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/planilla-mermas/:id' element={<ProtectedRoute><ProtectedDeposito><ViewMermas /></ProtectedDeposito></ProtectedRoute>} />  
                    {/* Carga de insumos: solo con el permiso CargaInsumos (o administrador) */}
                    <Route path='/stock/listar-insumos' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='CargaInsumos'><ListInsumos /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/nueva-planilla-insumos' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='CargaInsumos'><FrmInsumos /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/planilla-insumos/:id' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='CargaInsumos'><ViewInsumos /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    {/* Casa Central: recepcion de las planillas de insumos de todos los establecimientos (permiso ConfirmaInsumos) */}
                    <Route path='/stock/recepcion-insumos' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='ConfirmaInsumos'><ListRecepcionInsumos /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/recepcion-insumos/:id' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='ConfirmaInsumos'><FrmRecepcionInsumos /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    {/* Casa Central: bajas de fábrica, sin aprobación (permiso BajasFabrica) */}
                    <Route path='/stock/listar-bajas-fabrica' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='BajasFabrica'><ListBajasFabrica /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/nueva-baja-fabrica' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='BajasFabrica'><FrmBajasFabrica /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/baja-fabrica/:id' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='BajasFabrica'><ViewBajaFabrica /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/notificaciones/listar-notificaciones' element={<ProtectedRoute><ProtectedDeposito><ListNotifications /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/notificaciones/nueva-notificacion' element={<ProtectedRoute><ProtectedDeposito><FrmNotificacion /></ProtectedDeposito></ProtectedRoute>} /> 
                    <Route path='/stock/listar-devoluciones' element={<ProtectedRoute><ProtectedDeposito><ListDevoluciones /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/nueva-devolucion' element={<ProtectedRoute><ProtectedDeposito><FrmDevoluciones /></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/planilla-devolucion/:id' element={<ProtectedRoute><ProtectedDeposito><ViewDevolucion /></ProtectedDeposito></ProtectedRoute>} />
                    {/* Deposito: recepcion y aprobacion de las devoluciones de todos los locales (permiso RecepcionDevoluciones) */}
                    <Route path='/stock/recepcion-devoluciones' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='RecepcionDevoluciones'><ListRecepcionDevoluciones /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='/stock/recepcion-devoluciones/:id' element={<ProtectedRoute><ProtectedDeposito><ProtectedPermiso permiso='RecepcionDevoluciones'><FrmRecepcionDevolucion /></ProtectedPermiso></ProtectedDeposito></ProtectedRoute>} />
                    <Route path='*' element={<Page404 />} />
                  </Routes>
                </div>
              </PermisosProvider>
              </DepositoProvider>
              <GlobalModal />
            </>
          ) : (
            <SelectEstablecimiento  />
          )}
      </ModalProvider>
      <ChatWidget />
    </AuthProvider>
  )
}

export default App
