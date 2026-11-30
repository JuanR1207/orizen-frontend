// src/pages/Caja.jsx
// Pantalla de CAJA: el cajero toma pedidos nuevos y sigue los pedidos del día
// (asigna repartidor, entrega en mostrador o cancela). Se actualiza en tiempo real.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, urlWebSocketCocina } from '../api'
import { ESTADOS_FINALES, hora, hoyBogota, pesos } from '../utils'
import EstadoBadge from '../components/EstadoBadge'

// Estados en los que todavía se puede cancelar (antes de EN_TRANSITO)
const CANCELABLES = ['EN_COLA', 'EN_PREPARACION', 'EMPAQUETADO']

export default function Caja() {
  const [clientes, setClientes] = useState([])
  const [productos, setProductos] = useState([]) // solo los activos
  const [repartidores, setRepartidores] = useState([])
  const [pedidos, setPedidos] = useState([])
  const [enVivo, setEnVivo] = useState(false)
  const [error, setError] = useState('')

  // Pedidos y repartidores cambian todo el tiempo: se recargan juntos
  const cargar = useCallback(async () => {
    try {
      const [lista, reps] = await Promise.all([
        api(`/orders/?fecha=${hoyBogota()}&limit=100`),
        api('/couriers/?limit=100'),
      ])
      setPedidos([...lista].sort((a, b) => b.id - a.id)) // el más nuevo arriba
      setRepartidores(reps)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  // Clientes y menú se cargan una sola vez
  useEffect(() => {
    api('/customers/?limit=100')
      .then(setClientes)
      .catch((e) => setError(e.message))
    api('/products/?limit=100')
      .then((lista) => setProductos(lista.filter((p) => p.activo)))
      .catch((e) => setError(e.message))
  }, [])

  // Carga inicial + respaldo cada 30 s por si se pierde algún aviso
  useEffect(() => {
    cargar()
    const id = setInterval(cargar, 30000)
    return () => clearInterval(id)
  }, [cargar])

  // WebSocket: cada aviso (pedido_creado / estado_cambiado) recarga la lista.
  // Si la conexión se cae, se vuelve a conectar a los 3 segundos.
  const ws = useRef(null)
  useEffect(() => {
    let cerrado = false
    let reintento
    function conectar() {
      const socket = new WebSocket(urlWebSocketCocina())
      ws.current = socket
      socket.onopen = () => setEnVivo(true)
      socket.onmessage = () => setTimeout(cargar, 300)
      socket.onclose = () => {
        setEnVivo(false)
        if (!cerrado) reintento = setTimeout(conectar, 3000)
      }
    }
    conectar()
    return () => {
      cerrado = true
      clearTimeout(reintento)
      ws.current?.close()
    }
  }, [cargar])

  return (
    <>
      <div className="entre" style={{ marginBottom: 16 }}>
        <h2>Caja</h2>
        <span className="en-vivo">
          <span className="punto" style={{ background: enVivo ? 'var(--ok)' : undefined }} />
          {enVivo ? 'En vivo' : 'Reconectando…'}
        </span>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="caja-grid">
        <NuevoPedido
          clientes={clientes}
          productos={productos}
          onClienteCreado={(c) => setClientes((lista) => [...lista, c])}
          onPedidoCreado={cargar}
        />
        <PedidosDeHoy pedidos={pedidos} clientes={clientes} repartidores={repartidores} recargar={cargar} />
      </div>
    </>
  )
}

/* ---------- Columna 1: tomar un pedido nuevo ---------- */

function NuevoPedido({ clientes, productos, onClienteCreado, onPedidoCreado }) {
  const [busqueda, setBusqueda] = useState('')
  const [cliente, setCliente] = useState(null)
  const [registrando, setRegistrando] = useState(false)
  const [tipo, setTipo] = useState('DOMICILIO')
  const [direccion, setDireccion] = useState('')
  const [carrito, setCarrito] = useState({}) // producto_id -> cantidad
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [creado, setCreado] = useState(null) // código del último pedido creado

  // Filtro en el navegador por nombre o teléfono
  const coincidencias = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return []
    return clientes
      .filter((c) => c.nombre.toLowerCase().includes(q) || (c.telefono ?? '').includes(q))
      .slice(0, 8)
  }, [busqueda, clientes])

  const total = productos.reduce((suma, p) => suma + Number(p.precio) * (carrito[p.id] ?? 0), 0)
  const items = Object.entries(carrito)
    .filter(([, cantidad]) => cantidad > 0)
    .map(([id, cantidad]) => ({ producto_id: Number(id), cantidad }))

  function cambiarCantidad(id, delta) {
    setCarrito((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + delta) }))
  }

  function limpiar() {
    setBusqueda('')
    setCliente(null)
    setTipo('DOMICILIO')
    setDireccion('')
    setCarrito({})
  }

  // Qué falta para poder crear el pedido (null = todo listo)
  const falta = !cliente
    ? 'Elige un cliente'
    : tipo === 'DOMICILIO' && !direccion.trim()
      ? 'Escribe la dirección de entrega'
      : items.length === 0
        ? 'Agrega al menos un producto'
        : null

  async function crear(e) {
    e.preventDefault()
    if (falta) return
    setEnviando(true)
    setError('')
    setCreado(null)
    try {
      const body = { cliente_id: cliente.id, tipo_pedido: tipo, items }
      if (tipo === 'DOMICILIO') body.direccion_entrega = direccion.trim()
      const pedido = await api('/orders/', { method: 'POST', body })
      setCreado(pedido.codigo_orden)
      limpiar()
      onPedidoCreado()
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="card pila" onSubmit={crear}>
      <h3>Nuevo pedido</h3>

      {/* Cliente: buscar o registrar */}
      {cliente ? (
        <div className="entre caja-cliente">
          <span>
            <b>{cliente.nombre}</b> <span className="muted">· {cliente.telefono}</span>
          </span>
          <button type="button" className="btn btn-sm" disabled={enviando} onClick={() => setCliente(null)}>
            Cambiar
          </button>
        </div>
      ) : registrando ? (
        <NuevoCliente
          onCreado={(c) => {
            onClienteCreado(c)
            setCliente(c)
            setRegistrando(false)
          }}
          onCancelar={() => setRegistrando(false)}
        />
      ) : (
        <div className="pila">
          <label>
            Cliente
            <input
              placeholder="Buscar por nombre o teléfono"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </label>
          {coincidencias.length > 0 && (
            <ul className="caja-lista">
              {coincidencias.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setCliente(c)}>
                    <b>{c.nombre}</b> <span className="muted">{c.telefono}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {busqueda.trim() && coincidencias.length === 0 && <p className="muted">Sin resultados.</p>}
          <button type="button" className="btn btn-sm" onClick={() => setRegistrando(true)}>
            + Registrar cliente nuevo
          </button>
        </div>
      )}

      {/* Tipo de pedido y dirección */}
      <div className="fila">
        {[
          ['DOMICILIO', '🛵 Domicilio'],
          ['RECOGER', '🏪 Recoger'],
        ].map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            className={`btn ${tipo === valor ? 'btn-primary' : ''}`}
            onClick={() => setTipo(valor)}
          >
            {texto}
          </button>
        ))}
      </div>
      {tipo === 'DOMICILIO' && (
        <label>
          Dirección de entrega
          <input value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Calle 10 # 20-30" />
        </label>
      )}

      {/* Menú con +/- */}
      <div className="pila caja-menu">
        {productos.length === 0 && <p className="muted">No hay productos activos.</p>}
        {productos.map((p) => {
          const cantidad = carrito[p.id] ?? 0
          return (
            <div key={p.id} className={`entre caja-producto ${cantidad > 0 ? 'elegido' : ''}`}>
              <span>
                {p.nombre} <span className="muted">{pesos(p.precio)}</span>
              </span>
              <span className="fila">
                <button type="button" className="btn btn-sm" disabled={cantidad === 0} onClick={() => cambiarCantidad(p.id, -1)}>
                  −
                </button>
                <b className="caja-cantidad">{cantidad}</b>
                <button type="button" className="btn btn-sm" onClick={() => cambiarCantidad(p.id, 1)}>
                  +
                </button>
              </span>
            </div>
          )
        })}
      </div>

      {/* Total estimado (el servidor calcula el definitivo) */}
      <div className="entre caja-total">
        <span className="muted">Total estimado</span>
        <b>{pesos(total)}</b>
      </div>

      {error && <p className="error">{error}</p>}
      {creado && <p className="caja-ok">✅ Pedido creado: <b>{creado}</b></p>}
      <button className="btn btn-primary" disabled={enviando || !!falta} title={falta ?? ''}>
        {enviando ? 'Creando…' : 'Crear pedido'}
      </button>
      {falta && <span className="muted">{falta}</span>}
    </form>
  )
}

