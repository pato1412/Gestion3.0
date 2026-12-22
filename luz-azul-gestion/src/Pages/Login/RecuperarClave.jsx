import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import './Login.css';
import { API_URLS, apiFetch } from '../../config/api';
import { useEstablecimiento } from '../../contexts/EstablecimientoContext';
import { aceptaUsuariosPropios } from '../../utils/usuariosPropios';

const LARGO_MINIMO_CLAVE = 8;

// "Olvidé mi contraseña" de los usuarios propios, en dos pasos: el usuario pide un código, le llega por mail
// y con ese código elige la contraseña nueva. Hasta que use el código, la contraseña anterior sigue sirviendo.
const RecuperarClavePage = () => {
  const { establecimiento } = useEstablecimiento();
  const [paso, setPaso] = useState('email');
  const [datos, setDatos] = useState({ email: '', codigo: '', clave: '', repetir: '' });
  const [errors, setErrors] = useState({});
  const [aviso, setAviso] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!aceptaUsuariosPropios(establecimiento)) return <Navigate to="/login" />;

  const cambiar = (campo) => (e) => setDatos((prev) => ({ ...prev, [campo]: e.target.value }));

  const validarEmail = () => {
    const nuevos = {};
    if (!/\S+@\S+\.\S+/.test(datos.email.trim())) nuevos.email = 'El email no es válido';
    setErrors(nuevos);
    return Object.keys(nuevos).length === 0;
  };

  const validarClave = () => {
    const nuevos = {};
    if (!/^\d{6}$/.test(datos.codigo.trim())) nuevos.codigo = 'El código tiene 6 números';
    if (datos.clave.length < LARGO_MINIMO_CLAVE) nuevos.clave = `La contraseña tiene que tener al menos ${LARGO_MINIMO_CLAVE} caracteres`;
    if (datos.repetir !== datos.clave) nuevos.repetir = 'Las contraseñas no coinciden';
    setErrors(nuevos);
    return Object.keys(nuevos).length === 0;
  };

  // Manda el POST y devuelve la respuesta si salió bien; si no, muestra el error y devuelve null
  const enviar = async (url, cuerpo, errorPorDefecto) => {
    setServerError(null);
    setIsSubmitting(true);
    try {
      const respuesta = await apiFetch(url, { method: 'POST', body: JSON.stringify(cuerpo) });
      if (respuesta?.bok) return respuesta;
      setServerError(respuesta?.message || errorPorDefecto);
    } catch {
      setServerError(`${errorPorDefecto} Intentá de nuevo.`);
    } finally {
      setIsSubmitting(false);
    }
    return null;
  };

  const pedirCodigo = async (e) => {
    e.preventDefault();
    if (!validarEmail()) return;
    const respuesta = await enviar(API_URLS.solicitarCodigoClave, { Email: datos.email.trim() }, 'No se pudo pedir el código.');
    if (respuesta) {
      setAviso(respuesta.message);
      setPaso('codigo');
    }
  };

  const restablecer = async (e) => {
    e.preventDefault();
    if (!validarClave()) return;
    const respuesta = await enviar(
      API_URLS.restablecerClave,
      { Email: datos.email.trim(), Codigo: datos.codigo.trim(), PasswordNueva: datos.clave },
      'No se pudo cambiar la contraseña.'
    );
    if (respuesta) {
      setAviso(respuesta.message);
      setPaso('listo');
    }
  };

  const volverAPedir = () => {
    setDatos((prev) => ({ ...prev, codigo: '', clave: '', repetir: '' }));
    setErrors({});
    setAviso(null);
    setServerError(null);
    setPaso('email');
  };

  const campo = (id, etiqueta, tipo, autocompletar, extra = {}) => (
    <div className="form-group">
      <label htmlFor={id}>{etiqueta}</label>
      <input
        type={tipo}
        id={id}
        value={datos[id]}
        onChange={cambiar(id)}
        autoComplete={autocompletar}
        className={errors[id] ? 'error' : ''}
        {...extra}
      />
      {errors[id] && <span className="error-message">{errors[id]}</span>}
    </div>
  );

  return (
    <div className="login-container">
      <div className="login-marca">
        <div className="login-logo">
          <img src="/images/logo-small.png" alt="Luz Azul" />
        </div>
        <h1 className="login-app">Gestión</h1>
      </div>
      <div className="login-card">
        <h2>Olvidé mi contraseña</h2>
        {paso === 'email' && (
          <form onSubmit={pedirCodigo} className="login-form" noValidate>
            <p className="login-aviso">Ingresá tu email y te mandamos un código para elegir una contraseña nueva.</p>
            {campo('email', 'Email', 'email', 'email')}
            <button type="submit" className="login-button" disabled={isSubmitting}>
              {isSubmitting ? 'Enviando...' : 'Mandarme el código'}
            </button>
            {serverError && <p className="error-message">{serverError}</p>}
            <Link to="/login" className="login-enlace">Volver a iniciar sesión</Link>
          </form>
        )}
        {paso === 'codigo' && (
          <form onSubmit={restablecer} className="login-form" noValidate>
            <p className="login-aviso">{aviso}</p>
            {campo('codigo', 'Código', 'text', 'one-time-code', { inputMode: 'numeric', maxLength: 6 })}
            {campo('clave', 'Contraseña nueva', 'password', 'new-password')}
            {campo('repetir', 'Repetir contraseña nueva', 'password', 'new-password')}
            <button type="submit" className="login-button" disabled={isSubmitting}>
              {isSubmitting ? 'Guardando...' : 'Guardar contraseña'}
            </button>
            {serverError && <p className="error-message">{serverError}</p>}
            <button type="button" className="login-enlace" onClick={volverAPedir}>Pedir otro código</button>
          </form>
        )}
        {paso === 'listo' && (
          <div className="login-form">
            <p className="login-aviso">{aviso}</p>
            <Link to="/login" className="login-enlace">Ir a iniciar sesión</Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default RecuperarClavePage;
