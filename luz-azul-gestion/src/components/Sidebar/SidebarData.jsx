import React from 'react';
import * as FaIcons from 'react-icons/fa';
import * as AiIcons from 'react-icons/ai';
import * as IoIcons from 'react-icons/io';
import * as RiIcons from 'react-icons/ri';
import { useEstablecimiento } from '../../contexts/EstablecimientoContext';
import { useAuth } from '../../contexts/AuthContext';
import { usePermisos } from '../../contexts/PermisosContext';
import { esUsuarioPropio } from '../../utils/usuariosPropios';

export const SidebarData = () =>{
  const { establecimiento } = useEstablecimiento();
  const { user } = useAuth()
  const { tienePermiso } = usePermisos()
  const usuarioEmail = user?.email
  const usuarioNombre = user?.NombreCompleto || 'Usuario no disponible'

  const Items = [];
    Items.push(
    {
      title: 'Inicio',
      path: '/',
      icon: <AiIcons.AiFillHome />
    });

    Items.push({
      title: 'Stock',
      path: '#',
      icon: <FaIcons.FaBoxOpen />,
      iconClosed: <RiIcons.RiArrowDownSFill />,
      iconOpened: <RiIcons.RiArrowUpSFill />,

      subNav: [
        {
          title: 'Carga de inventario',
          path: '/stock/listar-planillas',
          icon: <FaIcons.FaClipboardList />
        },
        {
          title: 'Carga de mermas',
          path: '/stock/listar-mermas',
          icon: <FaIcons.FaMinusCircle />
        },
        // Insumos de la fábrica: solo con el permiso CargaInsumos (o administrador)
        ...(tienePermiso('CargaInsumos')
          ? [{
              title: 'Carga de insumos',
              path: '/stock/listar-insumos',
              icon: <FaIcons.FaBoxes />
            }]
          : []),
        {
          title: 'Devoluciones',
          path: '/stock/listar-devoluciones',
          icon: <FaIcons.FaUndoAlt />
        },
        {
          title: 'Orden de producción',
          path: 'https://app.simpletempo.com/inventory/ProductionOrders/ProductionOrders/Create',
          icon: <FaIcons.FaIndustry />,
          external: true
        }
      ]  
    });
     
    Items.push({
      title: 'Configuraciones',
      path: '#',
      icon: <FaIcons.FaTools />,
      iconClosed: <RiIcons.RiArrowDownSFill />,
      iconOpened: <RiIcons.RiArrowUpSFill />,

      subNav: [
        {
          title: 'Creá tu gráfica',
          path: 'https://flyers.luz-azul.com.ar/?EstablecimientoGUID=' + encodeURIComponent(establecimiento.EstablecimientoGUID) + "&email=" + encodeURIComponent(usuarioEmail) + "&nombre=" + encodeURIComponent(usuarioNombre),
          external: true,
          icon: <FaIcons.FaImage />
        },
        {
          title: 'Material franquiciados',
          path: 'https://bit.ly/material-franquiciado',
          external: true,
          icon: <FaIcons.FaGoogleDrive />
        }
      ]  
    });

    // Casa Central: solo en los establecimientos de Ezeiza y Fábrica
    const establecimientosCasaCentral = [
      import.meta.env.VITE_ST_ESTABLECIMIENTO_ID_EZEIZA,
      import.meta.env.VITE_ST_ESTABLECIMIENTO_ID_FABRICA
    ].map((id) => parseInt(id));
    if (establecimiento && establecimientosCasaCentral.includes(establecimiento.EstablecimientoId))
    {
      Items.push({
        title: 'Casa Central',
        path: '#',
        icon: <FaIcons.FaBuilding />,
        subNav: [
          // Solo para quien recibe las devoluciones en el depósito (o es administrador)
          ...(tienePermiso('RecepcionDevoluciones')
            ? [{
                title: 'Recepción de devoluciones',
                path: '/stock/recepcion-devoluciones',
                icon: <FaIcons.FaClipboardCheck />
              }]
            : []),
          // Recepción de las planillas de insumos de todos los establecimientos (o administrador)
          ...(tienePermiso('ConfirmaInsumos')
            ? [{
                title: 'Recepción de insumos',
                path: '/stock/recepcion-insumos',
                icon: <FaIcons.FaBoxOpen />
              }]
            : []),
          // Bajas de Ezeiza (en el código, bajas de fábrica): mueven stock y generan el asiento al guardar (o administrador)
          ...(tienePermiso('BajasFabrica')
            ? [{
                title: 'Bajas de Ezeiza',
                path: '/stock/listar-bajas-fabrica',
                icon: <FaIcons.FaIndustry />
              }]
            : []),
          {
            title: 'Notificaciones',
            path: '/notificaciones/listar-notificaciones',
            icon: <IoIcons.IoMdNotifications />
          }
        ]
      });
    }

    // La contraseña de los usuarios propios se cambia acá; la de los de Simple Tempo, en Simple Tempo
    if (esUsuarioPropio(user, establecimiento)) {
      Items.push({
        title: 'Cambiar contraseña',
        path: '/cambiar-clave',
        icon: <FaIcons.FaKey />,
        inferior: true
      });
    }

    // Al pie del menú, junto a "Cerrar sesión"
    Items.push({
      title: 'Cambiar depósito',
      path: '/select-deposito',
      icon: <FaIcons.FaExchangeAlt />,
      inferior: true
    });

    return Items;
} 