// Formulario pequeño para registrar un cliente (no es <form> porque va dentro de otro)
function NuevoCliente({ onCreado, onCancelar }) {
  const [datos, setDatos] = useState({ nombre: '', telefono: '', email: '' })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }))

  async function guardar() {
    if (!datos.nombre.trim() || !datos.telefono.trim()) {
      setError('Nombre y teléfono son obligatorios')
      return
    }
    setEnviando(true)
    setError('')
    try {
      const body = { nombre: datos.nombre.trim(), telefono: datos.telefono.trim() }
      if (datos.email.trim()) body.email = datos.email.trim()
      onCreado(await api('/customers/', { method: 'POST', body }))
    } catch (err) {
      setError(err.message)
      setEnviando(false)
    }
  }

  return (
    <div className="pila caja-subform">
      <b>Cliente nuevo</b>
      <label>
        Nombre
        <input value={datos.nombre} onChange={cambiar('nombre')} />
      </label>
      <label>
        Teléfono
        <input value={datos.telefono} onChange={cambiar('telefono')} inputMode="tel" />
      </label>
      <label>
        Email (opcional)
        <input value={datos.email} onChange={cambiar('email')} type="email" />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="fila">
        <button type="button" className="btn btn-primary btn-sm" disabled={enviando} onClick={guardar}>
          {enviando ? 'Guardando…' : 'Guardar cliente'}
        </button>
        <button type="button" className="btn btn-sm" disabled={enviando} onClick={onCancelar}>
          Volver
        </button>
      </div>
    </div>
  )
}

