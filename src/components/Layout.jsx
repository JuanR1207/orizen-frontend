// src/components/Layout.jsx
// Barra superior con el logo, el menú según el rol y el botón de salir (estilo del landing).
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

// icono = nombre del ícono de Material Symbols (los mismos que usa el landing)
const MENU = [
  { ruta: '/caja', texto: 'Caja', icono: 'point_of_sale', roles: ['ADMIN', 'CAJERO'] },
  { ruta: '/cocina', texto: 'Cocina', icono: 'skillet', roles: ['ADMIN', 'COCINA'] },
  { ruta: '/entregas', texto: 'Entregas', icono: 'delivery_dining', roles: ['ADMIN', 'REPARTIDOR'] },
  { ruta: '/admin', texto: 'Admin', icono: 'monitoring', roles: ['ADMIN'] },
]

export default function Layout() {
  const { usuario, logout } = useAuth()
  const navigate = useNavigate()

  function salir() {
    logout()
    navigate('/login')
  }

  return (
    <>
      <header className="topbar">
        <img className="topbar-logo" src="/logo.png" alt="ORIZEN" />
        <nav>
          {MENU.filter((m) => m.roles.includes(usuario.rol)).map((m) => (
            <NavLink key={m.ruta} to={m.ruta}>
              <span className="icono" aria-hidden="true">{m.icono}</span>
              {m.texto}
            </NavLink>
          ))}
        </nav>
        <div className="usuario">
          <span className="usuario-pill">
            <span className="icono" aria-hidden="true">account_circle</span>
            <span className="email">{usuario.email}</span>
            <b>{usuario.rol}</b>
          </span>
          <button className="btn btn-ghost btn-sm" onClick={salir}>
            <span className="icono" aria-hidden="true">logout</span>
            Salir
          </button>
        </div>
      </header>
      <main className="contenido">
        <Outlet />
      </main>
    </>
  )
}
