// src/pages/Admin.jsx
// Pantalla de ADMIN: solo maneja las pestañas; cada una vive en components/admin/.
import { useState } from 'react'
import Productos from '../components/admin/Productos'
import Repartidores from '../components/admin/Repartidores'
import Reporte from '../components/admin/Reporte'
import Usuarios from '../components/admin/Usuarios'

const PESTANAS = [
  { id: 'reporte', titulo: 'Reporte del día', Componente: Reporte },
  { id: 'productos', titulo: 'Productos', Componente: Productos },
  { id: 'repartidores', titulo: 'Repartidores', Componente: Repartidores },
  { id: 'usuarios', titulo: 'Usuarios', Componente: Usuarios },
]

export default function Admin() {
  const [activa, setActiva] = useState('reporte') // el reporte va primero: es el cierre de la demo
  const { Componente } = PESTANAS.find((p) => p.id === activa)

  return (
    <>
      <h2>Admin</h2>
      <nav className="tabs" role="tablist">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={p.id === activa}
            className={`tab ${p.id === activa ? 'activa' : ''}`}
            onClick={() => setActiva(p.id)}
          >
            {p.titulo}
          </button>
        ))}
      </nav>
      <Componente />
    </>
  )
}