/* ---------- Columna 2: pedidos del día ---------- */

function PedidosDeHoy({ pedidos, clientes, repartidores, recargar }) {
  const nombreCliente = Object.fromEntries(clientes.map((c) => [c.id, c.nombre]))
  const nombreRepartidor = Object.fromEntries(repartidores.map((r) => [r.id, r.nombre]))
  const disponibles = repartidores.filter((r) => r.estado_disponibilidad === 'DISPONIBLE')

  return (
    <section className="card pila">
      <h3>
        Pedidos de hoy <span className="muted">({pedidos.length})</span>
      </h3>
      {pedidos.length === 0 && <p className="muted">Todavía no hay pedidos hoy.</p>}
      {pedidos.map((p) => (
        <FilaPedido
          key={p.id}
          pedido={p}
          cliente={nombreCliente[p.cliente_id]}
          repartidor={nombreRepartidor[p.repartidor_id]}
          disponibles={disponibles}
          recargar={recargar}
        />
      ))}
    </section>
  )
}

function FilaPedido({ pedido, cliente, repartidor, disponibles, recargar }) {
  const [repartidorId, setRepartidorId] = useState('')
  const [confirmando, setConfirmando] = useState(false) // confirmación de cancelar
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  const final = ESTADOS_FINALES.includes(pedido.estado_actual)
  const puedeAsignar = pedido.tipo_pedido === 'DOMICILIO' && !pedido.repartidor_id && !final
  const puedeEntregar = pedido.tipo_pedido === 'RECOGER' && pedido.estado_actual === 'EMPAQUETADO'
  const puedeCancelar = CANCELABLES.includes(pedido.estado_actual)

  // Envuelve cada acción: deshabilita botones, muestra error y recarga la lista
  async function enviar(ruta, metodo, body) {
    setOcupado(true)
    setError('')
    try {
      await api(ruta, { method: metodo, body })
      setConfirmando(false)
      setRepartidorId('')
      await recargar()
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <article className={`caja-pedido pila ${final ? 'final' : ''}`}>
      <div className="entre">
        <b>#{pedido.codigo_orden.slice(-6)}</b>
        <EstadoBadge estado={pedido.estado_actual} />
      </div>
      <div className="entre muted">
        <span>
          {cliente ?? 'Cliente'} · {pedido.tipo_pedido === 'DOMICILIO' ? '🛵 Domicilio' : '🏪 Recoger'}
        </span>
        <span>
          {hora(pedido.fecha_creacion)} · <b className="caja-precio">{pesos(pedido.total)}</b>
        </span>
      </div>
      {repartidor && <span className="muted">Repartidor: {repartidor}</span>}

      {puedeAsignar && (
        <div className="fila">
          <select value={repartidorId} onChange={(e) => setRepartidorId(e.target.value)} disabled={ocupado}>
            <option value="">{disponibles.length ? 'Elegir repartidor…' : 'Sin repartidores disponibles'}</option>
            {disponibles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre} ({r.vehiculo})
              </option>
            ))}
          </select>
          <button
            className="btn btn-primary btn-sm"
            disabled={ocupado || !repartidorId}
            onClick={() => enviar(`/orders/${pedido.id}/courier`, 'PATCH', { repartidor_id: Number(repartidorId) })}
          >
            Asignar
          </button>
        </div>
      )}

      {(puedeEntregar || puedeCancelar) && !confirmando && (
        <div className="fila">
          {puedeEntregar && (
            <button
              className="btn btn-ok btn-sm"
              disabled={ocupado}
              onClick={() => enviar(`/orders/${pedido.id}/statuses`, 'POST', { estado: 'ENTREGADO' })}
            >
              Entregar en mostrador
            </button>
          )}
          {puedeCancelar && (
            <button className="btn btn-peligro btn-sm" disabled={ocupado} onClick={() => setConfirmando(true)}>
              Cancelar
            </button>
          )}
        </div>
      )}

      {/* Confirmación de cancelación en la misma tarjeta */}
      {confirmando && (
        <div className="fila caja-confirmar">
          <span>¿Cancelar este pedido?</span>
          <button
            className="btn btn-peligro btn-sm"
            disabled={ocupado}
            onClick={() => enviar(`/orders/${pedido.id}/cancel`, 'POST', { observacion: 'Cancelado en caja' })}
          >
            {ocupado ? 'Cancelando…' : 'Sí, cancelar'}
          </button>
          <button className="btn btn-sm" disabled={ocupado} onClick={() => setConfirmando(false)}>
            No
          </button>
        </div>
      )}

      {error && <p className="error">{error}</p>}
    </article>
  )
}
