// src/components/admin/Usuarios.jsx
// Usuarios del sistema: crear con su rol y activar o desactivar.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'
import { useAuth } from '../../auth'

const ROLES = ['CAJERO', 'COCINA', 'REPARTIDOR', 'ADMIN']

export default function Usuarios() {
  const { usuario } = useAuth()
  const [usuarios, setUsuarios] = useState([])
  const [ocupadoId, setOcupadoId] = useState(null) // fila que se está guardando
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    try {
      setUsuarios(await api('/users/?limit=100'))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function cambiarActivo(u) {
    setOcupadoId(u.id)
    setError('')
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body: { activo: !u.activo } })
      await cargar()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupadoId(null)
    }
  }

  return (
    <div className="pila">
      <NuevoUsuario onCreado={cargar} />
      {error && <p className="error">{error}</p>}
      <section className="card">
        <h3>
          Usuarios <span className="muted">({usuarios.length})</span>
        </h3>
        <table className="tabla">
          <thead>
            <tr>
              <th>Email</th>
              <th>Rol</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => {
              const soyYo = u.id === usuario?.id // no te puedes desactivar a ti mismo
              return (
                <tr key={u.id} className={u.activo ? '' : 'admin-inactivo'}>
                  <td>
                    {u.email} {soyYo && <span className="muted">(tú)</span>}
                  </td>
                  <td>{u.rol}</td>
                  <td>{u.activo ? 'Activo' : 'Inactivo'}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      className={`btn btn-sm ${u.activo ? 'btn-peligro' : ''}`}
                      disabled={soyYo || ocupadoId === u.id}
                      onClick={() => cambiarActivo(u)}
                    >
                      {u.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function NuevoUsuario({ onCreado }) {
  const vacio = { email: '', password: '', rol: 'CAJERO' }
  const [datos, setDatos] = useState(vacio)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }))

  async function crear(e) {
    e.preventDefault()
    if (!datos.email.trim()) return setError('Escribe el email')
    if (datos.password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres')
    setEnviando(true)
    setError('')
    try {
      await api('/users/', { method: 'POST', body: { ...datos, email: datos.email.trim() } })
      setDatos(vacio)
      await onCreado()
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="card pila" onSubmit={crear}>
      <h3>Nuevo usuario</h3>
      <div className="fila admin-form">
        <label>
          Email
          <input type="email" value={datos.email} onChange={cambiar('email')} />
        </label>
        <label>
          Contraseña (mín. 8)
          <input type="password" value={datos.password} onChange={cambiar('password')} autoComplete="new-password" />
        </label>
        <label>
          Rol
          <select value={datos.rol} onChange={cambiar('rol')}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary" disabled={enviando}>
          {enviando ? 'Creando…' : 'Crear'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  )
}
