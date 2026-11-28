// src/pages/Entregas.jsx
// Pantalla de ENTREGAS: el repartidor ve sus domicilios listos y en camino,
// sale a entregar y marca entregado. Pensada para celular. Se refresca cada 15 s.
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import EstadoBadge from '../components/EstadoBadge'
import { duracion, pesos, segundosDesde } from '../utils'

const CLAVE_REPARTIDOR = 'orizen_repartidor_id'

const SECCIONES = [
  { estado: 'EMPAQUETADO', titulo: 'Listos para salir' },
  { estado: 'EN_TRANSITO', titulo: 'En camino' },
]

// localStorage puede fallar (modo privado, bloqueado): nunca rompe la pantalla
function leerRepartidorGuardado() {
  try {
    const valor = localStorage.getItem(CLAVE_REPARTIDOR)
    return valor ? Number(valor) : null
  } catch {
    return null
  }
}

function guardarRepartidor(id) {
  try {
    if (id) localStorage.setItem(CLAVE_REPARTIDOR, String(id))
    else localStorage.removeItem(CLAVE_REPARTIDOR)
  } catch {
    // sin almacenamiento: solo dura mientras la pantalla esté abierta
  }
}

export default function Entregas() {
  const { usuario } = useAuth()
  const esAdmin = usuario?.rol === 'ADMIN'

  const [repartidores, setRepartidores] = useState([])
  const [repartidorId, setRepartidorId] = useState(leerRepartidorGuardado)
  const [pedidos, setPedidos] = useState([]) // pedidos con cliente y cronómetros
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [, setTic] = useState(0) // fuerza a redibujar los relojes cada segundo
  const clientes = useRef({}) // id -> {nombre, telefono}, para no pedirlos dos veces

  useEffect(() => {
    api('/couriers/?limit=100')
      .then(setRepartidores)
      .catch((e) => setError(e.message))
  }, [])

  const cargar = useCallback(async () => {
    if (!repartidorId) return
    try {
      const lista = await api(`/couriers/${repartidorId}/orders?limit=100`)
      const activos = lista.filter(
        (p) => p.tipo_pedido === 'DOMICILIO' && SECCIONES.some((s) => s.estado === p.estado_actual),
      )
      // Cliente de cada pedido (con caché) y, si va en camino, su detalle con cronómetros
      const completos = await Promise.all(
        activos.map(async (p) => {
          if (!clientes.current[p.cliente_id]) {
            clientes.current[p.cliente_id] = await api(`/customers/${p.cliente_id}`)
          }
          const detalle = p.estado_actual === 'EN_TRANSITO' ? await api(`/orders/${p.id}`) : null
          return { ...p, cliente: clientes.current[p.cliente_id], cronometros: detalle?.cronometros ?? [] }
        }),
      )
      setPedidos(completos.sort((a, b) => a.id - b.id)) // el más viejo primero
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }, [repartidorId])

  // Carga al elegir repartidor + refresco cada 15 s (este rol no usa WebSocket)
  useEffect(() => {
    setPedidos([])
    setCargando(true)
    cargar()
    const id = setInterval(cargar, 15000)
    return () => clearInterval(id)
  }, [cargar])

  // Reloj de la pantalla
  useEffect(() => {
    const id = setInterval(() => setTic((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  function elegir(id) {
    setRepartidorId(id)
    if (!esAdmin) guardarRepartidor(id) // el admin solo está mirando, no se guarda
  }

  const yo = repartidores.find((r) => r.id === repartidorId)

  // Primera vez (o tras "Cambiar"): el repartidor dice quién es
  if (!repartidorId && !esAdmin) {
    return (
      <div className="entregas pila">
        <h2>¿Quién eres?</h2>
        {error && <p className="error">{error}</p>}
        {repartidores.length === 0 && !error && <p className="muted">Cargando repartidores…</p>}
        {repartidores
          .filter((r) => r.estado_disponibilidad !== 'INACTIVO')
          .map((r) => (
            <button key={r.id} className="btn btn-grande entregas-quien" onClick={() => elegir(r.id)}>
              <b>{r.nombre}</b>
              <span className="muted">{r.vehiculo}</span>
            </button>
          ))}
      </div>
    )
  }

  return (
    <div className="entregas pila">
      <div className="entre">
        <h2 style={{ margin: 0 }}>Entregas</h2>
        {esAdmin ? (
          <select value={repartidorId ?? ''} onChange={(e) => elegir(Number(e.target.value) || null)}>
            <option value="">Elegir repartidor…</option>
            {repartidores.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
          </select>
        ) : (
          <span className="fila">
            <b>{yo?.nombre ?? '…'}</b>
            <button className="btn btn-sm" onClick={() => elegir(null)}>
              Cambiar
            </button>
          </span>
        )}
      </div>
      {error && <p className="error">{error}</p>}

      {!repartidorId ? (
        <p className="muted">Elige un repartidor para ver sus entregas.</p>
      ) : (
        SECCIONES.map((sec) => {
          const deEstaSeccion = pedidos.filter((p) => p.estado_actual === sec.estado)
          return (
            <section key={sec.estado} className="pila">
              <h3 style={{ margin: '8px 0 0' }}>
                {sec.titulo} <span className="muted">({deEstaSeccion.length})</span>
              </h3>
              {deEstaSeccion.length === 0 && (
                <p className="muted" style={{ margin: 0 }}>
                  {cargando ? 'Cargando…' : 'Nada por aquí.'}
                </p>
              )}
              {deEstaSeccion.map((p) => (
                <TarjetaEntrega key={p.id} pedido={p} recargar={cargar} />
              ))}
            </section>
          )
        })
      )}
    </div>
  )
}

function TarjetaEntrega({ pedido, recargar }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const transito = pedido.cronometros.find((c) => c.nombre_proceso === 'TRANSITO' && c.estado_proceso === 'EN_CURSO')
  const enCamino = pedido.estado_actual === 'EN_TRANSITO'

  async function avanzar() {
    setOcupado(true)
    setError('')
    try {
      if (!enCamino) {
        await api(`/orders/${pedido.id}/statuses`, { method: 'POST', body: { estado: 'EN_TRANSITO' } })
        await api(`/orders/${pedido.id}/process-timers`, { method: 'POST', body: { nombre_proceso: 'TRANSITO' } })
      } else {
        if (transito) await api(`/process-timers/${transito.id}/stop`, { method: 'PATCH' })
        await api(`/orders/${pedido.id}/statuses`, { method: 'POST', body: { estado: 'ENTREGADO' } })
      }
    } catch (err) {
      setError(err.message)
    }
    await recargar()
    setOcupado(false)
  }

  return (
    <article className="card pila entregas-tarjeta">
      <div className="entre">
        <b>#{pedido.codigo_orden.slice(-6)}</b>
        <EstadoBadge estado={pedido.estado_actual} />
      </div>
      <div className="pila" style={{ gap: 4 }}>
        <span>
          <b>{pedido.cliente?.nombre ?? 'Cliente'}</b>
          {pedido.cliente?.telefono && (
            <>
              {' · '}
              <a href={`tel:${pedido.cliente.telefono}`}>{pedido.cliente.telefono}</a>
            </>
          )}
        </span>
        <span className="entregas-direccion">📍 {pedido.direccion_entrega || 'Sin dirección'}</span>
      </div>
      <div className="entre">
        <span className="muted">Total a cobrar</span>
        <b>{pesos(pedido.total)}</b>
      </div>
      {enCamino && transito && (
        <div className="entre">
          <span className="muted">En camino</span>
          <b className="entregas-reloj">{duracion(segundosDesde(transito.timestamp_inicio))}</b>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <button className={`btn btn-grande ${enCamino ? 'btn-ok' : 'btn-primary'}`} disabled={ocupado} onClick={avanzar}>
        {ocupado ? 'Guardando…' : enCamino ? 'Marcar entregado' : 'Salir a entregar'}
      </button>
    </article>
  )
}
