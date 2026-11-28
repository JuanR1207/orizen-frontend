// src/components/admin/Productos.jsx
// Menú: crear productos, editar nombre/precio y activar o desactivar (no se borran).
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'
import { pesos } from '../../utils'

// "18.000" -> 18000, "18.000,5" o "18000.5" -> 18000.5 (null si no es un precio válido)
function leerPrecio(texto) {
  let limpio = String(texto).trim().replace(/[$\s]/g, '')
  // Con coma, o con puntos de miles ("1.234.567"): los puntos son separadores de miles
  if (limpio.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    limpio = limpio.replace(/\./g, '').replace(',', '.')
  }
  const n = Number(limpio)
  return limpio !== '' && Number.isFinite(n) && n > 0 ? n : null
}

export default function Productos() {
  const [productos, setProductos] = useState([])
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    try {
      const lista = await api('/products/?limit=100')
      setProductos(lista.sort((a, b) => a.nombre.localeCompare(b.nombre)))
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  return (
    <div className="pila">
      <NuevoProducto onCreado={cargar} />
      {error && <p className="error">{error}</p>}
      <section className="card">
        <h3>
          Productos <span className="muted">({productos.length})</span>
        </h3>
        <table className="tabla">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Precio</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => (
              <FilaProducto key={p.id} producto={p} recargar={cargar} />
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function NuevoProducto({ onCreado }) {
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('')
  const [activo, setActivo] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  async function crear(e) {
    e.preventDefault()
    const valor = leerPrecio(precio)
    if (!nombre.trim() || valor === null) {
      setError('Escribe un nombre y un precio mayor que 0')
      return
    }
    setEnviando(true)
    setError('')
    try {
      await api('/products/', { method: 'POST', body: { nombre: nombre.trim(), precio: valor, activo } })
      setNombre('')
      setPrecio('')
      setActivo(true)
      await onCreado()
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="card pila" onSubmit={crear}>
      <h3>Nuevo producto</h3>
      <div className="fila admin-form">
        <label>
          Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label>
          Precio
          <input value={precio} onChange={(e) => setPrecio(e.target.value)} inputMode="decimal" placeholder="18000" />
        </label>
        <label className="admin-check">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
          Activo
        </label>
        <button className="btn btn-primary" disabled={enviando}>
          {enviando ? 'Creando…' : 'Crear'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  )
}

function FilaProducto({ producto, recargar }) {
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState(producto.nombre)
  const [precio, setPrecio] = useState(String(Number(producto.precio)))
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function guardar(cambios) {
    setOcupado(true)
    setError('')
    try {
      await api(`/products/${producto.id}`, { method: 'PATCH', body: cambios })
      setEditando(false)
      await recargar()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }

  function guardarEdicion() {
    const valor = leerPrecio(precio)
    if (!nombre.trim() || valor === null) {
      setError('Nombre y precio mayor que 0')
      return
    }
    guardar({ nombre: nombre.trim(), precio: valor })
  }

  function empezarEdicion() {
    setNombre(producto.nombre)
    setPrecio(String(Number(producto.precio)))
    setError('')
    setEditando(true)
  }

  return (
    <tr className={producto.activo ? '' : 'admin-inactivo'}>
      <td>
        {editando ? <input value={nombre} onChange={(e) => setNombre(e.target.value)} /> : producto.nombre}
        {error && <p className="error">{error}</p>}
      </td>
      <td>
        {editando ? (
          <input value={precio} onChange={(e) => setPrecio(e.target.value)} inputMode="decimal" size={8} />
        ) : (
          pesos(producto.precio)
        )}
      </td>
      <td>{producto.activo ? 'Activo' : 'Inactivo'}</td>
      <td>
        <div className="fila" style={{ justifyContent: 'flex-end' }}>
          {editando ? (
            <>
              <button className="btn btn-primary btn-sm" disabled={ocupado} onClick={guardarEdicion}>
                {ocupado ? 'Guardando…' : 'Guardar'}
              </button>
              <button className="btn btn-sm" disabled={ocupado} onClick={() => setEditando(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-sm" disabled={ocupado} onClick={empezarEdicion}>
                Editar
              </button>
              <button
                className={`btn btn-sm ${producto.activo ? 'btn-peligro' : ''}`}
                disabled={ocupado}
                onClick={() => guardar({ activo: !producto.activo })}
              >
                {producto.activo ? 'Desactivar' : 'Activar'}
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  )
}
