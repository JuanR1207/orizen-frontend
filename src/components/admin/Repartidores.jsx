// src/components/admin/Repartidores.jsx
// Repartidores: registrar nuevos y cambiar su disponibilidad.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'

const DISPONIBILIDAD = {
  DISPONIBLE: 'Disponible',
  OCUPADO: 'Ocupado',
  INACTIVO: 'Inactivo',
}

export default function Repartidores() {
  const [repartidores, setRepartidores] = useState([])
  const [ocupadoId, setOcupadoId] = useState(null) // fila que se está guardando
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    try {
      setRepartidores(await api('/couriers/?limit=100'))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function cambiarEstado(id, estado) {
    setOcupadoId(id)
    setError('')
    try {
      await api(`/couriers/${id}`, { method: 'PATCH', body: { estado_disponibilidad: estado } })
      await cargar()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupadoId(null)
    }
  }

  return (
    <div className="pila">
      <NuevoRepartidor onCreado={cargar} />
      {error && <p className="error">{error}</p>}
      <section className="card">
        <h3>
          Repartidores <span className="muted">({repartidores.length})</span>
        </h3>
        <table className="tabla">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Teléfono</th>
              <th>Vehículo</th>
              <th>Disponibilidad</th>
            </tr>
          </thead>
          <tbody>
            {repartidores.map((r) => (
              <tr key={r.id} className={r.estado_disponibilidad === 'INACTIVO' ? 'admin-inactivo' : ''}>
                <td>{r.nombre}</td>
                <td>{r.telefono}</td>
                <td>{r.vehiculo}</td>
                <td>
                  <select
                    value={r.estado_disponibilidad}
                    disabled={ocupadoId === r.id}
                    onChange={(e) => cambiarEstado(r.id, e.target.value)}
                  >
                    {Object.entries(DISPONIBILIDAD).map(([valor, texto]) => (
                      <option key={valor} value={valor}>
                        {texto}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function NuevoRepartidor({ onCreado }) {
  const vacio = { nombre: '', telefono: '', vehiculo: '' }
  const [datos, setDatos] = useState(vacio)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }))

  async function crear(e) {
    e.preventDefault()
    const body = { nombre: datos.nombre.trim(), telefono: datos.telefono.trim(), vehiculo: datos.vehiculo.trim() }
    if (!body.nombre || !body.telefono || !body.vehiculo) {
      setError('Completa nombre, teléfono y vehículo')
      return
    }
    setEnviando(true)
    setError('')
    try {
      await api('/couriers/', { method: 'POST', body })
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
      <h3>Nuevo repartidor</h3>
      <div className="fila admin-form">
        <label>
          Nombre
          <input value={datos.nombre} onChange={cambiar('nombre')} />
        </label>
        <label>
          Teléfono
          <input value={datos.telefono} onChange={cambiar('telefono')} inputMode="tel" />
        </label>
        <label>
          Vehículo
          <input value={datos.vehiculo} onChange={cambiar('vehiculo')} placeholder="Moto" />
        </label>
        <button className="btn btn-primary" disabled={enviando}>
          {enviando ? 'Creando…' : 'Crear'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  )
}
